import { getSupabaseClient, isSupabaseConfigured } from '../lib/supabase';
import type { PcMatchOutcome } from '../engines/pcGameEngine';
import type { GameType } from '../types/game';

export async function recordPcMatch(params: {
  gameType: GameType;
  wager: number;
  outcome: PcMatchOutcome;
  payout: number;
}): Promise<{ newBalance: number; matchId: string }> {
  const client = getSupabaseClient();
  if (!isSupabaseConfigured || !client) {
    throw new Error('Supabase is not configured.');
  }

  if (!Number.isFinite(params.wager) || params.wager <= 0) {
    throw new Error('Wager must be a positive number.');
  }

  if (!Number.isFinite(params.payout) || params.payout < 0) {
    throw new Error('Payout must be a non-negative number.');
  }

  const { data, error } = await client.rpc('play_pc_round', {
    p_game_type: params.gameType,
    p_wager: params.wager,
    p_outcome: params.outcome,
    p_payout: params.payout,
  });

  if (error) {
    throw new Error(error.message || 'Failed to record PC match.');
  }

  if (!data || typeof data !== 'object') {
    throw new Error('Invalid response from play_pc_round.');
  }

  const payload = data as { new_balance?: unknown; match_id?: unknown };
  const newBalance = Number(payload.new_balance);
  if (!Number.isFinite(newBalance) || typeof payload.match_id !== 'string') {
    throw new Error('Malformed match settlement payload.');
  }

  return {
    newBalance,
    matchId: payload.match_id,
  };
}
