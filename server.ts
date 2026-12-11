import express from 'express';
import http from 'http';
import path from 'path';
import fs from 'fs/promises';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import {
  GAME_CONFIG,
  calculateQuestionScore,
  calculateSettlementFine,
  createShuffledQuestionDeck,
  getQuestionBonusMultiplier,
  pickFairMatchQuestions,
  type SettlementDetail,
  type TriviaQuestion,
} from './src/shared/gameData.ts';
import type {
  ClientMessage,
  PlayerSlot,
  PublicRoomState,
  RevealPayload,
  RoomPhase,
  ServerMessage,
} from './src/shared/protocol.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface ClientSession {
  id: string;
  ws: WebSocket;
  name: string;
  cash: number;
  roomCode: string | null;
}

interface InternalRoom {
  code: string;
  isPublic: boolean;
  stake: number;
  pot: number;
  phase: RoomPhase;
  players: PlayerSlot[];
  questions: TriviaQuestion[];
  questionIndex: number;
  questionStartedAt: number | null;
  revealData: RevealPayload | null;
  winnerId: string | null;
  bankruptedPlayerId: string | null;
  endReason: 'BANKRUPTCY' | 'POINTS' | 'TIE' | 'OPPONENT_LEFT' | null;
  settlementDetail: SettlementDetail | null;
  punishHits: number;
  maxPunishHits: number;
  punishLog: string[];
  recentQuestionIds: string[];
  timer: ReturnType<typeof setTimeout> | null;
}

const DEFAULT_HAND_DESCRIPTIONS = [
  '掌心清脆落下「啪！」一聲，提醒對方連對不能斷！',
  '手掌力道十足地揮下，對方臉紅直喊不敢再答錯！',
  '又是一記響亮手掌拍擊，全場觀眾都聽得一清二楚！',
  '掌風呼嘯而過，分差被拉開的代價果然沉重！',
  '最後一掌乾淨俐落收尾，乖乖記住這份教訓吧！',
];

const clients = new Map<string, ClientSession>();
const rooms = new Map<string, InternalRoom>();
let serverQuestionDeck: string[] = createShuffledQuestionDeck(Date.now());
let serverRecentQuestionIds: string[] = [];

function generateId(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}`;
}

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 4; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return rooms.has(code) ? generateRoomCode() : code;
}

function sanitizeStake(stake: number): number {
  const valid = GAME_CONFIG.STAKE_OPTIONS.find((s) => s === stake);
  return valid ?? GAME_CONFIG.STAKE_OPTIONS[0];
}

function buildInsufficientStakeMsg(cash: number, stake: number): string {
  if (cash <= 0) {
    return `目前現金 $0（已破產），請先領取 $${GAME_CONFIG.RESCUE_CASH} 重振資金！`;
  }
  const shortBy = Math.max(0, stake - cash);
  if (cash < GAME_CONFIG.RESCUE_CASH) {
    return `目前資金 $${cash.toLocaleString()} 不足賭注 $${stake.toLocaleString()}（尚差 $${shortBy.toLocaleString()}），可改選較低賭注或領取重振資金。`;
  }
  return `目前資金 $${cash.toLocaleString()} 不足賭注 $${stake.toLocaleString()}（尚差 $${shortBy.toLocaleString()}），非破產狀態，請改選較低賭注或先累積資金。`;
}

function sendToClient(session: ClientSession | undefined, payload: ServerMessage) {
  if (!session || session.ws.readyState !== WebSocket.OPEN) return;
  session.ws.send(JSON.stringify(payload));
}

function toPublicRoom(room: InternalRoom): PublicRoomState {
  const q = room.questions[room.questionIndex] ?? null;
  const showQuestion = room.phase === 'QUESTION' || room.phase === 'REVEAL';
  return {
    code: room.code,
    isPublic: room.isPublic,
    stake: room.stake,
    pot: room.pot,
    phase: room.phase,
    players: room.players.map((p) => ({ ...p })),
    questionIndex: room.questionIndex,
    totalQuestions: room.questions.length || GAME_CONFIG.QUESTIONS_PER_MATCH,
    questionStartedAt: room.questionStartedAt,
    questionDurationMs: GAME_CONFIG.QUESTION_TIME_MS,
    currentQuestion:
      showQuestion && q
        ? {
            id: q.id,
            category: q.category,
            question: q.question,
            options: q.options,
          }
        : null,
    revealData: room.revealData,
    winnerId: room.winnerId,
    bankruptedPlayerId: room.bankruptedPlayerId,
    endReason: room.endReason,
    settlementDetail: room.settlementDetail,
    punishHits: room.punishHits,
    maxPunishHits: room.maxPunishHits,
    punishLog: [...room.punishLog],
  };
}

function broadcastRoom(room: InternalRoom) {
  const state = toPublicRoom(room);
  for (const player of room.players) {
    const session = clients.get(player.id);
    sendToClient(session, { type: 'room:state', room: state });
  }
}

function broadcastLobbyStats() {
  const openRoomsCount = Array.from(rooms.values()).filter(
    (r) => r.isPublic && r.phase === 'WAITING' && r.players.length < 2,
  ).length;
  const msg: ServerMessage = {
    type: 'lobby:stats',
    onlineCount: clients.size,
    openRoomsCount,
  };
  for (const client of clients.values()) {
    sendToClient(client, msg);
  }
}

function clearRoomTimer(room: InternalRoom) {
  if (room.timer) {
    clearTimeout(room.timer);
    room.timer = null;
  }
}

function startMatch(room: InternalRoom) {
  clearRoomTimer(room);
  const seedHint =
    Date.now() ^
    room.code
      .split('')
      .reduce((acc, ch) => ((acc << 5) - acc + ch.charCodeAt(0)) | 0, 0);
  const { questions, nextDeck, nextRecentIds } = pickFairMatchQuestions(
    serverQuestionDeck,
    GAME_CONFIG.QUESTIONS_PER_MATCH,
    seedHint,
    serverRecentQuestionIds,
  );
  serverQuestionDeck = nextDeck;
  serverRecentQuestionIds = nextRecentIds;
  room.questions = questions;
  room.recentQuestionIds = nextRecentIds;
  room.questionIndex = 0;
  room.revealData = null;
  room.winnerId = null;
  room.bankruptedPlayerId = null;
  room.endReason = null;
  room.settlementDetail = null;
  room.punishHits = 0;
  room.maxPunishHits = GAME_CONFIG.MAX_PUNISH_HITS;
  room.punishLog = [];
  room.pot = room.stake * 2;

  for (const p of room.players) {
    const session = clients.get(p.id);
    const currentCash = session ? session.cash : p.cash;
    const adjusted = currentCash <= 0 ? GAME_CONFIG.RESCUE_CASH : currentCash;
    p.cash = Math.max(0, adjusted - room.stake);
    if (session) session.cash = p.cash;
    p.score = 0;
    p.correctCount = 0;
    p.streak = 0;
    p.maxStreak = 0;
    p.answeredIndex = null;
    p.answeredAtMs = null;
    p.lastScoreDelta = 0;
  }

  room.phase = 'COUNTDOWN';
  broadcastRoom(room);
  broadcastLobbyStats();

  room.timer = setTimeout(() => {
    beginQuestion(room);
  }, 2400);
}

function beginQuestion(room: InternalRoom) {
  clearRoomTimer(room);
  if (room.players.length < 2) return;

  room.phase = 'QUESTION';
  room.questionStartedAt = Date.now();
  room.revealData = null;
  for (const p of room.players) {
    p.answeredIndex = null;
    p.answeredAtMs = null;
    p.lastScoreDelta = 0;
  }
  broadcastRoom(room);

  room.timer = setTimeout(() => {
    resolveCurrentQuestion(room);
  }, GAME_CONFIG.QUESTION_TIME_MS + 150);
}

function resolveCurrentQuestion(room: InternalRoom) {
  clearRoomTimer(room);
  if (room.phase !== 'QUESTION') return;
  const q = room.questions[room.questionIndex];
  if (!q) return;

  const startedAt = room.questionStartedAt ?? Date.now();
  const questionMultiplier = getQuestionBonusMultiplier(
    room.questionIndex,
    room.questions.length,
  );

  for (const p of room.players) {
    const isTimeout = p.answeredIndex === null;
    const isCorrect = !isTimeout && p.answeredIndex === q.correctIndex;
    const elapsed = p.answeredAtMs !== null ? p.answeredAtMs - startedAt : GAME_CONFIG.QUESTION_TIME_MS;
    const remaining = Math.max(0, GAME_CONFIG.QUESTION_TIME_MS - elapsed);

    if (isCorrect) {
      p.correctCount += 1;
      p.streak += 1;
      if (p.streak > p.maxStreak) p.maxStreak = p.streak;
      const pts = calculateQuestionScore(true, remaining, p.streak, questionMultiplier);
      p.score += pts;
      p.lastScoreDelta = pts;
    } else {
      p.streak = 0;
      p.lastScoreDelta = 0;
    }
  }

  room.phase = 'REVEAL';
  room.revealData = {
    correctIndex: q.correctIndex,
    explanation: q.explanation,
  };
  broadcastRoom(room);

  room.timer = setTimeout(() => {
    if (room.questionIndex + 1 < room.questions.length) {
      room.questionIndex += 1;
      beginQuestion(room);
    } else {
      finishMatchByScore(room);
    }
  }, 2400);
}

function finishMatchByScore(room: InternalRoom) {
  clearRoomTimer(room);
  const [p1, p2] = room.players;
  if (!p1 || !p2) return;

  if (p1.score === p2.score) {
    for (const p of room.players) {
      p.cash += room.stake;
      const session = clients.get(p.id);
      if (session) session.cash = p.cash;
    }
    room.winnerId = null;
    room.bankruptedPlayerId = null;
    room.endReason = 'TIE';
    room.settlementDetail = null;
    room.phase = 'SUMMARY';
    broadcastRoom(room);
    return;
  }

  const winner = p1.score > p2.score ? p1 : p2;
  const loser = p1.score > p2.score ? p2 : p1;

  const detail = calculateSettlementFine(winner.score, loser.score, winner.maxStreak, {
    winnerCorrectCount: winner.correctCount,
    loserCorrectCount: loser.correctCount,
    loserCashBeforeFine: loser.cash,
  });
  const actualCollected = detail.isUltimateDefeat
    ? loser.cash
    : Math.min(loser.cash, detail.totalFine);
  loser.cash = detail.isUltimateDefeat ? 0 : Math.max(0, loser.cash - detail.totalFine);
  winner.cash += room.pot + actualCollected;

  const wSession = clients.get(winner.id);
  if (wSession) wSession.cash = winner.cash;
  const lSession = clients.get(loser.id);
  if (lSession) lSession.cash = loser.cash;

  room.winnerId = winner.id;
  room.settlementDetail = detail;

  if (loser.cash <= 0 || detail.isUltimateDefeat) {
    loser.cash = 0;
    if (lSession) lSession.cash = 0;
    room.bankruptedPlayerId = loser.id;
    room.endReason = 'BANKRUPTCY';
    room.phase = 'PUNISHMENT';
    room.punishHits = 0;
    room.maxPunishHits = detail.isUltimateDefeat
      ? GAME_CONFIG.ULTIMATE_PUNISH_HITS
      : GAME_CONFIG.MAX_PUNISH_HITS;
    room.punishLog = [];
  } else {
    room.bankruptedPlayerId = null;
    room.endReason = 'POINTS';
    room.phase = 'SUMMARY';
  }
  broadcastRoom(room);
}

function leaveRoom(session: ClientSession) {
  if (!session.roomCode) return;
  const room = rooms.get(session.roomCode);
  session.roomCode = null;
  if (!room) return;

  clearRoomTimer(room);
  room.players = room.players.filter((p) => p.id !== session.id);

  if (room.players.length === 0) {
    rooms.delete(room.code);
  } else {
    const remaining = room.players[0];
    if (room.phase === 'COUNTDOWN' || room.phase === 'QUESTION' || room.phase === 'REVEAL') {
      remaining.cash += room.pot;
      const remSession = clients.get(remaining.id);
      if (remSession) remSession.cash = remaining.cash;
      room.winnerId = remaining.id;
      room.endReason = 'OPPONENT_LEFT';
      room.phase = 'SUMMARY';
      broadcastRoom(room);
    } else {
      room.phase = 'WAITING';
      room.pot = 0;
      room.winnerId = null;
      room.bankruptedPlayerId = null;
      room.endReason = null;
      room.settlementDetail = null;
      broadcastRoom(room);
    }
  }
  broadcastLobbyStats();
}

const GALLERY_OVERRIDES_FILE = path.resolve(__dirname, 'data', 'gallery_overrides.json');
const GALLERY_PASSCODE = 'abcc';

async function readServerGalleryOverrides(): Promise<{
  initialized: boolean;
  overrides: Record<string, unknown>;
}> {
  try {
    const raw = await fs.readFile(GALLERY_OVERRIDES_FILE, 'utf8');
    const parsed = JSON.parse(raw) as unknown;
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return { initialized: true, overrides: parsed as Record<string, unknown> };
    }
    return { initialized: true, overrides: {} };
  } catch (err) {
    if ((err as NodeJS.ErrnoException)?.code === 'ENOENT') {
      return { initialized: false, overrides: {} };
    }
    return { initialized: false, overrides: {} };
  }
}

async function writeServerGalleryOverrides(overrides: Record<string, unknown>): Promise<void> {
  await fs.mkdir(path.dirname(GALLERY_OVERRIDES_FILE), { recursive: true });
  await fs.writeFile(GALLERY_OVERRIDES_FILE, JSON.stringify(overrides, null, 2), 'utf8');
}

async function createServer() {
  const app = express();
  app.use(express.json({ limit: '25mb' }));

  app.get('/api/health', (_req, res) => {
    const openRoomsCount = Array.from(rooms.values()).filter(
      (r) => r.isPublic && r.phase === 'WAITING' && r.players.length < 2,
    ).length;
    res.json({
      ok: true,
      onlineCount: clients.size,
      openRoomsCount,
    });
  });

  app.get('/api/gallery-overrides', async (_req, res) => {
    const data = await readServerGalleryOverrides();
    res.json(data);
  });

  app.put('/api/gallery-overrides', async (req, res) => {
    const passcode = req.header('x-gallery-passcode');
    if (passcode !== GALLERY_PASSCODE) {
      res.status(403).json({ error: '藝廊授權驗證失敗' });
      return;
    }
    const payload = req.body?.overrides;
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      res.status(400).json({ error: '無效的藝廊設定資料' });
      return;
    }
    try {
      await writeServerGalleryOverrides(payload as Record<string, unknown>);
      res.json({ ok: true });
    } catch {
      res.status(500).json({ error: '寫入伺服器圖庫設定失敗' });
    }
  });

  app.delete('/api/gallery-overrides', async (req, res) => {
    const passcode = req.header('x-gallery-passcode');
    if (passcode !== GALLERY_PASSCODE) {
      res.status(403).json({ error: '藝廊授權驗證失敗' });
      return;
    }
    try {
      await writeServerGalleryOverrides({});
      res.json({ ok: true });
    } catch {
      res.status(500).json({ error: '重設伺服器圖庫設定失敗' });
    }
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws) => {
    const clientId = generateId('p');
    const session: ClientSession = {
      id: clientId,
      ws,
      name: `挑戰者_${clientId.slice(-4).toUpperCase()}`,
      cash: GAME_CONFIG.INITIAL_CASH,
      roomCode: null,
    };
    clients.set(clientId, session);

    const openRoomsCount = Array.from(rooms.values()).filter(
      (r) => r.isPublic && r.phase === 'WAITING' && r.players.length < 2,
    ).length;
    sendToClient(session, {
      type: 'welcome',
      clientId,
      onlineCount: clients.size,
      openRoomsCount,
    });
    broadcastLobbyStats();

    ws.on('message', (raw) => {
      let msg: ClientMessage;
      try {
        msg = JSON.parse(raw.toString()) as ClientMessage;
      } catch {
        sendToClient(session, { type: 'error', message: '無效的連線訊息格式' });
        return;
      }

      if (msg.type === 'auth') {
        const cleanName = String(msg.name || '').trim().slice(0, 14);
        if (cleanName) session.name = cleanName;
        if (typeof msg.cash === 'number' && Number.isFinite(msg.cash)) {
          session.cash = Math.max(0, Math.min(999999, Math.floor(msg.cash)));
        }
        return;
      }

      if (msg.type === 'sync_cash') {
        if (typeof msg.cash === 'number' && Number.isFinite(msg.cash)) {
          session.cash = Math.max(0, Math.min(999999, Math.floor(msg.cash)));
        }
        return;
      }

      if (msg.type === 'room:leave') {
        leaveRoom(session);
        return;
      }

      if (msg.type === 'room:create') {
        leaveRoom(session);
        const stake = sanitizeStake(msg.stake);
        if (session.cash < stake) {
          sendToClient(session, {
            type: 'error',
            message: buildInsufficientStakeMsg(session.cash, stake),
          });
          return;
        }
        const code = generateRoomCode();
        const room: InternalRoom = {
          code,
          isPublic: Boolean(msg.isPublic),
          stake,
          pot: 0,
          phase: 'WAITING',
          players: [
            {
              id: session.id,
              name: session.name,
              cash: session.cash,
              score: 0,
              correctCount: 0,
              streak: 0,
              maxStreak: 0,
              answeredIndex: null,
              answeredAtMs: null,
              lastScoreDelta: 0,
              connected: true,
            },
          ],
          questions: [],
          questionIndex: 0,
          questionStartedAt: null,
          revealData: null,
          winnerId: null,
          bankruptedPlayerId: null,
          endReason: null,
          settlementDetail: null,
          punishHits: 0,
          maxPunishHits: GAME_CONFIG.MAX_PUNISH_HITS,
          punishLog: [],
          recentQuestionIds: [],
          timer: null,
        };
        rooms.set(code, room);
        session.roomCode = code;
        broadcastRoom(room);
        broadcastLobbyStats();
        return;
      }

      if (msg.type === 'room:join') {
        const targetCode = String(msg.code || '').trim().toUpperCase();
        const room = rooms.get(targetCode);
        if (!room) {
          sendToClient(session, { type: 'error', message: `找不到房號「${targetCode}」` });
          return;
        }
        if (room.players.length >= 2 || room.phase !== 'WAITING') {
          sendToClient(session, { type: 'error', message: '該房間已滿或已開局' });
          return;
        }
        if (session.cash < room.stake) {
          sendToClient(session, {
            type: 'error',
            message: buildInsufficientStakeMsg(session.cash, room.stake),
          });
          return;
        }
        leaveRoom(session);
        session.roomCode = room.code;
        room.players.push({
          id: session.id,
          name: session.name,
          cash: session.cash,
          score: 0,
          correctCount: 0,
          streak: 0,
          maxStreak: 0,
          answeredIndex: null,
          answeredAtMs: null,
          lastScoreDelta: 0,
          connected: true,
        });
        startMatch(room);
        return;
      }

      if (msg.type === 'match:quick') {
        const stake = sanitizeStake(msg.stake);
        if (session.cash < stake) {
          sendToClient(session, {
            type: 'error',
            message: buildInsufficientStakeMsg(session.cash, stake),
          });
          return;
        }
        leaveRoom(session);

        const candidates = Array.from(rooms.values()).filter(
          (r) =>
            r.isPublic &&
            r.phase === 'WAITING' &&
            r.players.length === 1 &&
            r.players[0].id !== session.id &&
            session.cash >= r.stake,
        );
        const matchRoom = candidates.find((r) => r.stake === stake) ?? candidates[0];

        if (matchRoom) {
          session.roomCode = matchRoom.code;
          matchRoom.players.push({
            id: session.id,
            name: session.name,
            cash: session.cash,
            score: 0,
            correctCount: 0,
            streak: 0,
            maxStreak: 0,
            answeredIndex: null,
            answeredAtMs: null,
            lastScoreDelta: 0,
            connected: true,
          });
          startMatch(matchRoom);
        } else {
          const code = generateRoomCode();
          const newRoom: InternalRoom = {
            code,
            isPublic: true,
            stake,
            pot: 0,
            phase: 'WAITING',
            players: [
              {
                id: session.id,
                name: session.name,
                cash: session.cash,
                score: 0,
                correctCount: 0,
                streak: 0,
                maxStreak: 0,
                answeredIndex: null,
                answeredAtMs: null,
                lastScoreDelta: 0,
                connected: true,
              },
            ],
            questions: [],
            questionIndex: 0,
            questionStartedAt: null,
            revealData: null,
            winnerId: null,
            bankruptedPlayerId: null,
            endReason: null,
            settlementDetail: null,
            punishHits: 0,
            maxPunishHits: GAME_CONFIG.MAX_PUNISH_HITS,
            punishLog: [],
            recentQuestionIds: [],
            timer: null,
          };
          rooms.set(code, newRoom);
          session.roomCode = code;
          broadcastRoom(newRoom);
          broadcastLobbyStats();
        }
        return;
      }

      if (msg.type === 'answer:submit') {
        if (!session.roomCode) return;
        const room = rooms.get(session.roomCode);
        if (!room || room.phase !== 'QUESTION') return;
        const player = room.players.find((p) => p.id === session.id);
        if (!player || player.answeredIndex !== null) return;
        if (typeof msg.optionIndex !== 'number' || msg.optionIndex < 0 || msg.optionIndex > 3) return;

        player.answeredIndex = msg.optionIndex;
        player.answeredAtMs = Date.now();
        broadcastRoom(room);

        if (room.players.every((p) => p.answeredIndex !== null)) {
          resolveCurrentQuestion(room);
        }
        return;
      }

      if (msg.type === 'punish:hit') {
        if (!session.roomCode) return;
        const room = rooms.get(session.roomCode);
        if (!room || room.phase !== 'PUNISHMENT') return;
        if (room.winnerId && room.winnerId !== session.id) return;

        room.punishHits += 1;
        const customText = String(msg.description || '').trim().slice(0, 60);
        const fallback =
          DEFAULT_HAND_DESCRIPTIONS[
            Math.min(room.punishHits - 1, DEFAULT_HAND_DESCRIPTIONS.length - 1)
          ] ?? DEFAULT_HAND_DESCRIPTIONS[0];
        const logEntry = `第 ${room.punishHits} 掌：${customText || fallback}`;
        room.punishLog.push(logEntry);

        for (const p of room.players) {
          const targetSession = clients.get(p.id);
          sendToClient(targetSession, {
            type: 'punish:fx',
            hits: room.punishHits,
            maxHits: room.maxPunishHits,
            logEntry,
          });
        }
        broadcastRoom(room);
        return;
      }

      if (msg.type === 'match:rematch') {
        if (!session.roomCode) return;
        const room = rooms.get(session.roomCode);
        if (!room || room.players.length < 2) return;
        if (room.phase !== 'SUMMARY' && room.phase !== 'PUNISHMENT') return;
        startMatch(room);
      }
    });

    ws.on('close', () => {
      leaveRoom(session);
      clients.delete(clientId);
      broadcastLobbyStats();
    });
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  server.listen(port, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${port}`);
  });
}

createServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
