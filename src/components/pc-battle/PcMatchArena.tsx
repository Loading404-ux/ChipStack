import { useState } from 'react';
import {
  ArrowLeft,
  Award,
  Bot,
  Coins,
  Eye,
  Play,
  ShieldAlert,
  Sparkles,
  User,
} from 'lucide-react';
import { GAME_RULES } from '../../data/rulesData';
import {
  comparePokerHands,
  compareTeenPattiHands,
  createShuffledDeck,
  evaluateBestPokerHand,
  evaluateBlackjackHand,
  formatCard,
  resolveBlackjackVsPc,
  scoreTeenPattiHand,
  type Card,
  type PcMatchOutcome,
} from '../../engines/pcGameEngine';
import { recordPcMatch } from '../../services/pcMatchService';
import type { WalletProfile } from '../../services/walletService';
import type { GameType } from '../../types/game';

interface PcMatchArenaProps {
  gameType: GameType;
  profile: WalletProfile | null;
  onBack: () => void;
  onOpenWallet: () => void;
  onRefreshWallet: () => Promise<void>;
}

const WAGER_PRESETS = [10, 50, 100, 500];

export function PcMatchArena({
  gameType,
  profile,
  onBack,
  onOpenWallet,
  onRefreshWallet,
}: PcMatchArenaProps) {
  const spec = GAME_RULES[gameType];
  const balance = profile?.wallet_balance ?? 0;

  const [wagerInput, setWagerInput] = useState<string>('50');
  const [phase, setPhase] = useState<'betting' | 'playing' | 'settled'>('betting');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Shared card state
  const [deck, setDeck] = useState<Card[]>([]);
  const [playerCards, setPlayerCards] = useState<Card[]>([]);
  const [pcCards, setPcCards] = useState<Card[]>([]);
  const [communityCards, setCommunityCards] = useState<Card[]>([]);
  const [activeWager, setActiveWager] = useState<number>(0);

  // Game-specific state
  const [tpSeen, setTpSeen] = useState<boolean>(false);
  const [pokerStreet, setPokerStreet] = useState<'pre-flop' | 'flop' | 'turn' | 'river'>('pre-flop');
  const [bluffPcClaimIsBluff, setBluffPcClaimIsBluff] = useState<boolean>(false);
  const [bluffClaimText, setBluffClaimText] = useState<string>('');

  // Result state
  const [resultText, setResultText] = useState<string>('');
  const [resultOutcome, setResultOutcome] = useState<PcMatchOutcome | null>(null);
  const [resultPayout, setResultPayout] = useState<number>(0);

  const parsedWager = Number(wagerInput.trim() || '0');
  const canStart =
    Boolean(profile) &&
    !profile?.is_frozen &&
    Number.isFinite(parsedWager) &&
    parsedWager > 0 &&
    parsedWager <= balance;

  const settleRound = async (
    wager: number,
    outcome: PcMatchOutcome,
    payout: number,
    summary: string
  ) => {
    setBusy(true);
    setError(null);
    try {
      await recordPcMatch({ gameType, wager, outcome, payout });
      await onRefreshWallet();
      setResultOutcome(outcome);
      setResultPayout(payout);
      setResultText(summary);
      setPhase('settled');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to settle match.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeal = () => {
    if (!canStart) return;
    setError(null);
    setResultText('');
    setResultOutcome(null);
    setResultPayout(0);

    const freshDeck = createShuffledDeck();
    setActiveWager(parsedWager);

    if (gameType === 'blackjack') {
      const pCards = [freshDeck[0], freshDeck[2]];
      const dCards = [freshDeck[1], freshDeck[3]];
      setPlayerCards(pCards);
      setPcCards(dCards);
      setDeck(freshDeck.slice(4));
      setPhase('playing');

      const pEval = evaluateBlackjackHand(pCards);
      if (pEval.isNaturalBlackjack) {
        const res = resolveBlackjackVsPc(pCards, dCards, parsedWager);
        void settleRound(
          parsedWager,
          res.outcome,
          res.payout,
          res.outcome === 'blackjack_win'
            ? `Natural Blackjack! Won ₹${res.payout}`
            : 'Push (Both Blackjack)'
        );
      }
      return;
    }

    if (gameType === 'teen-patti') {
      setPlayerCards(freshDeck.slice(0, 3));
      setPcCards(freshDeck.slice(3, 6));
      setTpSeen(false);
      setDeck(freshDeck.slice(6));
      setPhase('playing');
      return;
    }

    if (gameType === 'poker') {
      setPlayerCards(freshDeck.slice(0, 2));
      setPcCards(freshDeck.slice(2, 4));
      setCommunityCards(freshDeck.slice(4, 9));
      setPokerStreet('pre-flop');
      setDeck(freshDeck.slice(9));
      setPhase('playing');
      return;
    }

    // Bluff Duel: pick a random declared rank regardless of truth/bluff (no tell)
    const claimRanks = ['Aces', 'Kings', 'Queens', 'Jacks', 'Tens'];
    const declaredRank = claimRanks[Math.floor(Math.random() * claimRanks.length)];
    const isBluff = Math.random() < 0.45;
    setBluffPcClaimIsBluff(isBluff);
    setBluffClaimText(`PC places 2 cards face-down and declares: "Two ${declaredRank}"`);
    setPlayerCards(freshDeck.slice(0, 2));
    setPcCards(freshDeck.slice(2, 4));
    setPhase('playing');
  };

  // Blackjack actions
  const handleBjHit = () => {
    if (deck.length === 0 || busy) return;
    const nextCard = deck[0];
    const nextPlayer = [...playerCards, nextCard];
    setPlayerCards(nextPlayer);
    setDeck(deck.slice(1));

    const evalP = evaluateBlackjackHand(nextPlayer);
    if (evalP.isBust) {
      void settleRound(activeWager, 'pc_win', 0, `Bust (${evalP.total})! House wins.`);
    }
  };

  const handleBjStand = (overridePlayerCards?: Card[], overrideWager?: number) => {
    const pCards = overridePlayerCards ?? playerCards;
    const wager = overrideWager ?? activeWager;
    let dCards = [...pcCards];
    let remainingDeck = [...deck];
    while (evaluateBlackjackHand(dCards).total < 17 && remainingDeck.length > 0) {
      dCards.push(remainingDeck[0]);
      remainingDeck = remainingDeck.slice(1);
    }
    setPcCards(dCards);
    setDeck(remainingDeck);

    const res = resolveBlackjackVsPc(pCards, dCards, wager);
    const pTotal = evaluateBlackjackHand(pCards).total;
    const dTotal = evaluateBlackjackHand(dCards).total;
    const msg =
      res.outcome === 'player_win'
        ? `You win (${pTotal} vs ${dTotal})! Payout ₹${res.payout}`
        : res.outcome === 'push'
          ? `Push (${pTotal} vs ${dTotal}). Bet returned.`
          : `House wins (${dTotal} vs ${pTotal}).`;
    void settleRound(wager, res.outcome, res.payout, msg);
  };

  const handleBjDouble = () => {
    if (deck.length === 0 || balance < activeWager * 2 || busy) return;
    const doubledWager = activeWager * 2;
    setActiveWager(doubledWager);
    const nextCard = deck[0];
    const nextPlayer = [...playerCards, nextCard];
    setPlayerCards(nextPlayer);
    setDeck(deck.slice(1));

    const evalP = evaluateBlackjackHand(nextPlayer);
    if (evalP.isBust) {
      void settleRound(doubledWager, 'pc_win', 0, `Doubled & Bust (${evalP.total})! House wins.`);
    } else {
      handleBjStand(nextPlayer, doubledWager);
    }
  };

  // Teen Patti actions
  const handleTpShowdown = () => {
    const effectiveWager = tpSeen ? Math.min(balance, activeWager * 2) : activeWager;
    const cmp = compareTeenPattiHands(playerCards, pcCards);
    const pScore = scoreTeenPattiHand(playerCards);
    const pcScore = scoreTeenPattiHand(pcCards);
    if (cmp > 0) {
      void settleRound(
        effectiveWager,
        'player_win',
        2 * effectiveWager,
        `You win (${pScore.label} beats ${pcScore.label})! Payout ₹${2 * effectiveWager}`
      );
    } else if (cmp === 0) {
      void settleRound(effectiveWager, 'push', effectiveWager, `Tie (${pScore.label})! Wager returned.`);
    } else {
      void settleRound(
        effectiveWager,
        'pc_win',
        0,
        `PC wins (${pcScore.label} beats ${pScore.label}).`
      );
    }
  };

  // Poker actions
  const handlePokerAdvance = () => {
    if (pokerStreet === 'pre-flop') setPokerStreet('flop');
    else if (pokerStreet === 'flop') setPokerStreet('turn');
    else if (pokerStreet === 'turn') setPokerStreet('river');
    else {
      const cmp = comparePokerHands(
        [...playerCards, ...communityCards],
        [...pcCards, ...communityCards]
      );
      const pBest = evaluateBestPokerHand([...playerCards, ...communityCards]);
      const pcBest = evaluateBestPokerHand([...pcCards, ...communityCards]);
      if (cmp > 0) {
        void settleRound(
          activeWager,
          'player_win',
          2 * activeWager,
          `You win (${pBest.label} beats ${pcBest.label})! Payout ₹${2 * activeWager}`
        );
      } else if (cmp === 0) {
        void settleRound(activeWager, 'push', activeWager, `Split Pot (${pBest.label})!`);
      } else {
        void settleRound(
          activeWager,
          'pc_win',
          0,
          `PC wins (${pcBest.label} beats ${pBest.label}).`
        );
      }
    }
  };

  // Bluff actions
  const handleBluffCall = (calledBluff: boolean) => {
    if (calledBluff) {
      if (bluffPcClaimIsBluff) {
        void settleRound(
          activeWager,
          'player_win',
          2 * activeWager,
          `Caught PC bluffing! You win ₹${2 * activeWager}.`
        );
      } else {
        void settleRound(activeWager, 'pc_win', 0, 'PC was telling the truth! House wins.');
      }
    } else {
    // Pass & Play: compare highest rank in dealt 2-card hands
    const pHigh = Math.max(...playerCards.map((c) => c.rank));
    const pcHigh = Math.max(...pcCards.map((c) => c.rank));
    if (pHigh > pcHigh) {
      void settleRound(
        activeWager,
        'player_win',
        2 * activeWager,
        `Your high card wins! Payout ₹${2 * activeWager}.`
      );
    } else if (pHigh === pcHigh) {
      void settleRound(activeWager, 'push', activeWager, 'Tie! Wager returned.');
    } else {
      void settleRound(activeWager, 'pc_win', 0, 'PC high card wins.');
    }
    }
  };

  const visibleBoardCount =
    pokerStreet === 'pre-flop' ? 0 : pokerStreet === 'flop' ? 3 : pokerStreet === 'turn' ? 4 : 5;

  return (
    <main className="mx-auto w-full max-w-4xl space-y-4 px-4 py-5 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-text-secondary hover:text-text-primary"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to Games</span>
        </button>

        <span className="rounded-full border border-surface-active-border/50 bg-surface-active px-2.5 py-0.5 text-[11px] font-semibold text-emerald-money">
          PC vs. Player (1v1) • {spec.title}
        </span>
      </div>

      {!profile ? (
        <div className="bento-card flex flex-col items-center justify-center space-y-3 p-8 text-center">
          <Coins className="h-8 w-8 text-amber-turn" />
          <div className="text-sm font-semibold text-text-primary">Sign in to play PC vs. Player</div>
          <p className="max-w-sm text-xs text-text-secondary">
            1v1 House matches wager directly from your persistent Wallet balance.
          </p>
          <button
            type="button"
            onClick={onOpenWallet}
            className="rounded-lg bg-emerald-primary px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-hover"
          >
            Open Wallet &amp; Sign In
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Arena Table */}
          <div className="bento-card space-y-5 p-5">
            {/* PC / Dealer Side */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-surface-border pb-4">
              <div className="flex items-center gap-2">
                <div className="rounded-lg bg-[#1A241E] p-2 text-amber-turn">
                  <Bot className="h-4 w-4" />
                </div>
                <div>
                  <div className="text-xs font-semibold text-text-primary">House AI</div>
                  <div className="text-[11px] text-text-secondary">
                    {phase === 'settled'
                      ? gameType === 'blackjack'
                        ? `Total: ${evaluateBlackjackHand(pcCards).total}`
                        : 'Cards Revealed'
                      : 'Waiting'}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                {pcCards.map((c, idx) => {
                  const hideCard =
                    phase === 'playing' &&
                    ((gameType === 'blackjack' && idx === 1) ||
                      gameType === 'teen-patti' ||
                      gameType === 'poker' ||
                      gameType === 'bluff');
                  return (
                    <div
                      key={idx}
                      className="font-money flex h-12 w-10 items-center justify-center rounded-lg border border-surface-border bg-canvas text-xs font-bold text-text-primary"
                    >
                      {hideCard ? '?' : formatCard(c)}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Poker Community Board */}
            {gameType === 'poker' && phase !== 'betting' && (
              <div className="flex flex-col items-center gap-2 py-1">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-text-secondary">
                  Community Board ({pokerStreet})
                </span>
                <div className="flex flex-wrap justify-center gap-2">
                  {communityCards.slice(0, visibleBoardCount).map((c, idx) => (
                    <div
                      key={idx}
                      className="font-money flex h-12 w-10 items-center justify-center rounded-lg border border-amber-turn/40 bg-surface-active text-xs font-bold text-amber-turn"
                    >
                      {formatCard(c)}
                    </div>
                  ))}
                  {visibleBoardCount === 0 && (
                    <span className="text-xs text-text-muted">Pre-Flop (no board cards yet)</span>
                  )}
                </div>
              </div>
            )}

            {/* Bluff Claim Banner */}
            {gameType === 'bluff' && phase === 'playing' && (
              <div className="rounded-xl border border-amber-turn/40 bg-amber-turn/10 p-3 text-center text-xs font-medium text-amber-turn">
                {bluffClaimText}
              </div>
            )}

            {/* Player Side */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="flex items-center gap-2">
                <div className="rounded-lg bg-[#1A241E] p-2 text-emerald-money">
                  <User className="h-4 w-4" />
                </div>
                <div>
                  <div className="text-xs font-semibold text-text-primary">
                    {profile.display_name || 'You'}
                  </div>
                  <div className="text-[11px] text-text-secondary">
                    Wallet:{' '}
                    <span className="font-money font-semibold text-emerald-money">
                      ₹{balance.toFixed(2)}
                    </span>
                    {gameType === 'blackjack' && playerCards.length > 0 && (
                      <span className="ml-2 font-semibold text-amber-turn">
                        (Total: {evaluateBlackjackHand(playerCards).total})
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                {playerCards.map((c, idx) => {
                  const hideTp = gameType === 'teen-patti' && !tpSeen && phase === 'playing';
                  return (
                    <div
                      key={idx}
                      className="font-money flex h-12 w-10 items-center justify-center rounded-lg border border-surface-active-border bg-surface-active text-xs font-bold text-emerald-money"
                    >
                      {hideTp ? '?' : formatCard(c)}
                    </div>
                  );
                })}
              </div>
            </div>

            {resultText && (
              <div
                className={`flex items-center justify-between gap-2 rounded-xl border p-3 text-xs font-semibold ${
                  resultOutcome === 'pc_win'
                    ? 'border-crimson-danger/40 bg-crimson-danger/10 text-crimson-danger'
                    : resultOutcome === 'push'
                      ? 'border-slate-info/40 bg-slate-info/10 text-slate-info'
                      : 'border-surface-active-border bg-surface-active text-emerald-money'
                }`}
              >
                <span className="flex items-center gap-2">
                  <Award className="h-4 w-4 shrink-0" />
                  <span>{resultText}</span>
                </span>
                {resultPayout > 0 && (
                  <span className="font-money">+₹{resultPayout}</span>
                )}
              </div>
            )}

            {error && (
              <div className="flex items-center gap-2 rounded-lg border border-crimson-danger/40 bg-crimson-danger/10 px-3 py-2 text-xs text-crimson-danger">
                <ShieldAlert className="h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}
          </div>

          {/* Controls */}
          {phase === 'betting' || phase === 'settled' ? (
            <div className="bento-card space-y-3 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-text-secondary">
                  Select Wager (Wallet: ₹{balance.toFixed(2)})
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {WAGER_PRESETS.map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => setWagerInput(String(Math.min(balance, amt)))}
                      className="font-money rounded-lg border border-surface-border bg-canvas px-2.5 py-1 text-xs font-semibold text-emerald-money hover:border-surface-active-border"
                    >
                      ₹{amt}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setWagerInput(String(Math.floor(balance)))}
                    className="rounded-lg border border-slate-info/40 bg-slate-info/10 px-2.5 py-1 text-xs font-semibold text-slate-info"
                  >
                    Max
                  </button>
                </div>
              </div>

              <div className="flex gap-2">
                <div className="flex flex-1 items-center gap-1.5 rounded-lg border border-surface-border bg-canvas px-3 py-2">
                  <span className="font-money text-xs text-text-secondary">₹</span>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={wagerInput}
                    onChange={(e) => setWagerInput(e.target.value.replace(/[^0-9]/g, ''))}
                    className="font-money w-full bg-transparent text-sm font-semibold text-emerald-money outline-none"
                  />
                </div>
                <button
                  type="button"
                  disabled={!canStart || busy}
                  onClick={handleDeal}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-primary px-5 py-2.5 text-xs font-semibold text-white hover:bg-emerald-hover disabled:cursor-not-allowed disabled:opacity-40 sm:text-sm"
                >
                  <Play className="h-4 w-4 fill-current" />
                  <span>{phase === 'settled' ? 'Play Again' : 'Deal Hand'}</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="bento-card flex flex-wrap items-center gap-2 p-4">
              {gameType === 'blackjack' && (
                <>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleBjHit}
                    className="rounded-lg bg-emerald-primary px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-hover"
                  >
                    Hit
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleBjStand()}
                    className="rounded-lg border border-surface-border bg-canvas px-4 py-2 text-xs font-semibold text-text-primary hover:border-surface-active-border"
                  >
                    Stand
                  </button>
                  <button
                    type="button"
                    disabled={busy || playerCards.length !== 2 || balance < activeWager * 2}
                    onClick={handleBjDouble}
                    className="rounded-lg border border-amber-turn/40 bg-amber-turn/10 px-4 py-2 text-xs font-semibold text-amber-turn disabled:opacity-40"
                  >
                    Double Down (2x)
                  </button>
                </>
              )}

              {gameType === 'teen-patti' && (
                <>
                  {!tpSeen && (
                    <button
                      type="button"
                      disabled={busy || balance < activeWager * 2}
                      onClick={() => setTpSeen(true)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-amber-turn/40 bg-amber-turn/10 px-4 py-2 text-xs font-semibold text-amber-turn disabled:opacity-40"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      <span>See Cards (2x)</span>
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleTpShowdown}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-primary px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-hover"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>Showdown</span>
                  </button>
                </>
              )}

              {gameType === 'poker' && (
                <>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handlePokerAdvance}
                    className="rounded-lg bg-emerald-primary px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-hover"
                  >
                    {pokerStreet === 'river' ? 'Showdown' : 'Check / Next Street'}
                  </button>
                  <button
                    type="button"
                    disabled={busy || balance < activeWager * 2}
                    onClick={() => setActiveWager((w) => w * 2)}
                    className="rounded-lg border border-amber-turn/40 bg-amber-turn/10 px-4 py-2 text-xs font-semibold text-amber-turn disabled:opacity-40"
                  >
                    Bet / Raise 2x (₹{activeWager * 2})
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      void settleRound(activeWager, 'pc_win', 0, 'You folded. House wins.')
                    }
                    className="rounded-lg border border-crimson-danger/40 bg-crimson-danger/10 px-4 py-2 text-xs font-semibold text-crimson-danger"
                  >
                    Fold
                  </button>
                </>
              )}

              {gameType === 'bluff' && (
                <>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleBluffCall(true)}
                    className="rounded-lg border border-amber-turn/40 bg-amber-turn/10 px-4 py-2 text-xs font-semibold text-amber-turn"
                  >
                    Call Bluff!
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleBluffCall(false)}
                    className="rounded-lg bg-emerald-primary px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-hover"
                  >
                    Pass &amp; Play
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      )}
    </main>
  );
}
