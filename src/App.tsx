import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import type { User } from 'firebase/auth';
import {
  Volume2,
  VolumeX,
  Swords,
  Users,
  Copy,
  Check,
  AlertCircle,
  Wallet,
  History,
  RotateCcw,
  Lock,
  LogOut,
  GraduationCap,
  Hand,
} from 'lucide-react';
import {
  BOSS_PROFILES,
  GAME_CONFIG,
  calculateQuestionScore,
  calculateSettlementFine,
  computeProtagonistQuestionScoreFactor,
  createBossSlumpAnswerPlan,
  createShuffledQuestionDeck,
  createTimeSeededRng,
  generateAuthenticBossTaunt,
  generateMultiplayerTaunt,
  generateProtagonistOpponentTaunt,
  getProtagonistAbility,
  getProtagonistLobbyMonologue,
  getQuestionBonusMultiplier,
  getRolePunishPresets,
  pickFairMatchQuestions,
  rollBossAnswerIndex,
  rollEffectiveBossAccuracy,
  type BossProfile,
  type BossRecordStats,
  type ProtagonistPunishStatus,
  type SettlementDetail,
  type TriviaQuestion,
} from './shared/gameData';
import {
  DEFAULT_PROTAGONIST,
  PROTAGONIST_ROLES,
  STAGE_BG_IMAGE,
  getProtagonistById,
} from './clientAssets';
import {
  advanceMpAfterReveal,
  createMpRoom,
  deleteMpPoke,
  getOrCreateMpSessionId,
  joinMpRoomByCode,
  leaveOrForfeitMpRoom,
  quickMatchMpRoom,
  removePresence,
  requestRematchMpRoom,
  resolveRoomQuestion,
  revealMpQuestion,
  sendMpPoke,
  sendMpPunishStrike,
  settlementDocToDetail,
  startQuestionFromCountdown,
  submitMpAnswer,
  subscribeIncomingPokes,
  subscribeMpRoom,
  subscribePresenceStats,
  upsertPresence,
  type FirestoreMpRoom,
  type MultiplayerPoke,
  type OnlinePlayerInfo,
  type PresenceStatus,
} from './utils/firebaseMultiplayer';
import {
  getCustomCharacterTextsOnly,
  loadAllAssetOverrides,
  persistAllAssetOverrides,
  resolveBossAccuracy,
  resolveBossAssetsWithOverrides,
  resolveCharacterTexts,
  resolveProtagonistWithOverrides,
  type AllAssetOverrides,
  type CharacterTextConfig,
  type GallerySlotKind,
  type SlotOverride,
} from './utils/customAssets';
import { QuizBattleArena, type ArenaFighter } from './components/QuizBattleArena';
import { PunishmentStage } from './components/PunishmentStage';
import { MatchSummaryView } from './components/MatchSummaryView';
import { RulesAndHostingGuide } from './components/RulesAndHostingGuide';
import { PunishmentGallery } from './components/PunishmentGallery';
import { PunishmentSummaryTable } from './components/PunishmentSummaryTable';
import { StartAuthScreen } from './components/StartAuthScreen';
import { AdminPortalModal } from './components/AdminPortalModal';
import { SheetConfirmModal, type SheetConfirmRequest } from './components/SheetConfirmModal';
import { PokeNotifier } from './components/PokeNotifier';
import {
  type PlayerAccountRecord,
  type SheetConnectionInfo,
  type SheetMatchLogEntry,
  ACTIVE_ACCOUNT_STORAGE_KEY,
  LAST_USED_USERNAME_KEY,
  computeAggregateStats,
  computeHighestUnlockedStage,
  fetchRemoteSheetPlayers,
  loadLastSheetLink,
  loadLocalAccounts,
  mergePlayerLists,
  saveLocalAccounts,
  subscribeGoogleAuth,
  syncMatchLogToRemoteSheet,
  syncPlayerToRemoteSheet,
} from './utils/googleSheetsSync';
import { soundFX } from './utils/sound';

type NavTab = 'BOSS' | 'MULTIPLAYER' | 'RULES' | 'HISTORY' | 'GALLERY';

interface MatchRecord {
  id: string;
  timestamp: string;
  recordedAt?: string;
  mode: '關主挑戰' | '真人連線';
  opponentName: string;
  result: 'WIN' | 'LOSS' | 'TIE';
  bankruptPunished: boolean;
  isUltimatePunishment?: boolean;
  cashAfter: number;
  tauntComment: string;
}

interface BossMatchState {
  boss: BossProfile;
  playerProtagonistId: string;
  opponentKind: 'BOSS' | 'PROTAGONIST';
  opponentCharacterId: string;
  opponentDisplayName: string;
  opponentDisplayTitle: string;
  currentQuestionAccuracy: number;
  phase: 'COUNTDOWN' | 'QUESTION' | 'REVEAL' | 'PUNISHMENT' | 'SUMMARY';
  questions: TriviaQuestion[];
  questionIndex: number;
  questionStartedAt: number;
  pot: number;
  youCash: number;
  youScore: number;
  youCorrectCount: number;
  youStreak: number;
  youMaxStreak: number;
  youAnsweredIndex: number | null;
  youAnsweredAt: number | null;
  youLastScoreDelta: number;
  youLastAbilityTags: string[];
  bossCash: number;
  bossAnte: number;
  bossMaxCashRef: number;
  bossAnswerPlan: boolean[] | null;
  bossScore: number;
  bossCorrectCount: number;
  bossStreak: number;
  bossMaxStreak: number;
  bossAnsweredIndex: number | null;
  bossAnsweredAt: number | null;
  bossLastScoreDelta: number;
  revealData: {
    correctIndex: number;
    explanation: string;
  } | null;
  winnerId: 'you' | 'boss' | null;
  bankruptedId: 'you' | 'boss' | null;
  endReason: 'BANKRUPTCY' | 'POINTS' | 'TIE' | null;
  settlementDetail: SettlementDetail | null;
  punishHits: number;
  punishLog: string[];
  generatedTaunt: string;
}

const MULTIPLAYER_OPEN = true;
const STORAGE_KEY = 'quiz_bankrupt_profile_v5';
const QUESTION_DECK_STORAGE_KEY = 'quiz_question_deck_v2';

interface SavedQuestionDeckState {
  deck: string[];
  recentIds: string[];
}

function hashStringSeed(input: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

function loadSavedQuestionDeckState(): SavedQuestionDeckState {
  try {
    localStorage.removeItem('quiz_question_deck_v1');
    const raw = localStorage.getItem(QUESTION_DECK_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as unknown;
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        const obj = parsed as Partial<SavedQuestionDeckState>;
        const deck = Array.isArray(obj.deck)
          ? obj.deck.filter((id): id is string => typeof id === 'string' && id.length > 0)
          : [];
        const recentIds = Array.isArray(obj.recentIds)
          ? obj.recentIds.filter((id): id is string => typeof id === 'string' && id.length > 0)
          : [];
        if (deck.length > 0) return { deck, recentIds };
      }
    }
  } catch {
    // Ignore storage read errors
  }
  const initial: SavedQuestionDeckState = {
    deck: createShuffledQuestionDeck(Date.now()),
    recentIds: [],
  };
  try {
    localStorage.setItem(QUESTION_DECK_STORAGE_KEY, JSON.stringify(initial));
  } catch {
    // Ignore storage write errors
  }
  return initial;
}

const DEFAULT_SOLO_HAND_LINES = [
  '掌心清脆落下「啪！」一聲，提醒對方連對不能斷！',
  '手掌力道十足地揮下，對方臉紅直喊不敢再答錯！',
  '又是一記響亮手掌拍擊，全場觀眾都聽得一清二楚！',
  '掌風呼嘯而過，分差被拉開的代價果然沉重！',
  '最後一掌乾淨俐落收尾，乖乖記住這份教訓吧！',
];

const EMPTY_STATS: BossRecordStats = {
  wins: 0,
  losses: 0,
  spankedBoss: 0,
  spankedByBoss: 0,
  ultimateSpankedBoss: 0,
  ultimateSpankedByBoss: 0,
};

export default function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('BOSS');
  const [localAccounts, setLocalAccounts] = useState<PlayerAccountRecord[]>(() =>
    loadLocalAccounts(),
  );

  const [activeAccount, setActiveAccount] = useState<PlayerAccountRecord | null>(() => {
    try {
      const savedUser = localStorage.getItem(ACTIVE_ACCOUNT_STORAGE_KEY)?.trim()?.toLowerCase();
      if (!savedUser) return null;
      const accounts = loadLocalAccounts();
      return accounts.find((a) => a.username.toLowerCase() === savedUser) ?? null;
    } catch {
      return null;
    }
  });

  const [selectedProtagonistId, setSelectedProtagonistId] = useState<string>(() => {
    try {
      const savedUser = localStorage.getItem(ACTIVE_ACCOUNT_STORAGE_KEY)?.trim()?.toLowerCase();
      if (savedUser) {
        const accounts = loadLocalAccounts();
        const found = accounts.find((a) => a.username.toLowerCase() === savedUser);
        if (found?.selectedProtagonistId) {
          return getProtagonistById(found.selectedProtagonistId).id;
        }
      }
    } catch {}
    return DEFAULT_PROTAGONIST.id;
  });

  const [playerName, setPlayerName] = useState<string>(() => {
    try {
      const savedUser = localStorage.getItem(ACTIVE_ACCOUNT_STORAGE_KEY)?.trim()?.toLowerCase();
      if (savedUser) {
        const accounts = loadLocalAccounts();
        const found = accounts.find((a) => a.username.toLowerCase() === savedUser);
        if (found?.nickname?.trim()) {
          return found.nickname.trim();
        }
        if (found?.username) {
          return found.username;
        }
      }
    } catch {}
    return DEFAULT_PROTAGONIST.name;
  });

  const [cash, setCash] = useState<number>(() => {
    try {
      const savedUser = localStorage.getItem(ACTIVE_ACCOUNT_STORAGE_KEY)?.trim()?.toLowerCase();
      if (savedUser) {
        const accounts = loadLocalAccounts();
        const found = accounts.find((a) => a.username.toLowerCase() === savedUser);
        if (found && typeof found.cash === 'number' && Number.isFinite(found.cash)) {
          return Math.max(0, Math.round(found.cash));
        }
      }
    } catch {}
    return GAME_CONFIG.INITIAL_CASH;
  });

  const [bossCashMap, setBossCashMap] = useState<Record<string, number>>(() => {
    try {
      const savedUser = localStorage.getItem(ACTIVE_ACCOUNT_STORAGE_KEY)?.trim()?.toLowerCase();
      if (savedUser) {
        const accounts = loadLocalAccounts();
        const found = accounts.find((a) => a.username.toLowerCase() === savedUser);
        if (found?.bossCashMap) return found.bossCashMap;
      }
    } catch {}
    return {};
  });

  const [bossStats, setBossStats] = useState<Record<string, BossRecordStats>>(() => {
    try {
      const savedUser = localStorage.getItem(ACTIVE_ACCOUNT_STORAGE_KEY)?.trim()?.toLowerCase();
      if (savedUser) {
        const accounts = loadLocalAccounts();
        const found = accounts.find((a) => a.username.toLowerCase() === savedUser);
        if (found?.bossStats) return found.bossStats;
      }
    } catch {}
    return {};
  });

  const [mpStats, setMpStats] = useState<BossRecordStats>(EMPTY_STATS);

  const [protagonistPunishMap, setProtagonistPunishMap] = useState<
    Record<string, ProtagonistPunishStatus>
  >(() => {
    try {
      const savedUser = localStorage.getItem(ACTIVE_ACCOUNT_STORAGE_KEY)?.trim()?.toLowerCase();
      if (savedUser) {
        const accounts = loadLocalAccounts();
        const found = accounts.find((a) => a.username.toLowerCase() === savedUser);
        if (found?.protagonistPunishMap) return found.protagonistPunishMap;
      }
    } catch {}
    return {};
  });

  const [history, setHistory] = useState<MatchRecord[]>(() => {
    try {
      const savedUser = localStorage.getItem(ACTIVE_ACCOUNT_STORAGE_KEY)?.trim()?.toLowerCase();
      if (savedUser) {
        const accounts = loadLocalAccounts();
        const found = accounts.find((a) => a.username.toLowerCase() === savedUser);
        if (found?.history) return found.history;
      }
    } catch {}
    return [];
  });

  const [galleryUnlocked, setGalleryUnlocked] = useState<boolean>(false);
  const [assetOverrides, setAssetOverrides] = useState<AllAssetOverrides>({});
  const [muted, setMuted] = useState<boolean>(false);
  const [confirmReset, setConfirmReset] = useState<boolean>(false);
  const [resetToast, setResetToast] = useState<boolean>(false);

  // Player account & Admin-only portal states
  const [adminPortalOpen, setAdminPortalOpen] = useState<boolean>(false);
  const [googleUser, setGoogleUser] = useState<User | null>(null);
  const [hasGoogleToken, setHasGoogleToken] = useState<boolean>(false);
  const [sheetInfo, setSheetInfo] = useState<SheetConnectionInfo | null>(() => loadLastSheetLink());
  const [sheetPlayers, setSheetPlayers] = useState<PlayerAccountRecord[]>([]);
  const [sheetMatchLogs, setSheetMatchLogs] = useState<SheetMatchLogEntry[]>([]);
  const [pendingSheetConfirm, setPendingSheetConfirm] = useState<SheetConfirmRequest | null>(null);
  const [confirmBusy, setConfirmBusy] = useState<boolean>(false);
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const skipNextSaveRef = useRef<boolean>(false);
  const lastSyncedMatchSigRef = useRef<string>('');

  const resolvedProtagonists = PROTAGONIST_ROLES.map((role) =>
    resolveProtagonistWithOverrides(role, assetOverrides),
  );
  const resolvedDefaultProtagonist =
    resolvedProtagonists.find((r) => r.id === DEFAULT_PROTAGONIST.id) ?? resolvedProtagonists[0];
  const selectedProtagonist =
    resolvedProtagonists.find((r) => r.id === selectedProtagonistId) ?? resolvedDefaultProtagonist;

  const liveActiveAccount = useMemo<PlayerAccountRecord | null>(() => {
    if (!activeAccount) return null;
    const agg = computeAggregateStats(bossStats);
    return {
      ...activeAccount,
      nickname: playerName.trim() || activeAccount.nickname,
      selectedProtagonistId,
      cash,
      bossCashMap,
      bossStats,
      protagonistPunishMap,
      history: history.slice(0, 30),
      totalWins: agg.totalWins,
      totalLosses: agg.totalLosses,
      totalSpankedBoss: agg.totalSpankedBoss,
      totalSpankedByBoss: agg.totalSpankedByBoss,
      totalUltimateSpankedBoss: agg.totalUltimateSpankedBoss,
      totalUltimateSpankedByBoss: agg.totalUltimateSpankedByBoss,
      highestUnlockedStage: computeHighestUnlockedStage(bossStats),
    };
  }, [
    activeAccount,
    playerName,
    selectedProtagonistId,
    cash,
    bossCashMap,
    bossStats,
    protagonistPunishMap,
    history,
  ]);

  useEffect(() => {
    const unsubscribe = subscribeGoogleAuth((user, tokenOk) => {
      setGoogleUser(user);
      setHasGoogleToken(tokenOk);
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    let active = true;
    loadAllAssetOverrides().then((loaded) => {
      if (active) setAssetOverrides(loaded);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    fetchRemoteSheetPlayers()
      .then((remotePlayers) => {
        if (remotePlayers.length > 0) {
          setLocalAccounts((prev) => {
            const merged = mergePlayerLists(remotePlayers, prev);
            saveLocalAccounts(merged);
            return merged;
          });

          try {
            const savedUser = localStorage.getItem(ACTIVE_ACCOUNT_STORAGE_KEY)?.trim()?.toLowerCase();
            if (savedUser) {
              setActiveAccount((curr) => {
                if (curr) {
                  const remoteMatch = remotePlayers.find(
                    (p) => p.username.toLowerCase() === savedUser,
                  );
                  if (remoteMatch && remoteMatch.updatedAt > curr.updatedAt) {
                    return { ...curr, ...remoteMatch };
                  }
                  return curr;
                }
                const found = remotePlayers.find(
                  (p) => p.username.toLowerCase() === savedUser,
                );
                if (found) {
                  skipNextSaveRef.current = true;
                  setSelectedProtagonistId(getProtagonistById(found.selectedProtagonistId).id);
                  setPlayerName(found.nickname || found.username);
                  setCash(found.cash);
                  setBossCashMap(found.bossCashMap ?? {});
                  setBossStats(found.bossStats ?? {});
                  setProtagonistPunishMap(found.protagonistPunishMap ?? {});
                  setHistory(found.history ?? []);
                  return found;
                }
                return null;
              });
            }
          } catch {}
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (activeAccount) return;
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as {
          selectedProtagonistId?: string;
          playerName?: string;
          cash?: number;
          bossCashMap?: Record<string, number>;
          bossStats?: Record<string, BossRecordStats>;
          mpStats?: BossRecordStats;
          protagonistPunishMap?: Record<string, ProtagonistPunishStatus>;
          history?: MatchRecord[];
        };
        if (parsed.selectedProtagonistId) {
          setSelectedProtagonistId(getProtagonistById(parsed.selectedProtagonistId).id);
        }
        if (parsed.playerName && parsed.playerName !== '美玲學妹') {
          setPlayerName(parsed.playerName);
        }
        if (typeof parsed.cash === 'number' && Number.isFinite(parsed.cash)) {
          setCash(Math.max(0, parsed.cash));
        }
        if (parsed.bossCashMap && typeof parsed.bossCashMap === 'object') {
          const sanitizedBossCash: Record<string, number> = {};
          for (const [id, val] of Object.entries(parsed.bossCashMap)) {
            if (typeof val === 'number' && Number.isFinite(val)) {
              sanitizedBossCash[id] = Math.max(0, Math.round(val));
            }
          }
          setBossCashMap(sanitizedBossCash);
        }
        if (parsed.bossStats && typeof parsed.bossStats === 'object') {
          setBossStats(parsed.bossStats);
        }
        if (parsed.mpStats && typeof parsed.mpStats === 'object') {
          setMpStats({
            wins: parsed.mpStats.wins ?? 0,
            losses: parsed.mpStats.losses ?? 0,
            spankedBoss: parsed.mpStats.spankedBoss ?? 0,
            spankedByBoss: parsed.mpStats.spankedByBoss ?? 0,
          });
        }
        if (parsed.protagonistPunishMap && typeof parsed.protagonistPunishMap === 'object') {
          setProtagonistPunishMap(parsed.protagonistPunishMap);
        }
        if (Array.isArray(parsed.history)) setHistory(parsed.history.slice(0, 30));
      }
    } catch {
      // Ignore corrupt storage
    }
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          selectedProtagonistId,
          playerName,
          cash,
          bossCashMap,
          bossStats,
          mpStats,
          protagonistPunishMap,
          history: history.slice(0, 30),
        }),
      );
    } catch {
      // Ignore quota issues
    }
  }, [
    selectedProtagonistId,
    playerName,
    cash,
    bossCashMap,
    bossStats,
    mpStats,
    protagonistPunishMap,
    history,
  ]);

  // Persist gameplay progress to the signed-in player's account & optional remote Sheet webhook
  useEffect(() => {
    if (!liveActiveAccount) return;
    if (skipNextSaveRef.current) {
      skipNextSaveRef.current = false;
      return;
    }
    const updatedRecord: PlayerAccountRecord = {
      ...liveActiveAccount,
      updatedAt: new Date().toISOString(),
    };
    setLocalAccounts((prev) => {
      const next = prev.map((acc) =>
        acc.username.toLowerCase() === updatedRecord.username.toLowerCase() ? updatedRecord : acc,
      );
      saveLocalAccounts(next);
      return next;
    });
    let matchTimer: ReturnType<typeof setTimeout> | undefined;
    const timer = setTimeout(() => {
      void syncPlayerToRemoteSheet(updatedRecord);
      const latestMatch = updatedRecord.history[0];
      if (latestMatch) {
        const sig = `${latestMatch.id}::${latestMatch.tauntComment}`;
        if (sig !== lastSyncedMatchSigRef.current) {
          lastSyncedMatchSigRef.current = sig;
          matchTimer = setTimeout(() => {
            void syncMatchLogToRemoteSheet(updatedRecord, latestMatch);
          }, 250);
        }
      }
    }, 500);
    return () => {
      clearTimeout(timer);
      if (matchTimer) clearTimeout(matchTimer);
    };
  }, [liveActiveAccount]);

  const [bossMatch, setBossMatch] = useState<BossMatchState | null>(null);
  const bossTimersRef = useRef<ReturnType<typeof setTimeout>[]>([]);
  const bossRecordedRef = useRef<string | null>(null);
  const bossWinnerIdRef = useRef<'you' | 'boss' | null>(null);
  const recentQuestionIdsRef = useRef<string[]>([]);
  const questionDeckStateRef = useRef<SavedQuestionDeckState>(loadSavedQuestionDeckState());
  const assetOverridesRef = useRef<AllAssetOverrides>({});
  assetOverridesRef.current = assetOverrides;

  const [onlineCount, setOnlineCount] = useState<number>(1);
  const [matchingCount, setMatchingCount] = useState<number>(0);
  const [onlinePlayers, setOnlinePlayers] = useState<OnlinePlayerInfo[]>([]);
  const [mpConnectionState, setMpConnectionState] = useState<'connecting' | 'online' | 'offline'>(
    'connecting',
  );
  const [incomingPokes, setIncomingPokes] = useState<MultiplayerPoke[]>([]);
  const [unreadPokeCount, setUnreadPokeCount] = useState<number>(0);
  const [activePokeToast, setActivePokeToast] = useState<MultiplayerPoke | null>(null);
  const [pokeStatusFlash, setPokeStatusFlash] = useState<string | null>(null);
  const [pokeCooldowns, setPokeCooldowns] = useState<Record<string, number>>({});
  const seenPokeIdsRef = useRef<Set<string>>(new Set());
  const hasInitialPokeSnapRef = useRef<boolean>(false);
  const pokeFlashTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [mpRoomCode, setMpRoomCode] = useState<string | null>(null);
  const [mpRoom, setMpRoom] = useState<FirestoreMpRoom | null>(null);
  const [mpStake, setMpStake] = useState<number>(300);
  const [joinCodeInput, setJoinCodeInput] = useState<string>('');
  const [mpBusy, setMpBusy] = useState<boolean>(false);
  const [mpError, setMpError] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState<boolean>(false);
  const recordedMpMatchRef = useRef<string | null>(null);

  const [mpUid] = useState<string>(() => getOrCreateMpSessionId());
  const mpAuthReady = Boolean(activeAccount && mpUid);

  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const isArenaActive =
    bossMatch?.phase === 'QUESTION' ||
    mpRoom?.phase === 'COUNTDOWN' ||
    mpRoom?.phase === 'QUESTION';
  useEffect(() => {
    if (!isArenaActive) return;
    setNowMs(Date.now());
    const id = setInterval(() => setNowMs(Date.now()), 60);
    return () => clearInterval(id);
  }, [isArenaActive]);

  // Track when this local client entered the QUESTION phase (immune to cross-machine clock skew)
  const mpLocalQuestionStartRef = useRef<{
    code: string;
    index: number;
    localStartMs: number;
  }>({
    code: '',
    index: -1,
    localStartMs: 0,
  });

  useEffect(() => {
    if (mpRoom?.phase === 'QUESTION') {
      if (
        mpLocalQuestionStartRef.current.code !== mpRoom.code ||
        mpLocalQuestionStartRef.current.index !== mpRoom.questionIndex ||
        mpLocalQuestionStartRef.current.localStartMs === 0
      ) {
        mpLocalQuestionStartRef.current = {
          code: mpRoom.code,
          index: mpRoom.questionIndex,
          localStartMs: Date.now(),
        };
      }
    } else {
      mpLocalQuestionStartRef.current = {
        code: '',
        index: -1,
        localStartMs: 0,
      };
    }
  }, [mpRoom?.code, mpRoom?.phase, mpRoom?.questionIndex]);

  const clearBossTimers = useCallback(() => {
    for (const t of bossTimersRef.current) clearTimeout(t);
    bossTimersRef.current = [];
  }, []);

  useEffect(() => {
    return () => clearBossTimers();
  }, [clearBossTimers]);

  const appendHistoryRecord = useCallback((record: MatchRecord) => {
    setHistory((prev) => [record, ...prev].slice(0, 30));
  }, []);

  const updateHistoryTaunt = useCallback((recordId: string, tauntComment: string) => {
    const clean = tauntComment.trim();
    if (!clean) return;
    setHistory((prev) =>
      prev.map((item) => (item.id === recordId ? { ...item, tauntComment: clean } : item)),
    );
  }, []);

  const getRecordedBossCash = useCallback(
    (boss: BossProfile) => {
      const stored = bossCashMap[boss.id];
      return typeof stored === 'number' && Number.isFinite(stored)
        ? Math.max(0, stored)
        : boss.startingCash;
    },
    [bossCashMap],
  );

  const recordBossOutcomeStats = useCallback(
    (
      bossId: string,
      outcome: 'WIN' | 'LOSS' | 'TIE',
      bankruptPunished: boolean,
      isUltimatePunishment = false,
    ) => {
      if (outcome === 'TIE') return;
      setBossStats((prev) => {
        const cur = prev[bossId] ?? {
          wins: 0,
          losses: 0,
          spankedBoss: 0,
          spankedByBoss: 0,
          ultimateSpankedBoss: 0,
          ultimateSpankedByBoss: 0,
        };
        return {
          ...prev,
          [bossId]: {
            wins: cur.wins + (outcome === 'WIN' ? 1 : 0),
            losses: cur.losses + (outcome === 'LOSS' ? 1 : 0),
            spankedBoss: cur.spankedBoss + (outcome === 'WIN' && bankruptPunished ? 1 : 0),
            spankedByBoss: cur.spankedByBoss + (outcome === 'LOSS' && bankruptPunished ? 1 : 0),
            ultimateSpankedBoss:
              (cur.ultimateSpankedBoss ?? 0) +
              (outcome === 'WIN' && bankruptPunished && isUltimatePunishment ? 1 : 0),
            ultimateSpankedByBoss:
              (cur.ultimateSpankedByBoss ?? 0) +
              (outcome === 'LOSS' && bankruptPunished && isUltimatePunishment ? 1 : 0),
          },
        };
      });
    },
    [],
  );

  const scheduleBossQuestionTimers = useCallback(
    (matchSnapshot: BossMatchState) => {
      clearBossTimers();
      const q = matchSnapshot.questions[matchSnapshot.questionIndex];
      if (!q) return;

      const { minReactionMs, maxReactionMs } = matchSnapshot.boss;
      const accuracyForQuestion = matchSnapshot.currentQuestionAccuracy;
      const reactionMs =
        minReactionMs + Math.floor(Math.random() * Math.max(200, maxReactionMs - minReactionMs));

      const bossAnswerTimer = setTimeout(() => {
        setBossMatch((prev) => {
          if (!prev || prev.phase !== 'QUESTION' || prev.bossAnsweredIndex !== null) return prev;
          const curQ = prev.questions[prev.questionIndex];
          if (!curQ) return prev;

          const forcedCorrect = prev.bossAnswerPlan ? prev.bossAnswerPlan[prev.questionIndex] : null;
          const picksIndex = rollBossAnswerIndex(
            curQ.correctIndex,
            accuracyForQuestion,
            forcedCorrect,
          );
          return {
            ...prev,
            bossAnsweredIndex: picksIndex,
            bossAnsweredAt: Date.now(),
          };
        });
      }, reactionMs);

      const timeoutTimer = setTimeout(() => {
        setBossMatch((prev) => (prev ? { ...prev } : null));
      }, GAME_CONFIG.QUESTION_TIME_MS + 100);

      bossTimersRef.current.push(bossAnswerTimer, timeoutTimer);
    },
    [clearBossTimers],
  );

  useEffect(() => {
    if (!bossMatch || bossMatch.phase !== 'QUESTION') return;
    const elapsed = nowMs - bossMatch.questionStartedAt;
    const bothAnswered =
      bossMatch.youAnsweredIndex !== null && bossMatch.bossAnsweredIndex !== null;
    const timedOut = elapsed >= GAME_CONFIG.QUESTION_TIME_MS;

    if (!bothAnswered && !timedOut) return;

    clearBossTimers();
    const q = bossMatch.questions[bossMatch.questionIndex];
    if (!q) return;

    const youTimeout = bossMatch.youAnsweredIndex === null;
    const youCorrect = !youTimeout && bossMatch.youAnsweredIndex === q.correctIndex;
    const youElapsed =
      bossMatch.youAnsweredAt !== null
        ? bossMatch.youAnsweredAt - bossMatch.questionStartedAt
        : GAME_CONFIG.QUESTION_TIME_MS;
    const youRemaining = Math.max(0, GAME_CONFIG.QUESTION_TIME_MS - youElapsed);

    const questionMultiplier = getQuestionBonusMultiplier(
      bossMatch.questionIndex,
      bossMatch.questions.length,
    );

    const nextYouCorrectCount = bossMatch.youCorrectCount + (youCorrect ? 1 : 0);
    const nextYouStreak = youCorrect ? bossMatch.youStreak + 1 : 0;
    const nextYouMaxStreak = Math.max(bossMatch.youMaxStreak, nextYouStreak);
    const { factor: youAbilityFactor, triggeredTags: youTriggeredTags } = youCorrect
      ? computeProtagonistQuestionScoreFactor(bossMatch.playerProtagonistId, {
          category: q.category,
          remainingMs: youRemaining,
          newStreak: nextYouStreak,
          questionMultiplier,
        })
      : { factor: 1, triggeredTags: [] };
    const youScoreDelta = youCorrect
      ? calculateQuestionScore(true, youRemaining, nextYouStreak, questionMultiplier, youAbilityFactor)
      : 0;
    const nextYouScore = bossMatch.youScore + youScoreDelta;

    if (youCorrect) {
      soundFX.playCorrect();
    } else {
      soundFX.playWrong();
    }

    const bossTimeout = bossMatch.bossAnsweredIndex === null;
    const bossCorrect = !bossTimeout && bossMatch.bossAnsweredIndex === q.correctIndex;
    const bossElapsed =
      bossMatch.bossAnsweredAt !== null
        ? bossMatch.bossAnsweredAt - bossMatch.questionStartedAt
        : GAME_CONFIG.QUESTION_TIME_MS;
    const bossRemaining = Math.max(0, GAME_CONFIG.QUESTION_TIME_MS - bossElapsed);

    const nextBossCorrectCount = bossMatch.bossCorrectCount + (bossCorrect ? 1 : 0);
    const nextBossStreak = bossCorrect ? bossMatch.bossStreak + 1 : 0;
    const nextBossMaxStreak = Math.max(bossMatch.bossMaxStreak, nextBossStreak);
    const bossScoreDelta = bossCorrect
      ? calculateQuestionScore(true, bossRemaining, nextBossStreak, questionMultiplier)
      : 0;
    const nextBossScore = bossMatch.bossScore + bossScoreDelta;

    setBossMatch((prev) =>
      prev
        ? {
            ...prev,
            phase: 'REVEAL',
            youScore: nextYouScore,
            youCorrectCount: nextYouCorrectCount,
            youStreak: nextYouStreak,
            youMaxStreak: nextYouMaxStreak,
            youLastScoreDelta: youScoreDelta,
            youLastAbilityTags: youTriggeredTags,
            bossScore: nextBossScore,
            bossCorrectCount: nextBossCorrectCount,
            bossStreak: nextBossStreak,
            bossMaxStreak: nextBossMaxStreak,
            bossLastScoreDelta: bossScoreDelta,
            revealData: {
              correctIndex: q.correctIndex,
              explanation: q.explanation,
            },
          }
        : null,
    );

    const advanceTimer = setTimeout(() => {
      setBossMatch((prev) => {
        if (!prev || prev.phase !== 'REVEAL') return prev;

        if (prev.questionIndex + 1 < prev.questions.length) {
          const nextAcc = rollEffectiveBossAccuracy(
            prev.boss,
            assetOverridesRef.current[prev.boss.id]?.accuracy,
          );
          const nextState: BossMatchState = {
            ...prev,
            phase: 'QUESTION',
            questionIndex: prev.questionIndex + 1,
            questionStartedAt: Date.now(),
            currentQuestionAccuracy: nextAcc,
            youAnsweredIndex: null,
            youAnsweredAt: null,
            youLastScoreDelta: 0,
            youLastAbilityTags: [],
            bossAnsweredIndex: null,
            bossAnsweredAt: null,
            bossLastScoreDelta: 0,
            revealData: null,
          };
          scheduleBossQuestionTimers(nextState);
          return nextState;
        }

        if (prev.youScore === prev.bossScore) {
          const refundedCash = prev.youCash + prev.boss.entryFee;
          const refundedBossCash = prev.bossCash + prev.bossAnte;
          const tieTaunt =
            prev.opponentKind === 'PROTAGONIST'
              ? generateProtagonistOpponentTaunt(
                  prev.opponentCharacterId,
                  'TIE',
                  false,
                  getCustomCharacterTextsOnly(prev.opponentCharacterId, assetOverridesRef.current),
                )
              : generateAuthenticBossTaunt(
                  { ...prev.boss, id: prev.opponentCharacterId },
                  'TIE',
                  false,
                  null,
                );
          setCash(refundedCash);
          setBossCashMap((prevMap) => ({ ...prevMap, [prev.boss.id]: refundedBossCash }));
          if (!bossRecordedRef.current) {
            const recId = `b_${Date.now()}`;
            bossRecordedRef.current = recId;
            appendHistoryRecord({
              id: recId,
              timestamp: new Date().toLocaleTimeString('zh-TW', { hour: '2-digit', minute: '2-digit' }),
              recordedAt: new Date().toLocaleString('zh-TW', { hour12: false }),
              mode: '關主挑戰',
              opponentName: prev.opponentDisplayName,
              result: 'TIE',
              bankruptPunished: false,
              isUltimatePunishment: false,
              cashAfter: refundedCash,
              tauntComment: tieTaunt,
            });
          }
          return {
            ...prev,
            phase: 'SUMMARY',
            youCash: refundedCash,
            bossCash: refundedBossCash,
            winnerId: null,
            bankruptedId: null,
            endReason: 'TIE',
            settlementDetail: null,
            generatedTaunt: tieTaunt,
          };
        }

        const winnerId = prev.youScore > prev.bossScore ? 'you' : 'boss';
        const outcome: 'WIN' | 'LOSS' = winnerId === 'you' ? 'WIN' : 'LOSS';
        const winnerScore = winnerId === 'you' ? prev.youScore : prev.bossScore;
        const loserScore = winnerId === 'you' ? prev.bossScore : prev.youScore;
        const winnerMaxStreak = winnerId === 'you' ? prev.youMaxStreak : prev.bossMaxStreak;

        const winnerCorrectCount =
          winnerId === 'you' ? prev.youCorrectCount : prev.bossCorrectCount;
        const loserCorrectCount =
          winnerId === 'you' ? prev.bossCorrectCount : prev.youCorrectCount;
        const loserCashBeforeFine = winnerId === 'you' ? prev.bossCash : prev.youCash;

        const playerAbility = getProtagonistAbility(prev.playerProtagonistId);
        const detail = calculateSettlementFine(winnerScore, loserScore, winnerMaxStreak, {
          winnerCorrectCount,
          loserCorrectCount,
          loserCashBeforeFine,
          loserFineReductionRatio:
            winnerId === 'boss' ? playerAbility.fineDefenseReductionRatio : undefined,
        });

        let finalYouCash = prev.youCash;
        let finalBossCash = prev.bossCash;
        let postBankrupt: 'you' | 'boss' | null = null;

        if (winnerId === 'you') {
          const collected = detail.isUltimateDefeat
            ? prev.bossCash
            : Math.min(prev.bossCash, detail.totalFine);
          finalBossCash = detail.isUltimateDefeat
            ? 0
            : Math.max(0, prev.bossCash - detail.totalFine);
          finalYouCash = prev.youCash + prev.pot + collected;
          if (finalBossCash <= 0 || detail.isUltimateDefeat) postBankrupt = 'boss';
        } else {
          const collected = detail.isUltimateDefeat
            ? prev.youCash
            : Math.min(prev.youCash, detail.totalFine);
          finalYouCash = detail.isUltimateDefeat
            ? 0
            : Math.max(0, prev.youCash - detail.totalFine);
          finalBossCash = prev.bossCash + prev.pot + collected;
          if (finalYouCash <= 0 || detail.isUltimateDefeat) postBankrupt = 'you';
        }

        const authenticTaunt =
          prev.opponentKind === 'PROTAGONIST'
            ? generateProtagonistOpponentTaunt(
                prev.opponentCharacterId,
                outcome,
                Boolean(postBankrupt),
                getCustomCharacterTextsOnly(prev.opponentCharacterId, assetOverridesRef.current),
              )
            : generateAuthenticBossTaunt(
                { ...prev.boss, id: prev.opponentCharacterId },
                outcome,
                Boolean(postBankrupt),
                detail,
                getCustomCharacterTextsOnly(prev.opponentCharacterId, assetOverridesRef.current),
              );
        bossWinnerIdRef.current = winnerId;

        setCash(finalYouCash);
        setBossCashMap((prevMap) => ({ ...prevMap, [prev.boss.id]: finalBossCash }));
        if (!bossRecordedRef.current) {
          const recId = `b_${Date.now()}`;
          bossRecordedRef.current = recId;
          const isUltimate = Boolean(postBankrupt && detail.isUltimateDefeat);
          recordBossOutcomeStats(prev.boss.id, outcome, Boolean(postBankrupt), isUltimate);
          if (outcome === 'LOSS' && postBankrupt === 'you') {
            const nextStatus: ProtagonistPunishStatus = isUltimate
              ? 'ULTIMATE_PUNISHED'
              : 'PUNISHED';
            setProtagonistPunishMap((prevMap) => ({
              ...prevMap,
              [prev.playerProtagonistId]: nextStatus,
            }));
          } else if (outcome === 'WIN') {
            setProtagonistPunishMap((prevMap) => {
              if (!prevMap[prev.playerProtagonistId]) return prevMap;
              const next = { ...prevMap };
              delete next[prev.playerProtagonistId];
              return next;
            });
          }
          appendHistoryRecord({
            id: recId,
            timestamp: new Date().toLocaleTimeString('zh-TW', { hour: '2-digit', minute: '2-digit' }),
            recordedAt: new Date().toLocaleString('zh-TW', { hour12: false }),
            mode: '關主挑戰',
            opponentName: prev.opponentDisplayName,
            result: outcome,
            bankruptPunished: Boolean(postBankrupt),
            isUltimatePunishment: isUltimate,
            cashAfter: finalYouCash,
            tauntComment: authenticTaunt,
          });
        }

        if (postBankrupt) {
          soundFX.playBankruptAlarm();
        }

        return {
          ...prev,
          phase: postBankrupt ? 'PUNISHMENT' : 'SUMMARY',
          youCash: finalYouCash,
          bossCash: finalBossCash,
          winnerId,
          bankruptedId: postBankrupt,
          endReason: postBankrupt ? 'BANKRUPTCY' : 'POINTS',
          settlementDetail: detail,
          punishHits: 0,
          punishLog: [],
          generatedTaunt: authenticTaunt,
        };
      });
    }, 2400);

    bossTimersRef.current.push(advanceTimer);
  }, [
    bossMatch,
    nowMs,
    clearBossTimers,
    scheduleBossQuestionTimers,
    appendHistoryRecord,
    recordBossOutcomeStats,
  ]);

  const startBossMatch = useCallback(
    (boss: BossProfile) => {
      const unlocked =
        !boss.unlockRequirementBossId ||
        (bossStats[boss.unlockRequirementBossId]?.wins ?? 0) > 0;
      if (!unlocked || cash < boss.entryFee) return;
      clearBossTimers();
      bossRecordedRef.current = null;
      bossWinnerIdRef.current = null;

      let opponentKind: 'BOSS' | 'PROTAGONIST' = 'BOSS';
      let opponentCharacterId = boss.id;
      let opponentDisplayName = boss.name;
      let opponentDisplayTitle = boss.title;

      if (boss.isRandomMirrorStage) {
        const pool: Array<{
          kind: 'BOSS' | 'PROTAGONIST';
          id: string;
          name: string;
          title: string;
        }> = [
          ...BOSS_PROFILES.filter((b) => !b.isRandomMirrorStage).map((b) => ({
            kind: 'BOSS' as const,
            id: b.id,
            name: b.name,
            title: `${b.title} · 99% 終極版`,
          })),
          ...PROTAGONIST_ROLES.map((r) => ({
            kind: 'PROTAGONIST' as const,
            id: r.id,
            name: r.name,
            title: `${r.tagline} · 99% 鏡像版`,
          })),
        ];
        const mirrorRng = createTimeSeededRng(Date.now() ^ hashStringSeed(playerName));
        const picked = pool[Math.floor(mirrorRng() * pool.length)];
        if (picked) {
          opponentKind = picked.kind;
          opponentCharacterId = picked.id;
          opponentDisplayName = picked.name;
          opponentDisplayTitle = picked.title;
        }
      }

      const resolvedTexts = resolveCharacterTexts(opponentCharacterId, assetOverrides);
      const customAccOverride = assetOverrides[boss.id]?.accuracy;
      const effectiveBoss: BossProfile = {
        ...boss,
        accuracy: resolveBossAccuracy(boss, assetOverrides),
        catchphrase: resolvedTexts.catchphrase,
        punishLine: resolvedTexts.winTaunt,
        bankruptLine: resolvedTexts.lossTaunt,
      };
      const firstQuestionAccuracy = rollEffectiveBossAccuracy(effectiveBoss, customAccOverride);

      const nextCash = cash - effectiveBoss.entryFee;
      setCash(nextCash);

      const recordedBossCash = getRecordedBossCash(effectiveBoss);
      const preMatchBossCash =
        recordedBossCash <= 0 ? effectiveBoss.startingCash : recordedBossCash;
      const bossAnte = Math.min(preMatchBossCash, effectiveBoss.entryFee);
      const bossRemainingCash = Math.max(0, preMatchBossCash - bossAnte);

      const seedHint =
        Date.now() ^ hashStringSeed(`${activeAccount?.username ?? playerName}_${boss.id}`);
      const { questions, nextDeck, nextRecentIds } = pickFairMatchQuestions(
        questionDeckStateRef.current.deck,
        GAME_CONFIG.QUESTIONS_PER_MATCH,
        seedHint,
        questionDeckStateRef.current.recentIds,
      );
      const updatedState: SavedQuestionDeckState = {
        deck: nextDeck,
        recentIds: nextRecentIds,
      };
      questionDeckStateRef.current = updatedState;
      try {
        localStorage.setItem(QUESTION_DECK_STORAGE_KEY, JSON.stringify(updatedState));
      } catch {
        // Ignore storage write errors
      }
      recentQuestionIdsRef.current = nextRecentIds;

      const bossAnswerPlan = createBossSlumpAnswerPlan(
        effectiveBoss.stageNumber,
        questions.length,
      );

      const initialState: BossMatchState = {
        boss: effectiveBoss,
        playerProtagonistId: selectedProtagonistId,
        opponentKind,
        opponentCharacterId,
        opponentDisplayName,
        opponentDisplayTitle,
        currentQuestionAccuracy: firstQuestionAccuracy,
        phase: 'COUNTDOWN',
        questions,
        questionIndex: 0,
        questionStartedAt: Date.now(),
        pot: effectiveBoss.entryFee + bossAnte,
        youCash: nextCash,
        youScore: 0,
        youCorrectCount: 0,
        youStreak: 0,
        youMaxStreak: 0,
        youAnsweredIndex: null,
        youAnsweredAt: null,
        youLastScoreDelta: 0,
        youLastAbilityTags: [],
        bossCash: bossRemainingCash,
        bossAnte,
        bossMaxCashRef: Math.max(effectiveBoss.startingCash, preMatchBossCash),
        bossAnswerPlan,
        bossScore: 0,
        bossCorrectCount: 0,
        bossStreak: 0,
        bossMaxStreak: 0,
        bossAnsweredIndex: null,
        bossAnsweredAt: null,
        bossLastScoreDelta: 0,
        revealData: null,
        winnerId: null,
        bankruptedId: null,
        endReason: null,
        settlementDetail: null,
        punishHits: 0,
        punishLog: [],
        generatedTaunt: effectiveBoss.catchphrase,
      };
      setBossMatch(initialState);

      const startTimer = setTimeout(() => {
        setBossMatch((prev) => {
          if (!prev) return null;
          const started: BossMatchState = {
            ...prev,
            phase: 'QUESTION',
            questionStartedAt: Date.now(),
          };
          scheduleBossQuestionTimers(started);
          return started;
        });
      }, 1800);
      bossTimersRef.current.push(startTimer);
    },
    [
      cash,
      selectedProtagonistId,
      playerName,
      activeAccount,
      bossStats,
      assetOverrides,
      getRecordedBossCash,
      clearBossTimers,
      scheduleBossQuestionTimers,
    ],
  );

  const drawFairQuestionsForMp = useCallback((): TriviaQuestion[] => {
    const seedHint =
      Date.now() ^ hashStringSeed(`${activeAccount?.username ?? playerName}_mp_${mpUid ?? ''}`);
    const { questions, nextDeck, nextRecentIds } = pickFairMatchQuestions(
      questionDeckStateRef.current.deck,
      GAME_CONFIG.QUESTIONS_PER_MATCH,
      seedHint,
      questionDeckStateRef.current.recentIds,
    );
    const updatedState: SavedQuestionDeckState = {
      deck: nextDeck,
      recentIds: nextRecentIds,
    };
    questionDeckStateRef.current = updatedState;
    try {
      localStorage.setItem(QUESTION_DECK_STORAGE_KEY, JSON.stringify(updatedState));
    } catch {
      // Ignore storage write errors
    }
    recentQuestionIdsRef.current = nextRecentIds;
    return questions;
  }, [activeAccount?.username, playerName, mpUid]);

  const formatMpErrorMessage = useCallback((err: unknown): string => {
    if (err instanceof Error) {
      try {
        const parsed = JSON.parse(err.message) as { error?: string };
        if (parsed?.error) {
          if (parsed.error.includes('permission-denied') || parsed.error.includes('Missing or insufficient permissions')) {
            return '目前無法連線至對戰大廳，請稍後再試。';
          }
          return parsed.error;
        }
      } catch {
        // Plain error message
      }
      return err.message;
    }
    return '連線操作失敗，請稍後再試。';
  }, []);

  const mpPresenceStatus: PresenceStatus = mpRoom
    ? mpRoom.phase === 'WAITING'
      ? 'MATCHING'
      : 'IN_MATCH'
    : 'LOBBY';

  // Firestore online & matchmaking presence heartbeat + live counts + incoming pokes
  useEffect(() => {
    if (!MULTIPLAYER_OPEN || !activeAccount || !mpAuthReady || !mpUid) return;
    let active = true;
    setMpConnectionState('connecting');

    const pushHeartbeat = () => {
      if (!active) return;
      void upsertPresence(mpUid, {
        displayName: playerName,
        protagonistId: selectedProtagonistId,
        status: mpPresenceStatus,
      })
        .then(() => {
          if (active) setMpConnectionState('online');
        })
        .catch(() => {
          if (active) setMpConnectionState('offline');
        });
    };

    pushHeartbeat();
    const hbInterval = setInterval(pushHeartbeat, 35_000);
    const unsubStats = subscribePresenceStats(
      mpUid,
      (stats) => {
        if (!active) return;
        setOnlineCount(stats.onlineCount);
        setMatchingCount(stats.matchingCount);
        setOnlinePlayers(stats.onlinePlayers);
      },
      (connected) => {
        if (!active) return;
        setMpConnectionState(connected ? 'online' : 'offline');
      },
    );

    const unsubPokes = subscribeIncomingPokes(mpUid, (items) => {
      if (!active) return;
      setIncomingPokes(items);
      if (!hasInitialPokeSnapRef.current) {
        // Record already-existing pokes on initial mount without auto-popping old ones
        for (const p of items) seenPokeIdsRef.current.add(p.id);
        hasInitialPokeSnapRef.current = true;
        return;
      }
      let newestFresh: MultiplayerPoke | null = null;
      let addedCount = 0;
      for (const p of items) {
        if (!seenPokeIdsRef.current.has(p.id)) {
          seenPokeIdsRef.current.add(p.id);
          addedCount += 1;
          if (!newestFresh || p.createdAtMs > newestFresh.createdAtMs) {
            newestFresh = p;
          }
        }
      }
      if (newestFresh) {
        setUnreadPokeCount((prev) => prev + addedCount);
        setActivePokeToast(newestFresh);
        soundFX.playTick(false);
      }
    });

    const handleBeforeUnload = () => {
      void removePresence(mpUid);
    };
    window.addEventListener('beforeunload', handleBeforeUnload);

    return () => {
      active = false;
      clearInterval(hbInterval);
      window.removeEventListener('beforeunload', handleBeforeUnload);
      unsubStats();
      unsubPokes();
    };
  }, [activeAccount, mpAuthReady, mpUid, playerName, selectedProtagonistId, mpPresenceStatus]);

  useEffect(() => {
    return () => {
      if (pokeFlashTimerRef.current) clearTimeout(pokeFlashTimerRef.current);
    };
  }, []);

  // Subscribe to active multiplayer room
  useEffect(() => {
    if (!MULTIPLAYER_OPEN || !mpAuthReady || !mpRoomCode) {
      setMpRoom(null);
      return;
    }
    const unsub = subscribeMpRoom(
      mpRoomCode,
      (room) => {
        if (!room) {
          setMpRoom(null);
          setMpRoomCode(null);
          return;
        }
        setMpRoom(room);
        if (room.phase === 'COUNTDOWN') {
          recordedMpMatchRef.current = null;
        }
        if (room.phase === 'PUNISHMENT' && room.punishHits === 0) {
          soundFX.playBankruptAlarm();
        }
      },
      (err) => {
        setMpError(formatMpErrorMessage(err));
      },
    );
    return () => unsub();
  }, [mpAuthReady, mpRoomCode, formatMpErrorMessage]);

  // Deterministic room phase progression (Host authoritative; Guest safety watchdog)
  useEffect(() => {
    if (!mpRoom || !mpUid) return;
    const isHost = mpRoom.hostUid === mpUid;

    // 1. COUNTDOWN phase
    if (mpRoom.phase === 'COUNTDOWN') {
      if (!isHost) {
        // Watchdog only: Guest waits 6000ms in case Host drops
        const t = setTimeout(() => {
          void startQuestionFromCountdown(mpRoom.code).catch(() => {});
        }, 6000);
        return () => clearTimeout(t);
      }
      // Host drives countdown: 2000ms
      const t = setTimeout(() => {
        void startQuestionFromCountdown(mpRoom.code).catch(() => {});
      }, 2000);
      return () => clearTimeout(t);
    }

    // 2. QUESTION phase
    if (mpRoom.phase === 'QUESTION') {
      const bothAnswered =
        mpRoom.host.answeredIndex !== -1 && mpRoom.guest.answeredIndex !== -1;

      if (!isHost) {
        // Guest is NOT the authority.
        // If both answered, give host 3500ms to reveal before watchdog steps in
        if (bothAnswered) {
          const t = setTimeout(() => {
            void revealMpQuestion(mpRoom.code).catch(() => {});
          }, 3500);
          return () => clearTimeout(t);
        }
        // If not both answered, wait question duration + 6s buffer so clock skew never triggers instant reveal
        const t = setTimeout(() => {
          void revealMpQuestion(mpRoom.code).catch(() => {});
        }, GAME_CONFIG.QUESTION_TIME_MS + 6000);
        return () => clearTimeout(t);
      }

      // HOST DRIVES QUESTION PROGRESSION
      if (bothAnswered) {
        const t = setTimeout(() => {
          void revealMpQuestion(mpRoom.code).catch(() => {});
        }, 100);
        return () => clearTimeout(t);
      }

      // Time-based reveal driven by Host
      const hostStart =
        mpRoom.questionStartedAtMs > 0
          ? mpRoom.questionStartedAtMs
          : mpLocalQuestionStartRef.current.localStartMs > 0
            ? mpLocalQuestionStartRef.current.localStartMs
            : Date.now();
      const elapsed = Math.max(0, Date.now() - hostStart);
      const remaining = Math.max(
        0,
        Math.min(GAME_CONFIG.QUESTION_TIME_MS, GAME_CONFIG.QUESTION_TIME_MS - elapsed),
      );
      const t = setTimeout(() => {
        void revealMpQuestion(mpRoom.code).catch(() => {});
      }, remaining + 150);
      return () => clearTimeout(t);
    }

    // 3. REVEAL phase
    if (mpRoom.phase === 'REVEAL') {
      if (!isHost) {
        // Guest watchdog only: 6000ms
        const t = setTimeout(() => {
          void advanceMpAfterReveal(mpRoom.code).catch(() => {});
        }, 6000);
        return () => clearTimeout(t);
      }
      // Host drives advance after 2500ms reveal
      const t = setTimeout(() => {
        void advanceMpAfterReveal(mpRoom.code).catch(() => {});
      }, 2500);
      return () => clearTimeout(t);
    }
  }, [
    mpRoom?.code,
    mpRoom?.phase,
    mpRoom?.questionIndex,
    mpRoom?.questionStartedAtMs,
    mpRoom?.host.answeredIndex,
    mpRoom?.guest.answeredIndex,
    mpUid,
  ]);

  const lastMpRecordIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (!mpRoom || !mpUid) return;
    const isHost = mpRoom.hostUid === mpUid;
    const me = isHost ? mpRoom.host : mpRoom.guest;
    const opp = isHost ? mpRoom.guest : mpRoom.host;
    if (mpRoom.phase === 'PUNISHMENT' || mpRoom.phase === 'SUMMARY') {
      setCash(me.cash);
    }

    const matchKey = `${mpRoom.code}_r${mpRoom.roundNumber}_${mpRoom.endReason}`;
    if (
      (mpRoom.phase === 'PUNISHMENT' || mpRoom.phase === 'SUMMARY') &&
      opp.name &&
      recordedMpMatchRef.current !== matchKey
    ) {
      recordedMpMatchRef.current = matchKey;
      const result: 'WIN' | 'LOSS' | 'TIE' =
        mpRoom.endReason === 'TIE' ? 'TIE' : mpRoom.winnerUid === mpUid ? 'WIN' : 'LOSS';
      const isPunished = mpRoom.phase === 'PUNISHMENT';
      const isUltimateMp = Boolean(isPunished && mpRoom.settlement.isUltimateDefeat);
      const autoTaunt = generateMultiplayerTaunt(
        selectedProtagonistId,
        result,
        isPunished,
        getCustomCharacterTextsOnly(selectedProtagonistId, assetOverridesRef.current),
      );
      if (result !== 'TIE') {
        setMpStats((prev) => ({
          wins: prev.wins + (result === 'WIN' ? 1 : 0),
          losses: prev.losses + (result === 'LOSS' ? 1 : 0),
          spankedBoss: prev.spankedBoss + (result === 'WIN' && isPunished ? 1 : 0),
          spankedByBoss: prev.spankedByBoss + (result === 'LOSS' && isPunished ? 1 : 0),
          ultimateSpankedBoss:
            (prev.ultimateSpankedBoss ?? 0) + (result === 'WIN' && isUltimateMp ? 1 : 0),
          ultimateSpankedByBoss:
            (prev.ultimateSpankedByBoss ?? 0) + (result === 'LOSS' && isUltimateMp ? 1 : 0),
        }));
        if (result === 'LOSS' && isPunished) {
          setProtagonistPunishMap((prevMap) => ({
            ...prevMap,
            [selectedProtagonistId]: isUltimateMp ? 'ULTIMATE_PUNISHED' : 'PUNISHED',
          }));
        } else if (result === 'WIN') {
          setProtagonistPunishMap((prevMap) => {
            if (!prevMap[selectedProtagonistId]) return prevMap;
            const next = { ...prevMap };
            delete next[selectedProtagonistId];
            return next;
          });
        }
      }
      const recId = `mp_${Date.now()}`;
      lastMpRecordIdRef.current = recId;
      appendHistoryRecord({
        id: recId,
        timestamp: new Date().toLocaleTimeString('zh-TW', { hour: '2-digit', minute: '2-digit' }),
        recordedAt: new Date().toLocaleString('zh-TW', { hour12: false }),
        mode: '真人連線',
        opponentName: opp.name,
        result,
        bankruptPunished: isPunished,
        isUltimatePunishment: isUltimateMp,
        cashAfter: me.cash,
        tauntComment: autoTaunt,
      });
    }

    if (
      mpRoom.phase === 'PUNISHMENT' &&
      mpRoom.punishLog.length > 0 &&
      lastMpRecordIdRef.current &&
      mpRoom.winnerUid === mpUid
    ) {
      const latest = mpRoom.punishLog[mpRoom.punishLog.length - 1];
      updateHistoryTaunt(lastMpRecordIdRef.current, latest);
    }
  }, [mpRoom, mpUid, selectedProtagonistId, appendHistoryRecord, updateHistoryTaunt]);

  const handleLeaveMpRoom = useCallback(async () => {
    const activeCode = mpRoom?.code ?? mpRoomCode;
    const shouldRefund =
      mpRoom &&
      (mpRoom.phase === 'WAITING' ||
        mpRoom.phase === 'COUNTDOWN' ||
        mpRoom.phase === 'QUESTION' ||
        mpRoom.phase === 'REVEAL');
    if (shouldRefund && mpRoom) {
      setCash((prev) => prev + mpRoom.stake);
    }
    setMpRoomCode(null);
    setMpRoom(null);
    if (activeCode && mpUid) {
      await leaveOrForfeitMpRoom(activeCode, mpUid);
    }
  }, [mpRoom, mpRoomCode, mpUid]);

  const handleMpQuickMatch = useCallback(async () => {
    if (!mpUid) return;
    setMpError(null);
    setMpBusy(true);
    try {
      const questions = drawFairQuestionsForMp();
      const room = await quickMatchMpRoom({
        uid: mpUid,
        name: playerName,
        protagonistId: selectedProtagonistId,
        cash,
        stake: mpStake,
        questions,
      });
      setCash(room.hostUid === mpUid ? room.host.cash : room.guest.cash);
      setMpRoomCode(room.code);
      setMpRoom(room);
    } catch (err) {
      setMpError(formatMpErrorMessage(err));
    } finally {
      setMpBusy(false);
    }
  }, [mpUid, playerName, selectedProtagonistId, cash, mpStake, drawFairQuestionsForMp, formatMpErrorMessage]);

  const handleMpCreatePrivate = useCallback(async () => {
    if (!mpUid) return;
    setMpError(null);
    setMpBusy(true);
    try {
      const questions = drawFairQuestionsForMp();
      const room = await createMpRoom({
        uid: mpUid,
        name: playerName,
        protagonistId: selectedProtagonistId,
        cash,
        stake: mpStake,
        isPublic: false,
        questions,
      });
      setCash(room.host.cash);
      setMpRoomCode(room.code);
      setMpRoom(room);
    } catch (err) {
      setMpError(formatMpErrorMessage(err));
    } finally {
      setMpBusy(false);
    }
  }, [mpUid, playerName, selectedProtagonistId, cash, mpStake, drawFairQuestionsForMp, formatMpErrorMessage]);

  const handleMpJoinByCode = useCallback(async () => {
    if (!mpUid) return;
    setMpError(null);
    setMpBusy(true);
    try {
      const room = await joinMpRoomByCode({
        roomCode: joinCodeInput,
        uid: mpUid,
        name: playerName,
        protagonistId: selectedProtagonistId,
        cash,
      });
      setCash(room.guest.cash);
      setMpRoomCode(room.code);
      setMpRoom(room);
      setJoinCodeInput('');
    } catch (err) {
      setMpError(formatMpErrorMessage(err));
    } finally {
      setMpBusy(false);
    }
  }, [mpUid, joinCodeInput, playerName, selectedProtagonistId, cash, formatMpErrorMessage]);

  const handleMpRematch = useCallback(async () => {
    if (!mpRoom || !mpUid) return;
    setMpError(null);
    setMpBusy(true);
    try {
      const questions = drawFairQuestionsForMp();
      const nextRoom = await requestRematchMpRoom(mpRoom, {
        uid: mpUid,
        name: playerName,
        protagonistId: selectedProtagonistId,
        cash,
        questions,
      });
      setCash(nextRoom.hostUid === mpUid ? nextRoom.host.cash : nextRoom.guest.cash);
      setMpRoomCode(nextRoom.code);
      setMpRoom(nextRoom);
    } catch (err) {
      setMpError(formatMpErrorMessage(err));
    } finally {
      setMpBusy(false);
    }
  }, [mpRoom, mpUid, playerName, selectedProtagonistId, cash, drawFairQuestionsForMp, formatMpErrorMessage]);

  const showPokeFlash = useCallback((msg: string) => {
    if (pokeFlashTimerRef.current) clearTimeout(pokeFlashTimerRef.current);
    setPokeStatusFlash(msg);
    pokeFlashTimerRef.current = setTimeout(() => {
      setPokeStatusFlash(null);
    }, 2200);
  }, []);

  const handlePokePlayer = useCallback(
    (target: { uid: string; displayName: string }) => {
      if (!mpUid || target.uid === mpUid) return;
      const now = Date.now();
      if ((pokeCooldowns[target.uid] ?? 0) > now) return;
      setPokeCooldowns((prev) => ({ ...prev, [target.uid]: now + 5000 }));
      setTimeout(() => {
        setPokeCooldowns((prev) => {
          if (!prev[target.uid] || prev[target.uid] > Date.now()) return prev;
          const next = { ...prev };
          delete next[target.uid];
          return next;
        });
      }, 5050);
      soundFX.playLockIn();
      void sendMpPoke({
        toUid: target.uid,
        fromUid: mpUid,
        fromName: playerName,
        fromProtagonistId: selectedProtagonistId,
        kind: 'POKE',
      })
        .then(() => {
          showPokeFlash(`已戳 ${target.displayName}！`);
        })
        .catch(() => {
          showPokeFlash('戳戳送出失敗');
        });
    },
    [mpUid, playerName, selectedProtagonistId, pokeCooldowns, showPokeFlash],
  );

  const handleInvitePlayer = useCallback(
    async (target: { uid: string; displayName: string }) => {
      if (!mpUid || target.uid === mpUid) return;
      setMpError(null);
      try {
        let targetRoomCode = mpRoom?.phase === 'WAITING' ? mpRoom.code : '';
        let targetStake = mpRoom?.phase === 'WAITING' ? mpRoom.stake : mpStake;
        if (!targetRoomCode) {
          if (cash < mpStake) {
            setMpError(`現金不足 $${mpStake.toLocaleString()}，無法建立邀請房。`);
            return;
          }
          setMpBusy(true);
          const questions = drawFairQuestionsForMp();
          const room = await createMpRoom({
            uid: mpUid,
            name: playerName,
            protagonistId: selectedProtagonistId,
            cash,
            stake: mpStake,
            isPublic: false,
            questions,
          });
          setCash(room.host.cash);
          setMpRoomCode(room.code);
          setMpRoom(room);
          targetRoomCode = room.code;
          targetStake = room.stake;
        }
        await sendMpPoke({
          toUid: target.uid,
          fromUid: mpUid,
          fromName: playerName,
          fromProtagonistId: selectedProtagonistId,
          kind: 'INVITE',
          roomCode: targetRoomCode,
          stake: targetStake,
        });
        showPokeFlash(`已邀 ${target.displayName} 進房 ${targetRoomCode}`);
      } catch (err) {
        setMpError(formatMpErrorMessage(err));
      } finally {
        setMpBusy(false);
      }
    },
    [
      mpUid,
      mpRoom,
      mpStake,
      cash,
      playerName,
      selectedProtagonistId,
      drawFairQuestionsForMp,
      formatMpErrorMessage,
      showPokeFlash,
    ],
  );

  const handleJoinPokeInvite = useCallback(
    async (poke: MultiplayerPoke) => {
      if (!mpUid || poke.kind !== 'INVITE' || !poke.roomCode) return;
      if (cash < poke.stake) {
        setActiveTab('MULTIPLAYER');
        setMpError(`現金不足 $${poke.stake.toLocaleString()}，無法加入邀請房 ${poke.roomCode}。`);
        return;
      }
      setMpError(null);
      setMpBusy(true);
      try {
        if (bossMatch) {
          clearBossTimers();
          setBossMatch(null);
        }
        if (mpRoom && mpRoom.code !== poke.roomCode && mpRoom.phase === 'WAITING') {
          await handleLeaveMpRoom();
        }
        const room = await joinMpRoomByCode({
          roomCode: poke.roomCode,
          uid: mpUid,
          name: playerName,
          protagonistId: selectedProtagonistId,
          cash,
        });
        setCash(room.guest.cash);
        setMpRoomCode(room.code);
        setMpRoom(room);
        setActiveTab('MULTIPLAYER');
        setIncomingPokes((prev) => prev.filter((item) => item.id !== poke.id));
        void deleteMpPoke(poke.id);
      } catch (err) {
        setActiveTab('MULTIPLAYER');
        setMpError(formatMpErrorMessage(err));
      } finally {
        setMpBusy(false);
      }
    },
    [
      mpUid,
      cash,
      bossMatch,
      mpRoom,
      playerName,
      selectedProtagonistId,
      clearBossTimers,
      handleLeaveMpRoom,
      formatMpErrorMessage,
    ],
  );

  const handleDismissPoke = useCallback((pokeId: string) => {
    setIncomingPokes((prev) => prev.filter((item) => item.id !== pokeId));
    setActivePokeToast((prev) => (prev?.id === pokeId ? null : prev));
    void deleteMpPoke(pokeId);
  }, []);

  const handlePokeBack = useCallback(
    (poke: MultiplayerPoke) => {
      handlePokePlayer({ uid: poke.fromUid, displayName: poke.fromName });
    },
    [handlePokePlayer],
  );

  const handleDismissPokeToast = useCallback(() => {
    setActivePokeToast(null);
  }, []);

  const handleMarkPokesRead = useCallback(() => {
    setUnreadPokeCount(0);
  }, []);

  const lastBeepSecRef = useRef<number>(-1);
  useEffect(() => {
    const activePhase = bossMatch?.phase ?? mpRoom?.phase;
    if (activePhase !== 'QUESTION') {
      lastBeepSecRef.current = -1;
      return;
    }
    let rem = GAME_CONFIG.QUESTION_TIME_MS;
    if (bossMatch) {
      rem = Math.max(
        0,
        Math.min(
          GAME_CONFIG.QUESTION_TIME_MS,
          GAME_CONFIG.QUESTION_TIME_MS - (nowMs - bossMatch.questionStartedAt),
        ),
      );
    } else if (mpRoom) {
      const isHost = mpRoom.hostUid === mpUid;
      const elapsed =
        isHost && mpRoom.questionStartedAtMs > 0
          ? Math.max(0, nowMs - mpRoom.questionStartedAtMs)
          : mpLocalQuestionStartRef.current.localStartMs > 0
            ? Math.max(0, nowMs - mpLocalQuestionStartRef.current.localStartMs)
            : 0;
      rem = Math.max(
        0,
        Math.min(GAME_CONFIG.QUESTION_TIME_MS, GAME_CONFIG.QUESTION_TIME_MS - elapsed),
      );
    }
    const sec = Math.ceil(rem / 1000);
    if (sec >= 1 && sec <= 2 && sec !== lastBeepSecRef.current) {
      lastBeepSecRef.current = sec;
      soundFX.playTick(true);
    }
  }, [nowMs, bossMatch, mpRoom, mpUid]);

  const handleToggleMute = () => {
    soundFX.muted = !muted;
    setMuted(!muted);
  };

  const handleClaimRescue = () => {
    const rescued = Math.max(cash, GAME_CONFIG.RESCUE_CASH);
    setCash(rescued);
    if (bossMatch) {
      clearBossTimers();
      setBossMatch(null);
    }
    if (mpRoom && mpUid) {
      const code = mpRoom.code;
      setMpRoomCode(null);
      setMpRoom(null);
      void leaveOrForfeitMpRoom(code, mpUid);
    }
  };

  useEffect(() => {
    if (!confirmReset) return;
    const t = setTimeout(() => setConfirmReset(false), 4500);
    return () => clearTimeout(t);
  }, [confirmReset]);

  const handleSelectProtagonist = (roleId: string) => {
    const nextRole = getProtagonistById(roleId);
    setSelectedProtagonistId(nextRole.id);
  };

  const handleUpdateAssetSlot = useCallback(
    (characterId: string, slot: GallerySlotKind, override: SlotOverride) => {
      setAssetOverrides((prev) => {
        const next: AllAssetOverrides = {
          ...prev,
          [characterId]: {
            ...(prev[characterId] ?? {}),
            [slot]: override,
          },
        };
        void persistAllAssetOverrides(next);
        return next;
      });
    },
    [],
  );

  const handleResetAssetSlot = useCallback((characterId: string, slot: GallerySlotKind) => {
    setAssetOverrides((prev) => {
      const charOv = { ...(prev[characterId] ?? {}) };
      delete charOv[slot];
      const next = { ...prev };
      if (Object.keys(charOv).length === 0) {
        delete next[characterId];
      } else {
        next[characterId] = charOv;
      }
      void persistAllAssetOverrides(next);
      return next;
    });
  }, []);

  const handleResetCharacterAssets = useCallback((characterId: string) => {
    setAssetOverrides((prev) => {
      const next = { ...prev };
      delete next[characterId];
      void persistAllAssetOverrides(next);
      return next;
    });
  }, []);

  const handleUpdateCharacterTexts = useCallback(
    (characterId: string, texts: CharacterTextConfig) => {
      setAssetOverrides((prev) => {
        const next: AllAssetOverrides = {
          ...prev,
          [characterId]: {
            ...(prev[characterId] ?? {}),
            texts,
          },
        };
        void persistAllAssetOverrides(next);
        return next;
      });
    },
    [],
  );

  const handleUpdateBossAccuracy = useCallback(
    (bossId: string, accuracy?: number) => {
      setAssetOverrides((prev) => {
        const cur = { ...(prev[bossId] ?? {}) };
        if (typeof accuracy === 'number' && Number.isFinite(accuracy)) {
          cur.accuracy = Math.max(0.1, Math.min(1, accuracy));
        } else {
          delete cur.accuracy;
        }
        const next: AllAssetOverrides = { ...prev };
        if (Object.keys(cur).length === 0) {
          delete next[bossId];
        } else {
          next[bossId] = cur;
        }
        void persistAllAssetOverrides(next);
        return next;
      });
    },
    [],
  );

  const handleResetAllAssetOverrides = useCallback(() => {
    setAssetOverrides({});
    void persistAllAssetOverrides({});
  }, []);

  const handleResetAllState = () => {
    clearBossTimers();
    setBossMatch(null);
    if (mpRoom && mpUid) {
      const code = mpRoom.code;
      setMpRoomCode(null);
      setMpRoom(null);
      void leaveOrForfeitMpRoom(code, mpUid);
    }
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore storage removal errors
    }
    bossRecordedRef.current = null;
    recordedMpMatchRef.current = null;
    recentQuestionIdsRef.current = [];
    const freshState: SavedQuestionDeckState = {
      deck: createShuffledQuestionDeck(Date.now()),
      recentIds: [],
    };
    questionDeckStateRef.current = freshState;
    try {
      localStorage.setItem(QUESTION_DECK_STORAGE_KEY, JSON.stringify(freshState));
    } catch {
      // Ignore storage write errors
    }
    setSelectedProtagonistId(DEFAULT_PROTAGONIST.id);
    setCash(GAME_CONFIG.INITIAL_CASH);
    setBossCashMap({});
    setBossStats({});
    setMpStats(EMPTY_STATS);
    setProtagonistPunishMap({});
    setHistory([]);
    setGalleryUnlocked(false);
    setMpError(null);
    setConfirmReset(false);
    setResetToast(true);
    setTimeout(() => setResetToast(false), 2600);
  };

  const handleCopyCode = (code: string) => {
    navigator.clipboard?.writeText(code).catch(() => {});
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 1800);
  };

  const handleBossStrike = useCallback(
    (description?: string) => {
      const cleanDesc = description?.trim();
      setBossMatch((prev) => {
        if (!prev) return null;
        const nextHits = prev.punishHits + 1;
        const fallback =
          DEFAULT_SOLO_HAND_LINES[
            Math.min(nextHits - 1, DEFAULT_SOLO_HAND_LINES.length - 1)
          ] ?? DEFAULT_SOLO_HAND_LINES[0];
        const entry = `第 ${nextHits} 掌：${cleanDesc || fallback}`;
        return {
          ...prev,
          punishHits: nextHits,
          punishLog: [...prev.punishLog, entry],
        };
      });
      // Only update history taunt from strike log when the player won and is spanking the boss;
      // when the player gets spanked, preserve the boss's authentic / custom victory taunt!
      if (bossWinnerIdRef.current === 'you' && cleanDesc && bossRecordedRef.current) {
        updateHistoryTaunt(bossRecordedRef.current, cleanDesc);
      }
    },
    [updateHistoryTaunt],
  );

  const handleLocalAccountsChange = useCallback((accounts: PlayerAccountRecord[]) => {
    setLocalAccounts(accounts);
    saveLocalAccounts(accounts);
  }, []);

  const handleDeleteAccount = useCallback(
    (username: string) => {
      const cleanTarget = username.trim().toLowerCase();
      if (activeAccount && activeAccount.username.toLowerCase() === cleanTarget) {
        try {
          localStorage.removeItem(ACTIVE_ACCOUNT_STORAGE_KEY);
        } catch {
          // Ignore
        }
        setActiveAccount(null);
      }
      setLocalAccounts((prev) => {
        const next = prev.filter((a) => a.username.toLowerCase() !== cleanTarget);
        saveLocalAccounts(next);
        return next;
      });
    },
    [activeAccount],
  );

  const handleAccountLoginSuccess = useCallback((account: PlayerAccountRecord) => {
    skipNextSaveRef.current = true;
    const firstMatch = account.history?.[0];
    lastSyncedMatchSigRef.current = firstMatch
      ? `${firstMatch.id}::${firstMatch.tauntComment}`
      : '';
    try {
      localStorage.setItem(ACTIVE_ACCOUNT_STORAGE_KEY, account.username);
      localStorage.setItem(LAST_USED_USERNAME_KEY, account.username);
    } catch {
      // Ignore storage errors
    }
    setActiveAccount(account);
    setSelectedProtagonistId(getProtagonistById(account.selectedProtagonistId).id);
    setPlayerName(account.nickname || account.username);
    setCash(account.cash);
    setBossCashMap(account.bossCashMap ?? {});
    setBossStats(account.bossStats ?? {});
    setProtagonistPunishMap(account.protagonistPunishMap ?? {});
    setHistory(account.history ?? []);
    setActiveTab('BOSS');
  }, []);

  const handleLogoutAccount = useCallback(() => {
    try {
      localStorage.removeItem(ACTIVE_ACCOUNT_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
    if (liveActiveAccount) {
      const flushRecord: PlayerAccountRecord = {
        ...liveActiveAccount,
        updatedAt: new Date().toISOString(),
      };
      void syncPlayerToRemoteSheet(flushRecord);
      const latestMatch = flushRecord.history[0];
      if (latestMatch) {
        const sig = `${latestMatch.id}::${latestMatch.tauntComment}`;
        if (sig !== lastSyncedMatchSigRef.current) {
          lastSyncedMatchSigRef.current = sig;
          void syncMatchLogToRemoteSheet(flushRecord, latestMatch);
        }
      }
    }
    clearBossTimers();
    setBossMatch(null);
    if (mpRoom && mpUid) {
      const code = mpRoom.code;
      setMpRoomCode(null);
      setMpRoom(null);
      void leaveOrForfeitMpRoom(code, mpUid);
    }
    if (mpUid) {
      void removePresence(mpUid);
    }
    setActiveAccount(null);
  }, [liveActiveAccount, clearBossTimers, mpRoom, mpUid]);

  const requestSheetConfirm = useCallback((req: SheetConfirmRequest) => {
    setConfirmError(null);
    setPendingSheetConfirm(req);
  }, []);

  const handleConfirmSheetAction = useCallback(async () => {
    if (!pendingSheetConfirm) return;
    setConfirmBusy(true);
    setConfirmError(null);
    try {
      await pendingSheetConfirm.onConfirm();
      setPendingSheetConfirm(null);
    } catch (err) {
      setConfirmError(err instanceof Error ? err.message : '執行試算表寫入時發生錯誤。');
    } finally {
      setConfirmBusy(false);
    }
  }, [pendingSheetConfirm]);

  // Mandatory login / registration gate (no guest entry)
  if (!activeAccount) {
    return (
      <StartAuthScreen
        localAccounts={localAccounts}
        onLocalAccountsChange={handleLocalAccountsChange}
        onLoginSuccess={handleAccountLoginSuccess}
      />
    );
  }

  // =========================================================
  // ACTIVE MATCH VIEWS
  // =========================================================
  const isInActiveQuestion =
    bossMatch?.phase === 'QUESTION' || mpRoom?.phase === 'QUESTION';
  const canInviteFromCurrentState =
    !bossMatch && (!mpRoom || mpRoom.phase === 'WAITING') && cash >= mpStake;
  const pokeNotifierNode = (
    <PokeNotifier
      connectionState={mpConnectionState}
      onlineCount={onlineCount}
      myUid={mpUid}
      onlinePlayers={onlinePlayers}
      pokes={incomingPokes}
      unreadCount={unreadPokeCount}
      activeToast={activePokeToast}
      statusFlash={pokeStatusFlash}
      isInActiveBattle={isInActiveQuestion}
      onDismissToast={handleDismissPokeToast}
      onMarkAllRead={handleMarkPokesRead}
      onPokePlayer={handlePokePlayer}
      onInvitePlayer={(player) => {
        void handleInvitePlayer(player);
      }}
      onJoinInvite={(poke) => {
        void handleJoinPokeInvite(poke);
      }}
      onDismissPoke={handleDismissPoke}
      onPokeBack={handlePokeBack}
      pokeCooldowns={pokeCooldowns}
      canInvite={canInviteFromCurrentState}
    />
  );

  if (bossMatch) {
    const oppProtag =
      bossMatch.opponentKind === 'PROTAGONIST'
        ? resolvedProtagonists.find((r) => r.id === bossMatch.opponentCharacterId) ??
          resolvedDefaultProtagonist
        : null;
    const bossAssets = oppProtag
      ? {
          avatar: oppProtag.avatar,
          awkwardAvatar: oppProtag.awkwardAvatar,
          rearPunish: oppProtag.rearPunish,
          specialPunish: oppProtag.specialPunish,
          avatarClass: oppProtag.avatarClass,
          awkwardClass: oppProtag.awkwardClass,
          punishClass: oppProtag.punishClass,
          specialPunishClass: oppProtag.specialPunishClass,
        }
      : resolveBossAssetsWithOverrides(bossMatch.opponentCharacterId, assetOverrides);
    const playerTexts = resolveCharacterTexts(selectedProtagonist.id, assetOverrides);

    if (bossMatch.phase === 'PUNISHMENT') {
      const isYouPunisher = bossMatch.winnerId === 'you';
      const isSpecial = Boolean(bossMatch.settlementDetail?.isUltimateDefeat);
      const rearAsset = isYouPunisher
        ? isSpecial
          ? bossAssets.specialPunish
          : bossAssets.rearPunish
        : isSpecial
          ? selectedProtagonist.specialPunish
          : selectedProtagonist.rearPunish;
      const rearClass = isYouPunisher
        ? isSpecial
          ? bossAssets.specialPunishClass
          : bossAssets.punishClass
        : isSpecial
          ? selectedProtagonist.specialPunishClass
          : selectedProtagonist.punishClass;
      return (
        <div className="min-h-screen bg-[#0B1221]">
          <PunishmentStage
            isYouPunisher={isYouPunisher}
            punisherName={isYouPunisher ? playerName : bossMatch.opponentDisplayName}
            victimName={isYouPunisher ? bossMatch.opponentDisplayName : playerName}
            punisherAvatar={isYouPunisher ? selectedProtagonist.avatar : bossAssets.avatar}
            punisherAvatarClass={
              isYouPunisher ? selectedProtagonist.avatarClass : bossAssets.avatarClass
            }
            victimAvatar={
              isYouPunisher ? bossAssets.awkwardAvatar : selectedProtagonist.awkwardAvatar
            }
            victimAvatarClass={
              isYouPunisher ? bossAssets.awkwardClass : selectedProtagonist.awkwardClass
            }
            rearSceneImage={rearAsset.image}
            rearSceneClass={rearClass}
            buttockTarget={{ cx: rearAsset.cx, cy: rearAsset.cy }}
            hits={bossMatch.punishHits}
            maxHits={
              bossMatch.settlementDetail?.isUltimateDefeat
                ? GAME_CONFIG.ULTIMATE_PUNISH_HITS
                : GAME_CONFIG.MAX_PUNISH_HITS
            }
            punishLog={bossMatch.punishLog}
            settlementDetail={bossMatch.settlementDetail}
            isBossMode={true}
            bossPunishLine={bossMatch.generatedTaunt}
            bossBankruptLine={bossMatch.generatedTaunt}
            victimSpeechLine={playerTexts.lossTaunt}
            opponentLaughLine={bossMatch.generatedTaunt}
            presetDescriptions={getRolePunishPresets(
              bossMatch.opponentKind === 'BOSS' ? bossMatch.opponentCharacterId : undefined,
              !isYouPunisher,
            )}
            onStrike={handleBossStrike}
            onClaimRescue={handleClaimRescue}
            onRematch={() => startBossMatch(bossMatch.boss)}
            onBackToLobby={() => {
              clearBossTimers();
              setBossMatch(null);
            }}
            canRematch={cash >= bossMatch.boss.entryFee}
          />
          {pokeNotifierNode}
        </div>
      );
    }

    if (bossMatch.phase === 'SUMMARY') {
      return (
        <div className="min-h-screen bg-[#0B1221]">
          <MatchSummaryView
            winnerName={
              bossMatch.winnerId === 'you'
                ? playerName
                : bossMatch.winnerId === 'boss'
                  ? bossMatch.opponentDisplayName
                  : null
            }
            isYouWinner={bossMatch.winnerId === 'you'}
            isTie={bossMatch.endReason === 'TIE'}
            endReason={bossMatch.endReason}
            settlementDetail={bossMatch.settlementDetail}
            youName={playerName}
            youScore={bossMatch.youScore}
            youMaxStreak={bossMatch.youMaxStreak}
            youCash={bossMatch.youCash}
            youAvatar={
              bossMatch.winnerId === 'boss'
                ? selectedProtagonist.awkwardAvatar
                : selectedProtagonist.avatar
            }
            oppName={bossMatch.opponentDisplayName}
            oppScore={bossMatch.bossScore}
            oppMaxStreak={bossMatch.bossMaxStreak}
            oppCash={bossMatch.bossCash}
            oppAvatar={
              bossMatch.winnerId === 'you' ? bossAssets.awkwardAvatar : bossAssets.avatar
            }
            pot={bossMatch.pot}
            canRematch={cash >= bossMatch.boss.entryFee}
            rematchDisabledReason={
              cash <= 0
                ? '目前現金 $0（已破產），請返大廳領取重振資金'
                : `資金不足 $${bossMatch.boss.entryFee.toLocaleString()}（尚差 $${(bossMatch.boss.entryFee - cash).toLocaleString()}），無法再戰`
            }
            onRematch={() => {
              if (cash >= bossMatch.boss.entryFee) {
                startBossMatch(bossMatch.boss);
              }
            }}
            onBackToLobby={() => {
              clearBossTimers();
              setBossMatch(null);
            }}
          />
          {pokeNotifierNode}
        </div>
      );
    }

    const q = bossMatch.questions[bossMatch.questionIndex];
    const remainingMs =
      bossMatch.phase === 'QUESTION'
        ? Math.max(
            0,
            Math.min(
              GAME_CONFIG.QUESTION_TIME_MS,
              GAME_CONFIG.QUESTION_TIME_MS - (nowMs - bossMatch.questionStartedAt),
            ),
          )
        : GAME_CONFIG.QUESTION_TIME_MS;

    const youAbility = getProtagonistAbility(bossMatch.playerProtagonistId);
    const youFighter: ArenaFighter = {
      id: 'you',
      name: playerName,
      subtitle: selectedProtagonist.tagline,
      avatar: selectedProtagonist.avatar,
      cash: bossMatch.youCash,
      maxCashReference: Math.max(GAME_CONFIG.INITIAL_CASH, bossMatch.youCash + bossMatch.boss.entryFee),
      score: bossMatch.youScore,
      correctCount: bossMatch.youCorrectCount,
      streak: bossMatch.youStreak,
      maxStreak: bossMatch.youMaxStreak,
      answeredIndex: bossMatch.youAnsweredIndex,
      lastScoreDelta: bossMatch.youLastScoreDelta,
      abilityName: youAbility.name,
      abilityShort: youAbility.shortLabel,
      defenseReductionRatio: youAbility.fineDefenseReductionRatio,
      lastAbilityTags: bossMatch.youLastAbilityTags,
    };

    const isFluctuatingBoss =
      typeof bossMatch.boss.accuracyMin === 'number' &&
      typeof bossMatch.boss.accuracyMax === 'number' &&
      typeof assetOverrides[bossMatch.boss.id]?.accuracy !== 'number';

    const bossFighter: ArenaFighter = {
      id: 'boss',
      name: bossMatch.opponentDisplayName,
      subtitle: isFluctuatingBoss
        ? `${bossMatch.opponentDisplayTitle} · 本題浮動 ${Math.round(bossMatch.currentQuestionAccuracy * 100)}%`
        : bossMatch.opponentDisplayTitle,
      avatar: bossAssets.avatar,
      cash: bossMatch.bossCash,
      maxCashReference: bossMatch.bossMaxCashRef,
      score: bossMatch.bossScore,
      correctCount: bossMatch.bossCorrectCount,
      streak: bossMatch.bossStreak,
      maxStreak: bossMatch.bossMaxStreak,
      answeredIndex: bossMatch.bossAnsweredIndex,
      lastScoreDelta: bossMatch.bossLastScoreDelta,
    };

    return (
      <div className="min-h-screen bg-[#0B1221]">
        <QuizBattleArena
          modeLabel={`關主挑戰 · 第 ${bossMatch.boss.stageNumber} 關 · ${bossMatch.boss.city}`}
          pot={bossMatch.pot}
          phase={bossMatch.phase}
          questionIndex={bossMatch.questionIndex}
          totalQuestions={bossMatch.questions.length}
          remainingMs={remainingMs}
          questionDurationMs={GAME_CONFIG.QUESTION_TIME_MS}
          question={q ?? null}
          revealData={bossMatch.revealData}
          you={youFighter}
          opponent={bossFighter}
          onSelectAnswer={(idx) => {
            soundFX.playLockIn();
            setBossMatch((prev) =>
              prev && prev.phase === 'QUESTION' && prev.youAnsweredIndex === null
                ? { ...prev, youAnsweredIndex: idx, youAnsweredAt: Date.now() }
                : prev,
            );
          }}
          onForfeit={() => {
            clearBossTimers();
            setBossMatch(null);
          }}
        />
        {pokeNotifierNode}
      </div>
    );
  }

  if (mpRoom && mpUid) {
    const isHost = mpRoom.hostUid === mpUid;
    const me = isHost ? mpRoom.host : mpRoom.guest;
    const opp = isHost ? mpRoom.guest : mpRoom.host;
    const oppUid = isHost ? mpRoom.guestUid : mpRoom.hostUid;
    const resolvedOppProtagonist =
      resolvedProtagonists.find((r) => r.id === opp.protagonistId) ?? resolvedDefaultProtagonist;
    const mpSettlementDetail = settlementDocToDetail(mpRoom.settlement);
    const mpMaxPunishHits = mpRoom.settlement.isUltimateDefeat
      ? GAME_CONFIG.ULTIMATE_PUNISH_HITS
      : GAME_CONFIG.MAX_PUNISH_HITS;

    if (mpRoom.phase === 'WAITING' || !oppUid || !opp.name) {
      return (
        <div className="min-h-screen bg-[#0B1221] px-4 py-12">
          <div className="mx-auto max-w-lg rounded-2xl border border-slate-700/80 bg-[#162038] p-8 text-center shadow-2xl">
            <p className="text-xs font-semibold text-amber-300">
              {mpRoom.isPublic ? '公開配對房間 · 等待對手加入' : '私人連線房間 · 分享房號邀請好友'}
            </p>
            <h2 className="mt-2 text-2xl font-black text-white">房間代碼</h2>

            <div className="mt-4 flex items-center justify-center gap-3">
              <div className="rounded-xl border border-amber-400/50 bg-[#0B1221] px-6 py-3 font-mono-num text-4xl font-black tracking-[0.25em] text-amber-400">
                {mpRoom.code}
              </div>
              <button
                type="button"
                onClick={() => handleCopyCode(mpRoom.code)}
                className="flex h-14 items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-4 text-sm font-bold text-slate-200 transition-colors hover:bg-slate-700"
              >
                {copiedCode ? <Check className="h-4 w-4 text-emerald-400" /> : <Copy className="h-4 w-4" />}
                <span>{copiedCode ? '已複製' : '複製'}</span>
              </button>
            </div>

            <div className="mt-6 space-y-2 rounded-xl border border-slate-700/60 bg-[#0E1629] p-4 text-sm text-slate-300">
              <div className="flex justify-between">
                <span className="text-slate-400">進場賭注</span>
                <span className="font-mono-num font-bold text-amber-400">
                  ${mpRoom.stake.toLocaleString()}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">目前上線 / 正在配對</span>
                <span className="font-mono-num font-bold text-emerald-300">
                  {onlineCount} 人上線 · {matchingCount} 人配對中
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">房內人數</span>
                <span className="font-mono-num font-bold text-white">1 / 2 人</span>
              </div>
            </div>

            {onlinePlayers.filter((p) => p.uid !== mpUid).length > 0 && (
              <div className="mt-5 rounded-xl border border-slate-700/60 bg-[#0E1629] p-3.5 text-left">
                <div className="mb-2 flex items-center justify-between text-xs font-bold text-slate-300">
                  <span className="inline-flex items-center gap-1.5">
                    <Hand className="h-3.5 w-3.5 text-sky-400" />
                    邀請線上玩家進房
                  </span>
                  <span className="text-[11px] font-semibold text-slate-500">
                    房號 {mpRoom.code}
                  </span>
                </div>
                <div className="max-h-36 space-y-1.5 overflow-y-auto">
                  {onlinePlayers
                    .filter((p) => p.uid !== mpUid)
                    .slice(0, 8)
                    .map((player) => {
                      const onCd = (pokeCooldowns[player.uid] ?? 0) > Date.now();
                      return (
                        <div
                          key={player.uid}
                          className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-[#162038] px-2.5 py-1.5 text-xs"
                        >
                          <div className="min-w-0 flex-1">
                            <span className="block truncate font-bold text-white">
                              {player.displayName}
                            </span>
                          </div>
                          <div className="flex shrink-0 items-center gap-1.5">
                            <button
                              type="button"
                              disabled={onCd}
                              onClick={() => handlePokePlayer(player)}
                              className="rounded-md border border-sky-400/50 bg-sky-500/15 px-2 py-1 text-[11px] font-bold text-sky-200 hover:bg-sky-500/25 disabled:opacity-40"
                            >
                              戳一下
                            </button>
                            {player.status !== 'IN_MATCH' && (
                              <button
                                type="button"
                                onClick={() => {
                                  void handleInvitePlayer(player);
                                }}
                                className="rounded-md bg-amber-400 px-2 py-1 text-[11px] font-black text-slate-950 hover:bg-amber-300"
                              >
                                邀他進房
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={() => {
                void handleLeaveMpRoom();
              }}
              className="mt-5 w-full rounded-xl border border-slate-700 bg-slate-800 py-3 text-sm font-bold text-slate-300 hover:bg-slate-700"
            >
              取消並返回大廳
            </button>
          </div>
          {pokeNotifierNode}
        </div>
      );
    }

    if (mpRoom.phase === 'PUNISHMENT') {
      const isYouPunisher = mpRoom.winnerUid === mpUid;
      const isSpecial = Boolean(mpRoom.settlement.isUltimateDefeat);
      const rearAsset = isYouPunisher
        ? isSpecial
          ? resolvedOppProtagonist.specialPunish
          : resolvedOppProtagonist.rearPunish
        : isSpecial
          ? selectedProtagonist.specialPunish
          : selectedProtagonist.rearPunish;
      const rearClass = isYouPunisher
        ? isSpecial
          ? resolvedOppProtagonist.specialPunishClass
          : resolvedOppProtagonist.punishClass
        : isSpecial
          ? selectedProtagonist.specialPunishClass
          : selectedProtagonist.punishClass;
      return (
        <div className="min-h-screen bg-[#0B1221]">
          <PunishmentStage
            isYouPunisher={isYouPunisher}
            punisherName={isYouPunisher ? me.name : opp.name}
            victimName={isYouPunisher ? opp.name : me.name}
            punisherAvatar={
              isYouPunisher ? selectedProtagonist.avatar : resolvedOppProtagonist.avatar
            }
            punisherAvatarClass={
              isYouPunisher
                ? selectedProtagonist.avatarClass
                : resolvedOppProtagonist.avatarClass
            }
            victimAvatar={
              isYouPunisher
                ? resolvedOppProtagonist.awkwardAvatar
                : selectedProtagonist.awkwardAvatar
            }
            victimAvatarClass={
              isYouPunisher
                ? resolvedOppProtagonist.awkwardClass
                : selectedProtagonist.awkwardClass
            }
            rearSceneImage={rearAsset.image}
            rearSceneClass={rearClass}
            buttockTarget={{ cx: rearAsset.cx, cy: rearAsset.cy }}
            hits={mpRoom.punishHits}
            maxHits={mpMaxPunishHits}
            punishLog={mpRoom.punishLog}
            settlementDetail={mpSettlementDetail}
            isBossMode={false}
            victimSpeechLine={resolveCharacterTexts(selectedProtagonist.id, assetOverrides).lossTaunt}
            opponentLaughLine={generateMultiplayerTaunt(
              resolvedOppProtagonist.id,
              'WIN',
              true,
              getCustomCharacterTextsOnly(resolvedOppProtagonist.id, assetOverrides),
            )}
            presetDescriptions={getRolePunishPresets('multiplayer')}
            onStrike={(description) => {
              void sendMpPunishStrike(mpRoom.code, mpUid, description).catch((err) => {
                setMpError(formatMpErrorMessage(err));
              });
            }}
            onClaimRescue={handleClaimRescue}
            onRematch={() => {
              void handleMpRematch();
            }}
            onBackToLobby={() => {
              void handleLeaveMpRoom();
            }}
            canRematch={me.cash >= mpRoom.stake && opp.cash >= mpRoom.stake}
          />
          {pokeNotifierNode}
        </div>
      );
    }

    if (mpRoom.phase === 'SUMMARY') {
      return (
        <div className="min-h-screen bg-[#0B1221]">
          <MatchSummaryView
            winnerName={
              mpRoom.endReason === 'TIE'
                ? null
                : mpRoom.winnerUid === mpUid
                  ? me.name
                  : opp.name
            }
            isYouWinner={mpRoom.winnerUid === mpUid}
            isTie={mpRoom.endReason === 'TIE'}
            endReason={mpRoom.endReason || 'POINTS'}
            settlementDetail={mpSettlementDetail}
            youName={me.name}
            youScore={me.score}
            youMaxStreak={me.maxStreak}
            youCash={me.cash}
            youAvatar={
              mpRoom.endReason !== 'TIE' && mpRoom.winnerUid !== mpUid
                ? selectedProtagonist.awkwardAvatar
                : selectedProtagonist.avatar
            }
            oppName={opp.name}
            oppScore={opp.score}
            oppMaxStreak={opp.maxStreak}
            oppCash={opp.cash}
            oppAvatar={
              mpRoom.endReason !== 'TIE' && mpRoom.winnerUid === mpUid
                ? resolvedOppProtagonist.awkwardAvatar
                : resolvedOppProtagonist.avatar
            }
            pot={mpRoom.pot}
            canRematch={me.cash >= mpRoom.stake && opp.cash >= mpRoom.stake}
            rematchDisabledReason={
              me.cash <= 0
                ? '你已破產（$0），無法直接再戰'
                : me.cash < mpRoom.stake
                  ? `你的現金不足 $${mpRoom.stake.toLocaleString()}，無法再戰`
                  : '對手資金不足此場賭注，無法再戰'
            }
            onRematch={() => {
              void handleMpRematch();
            }}
            onBackToLobby={() => {
              void handleLeaveMpRoom();
            }}
          />
          {pokeNotifierNode}
        </div>
      );
    }

    const activeMpQuestion = resolveRoomQuestion(mpRoom);
    const mpRevealData =
      mpRoom.phase === 'REVEAL' && activeMpQuestion
        ? {
            correctIndex:
              mpRoom.revealCorrectIndex >= 0
                ? mpRoom.revealCorrectIndex
                : activeMpQuestion.correctIndex,
            explanation: activeMpQuestion.explanation,
          }
        : null;
    let remainingMs = GAME_CONFIG.QUESTION_TIME_MS;
    if (mpRoom.phase === 'QUESTION') {
      const isHost = mpRoom.hostUid === mpUid;
      let elapsed = 0;
      if (isHost && mpRoom.questionStartedAtMs > 0) {
        elapsed = Math.max(0, nowMs - mpRoom.questionStartedAtMs);
      } else if (mpLocalQuestionStartRef.current.localStartMs > 0) {
        elapsed = Math.max(0, nowMs - mpLocalQuestionStartRef.current.localStartMs);
      } else if (mpRoom.questionStartedAtMs > 0) {
        const rawDiff = nowMs - mpRoom.questionStartedAtMs;
        elapsed = rawDiff > 0 && rawDiff <= GAME_CONFIG.QUESTION_TIME_MS ? rawDiff : 0;
      }
      remainingMs = Math.max(
        0,
        Math.min(GAME_CONFIG.QUESTION_TIME_MS, GAME_CONFIG.QUESTION_TIME_MS - elapsed),
      );
    }

    const myAbility = getProtagonistAbility(selectedProtagonist.id);
    const oppAbility = getProtagonistAbility(resolvedOppProtagonist.id);

    const youFighter: ArenaFighter = {
      id: mpUid,
      name: me.name,
      subtitle: selectedProtagonist.tagline,
      avatar: selectedProtagonist.avatar,
      cash: me.cash,
      maxCashReference: Math.max(GAME_CONFIG.INITIAL_CASH, me.cash + mpRoom.stake),
      score: me.score,
      correctCount: me.correctCount,
      streak: me.streak,
      maxStreak: me.maxStreak,
      answeredIndex: me.answeredIndex >= 0 ? me.answeredIndex : null,
      lastScoreDelta: me.lastScoreDelta,
      abilityName: myAbility.name,
      abilityShort: myAbility.shortLabel,
      defenseReductionRatio: myAbility.fineDefenseReductionRatio,
      lastAbilityTags: me.lastAbilityTags,
    };

    const oppFighter: ArenaFighter = {
      id: oppUid,
      name: opp.name,
      subtitle: resolvedOppProtagonist.tagline,
      avatar: resolvedOppProtagonist.avatar,
      cash: opp.cash,
      maxCashReference: Math.max(GAME_CONFIG.INITIAL_CASH, opp.cash + mpRoom.stake),
      score: opp.score,
      correctCount: opp.correctCount,
      streak: opp.streak,
      maxStreak: opp.maxStreak,
      answeredIndex: opp.answeredIndex >= 0 ? opp.answeredIndex : null,
      lastScoreDelta: opp.lastScoreDelta,
      abilityName: oppAbility.name,
      abilityShort: oppAbility.shortLabel,
      defenseReductionRatio: oppAbility.fineDefenseReductionRatio,
      lastAbilityTags: opp.lastAbilityTags,
    };

    return (
      <div className="min-h-screen bg-[#0B1221]">
        <QuizBattleArena
          modeLabel={`真人連線 · 房號 ${mpRoom.code}`}
          pot={mpRoom.pot}
          phase={
            mpRoom.phase === 'COUNTDOWN' || mpRoom.phase === 'QUESTION' || mpRoom.phase === 'REVEAL'
              ? mpRoom.phase
              : 'REVEAL'
          }
          questionIndex={mpRoom.questionIndex}
          totalQuestions={mpRoom.questionIds.length}
          remainingMs={remainingMs}
          questionDurationMs={GAME_CONFIG.QUESTION_TIME_MS}
          question={activeMpQuestion}
          revealData={mpRevealData}
          you={youFighter}
          opponent={oppFighter}
          onSelectAnswer={(idx) => {
            soundFX.playLockIn();
            void submitMpAnswer(mpRoom.code, mpUid, idx, remainingMs).catch((err) => {
              setMpError(formatMpErrorMessage(err));
            });
          }}
          onForfeit={() => {
            void handleLeaveMpRoom();
          }}
        />
        {pokeNotifierNode}
      </div>
    );
  }

  // =========================================================
  // LOBBY SHELL
  // =========================================================
  const minBossEntryFee = Math.min(...BOSS_PROFILES.map((b) => b.entryFee));
  const isBankrupt = cash <= 0;
  const belowMinBossFee = cash < minBossEntryFee;
  const belowMinMpStake = cash < GAME_CONFIG.STAKE_OPTIONS[0];

  const getHomePortrait = (
    role: (typeof resolvedProtagonists)[number],
    status: ProtagonistPunishStatus = 'NORMAL',
  ) => {
    if (status === 'ULTIMATE_PUNISHED') {
      return {
        image: role.specialPunish.image,
        imgClass: role.specialPunishClass,
      };
    }
    if (status === 'PUNISHED') {
      return {
        image: role.rearPunish.image,
        imgClass: role.punishClass,
      };
    }
    return {
      image: role.avatar,
      imgClass: role.avatarClass,
    };
  };

  const selectedPunishStatus: ProtagonistPunishStatus =
    protagonistPunishMap[selectedProtagonist.id] ?? 'NORMAL';
  const isSelectedPunished = selectedPunishStatus !== 'NORMAL';
  const selectedHomePortrait = getHomePortrait(selectedProtagonist, selectedPunishStatus);
  const selectedAbility = getProtagonistAbility(selectedProtagonist.id);
  const selectedCustomCatchphrase = getCustomCharacterTextsOnly(
    selectedProtagonist.id,
    assetOverrides,
  )?.catchphrase;
  const selectedLobbyMonologue = getProtagonistLobbyMonologue(
    selectedProtagonist.id,
    selectedPunishStatus,
    selectedCustomCatchphrase,
  );

  return (
    <div className="min-h-screen bg-[#0B1221] text-slate-100">
      <header className="border-b border-slate-800 bg-[#0E1629]/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-8 px-4 py-4">
          <button
            type="button"
            onClick={() => setActiveTab('BOSS')}
            className="text-xl font-black tracking-tight text-white whitespace-nowrap shrink-0"
          >
            超級智慧王
          </button>

          <nav className="flex items-center gap-6 overflow-x-auto text-sm font-semibold">
            {(
              [
                { id: 'BOSS', label: '關主挑戰' },
                { id: 'MULTIPLAYER', label: '連線對戰' },
                { id: 'GALLERY', label: '藝廊' },
                { id: 'RULES', label: '遊戲規則' },
                { id: 'HISTORY', label: '戰績紀錄' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`whitespace-nowrap shrink-0 transition-colors ${
                  activeTab === tab.id
                    ? 'text-amber-400 underline decoration-2 underline-offset-8'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleLogoutAccount}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/90 px-3 py-2 text-xs font-bold text-slate-200 transition-colors hover:border-amber-400/60 hover:text-amber-300 whitespace-nowrap shrink-0"
            >
              <LogOut className="h-3.5 w-3.5 text-amber-400" />
              <span>登出帳號</span>
            </button>
            {belowMinMpStake ? (
              <button
                type="button"
                onClick={handleClaimRescue}
                className="rounded-lg bg-emerald-500 px-4 py-2 text-xs font-black text-slate-950 transition-colors hover:bg-emerald-400 whitespace-nowrap shrink-0"
              >
                {isBankrupt
                  ? `已破產 · 領取 $${GAME_CONFIG.RESCUE_CASH.toLocaleString()} 重振資金`
                  : `補齊至 $${GAME_CONFIG.RESCUE_CASH.toLocaleString()} 重振資金`}
              </button>
            ) : null}
          </div>
        </div>
      </header>

      <div className="border-b border-slate-800/80 bg-[#121C33]">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-3 text-sm">
          <div className="flex flex-wrap items-center gap-3">
            <div
              className={`h-14 w-[42px] overflow-hidden rounded-lg ring-2 ${
                isSelectedPunished ? 'ring-purple-400' : 'ring-amber-400/70'
              }`}
            >
              <img
                src={selectedHomePortrait.image}
                alt={playerName}
                referrerPolicy="no-referrer"
                className={`h-full w-full object-cover ${selectedHomePortrait.imgClass}`}
              />
            </div>
            <div>
              <label className="sr-only" htmlFor="player-name-input">
                玩家暱稱
              </label>
              <input
                id="player-name-input"
                type="text"
                maxLength={14}
                value={playerName}
                onChange={(e) => setPlayerName(e.target.value)}
                className="w-36 rounded-lg border border-slate-700 bg-[#0B1221] px-2.5 py-1 text-sm font-bold text-white focus:border-amber-400 focus:outline-none"
              />
              {liveActiveAccount && (
                <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px]">
                  <span className="font-semibold text-slate-400">@{liveActiveAccount.username}</span>
                  <span className="rounded bg-slate-800 px-1.5 py-0.5 font-bold text-slate-200">
                    {liveActiveAccount.educationLevel}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-black ${
                      liveActiveAccount.studyStatus === '正在就讀'
                        ? 'bg-sky-500/20 text-sky-300'
                        : 'bg-emerald-500/20 text-emerald-300'
                    }`}
                  >
                    <GraduationCap className="h-3 w-3" />
                    {liveActiveAccount.studyStatus}
                  </span>
                  <span className="rounded bg-slate-800 px-1.5 py-0.5 text-slate-300">
                    {liveActiveAccount.gender}
                  </span>
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <div className="flex items-center gap-2">
              <Wallet className="h-4 w-4 text-amber-400" />
              <span className="text-xs text-slate-400">持有現金</span>
              <span
                className={`font-mono-num text-lg font-black ${
                  isBankrupt
                    ? 'text-rose-400'
                    : belowMinBossFee
                      ? 'text-orange-300'
                      : 'text-amber-400'
                }`}
              >
                ${cash.toLocaleString()}
              </span>
              {isBankrupt ? (
                <span className="rounded bg-rose-500/20 px-1.5 py-0.5 text-[11px] font-bold text-rose-300">
                  已破產
                </span>
              ) : (
                belowMinBossFee && (
                  <span className="rounded bg-orange-500/20 px-1.5 py-0.5 text-[11px] font-bold text-orange-200">
                    低於最低入場 $${minBossEntryFee}
                  </span>
                )
              )}
            </div>

            {cash < GAME_CONFIG.RESCUE_CASH && (
              <button
                type="button"
                onClick={handleClaimRescue}
                className="text-xs font-bold text-emerald-400 hover:underline whitespace-nowrap shrink-0"
              >
                {isBankrupt
                  ? `領取 $${GAME_CONFIG.RESCUE_CASH.toLocaleString()} 重振資金`
                  : `補齊資金至 $${GAME_CONFIG.RESCUE_CASH.toLocaleString()}`}
              </button>
            )}

            <button
              type="button"
              onClick={() => setActiveTab('MULTIPLAYER')}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${
                mpConnectionState === 'online'
                  ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20'
                  : mpConnectionState === 'connecting'
                    ? 'border-amber-500/40 bg-amber-500/10 text-amber-200 hover:bg-amber-500/20'
                    : 'border-rose-500/40 bg-rose-500/10 text-rose-300 hover:bg-rose-500/20'
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  mpConnectionState === 'online'
                    ? 'bg-emerald-400'
                    : mpConnectionState === 'connecting'
                      ? 'bg-amber-400 animate-pulse'
                      : 'bg-rose-400'
                }`}
              />
              <span>
                {mpConnectionState === 'online'
                  ? `連線正常 · ${onlineCount} 人在線`
                  : mpConnectionState === 'connecting'
                    ? `連線中 · ${onlineCount} 人`
                    : '連線中斷'}
              </span>
              {mpConnectionState === 'online' && matchingCount > 0 && (
                <span className="text-[11px] font-black text-amber-300">
                  · {matchingCount} 配對中
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={handleToggleMute}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/80 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-700 whitespace-nowrap shrink-0"
            >
              {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
              <span>{muted ? '靜音中' : '音效開啟'}</span>
            </button>
          </div>
        </div>
      </div>

      <main className="pb-12">
        {activeTab === 'BOSS' && (
          <div className="mx-auto max-w-6xl px-4 pt-6">
            <div className="relative overflow-hidden rounded-2xl border border-slate-700/70 bg-[#162038]">
              <img
                src={STAGE_BG_IMAGE}
                alt="知識王舞台"
                referrerPolicy="no-referrer"
                className="absolute inset-0 h-full w-full object-cover opacity-40"
              />
              <div className="relative flex flex-col items-center justify-between gap-6 bg-gradient-to-r from-[#0B1221]/95 via-[#0B1221]/85 to-[#0B1221]/55 p-6 sm:flex-row sm:p-8">
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-amber-300">
                    限時 {GAME_CONFIG.QUESTION_TIME_MS / 1000} 秒快答 · 連對加成 · 漸進關卡挑戰
                  </p>
                  <h1
                    className="mt-2 text-3xl font-black text-white sm:text-4xl"
                    style={{ textWrap: 'balance' }}
                  >
                    知識對決舞台，展現你的極速反應！
                  </h1>
                  <p className="mt-2 max-w-xl text-sm text-slate-300">
                    從{PROTAGONIST_ROLES.length}位擁有不同專屬能力的主角中挑選分身，依序迎戰從校園社團、占星量子到終極 99% 隨機王座的 {BOSS_PROFILES.length} 大關卡，靠連續答對累積優勢並解鎖更高殿堂！
                  </p>

                  {/* Protagonist Selector */}
                  <div className="mt-5">
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-bold text-slate-300">
                        選擇出戰主角（{PROTAGONIST_ROLES.length} 位角色任選）
                      </span>
                      <span className="font-semibold text-amber-300">
                        {selectedProtagonist.name} · {selectedProtagonist.tagline}
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-2 sm:grid-cols-6 sm:max-w-3xl">
                      {resolvedProtagonists.map((role) => {
                        const isSelected = role.id === selectedProtagonist.id;
                        const rolePunishStatus: ProtagonistPunishStatus =
                          protagonistPunishMap[role.id] ?? 'NORMAL';
                        const isRolePunished = rolePunishStatus !== 'NORMAL';
                        const rolePortrait = getHomePortrait(role, rolePunishStatus);
                        const roleAbility = getProtagonistAbility(role.id);
                        return (
                          <button
                            key={role.id}
                            type="button"
                            onClick={() => handleSelectProtagonist(role.id)}
                            className={`group flex flex-col items-center overflow-hidden rounded-xl border-2 p-1.5 text-center transition-all ${
                              isRolePunished
                                ? isSelected
                                  ? 'border-purple-400 bg-purple-500/15 shadow-lg shadow-purple-500/20'
                                  : 'border-purple-500/75 bg-purple-950/20 hover:border-purple-400'
                                : isSelected
                                  ? 'border-amber-400 bg-amber-400/15 shadow-lg shadow-amber-500/15'
                                  : 'border-slate-700/80 bg-[#0E1629]/90 hover:border-slate-500'
                            }`}
                          >
                            <div className="aspect-[3/4] w-full overflow-hidden rounded-lg">
                              <img
                                src={rolePortrait.image}
                                alt={role.name}
                                referrerPolicy="no-referrer"
                                className={`h-full w-full object-cover ${rolePortrait.imgClass}`}
                              />
                            </div>
                            <span
                              className={`mt-1.5 w-full truncate text-[11px] font-black ${
                                isSelected
                                  ? isRolePunished
                                    ? 'text-purple-300'
                                    : 'text-amber-300'
                                  : 'text-slate-200 group-hover:text-white'
                              }`}
                            >
                              {role.name}
                            </span>
                            <span className="mt-0.5 w-full truncate text-[10px] font-bold leading-tight text-sky-300">
                              {roleAbility.name}
                            </span>
                            <span className="w-full truncate text-[9px] leading-tight text-slate-400">
                              {roleAbility.shortLabel}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    {/* Selected Character Ability & Self-Monologue */}
                    <div
                      className={`mt-3 sm:max-w-3xl rounded-xl border px-4 py-2.5 text-xs ${
                        isSelectedPunished
                          ? 'border-purple-500/70 bg-purple-950/25'
                          : 'border-slate-700/80 bg-[#0E1629]/90'
                      }`}
                    >
                      <div className="text-[11px] leading-relaxed">
                        <span className="font-bold text-sky-300">{selectedAbility.name}：</span>
                        <span className="text-slate-300">{selectedAbility.summary}</span>
                      </div>
                      <p className="mt-1.5 border-t border-slate-800/80 pt-1.5 text-xs font-medium leading-relaxed text-slate-100">
                        <span
                          className={`font-bold ${
                            isSelectedPunished ? 'text-purple-300' : 'text-amber-300'
                          }`}
                        >
                          {selectedProtagonist.name}：
                        </span>
                        {selectedLobbyMonologue.monologue}
                      </p>
                    </div>
                  </div>
                </div>

                <div
                  className={`shrink-0 overflow-hidden rounded-2xl border-2 bg-[#0E1629] shadow-2xl ${
                    isSelectedPunished ? 'border-purple-500' : 'border-amber-400/70'
                  }`}
                >
                  <div className="h-64 w-[192px] overflow-hidden">
                    <img
                      src={selectedHomePortrait.image}
                      alt={playerName}
                      referrerPolicy="no-referrer"
                      className={`h-full w-full object-cover ${selectedHomePortrait.imgClass}`}
                    />
                  </div>
                  <div className="border-t border-slate-800 bg-[#0E1629]/95 px-3 py-2 text-center">
                    <div className="text-xs font-black text-white">{playerName}</div>
                    <div className="text-[11px] text-amber-300">
                      {selectedProtagonist.tagline} · {selectedAbility.name}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-6 flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-xl font-black text-white">知識系關主對戰（共 {BOSS_PROFILES.length} 關）</h2>
              <span className="text-xs text-slate-400">
                起始資金 $500 · 答對率 65%–99% 漸進、浮動與最終隨機挑戰 · 勝出一關解鎖下一關
              </span>
            </div>

            <div className="mt-4 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {BOSS_PROFILES.map((boss) => {
                const stats = bossStats[boss.id] ?? {
                  wins: 0,
                  losses: 0,
                  spankedBoss: 0,
                  spankedByBoss: 0,
                };
                const currentBossCash = getRecordedBossCash(boss);
                const bossCashDelta = currentBossCash - boss.startingCash;
                const effectiveAccuracy = resolveBossAccuracy(boss, assetOverrides);
                const isFluctuating =
                  typeof boss.accuracyMin === 'number' &&
                  typeof boss.accuracyMax === 'number' &&
                  typeof assetOverrides[boss.id]?.accuracy !== 'number';
                const resolvedTexts = resolveCharacterTexts(boss.id, assetOverrides);
                const reqBoss = boss.unlockRequirementBossId
                  ? BOSS_PROFILES.find((b) => b.id === boss.unlockRequirementBossId) ?? null
                  : null;
                const isUnlocked = !reqBoss || (bossStats[reqBoss.id]?.wins ?? 0) > 0;
                const canAfford = cash >= boss.entryFee;

                // Top-Left: Combat Outcome Badge (勝負戰績)
                let leftLabel = '初見挑戰';
                let leftStyle = 'bg-slate-900/85 text-slate-300 border border-slate-700/80';
                if (!isUnlocked) {
                  leftLabel = `第 ${boss.stageNumber} 關未解鎖`;
                  leftStyle = 'bg-slate-950/90 text-slate-400 border border-slate-700';
                } else if (stats.wins > 0 && stats.losses === 0) {
                  leftLabel = `連勝制霸 ${stats.wins}場`;
                  leftStyle = 'bg-amber-400 text-slate-950';
                } else if (stats.wins > 0 || stats.losses > 0) {
                  leftLabel = `${stats.wins}勝 ${stats.losses}敗`;
                  leftStyle =
                    stats.wins >= stats.losses
                      ? 'bg-sky-400 text-slate-950'
                      : 'bg-slate-800/95 text-rose-300 border border-rose-500/50';
                }

                return (
                  <div
                    key={boss.id}
                    className={`flex flex-col justify-between overflow-hidden rounded-2xl border bg-[#162038] transition-transform ${
                      isUnlocked
                        ? 'border-slate-700/80 hover:-translate-y-0.5'
                        : 'border-slate-800/90 opacity-90'
                    }`}
                  >
                    <div>
                      <div className="relative aspect-[3/4] w-full overflow-hidden bg-slate-900">
                        {boss.isRandomMirrorStage && !assetOverrides[boss.id]?.AVATAR?.image ? (
                          <div
                            className={`relative h-full w-full ${!isUnlocked ? 'grayscale-[45%] brightness-65' : ''}`}
                          >
                            <div className="grid h-full w-full grid-cols-2 grid-rows-2 gap-0.5 bg-slate-950">
                              <img
                                src={resolveBossAssetsWithOverrides('boss_queen', assetOverrides).avatar}
                                alt="知識女王"
                                referrerPolicy="no-referrer"
                                className="h-full w-full object-cover object-top opacity-80"
                              />
                              <img
                                src={resolveBossAssetsWithOverrides('boss_luna', assetOverrides).avatar}
                                alt="月城露娜"
                                referrerPolicy="no-referrer"
                                className="h-full w-full object-cover object-top opacity-80"
                              />
                              <img
                                src={resolveBossAssetsWithOverrides('boss_reina', assetOverrides).avatar}
                                alt="九條玲奈"
                                referrerPolicy="no-referrer"
                                className="h-full w-full object-cover object-top opacity-80"
                              />
                              <img
                                src={selectedProtagonist.avatar}
                                alt={selectedProtagonist.name}
                                referrerPolicy="no-referrer"
                                className="h-full w-full object-cover object-top opacity-80"
                              />
                            </div>
                            <div className="absolute inset-0 flex flex-col items-center justify-center bg-gradient-to-t from-[#0B1221]/90 via-[#0B1221]/45 to-[#0B1221]/35 p-3 text-center">
                              <span className="rounded-lg border border-amber-400/70 bg-amber-400/20 px-3 py-1 text-xs font-black text-amber-300 shadow-lg backdrop-blur-sm">
                                隨機抽選關主／主角
                              </span>
                              <span className="mt-2 font-mono-num text-2xl font-black text-white drop-shadow">
                                99% 極限對決
                              </span>
                            </div>
                          </div>
                        ) : (
                          <img
                            src={resolveBossAssetsWithOverrides(boss.id, assetOverrides).avatar}
                            alt={boss.name}
                            referrerPolicy="no-referrer"
                            className={`h-full w-full object-cover transition-all ${
                              resolveBossAssetsWithOverrides(boss.id, assetOverrides).avatarClass
                            } ${!isUnlocked ? 'grayscale-[45%] brightness-65' : ''}`}
                          />
                        )}

                        {/* Top-Left Combat Record */}
                        <div
                          className={`absolute left-2.5 top-2.5 rounded-md px-2 py-1 text-[11px] font-black shadow ${leftStyle}`}
                        >
                          {leftLabel}
                        </div>

                        {/* Top-Right Punishment Records (Never Merged) */}
                        {(stats.spankedBoss > 0 || stats.spankedByBoss > 0) && (
                          <div className="absolute right-2.5 top-2.5 flex flex-col items-end gap-1.5">
                            {stats.spankedBoss > 0 && (
                              <div className="rounded-md bg-emerald-500 px-2 py-1 text-[11px] font-black text-slate-950 shadow">
                                親手打屁股 ×{stats.spankedBoss}
                              </div>
                            )}
                            {stats.spankedByBoss > 0 && (
                              <div className="rounded-md bg-rose-500 px-2 py-1 text-[11px] font-black text-white shadow">
                                曾被打屁股 ×{stats.spankedByBoss}
                              </div>
                            )}
                          </div>
                        )}

                        {!isUnlocked && reqBoss && (
                          <div className="absolute inset-x-0 bottom-0 flex items-center justify-center gap-1.5 bg-slate-950/85 px-3 py-2 text-xs font-bold text-slate-200 backdrop-blur-sm">
                            <Lock className="h-3.5 w-3.5 text-amber-400" />
                            <span>擊敗「{reqBoss.name}」後開放</span>
                          </div>
                        )}
                      </div>

                      <div className="p-4">
                        <div className="flex items-center justify-between gap-2 text-xs text-slate-400">
                          <span>
                            第 {boss.stageNumber} 關 · {boss.city}
                          </span>
                          <span
                            className={`tabular-nums ${
                              isFluctuating
                                ? 'font-bold text-sky-300'
                                : boss.isRandomMirrorStage
                                  ? 'font-bold text-amber-300'
                                  : ''
                            }`}
                          >
                            {isFluctuating
                              ? `浮動 ${Math.round((boss.accuracyMin ?? 0.7) * 100)}–${Math.round((boss.accuracyMax ?? 0.99) * 100)}%`
                              : `答題準確率 ${Math.round(effectiveAccuracy * 100)}%`}
                          </span>
                        </div>
                        <h3 className="mt-1 text-lg font-black text-white">
                          {boss.name} · {boss.title}
                        </h3>
                        <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
                          「{resolvedTexts.catchphrase}」
                        </p>
                      </div>
                    </div>

                    <div className="border-t border-slate-800 p-4">
                      <div className="mb-3 flex items-center justify-between gap-2 text-xs">
                        <span className="text-slate-400">入場押注 / 關主資金</span>
                        <span className="font-mono-num font-bold text-amber-400 text-right">
                          ${boss.entryFee.toLocaleString()} /{' '}
                          <span
                            className={
                              currentBossCash === 0
                                ? 'text-rose-400'
                                : bossCashDelta > 0
                                  ? 'text-emerald-300'
                                  : bossCashDelta < 0
                                    ? 'text-sky-300'
                                    : 'text-amber-400'
                            }
                          >
                            ${currentBossCash.toLocaleString()}
                          </span>
                          {currentBossCash === 0 && (
                            <span className="ml-1 text-[10px] font-medium text-slate-400">
                              (下戰重振 ${boss.startingCash.toLocaleString()})
                            </span>
                          )}
                        </span>
                      </div>
                      {isUnlocked && !canAfford && (
                        <div
                          className={`mb-2.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold leading-snug ${
                            isBankrupt
                              ? 'border-rose-500/40 bg-rose-950/40 text-rose-200'
                              : 'border-amber-500/35 bg-amber-950/35 text-amber-200'
                          }`}
                        >
                          {isBankrupt
                            ? '目前現金 $0（已破產歸零），請先於上方領取重振資金。'
                            : cash < GAME_CONFIG.RESCUE_CASH
                              ? `資金不足（需 $${boss.entryFee.toLocaleString()}，尚差 $${(boss.entryFee - cash).toLocaleString()}）；可挑戰低門檻關主或補齊資金。`
                              : `目前現金不足（需 $${boss.entryFee.toLocaleString()}，尚差 $${(boss.entryFee - cash).toLocaleString()}）；請先累積獎金再戰。`}
                        </div>
                      )}
                      <button
                        type="button"
                        disabled={!isUnlocked || !canAfford}
                        onClick={() => startBossMatch(boss)}
                        className="flex w-full items-center justify-center gap-2 rounded-xl bg-amber-400 px-4 py-2.5 text-sm font-black text-slate-950 transition-colors hover:bg-amber-300 disabled:cursor-not-allowed disabled:bg-slate-700 disabled:text-slate-400"
                      >
                        {!isUnlocked && reqBoss ? (
                          <>
                            <Lock className="h-4 w-4" />
                            <span>需先擊敗「{reqBoss.name}」解鎖</span>
                          </>
                        ) : (
                          <>
                            <Swords className="h-4 w-4" />
                            <span>
                              {canAfford
                                ? `押 $${boss.entryFee.toLocaleString()} 挑戰`
                                : isBankrupt
                                  ? '已破產（$0），無法挑戰'
                                  : `資金不足（尚差 $${(boss.entryFee - cash).toLocaleString()}）`}
                            </span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {activeTab === 'MULTIPLAYER' && (
          <div className="mx-auto max-w-4xl px-4 pt-6">
            <div className="rounded-2xl border border-slate-700/80 bg-[#162038] p-6 shadow-xl">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h2 className="text-2xl font-black text-white">真人即時連線對戰</h2>
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-0.5 text-xs font-black ${
                        mpConnectionState === 'online'
                          ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-300'
                          : mpConnectionState === 'connecting'
                            ? 'border-amber-400/50 bg-amber-500/15 text-amber-200'
                            : 'border-rose-400/50 bg-rose-500/15 text-rose-300'
                      }`}
                    >
                      <span
                        className={`h-2 w-2 rounded-full ${
                          mpConnectionState === 'online'
                            ? 'bg-emerald-400'
                            : mpConnectionState === 'connecting'
                              ? 'bg-amber-400 animate-pulse'
                              : 'bg-rose-400'
                        }`}
                      />
                      {mpConnectionState === 'online'
                        ? '已連線 · 配對開放中'
                        : mpConnectionState === 'connecting'
                          ? '正在連線大廳...'
                          : '連線中斷，請稍後重試'}
                    </span>
                  </div>
                  <p className="mt-1 text-sm text-slate-300">
                    使用你選定的出戰主角與專屬能力，和線上的真實玩家進行 8 秒快答賭注對決！
                  </p>
                </div>
                <div className="flex items-center gap-4 text-right text-xs">
                  <div className="rounded-xl border border-slate-700/80 bg-[#0E1629] px-3.5 py-2">
                    <div className="text-slate-400">目前上線人數</div>
                    <div className="mt-0.5 font-mono-num text-lg font-black text-emerald-400">
                      {onlineCount} 人
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-700/80 bg-[#0E1629] px-3.5 py-2">
                    <div className="text-slate-400">正在配對人數</div>
                    <div className="mt-0.5 font-mono-num text-lg font-black text-amber-400">
                      {matchingCount} 人
                    </div>
                  </div>
                </div>
              </div>

              {mpError && (
                <div className="mt-4 flex items-center gap-2 rounded-xl border border-rose-500/50 bg-rose-950/45 px-4 py-3 text-xs font-bold text-rose-200">
                  <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
                  <span>{mpError}</span>
                </div>
              )}

              {belowMinMpStake && (
                    <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-500/40 bg-rose-950/35 px-4 py-3 text-xs text-rose-200">
                      <span>
                        目前持有現金 ${cash.toLocaleString()}，低於最低連線賭注 ${GAME_CONFIG.STAKE_OPTIONS[0]}，請先領取重振資金。
                      </span>
                      <button
                        type="button"
                        onClick={handleClaimRescue}
                        className="rounded-lg bg-emerald-500 px-3.5 py-1.5 font-black text-slate-950 hover:bg-emerald-400"
                      >
                        補齊至 ${GAME_CONFIG.RESCUE_CASH.toLocaleString()}
                      </button>
                    </div>
                  )}

                  <div className="mt-6">
                    <label className="text-xs font-bold text-slate-300">本局入場賭注</label>
                    <div className="mt-2 grid grid-cols-3 gap-3">
                      {GAME_CONFIG.STAKE_OPTIONS.map((stake) => {
                        const affordable = cash >= stake;
                        const active = mpStake === stake;
                        return (
                          <button
                            key={stake}
                            type="button"
                            disabled={!affordable || mpBusy}
                            onClick={() => setMpStake(stake)}
                            className={`rounded-xl border py-3 font-mono-num text-base font-black transition-all ${
                              active
                                ? 'border-amber-400 bg-amber-400/20 text-amber-300 ring-2 ring-amber-400/40'
                                : affordable
                                  ? 'border-slate-700 bg-[#0E1629] text-white hover:border-slate-500'
                                  : 'border-slate-800 bg-[#0E1629]/50 text-slate-600 cursor-not-allowed'
                            }`}
                          >
                            ${stake.toLocaleString()}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="mt-6 grid gap-4 md:grid-cols-2">
                    <div className="rounded-xl border border-slate-700/70 bg-[#0E1629] p-5">
                      <h3 className="text-base font-black text-white">配對或建立房間</h3>
                      <p className="mt-1 text-xs text-slate-400">
                        公開配對將自動加入等待中的對手或建立公開房；私人房則產生 4 碼房號邀請好友。
                      </p>
                      <div className="mt-4 space-y-2.5">
                        <button
                          type="button"
                          disabled={mpBusy || cash < mpStake}
                          onClick={() => {
                            void handleMpQuickMatch();
                          }}
                          className="flex w-full items-center justify-center gap-2 rounded-xl bg-amber-400 px-4 py-3 text-sm font-black text-slate-950 transition-colors hover:bg-amber-300 disabled:cursor-not-allowed disabled:bg-slate-700 disabled:text-slate-400"
                        >
                          <Users className="h-4 w-4" />
                          <span>{mpBusy ? '配對處理中...' : '快速配對公開對戰'}</span>
                        </button>
                        <button
                          type="button"
                          disabled={mpBusy || cash < mpStake}
                          onClick={() => {
                            void handleMpCreatePrivate();
                          }}
                          className="w-full rounded-xl border border-slate-700 bg-slate-800 px-4 py-2.5 text-sm font-bold text-slate-200 transition-colors hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          建立私人好友房
                        </button>
                      </div>
                    </div>

                    <div className="rounded-xl border border-slate-700/70 bg-[#0E1629] p-5">
                      <h3 className="text-base font-black text-white">輸入房號加入好友</h3>
                      <p className="mt-1 text-xs text-slate-400">
                        輸入對方建立的房間代碼（例：A7K3）即可立即開戰。
                      </p>
                      <div className="mt-4 flex gap-2">
                        <input
                          type="text"
                          maxLength={8}
                          disabled={mpBusy}
                          placeholder="輸入 4 碼房號"
                          value={joinCodeInput}
                          onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                          className="flex-1 rounded-xl border border-slate-700 bg-[#162038] px-4 py-3 font-mono-num text-lg font-black uppercase tracking-widest text-white placeholder:text-sm placeholder:tracking-normal placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
                        />
                        <button
                          type="button"
                          disabled={mpBusy || joinCodeInput.trim().length < 4}
                          onClick={() => {
                            void handleMpJoinByCode();
                          }}
                          className="rounded-xl bg-sky-400 px-5 py-3 text-sm font-black text-slate-950 transition-colors hover:bg-sky-300 disabled:cursor-not-allowed disabled:bg-slate-700 disabled:text-slate-400 whitespace-nowrap"
                        >
                          加入房間
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Online players & poke/invite panel */}
                  <div className="mt-5 rounded-xl border border-slate-700/70 bg-[#0E1629] p-4 sm:p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Hand className="h-4 w-4 text-sky-400" />
                        <h3 className="text-sm font-black text-white">線上玩家 · 戳戳與邀請對戰</h3>
                      </div>
                      <span className="font-mono-num text-xs font-bold text-slate-400">
                        共 {onlineCount} 人在線
                      </span>
                    </div>
                    {onlinePlayers.filter((p) => p.uid !== mpUid).length === 0 ? (
                      <p className="mt-3 rounded-lg border border-slate-800 bg-[#162038]/60 px-3 py-4 text-center text-xs text-slate-400">
                        目前只有你在線上，等朋友開啟頁面後就能戳他或直接邀請開戰。
                      </p>
                    ) : (
                      <div className="mt-3 grid gap-2 sm:grid-cols-2">
                        {onlinePlayers
                          .filter((p) => p.uid !== mpUid)
                          .slice(0, 12)
                          .map((player) => {
                            const role =
                              resolvedProtagonists.find((r) => r.id === player.protagonistId) ??
                              resolvedDefaultProtagonist;
                            const onCd = (pokeCooldowns[player.uid] ?? 0) > Date.now();
                            const statusLabel =
                              player.status === 'MATCHING'
                                ? '配對中'
                                : player.status === 'IN_MATCH'
                                  ? '對戰中'
                                  : '大廳中';
                            const statusColor =
                              player.status === 'MATCHING'
                                ? 'text-amber-300'
                                : player.status === 'IN_MATCH'
                                  ? 'text-sky-300'
                                  : 'text-emerald-300';
                            return (
                              <div
                                key={player.uid}
                                className="flex items-center gap-2.5 rounded-xl border border-slate-800 bg-[#162038] p-2.5"
                              >
                                <img
                                  src={role.avatar}
                                  alt={player.displayName}
                                  referrerPolicy="no-referrer"
                                  className="h-10 w-10 shrink-0 rounded-lg object-cover object-top ring-1 ring-slate-600"
                                />
                                <div className="min-w-0 flex-1">
                                  <div className="truncate text-xs font-black text-white">
                                    {player.displayName}
                                  </div>
                                  <div className={`text-[11px] font-bold ${statusColor}`}>
                                    {statusLabel}
                                  </div>
                                </div>
                                <div className="flex shrink-0 items-center gap-1.5">
                                  <button
                                    type="button"
                                    disabled={onCd}
                                    onClick={() => handlePokePlayer(player)}
                                    className="rounded-lg border border-sky-400/50 bg-sky-500/15 px-2.5 py-1.5 text-[11px] font-bold text-sky-200 transition-colors hover:bg-sky-500/25 disabled:cursor-not-allowed disabled:opacity-40"
                                  >
                                    戳一下
                                  </button>
                                  {player.status !== 'IN_MATCH' && (
                                    <button
                                      type="button"
                                      disabled={mpBusy || cash < mpStake}
                                      onClick={() => {
                                        void handleInvitePlayer(player);
                                      }}
                                      className="rounded-lg bg-amber-400 px-2.5 py-1.5 text-[11px] font-black text-slate-950 transition-colors hover:bg-amber-300 disabled:cursor-not-allowed disabled:bg-slate-700 disabled:text-slate-400"
                                    >
                                      邀對戰
                                    </button>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                      </div>
                    )}
                  </div>
            </div>
          </div>
        )}

        {activeTab === 'GALLERY' && (
          <PunishmentGallery
            unlocked={galleryUnlocked}
            onUnlock={() => setGalleryUnlocked(true)}
            onLock={() => setGalleryUnlocked(false)}
            bossStats={bossStats}
            assetOverrides={assetOverrides}
            onUpdateSlot={handleUpdateAssetSlot}
            onUpdateTexts={handleUpdateCharacterTexts}
            onUpdateBossAccuracy={handleUpdateBossAccuracy}
            onResetSlot={handleResetAssetSlot}
            onResetCharacter={handleResetCharacterAssets}
            onResetAllOverrides={handleResetAllAssetOverrides}
            onResetAllState={handleResetAllState}
            onOpenAdminPortal={() => setAdminPortalOpen(true)}
          />
        )}

        {activeTab === 'RULES' && <RulesAndHostingGuide />}

        {activeTab === 'HISTORY' && (
          <div className="mx-auto max-w-4xl space-y-6 px-4 pt-6">
            <div className="rounded-2xl border border-slate-700/80 bg-[#162038] p-6">
              <div className="flex items-center justify-between border-b border-slate-800 pb-4">
                <div className="flex items-center gap-2">
                  <History className="h-5 w-5 text-amber-400" />
                  <h2 className="text-xl font-black text-white">永久對戰與破產懲罰戰績簿</h2>
                </div>
                <span className="text-xs text-slate-400">戰績紀錄</span>
              </div>

              {history.length === 0 ? (
                <div className="py-12 text-center text-sm text-slate-400">
                  目前還沒有對戰紀錄，快去挑戰關主吧！
                </div>
              ) : (
                <div className="mt-4 divide-y divide-slate-800">
                  {history.map((item) => (
                    <div key={item.id} className="space-y-1.5 py-3.5 text-sm">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex flex-wrap items-center gap-3">
                          <span className="font-mono-num text-xs text-slate-400">
                            {item.timestamp}
                          </span>
                          <span className="text-xs text-slate-400">{item.mode}</span>
                          <span className="font-bold text-white">vs {item.opponentName}</span>
                          {item.bankruptPunished && (
                            <span
                              className={`text-xs font-black ${
                                item.result === 'WIN' ? 'text-emerald-400' : 'text-rose-400'
                              }`}
                            >
                              {item.result === 'WIN'
                                ? `· 打「${item.opponentName}」屁股`
                                : `· 被「${item.opponentName}」打屁股`}
                              {item.isUltimatePunishment ? '（終極懲罰）' : ''}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-4">
                          <span
                            className={`font-bold ${
                              item.result === 'WIN'
                                ? 'text-emerald-400'
                                : item.result === 'LOSS'
                                  ? 'text-rose-400'
                                  : 'text-slate-300'
                            }`}
                          >
                            {item.result === 'WIN' ? '勝出' : item.result === 'LOSS' ? '落敗' : '平手'}
                          </span>
                          <span className="font-mono-num text-xs text-amber-400">
                            結算餘額 ${item.cashAfter.toLocaleString()}
                          </span>
                        </div>
                      </div>
                      <p className="text-xs text-slate-300">
                        嘲諷評語：{item.tauntComment}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <PunishmentSummaryTable bossStats={bossStats} mpStats={mpStats} />
          </div>
        )}
      </main>

      <AdminPortalModal
        open={adminPortalOpen}
        googleUser={googleUser}
        hasGoogleToken={hasGoogleToken}
        sheetInfo={sheetInfo}
        sheetPlayers={sheetPlayers}
        sheetMatchLogs={sheetMatchLogs}
        localAccounts={localAccounts}
        onClose={() => setAdminPortalOpen(false)}
        onSheetInfoChange={setSheetInfo}
        onSheetPlayersLoaded={setSheetPlayers}
        onSheetMatchLogsLoaded={setSheetMatchLogs}
        onLocalAccountsChange={handleLocalAccountsChange}
        onDeleteAccount={handleDeleteAccount}
        requestSheetConfirm={requestSheetConfirm}
      />

      <SheetConfirmModal
        request={pendingSheetConfirm}
        busy={confirmBusy}
        error={confirmError}
        onCancel={() => {
          setConfirmError(null);
          setPendingSheetConfirm(null);
        }}
        onConfirm={handleConfirmSheetAction}
      />

      {pokeNotifierNode}
    </div>
  );
}
