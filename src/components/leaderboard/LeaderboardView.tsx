import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Award,
  Check,
  Coins,
  Copy,
  Crown,
  Medal,
  RotateCcw,
  ShieldCheck,
  TrendingUp,
  Users,
} from 'lucide-react';
import { GAME_RULES } from '../../data/rulesData';
import {
  getRankedLeaderboard,
  simplifyDebts,
  type PlayerPnLEntry,
} from '../../engines/settlement';
import type { GameSession, SettlementTransfer } from '../../types/game';

interface LeaderboardViewProps {
  session: GameSession;
  onNewGame: () => void;
}

export function formatCurrency(amount: number): string {
  if (amount < 0) return `-₹${Math.abs(amount)}`;
  return `₹${amount}`;
}

export function formatSignedRupees(amount: number): string {
  if (amount > 0) return `+₹${amount}`;
  if (amount < 0) return `-₹${Math.abs(amount)}`;
  return '₹0';
}

export function buildSummaryText(params: {
  title: string;
  roundsCompleted: number;
  totalBuyIn: number;
  ranked: PlayerPnLEntry[];
  transfers: SettlementTransfer[];
}): string {
  const lines: string[] = [
    `*ChipStack — ${params.title} Settlement*`,
    `Rounds Played: ${params.roundsCompleted} | Total Buy-In: ${formatCurrency(params.totalBuyIn)}`,
    '',
    '*Leaderboard:*',
    ...params.ranked.map(
      (e, i) =>
        `${i + 1}. ${e.name}: ${formatSignedRupees(e.netPnL)} (Final: ${formatCurrency(e.finalBalance)})`
    ),
    '',
    '*Who Pays Whom:*',
    ...(params.transfers.length > 0
      ? params.transfers.map((t) => `• ${t.from} -> ${t.to}: ${formatCurrency(t.amount)}`)
      : ['• Everyone is square! No transfers needed.']),
  ];
  return lines.join('\n');
}

export function LeaderboardView({ session, onNewGame }: LeaderboardViewProps) {
  const [copyStatus, setCopyStatus] = useState<'idle' | 'copied' | 'failed'>('idle');
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        clearTimeout(timerRef.current);
      }
    };
  }, []);

  const spec = GAME_RULES[session.gameType];
  const ranked = getRankedLeaderboard(session);
  const transfers = simplifyDebts(ranked);

  const totalBuyIn = session.players.reduce((sum, p) => sum + p.initialDeposit, 0);
  const roundsCompleted = Math.max(0, session.roundNumber - 1);
  const biggestWinner = ranked[0];
  const hasPositiveWinner = biggestWinner && biggestWinner.netPnL > 0;
  const podium = ranked.slice(0, 3);

  const totalPositive = ranked
    .filter((e) => e.netPnL > 0)
    .reduce((sum, e) => sum + e.netPnL, 0);
  const totalNegative = ranked
    .filter((e) => e.netPnL < 0)
    .reduce((sum, e) => sum + Math.abs(e.netPnL), 0);
  const isZeroSumVerified = totalPositive === totalNegative;

  const scheduleStatusReset = () => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
    }
    timerRef.current = setTimeout(() => setCopyStatus('idle'), 2000);
  };

  const handleCopySummary = async () => {
    const text = buildSummaryText({
      title: spec.title,
      roundsCompleted,
      totalBuyIn,
      ranked,
      transfers,
    });

    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        setCopyStatus('copied');
        scheduleStatusReset();
        return;
      }
    } catch {
      // Fall through to execCommand fallback
    }

    try {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.setAttribute('readonly', '');
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(textarea);
      setCopyStatus(ok ? 'copied' : 'failed');
    } catch {
      setCopyStatus('failed');
    }
    scheduleStatusReset();
  };

  return (
    <main className="mx-auto w-full max-w-6xl space-y-6 px-4 py-6 sm:px-6">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div
            className={`mb-1.5 inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
              isZeroSumVerified
                ? 'border-surface-active-border/50 bg-surface-active text-emerald-money'
                : 'border-crimson-danger/40 bg-crimson-danger/15 text-crimson-danger'
            }`}
          >
            {isZeroSumVerified ? (
              <ShieldCheck className="h-3.5 w-3.5" />
            ) : (
              <AlertTriangle className="h-3.5 w-3.5" />
            )}
            <span>
              {isZeroSumVerified ? 'Zero-Sum Verified ✓' : 'Settlement Mismatch'}
            </span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-text-primary sm:text-3xl">
            {spec.title} Settlement
          </h1>
          <p className="text-xs text-text-secondary sm:text-sm">
            Final standings, Net P&amp;L breakdown, and minimal peer-to-peer transfers
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleCopySummary}
            className="inline-flex items-center gap-1.5 rounded-lg border border-surface-border bg-surface px-3.5 py-2.5 text-xs font-semibold text-text-primary transition-colors hover:border-surface-active-border sm:text-sm"
          >
            {copyStatus === 'copied' ? (
              <>
                <Check className="h-4 w-4 text-emerald-money" />
                <span className="text-emerald-money">Copied!</span>
              </>
            ) : copyStatus === 'failed' ? (
              <>
                <AlertTriangle className="h-4 w-4 text-amber-turn" />
                <span className="text-amber-turn">Copy Unavailable</span>
              </>
            ) : (
              <>
                <Copy className="h-4 w-4 text-text-secondary" />
                <span>Copy Summary</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onNewGame}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-primary px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-hover sm:text-sm"
          >
            <RotateCcw className="h-4 w-4" />
            <span>New Game</span>
          </button>
        </div>
      </div>

      {/* 4-Card KPI Summary Row */}
      <section aria-label="Session Summary" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="bento-card p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-text-secondary">Total Table Buy-In</span>
            <div className="rounded-lg bg-[#1A241E] p-2 text-emerald-money">
              <Coins className="h-4 w-4" />
            </div>
          </div>
          <div className="font-money mt-2 text-xl font-bold text-text-primary sm:text-2xl">
            {formatCurrency(totalBuyIn)}
          </div>
          <div className="mt-1 text-[11px] text-text-secondary">
            {session.players.length} seats
          </div>
        </div>

        <div className="bento-card p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-text-secondary">Rounds Played</span>
            <div className="rounded-lg bg-[#1A241E] p-2 text-text-secondary">
              <Award className="h-4 w-4" />
            </div>
          </div>
          <div className="font-money mt-2 text-xl font-bold text-text-primary sm:text-2xl">
            {roundsCompleted}
          </div>
          <div className="mt-1 text-[11px] text-text-secondary">
            Min stake <span className="font-money text-text-primary">{formatCurrency(session.minStake)}</span>
          </div>
        </div>

        <div className="bento-card p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-text-secondary">Biggest Winner</span>
            <div className="rounded-lg bg-[#1A241E] p-2 text-amber-turn">
              <Crown className="h-4 w-4" />
            </div>
          </div>
          <div
            className={`font-money mt-2 truncate text-xl font-bold sm:text-2xl ${
              hasPositiveWinner ? 'text-emerald-money' : 'text-text-secondary'
            }`}
          >
            {hasPositiveWinner ? formatSignedRupees(biggestWinner.netPnL) : '₹0'}
          </div>
          <div className="mt-1 truncate text-[11px] text-amber-turn">
            {hasPositiveWinner ? biggestWinner.name : 'No net winner'}
          </div>
        </div>

        <div className="bento-card p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-text-secondary">Transfers Needed</span>
            <div className="rounded-lg bg-[#1A241E] p-2 text-slate-info">
              <Users className="h-4 w-4" />
            </div>
          </div>
          <div className="font-money mt-2 text-xl font-bold text-slate-info sm:text-2xl">
            {transfers.length}
          </div>
          <div className="mt-1 text-[11px] text-text-secondary">
            Minimal peer payouts
          </div>
        </div>
      </section>

      {/* Top 3 Winner Podium */}
      <section aria-label="Winner Podium" className="space-y-3">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-text-secondary">
          <TrendingUp className="h-3.5 w-3.5 text-amber-turn" />
          <span>Top {podium.length} Podium</span>
        </div>

        <div
          className={`grid grid-cols-1 gap-3 ${
            podium.length === 2 ? 'sm:grid-cols-2' : 'sm:grid-cols-3'
          }`}
        >
          {podium.map((entry, idx) => {
            const medalConfig =
              idx === 0
                ? {
                    label: '1st Place',
                    border: 'border-amber-turn/60 bg-surface-active',
                    accent: 'text-amber-turn',
                  }
                : idx === 1
                  ? {
                      label: '2nd Place',
                      border: 'border-[#94A3B8]/40 bg-surface',
                      accent: 'text-[#CBD5E1]',
                    }
                  : {
                      label: '3rd Place',
                      border: 'border-[#D97706]/40 bg-surface',
                      accent: 'text-[#F59E0B]',
                    };

            return (
              <div
                key={entry.id}
                className={`rounded-xl border p-4 ${medalConfig.border}`}
              >
                <div className="flex items-center justify-between">
                  <span className={`text-xs font-semibold ${medalConfig.accent}`}>
                    {medalConfig.label}
                  </span>
                  <div className={`rounded-lg bg-[#1A241E] p-2 ${medalConfig.accent}`}>
                    {idx === 0 ? <Crown className="h-4 w-4" /> : <Medal className="h-4 w-4" />}
                  </div>
                </div>
                <div className="mt-2 truncate text-base font-bold text-text-primary">
                  {entry.name}
                </div>
                <div
                  className={`font-money mt-1 text-xl font-bold ${
                    entry.netPnL > 0
                      ? 'text-emerald-money'
                      : entry.netPnL < 0
                        ? 'text-crimson-danger'
                        : 'text-text-secondary'
                  }`}
                >
                  {formatSignedRupees(entry.netPnL)}
                </div>
                <div className="mt-2 flex items-center justify-between border-t border-surface-border pt-2 text-[11px] text-text-secondary">
                  <span>Final Balance</span>
                  <span className="font-money font-semibold text-text-primary">
                    {formatCurrency(entry.finalBalance)}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Main 2-Column Bento Section: Ranked P&L Cards + Who Pays Whom */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <section aria-label="Full Ranked P&L" className="space-y-3 lg:col-span-7">
          <h2 className="text-sm font-semibold text-text-primary">Full Ranked P&amp;L</h2>
          <div className="space-y-2.5">
            {ranked.map((entry, idx) => (
              <div
                key={entry.id}
                className="bento-card flex flex-wrap items-center justify-between gap-3 p-4"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="font-money flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#1A241E] text-xs font-bold text-text-primary">
                    #{idx + 1}
                  </span>
                  <div className="min-w-0">
                    <div className="truncate text-sm font-semibold text-text-primary">
                      {entry.name}
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-text-secondary">
                      <span>
                        Deposit: <span className="font-money text-text-primary">{formatCurrency(entry.initialDeposit)}</span>
                      </span>
                      <span>
                        Final: <span className="font-money text-text-primary">{formatCurrency(entry.finalBalance)}</span>
                      </span>
                    </div>
                  </div>
                </div>

                <div
                  className={`font-money text-base font-bold sm:text-lg ${
                    entry.netPnL > 0
                      ? 'text-emerald-money'
                      : entry.netPnL < 0
                        ? 'text-crimson-danger'
                        : 'text-text-secondary'
                  }`}
                >
                  {formatSignedRupees(entry.netPnL)}
                </div>
              </div>
            ))}
          </div>
        </section>

        <section aria-label="Who Pays Whom" className="space-y-3 lg:col-span-5">
          <h2 className="text-sm font-semibold text-text-primary">Who Pays Whom</h2>
          <div className="bento-card p-4">
            {transfers.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-8 text-center">
                <div className="mb-2 rounded-xl bg-[#1A241E] p-3 text-emerald-money">
                  <ShieldCheck className="h-6 w-6" />
                </div>
                <div className="text-sm font-semibold text-text-primary">Everyone is square!</div>
                <p className="mt-1 text-xs text-text-secondary">
                  No peer-to-peer transfers are needed.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {transfers.map((t, idx) => (
                  <div
                    key={`${t.from}-${t.to}-${idx}`}
                    className="flex items-center justify-between gap-2 rounded-xl border border-surface-border bg-canvas px-3.5 py-3"
                  >
                    <div className="flex min-w-0 items-center gap-2 text-xs sm:text-sm">
                      <span className="truncate font-semibold text-crimson-danger">{t.from}</span>
                      <ArrowRight className="h-3.5 w-3.5 shrink-0 text-text-muted" />
                      <span className="truncate font-semibold text-emerald-money">{t.to}</span>
                    </div>
                    <span className="font-money shrink-0 rounded-md bg-surface-active px-2.5 py-1 text-xs font-bold text-emerald-money sm:text-sm">
                      {formatCurrency(t.amount)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>
    </main>
  );
}
