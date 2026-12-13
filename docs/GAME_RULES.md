# GAME_RULES.md — Official Game Rules & Table Procedures

> **IMPLEMENTATION RULE:** This file powers `src/data/rulesData.ts` and the slide-over `RulesDrawer.tsx` component so players can verify hand rankings, turn actions, and tie-breakers mid-game without leaving the betting table.

---

## 1. Teen Patti (3 Patti)
- **Players:** 2 to 10 | **Deck:** Standard 52-card deck | **Engine:** Pot Engine
- **Objective:** Form the highest-ranking 3-card hand or force all opponents to fold.
- **Hand Rankings (Highest to Lowest):**
  1. **Trail / Set:** Three cards of the same rank (e.g., `A♠ A♥ A♦`). `AAA` is highest; `222` is lowest.
  2. **Pure Sequence (Straight Flush):** Three consecutive cards of the same suit (e.g., `A♠ K♠ Q♠`). Under standard Indian house rules, `A-2-3` ranks immediately below `A-K-Q` and higher than `K-Q-J`.
  3. **Sequence (Straight):** Three consecutive cards of mixed suits (e.g., `10♠ 9♥ 8♦`).
  4. **Color (Flush):** Three non-consecutive cards of the same suit. Tie-breaker compares highest card, then second, then third.
  5. **Pair:** Two cards of the same rank. Tie-breaker goes to the higher pair, then the third kicker card.
  6. **High Card:** Highest individual card when none of the above are formed (`A > K > Q > J > 10 ... > 2`).
- **Table & Betting Flow:**
  1. **Boot Collection:** Every active player posts the **Boot Amount** (`minStake`) into the central pot before cards are dealt.
  2. **Blind vs. Seen:** Players start **Blind** (betting without looking at their physical cards) or tap **See Cards** to become **Seen** (paying $2\times$ the current blind stake).
  3. **Side-Show (Compromise):** When 3 or more players remain and at least two consecutive active players are **Seen**, a Seen player may pay $2\times$ the current blind stake to request a private card comparison with the immediately preceding Seen player. If accepted, the weaker hand folds immediately (on an exact tie, the player who requested the Side-Show folds).
  4. **Show:** Allowed only when **2 active players remain**. Costs $1\times$ stake (if Blind) or $2\times$ stake (if Seen). Both hands are revealed; the higher hand wins the pot (on an exact tie, the player who paid for the Show loses).

---

## 2. Texas Hold'em Poker
- **Players:** 2 to 10 | **Deck:** Standard 52-card deck | **Engine:** Pot Engine
- **Objective:** Make the best 5-card hand using any combination of 2 private hole cards and 5 shared community cards.
- **Hand Rankings (Highest to Lowest):**
  1. **Royal Flush:** `A-K-Q-J-10` of the same suit.
  2. **Straight Flush:** Five consecutive cards of the same suit.
  3. **Four of a Kind:** Four cards of equal rank + one kicker.
  4. **Full House:** Three of a kind + a Pair.
  5. **Flush:** Any five non-consecutive cards of the same suit.
  6. **Straight:** Five consecutive cards of mixed suits (`Ace` can play high in `A-K-Q-J-10` or low in `5-4-3-2-A`).
  7. **Three of a Kind:** Three cards of equal rank + two kickers.
  8. **Two Pair:** Two distinct pairs + one kicker.
  9. **One Pair:** Two cards of equal rank + three kickers.
  10. **High Card:** Highest single card when no hand is made.
- **Betting Streets:**
  1. **Pre-Flop:** Small Blind (`minStake / 2`) and Big Blind (`minStake`) are posted clockwise from the Dealer button; 2 private hole cards dealt to each player.
  2. **Flop:** 3 community cards dealt face-up $\rightarrow$ betting round (`Check`, `Call`, `Raise`, `Fold`, `All-In`).
  3. **Turn:** 4th community card dealt face-up $\rightarrow$ betting round.
  4. **River:** 5th community card dealt face-up $\rightarrow$ final betting round $\rightarrow$ **Showdown** (identical hands split the pot).

---

## 3. Blackjack
- **Players:** 2 to 10 (1 Dealer/House + up to 9 Players) | **Deck:** Standard 52-card deck(s) | **Engine:** House Engine
- **Objective:** Beat the Dealer's hand total without exceeding `21`.
- **Card Values:**
  - `2` through `10`: Face value.
  - `J, Q, K`: `10` points.
  - `Ace`: `1` or `11` points (automatically counted as `11` unless doing so pushes the hand over `21`).
- **Gameplay & Payout Flow:**
  1. **Wager:** Players lock in bets (`>= minStake`) before cards are dealt.
  2. **Initial Deal:** Each player receives 2 face-up cards; the Dealer receives 1 face-up card and 1 face-down hole card.
  3. **Player Turns:** Players choose **Hit** (draw another card), **Stand** (hold total), **Double Down**, **Split Pairs**, or **Insurance**:
     - **Double Down:** Match your original wager on your first 2 cards to receive **one and only one** additional card, then stand.
     - **Split Pairs:** If your first 2 cards have equal value, place a second equal bet to split into two independent hands (split Aces typically receive 1 card each, and 21 on a split Ace pays `1:1` rather than `3:2`).
     - **Insurance:** Optional side bet (up to `50%` of your main wager) offered when the Dealer's upcard is an Ace; pays `2:1` if the Dealer has Blackjack (or take **Even Money** `1:1` if you also hold Blackjack).
     - Exceeding `21` is an immediate **Bust** (player loses wager regardless of Dealer's hand).
  4. **Dealer Turn:** Dealer reveals the hole card and must **Hit** on `16` or less and **Stand** on `17` or higher.
  5. **Payouts:**
     - **Natural Blackjack** (initial 2 cards equal `21`): Pays `3:2` (`1.5x` profit) unless Dealer also has Blackjack (**Push**).
     - **Standard Win** (closer to `21` than Dealer, or Dealer busts): Pays `1:1` (`1x` profit).
     - **Insurance Win** (Dealer has Blackjack): Pays `2:1` on the insurance side bet.
     - **Push** (exact tie with Dealer): Original wager returned (`0` profit/loss).

---

## 4. Bluff (Cheat / I Doubt It)
- **Players:** 3 to 10 | **Deck:** Standard 52-card deck | **Engine:** Pot Engine (Stakes Variant)
- **Objective:** Be the first player to discard every card from your hand.
- **Gameplay & Stakes Flow:**
  1. **Ante:** Every active player puts `minStake` into the center pot before dealing.
  2. **Deal:** Entire deck is dealt evenly among all players.
  3. **Turn Sequence:** Starting with **Aces** and ascending (`A -> 2 -> 3 ... -> K -> A`), each player places 1 to 4 cards face-down in the center pile and declares the required rank (e.g., *"Two Sevens"*). Players may bluff by placing different ranks.
  4. **Calling "Bluff!":** Any opponent may challenge a play immediately before the next player acts:
     - **Liar Caught:** If the cards do not match the declared rank, the player who placed them picks up the entire center pile.
     - **Truthful Play:** If the cards match the declaration, the challenger picks up the entire center pile (and pays a `minStake` False-Call Penalty into the pot if enabled).
  5. **Winning the Pot:** The first player to reach `0` cards wins the round and claims the entire pot.