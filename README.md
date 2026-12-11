# 🃏 TableLedger — Card Night Rules & Bidding Calculator

A mobile-first, 100% client-side web application built for casual card nights with friends. It combines an interactive rulebook with a tactile, real-time chip, pot, and house-bank calculator for **Teen Patti (3 Patti)**, **Texas Hold'em Poker**, **Blackjack**, and **Bluff**.

## Why This Exists
Tracking chips, blind/chaal multipliers, side pots, and dealer payouts on paper or spreadsheets ruins the pace of game night. TableLedger replaces physical chips and manual math with a live, error-proof digital ledger that runs directly in the browser with zero backend, zero login, and zero network latency.

## Key Features
- **Instant Game Lobby:** Choose between **Teen Patti**, **Poker**, **Blackjack**, or **Bluff** on launch.
- **Interactive Quick Rules:** Slide-over rulebook and hand-ranking guide accessible mid-game without resetting table state.
- **Equal Buy-In & Stakes Setup:** Configure player count (2–10), player names, uniform initial deposit for all players, and minimum bet/boot amount.
- **Tactile Bidding Interface (No Spreadsheets):** Spatial player seat cards, central pot/house hero display, quick chip pills, and one-tap turn actions (`Blind`, `See Cards`, `Chaal/Call`, `Raise`, `Fold`, `All-In`).
- **Mistake-Proof Controls:** 20-step Undo stack, zero-sum balance verification, and automatic `localStorage` persistence.
- **End-Game Leaderboard & Settlement:** One-click game termination showing a ranked winner podium, net profit/loss breakdown, and minimal "who pays whom" debt transfers.

## Tech Stack
- **Frontend:** React 19 + TypeScript + Vite
- **Styling:** Tailwind CSS + Lucide Icons
- **State & Persistence:** Pure TypeScript `useReducer` + `localStorage` (no backend or database required)
- **Testing:** Vitest (unit tests for betting math and payout edge cases)

## Local Setup
```bash
npm install
npm run dev