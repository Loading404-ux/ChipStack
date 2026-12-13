import { describe, expect, it } from 'vitest';
import { recordPcMatch } from './pcMatchService';

describe('pcMatchService', () => {
  it('rejects non-positive wagers and negative payouts', async () => {
    await expect(
      recordPcMatch({ gameType: 'blackjack', wager: 0, outcome: 'pc_win', payout: 0 })
    ).rejects.toThrow();
    await expect(
      recordPcMatch({ gameType: 'blackjack', wager: 50, outcome: 'pc_win', payout: -10 })
    ).rejects.toThrow();
  });
});
