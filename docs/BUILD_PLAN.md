# BUILD_PLAN.md — Phased Execution Roadmap for Antigravity

> **AGENT INSTRUCTION:** Execute strictly one phase at a time in order. Verify the acceptance criteria at the end of each phase before proceeding to the next.

---

## Phase 1: Project Scaffold, Green Poker Theme Tokens & Rules Data
- **Tasks:**
  1. Initialize a clean **Vite + React + TypeScript + Tailwind CSS** project named `chipstack`.
  2. Configure `index.css` and Tailwind theme variables with the matte green-obsidian palette (`#0C110E` canvas, `#131A16` bento cards, `#1F2B24` borders, `#1E8E4E` emerald buttons, `#22C55E` positive money, `#EAB308` amber active/turn highlights, `#EF4444` crimson losses) plus `JetBrains Mono` (`tabular-nums`) for all currency figures.
  3. Create `src/types/game.ts` matching `ARCHITECTURE.md` exactly.
  4. Create `src/data/rulesData.ts` containing complete rules, hand rankings, and default stakes for **Teen Patti**, **Texas Hold'em Poker**, **Blackjack**, and **Bluff**.
- **Acceptance Criteria:**
  - `npm run build` compiles with zero TypeScript errors.
  - Dark forest-obsidian background (`#0C110E`) and elevated `#131A16` card styling render cleanly.

---

## Phase 2: Game Lobby, Rules Drawer & Table Setup Flow
- **Tasks:**
  1. Build `TableHeader.tsx` with the emerald spade-chip `ChipStack` logo, contextual action buttons (`? Rules`, `Undo`, `End Game`), and zero desktop sidebar clutter.
  2. Build `GameLobby.tsx`: 2x2 responsive bento grid displaying **Teen Patti**, **Poker**, **Blackjack**, and **Bluff** with engine tags (`Pot Game` vs. `House Game`), emerald **Start Table** CTA (`#1E8E4E`), and ghost **Rules** trigger.
  3. Build `RulesDrawer.tsx`: Slide-over panel showing game objective, hand rankings, and betting rules from any screen without resetting active state.
  4. Build `PlayerSetupForm.tsx` inside a clean bento card:
     - Player count stepper (`2` to `10` players) with name validation (blocks empty or duplicate names).
     - Uniform **Initial Deposit** input applied equally to all players.
     - **Minimum Stake / Boot** input (validated to be `<= initialDeposit / 5`).
     - *(Blackjack only)* Toggle between `Infinite House Bank` and `Assigned Player Dealer`.
- **Acceptance Criteria:**
  - Users can inspect rules for any game, enter 2–10 players with equal deposits, and transition smoothly into the Table view.

---

## Phase 3: Pure Math Engines & Unit Tests
- **Tasks:**
  1. Implement `src/engines/potEngine.ts`:
     - `START_ROUND` (deducts boot/ante/blinds into `pot`).
     - `TOGGLE_SEEN` & Teen Patti 2x Blind/Seen multiplier math (`Blind Call`, `Blind Raise`, `Chaal`, `Seen Raise`, `Side-Show`, `Show`).
     - Poker `Check`, `Call`, `Raise`, `Fold`, `All-In`, and short-stack **Side-Pot** isolation.
     - Bluff `Ante` and optional `False Challenge Penalty`.
     - `AWARD_POT` (single winner or split-pot with remainder handling).
  2. Implement `src/engines/houseEngine.ts` (Blackjack):
     - `PLACE_BETS` and `RESOLVE_HAND` (`Win 1:1` -> `+1x`, `Blackjack 3:2` -> `+1.5x`, `Push` -> `0`, `Lose/Bust` -> `-1x`).
  3. Implement `src/engines/settlement.ts`:
     - Net P&L calculation (`balance - initialDeposit`), ranked leaderboard sorting, and greedy **Who-Pays-Whom** debt simplification algorithm.
  4. Write **Vitest** unit tests (`potEngine.test.ts`, `houseEngine.test.ts`, `settlement.test.ts`) covering zero-sum conservation, negative-balance clamping, Teen Patti 2x Seen raises, Poker side pots, and Blackjack 3:2 payouts.
- **Acceptance Criteria:**
  - `npx vitest run` passes 100% of unit tests with zero math drift.

---

## Phase 4: Tactile Bidding Table UI & Undo Stack
- **Tasks:**
  1. Implement `src/hooks/useGameSession.ts` combining `potEngine` / `houseEngine` with a 20-step `past` Undo stack and automatic `localStorage` persistence (`chipstack_session_v1`).
  2. Build `PotHero.tsx`: Top KPI bento strip displaying **Total Pot** (or **House Net P&L**) in large emerald monospace, **Current Min Stake** in amber, **Active Players Count**, and quick-raise multiplier pills (`+1x`, `+2x`, `+5x`).
  3. Build `PlayerSeatCard.tsx`: Responsive bento card grid (2 columns on mobile, 3–4 on desktop; zero `<table>` tags) showing player name, status badge (`BLIND`, `SEEN`, `ACTIVE`, `FOLDED`, `ALL-IN`, `BUST`), current stack in emerald/white monospace, current round bet, and active-turn ring (`#EAB308` or `#22C55E`).
  4. Build `ActionDock.tsx` & `WinnerModal.tsx`: Sticky bottom touch bar rendering valid actions for the active player (`See Cards`, `Blind / Chaal`, `Raise`, `Check`, `Fold`, `All-In`, `End Round / Award Pot`) and a modal to select round winners or resolve Blackjack hands.
- **Acceptance Criteria:**
  - Refreshing the browser preserves the exact active round and balances.
  - Clicking `Undo` cleanly reverses the previous bet or round settlement.
  - Zero-sum `Balanced ✓` badge stays green across every action.

---

## Phase 5: End-Game Leaderboard, Debt Settlement & Responsive Polish
- **Tasks:**
  1. Wire the header's **End Game** button to a confirmation dialog that locks the session (`isEnded = true`) and transitions to `LeaderboardView.tsx`.
  2. Build `LeaderboardView.tsx` styled with the green poker bento aesthetic:
     - **Top 3 Winner Podium** (1st Emerald/Gold crown, 2nd Silver, 3rd Bronze).
     - **Session Summary KPI Cards** (Total Pot Volume, Rounds Played, Biggest Single Winner).
     - **Full Ranked P&L Cards** displaying `Initial Deposit`, `Final Balance`, and color-coded `Net Profit/Loss` (`+₹` in `#22C55E`, `-₹` in `#EF4444`).
     - **Who Pays Whom Settlement Card** listing minimal peer-to-peer transfers to square up after the game, plus a `Copy Summary` button (for WhatsApp group sharing) and `New Game` reset button.
- **Acceptance Criteria:**
  - Sum of all positive Net P&Ls equals the exact sum of all negative Net P&Ls (accounting for House P&L in Blackjack).
  - Layout renders cleanly with zero horizontal overflow at `375px` mobile width and `1440px` desktop width.