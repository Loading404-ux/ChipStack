import { describe, expect, it } from 'vitest';
import { createBlackjackSession, houseReducer } from './houseEngine';
import { createPotSession, potReducer } from './potEngine';
import { getRankedLeaderboard, simplifyDebts } from './settlement';

describe('settlement', () => {
  it('ranks players by Net P&L, applies tie-breakers, and produces minimal zero-sum transfers', () => {
    let session = createPotSession({
      id: 'settle-1',
      gameType: 'teen-patti',
      playerNames: ['Alice', 'Zack', 'Bob'],
      initialDeposit: 500,
      minStake: 50,
    });

    session = potReducer(session, { type: 'START_ROUND' }); // pot = 150
    session = potReducer(session, { type: 'AWARD_POT', winnerIds: ['p-1'] }); // Alice +100, Zack -50, Bob -50

    const leaderboard = getRankedLeaderboard(session);
    // Zack & Bob tie at -50 P&L and 450 finalBalance -> alphabetical: Bob before Zack
    expect(leaderboard.map((e) => [e.name, e.netPnL])).toEqual([
      ['Alice', 100],
      ['Bob', -50],
      ['Zack', -50],
    ]);

    const transfers = simplifyDebts(leaderboard);
    expect(transfers).toEqual([
      { from: 'Bob', to: 'Alice', amount: 50 },
      { from: 'Zack', to: 'Alice', amount: 50 },
    ]);
  });

  it('includes House with non-zero P&L in Infinite House Bank Blackjack', () => {
    let session = createBlackjackSession({
      id: 'bj-settle',
      playerNames: ['Alice', 'Bob'],
      initialDeposit: 500,
      minStake: 50,
      isPlayerDealer: false,
    });

    session = houseReducer(session, {
      type: 'PLACE_BETS',
      bets: { 'p-1': 100, 'p-2': 100 },
    });
    session = houseReducer(session, {
      type: 'RESOLVE_HAND',
      outcomes: { 'p-1': 'lose', 'p-2': 'lose' },
    });

    const leaderboard = getRankedLeaderboard(session);
    expect(leaderboard[0]).toMatchObject({ name: 'House', netPnL: 200, isHouse: true });

    const transfers = simplifyDebts(leaderboard);
    expect(transfers).toEqual([
      { from: 'Alice', to: 'House', amount: 100 },
      { from: 'Bob', to: 'House', amount: 100 },
    ]);
  });

  it('includes Assigned Player-Dealer in leaderboard and Who-Pays-Whom settlement', () => {
    let session = createBlackjackSession({
      id: 'bj-pd-settle',
      playerNames: ['Dealer', 'Alice', 'Bob'],
      initialDeposit: 500,
      minStake: 50,
      isPlayerDealer: true,
    });

    session = houseReducer(session, {
      type: 'PLACE_BETS',
      bets: { 'p-2': 100, 'p-3': 50 },
    });
    session = houseReducer(session, {
      type: 'RESOLVE_HAND',
      outcomes: { 'p-2': 'win', 'p-3': 'win' },
    });

    const leaderboard = getRankedLeaderboard(session);
    expect(leaderboard.map((e) => [e.name, e.netPnL])).toEqual([
      ['Alice', 100],
      ['Bob', 50],
      ['Dealer', -150],
    ]);

    const transfers = simplifyDebts(leaderboard);
    expect(transfers).toEqual([
      { from: 'Dealer', to: 'Alice', amount: 100 },
      { from: 'Dealer', to: 'Bob', amount: 50 },
    ]);
  });

  it('handles 4+ player greedy re-sorting and rejects unsettled mid-round sessions', () => {
    const transfers = simplifyDebts([
      { id: '1', name: 'C1', initialDeposit: 100, finalBalance: 190, netPnL: 90 },
      { id: '2', name: 'C2', initialDeposit: 100, finalBalance: 160, netPnL: 60 },
      { id: '3', name: 'D1', initialDeposit: 100, finalBalance: 20, netPnL: -80 },
      { id: '4', name: 'D2', initialDeposit: 100, finalBalance: 30, netPnL: -70 },
    ]);

    expect(transfers).toEqual([
      { from: 'D1', to: 'C1', amount: 80 },
      { from: 'D2', to: 'C2', amount: 60 },
      { from: 'D2', to: 'C1', amount: 10 },
    ]);

    let activePot = createPotSession({
      id: 'unsettled',
      gameType: 'teen-patti',
      playerNames: ['A', 'B'],
      initialDeposit: 500,
      minStake: 50,
    });
    activePot = potReducer(activePot, { type: 'START_ROUND' });
    expect(() => getRankedLeaderboard(activePot)).toThrow();
  });
});
