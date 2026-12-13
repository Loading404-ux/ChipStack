import { getSupabaseClient, isSupabaseConfigured } from '../lib/supabase';

export interface WalletProfile {
  id: string;
  email: string | null;
  display_name: string | null;
  wallet_balance: number;
  role: 'player' | 'admin';
  is_frozen: boolean;
}

export interface WalletTransaction {
  id: string;
  tx_type:
    | 'redeem_code'
    | 'pc_bet_debit'
    | 'pc_win_credit'
    | 'admin_credit'
    | 'admin_debit';
  amount: number;
  balance_after: number;
  reference_note: string | null;
  created_at: string;
}

export async function fetchWalletState(
  explicitUserId?: string,
  clerkFallback?: { email?: string | null; displayName?: string | null }
): Promise<WalletProfile | null> {
  const client = getSupabaseClient();
  if (!isSupabaseConfigured || !client) return null;
  let targetUserId = explicitUserId;
  if (!targetUserId) {
    const {
      data: { user },
    } = await client.auth.getUser();
    if (!user) return null;
    targetUserId = user.id;
  }

  const { data, error } = await client
    .from('profiles')
    .select('id, email, display_name, wallet_balance, role, is_frozen')
    .eq('id', targetUserId)
    .maybeSingle();

  if (error) throw new Error(error.message || 'Failed to load wallet profile.');

  let profileRow = data;
  if (!profileRow && clerkFallback) {
    const { data: upserted, error: upsertErr } = await client
      .from('profiles')
      .upsert(
        {
          id: targetUserId,
          email: clerkFallback.email ?? null,
          display_name: clerkFallback.displayName ?? 'Player',
        },
        { onConflict: 'id' }
      )
      .select('id, email, display_name, wallet_balance, role, is_frozen')
      .maybeSingle();

    if (upsertErr) {
      throw new Error(upsertErr.message || 'Failed to initialize wallet profile.');
    }
    profileRow = upserted;
  }

  if (!profileRow) return null;
  return {
    id: profileRow.id,
    email: profileRow.email,
    display_name: profileRow.display_name,
    wallet_balance: Number(profileRow.wallet_balance ?? 0),
    role: profileRow.role === 'admin' ? 'admin' : 'player',
    is_frozen: Boolean(profileRow.is_frozen),
  };
}

export async function fetchWalletTransactions(
  userId?: string
): Promise<WalletTransaction[]> {
  const client = getSupabaseClient();
  if (!isSupabaseConfigured || !client) return [];
  let targetUserId = userId;
  if (!targetUserId) {
    const {
      data: { user },
    } = await client.auth.getUser();
    if (!user) return [];
    targetUserId = user.id;
  }

  const { data, error } = await client
    .from('wallet_transactions')
    .select('id, tx_type, amount, balance_after, reference_note, created_at')
    .eq('user_id', targetUserId)
    .order('created_at', { ascending: false })
    .limit(30);

  if (error) throw new Error(error.message || 'Failed to load wallet transactions.');
  if (!data) return [];
  return data.map((row) => ({
    id: row.id,
    tx_type: row.tx_type,
    amount: Number(row.amount),
    balance_after: Number(row.balance_after),
    reference_note: row.reference_note,
    created_at: row.created_at,
  }));
}

export async function redeemCode(
  rawCode: string
): Promise<{ newBalance: number; creditedAmount: number }> {
  const client = getSupabaseClient();
  if (!isSupabaseConfigured || !client) {
    throw new Error('Supabase is not configured.');
  }

  const cleanCode = rawCode.trim().toUpperCase();
  if (!/^[A-Z0-9_-]{4,20}$/.test(cleanCode)) {
    throw new Error('Code must be 4–20 letters, numbers, underscores, or hyphens.');
  }

  const { data, error } = await client.rpc('redeem_voucher_code', {
    p_code: cleanCode,
  });

  if (error) {
    throw new Error(error.message || 'Failed to redeem code.');
  }

  const payload = data as { new_balance: number; credited_amount: number };
  return {
    newBalance: Number(payload.new_balance),
    creditedAmount: Number(payload.credited_amount),
  };
}
