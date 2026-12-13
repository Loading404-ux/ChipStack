# Review, UPCOMIG_PLAN Phase 4 (non-git workspace), 2026-12-13

**Reviewed by**: Staff Review Subagent (author model unspecified)
**Scope**: 4 files (`src/components/admin/AdminGuard.tsx`, `src/components/admin/AdminLoginPage.tsx`, `vercel.json`, and `/admin` routing in `src/App.tsx`), uncommitted (non-git workspace)
**Verdict**: Changes requested

## Summary
Phase 4 introduces `/admin` SPA routing in `src/App.tsx`, Vercel rewrite fallback in `vercel.json`, the database-backed `AdminGuard`, and the hardened `AdminLoginPage` with generic error messaging and no public admin signup path. While visual styling aligns with the Obsidian Felt & Emerald Bento system and `profiles.role === 'admin'` is verified from Supabase rather than hardcoded or read from `localStorage`, **3 Major** issues must be addressed before proceeding: an unstable redirect callback combined with missing `onAuthStateChange` and error/cancellation handling creates a login race condition and leaves authorized sessions unrevoked on sign-out, static `/admin` imports bundle admin UI directly into the main player JS chunk (`641.85 kB`), and none of the new Phase 4 security logic is covered by automated tests under the `configured` test signal.

## Major

### 🟠 Auth-lifecycle race, missing session-revocation listener, and unhandled async errors in `AdminGuard`, `src/components/admin/AdminGuard.tsx:15-48` & `src/App.tsx:60-71` & `src/components/admin/AdminLoginPage.tsx:57-60`
**Problem**:
1. `handleRedirectHome` (`src/App.tsx:60-65`) is recreated on every `App` render (where `useAuthWallet()` runs unconditionally at `src/App.tsx:67`), and `AdminGuard` includes `onRedirectHome` in `verifyAdmin`'s `useCallback` dependencies (`src/components/admin/AdminGuard.tsx:43`), firing `void verifyAdmin()` inside `useEffect` (`lines 45-47`). When a user submits regular player credentials on `AdminLoginPage`, `supabase.auth.signInWithPassword` (`src/components/admin/AdminLoginPage.tsx:42-45`) triggers `useAuthWallet`'s `onAuthStateChange` (`src/hooks/useAuthWallet.ts:48-55`), which re-renders `App`, changes `handleRedirectHome`'s identity, and re-runs `AdminGuard`'s `verifyAdmin()` concurrently with `AdminLoginPage`'s `profiles` lookup and `await supabase.auth.signOut()` (`line 58`). That concurrent check races to call `onRedirectHome()` before `AdminLoginPage` completes sign-out, shows its error banner, or increments `failedAttempts`.
2. `AdminGuard.tsx:21-43` uses `supabase.auth.getSession()` (local storage read, ignoring `{ error }`) rather than `supabase.auth.getUser()` (server-verified session check), lacks `try/catch` and an unmount cancellation guard (leaving `status` stuck on `'checking'` if a call throws, or invoking `onRedirectHome()` after unmount), treats any `profiles` error (`line 36`, including an expired or revoked JWT) as a non-admin redirect instead of falling back to `AdminLoginPage`, and never subscribes to `supabase.auth.onAuthStateChange`—leaving `status === 'authorized'` indefinitely if the admin signs out in another tab or the session expires.
3. `AdminLoginPage.tsx:58` ignores the `{ error }` result from `await supabase.auth.signOut()`, risking leaving a non-admin session active if sign-out fails.

**Why it matters**: Non-admin login attempts on `/admin` trigger nondeterministic redirect-vs-signout races and redundant DB/auth queries on every `App` render, network/storage rejections trap users on `"Verifying admin session..."`, and an unlocked Admin Console stays rendered after sign-out or session revocation.

**Suggested fix**: Memoize `handleRedirectHome` with `useCallback` in `src/App.tsx` (and/or reference it via a ref in `AdminGuard`), validate sessions with `supabase.auth.getUser()` inside `try/catch` with an unmount cancellation guard, subscribe to `supabase.auth.onAuthStateChange` inside `AdminGuard` to reset to `'unauthenticated'` on `SIGNED_OUT` (avoiding mid-login races with `AdminLoginPage`), redirect to `/` only for confirmed authenticated non-admin profiles, and check `{ error }` on `supabase.auth.signOut()` in `AdminLoginPage`.

### 🟠 Static `/admin` imports and inline console leak admin UI code into the public player bundle, `src/App.tsx:2, 69-96` & `src/components/admin/AdminGuard.tsx:3`
**Problem**: `src/App.tsx:2` statically imports `AdminGuard` (which statically imports `AdminLoginPage` at `src/components/admin/AdminGuard.tsx:3`) and embeds the Admin Console JSX inline (`src/App.tsx:69-96`). As confirmed by `npm run build`, Vite emits a single `dist/assets/index-D8SzawtA.js` (`641.85 kB`) chunk downloaded by every visitor at `/`.

**Why it matters**: Directly violates `docs/UPCOMIG_PLAN.md:117` (*"If authenticated as a regular `player`, immediately redirect to `/` without leaking admin UI bundles or API endpoints"*). Regular players visiting `/` download the `/admin` UI code now, and once Phases 5–6 add `AdminConsole` and `HouseAnalytics` under this branch, all admin RPCs and dashboard components will also ship in the public bundle.

**Suggested fix**: Extract the `/admin` route wrapper and Admin Console into dedicated modules loaded via `React.lazy` and `Suspense` only when `isAdminRoute` is `true`, and lazy-load the Admin Console bundle inside `AdminGuard` only after `status === 'authorized'`.

### 🟠 Zero automated test coverage for Phase 4 guard, login lockout, and `/admin` routing (`TEST_SIGNAL = configured`), `src/components/admin/AdminGuard.tsx:1-67` & `src/components/admin/AdminLoginPage.tsx:1-156` & `src/App.tsx:48-96`
**Problem**: Vitest is configured and running (`9` files, `31` tests), yet none of the Phase 4 security-relevant branching logic or error handling has automated tests: `AdminGuard` (`!isSupabaseConfigured`, unauthenticated rendering of `AdminLoginPage`, `role !== 'admin'` redirect to `/`, `role === 'admin'` access, error handling), `AdminLoginPage` (generic error masking on auth failure and non-admin sign-out, 5-attempt lockout disabling submit, countdown expiration), and `/admin` routing/`popstate` behavior in `src/App.tsx`.

**Why it matters**: Under the `configured` test signal, untested security-relevant branching and error paths leave regressions in route gating, lockout behavior, and player redirects without automated regression protection.

**Suggested fix**: Add Vitest tests (with mocked `supabase` auth and `profiles` queries) covering `AdminGuard` state transitions and redirects, `AdminLoginPage` error masking, non-admin sign-out, and lockout behavior, plus `/admin` route resolution and `handleRedirectHome` history updates.

## Minor

### 🟡 Lockout cooldown is fixed at 30s rather than progressive, resets on reload/unmount, and recreates `setInterval` every second, `src/components/admin/AdminLoginPage.tsx:10-27, 65-70`
**Problem**: After `MAX_ATTEMPTS = 5` failures, `AdminLoginPage` applies a fixed `LOCKOUT_SECONDS = 30` cooldown and resets `failedAttempts` to `0` (`lines 67-70`), repeating the same 30s delay on every 5-failure cycle instead of escalating progressively (`docs/UPCOMIG_PLAN.md:119`). Lockout state also resets on page reload or navigating away and back, and the countdown `useEffect` (`lines 21-27`) includes `lockoutRemaining` in its dependency array, clearing and recreating `setInterval` on every tick.

**Why it matters**: Misses the progressive backoff requirement in `docs/UPCOMIG_PLAN.md:119` (leaving rate limiting solely to Supabase Auth server limits), suffers timer drift when browser tabs sleep, and causes unnecessary interval churn every second.

**Suggested fix**: Escalate cooldown durations across consecutive lockouts (e.g., `30s -> 60s -> 120s`), track expiry via a wall-clock timestamp (optionally persisted in `sessionStorage` without storing any credentials or admin flags), and drive the timer effect from a boolean active state rather than `lockoutRemaining`.

### 🟡 `/admin/` trailing-slash path misses admin route and `App.tsx` unconditionally runs `useAuthWallet()` on `/admin`, `src/App.tsx:48-58, 67, 78`
**Problem**: `window.location.pathname === '/admin'` (`src/App.tsx:49, 54`) fails to match `/admin/` (or nested admin paths), silently rendering the player dashboard. Additionally, `useAuthWallet()` (`line 67`) runs unconditionally even when `isAdminRoute` is `true`, registering a second `onAuthStateChange` listener and firing both `fetchWalletState()` and `fetchWalletTransactions()` (`src/hooks/useAuthWallet.ts:25-28`), while `src/App.tsx:78` displays `authWallet.profile?.email ?? 'Admin'` instead of the profile verified by `AdminGuard`.

**Why it matters**: Visiting `/admin/` drops users into the player app instead of the admin gate, `/admin` triggers unnecessary `wallet_transactions` queries, and the console header briefly falls back to `'Admin'` while `authWallet` loads or if `fetchWalletTransactions` fails.

**Suggested fix**: Normalize the pathname check (stripping trailing slashes or matching `/admin` and `/admin/*`), avoid running player wallet queries on `/admin`, and source the authenticated admin email directly from `AdminGuard`'s verified user/profile.

### 🟡 Double `profiles` query and premature submit re-enablement on admin login, `src/components/admin/AdminLoginPage.tsx:51-63, 73-75` & `src/components/admin/AdminGuard.tsx:59-61`
**Problem**: On valid admin login, `AdminLoginPage` fetches `profiles.role` (`lines 51-55`) and invokes `onSuccess()` (`AdminGuard.tsx:60`), which fires `void verifyAdmin()` asynchronously without awaiting it. `AdminLoginPage`'s `finally` block (`line 74`) immediately sets `busy` to `false` while `AdminGuard` stays in `status === 'unauthenticated'` and performs a duplicate `getSession()` + `profiles.role` check.

**Why it matters**: Doubles the `profiles` query on every admin login and leaves the `"Sign In to Admin"` button briefly enabled before `AdminGuard` swaps to the console.

**Suggested fix**: Keep `AdminLoginPage` busy until `AdminGuard`'s transition completes (e.g., returning/awaiting `verifyAdmin()` from `onSuccess` or authorizing directly from the verified sign-in result without re-querying).

## Nits
- ⚪ `src/App.tsx:74-88`, The Phase 4 Admin Console placeholder exposes `Back to ChipStack` but has no `Sign Out` button to end the admin session directly from `/admin`.
- ⚪ `src/components/admin/AdminLoginPage.tsx:107-128, 138-142`, During lockout (`lockoutRemaining > 0`), the email/password inputs remain editable and the previous error banner remains visible above the amber lockout notice.
- ⚪ `vercel.json:2-7`, The catch-all `"/(.*)"` rewrite returns `/index.html` (`text/html`) for missing asset/icon paths rather than scoping around `/assets/*` or missing static files.

## Strengths
- Server-sourced role verification: `AdminGuard` and `AdminLoginPage` verify `profiles.role === 'admin'` via Supabase Postgres rather than hardcoded secrets, `.env` flags, or `localStorage`, and `AdminLoginPage` has no public admin sign-up tab or OAuth bypass while masking failures behind `"Invalid credentials or unauthorized access."`.
- Consistent design system and accessibility: `AdminLoginPage` matches the Obsidian Felt & Emerald Bento palette (`bg-canvas`, `bento-card`, `crimson-danger`, `emerald-primary`, `font-money` on the lockout timer), avoids HTML `<table>` elements, and binds proper `<label>` elements with `autoComplete` attributes.
- Clean SPA history handling and deployment fallback: `vercel.json` enables direct deep-link loads to `/admin` on Vercel, and `handleRedirectHome` uses `window.history.replaceState` to prevent Back-button redirect loops for non-admin users.

## Test coverage
Running `npx vitest run` passes all `9` existing test files (`31` tests) and `npm run build` (`tsc -b` + `vite build`) succeeds with zero TypeScript or bundling errors. However, **0%** of the new Phase 4 logic (`src/components/admin/AdminGuard.tsx`, `src/components/admin/AdminLoginPage.tsx`, and `/admin` routing in `src/App.tsx`) has automated Vitest coverage.
