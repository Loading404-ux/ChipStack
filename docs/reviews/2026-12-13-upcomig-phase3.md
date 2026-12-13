# Review, UPCOMIG_PLAN Phase 3 (non-git workspace), 2026-12-13

**Reviewed by**: Staff Review Subagent (author model unspecified)
**Scope**: 6 files (`src/engines/pcGameEngine.ts`, `src/engines/pcGameEngine.test.ts`, `src/services/pcMatchService.ts`, `src/components/pc-battle/PcMatchArena.tsx`, `src/components/lobby/GameLobby.tsx`, `src/App.tsx`), uncommitted (non-git workspace)
**Verdict**: Blocked

## Summary
Phase 3 adds the `Friends Table` vs. `PC vs. Player (1v1)` lobby switcher, pure Blackjack / Teen Patti / Texas Hold'em evaluators in `pcGameEngine.ts`, the `play_pc_round` RPC wrapper in `pcMatchService.ts`, and the 1v1 arena UI in `PcMatchArena.tsx`. While Blackjack hand evaluation, Teen Patti `A-2-3` ranking, and 7-card Hold'em combination evaluation in `pcGameEngine.ts` are cleanly structured and `vitest` / `tsc` / `vite build` pass, the implementation has **1 Blocker**: Bluff Duel hardcodes `"Two Aces"` whenever the PC bluffs and `"Two Kings"` whenever it tells the truth, giving players a 100%-win tell against their real wallet while revealing unrelated random cards and running `Pass & Play` as a coin flip. **6 Major** issues also require fixes before merge—missing Poker `Bet`/`Call`/`Raise` streets, Teen Patti `See Cards (2x)` allowing 1x peeks below `2 * activeWager`, corrupted/retriable state when `settleRound` fails, zero wager escrow allowing free mid-hand aborts (plus stale cross-user hands), unvalidated `pcMatchService` RPC inputs/responses, and extensive untested engine/service/UI branches under the `configured` test signal.

## Blockers

### 🔴 Bluff Duel encodes a 100%-win tell, contradicts dealt cards, and reduces gameplay to a coin flip, `src/components/pc-battle/PcMatchArena.tsx:155-166, 281-303, 362-378, 435-447, 607-626`
**Problem**: During a Bluff Duel deal (`lines 156-162`), `bluffClaimText` is hardcoded to `"Two Aces"` if and only if `isBluff` is `true`, and `"Two Kings"` if and only if `isBluff` is `false`. Meanwhile, `pcCards` (`freshDeck.slice(2, 4)`) and `playerCards` (`freshDeck.slice(0, 2)`) are random cards disconnected from the claim: `pcCards` are revealed at settlement (`lines 362-378`) showing non-King cards even when `"PC was telling the truth! House wins."`, `playerCards` are never used, and `Pass & Play` (`lines 294-301`) resolves via an arbitrary `Math.random() < 0.5` coin flip instead of a rank-shedding card duel with AI bluff detection (`docs/UPCOMIG_PLAN.md:101`).
**Why it matters**: Any player playing against a persistent wallet immediately sees that `"Two Aces"` is always a bluff and `"Two Kings"` is always truthful, enabling a guaranteed 100% win rate on `Call Bluff!` against `"Two Aces"` and breaking both wallet integrity and game rules.
**Suggested fix**: Move the 1v1 Bluff Duel logic into `src/engines/pcGameEngine.ts` so declarations and card plays derive directly from actual dealt hands, players can play/bluff cards to shed ranks alongside `Call Bluff!` / `Pass`, the PC evaluates bluff probability based on hand/rank state rather than coupling a fixed string to `isBluff`, and revealed cards match what was actually placed.

## Major

### 🟠 1v1 Texas Hold'em omits `Bet`, `Call`, `Raise`, and AI betting, making `Fold` strictly irrational, `src/components/pc-battle/PcMatchArena.tsx:249-278, 584-605`
**Problem**: `PcMatchArena.tsx` only exposes `"Check / Next Street"` (`handlePokerAdvance`) and `"Fold"` (`lines 586-603`), with no `Bet`, `Call`, `Raise`, or House AI betting decisions on `pre-flop`, `flop`, `turn`, or `river`.
**Why it matters**: Violates `docs/UPCOMIG_PLAN.md:100` (which requires `Check/Bet`, `Call/Raise`, `Fold`) and breaks basic heads-up incentives: clicking `Fold` immediately forfeits `activeWager`, whereas checking down every street costs zero extra chips and retains full showdown equity.
**Suggested fix**: Implement heads-up betting state and deterministic/probabilistic House AI actions (check/bet/call/raise/fold based on street and hand strength) in `src/engines/pcGameEngine.ts` and surface `Check/Bet`, `Call/Raise`, and `Fold` controls in `PcMatchArena.tsx`, capping total player exposure within `wallet_balance`.

### 🟠 Teen Patti `See Cards (2x)` lacks a balance check and silently charges 1x (or `<2x`) when `balance < activeWager * 2`, `src/components/pc-battle/PcMatchArena.tsx:224-225, 561-571`
**Problem**: Unlike Blackjack's `Double Down (2x)` (`line 550`), the `See Cards (2x)` button (`lines 561-571`) does not check `balance < activeWager * 2`. Instead, `handleTpShowdown` (`line 225`) computes `effectiveWager = tpSeen ? Math.min(balance, activeWager * 2) : activeWager`. In addition, once `See Cards (2x)` is clicked, there is no `Fold` or `Chaal` option—only `Showdown`.
**Why it matters**: When a player wagers their full balance (or any amount `> balance / 2`), clicking `See Cards (2x)` reveals their hidden cards while charging only `1x` (or an arbitrary clamped amount) instead of the `2x` multiplier advertised on the button and specified in `docs/UPCOMIG_PLAN.md:99`.
**Suggested fix**: Disable `See Cards (2x)` whenever `balance < activeWager * 2` (matching `Double Down`), use `activeWager * 2` directly on settlement without silent clamping, update displayed active wager feedback when `tpSeen` toggles, and evaluate supporting `Fold` after seeing cards if aligned with the 1v1 rules.

### 🟠 Mutating hand and wager state before `settleRound` succeeds corrupts state on RPC errors and leaves handlers unguarded, `src/components/pc-battle/PcMatchArena.tsx:81-133, 169-221, 224-303`
**Problem**:
1. On Natural Blackjack deal (`lines 119-132`), `setPhase('playing')` runs before `settleRound` resolves; if `recordPcMatch` fails, `busy` resets to `false` with `phase === 'playing'`, enabling `Hit`, `Stand`, and `Double Down (2x)` on a Natural 21.
2. `handleBjHit` (`lines 171-179`), `handleBjStand` (`lines 185-203`), and `handleBjDouble` (`lines 208-220`) mutate `playerCards`, `pcCards`, `deck`, and `activeWager` before `recordPcMatch` succeeds; an RPC error leaves a busted player able to click `Hit`/`Stand` again, exposes dealer-drawn card counts while allowing `Hit`, or locks `activeWager` at `2x` on a 3-card hand. Similarly, a failed Bluff `Pass & Play` call (`lines 294-301`) lets the user re-roll `Math.random() < 0.5`.
3. `handleDeal`, `handleBjStand`, `handleTpShowdown`, `handlePokerAdvance`, and `handleBluffCall` omit runtime `busy`/`phase` guards (relying solely on JSX `disabled`).
4. `settleRound` (`lines 90-91`) discards `{ newBalance }` returned by `recordPcMatch` and relies exclusively on `onRefreshWallet()`, which swallows errors in `src/hooks/useAuthWallet.ts:32-35`, leaving stale balance UI if the refresh query fails.
**Why it matters**: Any transient network error or server rejection (`Account is frozen`, `Insufficient wallet balance`) leaves the arena in an illegal, retriable, or visually out-of-sync state.
**Suggested fix**: Guard all action handlers with explicit `phase` and `busy` checks, capture pending settlement outcomes without allowing further card/RNG mutations while settling (or transition to a dedicated retryable settlement state), and update wallet balance from `recordPcMatch`'s `newBalance` when `onRefreshWallet()` hits a transient fetch error.

### 🟠 Unescrowed deal lets players abandon losing hands for free, and account switches preserve prior hands, `src/components/pc-battle/PcMatchArena.tsx:40-166, 311-340` & `src/App.tsx:49-53, 104-121`
**Problem**: Because `play_pc_round` is invoked only at `settleRound`, clicking `Deal Hand` deducts nothing; a player can inspect their cards in Blackjack, Teen Patti (`See Cards`), Poker (including Flop/Turn/River), or Bluff, and click `Back to Games` (`line 313`), switch sidebar tabs (`src/App.tsx:49-53`), or refresh the browser to cancel an unfavorable hand with ₹0 lost. Additionally, `PcMatchArena` never resets `phase`, cards, or `activeWager` when `profile?.id` changes (allowing a new user signing in via `WalletDrawer` while on the arena to inherit and settle the prior user's unfinished hand), and `App.tsx:117` passes only `profile`, causing `authWallet.loading` or `user && !profile` error states to render *"Sign in to play PC vs. Player"*.
**Why it matters**: Players can cherry-pick favorable deals in the standard UI without losing chips on bad hands, signed-in users hit misleading guest prompts on transient profile fetch failures, and account switches inside the arena leak active hand state across users.
**Suggested fix**: Reset all arena state whenever `profile?.id` or `gameType` changes, pass `user`/`loading`/`walletError` to distinguish loading/error states from Guest mode, warn or block mid-hand navigation once cards are dealt (and, to close the client-abandon loophole completely alongside Phase 1's `play_pc_round` concern, move dealing and escrow into a two-step or server-managed match lifecycle).

### 🟠 `pcMatchService.ts` lacks parameter validation and casts the RPC payload without runtime checks, `src/services/pcMatchService.ts:5-31`
**Problem**: `recordPcMatch` forwards `wager`, `outcome`, and `payout` to `supabase.rpc('play_pc_round', ...)` without checking finiteness or valid bounds (`wager > 0`, `payout >= 0`), and unsafely casts `data as { new_balance: number; match_id: string }` (`lines 26-30`) without verifying that `data` is a non-null object with a finite `new_balance` and string `match_id`.
**Why it matters**: Unexpected/null RPC payloads throw an uncaught `TypeError` on `payload.new_balance` or propagate `NaN` / `undefined` into callers, and invalid client arguments hit raw Postgres errors instead of clear local validation messages (inconsistent with `src/services/walletService.ts:90-93`).
**Suggested fix**: Validate finite positive `wager` and finite non-negative `payout` upfront, and validate the RPC response object shape, `Number.isFinite(Number(payload.new_balance))`, and `typeof payload.match_id === 'string'` before returning.

### 🟠 Extensive new branching logic across engine, service, and UI has insufficient or zero Vitest coverage (`TEST_SIGNAL = configured`), `src/engines/pcGameEngine.test.ts:1-78` & `src/services/pcMatchService.ts:1-31` & `src/components/pc-battle/PcMatchArena.tsx:1-633`
**Problem**: `pcGameEngine.test.ts` contains only 3 narrow happy-path tests:
- Blackjack omits soft-Ace adjustments (`A+A`, `A+5+K`), player bust vs. dealer bust, dealer bust win, double-natural push, non-natural 21 vs. dealer natural Blackjack, equal-total push, odd-wager `Math.floor(1.5 * wager)` rounding, `createShuffledDeck` completeness/uniqueness, and `formatCard`.
- Teen Patti omits `Sequence`, `Color (Flush)`, `Pair` (including `[A, 2, 2]` vs `[A, A, 2]`), `High Card`, kicker/rank tiebreakers, exact tie (`0`), and non-wrapping `A-K-2`.
- Hold'em Poker omits Straight Flush, Four of a Kind, Full House, Flush, Wheel Straight (`A-2-3-4-5` vs `2-3-4-5-6`), Three of a Kind, Two Pair, One Pair/High Card kickers, 7-card best-5 selection, and exact split-pot ties.
- `pcMatchService.ts`, `PcMatchArena.tsx`, `GameLobby.tsx`, and `App.tsx` PC routing have zero automated tests.
**Why it matters**: With `vitest` configured, regressions in hand tiebreakers, payout math, RPC payload handling, frozen-account locking, and UI state transitions have no automated safety net.
**Suggested fix**: Expand `pcGameEngine.test.ts` across all Blackjack outcomes, all 6 Teen Patti categories + tiebreakers, all 10 Poker categories + 7-card selection + ties, and the extracted Bluff/Poker AI logic; add unit/component tests for `pcMatchService.ts` (mocked Supabase RPC and payload/error validation), `GameLobby.tsx` mode switching, and `PcMatchArena.tsx` wager/freeze/settlement flows.

## Minor

### 🟡 Preset wager buttons permit sub-₹1 fractional wagers that pay ₹0 profit on Blackjack 3:2 and omit frozen/zero-balance feedback, `src/components/pc-battle/PcMatchArena.tsx:73-79, 486-515`
**Problem**: Preset pills (`line 490`) use `Math.min(balance, amt)` without `Math.floor`, whereas `Max` (`line 498`) floors to an integer and manual typing (`line 513`) strips non-digits. If `0 < balance < 1` (e.g. `₹0.50`), clicking `₹10` sets `wagerInput = "0.5"`, allowing a wager where Natural Blackjack computes `0.5 + Math.floor(1.5 * 0.5) = 0.5` (0 profit). Additionally, when `profile.is_frozen` is `true` or `balance <= 0`, `Deal Hand` is disabled with no explanatory banner.
**Why it matters**: Players with fractional balances get unexpected decimal bets and zero Blackjack bonus, and frozen or broke players receive no feedback explaining why `Deal Hand` cannot be clicked.
**Suggested fix**: Keep wagers integer-consistent (`Math.floor(Math.min(balance, amt))`) or enforce `>= 1` minimum wager, and render explicit inline status messages when `profile.is_frozen` is `true` or `balance < 1`.

### 🟡 `GameLobby` resets mode to `Friends Table` on back-navigation and displays multiplayer metadata in PC mode, `src/components/lobby/GameLobby.tsx:17, 26, 94-103`
**Problem**: `playMode` is stored locally inside `GameLobby` (`line 17`), which unmounts whenever `pcMatchGame` is set in `src/App.tsx:114-138`, resetting the switcher back to `Friends Table` on `Back to Games`. While in `PC vs. Player (1v1)` mode, the header subtitle (`line 26`) still describes configuring players and buy-ins, and game cards (`lines 94-103`) display `Players: 2–10 Players` / `3–10 Players` instead of `1v1 vs House AI`.
**Why it matters**: Players switching between 1v1 PC games repeatedly get bounced back to the Friends Table tab and see contradictory multiplayer seat counts.
**Suggested fix**: Lift `playMode` state to `App.tsx` (or preserve it across `pcMatchGame` transitions) and update card player-count metadata and subtitle copy when `playMode === 'pc'`.

### 🟡 Missing `font-money` and inconsistent decimal formatting in `PcMatchArena`, `src/components/pc-battle/PcMatchArena.tsx:129, 199, 234, 265, 288, 300, 465, 483`
**Problem**: `Select Wager (Wallet: ₹{balance.toFixed(2)})` (`line 483`) omits `font-money` (`JetBrains Mono` + `tabular-nums` required by `docs/AGENTS.md:18`), and result payout strings (`lines 129, 199, 234, 265, 288, 300, 465`) interpolate raw numbers without `.toFixed(2)` formatting (rendering e.g. `+₹250` or `+₹71.5` when a fractional preset wager wins).
**Why it matters**: Violates `docs/AGENTS.md:18` typography rules on currency readouts and produces inconsistent currency formatting across the arena.
**Suggested fix**: Apply `font-money` to all currency spans (including line 483 and result banner text) and normalize payout displays with `.toFixed(2)` (matching `WalletDrawer.tsx` and `balance.toFixed(2)`).

### 🟡 Unchecked hand-length assumptions in `pcGameEngine` evaluators, `src/engines/pcGameEngine.ts:115-158, 164-270`
**Problem**: `scoreTeenPattiHand` indexes `cards[0]`/`cards[1]`/`cards[2]` without verifying `cards.length === 3`, `scoreFiveCardPoker` accesses `groups[1][0]` assuming no 5-of-a-kind/missing groups, and `evaluateBestPokerHand` silently returns `{ category: 1, label: 'High Card', tiebreakers: [] }` when passed fewer than 5 cards instead of throwing.
**Why it matters**: Calling exported engine helpers with invalid card arrays in future features or tests either throws cryptic `TypeError`s or silently scores as `High Card`.
**Suggested fix**: Add explicit card-count guards in `scoreTeenPattiHand`, `scoreFiveCardPoker`, and `evaluateBestPokerHand`.

## Nits
- ⚪ `src/components/pc-battle/PcMatchArena.tsx:341-476`, No active-wager indicator is shown on the table during `phase === 'playing'`, leaving players without visual confirmation of committed stake after `See Cards (2x)` or `Double Down (2x)`.
- ⚪ `src/components/pc-battle/PcMatchArena.tsx:372, 391, 440`, Card lists use array index `idx` as the React `key` instead of stable card identity (`${c.rank}-${c.suit}`).
- ⚪ `src/components/pc-battle/PcMatchArena.tsx:197-203`, When the dealer wins with Natural Blackjack against a player's multi-card 21, the result banner prints `"House wins (21 vs 21)."` without noting the dealer's Natural Blackjack.
- ⚪ `src/engines/pcGameEngine.ts:28-40`, `createShuffledDeck` uses `Math.random()` rather than `crypto.getRandomValues` for deck shuffling.

## Strengths
- Clean pure-TypeScript hand evaluation math in `src/engines/pcGameEngine.ts` (proper `A-2-3` Teen Patti sequence placement directly below `A-K-Q` and above `K-Q-J`, exact 7-choose-5 Poker search with wheel-straight `A-2-3-4-5` handling, and Blackjack soft-Ace + `3:2` natural payout matching `002_wallet_pc_admin.sql`'s `floor(1.5 * v_wager)` bound).
- Zero direct client-side writes to `profiles.wallet_balance`: all match settlement routes strictly through `supabase.rpc('play_pc_round', ...)` in `src/services/pcMatchService.ts`, keeping Friends Table (`useGameSession`) completely isolated and functional offline.
- Visual integration across `GameLobby.tsx` and `PcMatchArena.tsx` adheres cleanly to the Obsidian Felt & Emerald Bento palette and the Anti-Spreadsheet UI mandate (zero `<table>` elements).

## Test coverage
Running `npx vitest run` passes all 8 test files (29 tests) and `npm run build` (`tsc -b` + `vite build`) succeeds with zero errors. However, Phase 3 coverage is heavily lacking under the `configured` test signal: `src/engines/pcGameEngine.test.ts` contains only 3 basic happy-path tests (leaving soft Aces, busts, ties, odd-wager rounding, most Teen Patti categories, and 8 of 10 Poker hand tiers + 7-card tiebreakers untested), and `src/services/pcMatchService.ts`, `src/components/pc-battle/PcMatchArena.tsx`, `src/components/lobby/GameLobby.tsx`, and `src/App.tsx` PC routing have zero automated tests.
