import { describe, expect, it } from 'vitest';
import {
  createBlackjackSession,
  hasDealerLiabilityWarning,
  houseReducer,
  isHouseGameBalanced,
} from './houseEngine';

describe('houseEngine', () => {
  it('pays 3:2 Blackjack (including odd floor rounding), 1:1 Win, Push, and Lose with zero-sum conservation', () => {
    let session = createBlackjackSession({
      id: 'bj-1',
      playerNames: ['Alice', 'Bob', 'Carol', 'Dave'],
      initialDeposit: 1000,
      minStake: 25,
      isPlayerDealer: false,
    });

    expect(isHouseGameBalanced(session)).toBe(true);

    session = houseReducer(session, {
      type: 'PLACE_BETS',
      bets: { 'p-1': 25, 'p-2': 100, 'p-3': 100, 'p-4': 100 },
    });
    expect(isHouseGameBalanced(session)).toBe(true);

    session = houseReducer(session, {
      type: 'RESOLVE_HAND',
      outcomes: {
        'p-1': 'blackjack', // floor(1.5 * 25) = 37 profit -> 1037
        'p-2': 'win',       // +100 profit -> 1100
        'p-3': 'push',      // 0 profit -> 1000
        'p-4': 'lose',      // -100 -> 900
      },
    });

    expect(session.players[0].balance).toBe(1037);
    expect(session.players[1].balance).toBe(1100);
    expect(session.players[2].balance).toBe(1000);
    expect(session.players[3].balance).toBe(900);
    expect(session.houseBalance).toBe(-37);
    expect(isHouseGameBalanced(session)).toBe(true);
  });

  it('preserves all-in bets on sequential PLACE_BETS, refunds overwritten bets, and validates minStake/NaN', () => {
    let session = createBlackjackSession({
      id: 'bj-seq',
      playerNames: ['Short', 'Deep'],
      initialDeposit: 100,
      minStake: 50,
      isPlayerDealer: false,
    });

    // Reject NaN or sub-minimum bet when player has >= minStake
    expect(houseReducer(session, { type: 'PLACE_BETS', bets: { 'p-1': Number.NaN } })).toBe(session);
    expect(houseReducer(session, { type: 'PLACE_BETS', bets: { 'p-1': 10 } })).toBe(session);

    // Short goes all-in with 100
    session = houseReducer(session, { type: 'PLACE_BETS', bets: { 'p-1': 100 } });
    expect(session.players[0].status).toBe('all-in');
    expect(session.players[0].currentRoundBet).toBe(100);

    // Updating Deep's bet must preserve Short's all-in bet
    session = houseReducer(session, { type: 'PLACE_BETS', bets: { 'p-2': 50 } });
    expect(session.players[0].currentRoundBet).toBe(100);
    expect(session.players[1].balance).toBe(50);

    // Changing Deep's bet from 50 to 80 refunds 50 first (balance 20, bet 80)
    session = houseReducer(session, { type: 'PLACE_BETS', bets: { 'p-2': 80 } });
    expect(session.players[1].balance).toBe(20);
    expect(session.players[1].currentRoundBet).toBe(80);
    expect(isHouseGameBalanced(session)).toBe(true);
  });

  it('tracks assigned player dealer stack, RESOLVE_HAND, bust status, and liability warning boundaries', () => {
    let session = createBlackjackSession({
      id: 'bj-pd',
      playerNames: ['DealerPlayer', 'P2', 'P3'],
      initialDeposit: 200,
      minStake: 50,
      isPlayerDealer: true,
    });

    expect(session.houseBalance).toBe(200);
    expect(session.players).toHaveLength(3);
    expect(session.players[0].isDealer).toBe(true);
    expect(hasDealerLiabilityWarning(session)).toBe(false);
    expect(isHouseGameBalanced(session)).toBe(true);

    // Safe bets: 50 + 50 -> max liability 150 <= 200
    session = houseReducer(session, {
      type: 'PLACE_BETS',
      bets: { 'p-2': 50, 'p-3': 50 },
    });
    expect(hasDealerLiabilityWarning(session)).toBe(false);

    // High bets: 150 + 200 -> max liability = 225 + 300 = 525 > 200
    session = houseReducer(session, {
      type: 'PLACE_BETS',
      bets: { 'p-2': 150, 'p-3': 200 },
    });
    expect(hasDealerLiabilityWarning(session)).toBe(true);
    expect(isHouseGameBalanced(session)).toBe(true);

    // Resolve: P2 wins (+150), P3 loses (-200) -> Dealer nets +50 -> houseBalance = 250
    session = houseReducer(session, {
      type: 'RESOLVE_HAND',
      outcomes: { 'p-2': 'win', 'p-3': 'lose' },
    });
    expect(session.houseBalance).toBe(250);
    expect(session.players[1].balance).toBe(350);
    expect(session.players[2].balance).toBe(0);
    expect(session.players[2].status).toBe('bust');
    expect(isHouseGameBalanced(session)).toBe(true);
  });

  it('refunds active bets via CANCEL_BETS with zero-sum conservation', () => {
    let session = createBlackjackSession({
      id: 'bj-cancel',
      playerNames: ['Alice', 'Bob'],
      initialDeposit: 300,
      minStake: 50,
      isPlayerDealer: false,
    });

    session = houseReducer(session, {
      type: 'PLACE_BETS',
      bets: { 'p-1': 100, 'p-2': 300 },
    });
    expect(session.players[1].status).toBe('all-in');

    session = houseReducer(session, { type: 'CANCEL_BETS' });
    expect(session.players[0].balance).toBe(300);
    expect(session.players[1].balance).toBe(300);
    expect(session.players[1].status).toBe('active');
    expect(isHouseGameBalanced(session)).toBe(true);
  });
});
