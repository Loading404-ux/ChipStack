import type { GameSession, GameType, Player, PokerStreet } from '../types/game';

export interface SidePot {
  amount: number;
  eligibleWinnerIds: string[];
}

export type PotAction =
  | { type: 'START_ROUND' }
  | { type: 'TOGGLE_SEEN'; playerId: string }
  | { type: 'TEEN_PATTI_CALL'; playerId: string }
  | { type: 'TEEN_PATTI_RAISE'; playerId: string }
  | { type: 'SIDE_SHOW'; requesterId: string; loserId: string }
  | { type: 'SHOW'; playerId: string }
  | { type: 'POKER_CHECK'; playerId: string }
  | { type: 'POKER_CALL'; playerId: string }
  | { type: 'POKER_RAISE'; playerId: string; targetBet: number }
  | { type: 'POKER_ALL_IN'; playerId: string }
  | { type: 'NEXT_STREET' }
  | { type: 'FOLD'; playerId: string }
  | { type: 'FALSE_CHALLENGE_PENALTY'; challengerId: string }
  | { type: 'AWARD_POT'; winnerIds: string[] }
  | { type: 'AWARD_SIDE_POTS'; awards: { potAmount: number; winnerIds: string[] }[] }
  | { type: 'CANCEL_ROUND' };

export function createPotSession(params: {
  id: string;
  gameType: Exclude<GameType, 'blackjack'>;
  playerNames: string[];
  initialDeposit: number;
  minStake: number;
}): GameSession {
  const initialStatus = params.gameType === 'teen-patti' ? 'blind' : 'active';
  const players: Player[] = params.playerNames.map((name, idx) => ({
    id: `p-${idx + 1}`,
    name,
    balance: params.initialDeposit,
    initialDeposit: params.initialDeposit,
    status: initialStatus,
    currentRoundBet: 0,
    totalRoundContribution: 0,
  }));

  return {
    id: params.id,
    gameType: params.gameType,
    engineMode: 'pot',
    players,
    minStake: params.minStake,
    currentStake: params.minStake,
    pot: 0,
    houseBalance: 0,
    isPlayerDealer: false,
    dealerIndex: 0,
    activePlayerIndex: 0,
    roundNumber: 1,
    highestRoundBet: 0,
    street: params.gameType === 'poker' ? 'pre-flop' : undefined,
    isEnded: false,
  };
}

export function isPotGameBalanced(session: GameSession): boolean {
  const totalDeposits = session.players.reduce((sum, p) => sum + p.initialDeposit, 0);
  const totalBalances = session.players.reduce((sum, p) => sum + p.balance, 0);
  return totalBalances + session.pot === totalDeposits;
}

function isActionableStatus(status: Player['status']): boolean {
  return status !== 'folded' && status !== 'bust' && status !== 'all-in';
}

function isNonFoldedStatus(status: Player['status']): boolean {
  return status !== 'folded' && status !== 'bust';
}

function findNextIndex(
  players: Player[],
  fromIndex: number,
  predicate: (p: Player) => boolean
): number {
  const n = players.length;
  for (let step = 1; step <= n; step++) {
    const idx = (fromIndex + step) % n;
    if (predicate(players[idx])) return idx;
  }
  return fromIndex;
}

function findPrevIndex(
  players: Player[],
  fromIndex: number,
  predicate: (p: Player) => boolean
): number {
  const n = players.length;
  for (let step = 1; step < n; step++) {
    const idx = (fromIndex - step + n) % n;
    if (predicate(players[idx])) return idx;
  }
  return -1;
}

function deductWithFloor(
  player: Player,
  requiredAmount: number
): { updatedPlayer: Player; actualWager: number } {
  if (!Number.isFinite(requiredAmount) || requiredAmount <= 0 || player.balance <= 0) {
    return { updatedPlayer: player, actualWager: 0 };
  }

  if (requiredAmount >= player.balance) {
    const actualWager = player.balance;
    return {
      actualWager,
      updatedPlayer: {
        ...player,
        balance: 0,
        currentRoundBet: player.currentRoundBet + actualWager,
        totalRoundContribution: player.totalRoundContribution + actualWager,
        status: 'all-in',
      },
    };
  }

  return {
    actualWager: requiredAmount,
    updatedPlayer: {
      ...player,
      balance: player.balance - requiredAmount,
      currentRoundBet: player.currentRoundBet + requiredAmount,
      totalRoundContribution: player.totalRoundContribution + requiredAmount,
    },
  };
}

function advanceTurn(session: GameSession, fromIndex: number): number {
  return findNextIndex(session.players, fromIndex, (p) => isActionableStatus(p.status));
}

function resetAfterAward(session: GameSession): GameSession {
  const resetStatus = session.gameType === 'teen-patti' ? 'blind' : 'active';
  const players: Player[] = session.players.map((p) => ({
    ...p,
    currentRoundBet: 0,
    totalRoundContribution: 0,
    status: p.balance === 0 ? 'bust' : resetStatus,
  }));

  const nextDealer = findNextIndex(players, session.dealerIndex, (p) => p.status !== 'bust');
  const nextActive = findNextIndex(players, nextDealer, (p) => p.status !== 'bust');

  return {
    ...session,
    players,
    pot: 0,
    currentStake: session.minStake,
    highestRoundBet: 0,
    street: session.gameType === 'poker' ? 'pre-flop' : undefined,
    dealerIndex: nextDealer,
    activePlayerIndex: nextActive,
    roundNumber: session.roundNumber + 1,
  };
}

function distributePotAmount(
  players: Player[],
  potAmount: number,
  winnerIds: string[],
  dealerIndex: number
): Player[] {
  const winnerSet = new Set(winnerIds);
  const eligible = players.filter((p) => winnerSet.has(p.id));
  if (eligible.length === 0 || potAmount <= 0) return players;

  const share = Math.floor(potAmount / eligible.length);
  const remainder = potAmount % eligible.length;

  let remainderWinnerId = '';
  const n = players.length;
  for (let step = 1; step <= n; step++) {
    const idx = (dealerIndex + step) % n;
    if (winnerSet.has(players[idx].id)) {
      remainderWinnerId = players[idx].id;
      break;
    }
  }

  return players.map((p) => {
    if (!winnerSet.has(p.id)) return p;
    const extra = p.id === remainderWinnerId ? remainder : 0;
    return {
      ...p,
      balance: p.balance + share + extra,
    };
  });
}

export function computeSidePots(players: Player[]): SidePot[] {
  const contributors = players
    .filter((p) => p.totalRoundContribution > 0)
    .sort((a, b) => a.totalRoundContribution - b.totalRoundContribution);

  if (contributors.length === 0) return [];

  const uniqueTiers = Array.from(
    new Set(contributors.map((p) => p.totalRoundContribution))
  ).sort((a, b) => a - b);

  const layers: SidePot[] = [];
  let prevTier = 0;

  for (const tier of uniqueTiers) {
    const tierContributors = players.filter((p) => p.totalRoundContribution >= tier);
    const layerSize = (tier - prevTier) * tierContributors.length;
    const eligibleWinnerIds = tierContributors
      .filter((p) => isNonFoldedStatus(p.status))
      .map((p) => p.id);

    if (layerSize > 0) {
      const last = layers[layers.length - 1];
      const sameEligible =
        last &&
        last.eligibleWinnerIds.length === eligibleWinnerIds.length &&
        last.eligibleWinnerIds.every((id, i) => id === eligibleWinnerIds[i]);

      if (sameEligible) {
        last.amount += layerSize;
      } else {
        layers.push({ amount: layerSize, eligibleWinnerIds });
      }
    }

    prevTier = tier;
  }

  return layers;
}

function handleStartRound(session: GameSession): GameSession {
  if (session.pot > 0) return session;

  const fundedCount = session.players.filter((p) => p.balance > 0).length;
  if (fundedCount < 2) return session;

  let pot = session.pot;
  const players = session.players.map((p) => ({ ...p }));

  if (session.gameType === 'poker') {
    const sbAmount = Math.floor(session.minStake / 2);
    const bbAmount = session.minStake;

    let sbIndex: number;
    let bbIndex: number;

    if (fundedCount === 2) {
      sbIndex =
        players[session.dealerIndex]?.balance > 0
          ? session.dealerIndex
          : findNextIndex(players, session.dealerIndex, (p) => p.balance > 0);
      bbIndex = findNextIndex(players, sbIndex, (p) => p.balance > 0);
    } else {
      sbIndex = findNextIndex(players, session.dealerIndex, (p) => p.balance > 0);
      bbIndex = findNextIndex(players, sbIndex, (p) => p.balance > 0);
    }

    const sbResult = deductWithFloor(players[sbIndex], sbAmount);
    players[sbIndex] = sbResult.updatedPlayer;
    pot += sbResult.actualWager;

    const bbResult = deductWithFloor(players[bbIndex], bbAmount);
    players[bbIndex] = bbResult.updatedPlayer;
    pot += bbResult.actualWager;

    const postedHighest = Math.max(sbResult.actualWager, bbResult.actualWager);
    const firstToAct = findNextIndex(players, bbIndex, (p) => isActionableStatus(p.status));

    return {
      ...session,
      players,
      pot,
      currentStake: session.minStake,
      highestRoundBet: postedHighest,
      street: 'pre-flop',
      activePlayerIndex: firstToAct,
    };
  }

  // Teen Patti Boot or Bluff Ante
  for (let i = 0; i < players.length; i++) {
    if (players[i].status === 'bust' || players[i].balance <= 0) {
      players[i] = { ...players[i], status: 'bust' };
      continue;
    }
    const res = deductWithFloor(players[i], session.minStake);
    players[i] = res.updatedPlayer;
    pot += res.actualWager;
  }

  const firstToAct = findNextIndex(players, session.dealerIndex, (p) =>
    isActionableStatus(p.status)
  );

  return {
    ...session,
    players,
    pot,
    currentStake: session.minStake,
    highestRoundBet: 0,
    activePlayerIndex: firstToAct,
  };
}

export function potReducer(session: GameSession, action: PotAction): GameSession {
  if (session.isEnded || session.engineMode !== 'pot') return session;

  switch (action.type) {
    case 'START_ROUND':
      return handleStartRound(session);

    case 'TOGGLE_SEEN': {
      if (session.gameType !== 'teen-patti') return session;
      const idx = session.players.findIndex((p) => p.id === action.playerId);
      if (idx === -1 || idx !== session.activePlayerIndex) return session;
      const player = session.players[idx];
      if (player.status !== 'blind') return session;

      const players = session.players.map((p, i) =>
        i === idx ? { ...p, status: 'seen' as const } : p
      );
      return { ...session, players };
    }

    case 'TEEN_PATTI_CALL': {
      if (session.gameType !== 'teen-patti') return session;
      const idx = session.players.findIndex((p) => p.id === action.playerId);
      if (idx === -1 || idx !== session.activePlayerIndex) return session;
      const player = session.players[idx];
      if (!isActionableStatus(player.status)) return session;

      const required = player.status === 'seen' ? 2 * session.currentStake : session.currentStake;
      const { updatedPlayer, actualWager } = deductWithFloor(player, required);
      const players = session.players.map((p, i) => (i === idx ? updatedPlayer : p));

      return {
        ...session,
        players,
        pot: session.pot + actualWager,
        activePlayerIndex: advanceTurn({ ...session, players }, idx),
      };
    }

    case 'TEEN_PATTI_RAISE': {
      if (session.gameType !== 'teen-patti') return session;
      const idx = session.players.findIndex((p) => p.id === action.playerId);
      if (idx === -1 || idx !== session.activePlayerIndex) return session;
      const player = session.players[idx];
      if (!isActionableStatus(player.status)) return session;

      const required =
        player.status === 'seen' ? 4 * session.currentStake : 2 * session.currentStake;
      const { updatedPlayer, actualWager } = deductWithFloor(player, required);
      const players = session.players.map((p, i) => (i === idx ? updatedPlayer : p));
      const isFullRaise = actualWager === required;

      return {
        ...session,
        players,
        pot: session.pot + actualWager,
        currentStake: isFullRaise ? 2 * session.currentStake : session.currentStake,
        activePlayerIndex: advanceTurn({ ...session, players }, idx),
      };
    }

    case 'SIDE_SHOW': {
      if (session.gameType !== 'teen-patti') return session;
      const reqIdx = session.players.findIndex((p) => p.id === action.requesterId);
      const loserIdx = session.players.findIndex((p) => p.id === action.loserId);
      if (reqIdx === -1 || loserIdx === -1 || reqIdx !== session.activePlayerIndex) {
        return session;
      }

      const requester = session.players[reqIdx];
      if (requester.status !== 'seen') return session;

      const nonFoldedCount = session.players.filter((p) => isNonFoldedStatus(p.status)).length;
      if (nonFoldedCount < 3) return session;

      const prevActiveIdx = findPrevIndex(session.players, reqIdx, (p) =>
        isNonFoldedStatus(p.status)
      );
      if (
        prevActiveIdx === -1 ||
        prevActiveIdx === reqIdx ||
        session.players[prevActiveIdx].status !== 'seen'
      ) {
        return session;
      }

      if (loserIdx !== reqIdx && loserIdx !== prevActiveIdx) {
        return session;
      }

      const { updatedPlayer, actualWager } = deductWithFloor(
        requester,
        2 * session.currentStake
      );
      const players = session.players.map((p, i) => {
        if (i === reqIdx) {
          return i === loserIdx ? { ...updatedPlayer, status: 'folded' as const } : updatedPlayer;
        }
        if (i === loserIdx) {
          return { ...p, status: 'folded' as const };
        }
        return p;
      });

      return {
        ...session,
        players,
        pot: session.pot + actualWager,
        activePlayerIndex: advanceTurn({ ...session, players }, reqIdx),
      };
    }

    case 'SHOW': {
      if (session.gameType !== 'teen-patti') return session;
      const idx = session.players.findIndex((p) => p.id === action.playerId);
      if (idx === -1 || idx !== session.activePlayerIndex) return session;
      const player = session.players[idx];
      const nonFoldedCount = session.players.filter((p) => isNonFoldedStatus(p.status)).length;
      if (nonFoldedCount !== 2 || !isActionableStatus(player.status)) return session;

      const required = player.status === 'seen' ? 2 * session.currentStake : session.currentStake;
      const { updatedPlayer, actualWager } = deductWithFloor(player, required);
      const players = session.players.map((p, i) => (i === idx ? updatedPlayer : p));

      return {
        ...session,
        players,
        pot: session.pot + actualWager,
      };
    }

    case 'POKER_CHECK': {
      if (session.gameType !== 'poker') return session;
      const idx = session.players.findIndex((p) => p.id === action.playerId);
      if (idx === -1 || idx !== session.activePlayerIndex) return session;
      const player = session.players[idx];
      if (!isActionableStatus(player.status)) return session;
      if (player.currentRoundBet !== session.highestRoundBet) return session;

      return {
        ...session,
        activePlayerIndex: advanceTurn(session, idx),
      };
    }

    case 'POKER_CALL': {
      if (session.gameType !== 'poker') return session;
      const idx = session.players.findIndex((p) => p.id === action.playerId);
      if (idx === -1 || idx !== session.activePlayerIndex) return session;
      const player = session.players[idx];
      if (!isActionableStatus(player.status)) return session;

      const required = Math.max(0, session.highestRoundBet - player.currentRoundBet);
      const { updatedPlayer, actualWager } = deductWithFloor(player, required);
      const players = session.players.map((p, i) => (i === idx ? updatedPlayer : p));

      return {
        ...session,
        players,
        pot: session.pot + actualWager,
        activePlayerIndex: advanceTurn({ ...session, players }, idx),
      };
    }

    case 'POKER_RAISE': {
      if (session.gameType !== 'poker') return session;
      if (!Number.isFinite(action.targetBet)) return session;
      const idx = session.players.findIndex((p) => p.id === action.playerId);
      if (idx === -1 || idx !== session.activePlayerIndex) return session;
      const player = session.players[idx];
      if (!isActionableStatus(player.status)) return session;

      const minTarget = session.highestRoundBet + session.minStake;
      const maxPossibleTarget = player.currentRoundBet + player.balance;
      if (action.targetBet < minTarget && action.targetBet < maxPossibleTarget) {
        return session;
      }

      const required = Math.max(0, action.targetBet - player.currentRoundBet);
      const { updatedPlayer, actualWager } = deductWithFloor(player, required);
      const players = session.players.map((p, i) => (i === idx ? updatedPlayer : p));
      const newHighest = Math.max(session.highestRoundBet, updatedPlayer.currentRoundBet);

      return {
        ...session,
        players,
        pot: session.pot + actualWager,
        highestRoundBet: newHighest,
        activePlayerIndex: advanceTurn({ ...session, players }, idx),
      };
    }

    case 'POKER_ALL_IN': {
      if (session.gameType !== 'poker') return session;
      const idx = session.players.findIndex((p) => p.id === action.playerId);
      if (idx === -1 || idx !== session.activePlayerIndex) return session;
      const player = session.players[idx];
      if (!isActionableStatus(player.status) || player.balance <= 0) return session;

      const { updatedPlayer, actualWager } = deductWithFloor(player, player.balance);
      const players = session.players.map((p, i) => (i === idx ? updatedPlayer : p));
      const newHighest = Math.max(session.highestRoundBet, updatedPlayer.currentRoundBet);

      return {
        ...session,
        players,
        pot: session.pot + actualWager,
        highestRoundBet: newHighest,
        activePlayerIndex: advanceTurn({ ...session, players }, idx),
      };
    }

    case 'NEXT_STREET': {
      if (session.gameType !== 'poker') return session;
      const order: PokerStreet[] = ['pre-flop', 'flop', 'turn', 'river'];
      const currentIdx = order.indexOf(session.street ?? 'pre-flop');
      if (currentIdx === -1 || currentIdx >= order.length - 1) return session;

      const players = session.players.map((p) => ({
        ...p,
        currentRoundBet: 0,
      }));
      const firstToAct = findNextIndex(players, session.dealerIndex, (p) =>
        isActionableStatus(p.status)
      );

      return {
        ...session,
        players,
        highestRoundBet: 0,
        street: order[currentIdx + 1],
        activePlayerIndex: firstToAct,
      };
    }

    case 'FOLD': {
      if (session.pot === 0) return session;
      const nonFoldedCount = session.players.filter((p) => isNonFoldedStatus(p.status)).length;
      if (nonFoldedCount <= 1) return session;
      const idx = session.players.findIndex((p) => p.id === action.playerId);
      if (idx === -1) return session;
      const player = session.players[idx];
      if (!isActionableStatus(player.status)) return session;

      const players = session.players.map((p, i) =>
        i === idx ? { ...p, status: 'folded' as const } : p
      );

      return {
        ...session,
        players,
        activePlayerIndex:
          idx === session.activePlayerIndex
            ? advanceTurn({ ...session, players }, idx)
            : session.activePlayerIndex,
      };
    }

    case 'FALSE_CHALLENGE_PENALTY': {
      if (session.gameType !== 'bluff') return session;
      const idx = session.players.findIndex((p) => p.id === action.challengerId);
      if (idx === -1) return session;
      const player = session.players[idx];
      const { updatedPlayer, actualWager } = deductWithFloor(player, session.minStake);
      const players = session.players.map((p, i) => (i === idx ? updatedPlayer : p));

      return {
        ...session,
        players,
        pot: session.pot + actualWager,
      };
    }

    case 'AWARD_POT': {
      const validWinnerIds = Array.from(new Set(action.winnerIds)).filter((id) => {
        const p = session.players.find((pl) => pl.id === id);
        return p !== undefined && isNonFoldedStatus(p.status);
      });

      if (session.pot > 0 && validWinnerIds.length === 0) {
        return session;
      }

      const updatedPlayers = distributePotAmount(
        session.players,
        session.pot,
        validWinnerIds,
        session.dealerIndex
      );
      return resetAfterAward({
        ...session,
        players: updatedPlayers,
      });
    }

    case 'AWARD_SIDE_POTS': {
      let totalAwarded = 0;
      const normalizedAwards: { potAmount: number; winnerIds: string[] }[] = [];

      for (const award of action.awards) {
        if (!Number.isFinite(award.potAmount) || award.potAmount < 0) return session;
        const validWinnerIds = Array.from(new Set(award.winnerIds)).filter((id) => {
          const p = session.players.find((pl) => pl.id === id);
          return p !== undefined && isNonFoldedStatus(p.status);
        });

        if (award.potAmount > 0 && validWinnerIds.length === 0) return session;
        totalAwarded += award.potAmount;
        normalizedAwards.push({ potAmount: award.potAmount, winnerIds: validWinnerIds });
      }

      if (totalAwarded !== session.pot) return session;

      let updatedPlayers = session.players.map((p) => ({ ...p }));
      for (const award of normalizedAwards) {
        updatedPlayers = distributePotAmount(
          updatedPlayers,
          award.potAmount,
          award.winnerIds,
          session.dealerIndex
        );
      }
      return resetAfterAward({
        ...session,
        players: updatedPlayers,
      });
    }

    case 'CANCEL_ROUND': {
      if (session.pot === 0) return session;
      const players = session.players.map((p) => {
        const refunded = p.balance + p.totalRoundContribution;
        return {
          ...p,
          balance: refunded,
          currentRoundBet: 0,
          totalRoundContribution: 0,
          status:
            refunded === 0
              ? ('bust' as const)
              : session.gameType === 'teen-patti'
                ? ('blind' as const)
                : ('active' as const),
        };
      });
      const nextActive = findNextIndex(players, session.dealerIndex, (p) => p.status !== 'bust');
      return {
        ...session,
        players,
        pot: 0,
        currentStake: session.minStake,
        highestRoundBet: 0,
        street: session.gameType === 'poker' ? 'pre-flop' : undefined,
        activePlayerIndex: nextActive,
      };
    }
  }
}
