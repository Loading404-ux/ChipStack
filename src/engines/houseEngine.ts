import type { GameSession, Player } from '../types/game';

export type BlackjackOutcome = 'win' | 'blackjack' | 'push' | 'lose';

export type HouseAction =
  | { type: 'PLACE_BETS'; bets: Record<string, number> }
  | { type: 'RESOLVE_HAND'; outcomes: Record<string, BlackjackOutcome> };

export function createBlackjackSession(params: {
  id: string;
  playerNames: string[];
  initialDeposit: number;
  minStake: number;
  isPlayerDealer: boolean;
}): GameSession {
  const allPlayers: Player[] = params.playerNames.map((name, idx) => ({
    id: `p-${idx + 1}`,
    name,
    balance: params.initialDeposit,
    initialDeposit: params.initialDeposit,
    status: 'active',
    currentRoundBet: 0,
    totalRoundContribution: 0,
    isDealer: params.isPlayerDealer && idx === 0,
  }));

  if (params.isPlayerDealer && allPlayers.length > 0) {
    const dealer = allPlayers[0];
    const activePlayers = allPlayers.slice(1);
    return {
      id: params.id,
      gameType: 'blackjack',
      engineMode: 'house',
      players: activePlayers,
      minStake: params.minStake,
      currentStake: params.minStake,
      pot: 0,
      houseBalance: dealer.initialDeposit,
      isPlayerDealer: true,
      dealerIndex: 0,
      activePlayerIndex: 0,
      roundNumber: 1,
      highestRoundBet: 0,
      isEnded: false,
    };
  }

  return {
    id: params.id,
    gameType: 'blackjack',
    engineMode: 'house',
    players: allPlayers,
    minStake: params.minStake,
    currentStake: params.minStake,
    pot: 0,
    houseBalance: 0,
    isPlayerDealer: false,
    dealerIndex: 0,
    activePlayerIndex: 0,
    roundNumber: 1,
    highestRoundBet: 0,
    isEnded: false,
  };
}

export function isHouseGameBalanced(session: GameSession): boolean {
  const playerDeposits = session.players.reduce((sum, p) => sum + p.initialDeposit, 0);
  const playerBalances = session.players.reduce((sum, p) => sum + p.balance, 0);
  const activeBets = session.players.reduce((sum, p) => sum + p.currentRoundBet, 0);

  if (session.isPlayerDealer) {
    // Designated dealer's initialDeposit is held in houseBalance
    const totalExpected = playerDeposits + (session.players[0]?.initialDeposit ?? 0);
    return playerBalances + activeBets + session.houseBalance === totalExpected;
  }

  return playerBalances + activeBets + session.houseBalance === playerDeposits;
}

export function hasDealerLiabilityWarning(session: GameSession): boolean {
  if (!session.isPlayerDealer) return false;
  if (session.houseBalance <= 0) return true;
  const maxLiability = session.players.reduce(
    (sum, p) => sum + Math.floor(1.5 * p.currentRoundBet),
    0
  );
  return session.houseBalance < maxLiability;
}

export function houseReducer(session: GameSession, action: HouseAction): GameSession {
  if (session.isEnded) return session;

  switch (action.type) {
    case 'PLACE_BETS': {
      const players = session.players.map((p) => {
        if (p.status === 'bust' || p.balance <= 0) {
          return { ...p, status: 'bust' as const, currentRoundBet: 0 };
        }
        const requested = action.bets[p.id] ?? 0;
        if (requested <= 0) return p;

        const actualBet = Math.min(requested, p.balance);
        return {
          ...p,
          balance: p.balance - actualBet,
          currentRoundBet: actualBet,
          totalRoundContribution: actualBet,
          status: p.balance - actualBet === 0 ? ('all-in' as const) : ('active' as const),
        };
      });

      return { ...session, players };
    }

    case 'RESOLVE_HAND': {
      let houseBalance = session.houseBalance;

      const players = session.players.map((p) => {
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
          // lose / bust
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
  }
}
