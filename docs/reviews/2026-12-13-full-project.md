# Review, full-project (non-git workspace), 2026-12-13

**Reviewed by**: Staff Review Subagent (fresh full-project audit)
**Scope**: 31 files (`src/` 28 files + `package.json`, `index.html`, `vite.config.ts`), full-project baseline against `docs/AGENTS.md`, `docs/ARCHITECTURE.md`, `docs/BUILD_PLAN.md`, `docs/GAME_RULES.md`, and `docs/BIDDING_CAL.md`
**Verdict**: Blocked

## Summary
ChipStack delivers a clean 100% client-side Vite + React 19 + TypeScript application with zero `<table>` elements on the betting surface, cohesive Matte Forest-Obsidian & Emerald styling, strong zero-sum pot/house conservation invariants across pure reducers, and 24 passing Vitest unit tests plus a clean production build. However, a full trace reveals **1 Blocker** in Blackjack where unresolved insurance bets disappear on `RESOLVE_HAND` and corrupt end-game zero-sum settlement, along with **2 Major** interactive UI bugs in Poker (`+1x/+2x/+5x` quick-raise pills are wired to nothing) and Blackjack (splitting a non-first hand silently shifts selection focus to another hand). Several Minor edge cases around Teen Patti `SHOW` re-entry, short-stack Poker side-pot/raise edge cases, `localStorage` nested validation, and rulebook alignment also need attention before shipping.

## Blockers

### 🔴 Unresolved Blackjack `insuranceBet` vanishes on `RESOLVE_HAND` and breaks zero-sum settlement, `src/engines/houseEngine.ts:296-376`
**Problem**: `ActionDock` (`src/components/table/ActionDock.tsx:304-311`) allows clicking `Resolve Hand` while one or more players still have an active `insuranceBet > 0`, and `houseReducer`'s `RESOLVE_HAND` handler (`src/engines/houseEngine.ts:296-376`) settles `currentRoundBet`/`splitHands` and increments `roundNumber` without resolving or clearing `p.insuranceBet`. Meanwhile, `getRankedLeaderboard` (`src/engines/settlement.ts:13-36`), `finalizeEndGame` (`src/hooks/useGameSession.ts:130-141`), `isValidSession` (`src/hooks/useGameSession.ts:105-108`), and `EndGameModal` (`src/components/table/EndGameModal.tsx:31-34`) only check `currentRoundBet > 0` and completely ignore `insuranceBet`.
**Why it matters**: Resolving a Blackjack hand before clicking `Dealer Has BJ` / `No Dealer BJ` permanently orphans the wagered insurance chips: the player cannot re-insure in future rounds (`selectedHasIns` stays `true`), the Round 1 `Resolve Insurance` banner unexpectedly re-appears only after Round 2 bets lock, and ending the session skips `CANCEL_BETS` and drops `insuranceBet` from `netPnL`, causing `LeaderboardView` to report `Settlement Mismatch` and under-settle peer transfers.
**Suggested fix**: Enforce that `insuranceBet` is resolved (or automatically refunded/settled) before `RESOLVE_HAND` can run—both in `houseReducer` and by disabling `Resolve Hand` in `ActionDock` while any player has `insuranceBet > 0`—and include `(p.insuranceBet ?? 0) > 0` in `getRankedLeaderboard`, `finalizeEndGame`, `isValidSession`, and `EndGameModal`'s unsettled-amount calculation.

## Major

### 🟠 Poker Quick-Raise multiplier pills (`+1x`, `+2x`, `+5x`) in `PotHero` have no effect in `ActionDock`, `src/components/table/PotHero.tsx:40-41`
**Problem**: `PotHero` renders `"Quick raise: +1x / +2x / +5x"` pills whenever `session.gameType === 'poker'` (`src/components/table/PotHero.tsx:40-41,88-107`), updating `selectedMultiplier` in `src/App.tsx:40,142-143`. In `ActionDock`, however, `selectedMultiplier` is only referenced in the Blackjack `Set All to ...` button (`src/components/table/ActionDock.tsx:176-182`) and is completely unused across the Poker dock (`src/components/table/ActionDock.tsx:724-866`).
**Why it matters**: Players tapping `+1x`, `+2x`, or `+5x` in Texas Hold'em see the pill highlight in amber while `pokerRaiseInput` and all Poker betting buttons remain unchanged—leaving a documented `BUILD_PLAN.md` Phase 4 quick-raise control non-functional for Poker.
**Suggested fix**: Either compute Poker's raise input/quick-raise target from `selectedMultiplier` (e.g., syncing `pokerRaiseInput` to `highestRoundBet + minStake * selectedMultiplier` when a pill is clicked or adding a quick-raise button using it), or limit `showMultiplierPills` in `PotHero` to Blackjack if Poker uses its inline `+₹100/+₹500/+₹1000` chips instead.

### 🟠 Blackjack `SPLIT_PAIR` silently resets selected hand focus to `selectableHands[0]`, `src/components/table/ActionDock.tsx:154-155`
**Problem**: When a player splits (`p-2` → `p-2.1`, `p-2.2`) or re-splits a specific split hand (`p-1.2` → `p-1.2.1`, `p-1.2.2`), `selectedBjPlayerId` still holds the pre-split ID (`p-2` or `p-1.2`), which no longer exists in `selectableHands`. `ActionDock` (`src/components/table/ActionDock.tsx:154-155`) falls back to `selectableHands[0]`, silently switching selection to Player 1's first hand.
**Why it matters**: If Player 2 splits and immediately taps `Double 2x`, `Split`, or `Insure`, the action executes against Player 1's chips instead of Player 2's newly split hand.
**Suggested fix**: When dispatching `SPLIT_PAIR` from `ActionDock` (`src/components/table/ActionDock.tsx:363-367`), update `selectedBjPlayerId` to `${selectedHand.handId}.1` so focus remains on the split player's first sub-hand.

## Minor

### 🟡 Deadlocked Poker side pot when all remaining non-folded players are short-stacked all-in below a folded player's bet, `src/engines/potEngine.ts:212-235`
**Problem**: If a player contributes more than all remaining non-folded players and then folds (e.g., `P1` bets `300` then folds while `P2` and `P3` are `all-in` at `100`), `computeSidePots` emits a top tier `{ amount: 200, eligibleWinnerIds: [] }`. `WinnerModal` (`src/components/table/WinnerModal.tsx:191-197,231-261`) renders no winner buttons for that pot and keeps Confirm permanently disabled, and `AWARD_SIDE_POTS` (`src/engines/potEngine.ts:619`) rejects pots with empty `validWinnerIds`.
**Why it matters**: Any round reaching this state cannot be settled via `WinnerModal` without cancelling or undoing.
**Suggested fix**: In `computeSidePots`, avoid creating a standalone pot with empty `eligibleWinnerIds` (merge uncontested folded excess into the highest tier that has eligible non-folded contenders).

### 🟡 Teen Patti `SHOW` deducts chips immediately and allows repeat charges if `WinnerModal` is closed, `src/engines/potEngine.ts:425-442`
**Problem**: Clicking `Show` in `ActionDock` (`src/components/table/ActionDock.tsx:693-711`) dispatches `SHOW` (deducting `1x`/`2x` `currentStake` without advancing `activePlayerIndex` or marking showdown) and opens `WinnerModal`. If the user dismisses `WinnerModal` (`X`/`Escape`/backdrop), the same player stays active and can click `Show` again to pay a second time—or if `Show` put them `all-in`, `ActionDock.tsx:528` misreports `"All remaining players are All-In"` despite the opponent still having chips.
**Why it matters**: Accidentally closing the winner dialog lets a player double-pay for Show or strands the betting bar.
**Suggested fix**: Track a `showdownTriggered` state (or resolve `SHOW` cost atomically upon confirming/cancelling `SHOW` inside `WinnerModal`, or advance/lock actions once `SHOW` is paid).

### 🟡 Blackjack permits repeated `DOUBLE_DOWN`, splitting after doubling, and `3:2` payouts on split hands, `src/engines/houseEngine.ts:131-244`
**Problem**: Neither `Player` nor `SplitHand` tracks whether a hand has already doubled down, so `ActionDock` (`src/components/table/ActionDock.tsx:344-374`) and `houseReducer` allow doubling the same hand multiple times or splitting a doubled hand. Additionally, `WinnerModal` (`src/components/table/WinnerModal.tsx:111-128`) offers `BJ (3:2)` for split hands (`houseEngine.ts:321-324`), conflicting with `docs/GAME_RULES.md:58-59` and `src/data/rulesData.ts:117,122`.
**Why it matters**: Violates documented Blackjack double-down and split payout rules and can unintentionally multiply bets on a single hand.
**Suggested fix**: Track per-hand `isDoubled` (and split origin) state to restrict `DOUBLE_DOWN` to one-time use, prevent `SPLIT_PAIR` on doubled hands, and restrict split-hand winning payouts to `1:1` (`win`) instead of `3:2` (`blackjack`).

### 🟡 Contradictory Poker min-raise message when a short-stacked player cannot raise, `src/components/table/ActionDock.tsx:860-864`
**Problem**: When `activePlayer.currentRoundBet + activePlayer.balance <= session.highestRoundBet`, `ActionDock.tsx:65-70` pre-fills `pokerRaiseInput` with `maxPokerRaiseTarget`, `isCustomRaiseValid` (`ActionDock.tsx:585-589`) evaluates `false`, `Raise` is disabled, and line 862 renders `"Minimum raise is ₹<max> (max ₹<max>)."`
**Why it matters**: Short-stacked players facing a larger raise see a self-contradictory validation error for an impossible raise action.
**Suggested fix**: Hide or disable the custom raise controls and error message whenever `maxPokerRaiseTarget <= session.highestRoundBet`, leaving only `Call` (`All-In`) and `Fold`.

### 🟡 `isValidPlayer` skips validation for `splitHands`, `insuranceBet`, and `isDealer` on `localStorage` restore, `src/hooks/useGameSession.ts:29-50`
**Problem**: `isValidPlayer` validates required base fields but ignores optional `insuranceBet`, `splitHands`, and `isDealer`.
**Why it matters**: Corrupt or tampered `localStorage` data containing a non-array `splitHands` or non-numeric `insuranceBet` passes `isValidSession` and crashes `ActionDock.tsx:135` (`p.splitHands.map`) or produces `NaN` in `isHouseGameBalanced`.
**Suggested fix**: Validate optional `insuranceBet` (non-negative finite integer), `isDealer` (boolean), and `splitHands` (array of valid `{ id, name, bet }` objects) in `isValidPlayer`.

### 🟡 Poker `NEXT_STREET` can advance the street while bets remain unmatched, `src/engines/potEngine.ts:525-546`
**Problem**: `NEXT_STREET` resets `currentRoundBet` and `highestRoundBet` to `0` without checking whether actionable players have matched `highestRoundBet`, and `ActionDock.tsx:848-857` keeps `Next Street` enabled even with outstanding calls.
**Why it matters**: Clicking `Next Street` mid-betting wipes the pending call obligation for remaining players (though `Undo` restores it and pot totals stay conserved via `totalRoundContribution`).
**Suggested fix**: Either require all actionable players to match `highestRoundBet` before enabling `Next Street` (with an explicit confirmation if intended as a manual override), or guard it in `potReducer`.

### 🟡 Infinite House Bank Blackjack renders the Dealer (`D`) badge on Player 1, `src/App.tsx:174`
**Problem**: `createBlackjackSession` (`src/engines/houseEngine.ts:46`) sets `dealerIndex: 0` even when `isPlayerDealer === false`, and `src/App.tsx:174` passes `isDealerSeat={idx === session.dealerIndex}` unconditionally to `PlayerSeatCard` (`src/components/table/PlayerSeatCard.tsx:62-70`).
**Why it matters**: Player 1 displays a `D` crown badge in Infinite House Bank mode even though they are a regular bettor and the House is the bank.
**Suggested fix**: Pass `isDealerSeat={session.engineMode === 'house' ? Boolean(player.isDealer) : idx === session.dealerIndex}`.

### 🟡 Naming a player `"House"` in Infinite House Bank Blackjack collides with the virtual `House` participant, `src/engines/settlement.ts:38-47`
**Problem**: `PlayerSetupForm` (`src/components/lobby/PlayerSetupForm.tsx:56-67`) permits naming a player `"House"`, while `getRankedLeaderboard` appends a virtual `{ id: 'house', name: 'House' }` participant for Infinite House Bank Blackjack.
**Why it matters**: `simplifyDebts` keys transfers by `name`, resulting in ambiguous transfers such as `House -> House` or indistinguishable leaderboard rows.
**Suggested fix**: Reject `"House"` (case-insensitive) in `PlayerSetupForm` when `gameType === 'blackjack' && !isPlayerDealer`, or disambiguate the virtual House label in `settlement.ts`.

### 🟡 Blackjack `ActionDock` shows an empty bettor grid when all non-dealer players bust, `src/components/table/ActionDock.tsx:84-114`
**Problem**: Unlike Pot games (`fundedCount < 2` notice at `ActionDock.tsx:439-440`), when all non-dealer Blackjack players reach `balance === 0`, `bettors` is empty and the dock displays an empty grid plus `"At least one player must place a bet to deal."`
**Why it matters**: Leaves no clear guidance on screen to click `End Game` and view settlement.
**Suggested fix**: Render a dedicated end-of-session prompt in the Blackjack dock when `bettors.length === 0 && !hasPlacedBets`.

### 🟡 Assigned Player-Dealer liability banner omits dealer rotation and Infinite House switch actions, `src/components/table/PotHero.tsx:141-160`
**Problem**: `docs/BIDDING_CAL.md:79` specifies prompting the table to re-buy the Dealer stack, rotate the Dealer role to another player, or switch to `Infinite House Bank` mode when dealer bank liability is exceeded or `0`; `PotHero` only offers `Re-buy`.
**Why it matters**: Partial alignment with the specification if a player-dealer runs dry and another player wants to take over the bank.
**Suggested fix**: Add `Rotate Dealer` and `Switch to Infinite House` actions alongside `Re-buy` (backed by dedicated `houseEngine` actions) or update `BIDDING_CAL.md` to match the chosen scope.

### 🟡 Teen Patti lacks short-stack side-pot isolation in `WinnerModal`, `src/components/table/WinnerModal.tsx:153`
**Problem**: `computeSidePots` is only called when `session.gameType === 'poker'`. If a short-stacked player in Teen Patti goes `all-in` via boot/call/raise and deeper stacks continue betting, selecting the short-stacked player as winner awards them the entire pot.
**Why it matters**: Deeper-stacked players lose excess chips to a short stack that could not cover those bets.
**Suggested fix**: Run `computeSidePots` in `WinnerModal` for `teen-patti` whenever `sidePots.length > 1` (while keeping `BUILD_PLAN.md`'s Poker focus noted).

### 🟡 Duplicated rule-rendering presentation between `RulesDrawer` and `RulesPageView`, `src/components/rules/RulesPageView.tsx:58-162`
**Problem**: `RulesPageView.tsx` duplicates ~90 lines of JSX from `RulesDrawer.tsx:88-174` for rendering game overview, card values, hand rankings, betting steps, and special moves.
**Why it matters**: Any rulebook layout or data-field addition must be maintained in two places.
**Suggested fix**: Extract a shared `<RuleSpecBody spec={spec} />` component used by both `RulesDrawer` and `RulesPageView`.

### 🟡 Misleading `"Poker & Bluff (Side Pots)"` label in `DashboardView` and uncapped Teen Patti button text, `src/components/dashboard/DashboardView.tsx:117`
**Problem**: `DashboardView.tsx:117` groups `"Poker & Bluff (Side Pots)"` even though Bluff has no side pots, and `ActionDock.tsx:636-658` displays full `2x`/`4x` Teen Patti call/raise labels even when `activePlayer.balance` is smaller (unlike Poker's `Call` button at line 763 which caps at `balance`).
**Why it matters**: Minor clarity mismatch between UI labels and actual game/deduction behavior.
**Suggested fix**: Clarify `"Poker (Side Pots) & Bluff"` in `DashboardView.tsx` and cap displayed Teen Patti wager labels at `Math.min(required, activePlayer.balance)`.

### 🟡 Unit test coverage gaps under `configured` test signal, `src/engines/houseEngine.test.ts:1-236`
**Problem**: Tests are configured (`npx vitest run`: 5 files, 24 tests) and pass, but key branching and edge paths lack coverage: `RESOLVE_HAND` / `finalizeEndGame` when `insuranceBet > 0`, `RESOLVE_INSURANCE` with `dealerHasBlackjack: false`, 4-hand split limit (`splitHands.length >= 4`), `REBUY_DEALER` fractional/zero rounding, `computeSidePots` with empty-eligible top tiers, `isValidPlayer` malformed nested fields, and all interactive React UI wiring (`ActionDock`, `WinnerModal`, `PlayerSetupForm`, `App`).
**Why it matters**: The Blocker (`insuranceBet` loss on `RESOLVE_HAND`) and both Major UI bugs (dead Poker multiplier pills, Blackjack `SPLIT_PAIR` focus jump) were in untested paths.
**Suggested fix**: Expand Vitest coverage for `houseEngine`, `potEngine`, `settlement`, and `useGameSession` edge cases, and add component tests (e.g., `@testing-library/react`) for `ActionDock` and `WinnerModal` workflows.

## Nits
- ⚪ `src/components/table/ActionDock.tsx:195,443,480,502,552,608,638,763,836`, inline `₹` amounts inside button labels and helper copy omit `.font-money` (`JetBrains Mono` + `tabular-nums`), unlike primary KPI and seat stack figures.
- ⚪ `src/components/table/PotHero.tsx:71,146,156`, inline `₹` amounts in sub-captions and the `Re-buy` button omit `.font-money`.
- ⚪ `src/engines/houseEngine.ts:380-381`, `REBUY_DEALER` checks `action.amount <= 0` before `Math.floor(action.amount)`, so `0 < amount < 1` returns a new session object with `0` added and pushes a no-op entry onto the Undo stack.
- ⚪ `src/engines/potEngine.ts:586-639`, `AWARD_POT` does not guard `session.pot <= 0`, and `AWARD_SIDE_POTS` does not validate `Number.isInteger(award.potAmount)` or side-pot eligibility per pot when invoked directly.
- ⚪ `src/components/table/PlayerSeatCard.tsx:90-123`, active Blackjack `insuranceBet` is not shown on the player's seat card (only inside `ActionDock` for the currently selected hand).
- ⚪ `src/components/lobby/PlayerSetupForm.tsx:193,252-262`, `maxAllowedStake` renders `max ₹0` when the deposit field is temporarily cleared, and player name inputs lack `aria-label` attributes.
- ⚪ `src/components/lobby/PlayerSetupForm.tsx:74`, using `Number.isSafeInteger` instead of `Number.isInteger` would prevent precision loss on arbitrarily huge deposits.
- ⚪ `src/components/table/WinnerModal.tsx:231-260`, single-eligible Poker side pots require manual click confirmation rather than pre-selecting the sole eligible contender.
- ⚪ `src/components/suggestions/SuggestionFormView.tsx:63` & `src/hooks/useGameSession.ts:182`, ID generation uses `Date.now()` without a tie-breaking counter or `crypto.randomUUID()` fallback.
- ⚪ `src/data/rulesData.ts:122`, `Split Pairs` rule text does not mention the implemented re-split cap of 4 hands (`houseEngine.ts:216`).

## Strengths
- **Strict Zero-Sum Core & Pure Reducers**: Both `potEngine.ts` and `houseEngine.ts` keep financial state transitions pure and deterministic, enforce negative-balance floor clamping (`deductWithFloor`), preserve `totalRoundContribution` across Poker streets, and correctly handle odd split-pot remainders clockwise from `dealerIndex`.
- **Clean Architecture & Anti-Spreadsheet UI**: Zero `<table>`, `<tr>`, or `<td>` elements anywhere in `src/`, 100% client-side execution with `localStorage` schema validation (`parseStoredState`), 20-step Undo snapshot deduplication (`pushUndoSnapshot`), and cohesive Matte Forest-Obsidian & Emerald bento styling.
- **Thoughtful Settlement Flow**: `settlement.ts` cleanly handles both `Infinite House Bank` (virtual `House` participant, including negative House P&L) and `Assigned Player-Dealer` (`houseBalance - initialDeposit`), and `LeaderboardView` exposes a zero-sum verification badge and WhatsApp-ready summary formatter.

## Test coverage
- **Executed verification**: `npx vitest run` passed all **5 test files / 24 tests** (`potEngine.test.ts` 9, `houseEngine.test.ts` 6, `settlement.test.ts` 4, `useGameSession.test.ts` 3, `LeaderboardView.test.ts` 2) and `npm run build` (`tsc -b && vite build`) succeeded with zero errors.
- **Covered well**: Teen Patti Boot/Blind/Seen/2x-4x/Side-Show/Show happy paths and short-stack clamp; Poker heads-up blinds, side pots with folded dead money, multi-round dealer rotation; Blackjack 3:2 floor rounding, sequential `PLACE_BETS`, `DOUBLE_DOWN`, `SPLIT_PAIR`/re-split, `PLACE_INSURANCE` + `RESOLVE_INSURANCE` (dealer BJ), and `REBUY_DEALER`; greedy debt simplification; `parseStoredState` corruption rejection and 20-step Undo cap.
- **Untested / Gaps**: `RESOLVE_HAND` and `finalizeEndGame` when `insuranceBet > 0`, `RESOLVE_INSURANCE` (`dealerHasBlackjack: false`), 4-split ceiling, `computeSidePots` with empty-eligible upper tiers, `isValidPlayer` with corrupted `splitHands`/`insuranceBet`, and all UI component behavior (`ActionDock`, `WinnerModal`, `PlayerSetupForm`, `App`).
