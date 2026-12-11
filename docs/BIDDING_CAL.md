# BIDDING_CAL.md — ChipStack Mathematical Engine & Payout Specifications

> **IMPLEMENTATION RULE:** Every formula in this file must be implemented as pure, deterministic TypeScript functions inside `src/engines/` (`potEngine.ts`, `houseEngine.ts`, and `settlement.ts`) with full Vitest unit test coverage.

---

## 1. Global Conservation Invariants (Zero-Sum Checks)

At every state transition, the active engine must satisfy these conservation invariants:

- **Pot Games (`teen-patti`, `poker`, `bluff`):**
  $$\sum_{i=1}^{n} \text{player}_i.\text{balance} + \text{pot} = \sum_{i=1}^{n} \text{player}_i.\text{initialDeposit}$$

- **House Games (`blackjack`):**
  $$\sum_{i=1}^{n} \text{player}_i.\text{balance} + \text{houseBalance} = \sum_{i=1}^{n} \text{player}_i.\text{initialDeposit}$$
  *(Note: When `isPlayerDealer === true`, the designated dealer's `initialDeposit` is transferred into `houseBalance` at session start and excluded from the active player sum so total system chips remain invariant.)*

- **Negative-Balance Floor Guardrail:**
  - No action may ever leave `player.balance < 0`.
  - Whenever a required deduction $D > \text{player.balance}$, clamp the wager to $\text{actualWager} = \text{player.balance}$, deduct `player.balance` to `0`, add `actualWager` to `pot` and `player.totalRoundContribution`, and set `player.status = 'all-in'`.

---

## 2. Pot Engine Math (`src/engines/potEngine.ts`)

### A. Teen Patti (3 Patti) — Blind vs. Seen Multiplier Rules
Let $S_{\text{base}}$ (`session.currentStake`) track the current **Blind Stake Unit** for the table, initialized to `minStake` at the start of every round after collecting the Boot amount (`minStake` deducted from every player with `balance >= minStake`).

| Player Status | Action | Required Deduction ($D$) | Updated Table Stake ($S'_{\text{base}}$) | State Transition |
| :--- | :--- | :--- | :--- | :--- |
| `blind` | **Blind Call** | $D = S_{\text{base}}$ | $S'_{\text{base}} = S_{\text{base}}$ | Advances turn to next active player |
| `blind` | **Blind Raise (2x)** | $D = 2 \cdot S_{\text{base}}$ | $S'_{\text{base}} = 2 \cdot S_{\text{base}}$ | Advances turn to next active player |
| `blind` | **See Cards** | $D = 0$ | $S'_{\text{base}} = S_{\text{base}}$ | `status` becomes `'seen'`; player immediately acts at Seen rates |
| `seen` | **Chaal (Seen Call)** | $D = 2 \cdot S_{\text{base}}$ | $S'_{\text{base}} = S_{\text{base}}$ | Advances turn to next active player |
| `seen` | **Seen Raise (2x)** | $D = 4 \cdot S_{\text{base}}$ | $S'_{\text{base}} = 2 \cdot S_{\text{base}}$ | Advances turn to next active player |
| `seen` | **Side-Show Request** | $D = 2 \cdot S_{\text{base}}$ | $S'_{\text{base}} = S_{\text{base}}$ | Valid only if $\ge 3$ active players and previous active player is `'seen'`; prompts loser $\rightarrow$ `'folded'` |
| `blind` | **Show (2 left)** | $D = S_{\text{base}}$ | Round ends | Valid only when active (non-folded) players $= 2$; opens Winner Modal |
| `seen` | **Show (2 left)** | $D = 2 \cdot S_{\text{base}}$ | Round ends | Valid only when active (non-folded) players $= 2$; opens Winner Modal |

### B. Texas Hold'em Poker — Street & Blind Math
- **Round Initialization (Rotating `dealerIndex`):**
  - **Heads-Up (`2` active players):** Dealer posts Small Blind $B_{\text{SB}} = \lfloor \text{minStake} / 2 \rfloor$; opponent posts Big Blind $B_{\text{BB}} = \text{minStake}$.
  - **3+ Active Players:** Player at `(dealerIndex + 1) % n` posts $B_{\text{SB}}$; player at `(dealerIndex + 2) % n` posts $B_{\text{BB}}$.
  - Set `highestRoundBet = minStake`.
- **Player Betting Actions:**
  - **Check:** Valid only when `player.currentRoundBet === highestRoundBet` ($D = 0$).
  - **Call:** Deducts $D = \max(0,\; \text{highestRoundBet} - \text{player.currentRoundBet})$.
  - **Raise to Target $R$:** Requires $R \ge \text{highestRoundBet} + \text{minStake}$ (unless going `all-in`). Deducts $D = R - \text{player.currentRoundBet}$ and updates `highestRoundBet = R`.
- **Next Betting Street (`Pre-Flop -> Flop -> Turn -> River`):**
  - Resets `player.currentRoundBet = 0` for all players and sets `highestRoundBet = 0`, while preserving `pot` and `player.totalRoundContribution`.

### C. Short-Stack All-In & Side-Pot Isolation Algorithm
When one or more players go `all-in` with a smaller `totalRoundContribution` than deeper-stacked players:
1. Extract all players with `totalRoundContribution > 0` and sort them ascending by `totalRoundContribution`: $C_1 \le C_2 \le \dots \le C_m$.
2. Iterate through each unique contribution tier $C_j$ (with $C_0 = 0$):
   $$\text{LayerSize}_j = (C_j - C_{j-1}) \times \bigl|\{\text{player} \mid \text{player.totalRoundContribution} \ge C_j\}\bigr|$$
   $$\text{EligibleWinners}_j = \{\text{player} \mid \text{player.status} \notin \{\text{'folded'}, \text{'bust'}\} \;\land\; \text{player.totalRoundContribution} \ge C_j\}$$
3. Merge consecutive layers that share the exact same `EligibleWinners` set into a single discrete pot (`Main Pot`, `Side Pot 1`, `Side Pot 2`, ...).
4. **Split-Pot Remainder Rule:** When a pot $P$ is awarded to $W$ tied winners, each winner receives $\lfloor P / W \rfloor$, and the odd remainder $P \bmod W$ goes to the eligible winner seated closest clockwise to `dealerIndex`.

### D. Bluff (Stakes Variant) Formulas
- **Round Ante:** At round start, every player with `balance >= minStake` deducts `minStake` into `pot`. (Players with `0 < balance < minStake` contribute their remaining `balance` as `all-in`.)
- **False Challenge Penalty (Optional Toggle):** When player $i$ wrongly calls `"Bluff!"`, deduct $D = \min(\text{minStake},\; \text{player}_i.\text{balance})$ into `pot`.
- **Hand Win:** Selected winner claims the entire `pot` (`player.balance += pot`, `pot = 0`).

---

## 3. House Engine Math (`src/engines/houseEngine.ts`) — Blackjack

At the start of a hand, each active player places a wager $B_i$ (`minStake <= B_i <= player.balance`), immediately deducted from `player.balance` and held in `player.currentRoundBet`.

| Hand Outcome | Player Balance Delta | House Balance Delta | Payout Ratio |
| :--- | :--- | :--- | :--- |
| **Win (Standard)** | $+2 B_i$ | $-B_i$ | `1:1` (Original bet returned + $1\times$ profit) |
| **Natural Blackjack** | $+B_i + \lfloor 1.5 \cdot B_i \rfloor$ | $-\lfloor 1.5 \cdot B_i \rfloor$ | `3:2` (Original bet returned + $1.5\times$ profit) |
| **Push (Tie)** | $+B_i$ | $0$ | `1:0` (Original bet refunded; zero net change) |
| **Lose / Bust** | $0$ | $+B_i$ | House collects player wager $B_i$ |

- **Assigned Player Dealer Guardrail:** If `isPlayerDealer === true` and `houseBalance` drops below the total potential payout liability of active bets (or hits `0`), trigger a prompt to either re-buy the Dealer stack, rotate the Dealer role to another player, or switch to `Infinite House Bank` mode.

---

## 4. Round Reset & End-Game Settlement (`src/engines/settlement.ts`)

### A. Between-Round Cleanup
After any pot award or Blackjack round resolution:
1. Set `pot = 0`, `currentRoundBet = 0`, and `totalRoundContribution = 0` for all players.
2. Players with `balance === 0` transition to `status = 'bust'`.
3. Players with `balance > 0` reset to `status = 'blind'` (in Teen Patti) or `status = 'active'` (in Poker, Blackjack, Bluff).
4. Advance `dealerIndex = (dealerIndex + 1) % players.length` (skipping `'bust'` seats) and increment `roundNumber += 1`.

### B. Leaderboard & Greedy Debt-Simplification Algorithm
1. **Net Profit / Loss Calculation:**
   $$\text{Net}_i = \text{player}_i.\text{balance} - \text{player}_i.\text{initialDeposit}$$
   *(In Blackjack with `isPlayerDealer === false`, include `House` as a virtual participant with $\text{Net}_{\text{House}} = \text{houseBalance}$.)*
2. **Leaderboard Ranking:**
   - Sort players descending by $\text{Net}_i$ (tie-breaker: higher final `balance`, then alphabetical by `name`).
3. **Minimum-Transfer Settlement (`Who Pays Whom`):**
   - Partition participants with $\text{Net}_i \neq 0$ into:
     - `creditors`: $\text{Net}_c > 0$, sorted descending by $\text{Net}_c$.
     - `debtors`: $\text{Net}_d < 0$, sorted descending by $|\text{Net}_d|$.
   - Loop while both arrays are non-empty:
     - Let $c = \text{creditors}[0]$ and $d = \text{debtors}[0]$.
     - Compute transfer amount:
       $$T = \min(|\text{Net}_d|,\; \text{Net}_c)$$
     - Record settlement transfer: `{ from: d.name, to: c.name, amount: T }`.
     - Update $\text{Net}_d \leftarrow \text{Net}_d + T$ and $\text{Net}_c \leftarrow \text{Net}_c - T$.
     - Pop any participant whose remaining $|\text{Net}| = 0$ and re-sort if needed.