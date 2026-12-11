import { useState, type FormEvent } from 'react';
import { ArrowLeft, Minus, Plus, ShieldAlert, Users } from 'lucide-react';
import { GAME_RULES } from '../../data/rulesData';
import type { GameType } from '../../types/game';

export interface TableSetupConfig {
  gameType: GameType;
  playerNames: string[];
  initialDeposit: number;
  minStake: number;
  isPlayerDealer: boolean;
}

interface PlayerSetupFormProps {
  gameType: GameType;
  onBack: () => void;
  onSubmit: (config: TableSetupConfig) => void;
}

export function PlayerSetupForm({ gameType, onBack, onSubmit }: PlayerSetupFormProps) {
  const spec = GAME_RULES[gameType];
  const minPlayers = spec.minPlayers;
  const maxPlayers = spec.maxPlayers;

  const [playerCount, setPlayerCount] = useState<number>(Math.max(minPlayers, 4));
  const [names, setNames] = useState<string[]>(() =>
    Array.from({ length: maxPlayers }, (_, i) => `Player ${i + 1}`)
  );
  const [initialDepositInput, setInitialDepositInput] = useState<string>(
    String(spec.defaultDeposit)
  );
  const [minStakeInput, setMinStakeInput] = useState<string>(String(spec.defaultMinStake));
  const [isPlayerDealer, setIsPlayerDealer] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const parsedDeposit = Number(initialDepositInput);
  const maxAllowedStake =
    Number.isFinite(parsedDeposit) && parsedDeposit > 0 ? Math.floor(parsedDeposit / 5) : 0;

  const handleCountChange = (delta: number) => {
    setPlayerCount((prev) => Math.min(maxPlayers, Math.max(minPlayers, prev + delta)));
    setError(null);
  };

  const handleNameChange = (index: number, value: string) => {
    setNames((prev) => {
      const next = [...prev];
      next[index] = value;
      return next;
    });
    setError(null);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const activeNames = names.slice(0, playerCount).map((n) => n.trim());

    if (activeNames.some((n) => n.length === 0)) {
      setError('Every player must have a non-empty name.');
      return;
    }

    const lower = activeNames.map((n) => n.toLowerCase());
    if (new Set(lower).size !== lower.length) {
      setError('Player names must be unique.');
      return;
    }

    const initialDeposit = Number(initialDepositInput.trim());
    const minStake = Number(minStakeInput.trim());

    if (
      initialDepositInput.trim() === '' ||
      !Number.isInteger(initialDeposit) ||
      initialDeposit <= 0
    ) {
      setError('Initial deposit must be a whole number greater than 0.');
      return;
    }

    if (minStakeInput.trim() === '' || !Number.isInteger(minStake) || minStake <= 0) {
      setError('Minimum stake / boot must be a whole number greater than 0.');
      return;
    }

    const maxStake = Math.floor(initialDeposit / 5);
    if (minStake > maxStake) {
      setError(
        `Minimum stake (₹${minStake}) cannot exceed 20% of the initial deposit (max ₹${maxStake}).`
      );
      return;
    }

    onSubmit({
      gameType,
      playerNames: activeNames,
      initialDeposit,
      minStake,
      isPlayerDealer: gameType === 'blackjack' ? isPlayerDealer : false,
    });
  };

  const isHouse = spec.engineMode === 'house';

  return (
    <main className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
      <button
        type="button"
        onClick={onBack}
        className="mb-5 inline-flex items-center gap-1.5 text-sm font-medium text-text-secondary transition-colors hover:text-text-primary"
      >
        <ArrowLeft className="h-4 w-4" />
        <span>Back to Lobby</span>
      </button>

      <form noValidate onSubmit={handleSubmit} className="bento-card space-y-6 p-5 sm:p-6">
        <div className="flex items-start justify-between gap-3 border-b border-surface-border pb-4">
          <div>
            <h1 className="text-xl font-bold text-text-primary">{spec.title} — Table Setup</h1>
            <p className="text-xs text-text-secondary">
              Configure {minPlayers}–{maxPlayers} players, equal buy-in, and starting stake.
            </p>
          </div>
          <span
            className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
              isHouse
                ? 'border-slate-info/40 bg-slate-info/10 text-slate-info'
                : 'border-surface-active-border/50 bg-surface-active text-emerald-money'
            }`}
          >
            {spec.engineLabel}
          </span>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-surface-border bg-canvas p-4">
          <div className="flex items-center gap-2.5">
            <div className="rounded-lg bg-[#1A241E] p-2 text-emerald-money">
              <Users className="h-4 w-4" />
            </div>
            <div>
              <div className="text-sm font-semibold text-text-primary">Player Count</div>
              <div className="text-xs text-text-secondary">
                Allowed: {minPlayers} to {maxPlayers}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => handleCountChange(-1)}
              disabled={playerCount <= minPlayers}
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-surface-border bg-surface text-text-primary transition-colors hover:border-surface-active-border disabled:opacity-40"
              aria-label="Decrease player count"
            >
              <Minus className="h-4 w-4" />
            </button>
            <span className="font-money w-8 text-center text-lg font-bold text-text-primary">
              {playerCount}
            </span>
            <button
              type="button"
              onClick={() => handleCountChange(1)}
              disabled={playerCount >= maxPlayers}
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-surface-border bg-surface text-text-primary transition-colors hover:border-surface-active-border disabled:opacity-40"
              aria-label="Increase player count"
            >
              <Plus className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-text-secondary">
              Uniform Initial Deposit (₹)
            </span>
            <input
              type="number"
              min={5}
              step={1}
              value={initialDepositInput}
              onChange={(e) => {
                setInitialDepositInput(e.target.value);
                setError(null);
              }}
              className="font-money w-full rounded-lg border border-surface-border bg-canvas px-3.5 py-2.5 text-sm font-semibold text-emerald-money outline-none focus:border-surface-active-border"
            />
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-text-secondary">
              Minimum Stake / Boot (₹) — max ₹{maxAllowedStake}
            </span>
            <input
              type="number"
              min={1}
              step={1}
              value={minStakeInput}
              onChange={(e) => {
                setMinStakeInput(e.target.value);
                setError(null);
              }}
              className="font-money w-full rounded-lg border border-surface-border bg-canvas px-3.5 py-2.5 text-sm font-semibold text-amber-turn outline-none focus:border-surface-active-border"
            />
          </label>
        </div>

        {gameType === 'blackjack' && (
          <div className="rounded-xl border border-surface-border bg-canvas p-4">
            <div className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-text-secondary">
              Blackjack Dealer Mode
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setIsPlayerDealer(false)}
                className={`rounded-lg border px-3.5 py-2.5 text-left text-xs transition-colors ${
                  !isPlayerDealer
                    ? 'border-surface-active-border bg-surface-active text-text-primary'
                    : 'border-surface-border bg-surface text-text-secondary'
                }`}
              >
                <div className="font-semibold">Infinite House Bank</div>
                <div className="mt-0.5 text-[11px] opacity-80">
                  House tracks net P&amp;L independently
                </div>
              </button>
              <button
                type="button"
                onClick={() => setIsPlayerDealer(true)}
                className={`rounded-lg border px-3.5 py-2.5 text-left text-xs transition-colors ${
                  isPlayerDealer
                    ? 'border-surface-active-border bg-surface-active text-text-primary'
                    : 'border-surface-border bg-surface text-text-secondary'
                }`}
              >
                <div className="font-semibold">Assigned Player Dealer</div>
                <div className="mt-0.5 text-[11px] opacity-80">
                  Player 1 acts as the House bank
                </div>
              </button>
            </div>
          </div>
        )}

        <div className="space-y-2.5">
          <div className="text-xs font-semibold uppercase tracking-wider text-text-secondary">
            Player Names ({playerCount})
          </div>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {Array.from({ length: playerCount }, (_, idx) => (
              <input
                key={idx}
                type="text"
                value={names[idx]}
                onChange={(e) => handleNameChange(idx, e.target.value)}
                placeholder={`Player ${idx + 1}`}
                className="w-full rounded-lg border border-surface-border bg-canvas px-3.5 py-2 text-sm text-text-primary placeholder-text-muted outline-none focus:border-surface-active-border"
              />
            ))}
          </div>
        </div>

        {error && (
          <div className="flex items-center gap-2 rounded-lg border border-crimson-danger/40 bg-crimson-danger/10 px-3.5 py-2.5 text-xs font-medium text-crimson-danger">
            <ShieldAlert className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <button
          type="submit"
          className="w-full rounded-lg bg-emerald-primary px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-emerald-hover"
        >
          Launch {spec.title} Table
        </button>
      </form>
    </main>
  );
}
