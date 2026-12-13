import { useEffect, useState, type FormEvent } from 'react';
import { ArrowLeft, Lock, ShieldAlert, Spade } from 'lucide-react';
import { isSupabaseConfigured, supabase } from '../../lib/supabase';

interface AdminLoginPageProps {
  onSuccess: () => void;
  onExitToApp: () => void;
}

const MAX_ATTEMPTS = 5;
const LOCKOUT_SECONDS = 30;

export function AdminLoginPage({ onSuccess, onExitToApp }: AdminLoginPageProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [lockoutRemaining, setLockoutRemaining] = useState(0);

  useEffect(() => {
    if (lockoutRemaining <= 0) return;
    const timer = setInterval(() => {
      setLockoutRemaining((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [lockoutRemaining]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (lockoutRemaining > 0 || busy) return;

    if (!isSupabaseConfigured || !supabase) {
      setError('Invalid credentials or unauthorized access.');
      return;
    }

    setBusy(true);
    setError(null);

    try {
      const { data, error: authErr } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (authErr || !data.user) {
        throw new Error('auth_failed');
      }

      const { data: profile, error: profErr } = await supabase
        .from('profiles')
        .select('role')
        .eq('id', data.user.id)
        .single();

      if (profErr || profile?.role !== 'admin') {
        await supabase.auth.signOut();
        throw new Error('unauthorized');
      }

      setFailedAttempts(0);
      onSuccess();
    } catch {
      const nextAttempts = failedAttempts + 1;
      setFailedAttempts(nextAttempts);
      if (nextAttempts >= MAX_ATTEMPTS) {
        setLockoutRemaining(LOCKOUT_SECONDS);
        setFailedAttempts(0);
      }
      // Generic error message to prevent admin email enumeration
      setError('Invalid credentials or unauthorized access.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-canvas px-4 py-8 text-text-primary">
      <div className="w-full max-w-sm space-y-4">
        <button
          type="button"
          onClick={onExitToApp}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-text-secondary hover:text-text-primary"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to ChipStack</span>
        </button>

        <form onSubmit={handleSubmit} className="bento-card space-y-4 p-6">
          <div className="flex items-center gap-3 border-b border-surface-border pb-4">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-crimson-danger/40 bg-crimson-danger/10 text-crimson-danger">
              <Lock className="h-4 w-4" />
            </div>
            <div>
              <h1 className="text-base font-bold text-text-primary">House Admin Console</h1>
              <p className="text-[11px] text-text-secondary">
                Authorized personnel only
              </p>
            </div>
          </div>

          <div className="space-y-3">
            <label className="block space-y-1">
              <span className="text-[11px] font-medium text-text-secondary">Admin Email</span>
              <input
                type="email"
                required
                autoComplete="username"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@chipstack.app"
                className="w-full rounded-lg border border-surface-border bg-canvas px-3 py-2 text-xs text-text-primary placeholder-text-muted outline-none focus:border-surface-active-border"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-[11px] font-medium text-text-secondary">Password</span>
              <input
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-lg border border-surface-border bg-canvas px-3 py-2 text-xs text-text-primary placeholder-text-muted outline-none focus:border-surface-active-border"
              />
            </label>
          </div>

          {error && (
            <div className="flex items-center gap-2 rounded-lg border border-crimson-danger/40 bg-crimson-danger/10 px-3 py-2 text-[11px] text-crimson-danger">
              <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {lockoutRemaining > 0 && (
            <div className="rounded-lg border border-amber-turn/40 bg-amber-turn/10 px-3 py-2 text-[11px] text-amber-turn">
              Too many failed attempts. Try again in <span className="font-money font-bold">{lockoutRemaining}s</span>.
            </div>
          )}

          <button
            type="submit"
            disabled={busy || lockoutRemaining > 0}
            className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-primary px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-hover disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Spade className="h-3.5 w-3.5 fill-current" />
            <span>{busy ? 'Verifying...' : 'Sign In to Admin'}</span>
          </button>
        </form>
      </div>
    </div>
  );
}
