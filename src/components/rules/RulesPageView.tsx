import { useState } from 'react';
import { BookOpen, Layers, Play, Trophy, Users } from 'lucide-react';
import { GAME_LIST, GAME_RULES } from '../../data/rulesData';
import type { GameType } from '../../types/game';

interface RulesPageViewProps {
  onStartGame: (game: GameType) => void;
}

export function RulesPageView({ onStartGame }: RulesPageViewProps) {
  const [activeGame, setActiveGame] = useState<GameType>('teen-patti');
  const spec = GAME_RULES[activeGame];

  return (
    <main className="mx-auto w-full max-w-6xl space-y-4 px-4 py-5 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-text-primary">
            Official Rules
          </h1>
          <p className="text-xs text-text-secondary">
            Hand rankings, card values, and betting flow for all supported card games
          </p>
        </div>

        <button
          type="button"
          onClick={() => onStartGame(activeGame)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-primary px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-emerald-hover"
        >
          <Play className="h-3.5 w-3.5 fill-current" />
          <span>Play {spec.title}</span>
        </button>
      </div>

      {/* Game Tabs */}
      <div className="flex gap-1.5 overflow-x-auto pb-0.5">
        {GAME_LIST.map((game) => {
          const isSelected = game.id === activeGame;
          return (
            <button
              key={game.id}
              type="button"
              onClick={() => setActiveGame(game.id)}
              className={`shrink-0 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                isSelected
                  ? 'border-surface-active-border bg-surface-active text-emerald-money'
                  : 'border-surface-border bg-surface text-text-secondary hover:text-text-primary'
              }`}
            >
              {game.title}
            </button>
          );
        })}
      </div>

      {/* Overview Bento */}
      <div className="bento-card p-4">
        <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <BookOpen className="h-4 w-4 text-emerald-money" />
            <h2 className="text-sm font-bold text-text-primary">{spec.title}</h2>
          </div>
          <span className="inline-flex items-center gap-1 rounded-full border border-surface-border bg-[#1A241E] px-2.5 py-0.5 text-[10px] font-medium text-text-secondary">
            <Users className="h-3 w-3 text-emerald-money" />
            {spec.playerRange}
          </span>
        </div>
        <p className="text-xs leading-relaxed text-text-secondary">{spec.objective}</p>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Hand Rankings / Outcomes */}
        <section className="space-y-2.5 lg:col-span-7">
          {spec.cardValues && spec.cardValues.length > 0 && (
            <div className="mb-4 space-y-2">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-text-secondary">
                <Layers className="h-3.5 w-3.5 text-emerald-money" />
                <span>Card Values</span>
              </div>
              <div className="bento-card divide-y divide-surface-border">
                {spec.cardValues.map((cv) => (
                  <div
                    key={cv.label}
                    className="flex items-center justify-between gap-3 px-3.5 py-2 text-xs"
                  >
                    <span className="font-semibold text-text-primary">{cv.label}</span>
                    <span className="font-money text-amber-turn">{cv.value}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-text-secondary">
            <Trophy className="h-3.5 w-3.5 text-amber-turn" />
            <span>{spec.rankingsHeading ?? 'Hand Rankings (Highest to Lowest)'}</span>
          </div>
          <div className="space-y-2">
            {spec.handRankings.map((item) => (
              <div key={item.rank} className="bento-card p-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-money flex h-5 w-5 items-center justify-center rounded bg-surface-active text-[11px] font-bold text-emerald-money">
                      {item.rank}
                    </span>
                    <span className="text-xs font-semibold text-text-primary">
                      {item.name}
                    </span>
                  </div>
                  <span className="font-money rounded border border-surface-border bg-canvas px-2 py-0.5 text-[11px] text-amber-turn">
                    {item.example}
                  </span>
                </div>
                <p className="mt-1.5 text-[11px] leading-relaxed text-text-secondary">
                  {item.description}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Betting Flow & Special Moves */}
        <section className="space-y-4 lg:col-span-5">
          <div className="space-y-2.5">
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-text-secondary">
              Betting &amp; Table Flow
            </h3>
            <div className="bento-card space-y-2.5 p-3.5">
              {spec.bettingFlow.map((step, index) => (
                <div
                  key={step}
                  className="flex items-start gap-2 text-[11px] leading-relaxed text-text-secondary"
                >
                  <span className="font-money mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[#1A241E] text-[10px] font-semibold text-emerald-money">
                    {index + 1}
                  </span>
                  <span>{step}</span>
                </div>
              ))}
            </div>
          </div>

          {spec.specialMoves && spec.specialMoves.length > 0 && (
            <div className="space-y-2.5">
              <h3 className="text-[11px] font-semibold uppercase tracking-wider text-text-secondary">
                Special Player Actions
              </h3>
              <div className="space-y-2">
                {spec.specialMoves.map((move) => (
                  <div key={move.name} className="bento-card p-3">
                    <div className="text-xs font-semibold text-amber-turn">{move.name}</div>
                    <p className="mt-1 text-[11px] leading-relaxed text-text-secondary">
                      {move.summary}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
