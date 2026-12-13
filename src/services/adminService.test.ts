import { describe, expect, it } from 'vitest';
import { generateAdminCode } from './adminService';

describe('adminService', () => {
  it('validates redeem code format and positive amount before calling RPC', async () => {
    await expect(
      generateAdminCode({ code: 'ab', amount: 100, maxUses: 1, expiresAt: null })
    ).rejects.toThrow();

    await expect(
      generateAdminCode({ code: 'VALID_100', amount: 0, maxUses: 1, expiresAt: null })
    ).rejects.toThrow();
  });
});
