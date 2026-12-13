import { isSupabaseConfigured, supabase } from '../lib/supabase';

export interface AdminRedeemCode {
  id: string;
  code: string;
  amount: number;
  max_uses: number;
  uses_count: number;
  expires_at: string | null;
  is_active: boolean;
  created_at: string;
}

export interface AdminUserProfile {
  id: string;
  email: string | null;
  display_name: string | null;
  wallet_balance: number;
  role: 'player' | 'admin';
  is_frozen: boolean;
  created_at: string;
}

export interface AdminPcMatch {
  id: string;
  user_id: string;
  game_type: 'teen-patti' | 'poker' | 'blackjack' | 'bluff';
  player_wager: number;
  player_payout: number;
  house_net_pnl: number;
  outcome: 'player_win' | 'blackjack_win' | 'pc_win' | 'push';
  created_at: string;
}

export async function fetchAdminCodes(): Promise<AdminRedeemCode[]> {
  if (!isSupabaseConfigured || !supabase) return [];
  const { data, error } = await supabase
    .from('redeem_codes')
    .select('id, code, amount, max_uses, uses_count, expires_at, is_active, created_at')
    .order('created_at', { ascending: false });

  if (error) throw new Error(error.message || 'Failed to load redeem codes.');
  return (data ?? []).map((row) => ({
    ...row,
    amount: Number(row.amount),
  }));
}

export async function generateAdminCode(params: {
  code: string;
  amount: number;
  maxUses: number;
  expiresAt: string | null;
}): Promise<AdminRedeemCode> {
  if (!isSupabaseConfigured || !supabase) {
    throw new Error('Supabase is not configured.');
  }
  const cleanCode = params.code.trim().toUpperCase();
  if (!/^[A-Z0-9_-]{4,20}$/.test(cleanCode)) {
    throw new Error('Code must be 4–20 uppercase letters, numbers, underscores, or hyphens.');
  }
  if (!Number.isFinite(params.amount) || params.amount <= 0) {
    throw new Error('Amount must be greater than 0.');
  }

  const { data, error } = await supabase.rpc('admin_generate_code', {
    p_code: cleanCode,
    p_amount: params.amount,
    p_max_uses: params.maxUses,
    p_expires_at: params.expiresAt,
  });

  if (error) throw new Error(error.message || 'Failed to generate code.');
  const row = data as AdminRedeemCode;
  return { ...row, amount: Number(row.amount) };
}

export async function toggleCodeActive(codeId: string, isActive: boolean): Promise<void> {
  if (!isSupabaseConfigured || !supabase) {
    throw new Error('Supabase is not configured.');
  }
  const { error } = await supabase.rpc('admin_toggle_code_active', {
    p_code_id: codeId,
    p_is_active: isActive,
  });
  if (error) throw new Error(error.message || 'Failed to update code status.');
}

export async function fetchAdminUsers(): Promise<AdminUserProfile[]> {
  if (!isSupabaseConfigured || !supabase) return [];
  const { data, error } = await supabase
    .from('profiles')
    .select('id, email, display_name, wallet_balance, role, is_frozen, created_at')
    .order('created_at', { ascending: false });

  if (error) throw new Error(error.message || 'Failed to load users.');
  return (data ?? []).map((row) => ({
    ...row,
    wallet_balance: Number(row.wallet_balance ?? 0),
    role: row.role === 'admin' ? 'admin' : 'player',
    is_frozen: Boolean(row.is_frozen),
  }));
}

export async function adjustUserBalance(params: {
  targetUserId: string;
  delta: number;
  note: string;
}): Promise<number> {
  if (!isSupabaseConfigured || !supabase) {
    throw new Error('Supabase is not configured.');
  }
  const { data, error } = await supabase.rpc('admin_adjust_user_balance', {
    p_target_user_id: params.targetUserId,
    p_delta: params.delta,
    p_note: params.note.trim(),
  });
  if (error) throw new Error(error.message || 'Failed to adjust balance.');
  return Number((data as { new_balance: number }).new_balance);
}

export async function toggleUserFreeze(targetUserId: string, freeze: boolean): Promise<void> {
  if (!isSupabaseConfigured || !supabase) {
    throw new Error('Supabase is not configured.');
  }
  const { error } = await supabase.rpc('admin_toggle_user_freeze', {
    p_target_user_id: targetUserId,
    p_freeze: freeze,
  });
  if (error) throw new Error(error.message || 'Failed to update freeze status.');
}

export async function fetchHouseMatches(): Promise<AdminPcMatch[]> {
  if (!isSupabaseConfigured || !supabase) return [];
  const { data, error } = await supabase
    .from('pc_matches')
    .select('id, user_id, game_type, player_wager, player_payout, house_net_pnl, outcome, created_at')
    .order('created_at', { ascending: false });

  if (error) throw new Error(error.message || 'Failed to load house matches.');
  return (data ?? []).map((row) => ({
    ...row,
    player_wager: Number(row.player_wager),
    player_payout: Number(row.player_payout),
    house_net_pnl: Number(row.house_net_pnl),
  }));
}
