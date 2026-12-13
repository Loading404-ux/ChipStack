import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Gift,
  History,
  Lock,
  LogOut,
  ShieldAlert,
  Wallet,
  X,
} from 'lucide-react';
import type { User } from '@supabase/supabase-js';
import type { WalletProfile, WalletTransaction } from '../../services/walletService';

interface WalletDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  isConfigured: boolean;
  user: User | null;
  profile: WalletProfile | null;
  walletError: string | null;
  transactions: WalletTransaction[];
  onRetryWallet: () => Promise<void>;
  onRedeem: (code: string) => Promise<{ newBalance: number; creditedAmount: number }>;
  onSignInEmail: (email: string, password: string) => Promise<void>;
  onSignUpEmail: (email: string, password: string, displayName: string) => Promise<void>;
  onSignInGoogle: () => Promise<void>;
  onSignOut: () => Promise<void>;
}

export function WalletDrawer({
  isOpen,
  onClose,
  isConfigured,
  user,
  profile,
  walletError,
  transactions,
  onRetryWallet,
  onRedeem,
  onSignInEmail,
  onSignUpEmail,
  onSignInGoogle,
  onSignOut,
}: WalletDrawerProps) {
  const [authMode, setAuthMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authSuccess, setAuthSuccess] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);

  const [codeInput, setCodeInput] = useState('');
  const [redeemBusy, setRedeemBusy] = useState(false);
  const [redeemError, setRedeemError] = useState<string | null>(null);
  const [redeemSuccess, setRedeemSuccess] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleAuthSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthSuccess(null);
    setAuthBusy(true);
    try {
      if (authMode === 'signin') {
        await onSignInEmail(email.trim(), password);
      } else {
        await onSignUpEmail(email.trim(), password, displayName);
        setAuthSuccess('Account created! Check your email if confirmation is enabled.');
      }
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setAuthError(null);
    setAuthBusy(true);
    try {
      await onSignInGoogle();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Google sign-in failed.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignOut = async () => {
    setAuthError(null);
    setAuthBusy(true);
    try {
      await onSignOut();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Sign-out failed.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleRedeemSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setRedeemError(null);
    setRedeemSuccess(null);
    setRedeemBusy(true);
    try {
      const res = await onRedeem(codeInput);
      setRedeemSuccess(`+₹${res.creditedAmount.toFixed(2)} credited! New balance: ₹${res.newBalance.toFixed(2)}`);
      setCodeInput('');
    } catch (err) {
      setRedeemError(err instanceof Error ? err.message : 'Failed to redeem code.');
    } finally {
      setRedeemBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/70 backdrop-blur-xs">
      <div className="fixed inset-0" onClick={onClose} aria-hidden="true" />
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Player Wallet"
        className="relative z-10 flex h-full w-full max-w-md flex-col border-l border-surface-border bg-canvas shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-surface-border px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="rounded-lg bg-[#1A241E] p-2 text-emerald-money">
              <Wallet className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-text-primary">Player Wallet</h2>
              <p className="text-xs text-text-secondary">
                {profile ? profile.display_name || profile.email : 'Sign in to use Wallet & Redeem Codes'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close wallet"
            className="rounded-lg border border-surface-border bg-surface p-2 text-text-secondary hover:text-text-primary"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto p-5">
          {!isConfigured ? (
            <div className="bento-card p-4 text-xs text-text-secondary">
              Supabase environment variables are not configured. Add <code className="text-amber-turn">VITE_SUPABASE_URL</code> and <code className="text-amber-turn">VITE_SUPABASE_ANON_KEY</code> to enable Wallets.
            </div>
          ) : user && !profile ? (
            <div className="bento-card space-y-3 p-4">
              <div className="flex items-center gap-2 text-xs text-crimson-danger">
                <ShieldAlert className="h-4 w-4 shrink-0" />
                <span>{walletError || 'Unable to load your wallet profile.'}</span>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => void onRetryWallet()}
                  className="rounded-lg bg-emerald-primary px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-hover"
                >
                  Retry
                </button>
                <button
                  type="button"
                  disabled={authBusy}
                  onClick={() => void handleSignOut()}
                  className="rounded-lg border border-surface-border bg-surface px-3.5 py-2 text-xs font-semibold text-text-secondary hover:text-crimson-danger"
                >
                  Sign Out
                </button>
              </div>
            </div>
          ) : !profile ? (
            <div className="space-y-4">
              <div className="bento-card flex items-center gap-3 p-4">
                <div className="rounded-lg bg-amber-turn/15 p-2 text-amber-turn">
                  <Lock className="h-4 w-4" />
                </div>
                <div className="text-xs text-text-secondary">
                  Guest mode active. Sign in to unlock your persistent chip wallet and redeem voucher codes.
                </div>
              </div>

              <button
                type="button"
                disabled={authBusy}
                onClick={() => void handleGoogleSignIn()}
                className="flex w-full items-center justify-center gap-2 rounded-lg border border-surface-border bg-surface px-4 py-2.5 text-xs font-semibold text-text-primary transition-colors hover:border-surface-active-border disabled:opacity-50"
              >
                <span>Continue with Google</span>
              </button>

              <div className="flex items-center gap-2 text-[11px] text-text-muted">
                <div className="h-px flex-1 bg-surface-border" />
                <span>or with email</span>
                <div className="h-px flex-1 bg-surface-border" />
              </div>

              <form onSubmit={handleAuthSubmit} className="bento-card space-y-3 p-4">
                <div className="grid grid-cols-2 gap-1.5 rounded-lg bg-canvas p-1">
                  <button
                    type="button"
                    onClick={() => setAuthMode('signin')}
                    className={`rounded-md py-1.5 text-xs font-semibold ${
                      authMode === 'signin'
                        ? 'bg-surface-active text-emerald-money'
                        : 'text-text-secondary'
                    }`}
                  >
                    Sign In
                  </button>
                  <button
                    type="button"
                    onClick={() => setAuthMode('signup')}
                    className={`rounded-md py-1.5 text-xs font-semibold ${
                      authMode === 'signup'
                        ? 'bg-surface-active text-emerald-money'
                        : 'text-text-secondary'
                    }`}
                  >
                    Create Account
                  </button>
                </div>

                {authMode === 'signup' && (
                  <input
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Display Name"
                    className="w-full rounded-lg border border-surface-border bg-canvas px-3 py-2 text-xs text-text-primary placeholder-text-muted outline-none focus:border-surface-active-border"
                  />
                )}

                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Email address"
                  className="w-full rounded-lg border border-surface-border bg-canvas px-3 py-2 text-xs text-text-primary placeholder-text-muted outline-none focus:border-surface-active-border"
                />

                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Password (min 6 chars)"
                  className="w-full rounded-lg border border-surface-border bg-canvas px-3 py-2 text-xs text-text-primary placeholder-text-muted outline-none focus:border-surface-active-border"
                />

                {authError && (
                  <div className="flex items-center gap-2 rounded-lg border border-crimson-danger/40 bg-crimson-danger/10 px-3 py-2 text-[11px] text-crimson-danger">
                    <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
                    <span>{authError}</span>
                  </div>
                )}

                {authSuccess && (
                  <div className="flex items-center gap-2 rounded-lg border border-surface-active-border/50 bg-surface-active px-3 py-2 text-[11px] text-emerald-money">
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                    <span>{authSuccess}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={authBusy}
                  className="w-full rounded-lg bg-emerald-primary px-4 py-2.5 text-xs font-semibold text-white hover:bg-emerald-hover disabled:opacity-50"
                >
                  {authBusy
                    ? 'Please wait...'
                    : authMode === 'signin'
                      ? 'Sign In'
                      : 'Create Account'}
                </button>
              </form>
            </div>
          ) : (
            <>
              {/* Balance Card */}
              <div className="bento-card p-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-text-secondary">
                    Available Balance
                  </span>
                  <button
                    type="button"
                    disabled={authBusy}
                    onClick={() => void handleSignOut()}
                    className="inline-flex items-center gap-1 text-[11px] text-text-secondary hover:text-crimson-danger disabled:opacity-50"
                  >
                    <LogOut className="h-3 w-3" />
                    <span>Sign Out</span>
                  </button>
                </div>
                <div className="font-money mt-1.5 text-3xl font-bold text-emerald-money">
                  ₹{profile.wallet_balance.toFixed(2)}
                </div>
                {profile.is_frozen && (
                  <div className="mt-2.5 flex items-center gap-2 rounded-lg border border-crimson-danger/40 bg-crimson-danger/10 px-3 py-2 text-[11px] text-crimson-danger">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                    <span>Your account is frozen. Betting and redemptions are disabled.</span>
                  </div>
                )}
              </div>

              {/* Redeem Code Form */}
              <form onSubmit={handleRedeemSubmit} className="bento-card space-y-3 p-4">
                <div className="flex items-center gap-2 text-xs font-semibold text-text-primary">
                  <Gift className="h-4 w-4 text-amber-turn" />
                  <span>Redeem Voucher Code</span>
                </div>

                <div className="flex gap-2">
                  <input
                    type="text"
                    value={codeInput}
                    onChange={(e) => {
                      setCodeInput(e.target.value.toUpperCase());
                      setRedeemError(null);
                      setRedeemSuccess(null);
                    }}
                    placeholder="e.g. CHAAL500"
                    className="font-money flex-1 rounded-lg border border-surface-border bg-canvas px-3 py-2 text-xs font-semibold uppercase text-text-primary placeholder-text-muted outline-none focus:border-surface-active-border"
                  />
                  <button
                    type="submit"
                    disabled={redeemBusy || profile.is_frozen || codeInput.trim().length < 4}
                    className="rounded-lg bg-emerald-primary px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-hover disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    {redeemBusy ? '...' : 'Redeem'}
                  </button>
                </div>

                {redeemError && (
                  <div className="flex items-center gap-2 rounded-lg border border-crimson-danger/40 bg-crimson-danger/10 px-3 py-2 text-[11px] text-crimson-danger">
                    <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
                    <span>{redeemError}</span>
                  </div>
                )}

                {redeemSuccess && (
                  <div className="flex items-center gap-2 rounded-lg border border-surface-active-border/50 bg-surface-active px-3 py-2 text-[11px] text-emerald-money">
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                    <span>{redeemSuccess}</span>
                  </div>
                )}
              </form>

              {/* Recent Transactions */}
              <section className="space-y-2">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-text-secondary">
                  <History className="h-3.5 w-3.5" />
                  <span>Recent Transactions</span>
                </div>

                <div className="bento-card divide-y divide-surface-border">
                  {transactions.length === 0 ? (
                    <div className="p-4 text-center text-xs text-text-secondary">
                      No transactions yet.
                    </div>
                  ) : (
                    transactions.map((tx) => {
                      const isPositive = tx.amount >= 0;
                      return (
                        <div
                          key={tx.id}
                          className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs"
                        >
                          <div className="min-w-0">
                            <div className="truncate font-medium text-text-primary">
                              {tx.reference_note || tx.tx_type}
                            </div>
                            <div className="text-[10px] text-text-muted">
                              {new Date(tx.created_at).toLocaleString()}
                            </div>
                          </div>
                          <div className="text-right shrink-0">
                            <div
                              className={`font-money font-bold ${
                                isPositive ? 'text-emerald-money' : 'text-crimson-danger'
                              }`}
                            >
                              {isPositive ? '+' : '-'}₹{Math.abs(tx.amount).toFixed(2)}
                            </div>
                            <div className="font-money text-[10px] text-text-muted">
                              Bal: ₹{tx.balance_after.toFixed(2)}
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </section>
            </>
          )}
        </div>
      </aside>
    </div>
  );
}
