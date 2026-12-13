# 0001. Supabase Wallet, PC Match, and Admin Foundation

**Date**: 2026-12-13
**Status**: Accepted

## Summary

This spec defines the database and authentication foundation for ChipStack's next expansion. It adds Supabase (managed Postgres and user authentication) using two SQL migrations (`001_profiles_base.sql` and `002_wallet_pc_admin.sql`), strict Row Level Security (database rules that check who owns each row), and atomic server functions (`SECURITY DEFINER` RPCs) so wallet balances and admin privileges can never be altered from the browser. Every balance change, voucher claim, and 1v1 House match writes an append only audit record.

## Context

ChipStack currently runs completely in the browser using React state and `localStorage` for pass and play friend tables. To support persistent player wallets, single use or multi use voucher codes, 1v1 matches against the House PC, and an admin console with profit and loss telemetry, the application needs a tamper proof backend data store and user identity layer.

Because real chip balances and admin permissions cannot be trusted to client code or `localStorage`, all balance mutations must execute inside Postgres transactions on the server. Without a hardened schema and strict Row Level Security from day one, any logged in player could call the Supabase API directly to credit their own wallet or promote themselves to admin.

## Requirements

**User stories**:
- As a player, I want to sign in with Google or email and password so that my wallet balance and transaction history persist across devices.
- As a player, I want to redeem a voucher code once so that my wallet is credited atomically without race conditions.
- As a player, I want every 1v1 PC match wager and payout to update my wallet and log House profit and loss atomically so that balances never drift.
- As an admin, I want to mint voucher codes, adjust or freeze player wallets, and inspect House revenue while regular players are blocked from those operations.

**Acceptance criteria**:
- **AC-1**: Signing up via Google OAuth or email and password automatically creates a `public.profiles` row with `role = 'player'`, `wallet_balance = 0`, and `is_frozen = false` via a database trigger.
- **AC-2**: Direct `UPDATE` privileges on `profiles.wallet_balance`, `profiles.role`, and `profiles.is_frozen` are revoked from the `authenticated` and `anon` roles; attempting a direct table update from the client fails with a permission error.
- **AC-3**: Calling `redeem_voucher_code(p_code)` with an active, unexpired code that has remaining uses atomically increments `uses_count`, inserts a `redeem_claims` row, credits `wallet_balance`, and appends a `'redeem_code'` row to `wallet_transactions`.
- **AC-4**: Calling `redeem_voucher_code(p_code)` concurrently or twice by the same user, with an expired/inactive/exhausted code, or while `is_frozen = true` fails cleanly without modifying `wallet_balance`.
- **AC-5**: Calling `play_pc_round(p_game_type, p_wager, p_outcome, p_payout)` verifies `wallet_balance >= p_wager` and `not is_frozen`, atomically updates `wallet_balance = wallet_balance - p_wager + p_payout`, inserts a `pc_matches` row (`house_net_pnl = p_wager - p_payout`), and appends corresponding `wallet_transactions` rows.
- **AC-6**: Non admin users cannot `SELECT` from `redeem_codes` or `pc_matches` and receive an unauthorized error when calling `admin_generate_code`, `admin_adjust_user_balance`, or `admin_toggle_user_freeze`.
- **AC-7**: `wallet_transactions` is append only; no `UPDATE` or `DELETE` policy is granted to any role.

## Options considered

### Option 1: Supabase Postgres with RLS and SECURITY DEFINER RPCs (Recommended)

Store user profiles, voucher codes, claims, wallet transactions, and 1v1 match records in Supabase Postgres, paired with Supabase Auth (Google OAuth plus email and password) and `@supabase/supabase-js` in the Vite frontend. Revoke direct write access on sensitive columns and expose all financial and admin mutations exclusively through `SECURITY DEFINER` PL/pgSQL functions.

**Pros**:
- Zero custom backend server to host or maintain, keeping Vercel static deployment intact.
- Postgres row locks (`UPDATE ... WHERE ... RETURNING`) prevent double redemption and negative balance race conditions inside one ACID transaction.
- Built in Google OAuth and email/password authentication integrates directly with `auth.uid()` inside RLS policies.

**Cons**:
- Business rules inside PL/pgSQL functions require careful SQL migration testing when updated.
- Requires configuring Supabase project URL, anon key, and Google OAuth credentials in Vercel environment variables.

### Option 2: Custom Node/Express API with External Postgres

Run a separate REST API server alongside the Vite app to handle auth sessions, JWTs, and SQL transactions.

**Pros**:
- All transaction logic stays in TypeScript rather than PL/pgSQL.

**Cons**:
- Adds a second hosting target, cold starts, custom auth/session maintenance, and extra operational complexity for a solo/small team project.

## Decision

**Chosen option**: Option 1: Supabase Postgres with RLS and SECURITY DEFINER RPCs.

We will install `@supabase/supabase-js`, create `supabase/migrations/001_profiles_base.sql` and `supabase/migrations/002_wallet_pc_admin.sql`, enable Google OAuth plus email/password sign in, and route every wallet and admin mutation through atomic `SECURITY DEFINER` RPCs.

## Rationale

ChipStack is a lightweight Vite + React web application deployed statically on Vercel. Adding a custom backend server (Option 2) would introduce separate server hosting, auth plumbing, and CORS/session management just to run five transactional operations.

Supabase Postgres solves identity, row level access control, and atomic money transfers in one platform. By revoking column updates on `profiles` and using `SECURITY DEFINER` functions with `set search_path = public`, the database itself enforces invariants even if a user inspects browser requests and calls the Supabase REST API directly.

## Proposed stack

| Layer | Choice | Reason |
|---|---|---|
| Frontend client | React 19 + TypeScript + Vite | Existing application stack |
| Backend SDK | `@supabase/supabase-js` | Official typed client for Supabase Auth, Postgres, and RPC calls |
| Primary DB | Supabase Managed Postgres | ACID transactions, row level locks, and SQL analytics for House P&L |
| Auth | Supabase Auth (Google OAuth + Email/Password) | Native `auth.uid()` integration inside RLS and RPCs |
| Hosting | Vercel (static Vite build) | Existing deployment target |

## Feature design

**Data model sketch**:
- `public.profiles`: `id uuid PK references auth.users(id) on delete cascade`, `email text`, `display_name text`, `wallet_balance numeric(12,2) not null default 0 check (wallet_balance >= 0)`, `role text not null default 'player' check (role in ('player', 'admin'))`, `is_frozen boolean not null default false`, `created_at timestamptz default now()`.
- `public.redeem_codes`: `id uuid PK default gen_random_uuid()`, `code text unique not null`, `amount numeric(12,2) not null check (amount > 0)`, `max_uses int not null default 1 check (max_uses >= 1)`, `uses_count int not null default 0 check (uses_count >= 0)`, `expires_at timestamptz null`, `is_active boolean not null default true`, `created_by uuid references auth.users(id)`, `created_at timestamptz default now()`.
- `public.redeem_claims`: `id uuid PK default gen_random_uuid()`, `code_id uuid not null references public.redeem_codes(id) on delete cascade`, `user_id uuid not null references auth.users(id) on delete cascade`, `amount numeric(12,2) not null`, `claimed_at timestamptz default now()`, unique `(code_id, user_id)`.
- `public.wallet_transactions`: `id uuid PK default gen_random_uuid()`, `user_id uuid not null references auth.users(id) on delete cascade`, `tx_type text not null check (tx_type in ('redeem_code', 'pc_bet_debit', 'pc_win_credit', 'admin_credit', 'admin_debit'))`, `amount numeric(12,2) not null`, `balance_after numeric(12,2) not null`, `reference_note text`, `created_at timestamptz default now()`.
- `public.pc_matches`: `id uuid PK default gen_random_uuid()`, `user_id uuid not null references auth.users(id) on delete cascade`, `game_type text not null check (game_type in ('teen-patti', 'poker', 'blackjack', 'bluff'))`, `player_wager numeric(12,2) not null check (player_wager > 0)`, `player_payout numeric(12,2) not null default 0 check (player_payout >= 0)`, `house_net_pnl numeric(12,2) not null`, `outcome text not null check (outcome in ('player_win', 'blackjack_win', 'pc_win', 'push'))`, `created_at timestamptz default now()`.

**RPC surface**:
| Function | Inputs | Output | Auth | Key errors |
|---|---|---|---|---|
| `redeem_voucher_code` | `p_code text` | `{ new_balance, credited_amount }` | `authenticated` (`auth.uid()`) | Frozen account, invalid/expired/exhausted code, already claimed |
| `play_pc_round` | `p_game_type text, p_wager numeric, p_outcome text, p_payout numeric` | `{ new_balance, match_id }` | `authenticated` (`auth.uid()`) | Frozen account, insufficient balance, invalid game/outcome |
| `admin_generate_code` | `p_code text, p_amount numeric, p_max_uses int, p_expires_at timestamptz` | `redeem_codes` row | `authenticated` (`role = 'admin'`) | Unauthorized, duplicate code, invalid format |
| `admin_adjust_user_balance` | `p_target_user_id uuid, p_delta numeric, p_note text` | `{ new_balance }` | `authenticated` (`role = 'admin'`) | Unauthorized, balance below 0, missing note |
| `admin_toggle_user_freeze` | `p_target_user_id uuid, p_freeze boolean` | `{ is_frozen }` | `authenticated` (`role = 'admin'`) | Unauthorized, user not found |

**Value sourcing**:
| Action | Value produced / displayed | Source |
|---|---|---|
| `handle_new_user` trigger | `profiles.id`, `email`, `display_name` | `NEW.id`, `NEW.email`, and `NEW.raw_user_meta_data->>'full_name'` from `auth.users` |
| `redeem_voucher_code` | `credited_amount`, `new_balance` | `redeem_codes.amount` and updated `profiles.wallet_balance` |
| `play_pc_round` | `house_net_pnl` | Derived as `p_wager - p_payout` inside Postgres |
| `wallet_transactions` | `balance_after` | Updated `profiles.wallet_balance` returned inside the same transaction |

**Key invariants**:
- `profiles.wallet_balance >= 0` enforced at both column `CHECK` and RPC level.
- `redeem_codes.uses_count <= redeem_codes.max_uses` enforced via atomic conditional `UPDATE`.
- Every `wallet_balance` change emits at least one `wallet_transactions` row in the same transaction.

**Security model**:
- `profiles`: Players can `SELECT` their own row; Admins can `SELECT` all rows. Direct `INSERT`/`UPDATE`/`DELETE` on `wallet_balance`, `role`, and `is_frozen` are revoked from `authenticated`.
- `redeem_codes`: Only `role = 'admin'` can `SELECT`. Players interact solely via `redeem_voucher_code`.
- `redeem_claims` and `wallet_transactions`: Players can `SELECT` their own rows; Admins can `SELECT` all rows; no `UPDATE`/`DELETE` policies for anyone.
- `pc_matches`: Players can `SELECT` their own matches; Admins can `SELECT` all matches.

**Configuration required**:
- `VITE_SUPABASE_URL`: Supabase project API URL (added to `.env.local` and Vercel project env).
- `VITE_SUPABASE_ANON_KEY`: Supabase public anon key (added to `.env.local` and Vercel project env).

## Build plan

1. Install `@supabase/supabase-js` and create `src/lib/supabase.ts` client wrapper reading `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (supports AC-1).
2. Create `supabase/migrations/001_profiles_base.sql` defining `public.profiles`, `handle_new_user()` trigger on `auth.users`, and base RLS `SELECT` policies (satisfies AC-1, AC-2).
3. Create `supabase/migrations/002_wallet_pc_admin.sql` defining `redeem_codes`, `redeem_claims`, `wallet_transactions`, `pc_matches`, strict RLS policies, privilege revocations, and the five `SECURITY DEFINER` RPCs (satisfies AC-2 through AC-7).
4. Verify TypeScript compilation (`npm run build`) and Vitest suite (`npx vitest run`) remain green, and document SQL verification checks for Supabase Dashboard / CLI.

## Consequences

- ChipStack remains 100% functional for offline/local Friends Table games even if Supabase env vars are absent (graceful degradation when `VITE_SUPABASE_URL` is unset).
- Phases 2 through 6 of `docs/UPCOMIG_PLAN.md` gain a single, tamper proof SQL and RPC contract to build against.

## Follow-up

- Run `001_profiles_base.sql` and `002_wallet_pc_admin.sql` against your Supabase project and promote your admin UUID via SQL (`UPDATE public.profiles SET role = 'admin' WHERE id = '<your-uuid>';`).
- Configure Google OAuth provider credentials inside Supabase Auth settings.
