# AGENTS.md — Antigravity Workspace Execution Directive

> **MANDATORY PRE-FLIGHT RULE:** Before creating, modifying, or deleting any file in this repository, read `@README.md`, `@docs/ARCHITECTURE.md`, `@docs/BUILD_PLAN.md`, `@docs/GAME_RULES.md`, and `@docs/BIDDING_CAL.md` in the root workspace (`ChipStack`) completely.

---

## Global Coding & Architecture Constraints
1. **100% Client-Side Execution:** Do not generate any backend server, Express/FastAPI code, API routes, database connections, or authentication flows.
2. **Root Scaffolding Only:** Scaffold and maintain the Vite + React + TypeScript + Tailwind CSS project directly in the root directory (`ChipStack`). Never nest the app inside a subfolder.
3. **Anti-Spreadsheet UI Mandate:** Never render HTML `<table>`, `<tr>`, or `<td>` elements on the betting table screen. Use tactile bento cards, status badges, and a sticky bottom action dock.
4. **Strict Visual Palette (`ARCHITECTURE.md`):**
   - Canvas Background: `#0C110E` (Matte Forest-Obsidian)
   - Elevated Bento Cards: `#131A16` with `1px solid #1F2B24` border
   - Primary Action Buttons: `#1E8E4E` (Emerald)
   - Positive Money / Pot: `#22C55E`
   - Active Turn / Warning / Seen Badge: `#EAB308` (Amber Gold)
   - Fold / Loss / End Game Danger: `#EF4444` (Crimson)
   - Numeric Font: `JetBrains Mono` with `font-variant-numeric: tabular-nums` on all currency, stacks, and pots.

---

## Active Task: Execute Phase 1 & Phase 2 Only

Follow `BUILD_PLAN.md` strictly for **Phase 1** and **Phase 2**, then stop:

### Phase 1: Project Scaffold, Theme Tokens & Rules Data
1. Initialize a clean **Vite + React + TypeScript + Tailwind CSS** project directly in `ChipStack` (preserve all existing `.md` documentation files in root).
2. Install `lucide-react` and `vitest`.
3. Configure `index.css` and Tailwind with the exact matte forest-obsidian & emerald bento color tokens and `JetBrains Mono` (`tabular-nums`) utility classes.
4. Create `src/types/game.ts` matching `ARCHITECTURE.md` exactly.
5. Create `src/data/rulesData.ts` covering **Teen Patti**, **Texas Hold'em Poker**, **Blackjack**, and **Bluff** from `GAME_RULES.md`.

### Phase 2: Game Lobby, Rules Drawer & Table Setup Flow
1. Build `src/components/table/TableHeader.tsx` (brand mark, contextual `? Rules`, `Undo`, and `End Game` buttons — zero desktop sidebar).
2. Build `src/components/lobby/GameLobby.tsx` (2x2 responsive bento grid for **Teen Patti**, **Poker**, **Blackjack**, and **Bluff** with `Start Table` CTA and `Rules` trigger).
3. Build `src/components/rules/RulesDrawer.tsx` (slide-over rulebook and hand-ranking drawer accessible from any screen without resetting state).
4. Build `src/components/lobby/PlayerSetupForm.tsx`:
   - Player count stepper (`2` to `10` players) with empty/duplicate name validation.
   - Uniform **Initial Deposit** input applied equally to every player.
   - **Minimum Stake / Boot** input validated to be `<= initialDeposit / 5`.
   - *(Blackjack only)* Toggle between `Infinite House Bank` and `Assigned Player Dealer`.

---

## Verification & Stop Gate (Windows Environment)
1. Run `npm run build` in the Windows terminal to confirm zero TypeScript or Vite bundling errors.
2. **STOP immediately after Phase 2 passes `npm run build`.** Do not implement Phase 3 (`potEngine.ts`, `houseEngine.ts`, `settlement.ts`) or Phase 4/5 until the user explicitly reviews the Phase 1–2 UI and instructs you to proceed.