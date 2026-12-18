import { getApp, getApps, initializeApp } from 'firebase/app';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  initializeFirestore,
  limit,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  where,
  type Firestore,
  type Timestamp,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import {
  GAME_CONFIG,
  TRIVIA_BANK,
  calculateQuestionScore,
  calculateSettlementFine,
  computeProtagonistQuestionScoreFactor,
  getProtagonistAbility,
  getQuestionBonusMultiplier,
  type SettlementDetail,
  type TriviaQuestion,
} from '../shared/gameData';

export type PresenceStatus = 'LOBBY' | 'MATCHING' | 'IN_MATCH';
export type MpRoomPhase =
  | 'WAITING'
  | 'COUNTDOWN'
  | 'QUESTION'
  | 'REVEAL'
  | 'PUNISHMENT'
  | 'SUMMARY';

export interface MpPlayerSlot {
  name: string;
  protagonistId: string;
  cash: number;
  score: number;
  correctCount: number;
  streak: number;
  maxStreak: number;
  answeredIndex: number; // -1 if unanswered
  answeredAtMs: number;
  lastScoreDelta: number;
  lastAbilityTags: string[];
}

export interface MpSettlementDoc {
  scoreDiff: number;
  winnerMaxStreak: number;
  streakMultiplierHundredths: number;
  totalFine: number;
  rawFineBeforeDefense: number;
  fineReductionPct: number;
  correctDiff: number;
  isUltimateDefeat: boolean;
  ultimateReason: '' | 'CORRECT_DIFF' | 'FIVE_STREAK_BANKRUPT';
}

export interface FirestoreMpRoom {
  code: string;
  isPublic: boolean;
  stake: number;
  phase: MpRoomPhase;
  roundNumber: number;
  hostUid: string;
  guestUid: string;
  host: MpPlayerSlot;
  guest: MpPlayerSlot;
  pot: number;
  questionIds: string[];
  questionOrders: string[];
  questionIndex: number;
  questionStartedAtMs: number;
  revealCorrectIndex: number;
  winnerUid: string;
  bankruptedUid: string;
  endReason: '' | 'BANKRUPTCY' | 'POINTS' | 'TIE';
  settlement: MpSettlementDoc;
  punishHits: number;
  punishLog: string[];
  createdAt?: Timestamp | unknown;
  updatedAt?: Timestamp | unknown;
}

export interface OnlinePlayerInfo {
  uid: string;
  displayName: string;
  protagonistId: string;
  status: PresenceStatus;
  updatedAtMs: number;
}

export interface PresenceStats {
  onlineCount: number;
  matchingCount: number;
  openPublicRoomsCount: number;
  onlinePlayers: OnlinePlayerInfo[];
}

export type PokeKind = 'POKE' | 'INVITE';

export interface MultiplayerPoke {
  id: string;
  toUid: string;
  fromUid: string;
  fromName: string;
  fromProtagonistId: string;
  kind: PokeKind;
  roomCode: string;
  stake: number;
  createdAtMs: number;
  expiresAtMs: number;
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
function createMpFirestore(): Firestore {
  if (typeof window !== 'undefined') {
    try {
      return initializeFirestore(
        app,
        {
          experimentalForceLongPolling: true,
          experimentalLongPollingOptions: { timeoutSeconds: 20 },
        },
        firebaseConfig.firestoreDatabaseId,
      );
    } catch {
      // Fallback if Firestore instance was already initialized (e.g., module reload)
    }
  }
  return getFirestore(app, firebaseConfig.firestoreDatabaseId);
}
export const mpDb: Firestore = createMpFirestore();

const MP_SESSION_ID_KEY = 'super_quiz_mp_session_id_v1';
let fallbackSessionId: string | null = null;

function generateSessionId(): string {
  const chars = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  let suffix = '';
  for (let i = 0; i < 12; i++) {
    suffix += chars[Math.floor(Math.random() * chars.length)];
  }
  return `p_${suffix}`;
}

export function getOrCreateMpSessionId(): string {
  try {
    const existing = window.sessionStorage.getItem(MP_SESSION_ID_KEY);
    if (existing && /^[a-zA-Z0-9_-]{8,64}$/.test(existing)) {
      return existing;
    }
    const created = generateSessionId();
    window.sessionStorage.setItem(MP_SESSION_ID_KEY, created);
    return created;
  } catch {
    if (!fallbackSessionId) {
      fallbackSessionId = generateSessionId();
    }
    return fallbackSessionId;
  }
}

const TRIVIA_BY_ID = new Map<string, TriviaQuestion>(TRIVIA_BANK.map((q) => [q.id, q]));

const DEFAULT_MP_HAND_LINES = [
  '掌心清脆落下「啪！」一聲，這局分差可是實打實的教訓！',
  '手掌紮實揮下，提醒你下回合答題千萬別再猶豫！',
  '又是一記清脆掌聲，連線觀眾全都見證這一刻！',
  '破產懲罰毫不留情，記住連對中斷的代價吧！',
  '最後一掌乾淨收尾，服氣的話就再戰一局雪恥吧！',
];

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  let sessionId: string | null = null;
  try {
    sessionId = window.sessionStorage.getItem(MP_SESSION_ID_KEY) ?? fallbackSessionId;
  } catch {
    sessionId = fallbackSessionId;
  }
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: sessionId,
      email: null,
      emailVerified: null,
      isAnonymous: true,
      tenantId: null,
      providerInfo: [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

let connectionTested = false;
export async function testFirestoreConnection(): Promise<void> {
  if (connectionTested) return;
  connectionTested = true;
  try {
    await getDocFromServer(doc(mpDb, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      // Retry once after a brief delay in case the iframe network channel was still warming up
      await new Promise((resolve) => setTimeout(resolve, 1500));
      try {
        await getDocFromServer(doc(mpDb, 'test', 'connection'));
        return;
      } catch (retryError) {
        if (retryError instanceof Error && retryError.message.includes('the client is offline')) {
          console.error('Please check your Firebase configuration.');
        }
      }
    }
  }
}

void testFirestoreConnection();

function sanitizeDisplayName(name: string): string {
  const clean = name.trim().slice(0, 32);
  return clean || '挑戰者';
}

function sanitizeProtagonistId(id: string): string {
  const clean = id.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32);
  return clean || 'protag_1';
}

function makeEmptySlot(): MpPlayerSlot {
  return {
    name: '',
    protagonistId: '',
    cash: 0,
    score: 0,
    correctCount: 0,
    streak: 0,
    maxStreak: 0,
    answeredIndex: -1,
    answeredAtMs: 0,
    lastScoreDelta: 0,
    lastAbilityTags: [],
  };
}

function makeActiveSlot(name: string, protagonistId: string, cashAfterStake: number): MpPlayerSlot {
  return {
    name: sanitizeDisplayName(name),
    protagonistId: sanitizeProtagonistId(protagonistId),
    cash: Math.max(0, Math.round(cashAfterStake)),
    score: 0,
    correctCount: 0,
    streak: 0,
    maxStreak: 0,
    answeredIndex: -1,
    answeredAtMs: 0,
    lastScoreDelta: 0,
    lastAbilityTags: [],
  };
}

function makeEmptySettlement(): MpSettlementDoc {
  return {
    scoreDiff: 0,
    winnerMaxStreak: 0,
    streakMultiplierHundredths: 100,
    totalFine: 0,
    rawFineBeforeDefense: 0,
    fineReductionPct: 0,
    correctDiff: 0,
    isUltimateDefeat: false,
    ultimateReason: '',
  };
}

export function settlementDocToDetail(st: MpSettlementDoc): SettlementDetail | null {
  if (st.scoreDiff <= 0 && st.totalFine <= 0 && !st.isUltimateDefeat) return null;
  return {
    scoreDiff: st.scoreDiff,
    winnerMaxStreak: st.winnerMaxStreak,
    streakMultiplier: Number((st.streakMultiplierHundredths / 100).toFixed(2)),
    totalFine: st.totalFine,
    ...(st.fineReductionPct > 0
      ? {
          rawFineBeforeDefense: st.rawFineBeforeDefense,
          fineReductionRatio: st.fineReductionPct / 100,
        }
      : {}),
    correctDiff: st.correctDiff,
    isUltimateDefeat: st.isUltimateDefeat,
    ...(st.ultimateReason ? { ultimateReason: st.ultimateReason } : {}),
  };
}

export function encodeQuestionsForRoom(questions: TriviaQuestion[]): {
  questionIds: string[];
  questionOrders: string[];
} {
  const questionIds: string[] = [];
  const questionOrders: string[] = [];
  for (const q of questions) {
    const base = TRIVIA_BY_ID.get(q.id);
    questionIds.push(q.id);
    if (!base) {
      questionOrders.push('0,1,2,3');
      continue;
    }
    const perm = q.options.map((opt) => {
      const idx = base.options.indexOf(opt);
      return idx >= 0 ? idx : 0;
    });
    const validSet = new Set(perm);
    if (perm.length === 4 && validSet.size === 4) {
      questionOrders.push(perm.join(','));
    } else {
      questionOrders.push('0,1,2,3');
    }
  }
  return { questionIds, questionOrders };
}

export function resolveRoomQuestion(room: FirestoreMpRoom): TriviaQuestion | null {
  const qId = room.questionIds[room.questionIndex];
  if (!qId) return null;
  const base = TRIVIA_BY_ID.get(qId);
  if (!base) return null;
  const rawOrder = (room.questionOrders[room.questionIndex] || '0,1,2,3')
    .split(',')
    .map((n) => Number.parseInt(n, 10));
  const valid =
    rawOrder.length === 4 &&
    new Set(rawOrder).size === 4 &&
    rawOrder.every((n) => Number.isInteger(n) && n >= 0 && n <= 3);
  const order = valid ? rawOrder : [0, 1, 2, 3];
  const options: [string, string, string, string] = [
    base.options[order[0]],
    base.options[order[1]],
    base.options[order[2]],
    base.options[order[3]],
  ];
  const correctIndex = order.indexOf(base.correctIndex);
  return {
    ...base,
    options,
    correctIndex: correctIndex >= 0 ? correctIndex : 0,
  };
}

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 4; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

function extractTimestampMs(val: unknown): number {
  if (!val || typeof val !== 'object') return 0;
  const maybeTs = val as { toMillis?: () => number; seconds?: number };
  if (typeof maybeTs.toMillis === 'function') {
    return maybeTs.toMillis();
  }
  if (typeof maybeTs.seconds === 'number') {
    return maybeTs.seconds * 1000;
  }
  return 0;
}

export async function upsertPresence(
  uid: string,
  payload: { displayName: string; protagonistId: string; status: PresenceStatus },
): Promise<void> {
  const path = `mp_presence/${uid}`;
  const docRef = doc(mpDb, 'mp_presence', uid);
  const cleanName = sanitizeDisplayName(payload.displayName);
  const cleanProtag = sanitizeProtagonistId(payload.protagonistId);
  try {
    await runTransaction(mpDb, async (tx) => {
      const snap = await tx.get(docRef);
      if (!snap.exists()) {
        tx.set(docRef, {
          uid,
          displayName: cleanName,
          protagonistId: cleanProtag,
          status: payload.status,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        tx.update(docRef, {
          displayName: cleanName,
          protagonistId: cleanProtag,
          status: payload.status,
          updatedAt: serverTimestamp(),
        });
      }
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function removePresence(uid: string): Promise<void> {
  const path = `mp_presence/${uid}`;
  try {
    await deleteDoc(doc(mpDb, 'mp_presence', uid));
  } catch {
    // Best-effort cleanup on sign-out/unmount
  }
}

export function subscribePresenceStats(
  myUid: string,
  onStats: (stats: PresenceStats) => void,
  onConnectionChange?: (connected: boolean) => void,
): () => void {
  let latestOnlineUids = new Set<string>([myUid]);
  let latestOnlinePlayersMap = new Map<string, OnlinePlayerInfo>();
  let latestMatchingPresenceUids = new Set<string>();
  let latestWaitingHostUids = new Set<string>();
  let latestOpenPublicRooms = 0;

  const emit = () => {
    const matchingUnion = new Set<string>([
      ...latestMatchingPresenceUids,
      ...latestWaitingHostUids,
    ]);
    const onlineUnion = new Set<string>([myUid, ...latestOnlineUids, ...latestWaitingHostUids]);
    const players = Array.from(latestOnlinePlayersMap.values()).sort((a, b) => {
      if (a.uid === myUid && b.uid !== myUid) return -1;
      if (b.uid === myUid && a.uid !== myUid) return 1;
      const rank = (s: PresenceStatus) => (s === 'MATCHING' ? 0 : s === 'LOBBY' ? 1 : 2);
      const rDiff = rank(a.status) - rank(b.status);
      if (rDiff !== 0) return rDiff;
      return b.updatedAtMs - a.updatedAtMs;
    });
    onStats({
      onlineCount: Math.max(1, onlineUnion.size),
      matchingCount: matchingUnion.size,
      openPublicRoomsCount: latestOpenPublicRooms,
      onlinePlayers: players,
    });
  };

  const presenceQ = query(
    collection(mpDb, 'mp_presence'),
    where('status', 'in', ['LOBBY', 'MATCHING', 'IN_MATCH']),
    limit(100),
  );
  const unsubPresence = onSnapshot(
    presenceQ,
    (snapshot) => {
      onConnectionChange?.(true);
      const cutoff = Date.now() - 80_000;
      const nextOnline = new Set<string>();
      const nextPlayers = new Map<string, OnlinePlayerInfo>();
      const nextMatching = new Set<string>();
      snapshot.forEach((docSnap) => {
        const data = docSnap.data() as {
          uid?: string;
          displayName?: string;
          protagonistId?: string;
          status?: PresenceStatus;
          updatedAt?: unknown;
        };
        const updatedMs = extractTimestampMs(data.updatedAt);
        // serverTimestamp pending locally may read 0 briefly for self; keep active docs
        if (updatedMs === 0 || updatedMs >= cutoff) {
          const id = data.uid || docSnap.id;
          const status: PresenceStatus = data.status ?? 'LOBBY';
          nextOnline.add(id);
          nextPlayers.set(id, {
            uid: id,
            displayName: sanitizeDisplayName(data.displayName || '挑戰者'),
            protagonistId: sanitizeProtagonistId(data.protagonistId || 'protag_1'),
            status,
            updatedAtMs: updatedMs || Date.now(),
          });
          if (status === 'MATCHING') {
            nextMatching.add(id);
          }
        }
      });
      latestOnlineUids = nextOnline;
      latestOnlinePlayersMap = nextPlayers;
      latestMatchingPresenceUids = nextMatching;
      emit();
    },
    (error) => {
      onConnectionChange?.(false);
      handleFirestoreError(error, OperationType.LIST, 'mp_presence');
    },
  );

  const waitingRoomsQ = query(
    collection(mpDb, 'mp_rooms'),
    where('isPublic', '==', true),
    where('phase', '==', 'WAITING'),
    limit(50),
  );
  const unsubRooms = onSnapshot(
    waitingRoomsQ,
    (snapshot) => {
      const roomCutoff = Date.now() - 10 * 60_000;
      const hosts = new Set<string>();
      let count = 0;
      snapshot.forEach((docSnap) => {
        const data = docSnap.data() as { hostUid?: string; updatedAt?: unknown };
        const updatedMs = extractTimestampMs(data.updatedAt);
        if (updatedMs === 0 || updatedMs >= roomCutoff) {
          count += 1;
          if (data.hostUid) hosts.add(data.hostUid);
        }
      });
      latestWaitingHostUids = hosts;
      latestOpenPublicRooms = count;
      emit();
    },
    (error) => {
      onConnectionChange?.(false);
      handleFirestoreError(error, OperationType.LIST, 'mp_rooms');
    },
  );

  return () => {
    unsubPresence();
    unsubRooms();
  };
}

export async function createMpRoom(params: {
  uid: string;
  name: string;
  protagonistId: string;
  cash: number;
  stake: number;
  isPublic: boolean;
  questions: TriviaQuestion[];
  roundNumber?: number;
  explicitCode?: string;
}): Promise<FirestoreMpRoom> {
  const { questionIds, questionOrders } = encodeQuestionsForRoom(params.questions);
  if (questionIds.length !== GAME_CONFIG.QUESTIONS_PER_MATCH) {
    throw new Error('題庫抽選數量異常，請重試。');
  }
  const cleanCash = Math.max(0, Math.round(params.cash));
  if (cleanCash < params.stake) {
    throw new Error(`現金不足 $${params.stake}，無法開立房間。`);
  }

  for (let attempt = 0; attempt < 5; attempt++) {
    const code = (params.explicitCode || generateRoomCode()).toUpperCase();
    const docRef = doc(mpDb, 'mp_rooms', code);
    const path = `mp_rooms/${code}`;
    try {
      const existingSnap = await getDoc(docRef);
      if (existingSnap.exists()) {
        if (params.explicitCode) {
          throw new Error('再戰房間已存在，請直接加入。');
        }
        continue;
      }

      const roomPayload: Omit<FirestoreMpRoom, 'createdAt' | 'updatedAt'> & {
        createdAt: ReturnType<typeof serverTimestamp>;
        updatedAt: ReturnType<typeof serverTimestamp>;
      } = {
        code,
        isPublic: params.isPublic,
        stake: params.stake,
        phase: 'WAITING',
        roundNumber: params.roundNumber ?? 1,
        hostUid: params.uid,
        guestUid: '',
        host: makeActiveSlot(params.name, params.protagonistId, cleanCash - params.stake),
        guest: makeEmptySlot(),
        pot: params.stake,
        questionIds,
        questionOrders,
        questionIndex: 0,
        questionStartedAtMs: 0,
        revealCorrectIndex: -1,
        winnerUid: '',
        bankruptedUid: '',
        endReason: '',
        settlement: makeEmptySettlement(),
        punishHits: 0,
        punishLog: [],
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      await setDoc(docRef, roomPayload);
      return {
        ...roomPayload,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
    } catch (error) {
      if (error instanceof Error && error.message.includes('再戰房間已存在')) {
        throw error;
      }
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  }
  throw new Error('產生房間代碼失敗，請稍後再試。');
}

export async function joinMpRoomByCode(params: {
  roomCode: string;
  uid: string;
  name: string;
  protagonistId: string;
  cash: number;
}): Promise<FirestoreMpRoom> {
  const code = params.roomCode.trim().toUpperCase();
  if (!/^[A-Z0-9]{4,8}$/.test(code)) {
    throw new Error('請輸入正確的 4–8 碼英數字房號。');
  }
  const docRef = doc(mpDb, 'mp_rooms', code);
  const path = `mp_rooms/${code}`;
  const cleanCash = Math.max(0, Math.round(params.cash));

  try {
    const joined = await runTransaction(mpDb, async (tx) => {
      const snap = await tx.get(docRef);
      if (!snap.exists()) {
        throw new Error('找不到此房號，請確認房號是否正確或房間已關閉。');
      }
      const room = snap.data() as FirestoreMpRoom;
      if (room.hostUid === params.uid) {
        throw new Error('你已經是這個房間的房主囉。');
      }
      if (room.phase !== 'WAITING' || room.guestUid !== '') {
        throw new Error('該房間已經開戰或額滿，請換一個房號或使用快速配對。');
      }
      if (cleanCash < room.stake) {
        throw new Error(`你的現金不足該房賭注 $${room.stake.toLocaleString()}，無法加入。`);
      }

      const guestSlot = makeActiveSlot(params.name, params.protagonistId, cleanCash - room.stake);
      const nextPot = room.pot + room.stake;
      tx.update(docRef, {
        guestUid: params.uid,
        guest: guestSlot,
        pot: nextPot,
        phase: 'COUNTDOWN',
        updatedAt: serverTimestamp(),
      });

      return {
        ...room,
        guestUid: params.uid,
        guest: guestSlot,
        pot: nextPot,
        phase: 'COUNTDOWN' as const,
      };
    });
    return joined;
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('找不到此房號') ||
        error.message.includes('該房間已經') ||
        error.message.includes('現金不足') ||
        error.message.includes('你已經是這個房間'))
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function quickMatchMpRoom(params: {
  uid: string;
  name: string;
  protagonistId: string;
  cash: number;
  stake: number;
  questions: TriviaQuestion[];
}): Promise<FirestoreMpRoom> {
  const cleanCash = Math.max(0, Math.round(params.cash));
  if (cleanCash < params.stake) {
    throw new Error(`現金不足 $${params.stake.toLocaleString()}，無法參加此場賭注配對。`);
  }

  let candidateDocs: FirestoreMpRoom[] = [];
  try {
    const q = query(
      collection(mpDb, 'mp_rooms'),
      where('isPublic', '==', true),
      where('phase', '==', 'WAITING'),
      limit(20),
    );
    const snap = await getDocs(q);
    const cutoff = Date.now() - 8 * 60_000;
    snap.forEach((docSnap) => {
      const data = docSnap.data() as FirestoreMpRoom;
      const updatedMs = extractTimestampMs(data.updatedAt);
      if (
        data.hostUid !== params.uid &&
        data.guestUid === '' &&
        data.stake <= cleanCash &&
        (updatedMs === 0 || updatedMs >= cutoff)
      ) {
        candidateDocs.push(data);
      }
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'mp_rooms');
  }

  // Prefer matching the requested stake first
  candidateDocs.sort((a, b) => {
    const aExact = a.stake === params.stake ? 0 : 1;
    const bExact = b.stake === params.stake ? 0 : 1;
    return aExact - bExact;
  });

  for (const candidate of candidateDocs) {
    try {
      return await joinMpRoomByCode({
        roomCode: candidate.code,
        uid: params.uid,
        name: params.name,
        protagonistId: params.protagonistId,
        cash: cleanCash,
      });
    } catch {
      // Room was filled concurrently; try next candidate
    }
  }

  return createMpRoom({
    uid: params.uid,
    name: params.name,
    protagonistId: params.protagonistId,
    cash: cleanCash,
    stake: params.stake,
    isPublic: true,
    questions: params.questions,
  });
}

export function subscribeMpRoom(
  roomCode: string,
  onRoom: (room: FirestoreMpRoom | null) => void,
  onError?: (err: Error) => void,
): () => void {
  const docRef = doc(mpDb, 'mp_rooms', roomCode);
  return onSnapshot(
    docRef,
    (snap) => {
      if (!snap.exists()) {
        onRoom(null);
        return;
      }
      onRoom(snap.data() as FirestoreMpRoom);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, `mp_rooms/${roomCode}`);
      } catch (wrapped) {
        onError?.(wrapped instanceof Error ? wrapped : new Error('連線房間監聽中斷'));
      }
    },
  );
}

export async function startQuestionFromCountdown(roomCode: string): Promise<void> {
  const docRef = doc(mpDb, 'mp_rooms', roomCode);
  const path = `mp_rooms/${roomCode}`;
  try {
    await runTransaction(mpDb, async (tx) => {
      const snap = await tx.get(docRef);
      if (!snap.exists()) return;
      const room = snap.data() as FirestoreMpRoom;
      if (room.phase !== 'COUNTDOWN') return;
      tx.update(docRef, {
        phase: 'QUESTION',
        questionStartedAtMs: Date.now(),
        updatedAt: serverTimestamp(),
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function submitMpAnswer(
  roomCode: string,
  uid: string,
  optionIndex: number,
  clientRemainingMs?: number,
): Promise<void> {
  if (optionIndex < 0 || optionIndex > 3) return;
  const docRef = doc(mpDb, 'mp_rooms', roomCode);
  const path = `mp_rooms/${roomCode}`;
  try {
    await runTransaction(mpDb, async (tx) => {
      const snap = await tx.get(docRef);
      if (!snap.exists()) return;
      const room = snap.data() as FirestoreMpRoom;
      if (room.phase !== 'QUESTION') return;

      const safeAnsweredMs =
        typeof clientRemainingMs === 'number' && Number.isFinite(clientRemainingMs)
          ? Math.max(1, Math.min(GAME_CONFIG.QUESTION_TIME_MS, Math.round(clientRemainingMs)))
          : room.questionStartedAtMs > 0
            ? Math.max(
                1,
                Math.min(
                  GAME_CONFIG.QUESTION_TIME_MS,
                  GAME_CONFIG.QUESTION_TIME_MS - Math.max(0, Date.now() - room.questionStartedAtMs),
                ),
              )
            : GAME_CONFIG.QUESTION_TIME_MS;

      if (uid === room.hostUid && room.host.answeredIndex === -1) {
        tx.update(docRef, {
          host: {
            ...room.host,
            answeredIndex: optionIndex,
            answeredAtMs: safeAnsweredMs,
          },
          updatedAt: serverTimestamp(),
        });
      } else if (uid === room.guestUid && room.guest.answeredIndex === -1) {
        tx.update(docRef, {
          guest: {
            ...room.guest,
            answeredIndex: optionIndex,
            answeredAtMs: safeAnsweredMs,
          },
          updatedAt: serverTimestamp(),
        });
      }
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function revealMpQuestion(roomCode: string): Promise<void> {
  const docRef = doc(mpDb, 'mp_rooms', roomCode);
  const path = `mp_rooms/${roomCode}`;
  try {
    await runTransaction(mpDb, async (tx) => {
      const snap = await tx.get(docRef);
      if (!snap.exists()) return;
      const room = snap.data() as FirestoreMpRoom;
      if (room.phase !== 'QUESTION') return;

      const question = resolveRoomQuestion(room);
      if (!question) return;

      const qMult = getQuestionBonusMultiplier(room.questionIndex, room.questionIds.length);
      const scoreSlot = (slot: MpPlayerSlot): MpPlayerSlot => {
        const isCorrect = slot.answeredIndex === question.correctIndex;
        let remainingMs = 0;
        if (slot.answeredIndex !== -1 && slot.answeredAtMs > 0) {
          if (slot.answeredAtMs <= GAME_CONFIG.QUESTION_TIME_MS) {
            // Client passed remaining time directly (immune to cross-machine clock skew)
            remainingMs = slot.answeredAtMs;
          } else {
            // Legacy epoch timestamp fallback
            const elapsed =
              room.questionStartedAtMs > 0
                ? Math.max(0, slot.answeredAtMs - room.questionStartedAtMs)
                : GAME_CONFIG.QUESTION_TIME_MS;
            remainingMs = Math.max(
              0,
              Math.min(GAME_CONFIG.QUESTION_TIME_MS, GAME_CONFIG.QUESTION_TIME_MS - elapsed),
            );
          }
        }
        const nextStreak = isCorrect ? slot.streak + 1 : 0;
        const nextMaxStreak = Math.max(slot.maxStreak, nextStreak);
        const { factor, triggeredTags } = isCorrect
          ? computeProtagonistQuestionScoreFactor(slot.protagonistId, {
              category: question.category,
              remainingMs,
              newStreak: nextStreak,
              questionMultiplier: qMult,
            })
          : { factor: 1, triggeredTags: [] };
        const delta = isCorrect
          ? calculateQuestionScore(true, remainingMs, nextStreak, qMult, factor)
          : 0;
        return {
          ...slot,
          score: slot.score + delta,
          correctCount: slot.correctCount + (isCorrect ? 1 : 0),
          streak: nextStreak,
          maxStreak: nextMaxStreak,
          lastScoreDelta: delta,
          lastAbilityTags: triggeredTags.slice(0, 5),
        };
      };

      tx.update(docRef, {
        phase: 'REVEAL',
        host: scoreSlot(room.host),
        guest: scoreSlot(room.guest),
        revealCorrectIndex: question.correctIndex,
        updatedAt: serverTimestamp(),
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function advanceMpAfterReveal(roomCode: string): Promise<void> {
  const docRef = doc(mpDb, 'mp_rooms', roomCode);
  const path = `mp_rooms/${roomCode}`;
  try {
    await runTransaction(mpDb, async (tx) => {
      const snap = await tx.get(docRef);
      if (!snap.exists()) return;
      const room = snap.data() as FirestoreMpRoom;
      if (room.phase !== 'REVEAL') return;

      if (room.questionIndex + 1 < room.questionIds.length) {
        tx.update(docRef, {
          phase: 'QUESTION',
          questionIndex: room.questionIndex + 1,
          questionStartedAtMs: Date.now(),
          host: {
            ...room.host,
            answeredIndex: -1,
            answeredAtMs: 0,
            lastScoreDelta: 0,
            lastAbilityTags: [],
          },
          guest: {
            ...room.guest,
            answeredIndex: -1,
            answeredAtMs: 0,
            lastScoreDelta: 0,
            lastAbilityTags: [],
          },
          revealCorrectIndex: -1,
          updatedAt: serverTimestamp(),
        });
        return;
      }

      // Finalize match settlement
      if (room.host.score === room.guest.score) {
        tx.update(docRef, {
          phase: 'SUMMARY',
          host: { ...room.host, cash: room.host.cash + room.stake },
          guest: { ...room.guest, cash: room.guest.cash + room.stake },
          winnerUid: '',
          bankruptedUid: '',
          endReason: 'TIE',
          settlement: makeEmptySettlement(),
          punishHits: 0,
          punishLog: [],
          updatedAt: serverTimestamp(),
        });
        return;
      }

      const hostWon = room.host.score > room.guest.score;
      const winnerUid = hostWon ? room.hostUid : room.guestUid;
      const loserUid = hostWon ? room.guestUid : room.hostUid;
      const winnerSlot = hostWon ? room.host : room.guest;
      const loserSlot = hostWon ? room.guest : room.host;
      const loserAbility = getProtagonistAbility(loserSlot.protagonistId);

      const detail = calculateSettlementFine(
        winnerSlot.score,
        loserSlot.score,
        winnerSlot.maxStreak,
        {
          winnerCorrectCount: winnerSlot.correctCount,
          loserCorrectCount: loserSlot.correctCount,
          loserCashBeforeFine: loserSlot.cash,
          loserFineReductionRatio: loserAbility.fineDefenseReductionRatio,
        },
      );

      const collected = detail.isUltimateDefeat
        ? loserSlot.cash
        : Math.min(loserSlot.cash, detail.totalFine);
      const winnerFinalCash = winnerSlot.cash + room.pot + collected;
      const loserFinalCash = detail.isUltimateDefeat
        ? 0
        : Math.max(0, loserSlot.cash - detail.totalFine);
      const isPunished = loserFinalCash <= 0 || Boolean(detail.isUltimateDefeat);

      const nextHost: MpPlayerSlot = hostWon
        ? { ...room.host, cash: winnerFinalCash }
        : { ...room.host, cash: loserFinalCash };
      const nextGuest: MpPlayerSlot = hostWon
        ? { ...room.guest, cash: loserFinalCash }
        : { ...room.guest, cash: winnerFinalCash };

      const settlementDoc: MpSettlementDoc = {
        scoreDiff: detail.scoreDiff,
        winnerMaxStreak: detail.winnerMaxStreak,
        streakMultiplierHundredths: Math.round(detail.streakMultiplier * 100),
        totalFine: detail.totalFine,
        rawFineBeforeDefense: detail.rawFineBeforeDefense ?? detail.totalFine,
        fineReductionPct: Math.round((detail.fineReductionRatio ?? 0) * 100),
        correctDiff: detail.correctDiff ?? 0,
        isUltimateDefeat: Boolean(detail.isUltimateDefeat),
        ultimateReason: detail.ultimateReason ?? '',
      };

      tx.update(docRef, {
        phase: isPunished ? 'PUNISHMENT' : 'SUMMARY',
        host: nextHost,
        guest: nextGuest,
        winnerUid,
        bankruptedUid: isPunished ? loserUid : '',
        endReason: isPunished ? 'BANKRUPTCY' : 'POINTS',
        settlement: settlementDoc,
        punishHits: 0,
        punishLog: [],
        updatedAt: serverTimestamp(),
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function sendMpPunishStrike(
  roomCode: string,
  uid: string,
  description?: string,
): Promise<void> {
  const docRef = doc(mpDb, 'mp_rooms', roomCode);
  const path = `mp_rooms/${roomCode}`;
  try {
    await runTransaction(mpDb, async (tx) => {
      const snap = await tx.get(docRef);
      if (!snap.exists()) return;
      const room = snap.data() as FirestoreMpRoom;
      if (room.phase !== 'PUNISHMENT' || room.winnerUid !== uid) return;
      const maxHits = room.settlement.isUltimateDefeat
        ? GAME_CONFIG.ULTIMATE_PUNISH_HITS
        : GAME_CONFIG.MAX_PUNISH_HITS;
      if (room.punishHits >= maxHits) return;

      const nextHits = room.punishHits + 1;
      const fallback =
        DEFAULT_MP_HAND_LINES[Math.min(nextHits - 1, DEFAULT_MP_HAND_LINES.length - 1)] ??
        DEFAULT_MP_HAND_LINES[0];
      const cleanDesc = (description?.trim() || fallback).slice(0, 200);
      const entry = `第 ${nextHits} 掌：${cleanDesc}`.slice(0, 240);
      const nextLog = [...room.punishLog, entry].slice(-20);

      tx.update(docRef, {
        punishHits: nextHits,
        punishLog: nextLog,
        updatedAt: serverTimestamp(),
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function leaveOrForfeitMpRoom(roomCode: string, uid: string): Promise<void> {
  const docRef = doc(mpDb, 'mp_rooms', roomCode);
  const path = `mp_rooms/${roomCode}`;
  try {
    const snap = await getDoc(docRef);
    if (!snap.exists()) return;
    const room = snap.data() as FirestoreMpRoom;

    if (room.phase === 'WAITING' && room.hostUid === uid && room.guestUid === '') {
      await deleteDoc(docRef);
      return;
    }

    if (room.phase === 'COUNTDOWN' || room.phase === 'QUESTION' || room.phase === 'REVEAL') {
      await runTransaction(mpDb, async (tx) => {
        const curSnap = await tx.get(docRef);
        if (!curSnap.exists()) return;
        const cur = curSnap.data() as FirestoreMpRoom;
        if (
          cur.phase !== 'COUNTDOWN' &&
          cur.phase !== 'QUESTION' &&
          cur.phase !== 'REVEAL'
        ) {
          return;
        }
        const otherUid = uid === cur.hostUid ? cur.guestUid : cur.hostUid;
        tx.update(docRef, {
          phase: 'SUMMARY',
          host: { ...cur.host, cash: cur.host.cash + cur.stake },
          guest: { ...cur.guest, cash: cur.guest.cash + cur.stake },
          winnerUid: otherUid,
          endReason: 'TIE',
          updatedAt: serverTimestamp(),
        });
      });
    }
  } catch {
    // Best-effort cleanup on leave
  }
}

export async function requestRematchMpRoom(
  currentRoom: FirestoreMpRoom,
  params: {
    uid: string;
    name: string;
    protagonistId: string;
    cash: number;
    questions: TriviaQuestion[];
  },
): Promise<FirestoreMpRoom> {
  const base4 = currentRoom.code
    .replace(/R\d+$/, '')
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 4)
    .padEnd(4, 'X');
  const nextRound = currentRoom.roundNumber + 1;
  const nextCode = `${base4}R${nextRound}`;
  const nextDocRef = doc(mpDb, 'mp_rooms', nextCode);
  const snap = await getDoc(nextDocRef);
  if (snap.exists()) {
    const existing = snap.data() as FirestoreMpRoom;
    if (existing.phase === 'WAITING' && existing.hostUid !== params.uid) {
      return joinMpRoomByCode({
        roomCode: nextCode,
        uid: params.uid,
        name: params.name,
        protagonistId: params.protagonistId,
        cash: params.cash,
      });
    }
    return existing;
  }

  return createMpRoom({
    uid: params.uid,
    name: params.name,
    protagonistId: params.protagonistId,
    cash: params.cash,
    stake: currentRoom.stake,
    isPublic: false,
    questions: params.questions,
    roundNumber: nextRound,
    explicitCode: nextCode,
  });
}

function generatePokeId(): string {
  const chars = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  let suffix = '';
  for (let i = 0; i < 12; i++) {
    suffix += chars[Math.floor(Math.random() * chars.length)];
  }
  return `pk_${Date.now().toString(36)}_${suffix}`;
}

export async function sendMpPoke(params: {
  toUid: string;
  fromUid: string;
  fromName: string;
  fromProtagonistId: string;
  kind: PokeKind;
  roomCode?: string;
  stake?: number;
}): Promise<string> {
  if (!params.toUid || !params.fromUid || params.toUid === params.fromUid) {
    throw new Error('無法戳自己。');
  }
  const pokeId = generatePokeId();
  const path = `mp_pokes/${pokeId}`;
  const isInvite = params.kind === 'INVITE';
  const cleanRoomCode = isInvite
    ? (params.roomCode || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8)
    : '';
  const validStakes: readonly number[] = GAME_CONFIG.STAKE_OPTIONS;
  const cleanStake =
    isInvite && typeof params.stake === 'number' && validStakes.includes(params.stake)
      ? params.stake
      : isInvite
        ? GAME_CONFIG.STAKE_OPTIONS[0]
        : 0;

  if (isInvite && cleanRoomCode.length < 4) {
    throw new Error('邀請房號格式不正確。');
  }

  try {
    await setDoc(doc(mpDb, 'mp_pokes', pokeId), {
      id: pokeId,
      toUid: params.toUid,
      fromUid: params.fromUid,
      fromName: sanitizeDisplayName(params.fromName),
      fromProtagonistId: sanitizeProtagonistId(params.fromProtagonistId),
      kind: isInvite ? 'INVITE' : 'POKE',
      roomCode: cleanRoomCode,
      stake: cleanStake,
      createdAt: serverTimestamp(),
      expiresAtMs: Date.now() + 5 * 60_000,
    });
    return pokeId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export function subscribeIncomingPokes(
  myUid: string,
  onPokes: (pokes: MultiplayerPoke[]) => void,
  onError?: (err: Error) => void,
): () => void {
  const pokesQ = query(
    collection(mpDb, 'mp_pokes'),
    where('toUid', '==', myUid),
    limit(20),
  );
  return onSnapshot(
    pokesQ,
    (snapshot) => {
      const now = Date.now();
      const cutoff = now - 5 * 60_000;
      const items: MultiplayerPoke[] = [];
      snapshot.forEach((docSnap) => {
        const data = docSnap.data() as {
          id?: string;
          toUid?: string;
          fromUid?: string;
          fromName?: string;
          fromProtagonistId?: string;
          kind?: PokeKind;
          roomCode?: string;
          stake?: number;
          createdAt?: unknown;
          expiresAtMs?: number;
        };
        const createdAtMs = extractTimestampMs(data.createdAt);
        const expiresAtMs = typeof data.expiresAtMs === 'number' ? data.expiresAtMs : 0;
        const isFresh =
          (expiresAtMs > 0 && expiresAtMs >= now) ||
          createdAtMs === 0 ||
          createdAtMs >= cutoff;
        if (!isFresh || !data.fromUid || data.fromUid === myUid) return;
        items.push({
          id: data.id || docSnap.id,
          toUid: data.toUid || myUid,
          fromUid: data.fromUid,
          fromName: sanitizeDisplayName(data.fromName || '玩家'),
          fromProtagonistId: sanitizeProtagonistId(data.fromProtagonistId || 'protag_1'),
          kind: data.kind === 'INVITE' ? 'INVITE' : 'POKE',
          roomCode: typeof data.roomCode === 'string' ? data.roomCode : '',
          stake: typeof data.stake === 'number' ? data.stake : 0,
          createdAtMs: createdAtMs || now,
          expiresAtMs,
        });
      });
      items.sort((a, b) => b.createdAtMs - a.createdAtMs);
      onPokes(items.slice(0, 10));
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'mp_pokes');
      } catch (wrapped) {
        onError?.(wrapped instanceof Error ? wrapped : new Error('通知連線中斷'));
      }
    },
  );
}

export async function deleteMpPoke(pokeId: string): Promise<void> {
  if (!pokeId) return;
  try {
    await deleteDoc(doc(mpDb, 'mp_pokes', pokeId));
  } catch {
    // Best-effort cleanup
  }
}

