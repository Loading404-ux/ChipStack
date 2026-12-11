import { AlertTriangle, Coins, Flame, Layers, PlusCircle, Users } from 'lucide-react';
import type { GameSession } from '../../types/game';

interface PotHeroProps {
  session: GameSession;
  hasLiabilityWarning?: boolean;
  selectedMultiplier: number;
  onSelectMultiplier: (mult: number) => void;
  onDealerRebuy?: (amount: number) => void;
}

export function PotHero({
  session,
  hasLiabilityWarning = false,
  selectedMultiplier,
  onSelectMultiplier,
  onDealerRebuy,
}: PotHeroProps) {
  const isHouse = session.engineMode === 'house';
  const activeCount = session.players.filter(
    (p) => !p.isDealer && p.status !== 'folded' && p.status !== 'bust'
  ).length;

  const activeBetsTotal = session.players.reduce((s, p) => s + p.currentRoundBet, 0);

  const stakeLabel =
    session.gameType === 'teen-patti'
      ? 'Current Blind Stake'
      : session.gameType === 'poker'
        ? 'Highest Round Bet'
        : 'Min Stake / Bet';

  const stakeValue =
    session.gameType === 'teen-patti'
      ? session.currentStake
      : session.gameType === 'poker'
        ? session.highestRoundBet
        : session.minStake;

  const showMultiplierPills =
    session.gameType === 'poker' || session.gameType === 'blackjack';

  const rebuyAmount = session.minStake * 10;

  return (
    <section className="space-y-3">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="bento-card p-4 sm:col-span-1">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-text-secondary">
              {isHouse
                ? session.isPlayerDealer
                  ? 'Player-Dealer Bank'
                  : 'House Net P&L'
                : 'Total Pot'}
            </span>
            <div className="rounded-lg bg-[#1A241E] p-2 text-emerald-money">
              <Coins className="h-4 w-4" />
            </div>
          </div>
          <div
            className={`font-money mt-2 text-2xl font-bold sm:text-3xl ${
              isHouse && session.houseBalance < 0 ? 'text-crimson-danger' : 'text-emerald-money'
            }`}
          >
            {isHouse && session.houseBalance < 0 ? '-' : ''}₹
            {Math.abs(isHouse ? session.houseBalance : session.pot)}
          </div>
          <div className="mt-1 text-[11px] text-text-secondary">
            {isHouse
              ? `Active table bets: ₹${activeBetsTotal}`
              : session.gameType === 'poker' && session.street
                ? `Street: ${session.street.toUpperCase()}`
                : 'Zero-sum pot ledger'}
          </div>
        </div>

        <div className="bento-card p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-text-secondary">{stakeLabel}</span>
            <div className="rounded-lg bg-[#1A241E] p-2 text-amber-turn">
              <Flame className="h-4 w-4" />
            </div>
          </div>
          <div className="font-money mt-2 text-2xl font-bold text-amber-turn sm:text-3xl">
            ₹{stakeValue}
          </div>
          {showMultiplierPills ? (
            <div className="mt-1 flex items-center gap-1.5">
              <span className="text-[11px] text-text-secondary">
                {session.gameType === 'blackjack' ? 'Quick bet:' : 'Quick raise:'}
              </span>
              {[1, 2, 5].map((mult) => (
                <button
                  key={mult}
                  type="button"
                  onClick={() => onSelectMultiplier(mult)}
                  className={`font-money rounded-md border px-2 py-0.5 text-[11px] font-semibold transition-colors ${
                    selectedMultiplier === mult
                      ? 'border-amber-turn bg-amber-turn/15 text-amber-turn'
                      : 'border-surface-border bg-canvas text-text-secondary hover:text-text-primary'
                  }`}
                >
                  +{mult}x
                </button>
              ))}
            </div>
          ) : (
            <div className="mt-1 text-[11px] text-text-secondary">
              {session.gameType === 'teen-patti'
                ? 'Seen rate is 2x blind stake'
                : 'Fixed ante per round'}
            </div>
          )}
        </div>

        <div className="bento-card p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-text-secondary">Active Players</span>
            <div className="rounded-lg bg-[#1A241E] p-2 text-slate-info">
              {session.gameType === 'poker' ? (
                <Layers className="h-4 w-4" />
              ) : (
                <Users className="h-4 w-4" />
              )}
            </div>
          </div>
          <div className="font-money mt-2 text-2xl font-bold text-text-primary sm:text-3xl">
            {activeCount}
            <span className="text-base font-normal text-text-secondary">
              {' '}
              / {session.players.filter((p) => !p.isDealer).length}
            </span>
          </div>
          <div className="mt-1 text-[11px] text-text-secondary">
            Base min stake: <span className="font-money text-text-primary">₹{session.minStake}</span>
          </div>
        </div>
      </div>

      {hasLiabilityWarning && (
        <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-amber-turn/40 bg-amber-turn/10 px-4 py-3 text-xs font-medium text-amber-turn">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>
              Player-Dealer bank (₹{session.houseBalance}) is below maximum potential 3:2 payout liability on active bets.
            </span>
          </div>
          {onDealerRebuy && (
            <button
              type="button"
              onClick={() => onDealerRebuy(rebuyAmount)}
              className="inline-flex items-center gap-1 rounded-lg border border-amber-turn/60 bg-amber-turn/15 px-3 py-1.5 text-xs font-semibold text-amber-turn hover:bg-amber-turn/25"
            >
              <PlusCircle className="h-3.5 w-3.5" />
              <span>Re-buy +₹{rebuyAmount}</span>
            </button>
          )}
        </div>
      )}
    </section>
  );
}
