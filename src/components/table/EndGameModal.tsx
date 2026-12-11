import { useEffect } from 'react';
import { AlertTriangle, LogOut, X } from 'lucide-react';
import type { GameSession } from '../../types/game';

interface EndGameModalProps {
  isOpen: boolean;
  session: GameSession;
  onCancel: () => void;
  onConfirmEnd: () => void;
}

export function EndGameModal({
  isOpen,
  session,
  onCancel,
  onConfirmEnd,
}: EndGameModalProps) {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onCancel();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onCancel]);

  if (!isOpen) return null;

  const unsettledAmount =
    session.engineMode === 'pot'
      ? session.pot
      : session.players.reduce((sum, p) => sum + p.currentRoundBet, 0);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs">
      <div className="fixed inset-0" onClick={onCancel} aria-hidden="true" />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Confirm End Game"
        className="bento-card relative z-10 w-full max-w-md space-y-4 p-5 shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-surface-border pb-3">
          <div className="flex items-center gap-2">
            <div className="rounded-lg bg-crimson-danger/15 p-1.5 text-crimson-danger">
              <LogOut className="h-4 w-4" />
            </div>
            <h2 className="text-base font-bold text-text-primary">End Game &amp; Settle?</h2>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Close modal"
            className="rounded-lg border border-surface-border bg-canvas p-1.5 text-text-secondary hover:text-text-primary"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="text-sm leading-relaxed text-text-secondary">
          Ending the session locks all balances and calculates the final leaderboard and minimum-transfer <strong className="text-text-primary">Who Pays Whom</strong> settlement.
        </p>

        {unsettledAmount > 0 && (
          <div className="flex items-start gap-2.5 rounded-xl border border-amber-turn/40 bg-amber-turn/10 p-3 text-xs leading-relaxed text-amber-turn">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              Round #{session.roundNumber} has <strong className="font-money">₹{unsettledAmount}</strong> in unsettled chips. Confirming now will refund this round&apos;s bets back to each player before settling.
            </span>
          </div>
        )}

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg border border-surface-border bg-canvas px-4 py-2.5 text-xs font-semibold text-text-primary hover:border-surface-active-border sm:text-sm"
          >
            Keep Playing
          </button>
          <button
            type="button"
            onClick={onConfirmEnd}
            className="rounded-lg bg-crimson-danger px-4 py-2.5 text-xs font-semibold text-white hover:bg-crimson-danger/90 sm:text-sm"
          >
            Lock &amp; View Settlement
          </button>
        </div>
      </div>
    </div>
  );
}
