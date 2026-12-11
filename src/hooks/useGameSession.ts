import { useCallback, useEffect, useState } from 'react';
import {
  createBlackjackSession,
  hasDealerLiabilityWarning,
  houseReducer,
  isHouseGameBalanced,
  type HouseAction,
} from '../engines/houseEngine';
import {
  createPotSession,
  isPotGameBalanced,
  potReducer,
  type PotAction,
} from '../engines/potEngine';
import type { GameSession, GameType, Player } from '../types/game';

export const STORAGE_KEY = 'chipstack_session_v1';
export const MAX_UNDO_STEPS = 20;

export interface StoredState {
  session: GameSession | null;
  past: GameSession[];
}

const VALID_GAMES = new Set(['teen-patti', 'poker', 'blackjack', 'bluff']);
const VALID_ENGINES = new Set(['pot', 'house']);
const VALID_STATUSES = new Set(['blind', 'seen', 'active', 'folded', 'all-in', 'bust']);

function isValidPlayer(p: unknown): p is Player {
  if (!p || typeof p !== 'object') return false;
  const obj = p as Record<string, unknown>;
  return (
    typeof obj.id === 'string' &&
    typeof obj.name === 'string' &&
    typeof obj.balance === 'number' &&
    Number.isFinite(obj.balance) &&
    obj.balance >= 0 &&
    typeof obj.initialDeposit === 'number' &&
    Number.isFinite(obj.initialDeposit) &&
    obj.initialDeposit >= 0 &&
    typeof obj.status === 'string' &&
    VALID_STATUSES.has(obj.status) &&
    typeof obj.currentRoundBet === 'number' &&
    Number.isFinite(obj.currentRoundBet) &&
    obj.currentRoundBet >= 0 &&
    typeof obj.totalRoundContribution === 'number' &&
    Number.isFinite(obj.totalRoundContribution) &&
    obj.totalRoundContribution >= 0
  );
}

export function isValidSession(s: unknown): s is GameSession {
  if (!s || typeof s !== 'object' || Array.isArray(s)) return false;
  const obj = s as Record<string, unknown>;
  if (
    typeof obj.id !== 'string' ||
    typeof obj.gameType !== 'string' ||
    !VALID_GAMES.has(obj.gameType) ||
    typeof obj.engineMode !== 'string' ||
    !VALID_ENGINES.has(obj.engineMode)
  ) {
    return false;
  }

  const expectedEngine = obj.gameType === 'blackjack' ? 'house' : 'pot';
  if (obj.engineMode !== expectedEngine) return false;

  if (!Array.isArray(obj.players) || obj.players.length === 0 || !obj.players.every(isValidPlayer)) {
    return false;
  }

  const playersLen = obj.players.length;
  if (
    typeof obj.minStake !== 'number' ||
    !Number.isFinite(obj.minStake) ||
    obj.minStake <= 0 ||
    typeof obj.currentStake !== 'number' ||
    !Number.isFinite(obj.currentStake) ||
    obj.currentStake < 0 ||
    typeof obj.pot !== 'number' ||
    !Number.isFinite(obj.pot) ||
    obj.pot < 0 ||
    typeof obj.houseBalance !== 'number' ||
    !Number.isFinite(obj.houseBalance) ||
    typeof obj.isPlayerDealer !== 'boolean' ||
    typeof obj.dealerIndex !== 'number' ||
    !Number.isInteger(obj.dealerIndex) ||
    obj.dealerIndex < 0 ||
    obj.dealerIndex >= playersLen ||
    typeof obj.activePlayerIndex !== 'number' ||
    !Number.isInteger(obj.activePlayerIndex) ||
    obj.activePlayerIndex < 0 ||
    obj.activePlayerIndex >= playersLen ||
    typeof obj.roundNumber !== 'number' ||
    !Number.isInteger(obj.roundNumber) ||
    obj.roundNumber < 1 ||
    typeof obj.highestRoundBet !== 'number' ||
    !Number.isFinite(obj.highestRoundBet) ||
    obj.highestRoundBet < 0 ||
    typeof obj.isEnded !== 'boolean'
  ) {
    return false;
  }

  if (obj.isEnded) {
    const hasActiveBets = obj.players.some((p) => p.currentRoundBet > 0);
    if (obj.pot > 0 || hasActiveBets) return false;
  }

  return true;
}

export function parseStoredState(raw: string | null): StoredState {
  if (!raw) return { session: null, past: [] };
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { session: null, past: [] };
    }
    const session = isValidSession(parsed.session) ? parsed.session : null;
    const past = Array.isArray(parsed.past)
      ? parsed.past.filter(isValidSession).slice(-MAX_UNDO_STEPS)
      : [];
    return { session, past };
  } catch {
    return { session: null, past: [] };
  }
}

export function finalizeEndGame(session: GameSession): GameSession {
  let settled = session;
  if (settled.engineMode === 'pot' && settled.pot > 0) {
    settled = potReducer(settled, { type: 'CANCEL_ROUND' });
  } else if (
    settled.engineMode === 'house' &&
    settled.players.some((p) => p.currentRoundBet > 0)
  ) {
    settled = houseReducer(settled, { type: 'CANCEL_BETS' });
  }
  return { ...settled, isEnded: true };
}

export function pushUndoSnapshot(prev: StoredState, nextSession: GameSession): StoredState {
  if (nextSession === prev.session || !prev.session) return prev;
  return {
    session: nextSession,
    past: [...prev.past, prev.session].slice(-MAX_UNDO_STEPS),
  };
}

function loadStoredState(): StoredState {
  try {
    return parseStoredState(localStorage.getItem(STORAGE_KEY));
  } catch {
    return { session: null, past: [] };
  }
}

export function useGameSession() {
  const [state, setState] = useState<StoredState>(() => loadStoredState());

  useEffect(() => {
    try {
      if (state.session === null) {
        localStorage.removeItem(STORAGE_KEY);
      } else {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      }
    } catch {
      // Ignore storage quota errors
    }
  }, [state]);

  const startSession = useCallback(
    (params: {
      gameType: GameType;
      playerNames: string[];
      initialDeposit: number;
      minStake: number;
      isPlayerDealer: boolean;
    }) => {
      const id = `session-${Date.now()}`;
      const newSession =
        params.gameType === 'blackjack'
          ? createBlackjackSession({
              id,
              playerNames: params.playerNames,
              initialDeposit: params.initialDeposit,
              minStake: params.minStake,
              isPlayerDealer: params.isPlayerDealer,
            })
          : createPotSession({
              id,
              gameType: params.gameType,
              playerNames: params.playerNames,
              initialDeposit: params.initialDeposit,
              minStake: params.minStake,
            });

      setState({ session: newSession, past: [] });
    },
    []
  );

  const dispatchPot = useCallback((action: PotAction) => {
    setState((prev) => {
      if (!prev.session || prev.session.engineMode !== 'pot') return prev;
      const nextSession = potReducer(prev.session, action);
      return pushUndoSnapshot(prev, nextSession);
    });
  }, []);

  const dispatchHouse = useCallback((action: HouseAction) => {
    setState((prev) => {
      if (!prev.session || prev.session.engineMode !== 'house') return prev;
      const nextSession = houseReducer(prev.session, action);
      return pushUndoSnapshot(prev, nextSession);
    });
  }, []);

  const undo = useCallback(() => {
    setState((prev) => {
      if (prev.past.length === 0) return prev;
      const previous = prev.past[prev.past.length - 1];
      return {
        session: previous,
        past: prev.past.slice(0, -1),
      };
    });
  }, []);

  const endGame = useCallback(() => {
    setState((prev) => {
      if (!prev.session) return prev;
      return {
        ...prev,
        session: finalizeEndGame(prev.session),
      };
    });
  }, []);

  const clearSession = useCallback(() => {
    setState({ session: null, past: [] });
  }, []);

  const isBalanced = state.session
    ? state.session.engineMode === 'house'
      ? isHouseGameBalanced(state.session)
      : isPotGameBalanced(state.session)
    : true;

  const hasLiabilityWarning = state.session
    ? hasDealerLiabilityWarning(state.session)
    : false;

  return {
    session: state.session,
    canUndo: state.past.length > 0,
    isBalanced,
    hasLiabilityWarning,
    startSession,
    dispatchPot,
    dispatchHouse,
    undo,
    endGame,
    clearSession,
  };
}
