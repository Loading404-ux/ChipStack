import { describe, expect, it } from 'vitest';
import { createBlackjackSession, houseReducer } from '../../engines/houseEngine';
import { getRankedLeaderboard, simplifyDebts } from '../../engines/settlement';
import { buildSummaryText, formatCurrency, formatSignedRupees } from './LeaderboardView';

describe('LeaderboardView helpers', () => {
  it('formats negative and positive currency values cleanly', () => {
    expect(formatCurrency(-150)).toBe('-₹150');
    expect(formatCurrency(0)).toBe('₹0');
    expect(formatCurrency(250)).toBe('₹250');

    expect(formatSignedRupees(100)).toBe('+₹100');
    expect(formatSignedRupees(-50)).toBe('-₹50');
    expect(formatSignedRupees(0)).toBe('₹0');
  });

  it('builds WhatsApp summary text with negative House finalBalance formatted properly', () => {
    let session = createBlackjackSession({
      id: 'bj-summary',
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
      outcomes: { 'p-1': 'blackjack', 'p-2': 'win' },
    });

    const ranked = getRankedLeaderboard(session);
    const transfers = simplifyDebts(ranked);
    const text = buildSummaryText({
      title: 'Blackjack',
      roundsCompleted: 1,
      totalBuyIn: 1000,
      ranked,
      transfers,
    });

    expect(text).toContain('House: -₹250 (Final: -₹250)');
    expect(text).toContain('• House -> Alice: ₹150');
    expect(text).toContain('• House -> Bob: ₹100');
  });
});
