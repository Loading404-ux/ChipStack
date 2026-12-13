import { useEffect } from 'react';
import { BookOpen, Layers, Trophy, Users, X } from 'lucide-react';
import { GAME_LIST, GAME_RULES } from '../../data/rulesData';
import type { GameType } from '../../types/game';

interface RulesDrawerProps {
  isOpen: boolean;
  activeGame: GameType;
  onSelectGame: (game: GameType) => void;
  onClose: () => void;
}

export function RulesDrawer({
  isOpen,
  activeGame,
  onSelectGame,
  onClose,
}: RulesDrawerProps) {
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

  const spec = GAME_RULES[activeGame];

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/70 backdrop-blur-xs">
      <div
        className="fixed inset-0"
        onClick={onClose}
        aria-hidden="true"
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Game Rules"
        className="relative z-10 flex h-full w-full max-w-lg flex-col border-l border-surface-border bg-canvas shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-surface-border px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="rounded-lg bg-[#1A241E] p-2 text-emerald-money">
              <BookOpen className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-text-primary">Official Rulebook</h2>
              <p className="text-xs text-text-secondary">Verify hand rankings &amp; betting rules</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-surface-border bg-surface p-2 text-text-secondary transition-colors hover:text-text-primary"
            aria-label="Close rules"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex gap-1.5 overflow-x-auto border-b border-surface-border px-5 py-3">
          {GAME_LIST.map((game) => {
            const isSelected = game.id === activeGame;
            return (
              <button
                key={game.id}
                type="button"
                onClick={() => onSelectGame(game.id)}
                className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                  isSelected
                    ? 'border border-surface-active-border bg-surface-active text-emerald-money'
                    : 'border border-surface-border bg-surface text-text-secondary hover:text-text-primary'
                }`}
              >
                {game.title}
              </button>
            );
          })}
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto p-5">
          <div className="bento-card p-4">
            <div className="mb-2 flex items-center justify-between gap-2">
              <span className="text-sm font-semibold text-text-primary">{spec.title}</span>
              <span className="inline-flex items-center gap-1 rounded-full border border-surface-border bg-[#1A241E] px-2.5 py-0.5 text-[11px] font-medium text-text-secondary">
                <Users className="h-3 w-3 text-emerald-money" />
                {spec.playerRange}
              </span>
            </div>
            <p className="text-sm leading-relaxed text-text-secondary">{spec.objective}</p>
          </div>

          {spec.cardValues && spec.cardValues.length > 0 && (
            <section className="space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-text-secondary">
                <Layers className="h-3.5 w-3.5 text-emerald-money" />
                <span>Card Values</span>
              </div>
              <div className="bento-card divide-y divide-surface-border">
                {spec.cardValues.map((cv) => (
                  <div key={cv.label} className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs">
                    <span className="font-semibold text-text-primary">{cv.label}</span>
                    <span className="font-money text-amber-turn">{cv.value}</span>
                  </div>
                ))}
              </div>
            </section>
          )}

          <section className="space-y-2.5">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-text-secondary">
              <Trophy className="h-3.5 w-3.5 text-amber-turn" />
              <span>{spec.rankingsHeading ?? 'Hand Rankings (Highest to Lowest)'}</span>
            </div>
            <div className="space-y-2">
              {spec.handRankings.map((item) => (
                <div key={item.rank} className="bento-card p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-money flex h-5 w-5 items-center justify-center rounded-md bg-surface-active text-xs font-bold text-emerald-money">
                        {item.rank}
                      </span>
                      <span className="text-sm font-semibold text-text-primary">{item.name}</span>
                    </div>
                    <span className="font-money rounded-md border border-surface-border bg-canvas px-2 py-0.5 text-xs text-amber-turn">
                      {item.example}
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-text-secondary">{item.description}</p>
                </div>
              ))}
            </div>
          </section>

          <section className="space-y-2.5">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-text-secondary">
              Betting &amp; Table Flow
            </h3>
            <div className="bento-card space-y-2.5 p-4">
              {spec.bettingFlow.map((step, index) => (
                <div key={step} className="flex items-start gap-2.5 text-xs leading-relaxed text-text-secondary">
                  <span className="font-money mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[#1A241E] text-[10px] font-semibold text-emerald-money">
                    {index + 1}
                  </span>
                  <span>{step}</span>
                </div>
              ))}
            </div>
          </section>

          {spec.specialMoves && spec.specialMoves.length > 0 && (
            <section className="space-y-2.5">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-text-secondary">
                Special Player Actions
              </h3>
              <div className="space-y-2">
                {spec.specialMoves.map((move) => (
                  <div key={move.name} className="bento-card p-3.5">
                    <div className="text-xs font-semibold text-amber-turn">{move.name}</div>
                    <p className="mt-1 text-xs leading-relaxed text-text-secondary">
                      {move.summary}
                    </p>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      </aside>
    </div>
  );
}
