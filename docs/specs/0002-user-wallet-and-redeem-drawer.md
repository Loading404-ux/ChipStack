# 0002. User Wallet System and Redeem Code Drawer

**Date**: 2026-12-13
**Status**: Accepted

## Summary

This spec documents the Phase 2 User Wallet System and Redeem Code Drawer for ChipStack. Signed in players see their live wallet balance in both the Dashboard sidebar and active Table header, and can open a slide over drawer to redeem voucher codes or inspect their recent transaction ledger. Guest users see a prompt to sign in with Google or email and password before accessing wallet features.

## Context

Phase 1 established the hardened `profiles`, `redeem_codes`, `redeem_claims`, and `wallet_transactions` tables along with the `redeem_voucher_code` atomic Postgres RPC. Phase 2 exposes those capabilities in the React frontend without compromising security: the client never writes directly to `wallet_balance` and refreshes state from Postgres after each RPC call.

## Requirements

**User stories**:
- As a player, I want to see my live wallet balance in the header and sidebar so that I know my available chips before starting a 1v1 match.
- As a player, I want to redeem a voucher code inside a slide over drawer so that my wallet is credited immediately without losing my current screen.
- As a guest, I want a clear sign in prompt inside the wallet drawer so that I can authenticate with Google or email and password.

**Acceptance criteria**:
- **AC-1**: Signed in users see their `wallet_balance` formatted in `JetBrains Mono` (`₹X.XX`) inside `SidebarNav` and `TableHeader`.
- **AC-2**: Guest users (or sessions without Supabase configured) see a locked `Wallet` / `Sign In / Wallet` trigger that opens `WalletDrawer` with Google OAuth and email/password authentication.
- **AC-3**: Submitting a valid voucher code in `WalletDrawer` auto uppercases the input, invokes `redeem_voucher_code` via `walletService.ts`, refreshes `wallet_balance` and `wallet_transactions`, and displays a confirmation message.
- **AC-4**: Invalid, expired, exhausted, or already claimed codes surface the server error message cleanly without modifying local balance state.
- **AC-5**: Frozen accounts (`is_frozen = true`) display a warning banner and disable the Redeem button.

## Decision

**Chosen option**: Service + Hook + Slide-over Drawer (`walletService.ts`, `useAuthWallet.ts`, `WalletDrawer.tsx`).

We chose a dedicated `useAuthWallet` hook subscribed to `supabase.auth.onAuthStateChange` paired with a stateless `walletService.ts` RPC wrapper and `WalletDrawer.tsx` slide over panel matching `RulesDrawer.tsx`.

## Feature design

**Interface surface**:
- `src/services/walletService.ts`: `fetchWalletState()`, `fetchWalletTransactions()`, `redeemCode(rawCode)`.
- `src/hooks/useAuthWallet.ts`: `useAuthWallet()` returning `{ isConfigured, user, profile, transactions, loading, refreshWallet, redeemVoucher, signInWithEmail, signUpWithEmail, signInWithGoogle, signOut }`.
- `src/components/wallet/WalletDrawer.tsx`: Auth view (Google OAuth + Email/Password) when signed out; Balance card + Redeem form + Recent Transactions list when signed in.

## Consequences

- Wallet state is decoupled from `useGameSession.ts` so Friends Table `localStorage` sessions remain unaffected.
- Phase 3 (`PC vs. Player`) can consume `authWallet.profile.wallet_balance` and `authWallet.refreshWallet()` directly.
