# ARCHITECTURE.md — ChipStack System Design & Green Poker UI System

## 1. Core Architectural Decisions
- **Friends Table (100% Client-Side):** All pass-and-play betting math, state transitions, and debt settlements run synchronously in the browser via pure TypeScript reducers.
- **Supabase Expansion (`docs/UPCOMIG_PLAN.md`):** Persistent Wallets, Redeem Codes, 1v1 PC Matches, and Admin Console use `@supabase/supabase-js` (`src/lib/supabase.ts`), Postgres RLS, and `SECURITY DEFINER` RPCs (`supabase/migrations/001_profiles_base.sql` and `002_wallet_pc_admin.sql`), with graceful fallback when Supabase env vars are unset.
- **Crash-Proof Local Persistence:** Every valid state mutation serializes automatically to `localStorage` under `chipstack_session_v1`. Refreshing or closing the browser restores the active table and round without data loss.
- **Anti-Spreadsheet UI Mandate:** HTML `<table>`, `<tr>`, and `<td>` elements are strictly banned on the active betting screen. All wagering uses elevated bento cards, status pills, a central Pot/House hero card, and a sticky bottom action dock.

---

## 2. Visual Design System ("Obsidian Felt & Emerald Bento")
Inspired by the *Poker Core* dashboard aesthetic—matte dark forest-black surfaces, high-contrast tabular numbers, subtle 1px borders, and semantic color coding for money flows:

- **Color Tokens (Tailwind CSS):**
  - **Main Canvas Background:** `#0C110E` (Deep Matte Forest-Obsidian)
  - **Elevated Card Surface (Bento Tiles):** `#131A16` with `1px solid #1F2B24` border and `rounded-xl`
  - **Active / Selected Nav & Seat Highlight:** `#18261E` fill with `1px solid #23864E` (or `2px solid #EAB308` ring for active turn)
  - **Primary Action Button & Positive Money / Pot:** `#1E8E4E` fill (`hover: #25A35A`), text `#FFFFFF`, positive currency accents `#22C55E`
  - **Warning / Active Turn / Pending / Saw Cards:** `#EAB308` (Amber Gold)
  - **Danger / Fold / Loss / End Game:** `#EF4444` (Crimson Red)
  - **Neutral / Info Accent (e.g., Bank / Side-Pot):** `#3B82F6` (Slate Blue)
  - **Text Primary:** `#F3F4F6` | **Text Secondary / Labels:** `#8B9890` | **Muted Icons:** `#526058`

- **Component Styling Rules:**
  - **No Desktop Sidebar:** Use a sleek top navigation bar (`ChipStack` spade-chip brand mark on the left; `Round #`, `Balanced ✓` badge, `Rules` button, `Undo` button, and `+ End Game` CTA on the right) so mobile and tablet screens retain 100% width for player cards.
  - **Metric & Seat Cards:** Follow the bento card pattern—top-left muted label + top-right subtle icon badge (`rounded-lg bg-[#1A241E] p-2`), large bold monospace figure below (`JetBrains Mono`, `tabular-nums`), and compact sub-breakdown rows at the bottom.

---

## 3. Folder & File Structure
```text
src/
├── types/
│   └── game.ts                 # Strict TypeScript interfaces for sessions, players, and logs
├── data/
│   └── rulesData.ts            # Static rules, hand rankings, and defaults for RulesDrawer
├── engines/
│   ├── potEngine.ts            # Pure math reducer for Teen Patti, Poker, and Bluff
│   ├── houseEngine.ts          # Pure math reducer for Blackjack (Player vs. House)
│   └── settlement.ts           # Greedy debt-simplification algorithm for End Game
├── hooks/
│   └── useGameSession.ts       # Reducer wrapper with 20-step Undo stack & localStorage sync
└── components/
    ├── layout/
    │   └── SidebarNav.tsx      # Desktop sidebar / mobile tabs (Dashboard, Games, Rules, Suggestions)
    ├── dashboard/
    │   └── DashboardView.tsx   # Poker Core-inspired overview & quick launch
    ├── suggestions/
    │   └── SuggestionFormView.tsx # Local-only suggestion form
    ├── lobby/
    │   ├── GameLobby.tsx       # 2x2 bento grid for Teen Patti, Poker, Blackjack, Bluff
    │   └── PlayerSetupForm.tsx # Player count, names, equal initial deposit, and min stake
    ├── table/
    │   ├── TableHeader.tsx     # Brand mark, Round badge, Balanced ✓, Rules, Undo, End Game
    │   ├── PotHero.tsx         # Central Pot / House KPI bento row & quick-raise pills
    │   ├── PlayerSeatCard.tsx  # Individual player bento card with stack, status, and turn ring
    │   ├── ActionDock.tsx      # Sticky bottom action bar (Blind, Chaal, Raise, Fold, etc.)
    │   └── WinnerModal.tsx     # Single-winner, split-pot, or Blackjack outcome resolver
    ├── rules/
    │   └── RulesDrawer.tsx     # Slide-over rulebook accessible from any screen
    └── leaderboard/
        └── LeaderboardView.tsx # Top 3 podium, Net P&L cards, and Who-Pays-Whom settlement