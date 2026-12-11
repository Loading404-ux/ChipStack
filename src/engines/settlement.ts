import type { GameSession, SettlementTransfer } from '../types/game';

export interface PlayerPnLEntry {
  id: string;
  name: string;
  initialDeposit: number;
  finalBalance: number;
  netPnL: number;
  isHouse?: boolean;
}

export function getRankedLeaderboard(session: GameSession): PlayerPnLEntry[] {
  const hasUnsettledBets = session.players.some((p) => p.currentRoundBet > 0);
  if (session.pot > 0 || hasUnsettledBets) {
    throw new Error('Cannot compute settlement while chips remain unsettled in pot or active bets.');
  }

  const entries: PlayerPnLEntry[] = session.players.map((p) => {
    if (p.isDealer && session.isPlayerDealer) {
      return {
        id: p.id,
        name: p.name,
        initialDeposit: p.initialDeposit,
        finalBalance: session.houseBalance,
        netPnL: session.houseBalance - p.initialDeposit,
      };
    }

    return {
      id: p.id,
      name: p.name,
      initialDeposit: p.initialDeposit,
      finalBalance: p.balance,
      netPnL: p.balance - p.initialDeposit,
    };
  });

  if (session.gameType === 'blackjack' && !session.isPlayerDealer) {
    entries.push({
      id: 'house',
      name: 'House',
      initialDeposit: 0,
      finalBalance: session.houseBalance,
      netPnL: session.houseBalance,
      isHouse: true,
    });
  }

  return entries.sort((a, b) => {
    if (b.netPnL !== a.netPnL) return b.netPnL - a.netPnL;
    if (b.finalBalance !== a.finalBalance) return b.finalBalance - a.finalBalance;
    return a.name.localeCompare(b.name);
  });
}

export function simplifyDebts(entries: PlayerPnLEntry[]): SettlementTransfer[] {
  const creditors = entries
    .filter((e) => e.netPnL > 0)
    .map((e) => ({ name: e.name, amount: e.netPnL }))
    .sort((a, b) => b.amount - a.amount);

  const debtors = entries
    .filter((e) => e.netPnL < 0)
    .map((e) => ({ name: e.name, amount: Math.abs(e.netPnL) }))
    .sort((a, b) => b.amount - a.amount);

  const transfers: SettlementTransfer[] = [];

  while (creditors.length > 0 && debtors.length > 0) {
    const creditor = creditors[0];
    const debtor = debtors[0];
    const transferAmount = Math.min(debtor.amount, creditor.amount);

    if (transferAmount > 0) {
      transfers.push({
        from: debtor.name,
        to: creditor.name,
        amount: transferAmount,
      });
    }

    debtor.amount -= transferAmount;
    creditor.amount -= transferAmount;

    if (debtor.amount === 0) {
      debtors.shift();
    } else {
      debtors.sort((a, b) => b.amount - a.amount);
    }

    if (creditor.amount === 0) {
      creditors.shift();
    } else {
      creditors.sort((a, b) => b.amount - a.amount);
    }
  }

  return transfers;
}
