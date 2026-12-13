import { AlertTriangle, BookOpen, CheckCircle2, LogOut, Plus, Spade, Undo2, Wallet } from 'lucide-react';

interface TableHeaderProps {
  onOpenRules: () => void;
  onOpenWallet?: () => void;
  walletBalance?: number | null;
  onLogoClick?: () => void;
  showTableControls?: boolean;
  roundNumber?: number;
  isBalanced?: boolean;
  canUndo?: boolean;
  onUndo?: () => void;
  onEndGame?: () => void;
}

export function TableHeader({
  onOpenRules,
  onOpenWallet,
  walletBalance = null,
  onLogoClick,
  showTableControls = false,
  roundNumber = 1,
  isBalanced = true,
  canUndo = false,
  onUndo,
  onEndGame,
}: TableHeaderProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-surface-border bg-canvas/95 backdrop-blur-md">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onLogoClick}
            disabled={!onLogoClick}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-surface-active-border/60 bg-surface-active text-emerald-money shadow-sm transition-opacity hover:opacity-85 disabled:cursor-default disabled:hover:opacity-100"
            aria-label="Go to Dashboard"
          >
            <Spade className="h-5 w-5 fill-current" />
          </button>
          <div>
            <span className="text-lg font-bold tracking-tight text-text-primary">ChipStack</span>
            {showTableControls && (
              <div className="flex items-center gap-2 text-xs text-text-secondary">
                <span className="font-money whitespace-nowrap font-semibold text-text-primary">
                  Round #{roundNumber}
                </span>
                <span
                  className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-medium ${
                    isBalanced
                      ? 'border border-surface-active-border/50 bg-surface-active text-emerald-money'
                      : 'border border-crimson-danger/40 bg-crimson-danger/15 text-crimson-danger'
                  }`}
                >
                  {isBalanced ? (
                    <CheckCircle2 className="h-3 w-3" />
                  ) : (
                    <AlertTriangle className="h-3 w-3" />
                  )}
                  {isBalanced ? 'Balanced' : 'Drift'}
                </span>
              </div>
            )}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {onOpenWallet && (
            <button
              type="button"
              onClick={onOpenWallet}
              className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-surface-active-border/50 bg-surface-active px-2.5 py-2 text-xs font-semibold text-emerald-money transition-colors hover:bg-emerald-primary hover:text-white"
            >
              <Wallet className="h-3.5 w-3.5" />
              {walletBalance !== null ? (
                <>
                  <span className="font-money">₹{walletBalance.toFixed(2)}</span>
                  <Plus className="h-3 w-3" />
                </>
              ) : (
                <span>Wallet</span>
              )}
            </button>
          )}

          <button
            type="button"
            onClick={onOpenRules}
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-surface-border bg-surface px-3 py-2 text-xs font-medium text-text-primary transition-colors hover:border-surface-active-border hover:bg-surface-active sm:text-sm"
          >
            <BookOpen className="h-4 w-4 text-emerald-money" />
            <span>Rules</span>
          </button>

          {showTableControls && (
            <>
              <button
                type="button"
                onClick={onUndo}
                disabled={!canUndo}
                className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-surface-border bg-surface px-3 py-2 text-xs font-medium text-text-primary transition-colors hover:border-amber-turn/60 hover:bg-surface-active disabled:cursor-not-allowed disabled:opacity-40 sm:text-sm"
              >
                <Undo2 className="h-4 w-4 text-amber-turn" />
                <span className="hidden sm:inline">Undo</span>
              </button>

              <button
                type="button"
                onClick={onEndGame}
                className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-crimson-danger/40 bg-crimson-danger/10 px-3 py-2 text-xs font-semibold text-crimson-danger transition-colors hover:bg-crimson-danger/20 sm:text-sm"
              >
                <LogOut className="h-4 w-4" />
                <span>End Game</span>
              </button>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
