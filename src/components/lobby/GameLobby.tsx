import { useState } from 'react';
import { BookOpen, Bot, Coins, Play, ShieldCheck, Users } from 'lucide-react';
import { GAME_LIST } from '../../data/rulesData';
import type { GameType } from '../../types/game';

interface GameLobbyProps {
  onStartSetup: (game: GameType) => void;
  onStartPcMatch: (game: GameType) => void;
  onOpenRules: (game: GameType) => void;
}

export function GameLobby({
  onStartSetup,
  onStartPcMatch,
  onOpenRules,
}: GameLobbyProps) {
  const [playMode, setPlayMode] = useState<'friends' | 'pc'>('friends');
  return (
    <main className="mx-auto w-full max-w-6xl space-y-4 px-4 py-5 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-text-primary">
            Games
          </h1>
          <p className="text-xs text-text-secondary">
            Select a card game to configure players, buy-ins, and starting stakes
          </p>
        </div>

        <div className="inline-flex items-center gap-1 rounded-xl border border-surface-border bg-surface p-1">
          <button
            type="button"
            onClick={() => setPlayMode('friends')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
              playMode === 'friends'
                ? 'bg-surface-active text-emerald-money'
                : 'text-text-secondary hover:text-text-primary'
            }`}
          >
            <Users className="h-3.5 w-3.5" />
            <span>Friends Table</span>
          </button>
          <button
            type="button"
            onClick={() => setPlayMode('pc')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
              playMode === 'pc'
                ? 'bg-surface-active text-amber-turn'
                : 'text-text-secondary hover:text-text-primary'
            }`}
          >
            <Bot className="h-3.5 w-3.5" />
            <span>PC vs. Player (1v1)</span>
          </button>
        </div>
      </div>

      {playMode === 'pc' && (
        <div className="flex items-center gap-2 rounded-xl border border-amber-turn/30 bg-amber-turn/10 px-3.5 py-2.5 text-xs text-amber-turn">
          <ShieldCheck className="h-4 w-4 shrink-0" />
          <span>
            1v1 House AI Mode: Wagers and payouts settle directly against your signed-in Wallet balance.
          </span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {GAME_LIST.map((game) => {
          const isHouse = game.engineMode === 'house';
          return (
            <section
              key={game.id}
              className="bento-card flex flex-col justify-between p-4 transition-colors hover:border-surface-active-border/70"
            >
              <div>
                <div className="mb-2 flex items-start justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-semibold text-text-primary">{game.title}</h2>
                    <p className="text-[11px] text-text-secondary">{game.subtitle}</p>
                  </div>
                  <span
                    className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                      isHouse
                        ? 'border-slate-info/40 bg-slate-info/10 text-slate-info'
                        : 'border-surface-active-border/50 bg-surface-active text-emerald-money'
                    }`}
                  >
                    {game.engineLabel}
                  </span>
                </div>

                <p className="mb-3 text-xs leading-relaxed text-text-secondary">{game.objective}</p>

                <div className="mb-4 grid grid-cols-2 gap-2">
                  <div className="rounded-lg border border-surface-border bg-canvas px-3 py-2">
                    <div className="flex items-center gap-1.5 text-[10px] text-text-secondary">
                      <Users className="h-3 w-3 text-text-muted" />
                      <span>Players</span>
                    </div>
                    <div className="font-money mt-0.5 text-xs font-semibold text-text-primary">
                      {game.playerRange}
                    </div>
                  </div>
                  <div className="rounded-lg border border-surface-border bg-canvas px-3 py-2">
                    <div className="flex items-center gap-1.5 text-[10px] text-text-secondary">
                      <Coins className="h-3 w-3 text-text-muted" />
                      <span>Default Boot / Stake</span>
                    </div>
                    <div className="font-money mt-0.5 text-xs font-semibold text-emerald-money">
                      ₹{game.defaultMinStake}
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    playMode === 'pc' ? onStartPcMatch(game.id) : onStartSetup(game.id)
                  }
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-emerald-primary px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-emerald-hover"
                >
                  <Play className="h-3.5 w-3.5 fill-current" />
                  <span>{playMode === 'pc' ? 'Play 1v1 vs PC' : 'Start Table'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onOpenRules(game.id)}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-surface-border bg-canvas px-3 py-2 text-xs font-medium text-text-secondary transition-colors hover:border-surface-active-border hover:text-text-primary"
                >
                  <BookOpen className="h-3.5 w-3.5" />
                  <span>Rules</span>
                </button>
              </div>
            </section>
          );
        })}
      </div>
    </main>
  );
}
