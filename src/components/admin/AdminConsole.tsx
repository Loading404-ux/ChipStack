import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  BarChart3,
  Check,
  Coins,
  Copy,
  Gift,
  Lock,
  RefreshCw,
  Search,
  ShieldAlert,
  Sparkles,
  Unlock,
  Users,
  X,
} from 'lucide-react';
import {
  adjustUserBalance,
  fetchAdminCodes,
  fetchAdminUsers,
  fetchHouseMatches,
  generateAdminCode,
  toggleCodeActive,
  toggleUserFreeze,
  type AdminPcMatch,
  type AdminRedeemCode,
  type AdminUserProfile,
} from '../../services/adminService';
import { HouseAnalytics } from './HouseAnalytics';

function getCodeStatus(c: AdminRedeemCode): { label: string; className: string } {
  if (!c.is_active) {
    return { label: 'Inactive', className: 'border-surface-border bg-canvas text-text-muted' };
  }
  if (c.expires_at && new Date(c.expires_at).getTime() <= Date.now()) {
    return { label: 'Expired', className: 'border-crimson-danger/40 bg-crimson-danger/10 text-crimson-danger' };
  }
  if (c.uses_count >= c.max_uses) {
    return { label: 'Exhausted', className: 'border-amber-turn/40 bg-amber-turn/10 text-amber-turn' };
  }
  return { label: 'Active', className: 'border-surface-active-border/50 bg-surface-active text-emerald-money' };
}

function makeRandomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (let i = 0; i < 6; i++) {
    suffix += chars[Math.floor(Math.random() * chars.length)];
  }
  return `CHIP-${suffix}`;
}

export function AdminConsole() {
  const [adminTab, setAdminTab] = useState<'operations' | 'analytics'>('operations');
  const [codes, setCodes] = useState<AdminRedeemCode[]>([]);
  const [users, setUsers] = useState<AdminUserProfile[]>([]);
  const [matches, setMatches] = useState<AdminPcMatch[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Code Generator form state
  const [codeInput, setCodeInput] = useState(() => makeRandomCode());
  const [amountInput, setAmountInput] = useState('500');
  const [maxUsesInput, setMaxUsesInput] = useState('1');
  const [expiresInput, setExpiresInput] = useState('');
  const [genBusy, setGenBusy] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // User search & balance adjustment modal
  const [searchQuery, setSearchQuery] = useState('');
  const [adjustTarget, setAdjustTarget] = useState<AdminUserProfile | null>(null);
  const [adjustDelta, setAdjustDelta] = useState('100');
  const [adjustNote, setAdjustNote] = useState('');
  const [adjustBusy, setAdjustBusy] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [c, u, m] = await Promise.all([
        fetchAdminCodes(),
        fetchAdminUsers(),
        fetchHouseMatches(),
      ]);
      setCodes(c);
      setUsers(u);
      setMatches(m);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load admin data.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleGenerateCode = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setGenBusy(true);
    try {
      await generateAdminCode({
        code: codeInput,
        amount: Number(amountInput),
        maxUses: Math.max(1, Math.floor(Number(maxUsesInput) || 1)),
        expiresAt: expiresInput ? new Date(expiresInput).toISOString() : null,
      });
      setCodeInput(makeRandomCode());
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate code.');
    } finally {
      setGenBusy(false);
    }
  };

  const handleCopyCode = async (c: AdminRedeemCode) => {
    try {
      await navigator.clipboard.writeText(c.code);
      setCopiedId(c.id);
      setTimeout(() => setCopiedId(null), 1500);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleToggleCode = async (c: AdminRedeemCode) => {
    setError(null);
    try {
      await toggleCodeActive(c.id, !c.is_active);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to toggle code.');
    }
  };

  const handleToggleFreeze = async (u: AdminUserProfile) => {
    setError(null);
    try {
      await toggleUserFreeze(u.id, !u.is_frozen);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update freeze status.');
    }
  };

  const handleAdjustBalance = async (e: FormEvent) => {
    e.preventDefault();
    if (!adjustTarget) return;
    setError(null);
    setAdjustBusy(true);
    try {
      await adjustUserBalance({
        targetUserId: adjustTarget.id,
        delta: Number(adjustDelta),
        note: adjustNote,
      });
      setAdjustTarget(null);
      setAdjustNote('');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to adjust balance.');
    } finally {
      setAdjustBusy(false);
    }
  };

  const filteredUsers = users.filter((u) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      (u.display_name ?? '').toLowerCase().includes(q) ||
      (u.email ?? '').toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => setAdminTab('operations')}
          className={`rounded-lg border px-3.5 py-2 text-xs font-semibold transition-colors ${
            adminTab === 'operations'
              ? 'border-surface-active-border bg-surface-active text-emerald-money'
              : 'border-surface-border bg-surface text-text-secondary hover:text-text-primary'
          }`}
        >
          Operations (Codes &amp; Wallets)
        </button>
        <button
          type="button"
          onClick={() => setAdminTab('analytics')}
          className={`inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-semibold transition-colors ${
            adminTab === 'analytics'
              ? 'border-surface-active-border bg-surface-active text-emerald-money'
              : 'border-surface-border bg-surface text-text-secondary hover:text-text-primary'
          }`}
        >
          <BarChart3 className="h-3.5 w-3.5" />
          <span>House Analytics</span>
        </button>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-crimson-danger/40 bg-crimson-danger/10 px-4 py-3 text-xs text-crimson-danger">
          <ShieldAlert className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {adminTab === 'analytics' ? (
        <HouseAnalytics matches={matches} users={users} codes={codes} />
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Redeem Code Generator + Active Codes */}
        <section className="space-y-4 lg:col-span-6">
          <form onSubmit={handleGenerateCode} className="bento-card space-y-4 p-4 sm:p-5">
            <div className="flex items-center justify-between border-b border-surface-border pb-3">
              <div className="flex items-center gap-2">
                <Gift className="h-4 w-4 text-amber-turn" />
                <h2 className="text-sm font-bold text-text-primary">Redeem Code Generator</h2>
              </div>
              <button
                type="button"
                onClick={() => setCodeInput(makeRandomCode())}
                className="inline-flex items-center gap-1 rounded-md border border-surface-border bg-canvas px-2.5 py-1 text-[11px] font-semibold text-amber-turn hover:border-amber-turn/50"
              >
                <Sparkles className="h-3 w-3" />
                <span>Random</span>
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="block space-y-1">
                <span className="text-[11px] text-text-secondary">Voucher Code</span>
                <input
                  type="text"
                  required
                  value={codeInput}
                  onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
                  className="font-money w-full rounded-lg border border-surface-border bg-canvas px-3 py-2 text-xs font-semibold uppercase text-text-primary outline-none focus:border-surface-active-border"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-[11px] text-text-secondary">Credit Amount (₹)</span>
                <input
                  type="number"
                  min={1}
                  step={1}
                  required
                  value={amountInput}
                  onChange={(e) => setAmountInput(e.target.value)}
                  className="font-money w-full rounded-lg border border-surface-border bg-canvas px-3 py-2 text-xs font-semibold text-emerald-money outline-none focus:border-surface-active-border"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-[11px] text-text-secondary">Max Uses</span>
                <input
                  type="number"
                  min={1}
                  step={1}
                  required
                  value={maxUsesInput}
                  onChange={(e) => setMaxUsesInput(e.target.value)}
                  className="font-money w-full rounded-lg border border-surface-border bg-canvas px-3 py-2 text-xs font-semibold text-text-primary outline-none focus:border-surface-active-border"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-[11px] text-text-secondary">Expires At (optional)</span>
                <input
                  type="datetime-local"
                  value={expiresInput}
                  onChange={(e) => setExpiresInput(e.target.value)}
                  className="w-full rounded-lg border border-surface-border bg-canvas px-3 py-2 text-xs text-text-primary outline-none focus:border-surface-active-border"
                />
              </label>
            </div>

            <button
              type="submit"
              disabled={genBusy}
              className="w-full rounded-lg bg-emerald-primary px-4 py-2.5 text-xs font-semibold text-white hover:bg-emerald-hover disabled:opacity-50"
            >
              {genBusy ? 'Generating...' : 'Generate Voucher Code'}
            </button>
          </form>

          <div className="bento-card space-y-3 p-4">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-text-secondary">
                Active &amp; Recent Codes ({codes.length})
              </h3>
              <button
                type="button"
                onClick={() => void loadAll()}
                className="text-text-secondary hover:text-text-primary"
                aria-label="Refresh codes"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              </button>
            </div>

            <div className="max-h-80 space-y-2 overflow-y-auto pr-1">
              {codes.map((c) => {
                const st = getCodeStatus(c);
                return (
                  <div
                    key={c.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-surface-border bg-canvas p-3 text-xs"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-money font-bold text-text-primary">{c.code}</span>
                        <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${st.className}`}>
                          {st.label}
                        </span>
                      </div>
                      <div className="mt-1 flex items-center gap-3 text-[11px] text-text-secondary">
                        <span className="font-money text-emerald-money">₹{c.amount}</span>
                        <span className="font-money">
                          Used: {c.uses_count}/{c.max_uses}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => void handleCopyCode(c)}
                        className="rounded-lg border border-surface-border bg-surface px-2.5 py-1.5 text-[11px] font-medium text-text-primary hover:border-surface-active-border"
                      >
                        {copiedId === c.id ? (
                          <Check className="h-3.5 w-3.5 text-emerald-money" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleToggleCode(c)}
                        className="rounded-lg border border-surface-border bg-surface px-2.5 py-1.5 text-[11px] font-semibold text-text-secondary hover:text-text-primary"
                      >
                        {c.is_active ? 'Deactivate' : 'Activate'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* User Wallet & Account Manager */}
        <section className="space-y-4 lg:col-span-6">
          <div className="bento-card space-y-3 p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-surface-border pb-3">
              <div className="flex items-center gap-2">
                <Users className="h-4 w-4 text-emerald-money" />
                <h2 className="text-sm font-bold text-text-primary">
                  User Wallet Manager ({users.length})
                </h2>
              </div>

              <div className="flex items-center gap-1.5 rounded-lg border border-surface-border bg-canvas px-2.5 py-1.5">
                <Search className="h-3.5 w-3.5 text-text-muted" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search name or email..."
                  className="w-40 bg-transparent text-xs text-text-primary placeholder-text-muted outline-none"
                />
              </div>
            </div>

            <div className="max-h-[32rem] space-y-2 overflow-y-auto pr-1">
              {filteredUsers.map((u) => (
                <div
                  key={u.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-surface-border bg-canvas p-3 text-xs"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="truncate font-semibold text-text-primary">
                        {u.display_name || 'Unnamed Player'}
                      </span>
                      {u.role === 'admin' && (
                        <span className="rounded bg-amber-turn/15 px-1.5 py-0.5 text-[10px] font-bold text-amber-turn">
                          ADMIN
                        </span>
                      )}
                      {u.is_frozen && (
                        <span className="rounded bg-crimson-danger/15 px-1.5 py-0.5 text-[10px] font-bold text-crimson-danger">
                          FROZEN
                        </span>
                      )}
                    </div>
                    <div className="truncate text-[11px] text-text-secondary">{u.email}</div>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="font-money font-bold text-emerald-money">
                      ₹{u.wallet_balance.toFixed(2)}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setAdjustTarget(u);
                        setAdjustDelta('100');
                        setAdjustNote('');
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-surface-active-border/50 bg-surface-active px-2.5 py-1.5 text-[11px] font-semibold text-emerald-money hover:bg-emerald-primary hover:text-white"
                    >
                      <Coins className="h-3 w-3" />
                      <span>Adjust</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleToggleFreeze(u)}
                      className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold ${
                        u.is_frozen
                          ? 'border-emerald-money/40 bg-surface-active text-emerald-money'
                          : 'border-crimson-danger/40 bg-crimson-danger/10 text-crimson-danger'
                      }`}
                    >
                      {u.is_frozen ? (
                        <>
                          <Unlock className="h-3 w-3" />
                          <span>Unfreeze</span>
                        </>
                      ) : (
                        <>
                          <Lock className="h-3 w-3" />
                          <span>Freeze</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      </div>
      )}

      {/* Adjust Balance Modal */}
      {adjustTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs">
          <div
            className="fixed inset-0"
            onClick={() => setAdjustTarget(null)}
            aria-hidden="true"
          />
          <form
            onSubmit={handleAdjustBalance}
            className="bento-card relative z-10 w-full max-w-md space-y-4 p-5 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-surface-border pb-3">
              <h3 className="text-sm font-bold text-text-primary">
                Adjust Balance — {adjustTarget.display_name || adjustTarget.email}
              </h3>
              <button
                type="button"
                onClick={() => setAdjustTarget(null)}
                className="rounded-lg border border-surface-border bg-canvas p-1 text-text-secondary"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <label className="block space-y-1">
              <span className="text-[11px] text-text-secondary">
                Delta (₹ positive to credit, negative to debit)
              </span>
              <input
                type="number"
                step={1}
                required
                value={adjustDelta}
                onChange={(e) => setAdjustDelta(e.target.value)}
                className="font-money w-full rounded-lg border border-surface-border bg-canvas px-3 py-2 text-sm font-bold text-emerald-money outline-none focus:border-surface-active-border"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-[11px] text-text-secondary">
                Mandatory Reason Note
              </span>
              <input
                type="text"
                required
                minLength={3}
                value={adjustNote}
                onChange={(e) => setAdjustNote(e.target.value)}
                placeholder="e.g. Manual UPI deposit verified"
                className="w-full rounded-lg border border-surface-border bg-canvas px-3 py-2 text-xs text-text-primary outline-none focus:border-surface-active-border"
              />
            </label>

            <button
              type="submit"
              disabled={adjustBusy}
              className="w-full rounded-lg bg-emerald-primary px-4 py-2.5 text-xs font-semibold text-white hover:bg-emerald-hover disabled:opacity-50"
            >
              {adjustBusy ? 'Saving...' : 'Apply Balance Adjustment'}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
