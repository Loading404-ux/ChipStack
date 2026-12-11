import { describe, expect, it } from 'vitest';
import { createBlackjackSession, houseReducer } from './houseEngine';
import { createPotSession, potReducer } from './potEngine';
import { getRankedLeaderboard, simplifyDebts } from './settlement';

describe('settlement', () => {
  it('ranks players by Net P&L and produces minimal zero-sum transfers', () => {
    let session = createPotSession({
      id: 'settle-1',
      gameType: 'teen-patti',
      playerNames: ['Alice', 'Bob', 'Carol'],
      initialDeposit: 500,
      minStake: 50,
    });

    session = potReducer(session, { type: 'START_ROUND' }); // pot = 150
    session = potReducer(session, { type: 'AWARD_POT', winnerIds: ['p-1'] }); // Alice +100, Bob -50, Carol -50

    const leaderboard = getRankedLeaderboard(session);
    expect(leaderboard.map((e) => [e.name, e.netPnL])).toEqual([
      ['Alice', 100],
      ['Bob', -50],
      ['Carol', -50],
    ]);

    const transfers = simplifyDebts(leaderboard);
    expect(transfers).toEqual([
      { from: 'Bob', to: 'Alice', amount: 50 },
      { from: 'Carol', to: 'Alice', amount: 50 },
    ]);

    const totalPos = leaderboard.filter((e) => e.netPnL > 0).reduce((s, e) => s + e.netPnL, 0);
    const totalNeg = leaderboard.filter((e) => e.netPnL < 0).reduce((s, e) => s + Math.abs(e.netPnL), 0);
    expect(totalPos).toBe(totalNeg);
  });

  it('includes House as a virtual participant in Infinite House Bank Blackjack', () => {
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
      outcomes: { 'p-1': 'win', 'p-2': 'lose' },
    });

    const leaderboard = getRankedLeaderboard(session);
    expect(leaderboard.some((e) => e.isHouse && e.netPnL === 0)).toBe(true);

    const transfers = simplifyDebts(leaderboard);
    expect(transfers).toEqual([{ from: 'Bob', to: 'Alice', amount: 100 }]);
  });
});
