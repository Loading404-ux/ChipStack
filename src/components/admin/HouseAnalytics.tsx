import { useMemo, useState } from 'react';
import { BarChart3, Coins, Percent, TrendingUp, Wallet } from 'lucide-react';
import type {
  AdminPcMatch,
  AdminRedeemCode,
  AdminUserProfile,
} from '../../services/adminService';

interface HouseAnalyticsProps {
  matches: AdminPcMatch[];
  users: AdminUserProfile[];
  codes: AdminRedeemCode[];
}

type TimeRange = '7D' | '30D' | 'ALL';

const GAME_LABELS: Record<AdminPcMatch['game_type'], string> = {
  'teen-patti': 'Teen Patti',
  poker: 'Poker',
  blackjack: 'Blackjack',
  bluff: 'Bluff',
};

export function HouseAnalytics({ matches, users, codes }: HouseAnalyticsProps) {
  const [range, setRange] = useState<TimeRange>('ALL');

  const filteredMatches = useMemo(() => {
    if (range === 'ALL') return matches;
    const days = range === '7D' ? 7 : 30;
    const cutoff = Date.now() - days * 24 * 60 * 60 * 1000;
    return matches.filter((m) => new Date(m.created_at).getTime() >= cutoff);
  }, [matches, range]);

  const userMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const u of users) {
      map.set(u.id, u.display_name || u.email || u.id.slice(0, 8));
    }
    return map;
  }, [users]);

  const totalNetPnL = filteredMatches.reduce((s, m) => s + m.house_net_pnl, 0);
  const totalWagerVolume = filteredMatches.reduce((s, m) => s + m.player_wager, 0);
  const houseEdgePct =
    totalWagerVolume > 0 ? (totalNetPnL / totalWagerVolume) * 100 : 0;

  const userHoldings = users.reduce((s, u) => s + u.wallet_balance, 0);
  const nowMs = Date.now();
  const unredeemedCodes = codes
    .filter(
      (c) =>
        c.is_active &&
        c.uses_count < c.max_uses &&
        (!c.expires_at || new Date(c.expires_at).getTime() > nowMs)
    )
    .reduce((s, c) => s + c.amount * (c.max_uses - c.uses_count), 0);
  const totalLiability = userHoldings + unredeemedCodes;

  // Cumulative P&L series (chronological)
  const cumulativeSeries = useMemo(() => {
    const chronological = [...filteredMatches].reverse();
    let running = 0;
    return chronological.map((m, idx) => {
      running += m.house_net_pnl;
      return { idx, value: running };
    });
  }, [filteredMatches]);

  // P&L by Game
  const pnlByGame = useMemo(() => {
    const totals: Record<AdminPcMatch['game_type'], number> = {
      'teen-patti': 0,
      poker: 0,
      blackjack: 0,
      bluff: 0,
    };
    for (const m of filteredMatches) {
      totals[m.game_type] += m.house_net_pnl;
    }
    const maxAbs = Math.max(1, ...Object.values(totals).map((v) => Math.abs(v)));
    return (Object.keys(totals) as AdminPcMatch['game_type'][]).map((key) => ({
      key,
      label: GAME_LABELS[key],
      value: totals[key],
      pct: (Math.abs(totals[key]) / maxAbs) * 100,
    }));
  }, [filteredMatches]);

  // SVG path for Cumulative P&L
  const svgPoints = useMemo(() => {
    if (cumulativeSeries.length === 0) return '';
    const values = cumulativeSeries.map((p) => p.value);
    const min = Math.min(0, ...values);
    const max = Math.max(0, ...values);
    const span = Math.max(1, max - min);
    return cumulativeSeries
      .map((p, i) => {
        const x =
          cumulativeSeries.length === 1
            ? 50
            : (i / (cumulativeSeries.length - 1)) * 100;
        const y = 90 - ((p.value - min) / span) * 80;
        return `${x.toFixed(2)},${y.toFixed(2)}`;
      })
      .join(' ');
  }, [cumulativeSeries]);

  return (
    <div className="space-y-6">
      {/* Top KPI Bento Row */}
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="bento-card p-4">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-text-secondary">
              Total House Net P&amp;L
            </span>
            <div className="rounded-md bg-[#1A241E] p-1.5 text-emerald-money">
              <TrendingUp className="h-3.5 w-3.5" />
            </div>
          </div>
          <div
            className={`font-money mt-1.5 text-xl font-bold ${
              totalNetPnL >= 0 ? 'text-emerald-money' : 'text-crimson-danger'
            }`}
          >
            {totalNetPnL >= 0 ? '+' : '-'}₹{Math.abs(totalNetPnL).toFixed(2)}
          </div>
        </div>

        <div className="bento-card p-4">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-text-secondary">
              Total Wager Volume
            </span>
            <div className="rounded-md bg-[#1A241E] p-1.5 text-amber-turn">
              <Coins className="h-3.5 w-3.5" />
            </div>
          </div>
          <div className="font-money mt-1.5 text-xl font-bold text-text-primary">
            ₹{totalWagerVolume.toFixed(2)}
          </div>
        </div>

        <div className="bento-card p-4">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-text-secondary">
              House Edge
            </span>
            <div className="rounded-md bg-[#1A241E] p-1.5 text-slate-info">
              <Percent className="h-3.5 w-3.5" />
            </div>
          </div>
          <div className="font-money mt-1.5 text-xl font-bold text-slate-info">
            {houseEdgePct.toFixed(2)}%
          </div>
        </div>

        <div className="bento-card p-4">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-text-secondary">
              Voucher &amp; Wallet Liability
            </span>
            <div className="rounded-md bg-[#1A241E] p-1.5 text-amber-turn">
              <Wallet className="h-3.5 w-3.5" />
            </div>
          </div>
          <div className="font-money mt-1.5 text-xl font-bold text-amber-turn">
            ₹{totalLiability.toFixed(2)}
          </div>
        </div>
      </section>

      {/* Charts Row */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <section className="bento-card space-y-3 p-4 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-semibold text-text-primary">
              Cumulative House Profit &amp; Loss
            </h3>
            <div className="flex gap-1">
              {(['7D', '30D', 'ALL'] as TimeRange[]).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRange(r)}
                  className={`rounded-md px-2 py-1 text-[10px] font-semibold ${
                    range === r
                      ? 'bg-surface-active text-emerald-money'
                      : 'bg-canvas text-text-secondary'
                  }`}
                >
                  {r === 'ALL' ? 'All Time' : r}
                </button>
              ))}
            </div>
          </div>

          {cumulativeSeries.length === 0 ? (
            <div className="flex h-40 items-center justify-center text-xs text-text-secondary">
              No PC matches recorded in this range.
            </div>
          ) : (
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="h-40 w-full">
              <polyline
                fill="none"
                stroke={totalNetPnL >= 0 ? '#22C55E' : '#EF4444'}
                strokeWidth="2"
                points={svgPoints}
              />
            </svg>
          )}
        </section>

        <section className="bento-card space-y-3 p-4 lg:col-span-5">
          <div className="flex items-center gap-2">
            <BarChart3 className="h-4 w-4 text-emerald-money" />
            <h3 className="text-xs font-semibold text-text-primary">P&amp;L by Game</h3>
          </div>
          <div className="space-y-2.5">
            {pnlByGame.map((g) => (
              <div key={g.key} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-text-secondary">{g.label}</span>
                  <span
                    className={`font-money font-semibold ${
                      g.value >= 0 ? 'text-emerald-money' : 'text-crimson-danger'
                    }`}
                  >
                    {g.value >= 0 ? '+' : '-'}₹{Math.abs(g.value).toFixed(2)}
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-canvas">
                  <div
                    className={`h-full rounded-full ${
                      g.value >= 0 ? 'bg-emerald-money' : 'bg-crimson-danger'
                    }`}
                    style={{ width: `${Math.max(4, g.pct)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Live House Match Feed */}
      <section className="bento-card space-y-3 p-4">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-text-secondary">
          Recent 25 House Matches
        </h3>
        {filteredMatches.length === 0 ? (
          <div className="py-6 text-center text-xs text-text-secondary">
            No 1v1 House matches played yet.
          </div>
        ) : (
          <div className="space-y-2">
            {filteredMatches.slice(0, 25).map((m) => (
              <div
                key={m.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-surface-border bg-canvas px-3.5 py-2.5 text-xs"
              >
                <div className="min-w-0">
                  <div className="font-semibold text-text-primary">
                    {userMap.get(m.user_id) ?? 'Player'} • {GAME_LABELS[m.game_type]}
                  </div>
                  <div className="text-[10px] text-text-muted">
                    {new Date(m.created_at).toLocaleString()} • Wager ₹{m.player_wager}
                  </div>
                </div>
                <div
                  className={`font-money font-bold ${
                    m.house_net_pnl >= 0 ? 'text-emerald-money' : 'text-crimson-danger'
                  }`}
                >
                  {m.house_net_pnl >= 0 ? '+' : '-'}₹{Math.abs(m.house_net_pnl).toFixed(2)}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
