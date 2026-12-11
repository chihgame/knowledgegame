import type { SettlementDetail, TriviaCategory } from './gameData.ts';

export type RoomPhase =
  | 'WAITING'
  | 'COUNTDOWN'
  | 'QUESTION'
  | 'REVEAL'
  | 'PUNISHMENT'
  | 'SUMMARY';

export interface PlayerSlot {
  id: string;
  name: string;
  cash: number;
  score: number;
  correctCount: number;
  streak: number;
  maxStreak: number;
  answeredIndex: number | null;
  answeredAtMs: number | null;
  lastScoreDelta: number;
  connected: boolean;
}

export interface ClientQuestionPayload {
  id: string;
  category: TriviaCategory;
  question: string;
  options: [string, string, string, string];
}

export interface RevealPayload {
  correctIndex: number;
  explanation: string;
}

export interface PublicRoomState {
  code: string;
  isPublic: boolean;
  stake: number;
  pot: number;
  phase: RoomPhase;
  players: PlayerSlot[];
  questionIndex: number;
  totalQuestions: number;
  questionStartedAt: number | null;
  questionDurationMs: number;
  currentQuestion: ClientQuestionPayload | null;
  revealData: RevealPayload | null;
  winnerId: string | null;
  bankruptedPlayerId: string | null;
  endReason: 'BANKRUPTCY' | 'POINTS' | 'TIE' | 'OPPONENT_LEFT' | null;
  settlementDetail: SettlementDetail | null;
  punishHits: number;
  maxPunishHits: number;
  punishLog: string[];
}

export type ClientMessage =
  | { type: 'auth'; name: string; cash: number }
  | { type: 'sync_cash'; cash: number }
  | { type: 'room:create'; stake: number; isPublic?: boolean }
  | { type: 'room:join'; code: string }
  | { type: 'match:quick'; stake: number }
  | { type: 'room:leave' }
  | { type: 'answer:submit'; optionIndex: number }
  | { type: 'punish:hit'; description?: string }
  | { type: 'match:rematch' };

export type ServerMessage =
  | { type: 'welcome'; clientId: string; onlineCount: number; openRoomsCount: number }
  | { type: 'lobby:stats'; onlineCount: number; openRoomsCount: number }
  | { type: 'room:state'; room: PublicRoomState }
  | { type: 'room:closed'; reason: string }
  | { type: 'punish:fx'; hits: number; maxHits: number; logEntry: string }
  | { type: 'error'; message: string };
