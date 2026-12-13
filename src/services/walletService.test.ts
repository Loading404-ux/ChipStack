import { describe, expect, it } from 'vitest';
import { redeemCode } from './walletService';

describe('walletService', () => {
  it('rejects invalid voucher code formats before calling RPC', async () => {
    await expect(redeemCode('ab')).rejects.toThrow(/4–20/);
    await expect(redeemCode('BAD CODE!')).rejects.toThrow(/4–20/);
  });
});
