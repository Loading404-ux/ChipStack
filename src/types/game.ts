export type GameType = 'teen-patti' | 'poker' | 'blackjack' | 'bluff';

export type EngineMode = 'pot' | 'house';

export type PlayerStatus =
  | 'blind'
  | 'seen'
  | 'active'
  | 'folded'
  | 'all-in'
  | 'bust';

export type PokerStreet = 'pre-flop' | 'flop' | 'turn' | 'river';

export interface SplitHand {
  id: string;
  name: string;
  bet: number;
}

export interface Player {
  id: string;
  name: string;
  balance: number;
  initialDeposit: number;
  status: PlayerStatus;
  currentRoundBet: number;
  totalRoundContribution: number;
  insuranceBet?: number;
  splitHands?: SplitHand[];
  isDealer?: boolean;
}

export interface GameSession {
  id: string;
  gameType: GameType;
  engineMode: EngineMode;
  players: Player[];
  minStake: number;
  currentStake: number;
  pot: number;
  houseBalance: number;
  isPlayerDealer: boolean;
  dealerIndex: number;
  activePlayerIndex: number;
  roundNumber: number;
  highestRoundBet: number;
  street?: PokerStreet;
  isEnded: boolean;
}

export interface SettlementTransfer {
  from: string;
  to: string;
  amount: number;
}

export interface HandRankItem {
  rank: number;
  name: string;
  example: string;
  description: string;
}

export interface GameRuleSpec {
  id: GameType;
  title: string;
  subtitle: string;
  engineMode: EngineMode;
  engineLabel: 'Pot Game' | 'House Game';
  playerRange: string;
  minPlayers: number;
  maxPlayers: number;
  deck: string;
  objective: string;
  defaultDeposit: number;
  defaultMinStake: number;
  rankingsHeading?: string;
  cardValues?: { label: string; value: string }[];
  specialMoves?: { name: string; summary: string }[];
  handRankings: HandRankItem[];
  bettingFlow: string[];
}
