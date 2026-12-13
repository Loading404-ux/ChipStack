import { Crown, Eye, EyeOff, Shield, User } from 'lucide-react';
import type { Player } from '../../types/game';

interface PlayerSeatCardProps {
  player: Player;
  isActiveTurn: boolean;
  isDealerSeat: boolean;
}

const STATUS_BADGE: Record<
  Player['status'],
  { label: string; className: string }
> = {
  blind: {
    label: 'BLIND',
    className: 'border-surface-border bg-canvas text-text-secondary',
  },
  seen: {
    label: 'SEEN',
    className: 'border-amber-turn/40 bg-amber-turn/15 text-amber-turn',
  },
  active: {
    label: 'ACTIVE',
    className: 'border-surface-active-border/50 bg-surface-active text-emerald-money',
  },
  folded: {
    label: 'FOLDED',
    className: 'border-crimson-danger/30 bg-crimson-danger/10 text-crimson-danger',
  },
  'all-in': {
    label: 'ALL-IN',
    className: 'border-slate-info/40 bg-slate-info/15 text-slate-info',
  },
  bust: {
    label: 'BUST',
    className: 'border-crimson-danger/40 bg-crimson-danger/15 text-crimson-danger',
  },
};

export function PlayerSeatCard({
  player,
  isActiveTurn,
  isDealerSeat,
}: PlayerSeatCardProps) {
  const badge = STATUS_BADGE[player.status];
  const isDimmed = player.status === 'folded' || player.status === 'bust';

  return (
    <div
      className={`rounded-xl p-4 transition-all ${
        isActiveTurn
          ? 'border-2 border-amber-turn bg-surface-active shadow-lg shadow-amber-turn/10'
          : 'border border-surface-border bg-surface'
      } ${isDimmed ? 'opacity-55' : ''}`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="truncate text-sm font-semibold text-text-primary">
              {player.name}
            </span>
            {(isDealerSeat || player.isDealer) && (
              <span
                title="Dealer"
                className="inline-flex shrink-0 items-center gap-0.5 rounded bg-[#1A241E] px-1.5 py-0.5 text-[10px] font-bold text-amber-turn"
              >
                <Crown className="h-2.5 w-2.5" />
                D
              </span>
            )}
          </div>
          <span
            className={`mt-1.5 inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold tracking-wide ${badge.className}`}
          >
            {player.status === 'seen' && <Eye className="h-2.5 w-2.5" />}
            {player.status === 'blind' && <EyeOff className="h-2.5 w-2.5" />}
            {badge.label}
          </span>
        </div>

        <div className="rounded-lg bg-[#1A241E] p-1.5 text-text-muted">
          {player.isDealer ? (
            <Shield className="h-4 w-4 text-amber-turn" />
          ) : (
            <User className="h-4 w-4" />
          )}
        </div>
      </div>

      <div className="mt-3 border-t border-surface-border pt-2.5">
        <div className="text-[11px] text-text-secondary">
          {player.isDealer ? 'House Bank Role' : 'Current Stack'}
        </div>
        <div
          className={`font-money text-lg font-bold ${
            player.isDealer
              ? 'text-amber-turn'
              : player.balance > 0
                ? 'text-emerald-money'
                : 'text-text-muted'
          }`}
        >
          {player.isDealer ? 'BANKER' : `₹${player.balance}`}
        </div>
        <div className="mt-1 flex items-center justify-between text-[11px] text-text-secondary">
          <span>Round Bet</span>
          <span className="font-money font-semibold text-text-primary">
            ₹{player.currentRoundBet}
          </span>
        </div>
        {player.splitHands && player.splitHands.length > 0 && (
          <div className="mt-1.5 flex flex-wrap gap-1">
            {player.splitHands.map((h) => (
              <span
                key={h.id}
                className="font-money rounded border border-slate-info/40 bg-slate-info/10 px-1.5 py-0.5 text-[10px] font-semibold text-slate-info"
              >
                {h.name}: ₹{h.bet}
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
