# AGENTS.md — Antigravity Workspace Execution Directive

> **MANDATORY PRE-FLIGHT RULE:** Before creating, modifying, or deleting any file in this repository, read `@README.md`, `@docs/ARCHITECTURE.md`, `@docs/BUILD_PLAN.md`, `@docs/GAME_RULES.md`, and `@docs/BIDDING_CAL.md` in the root workspace (`ChipStack`) completely.

---

## Global Coding & Architecture Constraints
1. **Hybrid Client-Side & Supabase Architecture:** Friends Table mode runs 100% client-side (`localStorage` under `chipstack_session_v1`). The `UPCOMIG_PLAN.md` expansion adds Supabase (`@supabase/supabase-js`, Google OAuth + Email/Password, Postgres RLS, and `SECURITY DEFINER` RPCs) with zero direct client-side balance or role writes.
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

## Current Implementation Status
- **Core App (`docs/BUILD_PLAN.md` Phases 1–5):** Completed (Lobby/Dashboard shell, Rules, Suggestion Form, Pot & House Math Engines, Blackjack Split/Re-split/Double/Insurance, Tactile ActionDock, Undo Stack, End-Game Leaderboard & Settlement).
- **Expansion (`docs/UPCOMIG_PLAN.md`):**
  - **Phase 1 (Supabase SQL Schema, RLS & Atomic RPCs):** Completed (`supabase/migrations/001_profiles_base.sql`, `002_wallet_pc_admin.sql`, `src/lib/supabase.ts`, spec `docs/specs/0001-supabase-wallet-pc-admin-foundation.md`).
  - **Phases 2–6:** Pending (Wallet & Redeem Drawer, PC vs. Player 1v1, `/admin` Guard, Admin Console, House Analytics).

## Verification Gate (Windows Environment)
1. Run `npx vitest run` to confirm all unit tests pass.
2. Run `npm run build` to confirm zero TypeScript or Vite bundling errors.