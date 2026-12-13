# Review, UPCOMIG_PLAN Phase 2 (non-git workspace), 2026-12-13

**Reviewed by**: Staff Review Subagent (author model unspecified)
**Scope**: 6 files (`src/services/walletService.ts`, `src/hooks/useAuthWallet.ts`, `src/components/wallet/WalletDrawer.tsx`, `src/components/table/TableHeader.tsx`, `src/components/layout/SidebarNav.tsx`, `src/App.tsx`), uncommitted (non-git workspace)
**Verdict**: Changes requested

## Summary
Phase 2 integrates Supabase authentication, persistent wallet balances, voucher redemption, and a recent transaction ledger across `walletService.ts`, `useAuthWallet.ts`, `WalletDrawer.tsx`, `TableHeader.tsx`, `SidebarNav.tsx`, and `App.tsx`, preserving offline Friends Table fallback and keeping all balance writes behind the `redeem_voucher_code` RPC. However, **5 Major** issues should be fixed before proceeding: `fetchWalletTransactions` lacks a `user_id` filter (causing admins to see all players' rows in their personal drawer), `useAuthWallet` triggers duplicate initial fetches and suffers from out-of-order async race conditions across sign-out/account switches, silent error/null fallbacks trap signed-in or post-redeem users in the Guest Sign-In view, Google OAuth and sign-out drop errors as unhandled rejections, and none of the new Phase 2 code has automated Vitest coverage under the `configured` test suite. Several **Minor** issues—including missing `font-money` on the desktop `SidebarNav` balance (violating AC-1), stale form state in `WalletDrawer`, unguarded RPC payload casting, and tight mobile `TableHeader` overflow—also warrant cleanup.

## Major

### 🟠 `fetchWalletTransactions` omits `user_id` filter, mixing all users' ledger rows for admins, `src/services/walletService.ts:50-67`
**Problem**: `fetchWalletTransactions()` queries `wallet_transactions` with `.order('created_at', { ascending: false }).limit(30)` and no `.eq('user_id', ...)` filter. Under `supabase/migrations/002_wallet_pc_admin.sql:98-103`, policy `wallet_transactions_select_own_or_admin` grants `role = 'admin'` accounts `SELECT` access across every user's `wallet_transactions`.
**Why it matters**: When an admin opens `WalletDrawer`, their personal "Recent Transactions" list and `Bal: ₹...` figures mix together every player's transactions across the database rather than showing only their own ledger. Unauthenticated callers also issue an unnecessary PostgREST query before short-circuiting.
**Suggested fix**: Resolve the authenticated user (or accept `userId: string` from `useAuthWallet`) and filter `.eq('user_id', userId)` in `fetchWalletTransactions`, returning early when no user is signed in.

### 🟠 Duplicate initial fetches and stale async race conditions in `useAuthWallet`, `src/hooks/useAuthWallet.ts:18-67`
**Problem**: On mount, `useEffect` calls both `supabase.auth.getSession()` (`line 36`) and `supabase.auth.onAuthStateChange(...)` (`line 51`), which in `@supabase/supabase-js` v2 emits `INITIAL_SESSION` immediately—triggering `refreshWallet()` twice concurrently on every load. In addition, `refreshWallet()` (`lines 18-26`) has no `mounted` check or monotonic request-ID guard, `getSession().then(...)` lacks a `.catch(...)` handler, and `onAuthStateChange` fires `void refreshWallet()` without catching rejections.
**Why it matters**: Every signed-in page load issues duplicate auth/profile/transaction queries. Worse, if an in-flight `refreshWallet()` resolves after `signOut()` or an account switch, it writes the previous user's `profile` and `transactions` back into state while `user` is `null` or belongs to another session; a rejected `getSession()` leaves `loading` stuck `true` indefinitely.
**Suggested fix**: Drive initial session hydration from a single path (e.g., `onAuthStateChange`'s `INITIAL_SESSION` or `getSession` while ignoring `INITIAL_SESSION`), track a monotonic request counter (plus `mounted` flag) inside `refreshWallet` to discard stale responses, and handle rejections cleanly in both `getSession` and auth-state refreshes.

### 🟠 Swallowed fetch errors and `!profile` branching trap signed-in users in Guest UI and break post-redeem state, `src/services/walletService.ts:39,58` & `src/hooks/useAuthWallet.ts:18-26,109-116` & `src/components/wallet/WalletDrawer.tsx:135-145`
**Problem**: `fetchWalletState()` (`walletService.ts:39`) and `fetchWalletTransactions()` (`walletService.ts:58`) return `null` and `[]` on any error without surfacing it. Meanwhile, `WalletDrawer.tsx:135` branches on `!profile` rather than `!user`, and neither `App.tsx` nor `WalletDrawer.tsx` consumes `authWallet.user`, `authWallet.loading`, or a wallet fetch error. Additionally, `signInWithEmail` (`useAuthWallet.ts:69-73`) resolves before the asynchronous `onAuthStateChange` `refreshWallet()` finishes, and `redeemVoucher` (`useAuthWallet.ts:109-116`) awaits `refreshWallet()` after `redeemCodeRpc(code)` has already committed.
**Why it matters**: While initial session/profile loading is in flight, immediately after email sign-in, or if a signed-in user's `profiles` row fails to load (transient error or missing profile row), the user sees *"Guest mode active. Sign in..."* with no error message and no `Sign Out` button. Even worse, if `redeemCodeRpc` succeeds on the server and the follow-up `refreshWallet()` fails or returns `null`, the UI either displays *"Failed to redeem code."* (prompting a retry that hits *"You have already claimed this code"*) or wipes `profile` back to `null`.
**Suggested fix**: Have `walletService` throw on actual Supabase query errors, track `error` in `useAuthWallet`, pass `user`, `loading`, and `walletError` into `WalletDrawer` so signed-in users see a loading/retry/sign-out fallback instead of Guest UI, and in `redeemVoucher` preserve/update `profile.wallet_balance` from the RPC's returned `newBalance` if `refreshWallet()` encounters a transient failure.

### 🟠 Unhandled promise rejections and missing error/busy handling on Google OAuth and Sign Out, `src/components/wallet/WalletDrawer.tsx:148,252` & `src/hooks/useAuthWallet.ts:101-107`
**Problem**: `WalletDrawer` invokes `onClick={() => void onSignInGoogle()}` (`line 148`) and `onClick={() => void onSignOut()}` (`line 252`) without `try/catch`, busy locking, or error state updates. Meanwhile, `useAuthWallet.ts:103` ignores the `{ error }` result returned by `supabase.auth.signOut()` and unconditionally clears local state.
**Why it matters**: If Google OAuth is misconfigured, blocked, or offline, clicking "Continue with Google" throws an unhandled promise rejection and gives the user zero feedback in `authError`, while repeated clicks can fire concurrent OAuth attempts. Similarly, failed sign-outs silently fail to surface errors or leave the server session intact.
**Suggested fix**: Wrap `onSignInGoogle` and `onSignOut` handlers in `WalletDrawer` with `try/catch` and busy state (`authBusy` / sign-out busy state) surfacing errors in the drawer, and check `{ error }` from `supabase.auth.signOut()` in `useAuthWallet`.

### 🟠 Zero automated test coverage for Phase 2 services, hook, and UI branches (`TEST_SIGNAL = configured`), `src/services/walletService.ts:1-94`
**Problem**: Vitest is configured and passing (`6` files, `25` tests), yet none of the Phase 2 files (`walletService.ts`, `useAuthWallet.ts`, `WalletDrawer.tsx`) or the new wallet integration props in `TableHeader.tsx`, `SidebarNav.tsx`, and `App.tsx` have unit or component tests.
**Why it matters**: Security- and UX-critical branches—voucher code regex/normalization (`^[A-Z0-9_-]{4,20}$`), RPC error propagation, auth state transitions, `user_id` scoping, and frozen-account (`is_frozen`) locking—currently have zero regression protection.
**Suggested fix**: Add Vitest coverage for `walletService.ts` (mocked Supabase client covering unconfigured mode, code format validation, RPC errors, `user_id` transaction filtering, and malformed payloads), `useAuthWallet.ts` (session hydration, sign-out race safety, and `redeemVoucher` refresh behavior), and `WalletDrawer.tsx` / `TableHeader.tsx` / `SidebarNav.tsx` rendering states (`!isConfigured`, guest, signed-in, `is_frozen`, redeem errors).

## Minor

### 🟡 Desktop `SidebarNav` omits `font-money` on wallet balance, violating AC-1 and `AGENTS.md`, `src/components/layout/SidebarNav.tsx:87`
**Problem**: Line `87` renders `<span>{walletBalance !== null ? `₹${walletBalance.toFixed(2)}` : 'Sign In / Wallet'}</span>` without `className="font-money"`, whereas the mobile header (`line 119`) and `TableHeader.tsx:77` both apply `font-money`.
**Why it matters**: Violates **AC-1** (`docs/specs/0002-user-wallet-and-redeem-drawer.md:22`) and `docs/AGENTS.md:18`, which require `JetBrains Mono` with `tabular-nums` on all currency displays in `SidebarNav` and `TableHeader`.
**Suggested fix**: Apply `font-money` to the balance `<span>` on line `87` when `walletBalance !== null`.

### 🟡 `WalletDrawer` keeps stale form/feedback state across mode switches, close/reopen, and sign-out, `src/components/wallet/WalletDrawer.tsx:40-52,62,83-97,162-184`
**Problem**: Because `WalletDrawer` stays mounted while `isOpen` is `false` (`line 62`), `authError`, `authSuccess`, `redeemError`, `redeemSuccess`, `codeInput`, and plaintext `password` persist across closing/reopening the drawer and across sign-out/sign-in cycles. Switching between `Sign In` and `Create Account` (`lines 164, 175`) also leaves prior `authError`/`authSuccess` banners visible. Additionally, `handleRedeemSubmit` (`lines 83-97`) relies solely on the submit button's `disabled` attribute without checking `if (redeemBusy || profile.is_frozen) return;`.
**Why it matters**: Users see misleading errors or old redemption confirmations from a previous tab, mode, or session, and plaintext password state lingers in component memory after the drawer closes.
**Suggested fix**: Reset transient errors, success banners, and sensitive inputs (`password`, `codeInput`) when `isOpen` becomes `false`, when `profile?.id` changes, and when switching `authMode`; add an explicit `if (redeemBusy || profile.is_frozen) return;` guard at the top of `handleRedeemSubmit`.

### 🟡 Unguarded RPC payload cast and `Number(...)` parsing can throw `TypeError` or render `₹NaN`, `src/services/walletService.ts:44,62-63,89-93`
**Problem**: `redeemCode` casts `data as { new_balance: number; credited_amount: number }` without checking that `data` is a non-null object or that `Number(...)` produces finite numbers. `fetchWalletState` (`line 44`) and `fetchWalletTransactions` (`lines 62-63`) also call `Number(...)` without `Number.isFinite` checks.
**Why it matters**: A null or unexpected RPC payload throws an unhandled `TypeError` on `payload.new_balance`, and any non-finite value renders `+₹NaN` across `WalletDrawer`, `TableHeader`, and `SidebarNav`.
**Suggested fix**: Validate that `redeem_voucher_code` returns a non-null object with finite numeric `new_balance` and `credited_amount`, throwing a clean error otherwise, and verify `Number.isFinite` when mapping `wallet_balance`, `amount`, and `balance_after`.

### 🟡 `TableHeader` action row overflows narrow mobile screens when wallet balance and table controls coexist, `src/components/table/TableHeader.tsx:67-117`
**Problem**: Adding the `Wallet` balance pill (`₹X.XX +`) beside `Rules`, `Undo`, and `End Game` in a single non-wrapping flex row (`line 30`) pushes total header width past ~375px on mobile viewports (only `Undo` collapses its text label on `<sm`), where `App.tsx:147`'s `overflow-x-clip` clips controls off-screen.
**Why it matters**: Players on mobile phones during active table sessions may have `End Game` or header badges clipped or squeezed off the viewport.
**Suggested fix**: Compact mobile table header controls (e.g., hide `Rules` text on `<sm`, tighten horizontal padding/gaps below `sm`, or allow clean wrapping on small screens).

## Nits
- ⚪ `src/components/layout/SidebarNav.tsx:86-89` & `src/components/table/TableHeader.tsx:81`, Guest wallet triggers render `<Wallet>` (and `<Plus>` on desktop `SidebarNav.tsx:89` even when signed out) instead of a `<Lock>` indicator described in AC-2.
- ⚪ `src/App.tsx:122-140,233-251`, `<RulesDrawer>` and `<WalletDrawer>` JSX blocks are duplicated identically across the pre-game and active-table return branches rather than rendered once.
- ⚪ `src/components/wallet/WalletDrawer.tsx:187-213,278-288`, Form inputs rely solely on `placeholder` without `<label>` or `aria-label` (unlike `SuggestionFormView.tsx`), and `line 335` falls back to raw `tx.tx_type` enum strings when `reference_note` is null.
- ⚪ `src/services/walletService.ts:28-31`, `fetchWalletState()` performs an extra `supabase.auth.getUser()` network call on every `refreshWallet()` even though `useAuthWallet` already has `session.user`.

## Strengths
- Strict adherence to zero client-side balance/role/freeze writes: `walletService.ts` reads `profiles` and `wallet_transactions` over RLS and mutates balances exclusively through `supabase.rpc('redeem_voucher_code', ...)`, with uppercase normalization and `^[A-Z0-9_-]{4,20}$` pre-validation matching the SQL migration.
- Complete isolation from `useGameSession.ts` (`chipstack_session_v1`), ensuring Friends Table pass-and-play sessions remain unaffected and work cleanly when Supabase env vars are absent (`!isConfigured` fallback).
- Clean visual integration with the Obsidian Felt & Emerald Bento design system (`WalletDrawer` Escape/backdrop dismissal, `role="dialog"`, `is_frozen` warning banner and disabled button state, and emerald/crimson transaction styling).

## Test coverage
Running `npx vitest run` passes all 6 existing test files (25 tests) and `npm run build` (`tsc -b` + `vite build`) succeeds with zero errors, verifying core engines (`potEngine`, `houseEngine`, `settlement`), `useGameSession`, `LeaderboardView`, and `src/lib/supabase.ts` initialization. However, **0%** of the new Phase 2 modules (`src/services/walletService.ts`, `src/hooks/useAuthWallet.ts`, `src/components/wallet/WalletDrawer.tsx`) and wallet UI triggers (`TableHeader.tsx`, `SidebarNav.tsx`, `App.tsx`) are covered by automated tests.
