import { describe, expect, it } from 'vitest';
import { createBlackjackSession, houseReducer, isHouseGameBalanced } from '../engines/houseEngine';
import { createPotSession, isPotGameBalanced, potReducer } from '../engines/potEngine';
import { getRankedLeaderboard } from '../engines/settlement';
import {
  finalizeEndGame,
  isValidSession,
  MAX_UNDO_STEPS,
  parseStoredState,
  pushUndoSnapshot,
  type StoredState,
} from './useGameSession';

describe('useGameSession helpers', () => {
  it('safely parses valid stored state and rejects corrupt/malformed localStorage payloads', () => {
    expect(parseStoredState(null)).toEqual({ session: null, past: [] });
    expect(parseStoredState('not-json{')).toEqual({ session: null, past: [] });
    expect(parseStoredState('[]')).toEqual({ session: null, past: [] });
    expect(parseStoredState(JSON.stringify({ session: { id: 'bad' }, past: [{}] }))).toEqual({
      session: null,
      past: [],
    });

    const valid = createPotSession({
      id: 's-1',
      gameType: 'teen-patti',
      playerNames: ['Alice', 'Bob'],
      initialDeposit: 500,
      minStake: 20,
    });

    // Reject ended session with unsettled pot > 0 or mismatched engineMode
    expect(isValidSession({ ...valid, isEnded: true, pot: 40 })).toBe(false);
    expect(isValidSession({ ...valid, engineMode: 'house' })).toBe(false);

    const roundTripped = parseStoredState(
      JSON.stringify({ session: valid, past: [valid] })
    );
    expect(roundTripped.session?.id).toBe('s-1');
    expect(roundTripped.past).toHaveLength(1);
  });

  it('caps the Undo stack at 20 steps and skips no-op state transitions', () => {
    const initial = createPotSession({
      id: 'undo-cap',
      gameType: 'teen-patti',
      playerNames: ['Alice', 'Bob'],
      initialDeposit: 1000,
      minStake: 10,
    });

    let state: StoredState = { session: initial, past: [] };
    state = pushUndoSnapshot(state, initial);
    expect(state.past).toHaveLength(0);

    let current = potReducer(initial, { type: 'START_ROUND' });
    state = pushUndoSnapshot(state, current);

    for (let i = 0; i < 25; i++) {
      const pid = current.players[current.activePlayerIndex].id;
      current = potReducer(current, { type: 'TEEN_PATTI_CALL', playerId: pid });
      state = pushUndoSnapshot(state, current);
    }

    expect(state.past).toHaveLength(MAX_UNDO_STEPS);
  });

  it('supports REBUY_DEALER and finalizeEndGame mid-round refunds for Pot and House games', () => {
    let bj = createBlackjackSession({
      id: 'bj-rebuy',
      playerNames: ['Dealer', 'Alice'],
      initialDeposit: 200,
      minStake: 50,
      isPlayerDealer: true,
    });

    bj = houseReducer(bj, { type: 'REBUY_DEALER', amount: 500 });
    expect(bj.houseBalance).toBe(700);
    expect(bj.players[0].initialDeposit).toBe(700);
    expect(isHouseGameBalanced(bj)).toBe(true);

    // Mid-round Blackjack endGame refunds active bets before locking
    bj = houseReducer(bj, { type: 'PLACE_BETS', bets: { 'p-2': 100 } });
    const endedBj = finalizeEndGame(bj);
    expect(endedBj.isEnded).toBe(true);
    expect(endedBj.players[1].balance).toBe(200);
    expect(endedBj.players[1].currentRoundBet).toBe(0);
    expect(isValidSession(endedBj)).toBe(true);
    expect(() => getRankedLeaderboard(endedBj)).not.toThrow();

    // Mid-round Pot endGame refunds pot before locking
    let tp = createPotSession({
      id: 'tp-end',
      gameType: 'teen-patti',
      playerNames: ['Alice', 'Bob'],
      initialDeposit: 500,
      minStake: 20,
    });
    tp = potReducer(tp, { type: 'START_ROUND' });
    const endedTp = finalizeEndGame(tp);
    expect(endedTp.isEnded).toBe(true);
    expect(endedTp.pot).toBe(0);
    expect(isPotGameBalanced(endedTp)).toBe(true);
    expect(isValidSession(endedTp)).toBe(true);
    expect(() => getRankedLeaderboard(endedTp)).not.toThrow();
  });
});
