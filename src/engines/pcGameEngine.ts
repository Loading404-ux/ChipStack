export type Suit = '♠' | '♥' | '♦' | '♣';
export type Rank = 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14; // 11=J, 12=Q, 13=K, 14=A

export interface Card {
  rank: Rank;
  suit: Suit;
}

export type PcMatchOutcome = 'player_win' | 'blackjack_win' | 'pc_win' | 'push';

const SUITS: Suit[] = ['♠', '♥', '♦', '♣'];
const RANKS: Rank[] = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14];

export function formatCard(card: Card): string {
  const rankStr =
    card.rank === 14
      ? 'A'
      : card.rank === 13
        ? 'K'
        : card.rank === 12
          ? 'Q'
          : card.rank === 11
            ? 'J'
            : String(card.rank);
  return `${rankStr}${card.suit}`;
}

export function createShuffledDeck(): Card[] {
  const deck: Card[] = [];
  for (const suit of SUITS) {
    for (const rank of RANKS) {
      deck.push({ rank, suit });
    }
  }
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

// ============================================================================
// Blackjack Evaluator
// ============================================================================

export function evaluateBlackjackHand(cards: Card[]): {
  total: number;
  isBust: boolean;
  isNaturalBlackjack: boolean;
} {
  let total = 0;
  let aces = 0;
  for (const c of cards) {
    if (c.rank === 14) {
      aces += 1;
      total += 11;
    } else if (c.rank >= 10) {
      total += 10;
    } else {
      total += c.rank;
    }
  }
  while (total > 21 && aces > 0) {
    total -= 10;
    aces -= 1;
  }
  return {
    total,
    isBust: total > 21,
    isNaturalBlackjack: cards.length === 2 && total === 21,
  };
}

export function resolveBlackjackVsPc(
  playerCards: Card[],
  dealerCards: Card[],
  wager: number
): { outcome: PcMatchOutcome; payout: number } {
  const p = evaluateBlackjackHand(playerCards);
  const d = evaluateBlackjackHand(dealerCards);

  if (p.isBust) return { outcome: 'pc_win', payout: 0 };
  if (p.isNaturalBlackjack && d.isNaturalBlackjack) {
    return { outcome: 'push', payout: wager };
  }
  if (p.isNaturalBlackjack) {
    return { outcome: 'blackjack_win', payout: wager + Math.floor(1.5 * wager) };
  }
  if (d.isNaturalBlackjack) {
    return { outcome: 'pc_win', payout: 0 };
  }
  if (d.isBust || p.total > d.total) {
    return { outcome: 'player_win', payout: 2 * wager };
  }
  if (p.total === d.total) {
    return { outcome: 'push', payout: wager };
  }
  return { outcome: 'pc_win', payout: 0 };
}

// ============================================================================
// Teen Patti 3-Card Evaluator
// ============================================================================

function compareTuple(a: number[], b: number[]): number {
  const len = Math.max(a.length, b.length);
  for (let i = 0; i < len; i++) {
    const av = a[i] ?? 0;
    const bv = b[i] ?? 0;
    if (av !== bv) return av > bv ? 1 : -1;
  }
  return 0;
}

export function scoreTeenPattiHand(cards: Card[]): {
  category: number;
  label: string;
  tiebreakers: number[];
} {
  const ranks = cards.map((c) => c.rank).sort((a, b) => b - a);
  const isFlush = cards[0].suit === cards[1].suit && cards[1].suit === cards[2].suit;

  // Check sequence: A-K-Q (14,13,12) highest, A-2-3 (14,3,2) second highest
  let isSeq = false;
  let seqHigh: number = ranks[0];
  if (ranks[0] === 14 && ranks[1] === 3 && ranks[2] === 2) {
    isSeq = true;
    seqHigh = 13.5; // Ranks right below A-K-Q (14) and above K-Q-J (13)
  } else if (ranks[0] - ranks[1] === 1 && ranks[1] - ranks[2] === 1) {
    isSeq = true;
  }

  if (ranks[0] === ranks[1] && ranks[1] === ranks[2]) {
    return { category: 6, label: 'Trail / Set', tiebreakers: [ranks[0]] };
  }
  if (isFlush && isSeq) {
    return { category: 5, label: 'Pure Sequence', tiebreakers: [seqHigh] };
  }
  if (isSeq) {
    return { category: 4, label: 'Sequence', tiebreakers: [seqHigh] };
  }
  if (isFlush) {
    return { category: 3, label: 'Color (Flush)', tiebreakers: ranks };
  }
  if (ranks[0] === ranks[1] || ranks[1] === ranks[2]) {
    const pairRank = ranks[1];
    const kicker = ranks[0] === ranks[1] ? ranks[2] : ranks[0];
    return { category: 2, label: 'Pair', tiebreakers: [pairRank, kicker] };
  }
  return { category: 1, label: 'High Card', tiebreakers: ranks };
}

export function compareTeenPattiHands(a: Card[], b: Card[]): number {
  const sa = scoreTeenPattiHand(a);
  const sb = scoreTeenPattiHand(b);
  if (sa.category !== sb.category) return sa.category > sb.category ? 1 : -1;
  return compareTuple(sa.tiebreakers, sb.tiebreakers);
}

// ============================================================================
// Texas Hold'em 5-Card Best-Hand Evaluator (from 7 cards)
// ============================================================================

function scoreFiveCardPoker(cards: Card[]): { category: number; label: string; tiebreakers: number[] } {
  const ranks = cards.map((c) => c.rank).sort((a, b) => b - a);
  const isFlush = cards.every((c) => c.suit === cards[0].suit);

  const counts = new Map<number, number>();
  for (const r of ranks) counts.set(r, (counts.get(r) ?? 0) + 1);
  const groups = Array.from(counts.entries()).sort((a, b) => {
    if (b[1] !== a[1]) return b[1] - a[1];
    return b[0] - a[0];
  });

  const uniqueRanks = Array.from(new Set(ranks)).sort((a, b) => b - a);
  let isStraight = false;
  let straightHigh = 0;
  if (uniqueRanks.length === 5) {
    if (uniqueRanks[0] - uniqueRanks[4] === 4) {
      isStraight = true;
      straightHigh = uniqueRanks[0];
    } else if (
      uniqueRanks[0] === 14 &&
      uniqueRanks[1] === 5 &&
      uniqueRanks[2] === 4 &&
      uniqueRanks[3] === 3 &&
      uniqueRanks[4] === 2
    ) {
      isStraight = true;
      straightHigh = 5;
    }
  }

  if (isFlush && isStraight) {
    return {
      category: straightHigh === 14 ? 10 : 9,
      label: straightHigh === 14 ? 'Royal Flush' : 'Straight Flush',
      tiebreakers: [straightHigh],
    };
  }
  if (groups[0][1] === 4) {
    return { category: 8, label: 'Four of a Kind', tiebreakers: [groups[0][0], groups[1][0]] };
  }
  if (groups[0][1] === 3 && groups[1][1] === 2) {
    return { category: 7, label: 'Full House', tiebreakers: [groups[0][0], groups[1][0]] };
  }
  if (isFlush) {
    return { category: 6, label: 'Flush', tiebreakers: ranks };
  }
  if (isStraight) {
    return { category: 5, label: 'Straight', tiebreakers: [straightHigh] };
  }
  if (groups[0][1] === 3) {
    return {
      category: 4,
      label: 'Three of a Kind',
      tiebreakers: [groups[0][0], groups[1][0], groups[2][0]],
    };
  }
  if (groups[0][1] === 2 && groups[1][1] === 2) {
    return {
      category: 3,
      label: 'Two Pair',
      tiebreakers: [groups[0][0], groups[1][0], groups[2][0]],
    };
  }
  if (groups[0][1] === 2) {
    return {
      category: 2,
      label: 'One Pair',
      tiebreakers: [groups[0][0], groups[1][0], groups[2][0], groups[3][0]],
    };
  }
  return { category: 1, label: 'High Card', tiebreakers: ranks };
}

export function evaluateBestPokerHand(sevenCards: Card[]): {
  category: number;
  label: string;
  tiebreakers: number[];
} {
  let best: { category: number; label: string; tiebreakers: number[] } | null = null;
  const n = sevenCards.length;
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      for (let k = j + 1; k < n; k++) {
        for (let l = k + 1; l < n; l++) {
          for (let m = l + 1; m < n; m++) {
            const candidate = scoreFiveCardPoker([
              sevenCards[i],
              sevenCards[j],
              sevenCards[k],
              sevenCards[l],
              sevenCards[m],
            ]);
            if (
              !best ||
              candidate.category > best.category ||
              (candidate.category === best.category &&
                compareTuple(candidate.tiebreakers, best.tiebreakers) > 0)
            ) {
              best = candidate;
            }
          }
        }
      }
    }
  }
  return best ?? { category: 1, label: 'High Card', tiebreakers: [] };
}

export function comparePokerHands(aSeven: Card[], bSeven: Card[]): number {
  const sa = evaluateBestPokerHand(aSeven);
  const sb = evaluateBestPokerHand(bSeven);
  if (sa.category !== sb.category) return sa.category > sb.category ? 1 : -1;
  return compareTuple(sa.tiebreakers, sb.tiebreakers);
}
