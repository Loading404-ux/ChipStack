import type { GameSession, Player } from '../types/game';

export type BlackjackOutcome = 'win' | 'blackjack' | 'push' | 'lose';

export type HouseAction =
  | { type: 'PLACE_BETS'; bets: Record<string, number> }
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
    .reduce((sum, p) => sum + p.balance + p.currentRoundBet, 0);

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
        if (p.isDealer || p.currentRoundBet === 0) return p;
        const refunded = p.balance + p.currentRoundBet;
        return {
          ...p,
          balance: refunded,
          currentRoundBet: 0,
          totalRoundContribution: 0,
          status: refunded === 0 ? ('bust' as const) : ('active' as const),
        };
      });
      return { ...session, players };
    }
  }
}
