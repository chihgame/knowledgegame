import { getApp, getApps, initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  getAuth,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type Auth,
  type User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';
import {
  BOSS_PROFILES,
  GAME_CONFIG,
  type BossRecordStats,
  type ProtagonistPunishStatus,
} from '../shared/gameData';
import { getProtagonistById } from '../clientAssets';

export const SHEETS_SCOPE = 'https://www.googleapis.com/auth/spreadsheets';
export const DEFAULT_SHEET_TAB_NAME = '玩家統計比較';
export const DEFAULT_MATCH_LOG_TAB_NAME = '對戰與懲罰紀錄';
export const SHEET_LINK_STORAGE_KEY = 'quiz_bankrupt_sheet_link_v1';
export const LOCAL_ACCOUNTS_STORAGE_KEY = 'quiz_bankrupt_local_accounts_v1';
export const PLAYER_SYNC_URL_STORAGE_KEY = 'quiz_bankrupt_apps_script_url_v1';

export const OWNER_ADMIN_EMAIL =
  (import.meta.env.VITE_ADMIN_EMAIL as string | undefined)?.trim().toLowerCase() ||
  'baa000123456@gmail.com';

export const EDUCATION_LEVELS = [
  '國小',
  '國中',
  '高中職',
  '大學',
  '大學以上',
] as const;
export type EducationLevel = (typeof EDUCATION_LEVELS)[number];

export const STUDY_STATUSES = ['正在就讀', '已經畢業'] as const;
export type StudyStatus = (typeof STUDY_STATUSES)[number];

export const GENDER_OPTIONS = ['生理男', '生理女'] as const;
export type GenderOption = (typeof GENDER_OPTIONS)[number];

export interface SheetMatchRecord {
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

export type PunishmentStatus = '無懲罰' | '普通懲罰' | '終極懲罰';

export interface SheetMatchLogEntry {
  matchId: string;
  recordedAt: string;
  username: string;
  nickname: string;
  educationLevel: EducationLevel;
  studyStatus: StudyStatus;
  gender: GenderOption;
  mode: '關主挑戰' | '真人連線';
  opponentName: string;
  result: 'WIN' | 'LOSS' | 'TIE';
  bankruptPunished: boolean;
  isUltimatePunishment: boolean;
  punishmentStatus: PunishmentStatus;
  spankDetail: string;
  cashAfter: number;
  tauntComment: string;
  rowIndex?: number;
}

export interface PlayerAccountRecord {
  username: string;
  passwordHash: string;
  nickname: string;
  educationLevel: EducationLevel;
  studyStatus: StudyStatus;
  gender: GenderOption;
  selectedProtagonistId: string;
  cash: number;
  totalWins: number;
  totalLosses: number;
  totalSpankedBoss: number;
  totalSpankedByBoss: number;
  totalUltimateSpankedBoss?: number;
  totalUltimateSpankedByBoss?: number;
  highestUnlockedStage: number;
  bossCashMap: Record<string, number>;
  bossStats: Record<string, BossRecordStats>;
  protagonistPunishMap?: Record<string, ProtagonistPunishStatus>;
  history: SheetMatchRecord[];
  createdAt: string;
  updatedAt: string;
  rowIndex?: number;
}

export interface SheetConnectionInfo {
  spreadsheetId: string;
  title: string;
  sheetName: string;
  spreadsheetUrl: string;
}

export const ACTIVE_ACCOUNT_STORAGE_KEY = 'quiz_bankrupt_active_username_v1';
export const LAST_USED_USERNAME_KEY = 'quiz_bankrupt_last_username_v1';

// Clean human-readable spreadsheet columns for the owner (no password hashes).
export const SHEET_HEADERS = [
  '帳號',
  '暱稱',
  '學歷',
  '就學狀態',
  '性別',
  '出戰角色',
  '目前現金',
  '總勝場',
  '總敗場',
  '勝率',
  '打屁股次數',
  '被打屁股次數',
  '終極打屁股次數',
  '被終極懲罰次數',
  '最高突破關卡',
  '建立時間',
  '最後更新時間',
  '安全驗證',
] as const;

export const MATCH_LOG_HEADERS = [
  '紀錄ID',
  '對戰時間',
  '玩家帳號',
  '玩家暱稱',
  '學歷',
  '就學狀態',
  '性別',
  '對戰模式',
  '對手名稱',
  '勝負結果',
  '懲罰狀態',
  '打屁股對象（懲罰明細）',
  '結算後現金',
  '對戰紀錄／嗆聲',
] as const;

// OAuth access token is kept strictly in JS memory (never localStorage/sessionStorage).
let cachedAccessToken: string | null = null;
type AuthListener = (user: User | null, hasToken: boolean) => void;
const authListeners = new Set<AuthListener>();

function getFirebaseAuthInstance(): Auth {
  const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
  return getAuth(app);
}

function notifyAuthListeners(explicitUser?: User | null): void {
  const auth = getFirebaseAuthInstance();
  const user = explicitUser !== undefined ? explicitUser : auth.currentUser;
  const hasToken = Boolean(user && cachedAccessToken);
  for (const listener of authListeners) {
    listener(user, hasToken);
  }
}

export function getCachedGoogleAccessToken(): string | null {
  return cachedAccessToken;
}

export function isAuthorizedOwnerEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  return email.trim().toLowerCase() === OWNER_ADMIN_EMAIL;
}

export function subscribeGoogleAuth(onUserChange: AuthListener): () => void {
  const auth = getFirebaseAuthInstance();
  authListeners.add(onUserChange);
  const unsub = onAuthStateChanged(auth, (user) => {
    if (!user) {
      cachedAccessToken = null;
    }
    notifyAuthListeners(user);
  });
  return () => {
    authListeners.delete(onUserChange);
    unsub();
  };
}

export async function signInWithGoogleSheets(): Promise<{ user: User; accessToken: string }> {
  const auth = getFirebaseAuthInstance();
  const provider = new GoogleAuthProvider();
  provider.addScope(SHEETS_SCOPE);
  provider.setCustomParameters({
    prompt: 'consent',
  });

  const result = await signInWithPopup(auth, provider);
  const credential = GoogleAuthProvider.credentialFromResult(result);
  const token = credential?.accessToken ?? null;
  if (!token) {
    throw new Error('未能取得 Google 試算表存取授權，請重新登入並勾選試算表權限。');
  }
  cachedAccessToken = token;
  notifyAuthListeners(result.user);
  return { user: result.user, accessToken: token };
}

export async function signOutGoogleSheets(): Promise<void> {
  cachedAccessToken = null;
  const auth = getFirebaseAuthInstance();
  await signOut(auth);
  notifyAuthListeners(null);
}

export function parseSpreadsheetId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  const urlMatch = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (urlMatch?.[1]) {
    return urlMatch[1];
  }
  if (/^[a-zA-Z0-9-_]{15,120}$/.test(trimmed)) {
    return trimmed;
  }
  return null;
}

export class SheetsApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = 'SheetsApiError';
    this.status = status;
  }
}

async function sheetsFetch<T>(
  url: string,
  token: string,
  init: RequestInit = {},
): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      ...(init.headers ?? {}),
    },
  });

  if (res.status === 401) {
    cachedAccessToken = null;
    notifyAuthListeners();
    throw new SheetsApiError(401, 'Google 授權已過期，請重新點擊 Google 登入按鈕。');
  }

  if (!res.ok) {
    let detail = `試算表 API 發生錯誤（HTTP ${res.status}）`;
    try {
      const errBody = (await res.json()) as { error?: { message?: string } };
      if (errBody?.error?.message) {
        detail = errBody.error.message;
      }
    } catch {
      // Ignore parse error
    }
    throw new SheetsApiError(res.status, detail);
  }

  return (await res.json()) as T;
}

function sanitizeSheetCellText(value: string): string {
  const str = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(str)) {
    return `'${str}`;
  }
  return str;
}

function normalizeEducationLevel(raw: string): EducationLevel {
  if ((EDUCATION_LEVELS as readonly string[]).includes(raw)) {
    return raw as EducationLevel;
  }
  if (raw === '碩士' || raw === '博士') return '大學以上';
  if (raw === '專科') return '大學';
  return '大學';
}

function normalizeStudyStatus(raw: string): StudyStatus {
  return (STUDY_STATUSES as readonly string[]).includes(raw)
    ? (raw as StudyStatus)
    : '正在就讀';
}

function normalizeGender(raw: string): GenderOption {
  if (raw === '男性' || raw === '生理男') return '生理男';
  if (raw === '女性' || raw === '生理女') return '生理女';
  return '生理女';
}

export function computeHighestUnlockedStage(bossStats: Record<string, BossRecordStats>): number {
  let highest = 1;
  for (const boss of BOSS_PROFILES) {
    const unlocked =
      !boss.unlockRequirementBossId ||
      (bossStats[boss.unlockRequirementBossId]?.wins ?? 0) > 0;
    if (unlocked) {
      highest = Math.max(highest, boss.stageNumber);
    }
  }
  return highest;
}

export function computeAggregateStats(
  bossStats: Record<string, BossRecordStats>,
): {
  totalWins: number;
  totalLosses: number;
  totalSpankedBoss: number;
  totalSpankedByBoss: number;
  totalUltimateSpankedBoss: number;
  totalUltimateSpankedByBoss: number;
} {
  let totalWins = 0;
  let totalLosses = 0;
  let totalSpankedBoss = 0;
  let totalSpankedByBoss = 0;
  let totalUltimateSpankedBoss = 0;
  let totalUltimateSpankedByBoss = 0;
  for (const stat of Object.values(bossStats)) {
    totalWins += Number(stat?.wins ?? 0);
    totalLosses += Number(stat?.losses ?? 0);
    totalSpankedBoss += Number(stat?.spankedBoss ?? 0);
    totalSpankedByBoss += Number(stat?.spankedByBoss ?? 0);
    totalUltimateSpankedBoss += Number(stat?.ultimateSpankedBoss ?? 0);
    totalUltimateSpankedByBoss += Number(stat?.ultimateSpankedByBoss ?? 0);
  }
  return {
    totalWins,
    totalLosses,
    totalSpankedBoss,
    totalSpankedByBoss,
    totalUltimateSpankedBoss,
    totalUltimateSpankedByBoss,
  };
}

function formatWinRateText(wins: number, losses: number): string {
  const total = wins + losses;
  if (total <= 0) return '0%';
  return `${Math.round((wins / total) * 100)}%`;
}

function serializeRecordToCleanRow(record: PlayerAccountRecord): (string | number)[] {
  const hasDetailStats = Object.keys(record.bossStats ?? {}).length > 0;
  const agg = hasDetailStats
    ? computeAggregateStats(record.bossStats)
    : {
        totalWins: record.totalWins,
        totalLosses: record.totalLosses,
        totalSpankedBoss: record.totalSpankedBoss,
        totalSpankedByBoss: record.totalSpankedByBoss,
        totalUltimateSpankedBoss: record.totalUltimateSpankedBoss ?? 0,
        totalUltimateSpankedByBoss: record.totalUltimateSpankedByBoss ?? 0,
      };
  const highestStage = hasDetailStats
    ? computeHighestUnlockedStage(record.bossStats)
    : Math.max(1, record.highestUnlockedStage || 1);
  const roleName = getProtagonistById(record.selectedProtagonistId).name;

  return [
    sanitizeSheetCellText(record.username),
    sanitizeSheetCellText(record.nickname),
    record.educationLevel,
    record.studyStatus,
    record.gender,
    roleName,
    Math.max(0, Math.round(record.cash)),
    agg.totalWins,
    agg.totalLosses,
    formatWinRateText(agg.totalWins, agg.totalLosses),
    agg.totalSpankedBoss,
    agg.totalSpankedByBoss,
    agg.totalUltimateSpankedBoss,
    agg.totalUltimateSpankedByBoss,
    highestStage,
    record.createdAt,
    record.updatedAt,
    sanitizeSheetCellText(record.passwordHash),
  ];
}

function parseCleanRowToRecord(row: unknown[], rowIndex: number): PlayerAccountRecord | null {
  const username = String(row[0] ?? '').trim();
  if (!username) return null;

  const nickname = String(row[1] ?? username).trim() || username;
  const educationLevel = normalizeEducationLevel(String(row[2] ?? ''));
  const studyStatus = normalizeStudyStatus(String(row[3] ?? ''));
  const gender = normalizeGender(String(row[4] ?? ''));
  const roleLabel = String(row[5] ?? '').trim();
  const parsedCash = Number(row[6]);
  const cash = Number.isFinite(parsedCash)
    ? Math.max(0, Math.round(parsedCash))
    : GAME_CONFIG.INITIAL_CASH;
  const totalWins = Math.max(0, Number(row[7] ?? 0) || 0);
  const totalLosses = Math.max(0, Number(row[8] ?? 0) || 0);
  const totalSpankedBoss = Math.max(0, Number(row[10] ?? 0) || 0);
  const totalSpankedByBoss = Math.max(0, Number(row[11] ?? 0) || 0);

  const isNew17Col =
    row.length >= 16 ||
    (row[14] !== undefined && row[14] !== '' && Number.isFinite(Number(row[14])));

  const totalUltimateSpankedBoss = isNew17Col ? Math.max(0, Number(row[12] ?? 0) || 0) : 0;
  const totalUltimateSpankedByBoss = isNew17Col ? Math.max(0, Number(row[13] ?? 0) || 0) : 0;
  const highestUnlockedStage = isNew17Col
    ? Math.max(1, Number(row[14] ?? 1) || 1)
    : Math.max(1, Number(row[12] ?? 1) || 1);

  const passwordHash = String(row[17] ?? '').trim();

  return {
    username,
    passwordHash,
    nickname,
    educationLevel,
    studyStatus,
    gender,
    selectedProtagonistId: roleLabel || 'protag_1',
    cash,
    totalWins,
    totalLosses,
    totalSpankedBoss,
    totalSpankedByBoss,
    totalUltimateSpankedBoss,
    totalUltimateSpankedByBoss,
    highestUnlockedStage,
    bossCashMap: {},
    bossStats: {},
    history: [],
    createdAt: String(isNew17Col ? (row[15] ?? '') : (row[13] ?? '')),
    updatedAt: String(isNew17Col ? (row[16] ?? '') : (row[14] ?? '')),
    rowIndex,
  };
}

function buildRange(sheetName: string, cellRange: string): string {
  const escapedName = sheetName.replace(/'/g, "''");
  return `'${escapedName}'!${cellRange}`;
}

interface SpreadsheetMetadataResponse {
  properties?: { title?: string };
  sheets?: Array<{ properties?: { sheetId?: number; title?: string } }>;
}

export async function getSpreadsheetMetadata(
  token: string,
  spreadsheetId: string,
): Promise<SheetConnectionInfo> {
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
    spreadsheetId,
  )}?fields=properties.title,sheets.properties`;

  const meta = await sheetsFetch<SpreadsheetMetadataResponse>(url, token);
  const title = meta.properties?.title?.trim() || '超級智慧王玩家統計表';
  const tabs = (meta.sheets ?? [])
    .map((s) => s.properties?.title?.trim())
    .filter((t): t is string => Boolean(t));

  if (tabs.length === 0) {
    throw new Error('該試算表內沒有可用的工作表分頁。');
  }

  const chosenTab = tabs.includes(DEFAULT_SHEET_TAB_NAME) ? DEFAULT_SHEET_TAB_NAME : tabs[0];

  return {
    spreadsheetId,
    title,
    sheetName: chosenTab,
    spreadsheetUrl: `https://docs.google.com/spreadsheets/d/${encodeURIComponent(spreadsheetId)}/edit`,
  };
}

export function formatPunishmentStatus(
  result: 'WIN' | 'LOSS' | 'TIE',
  bankruptPunished: boolean,
  isUltimatePunishment?: boolean,
): PunishmentStatus {
  if (!bankruptPunished || result === 'TIE') return '無懲罰';
  return isUltimatePunishment ? '終極懲罰' : '普通懲罰';
}

export function formatSpankRelation(
  result: 'WIN' | 'LOSS' | 'TIE',
  bankruptPunished: boolean,
  opponentName: string,
  isUltimatePunishment?: boolean,
  protagonistName?: string,
): string {
  const status = formatPunishmentStatus(result, bankruptPunished, isUltimatePunishment);
  if (status === '無懲罰') return '無懲罰';
  const cleanOpp = opponentName.trim() || '對手';
  const charPrefix = protagonistName ? `[${protagonistName}] ` : '';
  return result === 'LOSS' ? `${charPrefix}被「${cleanOpp}」打屁股` : `${charPrefix}打「${cleanOpp}」屁股`;
}

function formatResultLabel(result: 'WIN' | 'LOSS' | 'TIE'): string {
  if (result === 'WIN') return '勝';
  if (result === 'LOSS') return '敗';
  return '平手';
}

function parseResultLabel(raw: string): 'WIN' | 'LOSS' | 'TIE' {
  const val = raw.trim();
  if (val === '勝' || val === 'WIN') return 'WIN';
  if (val === '敗' || val === 'LOSS') return 'LOSS';
  return 'TIE';
}

export function serializeMatchLogToRow(
  account: Pick<
    PlayerAccountRecord,
    'username' | 'nickname' | 'educationLevel' | 'studyStatus' | 'gender' | 'selectedProtagonistId'
  >,
  match: SheetMatchRecord,
): (string | number)[] {
  const protagonistName = getProtagonistById(account.selectedProtagonistId)?.name;
  const punishmentStatus = formatPunishmentStatus(
    match.result,
    match.bankruptPunished,
    match.isUltimatePunishment,
  );
  const spankDetail = formatSpankRelation(
    match.result,
    match.bankruptPunished,
    match.opponentName,
    match.isUltimatePunishment,
    protagonistName,
  );
  return [
    sanitizeSheetCellText(match.id),
    sanitizeSheetCellText(match.recordedAt || match.timestamp),
    sanitizeSheetCellText(account.username),
    sanitizeSheetCellText(account.nickname),
    account.educationLevel,
    account.studyStatus,
    account.gender,
    sanitizeSheetCellText(protagonistName || '星野遙'),
    match.mode,
    sanitizeSheetCellText(match.opponentName),
    formatResultLabel(match.result),
    punishmentStatus,
    sanitizeSheetCellText(spankDetail),
    Math.max(0, Math.round(match.cashAfter)),
    sanitizeSheetCellText(match.tauntComment),
  ];
}

function parseMatchLogRow(row: unknown[], rowIndex: number): SheetMatchLogEntry | null {
  const matchId = String(row[0] ?? '').trim();
  const username = String(row[2] ?? '').trim();
  if (!matchId || !username) return null;

  const result = parseResultLabel(String(row[9] ?? ''));
  const rawStatus = String(row[10] ?? '').trim();
  let bankruptPunished = false;
  let isUltimatePunishment = false;
  let punishmentStatus: PunishmentStatus = '無懲罰';

  if (rawStatus === '終極懲罰') {
    bankruptPunished = true;
    isUltimatePunishment = true;
    punishmentStatus = '終極懲罰';
  } else if (rawStatus === '普通懲罰' || rawStatus === '是') {
    bankruptPunished = true;
    isUltimatePunishment = false;
    punishmentStatus = '普通懲罰';
  } else {
    const col11 = String(row[11] ?? '').trim();
    if (col11 === '是') {
      bankruptPunished = true;
      isUltimatePunishment = true;
      punishmentStatus = '終極懲罰';
    } else if (rawStatus === '是' || rawStatus === '是(破產)') {
      bankruptPunished = true;
      punishmentStatus = '普通懲罰';
    }
  }

  const opponentName = String(row[8] ?? '').trim() || '對手';
  const spankDetail =
    String(row[11] ?? '').trim() ||
    formatSpankRelation(result, bankruptPunished, opponentName, isUltimatePunishment);
  const parsedCash = Number(row[12]);

  return {
    matchId,
    recordedAt: String(row[1] ?? '').trim(),
    username,
    nickname: String(row[3] ?? username).trim() || username,
    educationLevel: normalizeEducationLevel(String(row[4] ?? '')),
    studyStatus: normalizeStudyStatus(String(row[5] ?? '')),
    gender: normalizeGender(String(row[6] ?? '')),
    mode: String(row[7] ?? '').trim() === '真人連線' ? '真人連線' : '關主挑戰',
    opponentName,
    result,
    bankruptPunished,
    isUltimatePunishment,
    punishmentStatus,
    spankDetail,
    cashAfter: Number.isFinite(parsedCash) ? Math.max(0, Math.round(parsedCash)) : 0,
    tauntComment: String(row[13] ?? '').trim(),
    rowIndex,
  };
}

export async function createStatsSpreadsheet(
  token: string,
  title: string,
): Promise<SheetConnectionInfo> {
  const created = await sheetsFetch<{
    spreadsheetId: string;
    spreadsheetUrl?: string;
    properties?: { title?: string };
  }>('https://sheets.googleapis.com/v4/spreadsheets', token, {
    method: 'POST',
    body: JSON.stringify({
      properties: {
        title: title.trim() || '超級智慧王－玩家統計比較表',
      },
      sheets: [
        {
          properties: {
            title: DEFAULT_SHEET_TAB_NAME,
          },
        },
        {
          properties: {
            title: DEFAULT_MATCH_LOG_TAB_NAME,
          },
        },
      ],
    }),
  });

  const spreadsheetId = created.spreadsheetId;
  await writeSheetHeaders(token, spreadsheetId, DEFAULT_SHEET_TAB_NAME);
  await writeMatchLogHeaders(token, spreadsheetId, DEFAULT_MATCH_LOG_TAB_NAME);

  return {
    spreadsheetId,
    title: created.properties?.title || title,
    sheetName: DEFAULT_SHEET_TAB_NAME,
    spreadsheetUrl:
      created.spreadsheetUrl ||
      `https://docs.google.com/spreadsheets/d/${encodeURIComponent(spreadsheetId)}/edit`,
  };
}

export async function writeSheetHeaders(
  token: string,
  spreadsheetId: string,
  sheetName: string,
): Promise<void> {
  const range = encodeURIComponent(buildRange(sheetName, 'A1:R1'));
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
    spreadsheetId,
  )}/values/${range}?valueInputOption=RAW`;

  await sheetsFetch(url, token, {
    method: 'PUT',
    body: JSON.stringify({
      values: [[...SHEET_HEADERS]],
    }),
  });
}

export async function checkHeadersNeedInit(
  token: string,
  spreadsheetId: string,
  sheetName: string,
): Promise<boolean> {
  const range = encodeURIComponent(buildRange(sheetName, 'A1:R1'));
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
    spreadsheetId,
  )}/values/${range}`;
  const resp = await sheetsFetch<{ values?: unknown[][] }>(url, token);
  const firstRow = resp.values?.[0] ?? [];
  return (
    String(firstRow[0] ?? '').trim() !== SHEET_HEADERS[0] ||
    String(firstRow[1] ?? '').trim() !== SHEET_HEADERS[1] ||
    String(firstRow[12] ?? '').trim() !== SHEET_HEADERS[12]
  );
}

export async function fetchAllSheetPlayers(
  token: string,
  spreadsheetId: string,
  sheetName: string,
): Promise<PlayerAccountRecord[]> {
  const range = encodeURIComponent(buildRange(sheetName, 'A2:R5000'));
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
    spreadsheetId,
  )}/values/${range}`;

  const resp = await sheetsFetch<{ values?: unknown[][] }>(url, token);
  const rows = resp.values ?? [];
  const records: PlayerAccountRecord[] = [];
  for (let i = 0; i < rows.length; i++) {
    const parsed = parseCleanRowToRecord(rows[i], i + 2);
    if (parsed) records.push(parsed);
  }
  return records;
}

export async function upsertPlayersToSheet(
  token: string,
  spreadsheetId: string,
  sheetName: string,
  playersToSync: PlayerAccountRecord[],
): Promise<PlayerAccountRecord[]> {
  const needHeaders = await checkHeadersNeedInit(token, spreadsheetId, sheetName);
  if (needHeaders) {
    await writeSheetHeaders(token, spreadsheetId, sheetName);
  }

  const existingRows = await fetchAllSheetPlayers(token, spreadsheetId, sheetName);
  const byUsername = new Map<string, PlayerAccountRecord>();
  for (const row of existingRows) {
    byUsername.set(row.username.toLowerCase(), row);
  }

  const rowsToAppend: (string | number)[][] = [];

  for (const player of playersToSync) {
    const match = byUsername.get(player.username.toLowerCase());
    if (match?.rowIndex) {
      const rowRange = encodeURIComponent(
        buildRange(sheetName, `A${match.rowIndex}:R${match.rowIndex}`),
      );
      const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
        spreadsheetId,
      )}/values/${rowRange}?valueInputOption=RAW`;
      await sheetsFetch(url, token, {
        method: 'PUT',
        body: JSON.stringify({
          values: [serializeRecordToCleanRow(player)],
        }),
      });
    } else {
      rowsToAppend.push(serializeRecordToCleanRow(player));
    }
  }

  if (rowsToAppend.length > 0) {
    const range = encodeURIComponent(buildRange(sheetName, 'A1:R1'));
    const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      spreadsheetId,
    )}/values/${range}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`;
    await sheetsFetch(url, token, {
      method: 'POST',
      body: JSON.stringify({
        values: rowsToAppend,
      }),
    });
  }

  return fetchAllSheetPlayers(token, spreadsheetId, sheetName);
}

export async function deleteSheetPlayer(
  token: string,
  spreadsheetId: string,
  sheetName: string,
  username: string,
): Promise<void> {
  const metaUrl = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
    spreadsheetId,
  )}?fields=sheets.properties`;
  const meta = await sheetsFetch<SpreadsheetMetadataResponse>(metaUrl, token);
  const targetSheet = (meta.sheets ?? []).find(
    (s) => s.properties?.title?.trim().toLowerCase() === sheetName.trim().toLowerCase(),
  );
  const sheetId = targetSheet?.properties?.sheetId ?? 0;

  const players = await fetchAllSheetPlayers(token, spreadsheetId, sheetName);
  const target = players.find((p) => p.username.toLowerCase() === username.toLowerCase());
  if (!target || !target.rowIndex) return;

  const batchUrl = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
    spreadsheetId,
  )}:batchUpdate`;
  await sheetsFetch(batchUrl, token, {
    method: 'POST',
    body: JSON.stringify({
      requests: [
        {
          deleteDimension: {
            range: {
              sheetId,
              dimension: 'ROWS',
              startIndex: target.rowIndex - 1,
              endIndex: target.rowIndex,
            },
          },
        },
      ],
    }),
  });
}

async function ensureMatchLogTabExists(
  token: string,
  spreadsheetId: string,
  tabName = DEFAULT_MATCH_LOG_TAB_NAME,
): Promise<void> {
  const metaUrl = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
    spreadsheetId,
  )}?fields=sheets.properties.title`;
  const meta = await sheetsFetch<SpreadsheetMetadataResponse>(metaUrl, token);
  const exists = (meta.sheets ?? []).some((s) => s.properties?.title?.trim() === tabName);
  if (!exists) {
    const batchUrl = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      spreadsheetId,
    )}:batchUpdate`;
    await sheetsFetch(batchUrl, token, {
      method: 'POST',
      body: JSON.stringify({
        requests: [{ addSheet: { properties: { title: tabName } } }],
      }),
    });
  }
}

export async function writeMatchLogHeaders(
  token: string,
  spreadsheetId: string,
  tabName = DEFAULT_MATCH_LOG_TAB_NAME,
): Promise<void> {
  const range = encodeURIComponent(buildRange(tabName, 'A1:N1'));
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
    spreadsheetId,
  )}/values/${range}?valueInputOption=RAW`;

  await sheetsFetch(url, token, {
    method: 'PUT',
    body: JSON.stringify({
      values: [[...MATCH_LOG_HEADERS]],
    }),
  });
}

async function checkMatchLogHeadersNeedInit(
  token: string,
  spreadsheetId: string,
  tabName = DEFAULT_MATCH_LOG_TAB_NAME,
): Promise<boolean> {
  const range = encodeURIComponent(buildRange(tabName, 'A1:N1'));
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
    spreadsheetId,
  )}/values/${range}`;
  const resp = await sheetsFetch<{ values?: unknown[][] }>(url, token);
  const firstRow = resp.values?.[0] ?? [];
  return (
    String(firstRow[0] ?? '').trim() !== MATCH_LOG_HEADERS[0] ||
    String(firstRow[10] ?? '').trim() !== MATCH_LOG_HEADERS[10] ||
    String(firstRow[11] ?? '').trim() !== MATCH_LOG_HEADERS[11]
  );
}

export async function fetchAllSheetMatchLogs(
  token: string,
  spreadsheetId: string,
  tabName = DEFAULT_MATCH_LOG_TAB_NAME,
): Promise<SheetMatchLogEntry[]> {
  const metaUrl = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
    spreadsheetId,
  )}?fields=sheets.properties.title`;
  const meta = await sheetsFetch<SpreadsheetMetadataResponse>(metaUrl, token);
  const exists = (meta.sheets ?? []).some((s) => s.properties?.title?.trim() === tabName);
  if (!exists) return [];

  const range = encodeURIComponent(buildRange(tabName, 'A2:N5000'));
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
    spreadsheetId,
  )}/values/${range}`;
  const resp = await sheetsFetch<{ values?: unknown[][] }>(url, token);
  const rows = resp.values ?? [];
  const entries: SheetMatchLogEntry[] = [];
  for (let i = 0; i < rows.length; i++) {
    const parsed = parseMatchLogRow(rows[i], i + 2);
    if (parsed) entries.push(parsed);
  }
  return entries;
}

export async function upsertMatchLogsToSheet(
  token: string,
  spreadsheetId: string,
  players: PlayerAccountRecord[],
  tabName = DEFAULT_MATCH_LOG_TAB_NAME,
): Promise<SheetMatchLogEntry[]> {
  await ensureMatchLogTabExists(token, spreadsheetId, tabName);
  const needHeaders = await checkMatchLogHeadersNeedInit(token, spreadsheetId, tabName);
  if (needHeaders) {
    await writeMatchLogHeaders(token, spreadsheetId, tabName);
  }

  const existing = await fetchAllSheetMatchLogs(token, spreadsheetId, tabName);
  const byKey = new Map<string, SheetMatchLogEntry>();
  for (const entry of existing) {
    byKey.set(`${entry.matchId}::${entry.username.toLowerCase()}`, entry);
  }

  const rowsToAppend: (string | number)[][] = [];
  const seenKeys = new Set<string>();

  for (const player of players) {
    for (const match of player.history ?? []) {
      const key = `${match.id}::${player.username.toLowerCase()}`;
      if (seenKeys.has(key)) continue;
      seenKeys.add(key);

      const serialized = serializeMatchLogToRow(player, match);
      const existingEntry = byKey.get(key);
      if (existingEntry?.rowIndex) {
        const unchanged =
          existingEntry.tauntComment === match.tauntComment &&
          existingEntry.cashAfter === Math.max(0, Math.round(match.cashAfter)) &&
          existingEntry.isUltimatePunishment === Boolean(match.isUltimatePunishment);
        if (!unchanged) {
          const rowRange = encodeURIComponent(
            buildRange(tabName, `A${existingEntry.rowIndex}:N${existingEntry.rowIndex}`),
          );
          const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
            spreadsheetId,
          )}/values/${rowRange}?valueInputOption=RAW`;
          await sheetsFetch(url, token, {
            method: 'PUT',
            body: JSON.stringify({ values: [serialized] }),
          });
        }
      } else {
        rowsToAppend.push(serialized);
      }
    }
  }

  if (rowsToAppend.length > 0) {
    const range = encodeURIComponent(buildRange(tabName, 'A1:N1'));
    const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      spreadsheetId,
    )}/values/${range}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`;
    await sheetsFetch(url, token, {
      method: 'POST',
      body: JSON.stringify({ values: rowsToAppend }),
    });
  }

  return fetchAllSheetMatchLogs(token, spreadsheetId, tabName);
}

export function mergeMatchLogs(
  sheetLogs: SheetMatchLogEntry[],
  localPlayers: PlayerAccountRecord[],
): SheetMatchLogEntry[] {
  const map = new Map<string, SheetMatchLogEntry>();
  for (const item of sheetLogs) {
    map.set(`${item.matchId}::${item.username.toLowerCase()}`, item);
  }
  for (const player of localPlayers) {
    for (const match of player.history ?? []) {
      const key = `${match.id}::${player.username.toLowerCase()}`;
      const existing = map.get(key);
      const punishmentStatus = formatPunishmentStatus(
        match.result,
        match.bankruptPunished,
        match.isUltimatePunishment,
      );
      const localEntry: SheetMatchLogEntry = {
        matchId: match.id,
        recordedAt: match.recordedAt || match.timestamp,
        username: player.username,
        nickname: player.nickname,
        educationLevel: player.educationLevel,
        studyStatus: player.studyStatus,
        gender: player.gender,
        mode: match.mode,
        opponentName: match.opponentName,
        result: match.result,
        bankruptPunished: match.bankruptPunished,
        isUltimatePunishment: Boolean(match.isUltimatePunishment),
        punishmentStatus,
        spankDetail: formatSpankRelation(match.result, match.bankruptPunished, match.opponentName, match.isUltimatePunishment),
        cashAfter: Math.max(0, Math.round(match.cashAfter)),
        tauntComment: match.tauntComment,
        rowIndex: existing?.rowIndex,
      };
      if (!existing || (localEntry.tauntComment && localEntry.tauntComment !== existing.tauntComment)) {
        map.set(key, localEntry);
      }
    }
  }
  const extractOrderTs = (entry: SheetMatchLogEntry): number => {
    const idDigits = entry.matchId.match(/_(\d{10,})/);
    if (idDigits?.[1]) return Number(idDigits[1]);
    const parsed = Date.parse(entry.recordedAt);
    return Number.isFinite(parsed) ? parsed : 0;
  };
  return Array.from(map.values()).sort((a, b) => extractOrderTs(b) - extractOrderTs(a));
}

export function exportPlayersToCsv(players: PlayerAccountRecord[], filenamePrefix = '超級智慧王_玩家統計'): void {
  const escapeCsvCell = (val: string | number): string => {
    const safe = sanitizeSheetCellText(String(val ?? ''));
    return `"${safe.replace(/"/g, '""')}"`;
  };

  const lines = [
    SHEET_HEADERS.map((h) => escapeCsvCell(h)).join(','),
    ...players.map((p) =>
      serializeRecordToCleanRow(p)
        .map((cell) => escapeCsvCell(cell))
        .join(','),
    ),
  ];

  const csvContent = `\uFEFF${lines.join('\r\n')}`;
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${filenamePrefix}_${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function mergePlayerLists(
  sheetPlayers: PlayerAccountRecord[],
  localPlayers: PlayerAccountRecord[],
): PlayerAccountRecord[] {
  const map = new Map<string, PlayerAccountRecord>();
  for (const p of sheetPlayers) {
    map.set(p.username.toLowerCase(), p);
  }
  for (const local of localPlayers) {
    const key = local.username.toLowerCase();
    const existing = map.get(key);
    if (!existing) {
      map.set(key, local);
      continue;
    }
    const localTime = Date.parse(local.updatedAt || '') || 0;
    const sheetTime = Date.parse(existing.updatedAt || '') || 0;
    const localMatches = local.totalWins + local.totalLosses;
    const sheetMatches = existing.totalWins + existing.totalLosses;
    if (
      localMatches > sheetMatches ||
      (localMatches === sheetMatches && localTime > sheetTime)
    ) {
      map.set(key, { ...local, rowIndex: existing.rowIndex });
    }
  }
  return Array.from(map.values());
}

export function saveLastSheetLink(info: SheetConnectionInfo | null): void {
  try {
    if (!info) {
      localStorage.removeItem(SHEET_LINK_STORAGE_KEY);
      return;
    }
    localStorage.setItem(SHEET_LINK_STORAGE_KEY, JSON.stringify(info));
  } catch {
    // Ignore storage error
  }
}

export function loadLastSheetLink(): SheetConnectionInfo | null {
  try {
    const raw = localStorage.getItem(SHEET_LINK_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SheetConnectionInfo>;
    if (parsed.spreadsheetId && parsed.sheetName) {
      return {
        spreadsheetId: parsed.spreadsheetId,
        title: parsed.title || '已連結的 Google 試算表',
        sheetName: parsed.sheetName,
        spreadsheetUrl:
          parsed.spreadsheetUrl ||
          `https://docs.google.com/spreadsheets/d/${encodeURIComponent(parsed.spreadsheetId)}/edit`,
      };
    }
  } catch {
    // Ignore storage error
  }
  return null;
}

export function loadLocalAccounts(): PlayerAccountRecord[] {
  try {
    const raw = localStorage.getItem(LOCAL_ACCOUNTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is PlayerAccountRecord =>
        Boolean(item && typeof item === 'object' && typeof (item as PlayerAccountRecord).username === 'string'),
    );
  } catch {
    return [];
  }
}

export function saveLocalAccounts(accounts: PlayerAccountRecord[]): void {
  try {
    localStorage.setItem(LOCAL_ACCOUNTS_STORAGE_KEY, JSON.stringify(accounts));
  } catch {
    // Ignore storage quota errors
  }
}

export const DEFAULT_PLAYER_SYNC_URL =
  'https://script.google.com/macros/s/AKfycbyrCAiM_RmyFDy5DyZGvBN5RGflig8lC8p3pFsbDV2VpqRCfryWEUGTXeL33RxbYkFc/exec';

export function getPlayerSyncEndpoint(): string {
  const envUrl = (import.meta.env.VITE_PLAYER_SYNC_URL as string | undefined)?.trim();
  if (envUrl && /^https:\/\/script\.google\.com\//.test(envUrl)) {
    return envUrl;
  }
  try {
    const saved = localStorage.getItem(PLAYER_SYNC_URL_STORAGE_KEY)?.trim() ?? '';
    if (saved && /^https:\/\/script\.google\.com\//.test(saved)) {
      return saved;
    }
  } catch {
    // Ignore storage errors
  }
  return DEFAULT_PLAYER_SYNC_URL;
}

export function savePlayerSyncEndpoint(url: string): void {
  try {
    const trimmed = url.trim();
    if (!trimmed) {
      localStorage.removeItem(PLAYER_SYNC_URL_STORAGE_KEY);
      return;
    }
    localStorage.setItem(PLAYER_SYNC_URL_STORAGE_KEY, trimmed);
  } catch {
    // Ignore storage errors
  }
}

// Optional cross-device sync via owner's Google Apps Script Web App URL (no Google login needed by players)
export async function syncPlayerToRemoteSheet(
  account: PlayerAccountRecord,
): Promise<void> {
  const endpoint = getPlayerSyncEndpoint();
  if (!endpoint) return;
  try {
    const row = serializeRecordToCleanRow(account);
    await fetch(endpoint, {
      method: 'POST',
      mode: 'no-cors',
      keepalive: true,
      headers: {
        'Content-Type': 'text/plain;charset=utf-8',
      },
      body: JSON.stringify({
        action: 'upsertStats',
        username: account.username,
        row,
      }),
    });
  } catch {
    // Fail silently so gameplay is never interrupted
  }
}

export async function syncMatchLogToRemoteSheet(
  account: PlayerAccountRecord,
  match: SheetMatchRecord,
): Promise<void> {
  const endpoint = getPlayerSyncEndpoint();
  if (!endpoint) return;
  try {
    const row = serializeMatchLogToRow(account, match);
    await fetch(endpoint, {
      method: 'POST',
      mode: 'no-cors',
      keepalive: true,
      headers: {
        'Content-Type': 'text/plain;charset=utf-8',
      },
      body: JSON.stringify({
        action: 'upsertMatchLog',
        matchId: match.id,
        username: account.username,
        row,
      }),
    });
  } catch {
    // Fail silently so gameplay is never interrupted
  }
}

export async function deletePlayerFromRemoteSheet(username: string): Promise<void> {
  const endpoint = getPlayerSyncEndpoint();
  if (!endpoint) return;
  try {
    await fetch(endpoint, {
      method: 'POST',
      mode: 'no-cors',
      keepalive: true,
      headers: {
        'Content-Type': 'text/plain;charset=utf-8',
      },
      body: JSON.stringify({
        action: 'deletePlayer',
        username,
      }),
    });
  } catch {
    // Fail silently so UI is never interrupted
  }
}

export async function fetchRemoteSheetPlayers(): Promise<PlayerAccountRecord[]> {
  const endpoint = getPlayerSyncEndpoint();
  if (!endpoint) return [];
  try {
    const res = await fetch(endpoint, {
      method: 'GET',
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) return [];
    const data = (await res.json()) as { players?: Array<Record<string, unknown>> };
    if (!Array.isArray(data?.players)) return [];
    const results: PlayerAccountRecord[] = [];
    for (const p of data.players) {
      const username = String(p.username ?? '').trim();
      if (!username) continue;
      results.push({
        username,
        passwordHash: String(p.passwordHash ?? ''),
        nickname: String(p.nickname ?? username).trim() || username,
        educationLevel: normalizeEducationLevel(String(p.educationLevel ?? '')),
        studyStatus: normalizeStudyStatus(String(p.studyStatus ?? '')),
        gender: normalizeGender(String(p.gender ?? '')),
        selectedProtagonistId: String(p.selectedProtagonistId ?? 'protag_1'),
        cash: Number(p.cash ?? 500),
        totalWins: Number(p.totalWins ?? 0),
        totalLosses: Number(p.totalLosses ?? 0),
        totalSpankedBoss: Number(p.totalSpankedBoss ?? 0),
        totalSpankedByBoss: Number(p.totalSpankedByBoss ?? 0),
        totalUltimateSpankedBoss: Number(p.totalUltimateSpankedBoss ?? 0),
        totalUltimateSpankedByBoss: Number(p.totalUltimateSpankedByBoss ?? 0),
        highestUnlockedStage: Number(p.highestUnlockedStage ?? 1),
        bossCashMap: {},
        bossStats: {},
        history: [],
        createdAt: String(p.createdAt ?? ''),
        updatedAt: String(p.updatedAt ?? ''),
      });
    }
    return results;
  } catch {
    return [];
  }
}

export const APPS_SCRIPT_TEMPLATE = `function doGet(e) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName('玩家統計比較');
  if (!sheet) {
    return ContentService.createTextOutput(JSON.stringify({ players: [] }))
      .setMimeType(ContentService.MimeType.JSON);
  }
  var lastRow = sheet.getLastRow();
  if (lastRow <= 1) {
    return ContentService.createTextOutput(JSON.stringify({ players: [] }))
      .setMimeType(ContentService.MimeType.JSON);
  }
  var values = sheet.getRange(2, 1, lastRow - 1, sheet.getLastColumn()).getValues();
  var players = [];
  for (var i = 0; i < values.length; i++) {
    var r = values[i];
    if (r[0]) {
      players.push({
        username: r[0],
        nickname: r[1],
        educationLevel: r[2],
        studyStatus: r[3],
        gender: r[4],
        selectedProtagonistId: r[5],
        cash: Number(r[6]) || 500,
        totalWins: Number(r[7]) || 0,
        totalLosses: Number(r[8]) || 0,
        totalSpankedBoss: Number(r[10]) || 0,
        totalSpankedByBoss: Number(r[11]) || 0,
        totalUltimateSpankedBoss: Number(r[12]) || 0,
        totalUltimateSpankedByBoss: Number(r[13]) || 0,
        highestUnlockedStage: Number(r[14]) || 1,
        createdAt: String(r[15] || ''),
        updatedAt: String(r[16] || ''),
        passwordHash: String(r[17] || ''),
      });
    }
  }
  return ContentService.createTextOutput(JSON.stringify({ players: players }))
    .setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  lock.tryLock(10000);
  try {
    var data = JSON.parse(e.postData.contents);
    var ss = SpreadsheetApp.getActiveSpreadsheet();

    if (data.action === 'upsertStats' && data.username && Array.isArray(data.row)) {
      var sheet = ss.getSheetByName('玩家統計比較') || ss.insertSheet('玩家統計比較');
      var headers = ['帳號','暱稱','學歷','就學狀態','性別','出戰角色','目前現金','總勝場','總敗場','勝率','打屁股次數','被打屁股次數','終極打屁股次數','被終極懲罰次數','最高突破關卡','建立時間','最後更新時間','安全驗證'];
      if (sheet.getLastRow() === 0 || String(sheet.getRange(1, 18).getValue()).trim() !== '安全驗證') {
        sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
      }
      var row = data.row.slice(0);
      if (row.length === 15) {
        row = row.slice(0, 12).concat([0, 0], row.slice(12));
      }
      while (row.length < 18) row.push('');
      if (row.length > 18) row = row.slice(0, 18);

      var values = sheet.getRange(1, 1, Math.max(1, sheet.getLastRow()), 1).getValues();
      var targetRow = -1;
      for (var i = 1; i < values.length; i++) {
        if (String(values[i][0]).toLowerCase() === String(data.username).toLowerCase()) {
          targetRow = i + 1;
          break;
        }
      }
      if (targetRow > 0) {
        sheet.getRange(targetRow, 1, 1, row.length).setValues([row]);
      } else {
        sheet.appendRow(row);
      }
      return ContentService.createTextOutput(JSON.stringify({ ok: true }))
        .setMimeType(ContentService.MimeType.JSON);
    }

    if (data.action === 'upsertMatchLog' && data.matchId && data.username && Array.isArray(data.row)) {
      var logSheet = ss.getSheetByName('對戰與懲罰紀錄') || ss.insertSheet('對戰與懲罰紀錄');
      var logHeaders = ['紀錄ID','對戰時間','玩家帳號','玩家暱稱','學歷','就學狀態','性別','出戰角色','對戰模式','對手名稱','勝負結果','懲罰狀態','打屁股對象（懲罰明細）','結算後現金','對戰紀錄／嗆聲'];
      if (logSheet.getLastRow() === 0 || String(logSheet.getRange(1, 12).getValue()).trim() !== '懲罰狀態') {
        logSheet.getRange(1, 1, 1, logHeaders.length).setValues([logHeaders]);
      }
      var logRow = data.row.slice(0);
      while (logRow.length < logHeaders.length) logRow.push('');
      if (logRow.length > logHeaders.length) logRow = logRow.slice(0, logHeaders.length);

      var lastRow = Math.max(1, logSheet.getLastRow());
      var idAndUsers = logSheet.getRange(1, 1, lastRow, 3).getValues();
      var matchRow = -1;
      for (var j = 1; j < idAndUsers.length; j++) {
        if (
          String(idAndUsers[j][0]) === String(data.matchId) &&
          String(idAndUsers[j][2]).toLowerCase() === String(data.username).toLowerCase()
        ) {
          matchRow = j + 1;
          break;
        }
      }
      if (matchRow > 0) {
        logSheet.getRange(matchRow, 1, 1, logHeaders.length).setValues([logRow]);
      } else {
        logSheet.appendRow(logRow);
      }
      return ContentService.createTextOutput(JSON.stringify({ ok: true }))
        .setMimeType(ContentService.MimeType.JSON);
    }

    if (data.action === 'deletePlayer' && data.username) {
      var playerSheet = ss.getSheetByName('玩家統計比較');
      if (playerSheet) {
        var pValues = playerSheet.getRange(1, 1, Math.max(1, playerSheet.getLastRow()), 1).getValues();
        for (var k = pValues.length - 1; k >= 1; k--) {
          if (String(pValues[k][0]).toLowerCase() === String(data.username).toLowerCase()) {
            playerSheet.deleteRow(k + 1);
          }
        }
      }
      return ContentService.createTextOutput(JSON.stringify({ ok: true }))
        .setMimeType(ContentService.MimeType.JSON);
    }

    return ContentService.createTextOutput(JSON.stringify({ ok: false }))
      .setMimeType(ContentService.MimeType.JSON);
  } finally {
    try { lock.releaseLock(); } catch (err) {}
  }
}`;
