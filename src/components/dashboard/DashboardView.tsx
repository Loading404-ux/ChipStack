import {
  ArrowRight,
  BookOpen,
  Calculator,
  CheckCircle2,
  Coins,
  Crown,
  Gamepad2,
  Plus,
  ShieldCheck,
  Spade,
  Trophy,
  Undo2,
  Users,
} from 'lucide-react';
import { GAME_LIST } from '../../data/rulesData';
import type { GameType } from '../../types/game';
import type { NavTab } from '../layout/SidebarNav';

interface DashboardViewProps {
  onNavigate: (tab: NavTab) => void;
  onQuickStartGame: (game: GameType) => void;
}

export function DashboardView({
  onNavigate,
  onQuickStartGame,
}: DashboardViewProps) {
  return (
    <main className="mx-auto w-full max-w-6xl space-y-4 px-4 py-5 sm:px-6">
      {/* Top Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-text-primary">
            Dashboard
          </h1>
          <p className="text-xs text-text-secondary">
            Overview of your card night tables, chip ledgers, and rules
          </p>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('games')}
          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-primary px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-emerald-hover"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>New Table</span>
        </button>
      </div>

      {/* 4-Card KPI Strip */}
      <section aria-label="Overview Metrics" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="bento-card p-3.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-text-secondary">Available Games</span>
            <div className="rounded-md bg-[#1A241E] p-1.5 text-emerald-money">
              <Gamepad2 className="h-3.5 w-3.5" />
            </div>
          </div>
          <div className="font-money mt-1.5 text-lg font-bold text-text-primary">
            {GAME_LIST.length}
          </div>
        </div>

        <div className="bento-card p-3.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-text-secondary">Max Seats / Table</span>
            <div className="rounded-md bg-[#1A241E] p-1.5 text-text-secondary">
              <Users className="h-3.5 w-3.5" />
            </div>
          </div>
          <div className="font-money mt-1.5 text-lg font-bold text-text-primary">10</div>
        </div>

        <div className="bento-card p-3.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-text-secondary">Active Table</span>
            <div className="rounded-md bg-[#1A241E] p-1.5 text-amber-turn">
              <Trophy className="h-3.5 w-3.5" />
            </div>
          </div>
          <div className="mt-1.5 text-lg font-bold text-amber-turn">None</div>
        </div>

        <div className="bento-card p-3.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-text-secondary">Zero-Sum Ledger</span>
            <div className="rounded-md bg-[#1A241E] p-1.5 text-text-secondary">
              <Spade className="h-3.5 w-3.5" />
            </div>
          </div>
          <div className="font-money mt-1.5 text-lg font-bold text-emerald-money">100%</div>
        </div>
      </section>

      {/* Financial / Engine Summary */}
      <section aria-label="Engine Summary" className="space-y-2.5">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-text-primary">
          <Coins className="h-3.5 w-3.5 text-amber-turn" />
          <span>Ledger &amp; Engine Summary</span>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <div className="bento-card flex flex-col justify-between p-3.5">
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-text-secondary">
              <Calculator className="h-3.5 w-3.5" />
              <span>Pot Games Engine</span>
            </div>
            <div className="font-money mt-1.5 text-lg font-bold text-text-primary">3 Games</div>
            <div className="mt-2.5 space-y-1 border-t border-surface-border pt-2 text-[11px] text-text-secondary">
              <div className="flex justify-between">
                <span>Teen Patti (2x Blind/Seen):</span>
                <span className="font-money text-emerald-money">₹20 min</span>
              </div>
              <div className="flex justify-between">
                <span>Poker &amp; Bluff (Side Pots):</span>
                <span className="font-money text-text-primary">₹40 / ₹20</span>
              </div>
            </div>
          </div>

          <div className="bento-card flex flex-col justify-between p-3.5">
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-text-secondary">
              <Crown className="h-3.5 w-3.5" />
              <span>House Engine (Blackjack)</span>
            </div>
            <div className="mt-2.5 space-y-1.5 text-[11px]">
              <div className="flex items-center justify-between">
                <span className="text-text-secondary">Natural Blackjack:</span>
                <span className="font-money font-semibold text-emerald-money">3:2 Payout</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-text-secondary">Bank Modes:</span>
                <span className="font-money font-semibold text-slate-info">House / Player</span>
              </div>
            </div>
          </div>

          <div className="bento-card flex flex-col justify-between p-3.5">
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-text-secondary">
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>Zero-Sum Conservation</span>
            </div>
            <div className="font-money mt-1.5 text-lg font-bold text-amber-turn">₹0 Drift</div>
            <div className="mt-2.5 flex items-center justify-between border-t border-surface-border pt-2 text-[11px] text-text-secondary">
              <span>Greedy Settlement:</span>
              <span className="font-semibold text-emerald-money">Min Transfers</span>
            </div>
          </div>
        </div>

        {/* Compact Status Strip */}
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <div className="bento-card flex items-center justify-between px-3.5 py-2.5 text-[11px]">
            <span className="flex items-center gap-1.5 text-text-secondary">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-money" />
              <span>Client-Side Persistence</span>
            </span>
            <span className="font-money font-semibold text-emerald-money">Active</span>
          </div>
          <div className="bento-card flex items-center justify-between px-3.5 py-2.5 text-[11px]">
            <span className="flex items-center gap-1.5 text-text-secondary">
              <Undo2 className="h-3.5 w-3.5 text-amber-turn" />
              <span>Mistake-Proof Undo</span>
            </span>
            <span className="font-money font-semibold text-amber-turn">20 Steps</span>
          </div>
          <div className="bento-card flex items-center justify-between px-3.5 py-2.5 text-[11px]">
            <span className="flex items-center gap-1.5 text-text-secondary">
              <BookOpen className="h-3.5 w-3.5 text-slate-info" />
              <span>Rulebooks Loaded</span>
            </span>
            <span className="font-money font-semibold text-slate-info">4 / 4</span>
          </div>
        </div>
      </section>

      {/* Bottom 2-Column Bento Section */}
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
        <section className="space-y-2 lg:col-span-7">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold text-text-primary">Quick Launch Table</h2>
            <button
              type="button"
              onClick={() => onNavigate('games')}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-money hover:underline"
            >
              <span>View all</span>
              <ArrowRight className="h-3 w-3" />
            </button>
          </div>

          <div className="bento-card flex flex-col items-center justify-center px-5 py-7 text-center">
            <div className="mb-2.5 rounded-lg bg-[#1A241E] p-2.5 text-text-muted">
              <Trophy className="h-5 w-5" />
            </div>
            <div className="text-xs font-semibold text-text-primary">
              No active table running
            </div>
            <p className="mt-1 max-w-sm text-[11px] text-text-secondary">
              Pick Teen Patti, Texas Hold&apos;em Poker, Blackjack, or Bluff to set up players and start tracking chips.
            </p>
            <div className="mt-3.5 flex flex-wrap justify-center gap-2">
              <button
                type="button"
                onClick={() => onQuickStartGame('teen-patti')}
                className="rounded-lg bg-emerald-primary px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-hover"
              >
                Start Teen Patti
              </button>
              <button
                type="button"
                onClick={() => onNavigate('games')}
                className="rounded-lg border border-surface-border bg-canvas px-3.5 py-1.5 text-xs font-semibold text-text-primary transition-colors hover:border-surface-active-border"
              >
                Browse All Games
              </button>
            </div>
          </div>
        </section>

        <section className="space-y-2 lg:col-span-5">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold text-text-primary">Rules &amp; Feedback</h2>
            <button
              type="button"
              onClick={() => onNavigate('rules')}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-money hover:underline"
            >
              <span>Open rulebook</span>
              <ArrowRight className="h-3 w-3" />
            </button>
          </div>

          <div className="bento-card flex flex-col items-center justify-center px-5 py-7 text-center">
            <div className="mb-2.5 rounded-lg bg-[#1A241E] p-2.5 text-amber-turn">
              <Crown className="h-5 w-5" />
            </div>
            <div className="text-xs font-semibold text-text-primary">
              Have a game or feature idea?
            </div>
            <p className="mt-1 text-[11px] text-text-secondary">
              Submit house rules, new card games, or UI improvements via the Suggestion Form.
            </p>
            <button
              type="button"
              onClick={() => onNavigate('suggestions')}
              className="mt-3.5 rounded-lg border border-surface-active-border bg-surface-active px-3.5 py-1.5 text-xs font-semibold text-emerald-money transition-colors hover:bg-emerald-primary hover:text-white"
            >
              Open Suggestion Form
            </button>
          </div>
        </section>
      </div>
    </main>
  );
}
