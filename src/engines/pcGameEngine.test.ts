import { describe, expect, it } from 'vitest';
import {
  comparePokerHands,
  compareTeenPattiHands,
  evaluateBlackjackHand,
  resolveBlackjackVsPc,
  type Card,
} from './pcGameEngine';

describe('pcGameEngine', () => {
  it('evaluates Blackjack hands and resolves 3:2 natural Blackjack vs PC', () => {
    const playerBj: Card[] = [
      { rank: 14, suit: '♠' },
      { rank: 13, suit: '♥' },
    ];
    const dealer18: Card[] = [
      { rank: 10, suit: '♣' },
      { rank: 8, suit: '♦' },
    ];

    expect(evaluateBlackjackHand(playerBj)).toEqual({
      total: 21,
      isBust: false,
      isNaturalBlackjack: true,
    });

    expect(resolveBlackjackVsPc(playerBj, dealer18, 100)).toEqual({
      outcome: 'blackjack_win',
      payout: 250,
    });

    expect(resolveBlackjackVsPc(dealer18, playerBj, 100)).toEqual({
      outcome: 'pc_win',
      payout: 0,
    });
  });

  it('evaluates Teen Patti hand rankings including A-2-3 right below A-K-Q', () => {
    const trail: Card[] = [
      { rank: 2, suit: '♠' },
      { rank: 2, suit: '♥' },
      { rank: 2, suit: '♦' },
    ];
    const a23Pure: Card[] = [
      { rank: 14, suit: '♠' },
      { rank: 2, suit: '♠' },
      { rank: 3, suit: '♠' },
    ];
    const kqjPure: Card[] = [
      { rank: 13, suit: '♥' },
      { rank: 12, suit: '♥' },
      { rank: 11, suit: '♥' },
    ];

    expect(compareTeenPattiHands(trail, a23Pure)).toBe(1);
    expect(compareTeenPattiHands(a23Pure, kqjPure)).toBe(1);
  });

  it('evaluates 7-card Texas Holdem best 5-card hands', () => {
    const board: Card[] = [
      { rank: 10, suit: '♠' },
      { rank: 11, suit: '♠' },
      { rank: 12, suit: '♠' },
      { rank: 2, suit: '♥' },
      { rank: 3, suit: '♦' },
    ];
    const royalHole: Card[] = [
      { rank: 14, suit: '♠' },
      { rank: 13, suit: '♠' },
    ];
    const pairHole: Card[] = [
      { rank: 2, suit: '♣' },
      { rank: 7, suit: '♦' },
    ];

    expect(comparePokerHands([...royalHole, ...board], [...pairHole, ...board])).toBe(1);
  });

  it('handles Blackjack soft Ace and Poker A-5 wheel straight', () => {
    const soft17: Card[] = [
      { rank: 14, suit: '♠' },
      { rank: 6, suit: '♥' },
      { rank: 10, suit: '♦' },
    ];
    expect(evaluateBlackjackHand(soft17)).toEqual({
      total: 17,
      isBust: false,
      isNaturalBlackjack: false,
    });

    const wheelBoard: Card[] = [
      { rank: 14, suit: '♠' },
      { rank: 2, suit: '♥' },
      { rank: 3, suit: '♦' },
      { rank: 4, suit: '♣' },
      { rank: 9, suit: '♠' },
    ];
    const wheelHole: Card[] = [
      { rank: 5, suit: '♣' },
      { rank: 8, suit: '♦' },
    ];
    const pairHole: Card[] = [
      { rank: 9, suit: '♥' },
      { rank: 13, suit: '♣' },
    ];
    expect(comparePokerHands([...wheelHole, ...wheelBoard], [...pairHole, ...wheelBoard])).toBe(1);
  });
});
