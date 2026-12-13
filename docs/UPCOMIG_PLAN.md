# UPCOMING_TASKS.md — Chaal / ChipStack Expansion Blueprint (Wallet, PC vs. Player & Admin House Console)

> **AGENT DIRECTIVE:** Execute this specification strictly in **serial order from Phase 1 to Phase 6**. Complete and verify every phase's acceptance check before starting the next phase. Maintain our existing matte forest-obsidian & emerald bento visual system (`#0C110E` background, `#131A16` cards, `#1F2B24` borders, `#1E8E4E` emerald buttons, `#22C55E` positive money, `#EAB308` amber highlights, `#EF4444` crimson losses, and `JetBrains Mono` `tabular-nums`).

---

## Serial Execution Order Overview
1. **Phase 1:** Hardened Supabase SQL Schema, RLS Policies & Atomic RPC Functions (Security Foundation) — **Completed** (`supabase/migrations/001_profiles_base.sql`, `002_wallet_pc_admin.sql`, `src/lib/supabase.ts`, [0001-supabase-wallet-pc-admin-foundation.md](specs/0001-supabase-wallet-pc-admin-foundation.md))
2. **Phase 2:** User Wallet System & Redeem Code Drawer (`WalletDrawer.tsx`)
3. **Phase 3:** PC vs. Player (1v1 vs. House AI) Mode Across All 4 Games
4. **Phase 4:** Secured `/admin` Route Guard & Admin Login Flow
5. **Phase 5:** Admin Redeem Code Generator & User Balance Manager
6. **Phase 6:** House Profit & Loss Analytics Dashboard (Charts & Ledger Audit)

---

## Phase 1: Hardened Supabase SQL Schema, RLS & Atomic RPCs
**Goal:** Build tamper-proof database tables and server-side Postgres functions before touching any UI.

### 1.1 Security Architecture Rules
- **Zero Client-Side Balance Writes:** Revoke direct `UPDATE` privileges on `profiles.wallet_balance` and `profiles.role` from the `authenticated` role. All balance mutations must pass through atomic `SECURITY DEFINER` Postgres RPC functions that check `auth.uid()` internally.
- **Single-Transaction Atomic Locking:** Redeem codes must use atomic `UPDATE ... WHERE uses_remaining > 0 AND is_active = true RETURNING ...` inside PL/pgSQL so concurrent requests cannot double-redeem a code.
- **Immutable Audit Ledger:** Every wallet credit, debit, PC match payout, redeem claim, and admin adjustment writes an append-only row to `wallet_transactions` (no `UPDATE` or `DELETE` policies granted to anyone).

### 1.2 Required SQL Migration (`supabase/migrations/002_wallet_pc_admin.sql`)
1. **Extend `public.profiles`:**
   - Add `wallet_balance numeric(12,2) not null default 0 check (wallet_balance >= 0)`
   - Add `role text not null default 'player' check (role in ('player', 'admin'))`
   - Add `is_frozen boolean not null default false`
2. **Create `public.redeem_codes`:**
   - `id uuid primary key default gen_random_uuid()`
   - `code text unique not null` (stored uppercase, e.g., `CHAAL500`)
   - `amount numeric(12,2) not null check (amount > 0)`
   - `max_uses int not null default 1 check (max_uses >= 1)`
   - `uses_count int not null default 0`
   - `expires_at timestamptz null`
   - `is_active boolean not null default true`
   - `created_by uuid references auth.users(id)`
   - `created_at timestamptz default now()`
3. **Create `public.redeem_claims`:**
   - `id uuid primary key default gen_random_uuid()`
   - `code_id uuid references public.redeem_codes(id) on delete cascade not null`
   - `user_id uuid references auth.users(id) on delete cascade not null`
   - `amount numeric(12,2) not null`
   - `claimed_at timestamptz default now()`
   - `unique (code_id, user_id)` (prevents the same user from claiming a multi-use promo code twice)
4. **Create `public.wallet_transactions`:**
   - `id uuid primary key default gen_random_uuid()`
   - `user_id uuid references auth.users(id) on delete cascade not null`
   - `tx_type text not null check (tx_type in ('redeem_code', 'pc_bet_debit', 'pc_win_credit', 'admin_credit', 'admin_debit'))`
   - `amount numeric(12,2) not null` (positive for credits, negative for debits)
   - `balance_after numeric(12,2) not null`
   - `reference_note text`
   - `created_at timestamptz default now()`
5. **Create `public.pc_matches` (House Revenue & P&L Source of Truth):**
   - `id uuid primary key default gen_random_uuid()`
   - `user_id uuid references auth.users(id) on delete cascade not null`
   - `game_type text not null check (game_type in ('teen-patti', 'poker', 'blackjack', 'bluff'))`
   - `player_wager numeric(12,2) not null check (player_wager > 0)`
   - `player_payout numeric(12,2) not null default 0`
   - `house_net_pnl numeric(12,2) not null` (`player_wager - player_payout`: positive = House profit, negative = House loss)
   - `outcome text not null check (outcome in ('player_win', 'blackjack_win', 'pc_win', 'push'))`
   - `created_at timestamptz default now()`
6. **Create Atomic RPC Functions (`SECURITY DEFINER` with `set search_path = public`):**
   - `redeem_voucher_code(p_code text)`: Validates user isn't frozen, checks `redeem_codes` (`is_active = true`, `uses_count < max_uses`, not expired, not already in `redeem_claims` for `auth.uid()`), atomically increments `uses_count`, inserts into `redeem_claims`, increments `profiles.wallet_balance`, and logs to `wallet_transactions`.
   - `play_pc_round(p_game_type text, p_wager numeric, p_outcome text, p_payout numeric)`: Atomically verifies `wallet_balance >= p_wager`, updates `wallet_balance = wallet_balance - p_wager + p_payout`, inserts into `pc_matches` (`house_net_pnl = p_wager - p_payout`), and logs to `wallet_transactions`.
   - `admin_generate_code(p_code text, p_amount numeric, p_max_uses int, p_expires_at timestamptz)`: Verifies `exists(select 1 from profiles where id = auth.uid() and role = 'admin')` before inserting into `redeem_codes`.
   - `admin_adjust_user_balance(p_target_user_id uuid, p_delta numeric, p_note text)`: Verifies caller `role = 'admin'`, ensures target balance never drops below `0`, updates `wallet_balance`, and logs to `wallet_transactions`.
   - `admin_toggle_user_freeze(p_target_user_id uuid, p_freeze boolean)`: Verifies caller `role = 'admin'` and updates `profiles.is_frozen`.

**Phase 1 Acceptance Gate:** SQL migration runs cleanly in Supabase; RLS policies block non-admin `SELECT` on `redeem_codes` and `pc_matches`; calling `redeem_voucher_code` twice with the same code fails cleanly on the second attempt.

---

## Phase 2: User Wallet System & Redeem Code Drawer
**Goal:** Give every logged-in player a persistent wallet badge in the header and a 1-tap Redeem Code interface.

### 2.1 Tasks
1. Create `src/services/walletService.ts` wrapping `fetchWalletState()`, `redeemCode(code)`, and `fetchWalletTransactions()` via Supabase RPCs.
2. Update `TableHeader.tsx` to display a live **Wallet Balance Pill** (`₹1,250.00` in `#22C55E` `JetBrains Mono` with a `+ Add Funds` emerald trigger).
3. Build `src/components/wallet/WalletDrawer.tsx`:
   - Displays current `wallet_balance`, a **"Redeem Voucher Code"** input box (auto-uppercases input, submits via `redeem_voucher_code` RPC, displays clear success toast or error message like *"Code expired"* / *"Already claimed"*), and a scrollable **Recent Wallet Transactions** ledger (`+₹500 Redeem`, `-₹50 Blackjack Bet`, `+₹100 Teen Patti Win`).
4. Ensure Guest mode displays a locked wallet pill prompting *"Sign in to use Wallet & Redeem Codes"*.

**Phase 2 Acceptance Gate:** Entering a valid test code credits the user's wallet immediately, updates the header pill without a page reload, and logs the transaction.

---

## Phase 3: PC vs. Player (1v1 vs. House AI) Mode Across All 4 Games
**Goal:** Add a top-level mode switcher (`Friends Table` vs. `PC vs. Player (1v1)`) where a player wagers directly from their Wallet against the House PC across all 4 games.

### 3.1 Mode Switcher & Setup
1. Add a segmented mode switcher in `GameLobby.tsx`:
   - **Tab 1: `Friends Table`** (Existing multi-player pass-and-play chip ledger).
   - **Tab 2: `PC vs. Player (1v1)`** (Single-player vs. House AI backed by `wallet_balance`).
2. Build `src/components/pc-battle/PcMatchArena.tsx` and deterministic/probabilistic 1v1 game engines in `src/engines/pcGameEngine.ts`:
   - **Pre-Hand Wager Bar:** Quick bet pills (`₹10`, `₹50`, `₹100`, `₹500`, `Max`) validated against `wallet_balance` (`wager <= wallet_balance`).
   - **1v1 Blackjack vs. PC:** Deals real virtual cards (`Player` vs. `House Dealer`), supports `Hit`, `Stand`, `Double Down`, dealer auto-plays to `17`, pays `1:1` or `3:2` Blackjack.
   - **1v1 Teen Patti vs. PC:** Deals 3 cards each; supports `Blind` vs. `See Cards` (2x multiplier) and `Showdown` using full 3-card hand evaluator (`Trail > Pure Sequence > Sequence > Color > Pair > High Card`).
   - **1v1 Texas Hold'em Heads-Up vs. PC:** Deals 2 hole cards + 5 community cards with `Check/Bet`, `Call/Raise`, `Fold`, and 5-card best-hand showdown evaluator.
   - **1v1 Bluff Duel vs. PC:** Fast 1v1 rank-shedding card duel with AI bluff-detection probability and `"Call Bluff!"` / `"Pass"` actions.
3. Every completed hand calls `play_pc_round` RPC so `wallet_balance` and House `pc_matches` P&L update atomically in Postgres.

**Phase 3 Acceptance Gate:** Player can switch to `PC vs. Player`, place a wallet bet in all 4 games, play a complete 1v1 hand against the PC, and see their wallet balance and House P&L update accurately.

---

## Phase 4: Cyber-Hardened `/admin` Route Guard & Admin Login Flow
**Goal:** Isolate the House Admin Console behind a dedicated `/admin` route with defense-in-depth authentication and authorization checks.

### 4.1 Security Checklist (Must Implement All)
1. **Database-Verified Admin Role (Never Hardcoded):**
   - Set admin status exclusively via SQL (`UPDATE public.profiles SET role = 'admin' WHERE id = '<your-uuid>';`). Never store admin credentials or secret flags in frontend `.env` files or `localStorage`.
2. **Protected Route Guard (`src/components/admin/AdminGuard.tsx`):**
   - On `/admin`, verify both an active Supabase session **and** a fresh server-fetched `profiles.role === 'admin'` check.
   - If unauthenticated, render `AdminLoginPage.tsx` (dedicated dark emerald/crimson security login screen—no public "Sign Up as Admin" tab).
   - If authenticated as a regular `player`, immediately redirect to `/` without leaking admin UI bundles or API endpoints.
3. **Brute-Force & Input Hardening:**
   - Client-side progressive lockout cooldown after 5 failed login attempts (combined with Supabase Auth built-in rate limits).
   - Strict regex sanitization on all redeem code inputs (`^[A-Z0-9_-]{4,20}$`) and numeric bounds checks on balance edits.
   - Generic authentication error messages (*"Invalid credentials or unauthorized access"*) to prevent admin email enumeration.

**Phase 4 Acceptance Gate:** Visiting `/admin` logged out shows the Admin Login screen; logging in as a normal player redirects to `/`; logging in as an `admin` profile unlocks the House Console.

---

## Phase 5: Admin Redeem Code Generator & User Balance Manager
**Goal:** Give the House Admin full control over voucher minting and player wallet balances.

### 5.1 Tasks (`src/components/admin/AdminConsole.tsx`)
1. **Redeem Code Generator Card:**
   - Inputs: Custom code string (plus a 1-click **Random Code** generator like `CHAAL-8X92`), Credit Amount (`₹`), Max Uses (`1` for single-user voucher or `N` for group promo), and optional Expiration Date.
   - Submits via `admin_generate_code` RPC.
   - **Active Codes Table/List:** Shows `Code`, `Value`, `Used / Max`, `Status` (`Active` / `Exhausted` / `Expired`), 1-click `Copy Code` button, and a `Deactivate` toggle.
2. **User Wallet & Account Manager:**
   - Searchable list of all registered users (`display_name`, `email`, `wallet_balance`, `role`, `is_frozen`).
   - Quick actions per user:
     - **Credit (`+₹`) / Debit (`-₹`) Modal** with mandatory reason note (calls `admin_adjust_user_balance` RPC).
     - **Freeze / Unfreeze Account** toggle (calls `admin_toggle_user_freeze` RPC to block suspicious accounts from betting or redeeming).

**Phase 5 Acceptance Gate:** Admin generates a code, copies it, redeems it on a player account, and can manually adjust or freeze that player's balance from `/admin`.

---

## Phase 6: House Profit & Loss Analytics Dashboard
**Goal:** Provide the Admin (House) with real-time financial telemetry, profit/loss charts, and game-by-game breakdowns.

### 6.1 Tasks (`src/components/admin/HouseAnalytics.tsx`)
1. Install `recharts` (or build lightweight responsive SVG charts styled in our green/red poker palette).
2. **Top KPI Bento Row (Matching *Poker Core* Aesthetic):**
   - **Total House Net P&L (`₹`):** Cumulative `SUM(house_net_pnl)` across `pc_matches` (`#22C55E` green when in profit, `#EF4444` red when in loss).
   - **Total Wager Volume (`₹`):** `SUM(player_wager)` across all 1v1 matches.
   - **House Edge / Win Rate (`%`):** `(Total House Net P&L / Total Wager Volume) * 100`.
   - **Total Voucher Liability (`₹`):** Sum of all active user `wallet_balance` holdings + unredeemed active `redeem_codes`.
3. **Interactive Statistical Charts:**
   - **Daily / Cumulative House Profit & Loss Area Chart:** Tracks House P&L over time (`7D`, `30D`, `All Time` filter pills) with an emerald gradient above `0` and crimson below `0`.
   - **P&L by Game Bar Chart:** Compares House profit/loss across **Teen Patti**, **Poker**, **Blackjack**, and **Bluff** so the admin can see which game generates the highest house edge.
4. **Live House Match Feed:**
   - Recent 25 `pc_matches` showing Timestamp, Player Name, Game, Player Wager, Outcome, and House Net (`+₹100` green / `-₹150` red).

**Phase 6 Acceptance Gate:** Playing PC-vs-Player rounds updates the Admin KPI cards, cumulative P&L chart, and game-breakdown chart accurately.