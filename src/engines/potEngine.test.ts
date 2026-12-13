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

  it('enforces negative-balance floor clamping to 0 and does not double stake on short-stack raise', () => {
    let session = createPotSession({
      id: 'tp-clamp',
      gameType: 'teen-patti',
      playerNames: ['Short', 'Deep'],
      initialDeposit: 100,
      minStake: 20,
    });

    session = potReducer(session, { type: 'START_ROUND' });
    // Deep (p-2) Blind Raises -> pays 40, stake = 40, pot = 80
    session = potReducer(session, { type: 'TEEN_PATTI_RAISE', playerId: 'p-2' });
    session = potReducer(session, { type: 'TOGGLE_SEEN', playerId: 'p-1' });
    // Seen Raise at stake=40 requires 160, but Short only has 80
    session = potReducer(session, { type: 'TEEN_PATTI_RAISE', playerId: 'p-1' });

    expect(session.players[0].balance).toBe(0);
    expect(session.players[0].status).toBe('all-in');
    expect(session.pot).toBe(160);
    expect(session.currentStake).toBe(40); // incomplete short-stack raise does not double stake
    expect(isPotGameBalanced(session)).toBe(true);
  });

  it('validates SIDE_SHOW and SHOW rules in Teen Patti', () => {
    let session = createPotSession({
      id: 'tp-sideshow',
      gameType: 'teen-patti',
      playerNames: ['Alice', 'Bob', 'Carol'],
      initialDeposit: 500,
      minStake: 20,
    });

    session = potReducer(session, { type: 'START_ROUND' }); // active = p-2 (Bob)
    session = potReducer(session, { type: 'TOGGLE_SEEN', playerId: 'p-2' });
    // Previous player (p-1 Alice) is still blind -> SIDE_SHOW must be rejected
    const rejectedSideShow = potReducer(session, {
      type: 'SIDE_SHOW',
      requesterId: 'p-2',
      loserId: 'p-1',
    });
    expect(rejectedSideShow).toBe(session);

    // Bob calls (40), Carol sees & calls (40), Alice sees
    session = potReducer(session, { type: 'TEEN_PATTI_CALL', playerId: 'p-2' });
    session = potReducer(session, { type: 'TOGGLE_SEEN', playerId: 'p-3' });
    session = potReducer(session, { type: 'TEEN_PATTI_CALL', playerId: 'p-3' });
    session = potReducer(session, { type: 'TOGGLE_SEEN', playerId: 'p-1' });

    // Alice (p-1) requests SIDE_SHOW against Carol (p-3), invalid loser p-2 must be rejected
    const badTarget = potReducer(session, {
      type: 'SIDE_SHOW',
      requesterId: 'p-1',
      loserId: 'p-2',
    });
    expect(badTarget).toBe(session);

    // Valid SIDE_SHOW: Alice pays 40, Carol loses & folds -> 2 active players left
    session = potReducer(session, {
      type: 'SIDE_SHOW',
      requesterId: 'p-1',
      loserId: 'p-3',
    });
    expect(session.players[2].status).toBe('folded');
    expect(isPotGameBalanced(session)).toBe(true);

    // Now Bob (p-2) can SHOW (2 players left)
    session = potReducer(session, { type: 'SHOW', playerId: 'p-2' });
    expect(session.players[1].balance).toBe(400); // 500 - 20(boot) - 40(call) - 40(show)
    expect(isPotGameBalanced(session)).toBe(true);
  });

  it('handles Poker heads-up blinds, CHECK, NEXT_STREET, FOLD guards, and folded dead-money side pots', () => {
    let hu = createPotSession({
      id: 'pk-hu',
      gameType: 'poker',
      playerNames: ['DealerSB', 'BB'],
      initialDeposit: 500,
      minStake: 40,
    });

    hu = potReducer(hu, { type: 'START_ROUND' });
    // Heads-up: Dealer (p-1) posts SB=20, p-2 posts BB=40, first to act is p-1
    expect(hu.players[0].currentRoundBet).toBe(20);
    expect(hu.players[1].currentRoundBet).toBe(40);
    expect(hu.activePlayerIndex).toBe(0);

    // Invalid CHECK when facing 40 with 20 posted
    expect(potReducer(hu, { type: 'POKER_CHECK', playerId: 'p-1' })).toBe(hu);
    // Invalid RAISE below minTarget (40 + 40 = 80)
    expect(potReducer(hu, { type: 'POKER_RAISE', playerId: 'p-1', targetBet: 60 })).toBe(hu);

    hu = potReducer(hu, { type: 'POKER_CALL', playerId: 'p-1' });
    hu = potReducer(hu, { type: 'POKER_CHECK', playerId: 'p-2' });
    hu = potReducer(hu, { type: 'NEXT_STREET' });
    expect(hu.street).toBe('flop');
    expect(hu.highestRoundBet).toBe(0);
    expect(hu.players.every((p) => p.currentRoundBet === 0)).toBe(true);
    expect(isPotGameBalanced(hu)).toBe(true);
  });

  it('handles Poker short-stack side pots, folded contributors, all-in FOLD rejection, and AWARD validation', () => {
    let session = createPotSession({
      id: 'pk-1',
      gameType: 'poker',
      playerNames: ['Dealer', 'Shorty', 'BigStack'],
      initialDeposit: 500,
      minStake: 40,
    });

    session = {
      ...session,
      players: session.players.map((p) =>
        p.id === 'p-2' ? { ...p, balance: 100, initialDeposit: 100 } : p
      ),
    };

    session = potReducer(session, { type: 'START_ROUND' });
    session = potReducer(session, { type: 'POKER_CALL', playerId: 'p-1' });
    session = potReducer(session, { type: 'POKER_ALL_IN', playerId: 'p-2' });
    // All-in player cannot fold
    expect(potReducer(session, { type: 'FOLD', playerId: 'p-2' })).toBe(session);

    session = potReducer(session, { type: 'POKER_RAISE', playerId: 'p-3', targetBet: 200 });
    // Dealer folds after contributing 40 (dead money)
    session = potReducer(session, { type: 'FOLD', playerId: 'p-1' });
    expect(session.pot).toBe(340);

    const sidePots = computeSidePots(session.players);
    expect(sidePots).toEqual([
      { amount: 240, eligibleWinnerIds: ['p-2', 'p-3'] },
      { amount: 100, eligibleWinnerIds: ['p-3'] },
    ]);

    // Invalid AWARD_POT to folded player or empty winners must be rejected
    expect(potReducer(session, { type: 'AWARD_POT', winnerIds: ['p-1'] })).toBe(session);
    expect(potReducer(session, { type: 'AWARD_POT', winnerIds: [] })).toBe(session);
    // Invalid AWARD_SIDE_POTS sum mismatch must be rejected
    expect(
      potReducer(session, {
        type: 'AWARD_SIDE_POTS',
        awards: [{ potAmount: 100, winnerIds: ['p-2'] }],
      })
    ).toBe(session);

    session = potReducer(session, {
      type: 'AWARD_SIDE_POTS',
      awards: [
        { potAmount: 240, winnerIds: ['p-2'] },
        { potAmount: 100, winnerIds: ['p-3'] },
      ],
    });
    expect(session.pot).toBe(0);
    expect(session.players[1].balance).toBe(240);
    expect(session.players[2].balance).toBe(400);
    expect(isPotGameBalanced(session)).toBe(true);
  });

  it('handles Bluff FALSE_CHALLENGE_PENALTY, odd split-pot remainder, and bust rotation', () => {
    let session = createPotSession({
      id: 'split-odd',
      gameType: 'bluff',
      playerNames: ['A', 'B', 'C'],
      initialDeposit: 100,
      minStake: 11,
    });

    session = potReducer(session, { type: 'START_ROUND' }); // pot = 33
    session = potReducer(session, { type: 'FALSE_CHALLENGE_PENALTY', challengerId: 'p-2' }); // pot = 44
    expect(session.pot).toBe(44);
    expect(session.players[1].balance).toBe(78);

    // Award 44 split between A (idx 0) and C (idx 2); odd remainder = 0
    session = potReducer(session, { type: 'AWARD_POT', winnerIds: ['p-1', 'p-3'] });
    expect(session.players[0].balance).toBe(111);
    expect(session.players[2].balance).toBe(111);
    expect(isPotGameBalanced(session)).toBe(true);

    // Odd pot test: 33 split between A and C with dealerIndex = 1 -> closest clockwise is C (idx 2)
    session = potReducer(session, { type: 'START_ROUND' }); // pot = 33
    session = potReducer(session, { type: 'AWARD_POT', winnerIds: ['p-1', 'p-3'] });
    expect(session.players[2].balance).toBe(100 + 17);
    expect(session.players[0].balance).toBe(100 + 16);
    expect(isPotGameBalanced(session)).toBe(true);
  });

  it('rejects START_ROUND when pot > 0 or fewer than 2 funded players remain', () => {
    let session = createPotSession({
      id: 'guard-test',
      gameType: 'teen-patti',
      playerNames: ['A', 'B'],
      initialDeposit: 20,
      minStake: 20,
    });

    session = potReducer(session, { type: 'START_ROUND' });
    // Calling START_ROUND mid-round (pot > 0) is a no-op
    expect(potReducer(session, { type: 'START_ROUND' })).toBe(session);

    // Award entire pot to A -> B busts (balance === 0)
    session = potReducer(session, { type: 'AWARD_POT', winnerIds: ['p-1'] });
    expect(session.players[1].status).toBe('bust');
    // Only 1 funded player remains -> START_ROUND is rejected
    expect(potReducer(session, { type: 'START_ROUND' })).toBe(session);
  });

  it('refunds unsettled pot via CANCEL_ROUND with zero-sum conservation', () => {
    let session = createPotSession({
      id: 'cancel-round',
      gameType: 'teen-patti',
      playerNames: ['Alice', 'Bob'],
      initialDeposit: 500,
      minStake: 20,
    });
    session = potReducer(session, { type: 'START_ROUND' });
    session = potReducer(session, { type: 'TEEN_PATTI_RAISE', playerId: 'p-2' });
    expect(session.pot).toBe(80);

    session = potReducer(session, { type: 'CANCEL_ROUND' });
    expect(session.pot).toBe(0);
    expect(session.players[0].balance).toBe(500);
    expect(session.players[1].balance).toBe(500);
    expect(isPotGameBalanced(session)).toBe(true);

    // Poker CANCEL_ROUND resets street to pre-flop
    let pk = createPotSession({
      id: 'pk-cancel',
      gameType: 'poker',
      playerNames: ['A', 'B'],
      initialDeposit: 500,
      minStake: 40,
    });
    pk = potReducer(pk, { type: 'START_ROUND' });
    pk = potReducer(pk, { type: 'POKER_CALL', playerId: 'p-1' });
    pk = potReducer(pk, { type: 'POKER_CHECK', playerId: 'p-2' });
    pk = potReducer(pk, { type: 'NEXT_STREET' });
    expect(pk.street).toBe('flop');
    pk = potReducer(pk, { type: 'CANCEL_ROUND' });
    expect(pk.pot).toBe(0);
    expect(pk.street).toBe('pre-flop');
    expect(isPotGameBalanced(pk)).toBe(true);
  });

  it('plays Round 1 then Round 2 in Poker with remaining balances, custom raises, and rotating blinds', () => {
    let pk = createPotSession({
      id: 'pk-r2',
      gameType: 'poker',
      playerNames: ['Alice', 'Bob', 'Carol'],
      initialDeposit: 1000,
      minStake: 40,
    });

    // Round 1: dealer=0, SB=Bob(20), BB=Carol(40), first=Alice
    pk = potReducer(pk, { type: 'START_ROUND' });
    // Alice custom raises to 150
    pk = potReducer(pk, { type: 'POKER_RAISE', playerId: 'p-1', targetBet: 150 });
    expect(pk.highestRoundBet).toBe(150);
    // Bob calls 130 more (total 150), Carol folds
    pk = potReducer(pk, { type: 'POKER_CALL', playerId: 'p-2' });
    pk = potReducer(pk, { type: 'FOLD', playerId: 'p-3' });
    expect(pk.pot).toBe(340);

    // Award Round 1 to Alice
    pk = potReducer(pk, { type: 'AWARD_POT', winnerIds: ['p-1'] });
    expect(pk.roundNumber).toBe(2);
    expect(pk.pot).toBe(0);
    expect(pk.players[0].balance).toBe(1190); // 1000 - 150 + 340
    expect(pk.players[1].balance).toBe(850);  // 1000 - 150
    expect(pk.players[2].balance).toBe(960);  // 1000 - 40
    expect(isPotGameBalanced(pk)).toBe(true);

    // Round 2: dealer=1 (Bob), SB=Carol(20), BB=Alice(40), first=Bob
    pk = potReducer(pk, { type: 'START_ROUND' });
    expect(pk.pot).toBe(60);
    expect(pk.players[2].currentRoundBet).toBe(20);
    expect(pk.players[0].currentRoundBet).toBe(40);
    expect(pk.activePlayerIndex).toBe(1);
    expect(isPotGameBalanced(pk)).toBe(true);
  });
});
