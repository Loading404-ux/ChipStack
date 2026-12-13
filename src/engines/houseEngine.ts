import type { GameSession, Player } from '../types/game';

export type BlackjackOutcome = 'win' | 'blackjack' | 'push' | 'lose';

export type HouseAction =
  | { type: 'PLACE_BETS'; bets: Record<string, number> }
  | { type: 'DOUBLE_DOWN'; playerId: string }
  | { type: 'SPLIT_PAIR'; playerId: string }
  | { type: 'PLACE_INSURANCE'; playerId: string }
  | { type: 'RESOLVE_INSURANCE'; dealerHasBlackjack: boolean }
  | { type: 'RESOLVE_HAND'; outcomes: Record<string, BlackjackOutcome> }
  | { type: 'REBUY_DEALER'; amount: number }
  | { type: 'CANCEL_BETS' };

export function createBlackjackSession(params: {
  id: string;
  playerNames: string[];
  initialDeposit: number;
  minStake: number;
  isPlayerDealer: boolean;
}): GameSession {
  const players: Player[] = params.playerNames.map((name, idx) => {
    const isDealer = params.isPlayerDealer && idx === 0;
    return {
      id: `p-${idx + 1}`,
      name,
      balance: isDealer ? 0 : params.initialDeposit,
      initialDeposit: params.initialDeposit,
      status: 'active',
      currentRoundBet: 0,
      totalRoundContribution: 0,
      isDealer,
    };
  });

  return {
    id: params.id,
    gameType: 'blackjack',
    engineMode: 'house',
    players,
    minStake: params.minStake,
    currentStake: params.minStake,
    pot: 0,
    houseBalance: params.isPlayerDealer ? params.initialDeposit : 0,
    isPlayerDealer: params.isPlayerDealer,
    dealerIndex: 0,
    activePlayerIndex: params.isPlayerDealer && players.length > 1 ? 1 : 0,
    roundNumber: 1,
    highestRoundBet: 0,
    isEnded: false,
  };
}

export function isHouseGameBalanced(session: GameSession): boolean {
  const totalDeposits = session.players.reduce((sum, p) => sum + p.initialDeposit, 0);
  const nonDealerBalances = session.players
    .filter((p) => !p.isDealer)
    .reduce(
      (sum, p) => sum + p.balance + p.currentRoundBet + (p.insuranceBet ?? 0),
      0
    );

  return nonDealerBalances + session.houseBalance === totalDeposits;
}

export function hasDealerLiabilityWarning(session: GameSession): boolean {
  if (!session.isPlayerDealer) return false;
  if (session.houseBalance <= 0) return true;
  const maxLiability = session.players
    .filter((p) => !p.isDealer)
    .reduce((sum, p) => sum + Math.floor(1.5 * p.currentRoundBet), 0);
  return session.houseBalance < maxLiability;
}

export function houseReducer(session: GameSession, action: HouseAction): GameSession {
  if (session.isEnded || session.engineMode !== 'house') return session;

  switch (action.type) {
    case 'PLACE_BETS': {
      // Validate all provided bets before applying any mutation
      for (const p of session.players) {
        if (p.isDealer || !(p.id in action.bets)) continue;
        const requested = action.bets[p.id];
        if (!Number.isInteger(requested) || requested < 0) return session;
        const available = p.balance + p.currentRoundBet;
        if (requested > 0 && requested < session.minStake && available >= session.minStake) {
          return session;
        }
      }

      const players = session.players.map((p) => {
        if (p.isDealer) return p;
        if (!(p.id in action.bets)) return p;

        const available = p.balance + p.currentRoundBet;
        if (available <= 0) {
          return {
            ...p,
            balance: 0,
            currentRoundBet: 0,
            totalRoundContribution: 0,
            status: 'bust' as const,
          };
        }

        const requested = action.bets[p.id];
        if (requested === 0) {
          return {
            ...p,
            balance: available,
            currentRoundBet: 0,
            totalRoundContribution: 0,
            status: 'active' as const,
          };
        }

        const actualBet = Math.min(requested, available);
        const remaining = available - actualBet;
        return {
          ...p,
          balance: remaining,
          currentRoundBet: actualBet,
          totalRoundContribution: actualBet,
          status: remaining === 0 ? ('all-in' as const) : ('active' as const),
        };
      });

      return { ...session, players };
    }

    case 'DOUBLE_DOWN': {
      // Check if doubling a specific split hand (e.g. "p-1.1" or "p-1.2")
      const parentIdx = session.players.findIndex(
        (p) =>
          p.id === action.playerId ||
          p.splitHands?.some((h) => h.id === action.playerId)
      );
      if (parentIdx === -1) return session;
      const target = session.players[parentIdx];
      if (target.isDealer || target.currentRoundBet <= 0) return session;

      if (target.splitHands && target.splitHands.length > 0) {
        const hand = target.splitHands.find((h) => h.id === action.playerId);
        if (!hand || target.balance < hand.bet) return session;
        const addBet = hand.bet;
        const remaining = target.balance - addBet;
        const players = session.players.map((p, i) =>
          i === parentIdx
            ? {
                ...p,
                balance: remaining,
                currentRoundBet: p.currentRoundBet + addBet,
                totalRoundContribution: p.totalRoundContribution + addBet,
                splitHands: p.splitHands?.map((h) =>
                  h.id === action.playerId ? { ...h, bet: h.bet + addBet } : h
                ),
                status: remaining === 0 ? ('all-in' as const) : ('active' as const),
              }
            : p
        );
        return { ...session, players };
      }

      if (target.balance < target.currentRoundBet) return session;
      const addBet = target.currentRoundBet;
      const remaining = target.balance - addBet;
      const players = session.players.map((p, i) =>
        i === parentIdx
          ? {
              ...p,
              balance: remaining,
              currentRoundBet: p.currentRoundBet + addBet,
              totalRoundContribution: p.totalRoundContribution + addBet,
              status: remaining === 0 ? ('all-in' as const) : ('active' as const),
            }
          : p
      );
      return { ...session, players };
    }

    case 'SPLIT_PAIR': {
      const parentIdx = session.players.findIndex(
        (p) =>
          p.id === action.playerId ||
          p.splitHands?.some((h) => h.id === action.playerId)
      );
      if (parentIdx === -1) return session;
      const target = session.players[parentIdx];
      if (target.isDealer || target.currentRoundBet <= 0) return session;

      // First split: split main hand into .1 and .2
      if (!target.splitHands || target.splitHands.length === 0) {
        if (target.balance < target.currentRoundBet) return session;
        const baseBet = target.currentRoundBet;
        const remaining = target.balance - baseBet;
        const splitHands = [
          { id: `${target.id}.1`, name: `${target.name}.1`, bet: baseBet },
          { id: `${target.id}.2`, name: `${target.name}.2`, bet: baseBet },
        ];
        const players = session.players.map((p, i) =>
          i === parentIdx
            ? {
                ...p,
                balance: remaining,
                currentRoundBet: p.currentRoundBet + baseBet,
                totalRoundContribution: p.totalRoundContribution + baseBet,
                splitHands,
                status: remaining === 0 ? ('all-in' as const) : ('active' as const),
              }
            : p
        );
        return { ...session, players };
      }

      // Re-split an existing split hand (up to 4 hands total)
      if (target.splitHands.length >= 4) return session;
      const handIdx = target.splitHands.findIndex((h) => h.id === action.playerId);
      if (handIdx === -1) return session;
      const hand = target.splitHands[handIdx];
      if (target.balance < hand.bet) return session;

      const addBet = hand.bet;
      const remaining = target.balance - addBet;
      const nextHands = [
        ...target.splitHands.slice(0, handIdx),
        { id: `${hand.id}.1`, name: `${hand.name}.1`, bet: addBet },
        { id: `${hand.id}.2`, name: `${hand.name}.2`, bet: addBet },
        ...target.splitHands.slice(handIdx + 1),
      ];

      const players = session.players.map((p, i) =>
        i === parentIdx
          ? {
              ...p,
              balance: remaining,
              currentRoundBet: p.currentRoundBet + addBet,
              totalRoundContribution: p.totalRoundContribution + addBet,
              splitHands: nextHands,
              status: remaining === 0 ? ('all-in' as const) : ('active' as const),
            }
          : p
      );
      return { ...session, players };
    }

    case 'PLACE_INSURANCE': {
      const idx = session.players.findIndex((p) => p.id === action.playerId);
      if (idx === -1) return session;
      const target = session.players[idx];
      if (target.isDealer || target.currentRoundBet <= 0) return session;
      if ((target.insuranceBet ?? 0) > 0) return session;

      const insAmount = Math.floor(target.currentRoundBet / 2);
      if (insAmount <= 0 || target.balance < insAmount) return session;

      const players = session.players.map((p, i) =>
        i === idx
          ? {
              ...p,
              balance: p.balance - insAmount,
              insuranceBet: insAmount,
            }
          : p
      );
      return { ...session, players };
    }

    case 'RESOLVE_INSURANCE': {
      const hasIns = session.players.some((p) => (p.insuranceBet ?? 0) > 0);
      if (!hasIns) return session;

      let houseBalance = session.houseBalance;
      const players = session.players.map((p) => {
        const ins = p.insuranceBet ?? 0;
        if (ins <= 0) return p;

        if (action.dealerHasBlackjack) {
          houseBalance -= 2 * ins;
          return {
            ...p,
            balance: p.balance + 3 * ins,
            insuranceBet: 0,
          };
        }

        houseBalance += ins;
        return {
          ...p,
          insuranceBet: 0,
        };
      });

      return { ...session, players, houseBalance };
    }

    case 'RESOLVE_HAND': {
      const hasAnyBets = session.players.some((p) => !p.isDealer && p.currentRoundBet > 0);
      if (!hasAnyBets) return session;

      let houseBalance = session.houseBalance;

      const players = session.players.map((p) => {
        if (p.isDealer) return p;
        const bet = p.currentRoundBet;
        if (bet <= 0) {
          return {
            ...p,
            currentRoundBet: 0,
            totalRoundContribution: 0,
            status: p.balance === 0 ? ('bust' as const) : ('active' as const),
          };
        }

        if (p.splitHands && p.splitHands.length > 0) {
          let totalCredit = 0;
          for (const hand of p.splitHands) {
            const outcome = action.outcomes[hand.id] ?? 'lose';
            if (outcome === 'win') {
              totalCredit += 2 * hand.bet;
              houseBalance -= hand.bet;
            } else if (outcome === 'blackjack') {
              const profit = Math.floor(1.5 * hand.bet);
              totalCredit += hand.bet + profit;
              houseBalance -= profit;
            } else if (outcome === 'push') {
              totalCredit += hand.bet;
            } else {
              houseBalance += hand.bet;
            }
          }
          const newBalance = p.balance + totalCredit;
          return {
            ...p,
            balance: newBalance,
            currentRoundBet: 0,
            totalRoundContribution: 0,
            splitHands: undefined,
            status: newBalance === 0 ? ('bust' as const) : ('active' as const),
          };
        }

        const outcome = action.outcomes[p.id] ?? 'lose';
        let playerCredit = 0;

        if (outcome === 'win') {
          playerCredit = 2 * bet;
          houseBalance -= bet;
        } else if (outcome === 'blackjack') {
          const profit = Math.floor(1.5 * bet);
          playerCredit = bet + profit;
          houseBalance -= profit;
        } else if (outcome === 'push') {
          playerCredit = bet;
        } else {
          playerCredit = 0;
          houseBalance += bet;
        }

        const newBalance = p.balance + playerCredit;
        return {
          ...p,
          balance: newBalance,
          currentRoundBet: 0,
          totalRoundContribution: 0,
          splitHands: undefined,
          status: newBalance === 0 ? ('bust' as const) : ('active' as const),
        };
      });

      return {
        ...session,
        players,
        houseBalance,
        roundNumber: session.roundNumber + 1,
      };
    }

    case 'REBUY_DEALER': {
      if (!session.isPlayerDealer) return session;
      if (!Number.isFinite(action.amount) || action.amount <= 0) return session;
      const rebuy = Math.floor(action.amount);
      const players = session.players.map((p) =>
        p.isDealer ? { ...p, initialDeposit: p.initialDeposit + rebuy } : p
      );
      return {
        ...session,
        players,
        houseBalance: session.houseBalance + rebuy,
      };
    }

    case 'CANCEL_BETS': {
      const players = session.players.map((p) => {
        if (p.isDealer || (p.currentRoundBet === 0 && (p.insuranceBet ?? 0) === 0)) return p;
        const refunded = p.balance + p.currentRoundBet + (p.insuranceBet ?? 0);
        return {
          ...p,
          balance: refunded,
          currentRoundBet: 0,
          totalRoundContribution: 0,
          insuranceBet: 0,
          splitHands: undefined,
          status: refunded === 0 ? ('bust' as const) : ('active' as const),
        };
      });
      return { ...session, players };
    }
  }
}
