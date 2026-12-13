import { useEffect, useState } from 'react';
import {
  ArrowRight,
  Award,
  Check,
  Coins,
  Eye,
  Flame,
  Gavel,
  Play,
  ShieldAlert,
  TrendingUp,
  XCircle,
} from 'lucide-react';
import type { HouseAction } from '../../engines/houseEngine';
import type { PotAction } from '../../engines/potEngine';
import type { GameSession, Player } from '../../types/game';

interface ActionDockProps {
  session: GameSession;
  selectedMultiplier: number;
  onDispatchPot: (action: PotAction) => void;
  onDispatchHouse: (action: HouseAction) => void;
  onOpenWinnerModal: () => void;
}

function buildDefaultBjBets(session: GameSession): Record<string, string> {
  const next: Record<string, string> = {};
  for (const p of session.players) {
    if (!p.isDealer && p.status !== 'bust') {
      next[p.id] = String(Math.min(p.balance, session.minStake));
    }
  }
  return next;
}

function isActionableStatus(status: Player['status']): boolean {
  return status !== 'folded' && status !== 'bust' && status !== 'all-in';
}

export function ActionDock({
  session,
  selectedMultiplier,
  onDispatchPot,
  onDispatchHouse,
  onOpenWinnerModal,
}: ActionDockProps) {
  const [bjBets, setBjBets] = useState<Record<string, string>>(() =>
    buildDefaultBjBets(session)
  );
  const [selectedBjPlayerId, setSelectedBjPlayerId] = useState<string>(() => {
    const first = session.players.find((p) => !p.isDealer && p.status !== 'bust');
    return first?.id ?? '';
  });
  const [pokerRaiseInput, setPokerRaiseInput] = useState<string>(() =>
    String(session.highestRoundBet + session.minStake)
  );

  useEffect(() => {
    setBjBets(buildDefaultBjBets(session));
    const first = session.players.find((p) => !p.isDealer && p.status !== 'bust');
    setSelectedBjPlayerId(first?.id ?? '');
  }, [session.id, session.roundNumber]);

  useEffect(() => {
    if (session.gameType !== 'poker') return;
    const active = session.players[session.activePlayerIndex];
    const minTarget = session.highestRoundBet + session.minStake;
    const maxTarget = active ? active.currentRoundBet + active.balance : minTarget;
    setPokerRaiseInput(String(Math.min(maxTarget, minTarget)));
  }, [
    session.gameType,
    session.roundNumber,
    session.street,
    session.highestRoundBet,
    session.activePlayerIndex,
    session.minStake,
  ]);

  if (session.isEnded) return null;

  // Blackjack House Engine Dock
  if (session.engineMode === 'house') {
    const bettors = session.players.filter((p) => !p.isDealer && p.status !== 'bust');
    const hasPlacedBets = session.players.some((p) => !p.isDealer && p.currentRoundBet > 0);
    const activeBettors = session.players.filter((p) => !p.isDealer && p.currentRoundBet > 0);

    let bjValidationError: string | null = null;
    const parsedBets: Record<string, number> = {};
    let totalWagered = 0;

    for (const p of bettors) {
      const raw = (bjBets[p.id] ?? '').trim();
      const val = raw === '' ? 0 : Number(raw);
      if (!Number.isInteger(val) || val < 0) {
        bjValidationError = `${p.name}'s bet must be a whole number.`;
        break;
      }
      if (val > p.balance) {
        bjValidationError = `${p.name}'s bet (₹${val}) exceeds their balance (₹${p.balance}).`;
        break;
      }
      if (val > 0 && val < session.minStake && p.balance >= session.minStake) {
        bjValidationError = `${p.name}'s bet must be ₹0 (sit out) or at least ₹${session.minStake}.`;
        break;
      }
      parsedBets[p.id] = val;
      totalWagered += val;
    }

    if (!bjValidationError && !hasPlacedBets && totalWagered === 0) {
      bjValidationError = 'At least one player must place a bet to deal.';
    }

    const handlePlaceAllBets = () => {
      if (bjValidationError) return;
      onDispatchHouse({ type: 'PLACE_BETS', bets: parsedBets });
    };

    const selectedSetupPlayer =
      bettors.find((p) => p.id === selectedBjPlayerId) ?? bettors[0];

    const handleQuickAddBet = (addAmount: number | 'all-in') => {
      if (!selectedSetupPlayer) return;
      const pid = selectedSetupPlayer.id;
      const currentVal = Number((bjBets[pid] ?? '').trim() || '0');
      const nextVal =
        addAmount === 'all-in'
          ? selectedSetupPlayer.balance
          : Math.min(selectedSetupPlayer.balance, currentVal + addAmount);
      setBjBets((prev) => ({ ...prev, [pid]: String(nextVal) }));
    };

    const selectableHands = activeBettors.flatMap((p) =>
      p.splitHands && p.splitHands.length > 0
        ? p.splitHands.map((h) => ({
            handId: h.id,
            handName: h.name,
            handBet: h.bet,
            parent: p,
            isSplitHand: true,
          }))
        : [
            {
              handId: p.id,
              handName: p.name,
              handBet: p.currentRoundBet,
              parent: p,
              isSplitHand: false,
            },
          ]
    );

    const selectedHand =
      selectableHands.find((h) => h.handId === selectedBjPlayerId) ?? selectableHands[0];
    const selectedLockedPlayer = selectedHand?.parent;
    const selectedInsCost = selectedLockedPlayer
      ? Math.floor(selectedLockedPlayer.currentRoundBet / 2)
      : 0;
    const selectedHasIns = (selectedLockedPlayer?.insuranceBet ?? 0) > 0;

    return (
      <div className="sticky bottom-0 z-20 border-t border-surface-border bg-canvas/95 backdrop-blur-md">
        <div className="mx-auto max-w-6xl space-y-3 px-4 py-3.5 sm:px-6">
          {!hasPlacedBets ? (
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-text-secondary">
                  Round #{session.roundNumber} — Lock Player Wagers
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const next: Record<string, string> = {};
                    for (const p of bettors) {
                      next[p.id] = String(Math.min(p.balance, session.minStake * selectedMultiplier));
                    }
                    setBjBets(next);
                  }}
                  className="font-money rounded-md border border-surface-border bg-surface px-2.5 py-1 text-[11px] font-semibold text-amber-turn hover:border-amber-turn/50"
                >
                  Set All to ₹{session.minStake * selectedMultiplier} (+{selectedMultiplier}x)
                </button>
              </div>

              {/* Quick-add chip bar for the selected player */}
              {selectedSetupPlayer && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-surface-border bg-surface px-3 py-2">
                  <div className="text-xs text-text-secondary">
                    Quick Add for{' '}
                    <span className="font-semibold text-amber-turn">
                      {selectedSetupPlayer.name}
                    </span>
                    <span className="ml-1.5 text-[11px] text-text-muted">
                      (Max ₹{selectedSetupPlayer.balance})
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {[100, 500, 1000].map((amt) => (
                      <button
                        key={amt}
                        type="button"
                        onClick={() => handleQuickAddBet(amt)}
                        className="font-money rounded-lg border border-surface-border bg-canvas px-2.5 py-1 text-[11px] font-semibold text-emerald-money transition-colors hover:border-surface-active-border hover:bg-surface-active"
                      >
                        +₹{amt}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => handleQuickAddBet('all-in')}
                      className="rounded-lg border border-slate-info/40 bg-slate-info/10 px-2.5 py-1 text-[11px] font-semibold text-slate-info transition-colors hover:bg-slate-info/20"
                    >
                      All-In
                    </button>
                  </div>
                </div>
              )}

              <div className="grid max-h-44 grid-cols-2 gap-2 overflow-y-auto sm:max-h-none sm:grid-cols-4">
                {bettors.map((p) => {
                  const isSelected = selectedSetupPlayer?.id === p.id;
                  return (
                    <div
                      key={p.id}
                      onClick={() => setSelectedBjPlayerId(p.id)}
                      className={`flex cursor-pointer items-center justify-between gap-2 rounded-xl border px-3 py-2 transition-colors ${
                        isSelected
                          ? 'border-amber-turn/60 bg-surface-active'
                          : 'border-surface-border bg-surface hover:border-surface-active-border/50'
                      }`}
                    >
                      <span className="truncate text-xs font-medium text-text-primary">
                        {p.name}
                      </span>
                      <div className="flex items-center gap-1 rounded-lg border border-surface-border bg-canvas px-2 py-1 focus-within:border-surface-active-border">
                        <span className="font-money text-xs text-text-secondary">₹</span>
                        <input
                          type="text"
                          inputMode="numeric"
                          value={bjBets[p.id] ?? ''}
                          onFocus={() => setSelectedBjPlayerId(p.id)}
                          onChange={(e) =>
                            setBjBets((prev) => ({
                              ...prev,
                              [p.id]: e.target.value.replace(/[^0-9]/g, ''),
                            }))
                          }
                          className="font-money w-16 bg-transparent text-right text-xs font-semibold text-emerald-money outline-none"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              {bjValidationError && (
                <div className="flex items-center gap-2 rounded-lg border border-crimson-danger/40 bg-crimson-danger/10 px-3 py-2 text-xs font-medium text-crimson-danger">
                  <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
                  <span>{bjValidationError}</span>
                </div>
              )}

              <button
                type="button"
                disabled={bjValidationError !== null}
                onClick={handlePlaceAllBets}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-primary px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-emerald-hover disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Coins className="h-4 w-4" />
                <span>Lock Bets &amp; Deal Hand</span>
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {/* Player / Hand Selector Row + Resolve Hand */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="mr-1 text-[11px] font-medium text-text-secondary">
                    Select Hand:
                  </span>
                  {selectableHands.map((h) => {
                    const isPicked = selectedHand?.handId === h.handId;
                    return (
                      <button
                        key={h.handId}
                        type="button"
                        onClick={() => setSelectedBjPlayerId(h.handId)}
                        className={`rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors ${
                          isPicked
                            ? 'border-amber-turn bg-amber-turn/15 text-amber-turn'
                            : 'border-surface-border bg-surface text-text-secondary hover:text-text-primary'
                        }`}
                      >
                        {h.handName}{' '}
                        <span className="font-money opacity-85">
                          (₹{h.handBet})
                        </span>
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={onOpenWinnerModal}
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-primary px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-emerald-hover sm:text-sm"
                >
                  <Gavel className="h-4 w-4" />
                  <span>Resolve Hand</span>
                </button>
              </div>

              {/* Selected Hand Info & 3 General Actions */}
              {selectedHand && selectedLockedPlayer && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-surface-border bg-surface px-3.5 py-2.5">
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                    <span className="font-semibold text-text-primary">
                      {selectedHand.handName}
                    </span>
                    <span className="text-text-secondary">
                      Bet:{' '}
                      <span className="font-money font-semibold text-amber-turn">
                        ₹{selectedHand.handBet}
                      </span>
                    </span>
                    <span className="text-text-secondary">
                      Stack:{' '}
                      <span className="font-money font-semibold text-emerald-money">
                        ₹{selectedLockedPlayer.balance}
                      </span>
                    </span>
                    {selectedHasIns && (
                      <span className="text-text-secondary">
                        Insured:{' '}
                        <span className="font-money font-semibold text-slate-info">
                          ₹{selectedLockedPlayer.insuranceBet}
                        </span>
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      disabled={selectedLockedPlayer.balance < selectedHand.handBet}
                      onClick={() =>
                        onDispatchHouse({
                          type: 'DOUBLE_DOWN',
                          playerId: selectedHand.handId,
                        })
                      }
                      className="rounded-lg border border-amber-turn/40 bg-amber-turn/10 px-3 py-1.5 text-xs font-semibold text-amber-turn transition-colors hover:bg-amber-turn/20 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      Double 2x (+₹{selectedHand.handBet})
                    </button>
                    <button
                      type="button"
                      disabled={
                        (selectedLockedPlayer.splitHands?.length ?? 1) >= 4 ||
                        selectedLockedPlayer.balance < selectedHand.handBet
                      }
                      onClick={() =>
                        onDispatchHouse({
                          type: 'SPLIT_PAIR',
                          playerId: selectedHand.handId,
                        })
                      }
                      className="rounded-lg border border-slate-info/40 bg-slate-info/10 px-3 py-1.5 text-xs font-semibold text-slate-info transition-colors hover:bg-slate-info/20 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      {(selectedLockedPlayer.splitHands?.length ?? 1) >= 4
                        ? 'Max Splits (4)'
                        : `Split (+₹${selectedHand.handBet})`}
                    </button>
                    <button
                      type="button"
                      disabled={
                        selectedHasIns ||
                        selectedInsCost <= 0 ||
                        selectedLockedPlayer.balance < selectedInsCost
                      }
                      onClick={() =>
                        onDispatchHouse({
                          type: 'PLACE_INSURANCE',
                          playerId: selectedLockedPlayer.id,
                        })
                      }
                      className="rounded-lg border border-surface-active-border/50 bg-surface-active px-3 py-1.5 text-xs font-semibold text-emerald-money transition-colors hover:bg-emerald-primary hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      {selectedHasIns
                        ? `Insured ₹${selectedLockedPlayer.insuranceBet}`
                        : `Insure (₹${selectedInsCost})`}
                    </button>
                  </div>
                </div>
              )}

              {session.players.some((p) => (p.insuranceBet ?? 0) > 0) && (
                <div className="flex flex-wrap items-center gap-2 border-t border-surface-border pt-2">
                  <span className="text-[11px] font-medium text-text-secondary">
                    Resolve Insurance (2:1):
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      onDispatchHouse({ type: 'RESOLVE_INSURANCE', dealerHasBlackjack: true })
                    }
                    className="rounded-lg border border-emerald-money/40 bg-surface-active px-2.5 py-1 text-[11px] font-semibold text-emerald-money hover:bg-emerald-primary hover:text-white"
                  >
                    Dealer Has BJ (Pay 2:1)
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onDispatchHouse({ type: 'RESOLVE_INSURANCE', dealerHasBlackjack: false })
                    }
                    className="rounded-lg border border-crimson-danger/40 bg-crimson-danger/10 px-2.5 py-1 text-[11px] font-semibold text-crimson-danger hover:bg-crimson-danger/20"
                  >
                    No Dealer BJ (Collect)
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    );
  }

  // Pot Engine Dock (Teen Patti, Poker, Bluff)
  const fundedCount = session.players.filter((p) => p.balance > 0).length;
  const activePlayer = session.players[session.activePlayerIndex];

  if (session.pot === 0) {
    return (
      <div className="sticky bottom-0 z-20 border-t border-surface-border bg-canvas/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="text-xs text-text-secondary">
            {fundedCount < 2
              ? 'Fewer than 2 funded players remain. End Game to view final settlement.'
              : `Ready for Round #${session.roundNumber}. Collect ${
                  session.gameType === 'poker'
                    ? `SB ₹${Math.floor(session.minStake / 2)} / BB ₹${session.minStake}`
                    : `Boot / Ante ₹${session.minStake}`
                } to begin.`}
          </div>
          <button
            type="button"
            disabled={fundedCount < 2}
            onClick={() => onDispatchPot({ type: 'START_ROUND' })}
            className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-primary px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-emerald-hover disabled:cursor-not-allowed disabled:opacity-40 sm:w-auto"
          >
            <Play className="h-4 w-4 fill-current" />
            <span>Start Round #{session.roundNumber}</span>
          </button>
        </div>
      </div>
    );
  }

  const nonFoldedPlayers = session.players.filter(
    (p) => p.status !== 'folded' && p.status !== 'bust'
  );

  // Sole remaining non-folded player wins immediately
  if (nonFoldedPlayers.length === 1) {
    const soleWinner = nonFoldedPlayers[0];
    return (
      <div className="sticky bottom-0 z-20 border-t border-surface-border bg-canvas/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="text-xs text-text-secondary">
            All opponents folded. <span className="font-semibold text-emerald-money">{soleWinner.name}</span> wins the pot.
          </div>
          <button
            type="button"
            onClick={() => onDispatchPot({ type: 'AWARD_POT', winnerIds: [soleWinner.id] })}
            className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-primary px-5 py-3 text-sm font-semibold text-white hover:bg-emerald-hover sm:w-auto"
          >
            <Award className="h-4 w-4" />
            <span>Award ₹{session.pot} to {soleWinner.name}</span>
          </button>
        </div>
      </div>
    );
  }

  // Bluff dock: any non-bust player can incur a false challenge penalty
  if (session.gameType === 'bluff') {
    return (
      <div className="sticky bottom-0 z-20 border-t border-surface-border bg-canvas/95 backdrop-blur-md">
        <div className="mx-auto max-w-6xl space-y-2.5 px-4 py-3 sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-medium text-text-secondary">
              Tap a player to apply False Challenge Penalty (+₹{session.minStake} to pot):
            </span>
            <button
              type="button"
              onClick={onOpenWinnerModal}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-primary px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-hover"
            >
              <Award className="h-3.5 w-3.5" />
              <span>Award Pot (₹{session.pot})</span>
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {nonFoldedPlayers.map((p) => (
              <button
                key={p.id}
                type="button"
                disabled={p.balance === 0}
                onClick={() =>
                  onDispatchPot({ type: 'FALSE_CHALLENGE_PENALTY', challengerId: p.id })
                }
                className="inline-flex items-center gap-1.5 rounded-lg border border-amber-turn/40 bg-amber-turn/10 px-3 py-2 text-xs font-semibold text-amber-turn hover:bg-amber-turn/20 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ShieldAlert className="h-3.5 w-3.5" />
                <span>{p.name}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // All remaining players are All-In (no actionable seats left)
  const anyActionable = nonFoldedPlayers.some((p) => isActionableStatus(p.status));
  if (!anyActionable || !activePlayer || !isActionableStatus(activePlayer.status)) {
    return (
      <div className="sticky bottom-0 z-20 border-t border-surface-border bg-canvas/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="text-xs text-text-secondary">
            All remaining players are <span className="font-semibold text-slate-info">All-In</span>. Advance street or award the pot.
          </div>
          <div className="flex items-center gap-2">
            {session.gameType === 'poker' && session.street !== 'river' && (
              <button
                type="button"
                onClick={() => onDispatchPot({ type: 'NEXT_STREET' })}
                className="inline-flex items-center gap-1.5 rounded-lg border border-surface-border bg-surface px-4 py-2.5 text-xs font-semibold text-text-primary hover:border-surface-active-border"
              >
                <span>Next Street</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={onOpenWinnerModal}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-primary px-4 py-2.5 text-xs font-semibold text-white hover:bg-emerald-hover"
            >
              <Award className="h-4 w-4" />
              <span>Award Pot (₹{session.pot})</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Teen Patti Side-Show eligibility
  const n = session.players.length;
  let prevNonFoldedIdx = -1;
  for (let step = 1; step < n; step++) {
    const idx = (session.activePlayerIndex - step + n) % n;
    const p = session.players[idx];
    if (p.status !== 'folded' && p.status !== 'bust') {
      prevNonFoldedIdx = idx;
      break;
    }
  }
  const canSideShow =
    session.gameType === 'teen-patti' &&
    activePlayer.status === 'seen' &&
    nonFoldedPlayers.length >= 3 &&
    prevNonFoldedIdx !== -1 &&
    session.players[prevNonFoldedIdx].status === 'seen';

  const canShow =
    session.gameType === 'teen-patti' && nonFoldedPlayers.length === 2;

  const pokerCallAmount = Math.max(0, session.highestRoundBet - activePlayer.currentRoundBet);
  const minPokerRaiseTarget = session.highestRoundBet + session.minStake;
  const maxPokerRaiseTarget = activePlayer.currentRoundBet + activePlayer.balance;
  const parsedRaiseTarget = Number(pokerRaiseInput.trim() || '0');
  const isCustomRaiseValid =
    Number.isInteger(parsedRaiseTarget) &&
    parsedRaiseTarget > session.highestRoundBet &&
    parsedRaiseTarget <= maxPokerRaiseTarget &&
    (parsedRaiseTarget >= minPokerRaiseTarget || parsedRaiseTarget === maxPokerRaiseTarget);

  return (
    <div className="sticky bottom-0 z-20 border-t border-surface-border bg-canvas/95 backdrop-blur-md">
      <div className="mx-auto max-w-6xl space-y-2.5 px-4 py-3 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2">
            <span className="text-text-secondary">Active Turn:</span>
            <span className="rounded-md border border-amber-turn/40 bg-amber-turn/15 px-2 py-0.5 font-semibold text-amber-turn">
              {activePlayer.name}
            </span>
          </div>

          <button
            type="button"
            onClick={onOpenWinnerModal}
            className="inline-flex items-center gap-1.5 rounded-lg border border-surface-active-border bg-surface-active px-3.5 py-1.5 text-xs font-semibold text-emerald-money transition-colors hover:bg-emerald-primary hover:text-white"
          >
            <Award className="h-3.5 w-3.5" />
            <span>End Round &amp; Pick Winner (₹{session.pot})</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {session.gameType === 'teen-patti' && (
            <>
              {activePlayer.status === 'blind' && (
                <button
                  type="button"
                  onClick={() =>
                    onDispatchPot({ type: 'TOGGLE_SEEN', playerId: activePlayer.id })
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg border border-amber-turn/40 bg-amber-turn/10 px-3.5 py-2.5 text-xs font-semibold text-amber-turn hover:bg-amber-turn/20"
                >
                  <Eye className="h-3.5 w-3.5" />
                  <span>See Cards</span>
                </button>
              )}

              <button
                type="button"
                onClick={() =>
                  onDispatchPot({ type: 'TEEN_PATTI_CALL', playerId: activePlayer.id })
                }
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-primary px-4 py-2.5 text-xs font-semibold text-white hover:bg-emerald-hover"
              >
                <Check className="h-3.5 w-3.5" />
                <span>
                  {activePlayer.status === 'seen'
                    ? `Chaal ₹${2 * session.currentStake}`
                    : `Blind ₹${session.currentStake}`}
                </span>
              </button>

              <button
                type="button"
                onClick={() =>
                  onDispatchPot({ type: 'TEEN_PATTI_RAISE', playerId: activePlayer.id })
                }
                className="inline-flex items-center gap-1.5 rounded-lg border border-surface-active-border bg-surface-active px-3.5 py-2.5 text-xs font-semibold text-emerald-money hover:bg-emerald-primary hover:text-white"
              >
                <TrendingUp className="h-3.5 w-3.5" />
                <span>
                  Raise 2x (₹
                  {activePlayer.status === 'seen'
                    ? 4 * session.currentStake
                    : 2 * session.currentStake}
                  )
                </span>
              </button>

              {canSideShow && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      onDispatchPot({
                        type: 'SIDE_SHOW',
                        requesterId: activePlayer.id,
                        loserId: session.players[prevNonFoldedIdx].id,
                      })
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-info/40 bg-slate-info/10 px-3 py-2.5 text-xs font-semibold text-slate-info hover:bg-slate-info/20"
                  >
                    <Flame className="h-3.5 w-3.5" />
                    <span>Side-Show: {session.players[prevNonFoldedIdx].name} Loses</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onDispatchPot({
                        type: 'SIDE_SHOW',
                        requesterId: activePlayer.id,
                        loserId: activePlayer.id,
                      })
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-info/40 bg-slate-info/10 px-3 py-2.5 text-xs font-semibold text-slate-info hover:bg-slate-info/20"
                  >
                    <Flame className="h-3.5 w-3.5" />
                    <span>Side-Show: {activePlayer.name} Loses/Ties</span>
                  </button>
                </>
              )}

              {canShow && (
                <button
                  type="button"
                  onClick={() => {
                    onDispatchPot({ type: 'SHOW', playerId: activePlayer.id });
                    onOpenWinnerModal();
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-amber-turn/50 bg-amber-turn/15 px-3.5 py-2.5 text-xs font-semibold text-amber-turn hover:bg-amber-turn/25"
                >
                  <Award className="h-3.5 w-3.5" />
                  <span>
                    Show (₹
                    {activePlayer.status === 'seen'
                      ? 2 * session.currentStake
                      : session.currentStake}
                    )
                  </span>
                </button>
              )}

              <button
                type="button"
                onClick={() => onDispatchPot({ type: 'FOLD', playerId: activePlayer.id })}
                className="inline-flex items-center gap-1.5 rounded-lg border border-crimson-danger/40 bg-crimson-danger/10 px-3.5 py-2.5 text-xs font-semibold text-crimson-danger hover:bg-crimson-danger/20"
              >
                <XCircle className="h-3.5 w-3.5" />
                <span>Fold</span>
              </button>
            </>
          )}

          {session.gameType === 'poker' && (
            <div className="flex w-full flex-col gap-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-text-secondary">
                <span>
                  Street: <strong className="text-text-primary uppercase">{session.street ?? 'pre-flop'}</strong>
                  {' • '}
                  Your Bet: <strong className="font-money text-text-primary">₹{activePlayer.currentRoundBet}</strong>
                  {' • '}
                  Table High: <strong className="font-money text-amber-turn">₹{session.highestRoundBet}</strong>
                </span>
                {nonFoldedPlayers
                  .filter((p) => isActionableStatus(p.status))
                  .every((p) => p.currentRoundBet === session.highestRoundBet) && (
                  <span className="font-semibold text-emerald-money">
                    All bets matched — ready for {session.street === 'river' ? 'End Round' : 'Next Street'}
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {pokerCallAmount === 0 ? (
                  <button
                    type="button"
                    onClick={() =>
                      onDispatchPot({ type: 'POKER_CHECK', playerId: activePlayer.id })
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-primary px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-hover"
                  >
                    <Check className="h-3.5 w-3.5" />
                    <span>Check</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() =>
                      onDispatchPot({ type: 'POKER_CALL', playerId: activePlayer.id })
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-primary px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-hover"
                  >
                    <Check className="h-3.5 w-3.5" />
                    <span>Call ₹{Math.min(pokerCallAmount, activePlayer.balance)}</span>
                  </button>
                )}

                {/* Custom Raise Input + Button */}
                <div className="flex items-center gap-1.5 rounded-lg border border-surface-border bg-surface p-1">
                  <span className="pl-2 text-[11px] font-medium text-text-secondary">
                    Raise to ₹
                  </span>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={pokerRaiseInput}
                    onChange={(e) =>
                      setPokerRaiseInput(e.target.value.replace(/[^0-9]/g, ''))
                    }
                    className="font-money w-16 rounded border border-surface-border bg-canvas px-2 py-1 text-right text-xs font-semibold text-amber-turn outline-none focus:border-surface-active-border"
                  />
                  <button
                    type="button"
                    disabled={!isCustomRaiseValid}
                    onClick={() =>
                      onDispatchPot({
                        type: 'POKER_RAISE',
                        playerId: activePlayer.id,
                        targetBet: parsedRaiseTarget,
                      })
                    }
                    className="inline-flex items-center gap-1 rounded-md bg-surface-active px-3 py-1.5 text-xs font-semibold text-emerald-money transition-colors hover:bg-emerald-primary hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <TrendingUp className="h-3.5 w-3.5" />
                    <span>Raise</span>
                  </button>
                </div>

                {/* Quick Raise Increment Chips */}
                <div className="flex flex-wrap items-center gap-1">
                  <button
                    type="button"
                    onClick={() =>
                      setPokerRaiseInput(
                        String(Math.min(maxPokerRaiseTarget, minPokerRaiseTarget))
                      )
                    }
                    className="font-money rounded-md border border-surface-border bg-surface px-2 py-1.5 text-[11px] font-semibold text-text-secondary hover:border-surface-active-border hover:text-text-primary"
                  >
                    Min
                  </button>
                  {[100, 500, 1000].map((inc) => (
                    <button
                      key={inc}
                      type="button"
                      onClick={() => {
                        const base = Math.max(parsedRaiseTarget, session.highestRoundBet);
                        setPokerRaiseInput(
                          String(Math.min(maxPokerRaiseTarget, base + inc))
                        );
                      }}
                      className="font-money rounded-md border border-surface-border bg-surface px-2 py-1.5 text-[11px] font-semibold text-emerald-money hover:border-surface-active-border hover:bg-surface-active"
                    >
                      +₹{inc}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() =>
                    onDispatchPot({ type: 'POKER_ALL_IN', playerId: activePlayer.id })
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-info/40 bg-slate-info/10 px-3 py-2 text-xs font-semibold text-slate-info hover:bg-slate-info/20"
                >
                  <Flame className="h-3.5 w-3.5" />
                  <span>All-In (₹{activePlayer.balance})</span>
                </button>

                <button
                  type="button"
                  onClick={() => onDispatchPot({ type: 'FOLD', playerId: activePlayer.id })}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-crimson-danger/40 bg-crimson-danger/10 px-3 py-2 text-xs font-semibold text-crimson-danger hover:bg-crimson-danger/20"
                >
                  <XCircle className="h-3.5 w-3.5" />
                  <span>Fold</span>
                </button>

                {session.street !== 'river' && (
                  <button
                    type="button"
                    onClick={() => onDispatchPot({ type: 'NEXT_STREET' })}
                    className="ml-auto inline-flex items-center gap-1.5 rounded-lg border border-surface-border bg-surface px-3 py-2 text-xs font-semibold text-text-primary hover:border-surface-active-border"
                  >
                    <span>Next Street</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              {!isCustomRaiseValid && pokerRaiseInput !== '' && (
                <div className="text-[11px] text-amber-turn">
                  Minimum raise is <span className="font-money font-semibold">₹{Math.min(maxPokerRaiseTarget, minPokerRaiseTarget)}</span> (max <span className="font-money font-semibold">₹{maxPokerRaiseTarget}</span>).
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
