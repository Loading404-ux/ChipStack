-- 002_wallet_pc_admin.sql
-- Hardened Wallet, Redeem Codes, 1v1 PC Matches, RLS Policies, and Atomic SECURITY DEFINER RPCs.

-- 1. Extend public.profiles with wallet_balance, role, and is_frozen
alter table public.profiles
  add column if not exists wallet_balance numeric(12,2) not null default 0 check (wallet_balance >= 0),
  add column if not exists role text not null default 'player' check (role in ('player', 'admin')),
  add column if not exists is_frozen boolean not null default false;

-- Security rule: Zero client-side writes to wallet_balance, role, or is_frozen
revoke insert, update, delete on public.profiles from anon;
revoke insert, update, delete on public.profiles from authenticated;
grant update (display_name, avatar_url) on public.profiles to authenticated;

-- Admin helper check (SECURITY DEFINER to avoid recursive RLS evaluation)
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin'
  );
$$;

drop policy if exists "profiles_select_admin" on public.profiles;
create policy "profiles_select_admin"
  on public.profiles
  for select
  to authenticated
  using (public.is_admin());

-- 2. Redeem Codes (admin-only SELECT; players interact exclusively via redeem_voucher_code RPC)
create table if not exists public.redeem_codes (
  id uuid primary key default gen_random_uuid(),
  code text unique not null check (code ~ '^[A-Z0-9_-]{4,20}$'),
  amount numeric(12,2) not null check (amount > 0),
  max_uses int not null default 1 check (max_uses >= 1),
  uses_count int not null default 0 check (uses_count >= 0 and uses_count <= max_uses),
  expires_at timestamptz null,
  is_active boolean not null default true,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);

alter table public.redeem_codes enable row level security;
revoke all on public.redeem_codes from anon;
revoke insert, update, delete on public.redeem_codes from authenticated;

drop policy if exists "redeem_codes_admin_select" on public.redeem_codes;
create policy "redeem_codes_admin_select"
  on public.redeem_codes
  for select
  to authenticated
  using (public.is_admin());

-- 3. Redeem Claims (prevents duplicate claims by the same user)
create table if not exists public.redeem_claims (
  id uuid primary key default gen_random_uuid(),
  code_id uuid not null references public.redeem_codes(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  amount numeric(12,2) not null check (amount > 0),
  claimed_at timestamptz not null default now(),
  unique (code_id, user_id)
);

alter table public.redeem_claims enable row level security;
revoke all on public.redeem_claims from anon;
revoke insert, update, delete on public.redeem_claims from authenticated;

drop policy if exists "redeem_claims_select_own_or_admin" on public.redeem_claims;
create policy "redeem_claims_select_own_or_admin"
  on public.redeem_claims
  for select
  to authenticated
  using (auth.uid() = user_id or public.is_admin());

-- 4. Append-Only Wallet Transactions Ledger
create table if not exists public.wallet_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  tx_type text not null check (
    tx_type in ('redeem_code', 'pc_bet_debit', 'pc_win_credit', 'admin_credit', 'admin_debit')
  ),
  amount numeric(12,2) not null,
  balance_after numeric(12,2) not null check (balance_after >= 0),
  reference_note text,
  created_at timestamptz not null default now()
);

alter table public.wallet_transactions enable row level security;
revoke all on public.wallet_transactions from anon;
revoke insert, update, delete on public.wallet_transactions from authenticated;

drop policy if exists "wallet_transactions_select_own_or_admin" on public.wallet_transactions;
create policy "wallet_transactions_select_own_or_admin"
  on public.wallet_transactions
  for select
  to authenticated
  using (auth.uid() = user_id or public.is_admin());

-- 5. PC Matches (1v1 vs. House Revenue & P&L Source of Truth)
create table if not exists public.pc_matches (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  game_type text not null check (game_type in ('teen-patti', 'poker', 'blackjack', 'bluff')),
  player_wager numeric(12,2) not null check (player_wager > 0),
  player_payout numeric(12,2) not null default 0 check (player_payout >= 0),
  house_net_pnl numeric(12,2) not null,
  outcome text not null check (outcome in ('player_win', 'blackjack_win', 'pc_win', 'push')),
  created_at timestamptz not null default now()
);

alter table public.pc_matches enable row level security;
revoke all on public.pc_matches from anon;
revoke insert, update, delete on public.pc_matches from authenticated;

drop policy if exists "pc_matches_select_admin" on public.pc_matches;
drop policy if exists "pc_matches_select_own_or_admin" on public.pc_matches;
create policy "pc_matches_select_admin"
  on public.pc_matches
  for select
  to authenticated
  using (public.is_admin());

-- ============================================================================
-- 6. Atomic SECURITY DEFINER RPC Functions
-- ============================================================================

-- 6a. Redeem Voucher Code (single-transaction atomic lock)
create or replace function public.redeem_voucher_code(p_code text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_clean_code text := upper(trim(coalesce(p_code, '')));
  v_is_frozen boolean;
  v_code_row public.redeem_codes%rowtype;
  v_new_balance numeric(12,2);
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  if v_clean_code !~ '^[A-Z0-9_-]{4,20}$' then
    raise exception 'Invalid voucher code format';
  end if;

  select is_frozen into v_is_frozen
  from public.profiles
  where id = v_user_id
  for update;

  if not found then
    raise exception 'User profile not found';
  end if;

  if v_is_frozen then
    raise exception 'Account is frozen';
  end if;

  -- Atomic single-statement lock on redeem_codes
  update public.redeem_codes
  set uses_count = uses_count + 1
  where code = v_clean_code
    and is_active = true
    and uses_count < max_uses
    and (expires_at is null or expires_at > now())
  returning * into v_code_row;

  if not found then
    raise exception 'Code is invalid, expired, or exhausted';
  end if;

  -- Prevent same user from claiming a multi-use code twice
  begin
    insert into public.redeem_claims (code_id, user_id, amount)
    values (v_code_row.id, v_user_id, v_code_row.amount);
  exception when unique_violation then
    raise exception 'You have already claimed this code';
  end;

  update public.profiles
  set wallet_balance = wallet_balance + v_code_row.amount
  where id = v_user_id
  returning wallet_balance into v_new_balance;

  insert into public.wallet_transactions (user_id, tx_type, amount, balance_after, reference_note)
  values (
    v_user_id,
    'redeem_code',
    v_code_row.amount,
    v_new_balance,
    'Redeemed code ' || v_code_row.code
  );

  return jsonb_build_object(
    'new_balance', v_new_balance,
    'credited_amount', v_code_row.amount
  );
end;
$$;

-- 6b. Play 1v1 PC Round (atomic debit + payout + match log)
create or replace function public.play_pc_round(
  p_game_type text,
  p_wager numeric,
  p_outcome text,
  p_payout numeric
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_profile public.profiles%rowtype;
  v_wager numeric(12,2);
  v_payout numeric(12,2);
  v_after_debit numeric(12,2);
  v_new_balance numeric(12,2);
  v_match_id uuid;
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  if p_game_type not in ('teen-patti', 'poker', 'blackjack', 'bluff') then
    raise exception 'Unsupported game type';
  end if;

  if p_outcome not in ('player_win', 'blackjack_win', 'pc_win', 'push') then
    raise exception 'Invalid match outcome';
  end if;

  if p_wager is null or p_wager = 'NaN'::numeric or p_wager = 'Infinity'::numeric or p_wager = '-Infinity'::numeric
     or p_payout is null or p_payout = 'NaN'::numeric or p_payout = 'Infinity'::numeric or p_payout = '-Infinity'::numeric then
    raise exception 'Invalid numeric wager or payout';
  end if;

  v_wager := round(p_wager, 2);
  v_payout := round(p_payout, 2);

  if v_wager <= 0 or v_payout < 0 then
    raise exception 'Invalid wager or payout amount';
  end if;

  -- Enforce outcome-to-payout bounds
  if p_outcome = 'pc_win' and v_payout <> 0 then
    raise exception 'pc_win payout must be 0';
  elsif p_outcome = 'push' and v_payout <> v_wager then
    raise exception 'push payout must equal wager';
  elsif p_outcome = 'player_win' and (v_payout <= 0 or v_payout > 2 * v_wager) then
    raise exception 'player_win payout out of bounds';
  elsif p_outcome = 'blackjack_win' and (v_payout <= 0 or v_payout > v_wager + floor(1.5 * v_wager)) then
    raise exception 'blackjack_win payout out of bounds';
  end if;

  select * into v_profile
  from public.profiles
  where id = v_user_id
  for update;

  if not found then
    raise exception 'User profile not found';
  end if;

  if v_profile.is_frozen then
    raise exception 'Account is frozen';
  end if;

  if v_profile.wallet_balance < v_wager then
    raise exception 'Insufficient wallet balance';
  end if;

  v_after_debit := v_profile.wallet_balance - v_wager;
  v_new_balance := v_after_debit + v_payout;

  update public.profiles
  set wallet_balance = v_new_balance
  where id = v_user_id;

  insert into public.pc_matches (user_id, game_type, player_wager, player_payout, house_net_pnl, outcome)
  values (v_user_id, p_game_type, v_wager, v_payout, v_wager - v_payout, p_outcome)
  returning id into v_match_id;

  insert into public.wallet_transactions (user_id, tx_type, amount, balance_after, reference_note)
  values (
    v_user_id,
    'pc_bet_debit',
    -v_wager,
    v_after_debit,
    'PC Match bet (' || p_game_type || ')'
  );

  if v_payout > 0 then
    insert into public.wallet_transactions (user_id, tx_type, amount, balance_after, reference_note)
    values (
      v_user_id,
      'pc_win_credit',
      v_payout,
      v_new_balance,
      'PC Match payout (' || p_game_type || ' • ' || p_outcome || ')'
    );
  end if;

  return jsonb_build_object(
    'new_balance', v_new_balance,
    'match_id', v_match_id
  );
end;
$$;

-- 6c. Admin: Generate Redeem Code
create or replace function public.admin_generate_code(
  p_code text,
  p_amount numeric,
  p_max_uses int default 1,
  p_expires_at timestamptz default null
)
returns public.redeem_codes
language plpgsql
security definer
set search_path = public
as $$
declare
  v_clean_code text := upper(trim(coalesce(p_code, '')));
  v_inserted public.redeem_codes%rowtype;
begin
  if not public.is_admin() then
    raise exception 'Unauthorized: admin role required';
  end if;

  if v_clean_code !~ '^[A-Z0-9_-]{4,20}$' then
    raise exception 'Code must be 4-20 uppercase alphanumeric, underscore, or hyphen characters';
  end if;

  if p_amount is null or p_amount = 'NaN'::numeric or p_amount = 'Infinity'::numeric or p_amount <= 0 then
    raise exception 'Amount must be greater than 0';
  end if;

  if p_max_uses is null or p_max_uses < 1 then
    raise exception 'Max uses must be at least 1';
  end if;

  insert into public.redeem_codes (code, amount, max_uses, expires_at, created_by)
  values (v_clean_code, p_amount, p_max_uses, p_expires_at, auth.uid())
  returning * into v_inserted;

  return v_inserted;
end;
$$;

-- 6d. Admin: Adjust User Balance
create or replace function public.admin_adjust_user_balance(
  p_target_user_id uuid,
  p_delta numeric,
  p_note text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_current_balance numeric(12,2);
  v_new_balance numeric(12,2);
begin
  if not public.is_admin() then
    raise exception 'Unauthorized: admin role required';
  end if;

  if p_delta is null or p_delta = 'NaN'::numeric or p_delta = 'Infinity'::numeric or p_delta = '-Infinity'::numeric or round(p_delta, 2) = 0 then
    raise exception 'Delta must be non-zero';
  end if;

  if length(trim(coalesce(p_note, ''))) < 3 then
    raise exception 'A reason note (at least 3 characters) is required';
  end if;

  select wallet_balance into v_current_balance
  from public.profiles
  where id = p_target_user_id
  for update;

  if not found then
    raise exception 'Target user not found';
  end if;

  v_new_balance := v_current_balance + p_delta;
  if v_new_balance < 0 then
    raise exception 'Balance cannot drop below 0';
  end if;

  update public.profiles
  set wallet_balance = v_new_balance
  where id = p_target_user_id;

  insert into public.wallet_transactions (user_id, tx_type, amount, balance_after, reference_note)
  values (
    p_target_user_id,
    case when p_delta > 0 then 'admin_credit' else 'admin_debit' end,
    p_delta,
    v_new_balance,
    trim(p_note)
  );

  return jsonb_build_object('new_balance', v_new_balance);
end;
$$;

-- 6e. Admin: Freeze / Unfreeze User
create or replace function public.admin_toggle_user_freeze(
  p_target_user_id uuid,
  p_freeze boolean
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_updated boolean;
begin
  if not public.is_admin() then
    raise exception 'Unauthorized: admin role required';
  end if;

  update public.profiles
  set is_frozen = coalesce(p_freeze, false)
  where id = p_target_user_id
  returning is_frozen into v_updated;

  if not found then
    raise exception 'Target user not found';
  end if;

  return jsonb_build_object('is_frozen', v_updated);
end;
$$;

-- Restrict RPC execution to authenticated users only
revoke all on function public.redeem_voucher_code(text) from public;
grant execute on function public.redeem_voucher_code(text) to authenticated;

revoke all on function public.play_pc_round(text, numeric, text, numeric) from public;
grant execute on function public.play_pc_round(text, numeric, text, numeric) to authenticated;

revoke all on function public.admin_generate_code(text, numeric, int, timestamptz) from public;
grant execute on function public.admin_generate_code(text, numeric, int, timestamptz) to authenticated;

revoke all on function public.admin_adjust_user_balance(uuid, numeric, text) from public;
grant execute on function public.admin_adjust_user_balance(uuid, numeric, text) to authenticated;

revoke all on function public.admin_toggle_user_freeze(uuid, boolean) from public;
grant execute on function public.admin_toggle_user_freeze(uuid, boolean) to authenticated;
