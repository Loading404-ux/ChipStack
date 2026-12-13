# Review, UPCOMIG_PLAN Phase 1 (non-git workspace), 2026-12-13

**Reviewed by**: Staff Review Subagent
**Scope**: 6 files (`supabase/migrations/001_profiles_base.sql`, `supabase/migrations/002_wallet_pc_admin.sql`, `src/lib/supabase.ts`, `.env.example`, `.gitignore`, `package.json`), uncommitted (non-git workspace)
**Verdict**: Blocked

## Summary
Phase 1 establishes the Postgres schema, signup trigger, RLS policies, five `SECURITY DEFINER` RPCs, and an offline-safe `@supabase/supabase-js` client wrapper matching the structure of `docs/specs/0001-supabase-wallet-pc-admin-foundation.md`. While the voucher locking flow (`FOR UPDATE` + conditional `UPDATE ... RETURNING` + unique claim constraint) and append-only ledger model are cleanly structured, the implementation contains **3 Blockers**: `REVOKE UPDATE (wallet_balance, role, is_frozen)` does not block self-updates while table-level `UPDATE` remains granted to `authenticated`, `play_pc_round` trusts arbitrary client-supplied `p_outcome` and `p_payout` values, and PostgreSQL `'NaN'` numeric inputs bypass range checks to corrupt balances and House P&L permanently. Several **Major** issues—an AC-6 policy contradiction on `pc_matches`, sub-cent rounding drift, an incomplete `.gitignore` missing `.env.local`, and zero test coverage for the new client/SQL logic—also need resolution before moving to Phase 2.

## Blockers

### 🔴 Column-level `REVOKE UPDATE` leaves `profiles.wallet_balance`, `role`, and `is_frozen` writable by players, `supabase/migrations/002_wallet_pc_admin.sql:12-13`
**Problem**: Line 12 revokes only `insert, delete` on `public.profiles` from `authenticated`, leaving Supabase's default table-level `UPDATE` privilege intact. In PostgreSQL, privileges are additive, so line 13's `revoke update (wallet_balance, role, is_frozen) on public.profiles from authenticated` has no effect while table-level `UPDATE` remains granted, and the `profiles_update_own_display` RLS policy (`supabase/migrations/001_profiles_base.sql:54-59`) permits `authenticated` users to update their own row without restricting columns.
**Why it matters**: Any authenticated player can execute a direct PostgREST update on their own `profiles` row to set `wallet_balance` to any amount, clear `is_frozen`, or promote `role` to `'admin'`—completely bypassing AC-2 and all admin authorization gates.
**Suggested fix**: Revoke table-level `UPDATE` on `public.profiles` from `authenticated` and explicitly grant column-level `UPDATE` only on `display_name` and `avatar_url`, backed by a `BEFORE UPDATE` trigger that rejects modifications to `id`, `email`, `wallet_balance`, `role`, `is_frozen`, and `created_at` from non-privileged sessions.

### 🔴 `play_pc_round` accepts unvalidated, client-supplied `p_outcome` and arbitrary `p_payout`, `supabase/migrations/002_wallet_pc_admin.sql:210-297`
**Problem**: `play_pc_round` is executable directly by `authenticated` (`line 432`) and trusts both `p_outcome` and `p_payout` from the client without verifying match state or even checking consistency between `p_outcome`, `p_game_type`, `p_wager`, and `p_payout` (`lines 232-242`).
**Why it matters**: Any logged-in user inspecting browser requests can call the `play_pc_round` RPC directly with a `1` wager and an arbitrary `p_payout` (even alongside `p_outcome = 'pc_win'`, `'push'`, or `'blackjack_win'` on `'poker'`) to mint unlimited chips and record massive negative `house_net_pnl`, violating the spec's guarantee against direct Supabase REST API tampering.
**Suggested fix**: Immediately add strict RPC invariants tying `p_payout` and `p_game_type` to `p_outcome` (e.g., `pc_win` requires `p_payout = 0`, `push` requires `p_payout = p_wager`, `blackjack_win` is restricted to `'blackjack'` and capped at `2.5 * p_wager`, and `player_win` is capped by valid game rules), and move 1v1 RNG, state transitions, and payout calculation into a trusted server boundary (such as a Supabase Edge Function using `service_role` or server-managed match state) rather than trusting client-computed outcomes.

### 🔴 PostgreSQL `'NaN'` numeric inputs bypass `>= 0` / `<= 0` checks and poison wallets and House P&L, `supabase/migrations/002_wallet_pc_admin.sql:240`
**Problem**: In PostgreSQL, `'NaN'::numeric` casts validly into `numeric(12,2)` and compares greater than all finite values, so `'NaN' < 0`, `'NaN' <= 0`, and `'NaN' = 0` evaluate to `false` while `'NaN' >= 0` and `'NaN' > 0` evaluate to `true`. `play_pc_round` (`line 240`), `admin_generate_code` (`line 323`), and `admin_adjust_user_balance` (`line 358`) do not reject `'NaN'`, and the `CHECK` constraints on `profiles.wallet_balance` (`line 6`), `redeem_codes.amount` (`line 40`), `redeem_claims.amount` (`line 65`), `wallet_transactions.balance_after` (`line 89`), and `pc_matches.player_payout` (`line 111`) all accept `'NaN'`.
**Why it matters**: Passing `p_payout = 'NaN'` to `play_pc_round` sets the player's `wallet_balance` to `NaN` (permanently bricking the wallet since `'NaN' < p_wager` is `false` and arithmetic remains `NaN`) and inserts `NaN` into `pc_matches.house_net_pnl`, causing `SUM(house_net_pnl)` and `SUM(wallet_balance)` across Phase 6 Admin Analytics to evaluate to `NaN`.
**Suggested fix**: Reject non-finite numeric parameters (`val = 'NaN'::numeric` or `abs(val) = 'Infinity'::numeric`) in every numeric RPC check and exclude `'NaN'::numeric` in the table `CHECK` constraints on monetary columns.

## Major

### 🟠 `pc_matches` RLS policy permits non-admin `SELECT`, contradicting AC-6 and Phase 1 Acceptance Gate, `supabase/migrations/002_wallet_pc_admin.sql:121-126`
**Problem**: Policy `pc_matches_select_own_or_admin` uses `using (auth.uid() = user_id or public.is_admin())`, allowing regular players to query their rows from `pc_matches`. While this aligns with line 115 of `docs/specs/0001-supabase-wallet-pc-admin-foundation.md` (`Security model`), it directly contradicts **AC-6** (`docs/specs/0001-supabase-wallet-pc-admin-foundation.md:30`) and the **Phase 1 Acceptance Gate** (`docs/UPCOMIG_PLAN.md:71`), both of which state that non-admin users cannot `SELECT` from `redeem_codes` or `pc_matches`.
**Why it matters**: Verification checks built against AC-6 or the Phase 1 Acceptance Gate will fail, and House P&L telemetry (`house_net_pnl`) is exposed directly to players even though player history is already stored in `wallet_transactions`.
**Suggested fix**: Reconcile the spec and migration before Phase 2: if `pc_matches` is admin-only telemetry as required by AC-6 and `UPCOMIG_PLAN.md:71`, restrict the `SELECT` policy to `public.is_admin()`; otherwise update AC-6 and the Phase 1 Acceptance Gate to reflect player read access.

### 🟠 Sub-cent numeric inputs (>2 decimal places) cause balance vs. ledger and House P&L drift, `supabase/migrations/002_wallet_pc_admin.sql:240-290`
**Problem**: `play_pc_round`, `admin_generate_code` (`line 323`), and `admin_adjust_user_balance` (`line 358`) accept unconstrained `numeric` arguments and validate them before implicit `numeric(12,2)` rounding occurs. For example, passing `p_wager = 10.004` and `p_payout = 10.006` rounds `v_after_debit` to `-10.00`, rounds `v_new_balance` by `+10.01` (`+0.01` net to player), and rounds `(p_wager - p_payout)` (`-0.002`) to `house_net_pnl = 0.00`; similarly, `p_payout = 0.004` passes `p_payout > 0` (`line 281`) and inserts a `0.00` `pc_win_credit` row, while `p_wager = 0.004` or `p_amount = 0.004` passes RPC checks and triggers raw `CHECK` constraint errors on insert.
**Why it matters**: Breaks strict zero-sum conservation between player balances, `wallet_transactions`, and `pc_matches.house_net_pnl` while permitting `0.00` ledger noise.
**Suggested fix**: Validate that every monetary parameter has at most two decimal places (`val = round(val, 2)`) at the top of `play_pc_round`, `admin_generate_code`, and `admin_adjust_user_balance`, raising a clean validation error otherwise.

### 🟠 `.gitignore` omits `.env.local`, `.env.*.local`, `node_modules`, and `dist`, `.gitignore:1`
**Problem**: `.gitignore` contains only `*.env`, which in gitignore pattern matching only matches filenames ending in `.env` and does not match `.env.local` (explicitly referenced in `docs/specs/0001-supabase-wallet-pc-admin-foundation.md:118-119`), `.env.*.local`, `.env.production`, `node_modules/`, or `dist/`.
**Why it matters**: Once the workspace is placed under git, developers following the spec's `.env.local` setup risk tracking and pushing local environment values alongside `node_modules/` and `dist/`.
**Suggested fix**: Update `.gitignore` to ignore `.env`, `.env.local`, `.env.*.local`, `node_modules/`, and `dist/` while keeping `.env.example` tracked.

### 🟠 Phase 1 client wrapper and SQL security logic have zero test coverage under `configured` test signal, `src/lib/supabase.ts:1-16`
**Problem**: Vitest is configured (`npx vitest run` runs 5 files / 24 tests), yet none of the new Phase 1 branching or security logic has automated coverage: `src/lib/supabase.ts` (`isSupabaseConfigured` and `supabase` initialization) has no unit tests, and `001_profiles_base.sql` / `002_wallet_pc_admin.sql` have no pgTAP or SQL verification scripts committed despite `docs/specs/0001-supabase-wallet-pc-admin-foundation.md:126` calling to document SQL verification checks.
**Why it matters**: Security-critical SQL mistakes (the ineffective column `REVOKE`, `'NaN'` acceptance, and `pc_matches` RLS mismatch) and client env edge cases have no automated regression net.
**Suggested fix**: Add Vitest unit tests covering `src/lib/supabase.ts` env-var states (missing, configured, whitespace/malformed) and commit a reproducible SQL verification script or database test suite covering AC-1 through AC-7.

## Minor

### 🟡 Malformed or whitespace `VITE_SUPABASE_URL` crashes offline Friends Table mode at import time, `src/lib/supabase.ts:6-15`
**Problem**: `isSupabaseConfigured` uses `Boolean(supabaseUrl && supabaseAnonKey)` without trimming or validating URL syntax, so a whitespace or malformed `VITE_SUPABASE_URL` causes `createClient(...)` to throw synchronously during module evaluation inside `@supabase/supabase-js`'s `validateSupabaseUrl`.
**Why it matters**: Breaks the graceful fallback contract (`docs/specs/0001-supabase-wallet-pc-admin-foundation.md:130`), preventing even offline Friends Table games from loading if an env value is misconfigured.
**Suggested fix**: Trim both environment strings, validate that `supabaseUrl` parses as an `http:` or `https:` URL via `new URL(...)`, and guard client creation with `try/catch` so invalid env config logs a warning and degrades cleanly to `null`.

### 🟡 Missing indexes for Phase 2 and Phase 6 query patterns, `supabase/migrations/002_wallet_pc_admin.sql:61-115`
**Problem**: `wallet_transactions` has no index on `(user_id, created_at desc)`, `pc_matches` has no indexes on `(created_at desc)` or `(user_id, created_at desc)`, and `redeem_claims` only indexes `(code_id, user_id)` with no standalone `(user_id)` index.
**Why it matters**: Wallet history drawers, per-user RLS queries, and House P&L recent-25/time-window analytics will fall back to sequential scans as tables grow.
**Suggested fix**: Add supporting indexes on `wallet_transactions (user_id, created_at desc)`, `pc_matches (created_at desc)`, `pc_matches (user_id, created_at desc)`, and `redeem_claims (user_id)`.

### 🟡 `redeem_codes.created_by` blocks deleting admin users from `auth.users`, `supabase/migrations/002_wallet_pc_admin.sql:45`
**Problem**: `created_by uuid references auth.users(id)` uses `ON DELETE NO ACTION` while every other `auth.users` reference in both migrations specifies `on delete cascade`.
**Why it matters**: Removing an admin user in Supabase Auth fails with a foreign-key constraint error if that admin has generated any voucher codes.
**Suggested fix**: Update the constraint to `references auth.users(id) on delete set null` so historical voucher records remain intact without blocking user deletion.

### 🟡 `admin_toggle_user_freeze` silently treats `NULL` `p_freeze` as `false`, `supabase/migrations/002_wallet_pc_admin.sql:415`
**Problem**: `set is_frozen = coalesce(p_freeze, false)` silently unfreezes an account when `p_freeze` is `null`, inconsistent with the explicit null validation used by the other admin RPCs.
**Why it matters**: A missing or `null` RPC argument silently unlocks a frozen account rather than returning an error.
**Suggested fix**: Reject `p_freeze is null` with an explicit exception before updating `public.profiles`.

### 🟡 Inconsistent `anon` privileges on `public.profiles` and `public.is_admin()`, `supabase/migrations/002_wallet_pc_admin.sql:11-27`
**Problem**: Line 11 revokes `insert, update, delete` on `public.profiles` from `anon` while leaving `SELECT` granted (relying solely on RLS policies being scoped `to authenticated`), unlike lines 50, 71, 95, and 118 which use `revoke all ... from anon`. Likewise, `public.is_admin()` (`lines 16-27`) lacks `revoke all on function public.is_admin() from public; grant execute on function public.is_admin() to authenticated;`.
**Why it matters**: Defense-in-depth inconsistency that leaves `profiles` `SELECT` and `rpc/is_admin` exposed at the privilege layer to `anon`, even though RLS and `auth.uid() is null` currently return empty/`false`.
**Suggested fix**: Use `revoke all on public.profiles from anon;` and restrict `EXECUTE` on `public.is_admin()` to `authenticated` (and `service_role` if needed).

## Nits
- ⚪ `supabase/migrations/001_profiles_base.sql:29`, `split_part(coalesce(new.email, 'Player'), '@', 1)` evaluates to `''` rather than `'Player'` when `new.email` is empty (`''`) or starts with `'@'`; wrap with `nullif(trim(...), '')` before falling back to `'Player'`.
- ⚪ `supabase/migrations/002_wallet_pc_admin.sql:168-186`, retrying a single-use (`max_uses = 1`) code that the caller already redeemed fails on `uses_count < max_uses` (`'Code is invalid, expired, or exhausted'`) rather than `'You have already claimed this code'`, which only triggers when `max_uses > uses_count`.
- ⚪ `src/lib/supabase.ts:8`, `supabase` is typed as an untyped `SupabaseClient | null`; adding a `Database` schema generic in Phase 2 will give compile-time coverage over RPC parameters and table rows.

## Strengths
- Clean `redeem_voucher_code` concurrency design: locks the caller's `profiles` row (`FOR UPDATE`), atomically consumes a voucher slot via `UPDATE ... WHERE is_active = true AND uses_count < max_uses AND (expires_at IS NULL OR expires_at > now()) RETURNING *`, and enforces single-claim-per-user via `unique (code_id, user_id)` inside the same rollback-safe transaction.
- Consistent `SECURITY DEFINER` hygiene across `handle_new_user`, `is_admin`, and all five RPCs (`set search_path = public` throughout, with `is_admin()` preventing infinite RLS recursion on `profiles`).
- Append-only `wallet_transactions` ledger with `revoked` direct client writes (`anon` and `authenticated`) and `balance_after` captured atomically alongside each wallet update.
- Clean `.env.example` with placeholder values only and minimal `package.json` addition (`@supabase/supabase-js` `^2.120.0`).

## Test coverage
The repository's existing Vitest suite (`npx vitest run`: 5 files, 24 tests) and `npm run build` pass, covering the client-side `potEngine`, `houseEngine`, `settlement`, `useGameSession`, and `LeaderboardView` modules. None of the newly introduced Phase 1 code (`src/lib/supabase.ts`) or SQL migrations (`001_profiles_base.sql`, `002_wallet_pc_admin.sql`) currently have automated unit, integration, or SQL/pgTAP verification coverage.
