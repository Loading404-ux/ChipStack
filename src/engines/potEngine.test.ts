import { describe, expect, it } from 'vitest';
import {
  computeSidePots,
  createPotSession,
  isPotGameBalanced,
  potReducer,
} from './potEngine';

describe('potEngine', () => {
  it('collects boot and handles Teen Patti 2x Blind/Seen multipliers with zero-sum conservation', () => {
    let session = createPotSession({
      id: 'tp-1',
      gameType: 'teen-patti',
      playerNames: ['Alice', 'Bob', 'Carol'],
      initialDeposit: 1000,
      minStake: 20,
    });

    session = potReducer(session, { type: 'START_ROUND' });
    expect(session.pot).toBe(60);
    expect(session.players.every((p) => p.balance === 980)).toBe(true);
    expect(isPotGameBalanced(session)).toBe(true);

    // Blind Call (1x = 20)
    session = potReducer(session, { type: 'TEEN_PATTI_CALL', playerId: 'p-2' });
    expect(session.players[1].balance).toBe(960);
    expect(session.pot).toBe(80);
    expect(isPotGameBalanced(session)).toBe(true);

    // p-3 sees cards and raises (4x currentStake = 80, currentStake doubles to 40)
    session = potReducer(session, { type: 'TOGGLE_SEEN', playerId: 'p-3' });
    expect(session.players[2].status).toBe('seen');
    session = potReducer(session, { type: 'TEEN_PATTI_RAISE', playerId: 'p-3' });
    expect(session.players[2].balance).toBe(900);
    expect(session.currentStake).toBe(40);
    expect(session.pot).toBe(160);
    expect(isPotGameBalanced(session)).toBe(true);

    // p-1 sees cards and calls Chaal (2x currentStake = 80)
    session = potReducer(session, { type: 'TOGGLE_SEEN', playerId: 'p-1' });
    session = potReducer(session, { type: 'TEEN_PATTI_CALL', playerId: 'p-1' });
    expect(session.players[0].balance).toBe(900);
    expect(session.pot).toBe(240);
    expect(isPotGameBalanced(session)).toBe(true);
  });

  it('enforces negative-balance floor clamping to 0 and sets all-in status', () => {
    let session = createPotSession({
      id: 'tp-clamp',
      gameType: 'teen-patti',
      playerNames: ['Short', 'Deep'],
      initialDeposit: 100,
      minStake: 20,
    });

    session = potReducer(session, { type: 'START_ROUND' });
    // Short has 80 left; Seen Raise at 20 would require 80, let's raise stake to 40 first
    session = potReducer(session, { type: 'TEEN_PATTI_RAISE', playerId: 'p-2' }); // Deep pays 40, stake=40
    session = potReducer(session, { type: 'TOGGLE_SEEN', playerId: 'p-1' });
    // Seen Raise at stake=40 requires 160, but Short only has 80
    session = potReducer(session, { type: 'TEEN_PATTI_RAISE', playerId: 'p-1' });

    expect(session.players[0].balance).toBe(0);
    expect(session.players[0].status).toBe('all-in');
    expect(isPotGameBalanced(session)).toBe(true);
  });

  it('handles Poker blinds, streets, short-stack side pots, and split-pot remainder', () => {
    let session = createPotSession({
      id: 'pk-1',
      gameType: 'poker',
      playerNames: ['Dealer', 'Shorty', 'BigStack'],
      initialDeposit: 500,
      minStake: 40,
    });

    // Give Shorty a smaller stack to force a side pot
    session = {
      ...session,
      players: session.players.map((p) =>
        p.id === 'p-2' ? { ...p, balance: 100, initialDeposit: 100 } : p
      ),
    };

    session = potReducer(session, { type: 'START_ROUND' });
    // SB = p-2 (20), BB = p-3 (40), pot = 60
    expect(session.pot).toBe(60);
    expect(session.highestRoundBet).toBe(40);
    expect(isPotGameBalanced(session)).toBe(true);

    // Dealer calls 40
    session = potReducer(session, { type: 'POKER_CALL', playerId: 'p-1' });
    // Shorty goes all-in (total 100)
    session = potReducer(session, { type: 'POKER_ALL_IN', playerId: 'p-2' });
    // BigStack raises to 200
    session = potReducer(session, { type: 'POKER_RAISE', playerId: 'p-3', targetBet: 200 });
    // Dealer calls to 200
    session = potReducer(session, { type: 'POKER_CALL', playerId: 'p-1' });

    expect(session.pot).toBe(500);
    expect(isPotGameBalanced(session)).toBe(true);

    const sidePots = computeSidePots(session.players);
    expect(sidePots).toEqual([
      { amount: 300, eligibleWinnerIds: ['p-1', 'p-2', 'p-3'] },
      { amount: 200, eligibleWinnerIds: ['p-1', 'p-3'] },
    ]);

    // Award main pot to Shorty and side pot to BigStack
    session = potReducer(session, {
      type: 'AWARD_SIDE_POTS',
      awards: [
        { potAmount: 300, winnerIds: ['p-2'] },
        { potAmount: 200, winnerIds: ['p-3'] },
      ],
    });
    expect(session.pot).toBe(0);
    expect(session.players[1].balance).toBe(300);
    expect(session.players[2].balance).toBe(500);
    expect(session.players[0].balance).toBe(300);
    expect(isPotGameBalanced(session)).toBe(true);
  });

  it('awards odd split-pot remainder clockwise from dealerIndex', () => {
    let session = createPotSession({
      id: 'split-odd',
      gameType: 'bluff',
      playerNames: ['A', 'B', 'C'],
      initialDeposit: 100,
      minStake: 11,
    });

    session = potReducer(session, { type: 'START_ROUND' }); // pot = 33
    // Award 33 split between A (idx 0) and C (idx 2), dealerIndex = 0 -> closest clockwise is C (idx 2)
    session = potReducer(session, { type: 'AWARD_POT', winnerIds: ['p-1', 'p-3'] });

    expect(session.players[0].balance).toBe(89 + 16);
    expect(session.players[2].balance).toBe(89 + 17);
    expect(isPotGameBalanced(session)).toBe(true);
  });
});
