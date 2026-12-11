import { describe, expect, it } from 'vitest';
import {
  createBlackjackSession,
  hasDealerLiabilityWarning,
  houseReducer,
  isHouseGameBalanced,
} from './houseEngine';

describe('houseEngine', () => {
  it('pays 3:2 Blackjack, 1:1 Win, Push, and Lose with exact zero-sum conservation', () => {
    let session = createBlackjackSession({
      id: 'bj-1',
      playerNames: ['Alice', 'Bob', 'Carol', 'Dave'],
      initialDeposit: 1000,
      minStake: 50,
      isPlayerDealer: false,
    });

    expect(isHouseGameBalanced(session)).toBe(true);

    session = houseReducer(session, {
      type: 'PLACE_BETS',
      bets: { 'p-1': 100, 'p-2': 100, 'p-3': 100, 'p-4': 100 },
    });
    expect(isHouseGameBalanced(session)).toBe(true);

    session = houseReducer(session, {
      type: 'RESOLVE_HAND',
      outcomes: {
        'p-1': 'blackjack', // +150 profit -> 1150
        'p-2': 'win',       // +100 profit -> 1100
        'p-3': 'push',      // 0 profit -> 1000
        'p-4': 'lose',      // -100 -> 900
      },
    });

    expect(session.players[0].balance).toBe(1150);
    expect(session.players[1].balance).toBe(1100);
    expect(session.players[2].balance).toBe(1000);
    expect(session.players[3].balance).toBe(900);
    // House Net P&L = -150 - 100 + 0 + 100 = -150
    expect(session.houseBalance).toBe(-150);
    expect(isHouseGameBalanced(session)).toBe(true);
  });

  it('tracks assigned player dealer stack and warns when liability exceeds houseBalance', () => {
    let session = createBlackjackSession({
      id: 'bj-pd',
      playerNames: ['DealerPlayer', 'P2', 'P3'],
      initialDeposit: 200,
      minStake: 50,
      isPlayerDealer: true,
    });

    expect(session.houseBalance).toBe(200);
    expect(session.players).toHaveLength(2);
    expect(isHouseGameBalanced(session)).toBe(true);

    session = houseReducer(session, {
      type: 'PLACE_BETS',
      bets: { 'p-2': 150, 'p-3': 150 },
    });

    // Potential 3:2 liability = 225 + 225 = 450 > 200
    expect(hasDealerLiabilityWarning(session)).toBe(true);
    expect(isHouseGameBalanced(session)).toBe(true);
  });
});
