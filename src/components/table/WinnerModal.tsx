import { useEffect, useState } from 'react';
import { Award, Check, X } from 'lucide-react';
import type { BlackjackOutcome, HouseAction } from '../../engines/houseEngine';
import { computeSidePots, type PotAction } from '../../engines/potEngine';
import type { GameSession } from '../../types/game';

interface WinnerModalProps {
  isOpen: boolean;
  session: GameSession;
  onClose: () => void;
  onDispatchPot: (action: PotAction) => void;
  onDispatchHouse: (action: HouseAction) => void;
}

const BJ_OUTCOMES: { value: BlackjackOutcome; label: string; color: string }[] = [
  { value: 'win', label: 'Win (1:1)', color: 'border-surface-active-border bg-surface-active text-emerald-money' },
  { value: 'blackjack', label: 'BJ (3:2)', color: 'border-amber-turn bg-amber-turn/15 text-amber-turn' },
  { value: 'push', label: 'Push', color: 'border-slate-info bg-slate-info/15 text-slate-info' },
  { value: 'lose', label: 'Lose / Bust', color: 'border-crimson-danger bg-crimson-danger/15 text-crimson-danger' },
];

export function WinnerModal({
  isOpen,
  session,
  onClose,
  onDispatchPot,
  onDispatchHouse,
}: WinnerModalProps) {
  const [selectedWinners, setSelectedWinners] = useState<string[]>([]);
  const [sidePotWinners, setSidePotWinners] = useState<Record<number, string[]>>({});
  const [bjOutcomes, setBjOutcomes] = useState<Record<string, BlackjackOutcome>>({});

  useEffect(() => {
    setSelectedWinners([]);
    setSidePotWinners({});
    setBjOutcomes({});
  }, [isOpen, session.id, session.roundNumber]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  // Blackjack Outcome Resolver
  if (session.engineMode === 'house') {
    const activeBettors = session.players.filter(
      (p) => !p.isDealer && p.currentRoundBet > 0
    );

    const resolutionHands = activeBettors.flatMap((p) =>
      p.splitHands && p.splitHands.length > 0
        ? p.splitHands.map((h) => ({ id: h.id, name: h.name, bet: h.bet }))
        : [{ id: p.id, name: p.name, bet: p.currentRoundBet }]
    );

    const handleResolve = () => {
      const outcomes: Record<string, BlackjackOutcome> = {};
      for (const h of resolutionHands) {
        outcomes[h.id] = bjOutcomes[h.id] ?? 'win';
      }
      onDispatchHouse({ type: 'RESOLVE_HAND', outcomes });
      onClose();
    };

    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs">
        <div className="fixed inset-0" onClick={onClose} aria-hidden="true" />
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Resolve Blackjack Hand"
          className="bento-card relative z-10 w-full max-w-lg space-y-4 p-5 shadow-2xl"
        >
          <div className="flex items-center justify-between border-b border-surface-border pb-3">
            <div className="flex items-center gap-2">
              <Award className="h-5 w-5 text-emerald-money" />
              <h2 className="text-base font-bold text-text-primary">
                Resolve Blackjack Round #{session.roundNumber}
              </h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close modal"
              className="rounded-lg border border-surface-border bg-canvas p-1.5 text-text-secondary hover:text-text-primary"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="max-h-80 space-y-3 overflow-y-auto pr-1">
            {resolutionHands.map((h) => {
              const current = bjOutcomes[h.id] ?? 'win';
              return (
                <div
                  key={h.id}
                  className="rounded-xl border border-surface-border bg-canvas p-3"
                >
                  <div className="mb-2 flex items-center justify-between text-xs">
                    <span className="font-semibold text-text-primary">{h.name}</span>
                    <span className="font-money text-amber-turn">Bet: ₹{h.bet}</span>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                    {BJ_OUTCOMES.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() =>
                          setBjOutcomes((prev) => ({ ...prev, [h.id]: opt.value }))
                        }
                        className={`rounded-lg border px-2 py-1.5 text-[11px] font-semibold transition-colors ${
                          current === opt.value
                            ? opt.color
                            : 'border-surface-border bg-surface text-text-secondary hover:text-text-primary'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>

          <button
            type="button"
            onClick={handleResolve}
            className="w-full rounded-lg bg-emerald-primary px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-hover"
          >
            Confirm Payouts
          </button>
        </div>
      </div>
    );
  }

  // Pot Game Winner Resolver
  const eligiblePlayers = session.players.filter(
    (p) => p.status !== 'folded' && p.status !== 'bust'
  );
  const eligibleIdSet = new Set(eligiblePlayers.map((p) => p.id));
  const cleanSelectedWinners = selectedWinners.filter((id) => eligibleIdSet.has(id));

  const sidePots = session.gameType === 'poker' ? computeSidePots(session.players) : [];
  const hasMultiplePots = sidePots.length > 1;

  const toggleWinner = (id: string) => {
    setSelectedWinners((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const toggleSidePotWinner = (potIdx: number, id: string) => {
    setSidePotWinners((prev) => {
      const current = prev[potIdx] ?? [];
      const next = current.includes(id)
        ? current.filter((x) => x !== id)
        : [...current, id];
      return { ...prev, [potIdx]: next };
    });
  };

  const handleConfirmPot = () => {
    if (hasMultiplePots) {
      const awards = sidePots.map((sp, idx) => ({
        potAmount: sp.amount,
        winnerIds: (sidePotWinners[idx] ?? []).filter((id) =>
          sp.eligibleWinnerIds.includes(id)
        ),
      }));
      if (awards.some((a) => a.winnerIds.length === 0)) return;
      onDispatchPot({ type: 'AWARD_SIDE_POTS', awards });
      onClose();
      return;
    }

    if (cleanSelectedWinners.length === 0) return;
    onDispatchPot({ type: 'AWARD_POT', winnerIds: cleanSelectedWinners });
    onClose();
  };

  const canConfirm = hasMultiplePots
    ? sidePots.every(
        (sp, idx) =>
          (sidePotWinners[idx] ?? []).filter((id) => sp.eligibleWinnerIds.includes(id))
            .length > 0
      )
    : cleanSelectedWinners.length > 0;

  const confirmLabel = hasMultiplePots
    ? `Award ₹${session.pot} & Next Round`
    : `Award ₹${session.pot} to Winner${cleanSelectedWinners.length > 1 ? 's' : ''} & Next Round`;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs">
      <div className="fixed inset-0" onClick={onClose} aria-hidden="true" />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Award Pot"
        className="bento-card relative z-10 w-full max-w-md space-y-4 p-5 shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-surface-border pb-3">
          <div className="flex items-center gap-2">
            <Award className="h-5 w-5 text-emerald-money" />
            <h2 className="text-base font-bold text-text-primary">
              End Round #{session.roundNumber} — <span className="font-money text-emerald-money">₹{session.pot}</span>
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg border border-surface-border bg-canvas p-1.5 text-text-secondary hover:text-text-primary"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {hasMultiplePots ? (
          <div className="max-h-80 space-y-3 overflow-y-auto pr-1">
            {sidePots.map((sp, idx) => (
              <div key={idx} className="rounded-xl border border-surface-border bg-canvas p-3">
                <div className="mb-2 flex items-center justify-between text-xs">
                  <span className="font-semibold text-text-primary">
                    {idx === 0 ? 'Main Pot' : `Side Pot ${idx}`}
                  </span>
                  <span className="font-money font-bold text-emerald-money">₹{sp.amount}</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {sp.eligibleWinnerIds.map((pid) => {
                    const player = session.players.find((p) => p.id === pid);
                    const isPicked = (sidePotWinners[idx] ?? []).includes(pid);
                    return (
                      <button
                        key={pid}
                        type="button"
                        onClick={() => toggleSidePotWinner(idx, pid)}
                        className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold ${
                          isPicked
                            ? 'border-surface-active-border bg-surface-active text-emerald-money'
                            : 'border-surface-border bg-surface text-text-secondary'
                        }`}
                      >
                        {isPicked && <Check className="h-3 w-3" />}
                        <span>{player?.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="space-y-2">
            <p className="text-xs text-text-secondary">
              Select the round winner (select multiple players for a split pot):
            </p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {eligiblePlayers.map((p) => {
                const isPicked = cleanSelectedWinners.includes(p.id);
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => toggleWinner(p.id)}
                    className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-left text-xs font-semibold transition-colors ${
                      isPicked
                        ? 'border-surface-active-border bg-surface-active text-emerald-money'
                        : 'border-surface-border bg-canvas text-text-primary hover:border-surface-active-border/50'
                    }`}
                  >
                    <span>{p.name}</span>
                    {isPicked && <Check className="h-4 w-4" />}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <button
          type="button"
          disabled={!canConfirm}
          onClick={handleConfirmPot}
          className="w-full rounded-lg bg-emerald-primary px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-emerald-hover disabled:cursor-not-allowed disabled:opacity-40"
        >
          {confirmLabel}
        </button>
      </div>
    </div>
  );
}
