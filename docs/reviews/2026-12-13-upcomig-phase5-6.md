# Review, UPCOMIG_PLAN Phases 5–6 (non-git workspace), 2026-12-13

**Reviewed by**: Staff Review Subagent (author model unspecified)
**Scope**: 6 files (`supabase/migrations/003_admin_toggle_code.sql`, `src/services/adminService.ts`, `src/components/admin/AdminGuard.tsx`, `src/components/admin/AdminConsole.tsx`, `src/components/admin/HouseAnalytics.tsx`, `src/App.tsx`), uncommitted (non-git workspace)
**Verdict**: Changes requested

## Summary
Phases 5 and 6 implement the `admin_toggle_code_active` RPC (`003_admin_toggle_code.sql`), the Supabase admin service (`adminService.ts`), the Redeem Code Generator and User Wallet Manager (`AdminConsole.tsx`), and the House P&L Analytics view (`HouseAnalytics.tsx`), alongside lazy-loaded `/admin` splitting in `src/App.tsx` and updated session listeners in `AdminGuard.tsx`. While the lazy `/admin` chunk split (`AdminGuard` 4.84 kB and `AdminConsole` 23.62 kB separate from the 638.84 kB player bundle), server-enforced `is_admin()` RPC gating, and Obsidian Felt & Emerald Bento UI consistency are solid improvements, **4 Major** issues must be addressed before proceeding: an `AdminGuard` `onAuthStateChange` race breaks `AdminLoginPage`'s sign-out/lockout flow for non-admin logins (while still using `getSession()` without unmount checks), hard-capped `.limit(50/100/200)` fetches silently corrupt all House P&L KPIs/charts and user search, `HouseAnalytics` counts expired redeem codes in active voucher liability, and **0%** of the new Phase 5–6 (and Phase 4 `/admin`) logic has automated test coverage under the `configured` test signal.

## Major

### 🟠 Auth-lifecycle race on non-admin login, `getSession()` usage, and missing unmount guard in `AdminGuard`, `src/components/admin/AdminGuard.tsx:17-69`
**Problem**:
1. While `AdminGuard` is in `status === 'unauthenticated'` and rendering `<AdminLoginPage />`, its `supabase.auth.onAuthStateChange` listener (`lines 55-64`) calls `void verifyAdmin()` immediately whenever a non-null `session?.user` arrives. When a user submits regular player credentials on `AdminLoginPage` (`src/components/admin/AdminLoginPage.tsx:42-60`), `signInWithPassword` emits `SIGNED_IN`, causing `AdminGuard`'s `verifyAdmin()` to query `profiles.role` and invoke `redirectRef.current()` (`line 40`) concurrently with `AdminLoginPage`'s own `profiles` check, `await supabase.auth.signOut()`, `failedAttempts` increment, and generic error display (`"Invalid credentials or unauthorized access."`). Because `redirectRef.current()` unmounts `AdminGuard` and `AdminLoginPage`, the non-admin user can be redirected to `/` while still signed in, bypassing both the generic error masking and the 5-attempt lockout. On a valid admin login, this also triggers three concurrent `profiles` lookups (`AdminLoginPage`, `onAuthStateChange`, and `onSuccess`).
2. `verifyAdmin` (`lines 24-26`) still calls `supabase.auth.getSession()` (local storage read without server JWT validation and ignoring `{ error }`) rather than `supabase.auth.getUser()`, redirects to `/` on any `profiles` query `error` (`line 39`, including transient network errors or revoked/expired tokens) instead of falling back to `AdminLoginPage`, and checks `mounted` only in `onAuthStateChange` (`line 58`)—never inside `verifyAdmin()` after its `await` points.

**Why it matters**: Non-admin credential attempts on `/admin` leak account existence by redirecting to `/` logged in instead of showing the generic auth error and incrementing lockout; transient network blips during token refresh boot an active admin back to `/`; and unmounted async completions can call `setStatus` or `redirectRef.current()` after leaving `/admin`.

**Suggested fix**: Validate sessions with `supabase.auth.getUser()` inside `verifyAdmin()`, guard state updates and redirects with an `isMounted` flag after every `await`, only redirect to `/` when `profile` is successfully fetched and `profile.role !== 'admin'` (falling back to `'unauthenticated'` on auth/network errors), and pause or scope `onAuthStateChange` handling so `AdminGuard` does not race `AdminLoginPage` mid-submission (`SIGNED_IN` while `status === 'unauthenticated'`)—either letting `AdminLoginPage` own sign-in failure/sign-out before calling `onSuccess` or authorizing directly from a single verified login path.

### 🟠 Hard-capped `limit(50/100/200)` fetches silently truncate House P&L KPIs, charts, liability totals, and admin search, `src/services/adminService.ts:35-48, 90-105, 135-150` & `src/components/admin/HouseAnalytics.tsx:27-51, 258` & `src/components/admin/AdminConsole.tsx:170-177`
**Problem**: `fetchAdminCodes()`, `fetchAdminUsers()`, and `fetchHouseMatches()` cap queries at `50`, `100`, and `200` rows respectively (`src/services/adminService.ts:41, 96, 141`). `AdminConsole.tsx` passes those truncated slices straight into `<HouseAnalytics />` (`line 215`), which computes `"Total House Net P&L"`, `"Total Wager Volume"`, `"House Edge"`, `"Voucher & Wallet Liability"`, `"Cumulative House Profit & Loss"` (`7D`/`30D`/`All Time`), and `"P&L by Game"` strictly in memory over those capped arrays (`src/components/admin/HouseAnalytics.tsx:27-81`). Meanwhile, `userMap.get(m.user_id) ?? 'Player'` (`HouseAnalytics.tsx:258`) silently loses player names for matches whose user is outside the newest 100 profiles, and `AdminConsole`'s `filteredUsers` (`AdminConsole.tsx:170-177`) and code list only search/show the newest 100 users / 50 codes.

**Why it matters**: As soon as the platform exceeds 200 `pc_matches`, 100 `profiles`, or 50 `redeem_codes`, every financial KPI and chart on the House Analytics dashboard silently underreports All-Time/30D/7D totals and liabilities with no warning, and older users or active promo codes become unsearchable and unmanageable in the Operations view.

**Suggested fix**: Add an admin-only `SECURITY DEFINER` Postgres RPC (or aggregate views/queries) to compute exact server-side sums (`SUM(house_net_pnl)`, `SUM(player_wager)`, `SUM(wallet_balance)`, unredeemed code liability, game-level totals, and daily time-series buckets for `7D`/`30D`/`ALL`), keep the Recent 25 feed joined to `profiles.display_name`/`email` server-side, and add server-backed search or pagination for `fetchAdminUsers()` and `fetchAdminCodes()`.

### 🟠 Expired redeem codes are counted in `"Voucher & Wallet Liability"`, `src/components/admin/HouseAnalytics.tsx:48-50`
**Problem**: `unredeemedCodes` filters `codes.filter((c) => c.is_active && c.uses_count < c.max_uses)` (`lines 48-50`) without checking `c.expires_at`. By contrast, `redeem_voucher_code` (`supabase/migrations/002_wallet_pc_admin.sql:174`) rejects expired codes (`expires_at is null or expires_at > now()`) and `getCodeStatus()` (`src/components/admin/AdminConsole.tsx:35-37`) marks them `'Expired'`.

**Why it matters**: Any expired promotional voucher with remaining uses remains permanently counted in `"Voucher & Wallet Liability"` unless manually deactivated, overstating House liabilities in financial reporting.

**Suggested fix**: Exclude codes where `c.expires_at !== null && new Date(c.expires_at).getTime() <= Date.now()` from `unredeemedCodes` (and enforce the same condition in the server-side analytics query once moved to SQL).

### 🟠 Zero automated test coverage for Phase 5–6 (and Phase 4 `/admin`) logic (`TEST_SIGNAL = configured`), `src/services/adminService.ts:1-150` & `src/components/admin/AdminGuard.tsx:1-90` & `src/components/admin/AdminConsole.tsx:1-519` & `src/components/admin/HouseAnalytics.tsx:1-278` & `src/App.tsx:22-108`
**Problem**: Vitest is configured and passing (`9` files / `31` tests), yet none of the new Phase 5–6 or updated Phase 4 code has automated tests: `adminService.ts` (code regex validation, `amount` validation, error throwing, numeric normalization), `AdminGuard.tsx` (unauthenticated fallback, non-admin redirect, `onAuthStateChange` revocation, error handling), `AdminConsole.tsx` (`getCodeStatus` state precedence, user search filtering, balance modal validation), `HouseAnalytics.tsx` (`7D`/`30D`/`ALL` filtering, KPI math, liability computation, cumulative series, per-game totals), `/admin` route resolution in `App.tsx`, and `003_admin_toggle_code.sql`.

**Why it matters**: Under the `configured` test signal, untested security checks, validation logic, and financial P&L calculations can regress silently across future edits without CI failure.

**Suggested fix**: Add Vitest unit/component tests covering `adminService` validation and RPC error handling (mocking `supabase`), `HouseAnalytics` metric/chart/filter calculations (including expired codes and single-match edge cases), `AdminConsole` `getCodeStatus`/filtering/modal submission, and `AdminGuard` + `/admin` routing transitions.

## Minor

### 🟡 `HouseAnalytics` cumulative chart renders blank for 1 match, omits area gradient/zero line/axes, shows 4% green bars for `₹0.00` games, and omits match `outcome`, `src/components/admin/HouseAnalytics.tsx:54-61, 84-100, 197-204, 226-234, 251-271`
**Problem**:
1. When `cumulativeSeries.length === 1`, `svgPoints` (`lines 90-99`) emits a single `"x,y"` coordinate; an SVG `<polyline>` (`lines 197-203`) with one point draws zero segments, leaving the chart card blank even when 1 match exists.
2. `docs/UPCOMIG_PLAN.md:156` calls for a `"Daily / Cumulative House Profit & Loss Area Chart"` with an emerald gradient above `0` and crimson below `0`, whereas the component renders an unlabeled `<polyline>` with no area fill/gradient, no `0` baseline, no time/value axes or tooltips, and `cumulativeSeries` (`lines 54-61`) assumes `matches` are sorted descending and spaces points by match count instead of timestamp.
3. In `"P&L by Game"`, `style={{ width: `${Math.max(4, g.pct)}%` }}` with `g.value >= 0 ? 'bg-emerald-money' : 'bg-crimson-danger'` (`lines 228-231`) renders a 4% emerald bar for games with `₹0.00` P&L.
4. In `"Recent 25 House Matches"` (`lines 251-271`), `m.outcome` (`player_win`, `blackjack_win`, `pc_win`, `push`) is omitted despite `docs/UPCOMIG_PLAN.md:159` explicitly specifying `Outcome` alongside Timestamp, Player Name, Game, Player Wager, and House Net.

**Why it matters**: Single-match environments show an empty chart, zero-activity games look profitable, positive/negative P&L swings lack a visual zero reference, and admins cannot distinguish `blackjack_win` vs `player_win` vs `push` in the live match feed.

**Suggested fix**: Sort `cumulativeSeries` chronologically by `created_at` (or group by day), render a `<circle>` marker when `length === 1` alongside a `0` reference line and emerald/crimson area gradient above/below zero, set zero-value game bars to `0%` width (or neutral muted styling), and display a formatted outcome badge in each Recent 25 feed item.

### 🟡 Incomplete client validation, silent coercion, and unguarded RPC payload casts in `adminService.ts` and `AdminConsole.tsx`, `src/services/adminService.ts:50-77, 107-122` & `src/components/admin/AdminConsole.tsx:104-109, 482-504`
**Problem**:
1. `adjustUserBalance()` (`src/services/adminService.ts:107-122`) performs no client-side validation on `delta` (`Number.isFinite`, non-zero, `numeric(12,2)` bounds) or `note` (`trim().length >= 3`) as required by `docs/UPCOMIG_PLAN.md:120` (`"numeric bounds checks on balance edits"`), and directly accesses `(data as { new_balance: number }).new_balance` (`line 121`)—throwing a `TypeError` if `data` is `null` or malformed (same unguarded cast in `generateAdminCode` at `line 75`).
2. `generateAdminCode()` does not validate `maxUses` (`Number.isInteger` and `>= 1`) or decimal precision/bounds on `amount`, while `AdminConsole.tsx:107` silently coerces `0`, negative, fractional, or `NaN` values in `maxUsesInput` to `1` via `Math.max(1, Math.floor(Number(maxUsesInput) || 1))` without informing the user, and `line 108` calls `new Date(expiresInput).toISOString()` without guarding invalid dates (`RangeError`).
3. In the Adjust Balance modal (`AdminConsole.tsx:482-504`), `step={1}` blocks decimal rupee adjustments on `numeric(12,2)` balances, and whitespace-only notes (e.g., `"   "`) pass HTML `minLength={3}` and fail only after the RPC round-trip.

**Why it matters**: Invalid form inputs either get silently altered (`maxUses = 0` becomes `1`), fail with raw SQL/JS errors (`RangeError` / `TypeError` / Postgres overflow), or require unnecessary network round-trips before surfacing basic validation feedback.

**Suggested fix**: Add explicit validation in `adminService.ts` (`maxUses` positive integer, finite non-zero `delta` within `numeric(12,2)` bounds, `note.trim().length >= 3`, and runtime guards on RPC responses), surface clear validation messages in `AdminConsole` instead of silently coercing `maxUses`, use `step="0.01"` for `delta` and `amount`, and validate `expiresInput` before calling `toISOString()`.

### 🟡 Missing concurrency/busy guards on row toggles and modal dismissal, plus modal accessibility gaps in `AdminConsole`, `src/components/admin/AdminConsole.tsx:129-147, 454-516`
**Problem**: `handleToggleCode` (`lines 129-137`) and `handleToggleFreeze` (`lines 139-147`) have no in-flight busy state or button disabling, so rapid double-clicks send concurrent RPCs with the same stale `!c.is_active` or `!u.is_frozen` value. Additionally, the Adjust Balance modal (`lines 454-516`) lacks `role="dialog"`, `aria-modal="true"`, an `Escape` key handler, and a display of `adjustTarget.wallet_balance`, and clicking the backdrop (`line 458`) closes the modal even while `adjustBusy` is `true`.

**Why it matters**: Double-clicking Freeze/Activate triggers unnecessary conflicting RPC calls, closing the modal mid-submit hides submission progress/errors, and screen-reader/keyboard users lack dialog semantics and `Escape` dismissal (which `WalletDrawer.tsx` already implements).

**Suggested fix**: Track per-row busy IDs (`togglingCodeId` / `togglingUserId`) to disable buttons during active toggles, guard backdrop clicks with `if (!adjustBusy)`, add `role="dialog"`, `aria-modal="true"`, `aria-labelledby`, and `Escape` closing to the modal, and show the target user's current `wallet_balance` inside the modal.

### 🟡 `/admin/` trailing-slash mismatch, unconditional `useAuthWallet()` execution on `/admin`, and missing direct email sourcing, `src/App.tsx:55, 60, 73, 91`
**Problem**: `window.location.pathname === '/admin'` (`src/App.tsx:55, 60`) fails when users visit `/admin/`, rendering the player app instead of `AdminGuard`. Furthermore, `useAuthWallet()` (`line 73`) still runs unconditionally on `/admin`, registering a second `onAuthStateChange` listener and firing both `fetchWalletState()` and `fetchWalletTransactions()` (`src/hooks/useAuthWallet.ts:25-28`), while `App.tsx:91` reads the admin email from `authWallet.profile?.email ?? 'Admin'` (falling back to `'Admin'` while loading or if `fetchWalletTransactions()` errors).

**Why it matters**: Visiting `/admin/` silently misses the admin console, `/admin` loads unnecessary player wallet transaction rows on every login/refresh, and the console header email depends on an unrelated wallet query succeeding.

**Suggested fix**: Normalize the pathname check (e.g., `pathname.replace(/\/+$/, '') === '/admin'`), defer or isolate `useAuthWallet()` from `/admin` (or skip wallet fetching while `isAdminRoute` is `true`), and pass the verified admin email/profile from `AdminGuard`.

### 🟡 `admin_toggle_code_active` silently coerces `NULL` `p_is_active` to `false`, `supabase/migrations/003_admin_toggle_code.sql:21`
**Problem**: `set is_active = coalesce(p_is_active, false)` silently deactivates a redeem code if `p_is_active` is passed as `null`, mirroring the same `coalesce(..., false)` pattern noted in Phase 1 for `admin_toggle_user_freeze`.

**Why it matters**: A malformed/missing boolean parameter silently disables an active voucher code instead of failing loudly.

**Suggested fix**: Check `if p_code_id is null or p_is_active is null then raise exception ...; end if;` before running the `UPDATE`.

## Nits
- ⚪ `src/components/admin/AdminConsole.tsx:309-355, 382-447`, Code cards never render `c.expires_at` (so expiration timestamps are hidden), and neither the codes list nor `filteredUsers` renders an empty state when 0 rows match.
- ⚪ `src/components/admin/AdminConsole.tsx:119-127, 333-343, 470`, `handleCopyCode` uses an uncleaned `setTimeout` that collides when copying multiple codes within 1.5s, and the icon-only copy button and modal close button lack `aria-label` attributes.
- ⚪ `src/components/admin/AdminConsole.tsx:76-93, 214-215`, Every mutation calls `loadAll()` to re-fetch all three tables (`codes`, `users`, `matches`), and the `House Analytics` tab provides no Refresh button without switching back to `Operations`.
- ⚪ `src/App.tsx:85-104`, The `/admin` header includes `Back to ChipStack` but has no `Sign Out` button to end the admin session directly from the console.

## Strengths
- Route-level bundle isolation of `/admin`: `src/App.tsx:22-27, 75-108` lazy-loads `AdminGuard` and `AdminConsole`, and `npm run build` confirms Vite emits separate `AdminGuard` (`4.84 kB`) and `AdminConsole` (`23.62 kB`) chunks rather than bundling admin UI and RPC calls into the main player bundle (`638.84 kB`).
- Clean `SECURITY DEFINER` RPC hardening in `supabase/migrations/003_admin_toggle_code.sql:4-34`: sets `search_path = public`, enforces `public.is_admin()`, checks `if not found`, and revokes `PUBLIC` execute while granting only `authenticated`.
- Consistent Obsidian Felt & Emerald Bento UI and Anti-Spreadsheet compliance: `AdminConsole.tsx` and `HouseAnalytics.tsx` follow the `#0C110E`/`#131A16`/`#1F2B24` palette, apply `font-money` (`JetBrains Mono` `tabular-nums`) to monetary values and counters, and use zero HTML `<table>`/`<tr>`/`<td>` elements.

## Test coverage
`npx vitest run` passes all `9` existing test files (`31` tests) and `npm run build` (`tsc -b` + `vite build`) succeeds with zero errors. However, **0%** of the Phase 5–6 implementation (`supabase/migrations/003_admin_toggle_code.sql`, `src/services/adminService.ts`, `src/components/admin/AdminConsole.tsx`, `src/components/admin/HouseAnalytics.tsx`) and Phase 4 `/admin` guard/routing (`src/components/admin/AdminGuard.tsx`, `src/App.tsx`) has automated test coverage.
