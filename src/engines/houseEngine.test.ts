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

  it('supports DOUBLE_DOWN on locked Blackjack bets with zero-sum conservation', () => {
    let session = createBlackjackSession({
      id: 'bj-dd',
      playerNames: ['Alice', 'Short'],
      initialDeposit: 150,
      minStake: 50,
      isPlayerDealer: false,
    });

    session = houseReducer(session, {
      type: 'PLACE_BETS',
      bets: { 'p-1': 50, 'p-2': 100 },
    });

    // Alice has 100 left -> can double 50 to 100
    session = houseReducer(session, { type: 'DOUBLE_DOWN', playerId: 'p-1' });
    expect(session.players[0].currentRoundBet).toBe(100);
    expect(session.players[0].balance).toBe(50);

    // Short has 50 left < 100 bet -> DOUBLE_DOWN is rejected
    const unchanged = houseReducer(session, { type: 'DOUBLE_DOWN', playerId: 'p-2' });
    expect(unchanged).toBe(session);
    expect(isHouseGameBalanced(session)).toBe(true);
  });

  it('supports SPLIT_PAIR into .1/.2 hands with independent outcomes and PLACE_INSURANCE (2:1)', () => {
    let session = createBlackjackSession({
      id: 'bj-split-ins',
      playerNames: ['Sayan', 'Bob'],
      initialDeposit: 400,
      minStake: 50,
      isPlayerDealer: false,
    });

    session = houseReducer(session, {
      type: 'PLACE_BETS',
      bets: { 'p-1': 100, 'p-2': 100 },
    });

    // Sayan splits pair -> Sayan.1 (100) & Sayan.2 (100), balance 200
    session = houseReducer(session, { type: 'SPLIT_PAIR', playerId: 'p-1' });
    expect(session.players[0].splitHands).toEqual([
      { id: 'p-1.1', name: 'Sayan.1', bet: 100 },
      { id: 'p-1.2', name: 'Sayan.2', bet: 100 },
    ]);
    expect(session.players[0].currentRoundBet).toBe(200);
    expect(session.players[0].balance).toBe(200);
    expect(isHouseGameBalanced(session)).toBe(true);

    // Re-split Sayan.1 -> Sayan.1.1 (100), Sayan.1.2 (100), Sayan.2 (100), balance 100
    session = houseReducer(session, { type: 'SPLIT_PAIR', playerId: 'p-1.1' });
    expect(session.players[0].splitHands).toEqual([
      { id: 'p-1.1.1', name: 'Sayan.1.1', bet: 100 },
      { id: 'p-1.1.2', name: 'Sayan.1.2', bet: 100 },
      { id: 'p-1.2', name: 'Sayan.2', bet: 100 },
    ]);
    expect(session.players[0].currentRoundBet).toBe(300);
    expect(session.players[0].balance).toBe(100);
    expect(isHouseGameBalanced(session)).toBe(true);

    // Double down Sayan.1.1 from 100 to 200 (balance 0)
    session = houseReducer(session, { type: 'DOUBLE_DOWN', playerId: 'p-1.1.1' });
    expect(session.players[0].splitHands?.[0].bet).toBe(200);
    expect(session.players[0].balance).toBe(0);
    expect(isHouseGameBalanced(session)).toBe(true);

    // Bob takes insurance (50% of 100 = 50 -> balance 250, insuranceBet 50)
    session = houseReducer(session, { type: 'PLACE_INSURANCE', playerId: 'p-2' });
    expect(session.players[1].insuranceBet).toBe(50);
    expect(session.players[1].balance).toBe(250);
    expect(isHouseGameBalanced(session)).toBe(true);

    // Dealer has BJ -> Insurance pays 2:1 (+100 profit, +150 returned to Bob, houseBalance -100)
    session = houseReducer(session, {
      type: 'RESOLVE_INSURANCE',
      dealerHasBlackjack: true,
    });
    expect(session.players[1].balance).toBe(400);
    expect(session.players[1].insuranceBet).toBe(0);
    expect(session.houseBalance).toBe(-100);

    // Sayan.1.1 wins (+200 profit -> +400), Sayan.1.2 loses (-100), Sayan.2 wins (+100 -> +200), Bob pushes (+100 -> 500)
    session = houseReducer(session, {
      type: 'RESOLVE_HAND',
      outcomes: {
        'p-1.1.1': 'win',
        'p-1.1.2': 'lose',
        'p-1.2': 'win',
        'p-2': 'push',
      },
    });
    expect(session.players[0].balance).toBe(600);
    expect(session.players[0].splitHands).toBeUndefined();
    expect(session.players[1].balance).toBe(500);
    expect(session.houseBalance).toBe(-300);
    expect(isHouseGameBalanced(session)).toBe(true);
  });
});
