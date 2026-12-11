import React, { useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Check,
  CheckCircle2,
  CloudUpload,
  Copy,
  Download,
  ExternalLink,
  FileSpreadsheet,
  Link2,
  LogOut,
  PlusCircle,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  APPS_SCRIPT_TEMPLATE,
  DEFAULT_MATCH_LOG_TAB_NAME,
  OWNER_ADMIN_EMAIL,
  type PlayerAccountRecord,
  type SheetConnectionInfo,
  type SheetMatchLogEntry,
  createStatsSpreadsheet,
  deletePlayerFromRemoteSheet,
  deleteSheetPlayer,
  exportPlayersToCsv,
  fetchAllSheetMatchLogs,
  fetchAllSheetPlayers,
  getCachedGoogleAccessToken,
  getPlayerSyncEndpoint,
  getSpreadsheetMetadata,
  isAuthorizedOwnerEmail,
  mergeMatchLogs,
  mergePlayerLists,
  parseSpreadsheetId,
  saveLastSheetLink,
  savePlayerSyncEndpoint,
  signInWithGoogleSheets,
  signOutGoogleSheets,
  upsertMatchLogsToSheet,
  upsertPlayersToSheet,
} from '../utils/googleSheetsSync';
import type { SheetConfirmRequest } from './SheetConfirmModal';
import { StatisticsDashboard } from './StatisticsDashboard';

interface AdminPortalModalProps {
  open: boolean;
  googleUser: User | null;
  hasGoogleToken: boolean;
  sheetInfo: SheetConnectionInfo | null;
  sheetPlayers: PlayerAccountRecord[];
  sheetMatchLogs: SheetMatchLogEntry[];
  localAccounts: PlayerAccountRecord[];
  onClose: () => void;
  onSheetInfoChange: (info: SheetConnectionInfo | null) => void;
  onSheetPlayersLoaded: (players: PlayerAccountRecord[]) => void;
  onSheetMatchLogsLoaded: (logs: SheetMatchLogEntry[]) => void;
  onLocalAccountsChange?: (accounts: PlayerAccountRecord[]) => void;
  onDeleteAccount?: (username: string) => void;
  requestSheetConfirm: (req: SheetConfirmRequest) => void;
}

export const AdminPortalModal: React.FC<AdminPortalModalProps> = ({
  open,
  googleUser,
  hasGoogleToken,
  sheetInfo,
  sheetPlayers,
  sheetMatchLogs,
  localAccounts,
  onClose,
  onSheetInfoChange,
  onSheetPlayersLoaded,
  onSheetMatchLogsLoaded,
  onLocalAccountsChange,
  onDeleteAccount,
  requestSheetConfirm,
}) => {
  const [sheetInput, setSheetInput] = useState<string>(sheetInfo?.spreadsheetId ?? '');
  const [newSheetTitle, setNewSheetTitle] = useState<string>('超級智慧王－玩家統計比較表');
  const [appsScriptUrl, setAppsScriptUrl] = useState<string>(() => getPlayerSyncEndpoint());
  const [busy, setBusy] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [copiedScript, setCopiedScript] = useState<boolean>(false);
  const [showCrossDeviceGuide, setShowCrossDeviceGuide] = useState<boolean>(false);

  const tokenReady = hasGoogleToken || Boolean(getCachedGoogleAccessToken());
  const isOwnerVerified = Boolean(
    googleUser && tokenReady && isAuthorizedOwnerEmail(googleUser.email),
  );
  const isWrongAccount = Boolean(
    googleUser && !isAuthorizedOwnerEmail(googleUser.email),
  );

  const mergedPlayers = useMemo(
    () => mergePlayerLists(sheetPlayers, localAccounts),
    [sheetPlayers, localAccounts],
  );
  const mergedMatchLogs = useMemo(
    () => mergeMatchLogs(sheetMatchLogs, localAccounts),
    [sheetMatchLogs, localAccounts],
  );

  if (!open) return null;

  const handleGoogleSignIn = async () => {
    setErrorMsg(null);
    setStatusMsg(null);
    setBusy(true);
    try {
      const { user, accessToken } = await signInWithGoogleSheets();
      if (!isAuthorizedOwnerEmail(user.email)) {
        await signOutGoogleSheets();
        setErrorMsg(
          `權限不符：目前登入為 ${user.email || '未知帳號'}，管理員後台僅限 ${OWNER_ADMIN_EMAIL} 使用。`,
        );
        return;
      }
      if (sheetInfo) {
        const refreshedInfo = await getSpreadsheetMetadata(accessToken, sheetInfo.spreadsheetId);
        if (refreshedInfo.sheetName !== sheetInfo.sheetName) {
          saveLastSheetLink(refreshedInfo);
          onSheetInfoChange(refreshedInfo);
        }
        const [rows, logs] = await Promise.all([
          fetchAllSheetPlayers(accessToken, refreshedInfo.spreadsheetId, refreshedInfo.sheetName),
          fetchAllSheetMatchLogs(accessToken, refreshedInfo.spreadsheetId),
        ]);
        onSheetPlayersLoaded(rows);
        onSheetMatchLogsLoaded(logs);
        setStatusMsg(
          `已登入管理員並載入試算表「${refreshedInfo.title}」（${rows.length} 位玩家、${logs.length} 筆對戰紀錄）。`,
        );
      } else {
        setStatusMsg('管理員驗證成功！請連接現有試算表或一鍵建立新的玩家統計比較表。');
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Google 登入失敗。');
    } finally {
      setBusy(false);
    }
  };

  const handleSignOut = async () => {
    await signOutGoogleSheets();
    setStatusMsg('已登出管理員 Google 帳號。');
    setErrorMsg(null);
  };

  const handleConnectSheet = async () => {
    setErrorMsg(null);
    setStatusMsg(null);
    const token = getCachedGoogleAccessToken();
    if (!token || !isOwnerVerified) {
      setErrorMsg('請先以管理員 Google 帳號登入授權。');
      return;
    }
    const parsedId = parseSpreadsheetId(sheetInput);
    if (!parsedId) {
      setErrorMsg('請輸入有效的 Google 試算表網址或 Spreadsheet ID。');
      return;
    }
    setBusy(true);
    try {
      const info = await getSpreadsheetMetadata(token, parsedId);
      const [rows, logs] = await Promise.all([
        fetchAllSheetPlayers(token, info.spreadsheetId, info.sheetName),
        fetchAllSheetMatchLogs(token, info.spreadsheetId),
      ]);
      saveLastSheetLink(info);
      onSheetInfoChange(info);
      onSheetPlayersLoaded(rows);
      onSheetMatchLogsLoaded(logs);
      setSheetInput(info.spreadsheetId);
      setStatusMsg(
        `已成功連接試算表「${info.title}」，讀取 ${rows.length} 位玩家資料與 ${logs.length} 筆對戰／懲罰紀錄。`,
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '連接試算表失敗。');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateNewSheet = () => {
    setErrorMsg(null);
    setStatusMsg(null);
    const token = getCachedGoogleAccessToken();
    if (!token || !isOwnerVerified) {
      setErrorMsg('請先以管理員 Google 帳號登入授權。');
      return;
    }
    const cleanTitle = newSheetTitle.trim() || '超級智慧王－玩家統計比較表';
    requestSheetConfirm({
      title: '確認建立玩家統計專用 Google 試算表',
      description: '將建立一份含「玩家統計比較」與「對戰與懲罰紀錄（含被誰打屁股明細）」雙分頁的乾淨試算表（不含密碼雜湊）。',
      actionButtonLabel: '確認建立試算表',
      details: [
        { label: '試算表名稱', value: cleanTitle },
        { label: '工作表分頁', value: `玩家統計比較 ／ ${DEFAULT_MATCH_LOG_TAB_NAME}` },
        { label: '包含欄位', value: '玩家比較欄位（含終極打／挨次數）＋ 每次對戰對手、勝負、是否為終極懲罰、打／被誰打屁股明細' },
      ],
      onConfirm: async () => {
        const freshToken = getCachedGoogleAccessToken();
        if (!freshToken) throw new Error('授權已過期，請重新登入。');
        const created = await createStatsSpreadsheet(freshToken, cleanTitle);
        saveLastSheetLink(created);
        onSheetInfoChange(created);
        onSheetPlayersLoaded([]);
        onSheetMatchLogsLoaded([]);
        setSheetInput(created.spreadsheetId);
        setStatusMsg(`已成功建立雙分頁試算表「${created.title}」！`);
      },
    });
  };

  const handleRefreshSheet = async () => {
    setErrorMsg(null);
    setStatusMsg(null);
    const token = getCachedGoogleAccessToken();
    if (!token || !sheetInfo || !isOwnerVerified) return;
    setBusy(true);
    try {
      const refreshedInfo = await getSpreadsheetMetadata(token, sheetInfo.spreadsheetId);
      if (refreshedInfo.sheetName !== sheetInfo.sheetName) {
        saveLastSheetLink(refreshedInfo);
        onSheetInfoChange(refreshedInfo);
      }
      const [rows, logs] = await Promise.all([
        fetchAllSheetPlayers(token, refreshedInfo.spreadsheetId, refreshedInfo.sheetName),
        fetchAllSheetMatchLogs(token, refreshedInfo.spreadsheetId),
      ]);
      onSheetPlayersLoaded(rows);
      onSheetMatchLogsLoaded(logs);
      setStatusMsg(
        `已從 Google 試算表重新讀取 ${rows.length} 位玩家與 ${logs.length} 筆對戰懲罰紀錄。`,
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '重新讀取失敗。');
    } finally {
      setBusy(false);
    }
  };

  const handlePushMergedToSheet = () => {
    setErrorMsg(null);
    setStatusMsg(null);
    const token = getCachedGoogleAccessToken();
    if (!token || !sheetInfo || !isOwnerVerified) {
      setErrorMsg('請先登入管理員 Google 帳號並連接試算表。');
      return;
    }
    if (mergedPlayers.length === 0) {
      setErrorMsg('目前沒有任何玩家資料可寫入試算表。');
      return;
    }

    const localMatchCount = localAccounts.reduce((acc, p) => acc + (p.history?.length ?? 0), 0);

    requestSheetConfirm({
      title: '確認將玩家統計與對戰明細寫入 Google 試算表',
      description: '會同步玩家總表，並將每次比賽的對手與「被誰打屁股／打了誰屁股」明細寫入第二個分頁（不含任何密碼雜湊）。',
      actionButtonLabel: `確認寫入（${mergedPlayers.length} 位玩家）`,
      details: [
        { label: '玩家統計分頁', value: `${sheetInfo.title}（${sheetInfo.sheetName}）` },
        { label: '對戰明細分頁', value: `${DEFAULT_MATCH_LOG_TAB_NAME}（本機待寫入 ${localMatchCount} 筆對戰）` },
        { label: '新增資訊', value: '每場對手名稱、勝負、是否為終極懲罰、打屁股對象（被誰打／打了誰）、結算現金' },
      ],
      onConfirm: async () => {
        const freshToken = getCachedGoogleAccessToken();
        if (!freshToken) throw new Error('授權已過期，請重新登入。');
        const updatedRows = await upsertPlayersToSheet(
          freshToken,
          sheetInfo.spreadsheetId,
          sheetInfo.sheetName,
          mergedPlayers,
        );
        const updatedLogs = await upsertMatchLogsToSheet(
          freshToken,
          sheetInfo.spreadsheetId,
          localAccounts,
        );
        onSheetPlayersLoaded(updatedRows);
        onSheetMatchLogsLoaded(updatedLogs);
        setStatusMsg(
          `已成功同步 ${updatedRows.length} 位玩家統計與 ${updatedLogs.length} 筆對戰／打屁股明細至 Google 試算表！`,
        );
      },
    });
  };

  const handleSaveAppsScriptUrl = () => {
    setErrorMsg(null);
    const trimmed = appsScriptUrl.trim();
    if (trimmed && !/^https:\/\/script\.google\.com\/macros\/s\//.test(trimmed)) {
      setErrorMsg('網址格式需為 Google Apps Script Web App 網址（https://script.google.com/macros/s/...）。');
      return;
    }
    savePlayerSyncEndpoint(trimmed);
    setStatusMsg(
      trimmed
        ? '已儲存跨裝置自動寫入網址！之後玩家於各裝置遊玩時會自動寫入您的試算表。'
        : '已清除跨裝置自動寫入網址。',
    );
  };

  const handleCopyScript = () => {
    navigator.clipboard?.writeText(APPS_SCRIPT_TEMPLATE).catch(() => {});
    setCopiedScript(true);
    setTimeout(() => setCopiedScript(false), 1800);
  };

  return (
    <div
      className="fixed inset-0 z-40 overflow-y-auto bg-slate-950/85 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-portal-title"
    >
      <div className="mx-auto my-4 max-w-6xl rounded-2xl border border-slate-700 bg-[#162038] shadow-2xl">
        {/* Top Bar */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-400/15 text-amber-400">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h2 id="admin-portal-title" className="text-lg font-black text-white">
                管理員專用後台（玩家統計與 Google 試算表）
              </h2>
              <p className="text-xs text-slate-400">
                此畫面僅供站長檢視玩家暱稱、學歷、正在就讀／已經畢業、性別與勝負比較，遊玩者無法進入。
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-3.5 py-2 text-xs font-bold text-slate-200 hover:bg-slate-700"
          >
            <X className="h-4 w-4" />
            <span>關閉後台</span>
          </button>
        </div>

        <div className="space-y-6 p-6">
          {/* Owner Auth Gate */}
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-700/80 bg-[#0E1629] p-4">
            <div>
              <div className="text-xs font-bold text-slate-300">
                管理員身分驗證（限定：{OWNER_ADMIN_EMAIL}）
              </div>
              <div className="mt-1 text-xs text-slate-400">
                {isOwnerVerified
                  ? `已驗證為站長：${googleUser?.email}`
                  : isWrongAccount
                    ? `目前登入帳號（${googleUser?.email}）非站長權限，請改用 ${OWNER_ADMIN_EMAIL} 登入。`
                    : googleUser && isAuthorizedOwnerEmail(googleUser.email)
                      ? '已辨識站長身分，請點擊右側按鈕取得本次試算表授權。'
                      : '請點擊右側按鈕使用您的 Google 帳號登入，以讀取與寫入 Google 試算表。'}
              </div>
            </div>

            <div>
              {googleUser && tokenReady ? (
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-3.5 py-2 text-xs font-bold text-slate-200 hover:bg-slate-700"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>登出管理員帳號</span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleGoogleSignIn}
                  className="gsi-material-button"
                >
                  <div className="gsi-material-button-state" />
                  <div className="gsi-material-button-content-wrapper">
                    <div className="gsi-material-button-icon">
                      <svg
                        version="1.1"
                        xmlns="http://www.w3.org/2000/svg"
                        viewBox="0 0 48 48"
                        style={{ display: 'block' }}
                      >
                        <path
                          fill="#EA4335"
                          d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                        />
                        <path
                          fill="#4285F4"
                          d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                        />
                        <path
                          fill="#FBBC05"
                          d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                        />
                        <path
                          fill="#34A853"
                          d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                        />
                        <path fill="none" d="M0 0h48v48H0z" />
                      </svg>
                    </div>
                    <span className="gsi-material-button-contents">Sign in with Google</span>
                  </div>
                </button>
              )}
            </div>
          </div>

          {(errorMsg || statusMsg) && (
            <div
              className={`rounded-xl border px-4 py-3 text-xs font-bold ${
                errorMsg
                  ? 'border-rose-500/50 bg-rose-950/50 text-rose-200'
                  : 'border-emerald-500/40 bg-emerald-950/40 text-emerald-200'
              }`}
            >
              {errorMsg || statusMsg}
            </div>
          )}

          {isOwnerVerified ? (
            <>
              {/* Google Sheet Controls */}
              <div className="space-y-4 rounded-2xl border border-slate-700/80 bg-[#0E1629] p-5">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
                  <div className="flex items-center gap-2">
                    <FileSpreadsheet className="h-5 w-5 text-emerald-400" />
                    <h3 className="text-base font-black text-white">
                      Google 試算表連動與匯出（乾淨欄位・不含密碼雜湊）
                    </h3>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => exportPlayersToCsv(mergedPlayers)}
                      disabled={mergedPlayers.length === 0}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-600 bg-slate-800 px-3.5 py-2 text-xs font-bold text-slate-200 hover:bg-slate-700 disabled:opacity-50"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>下載 CSV 試算表</span>
                    </button>
                    {sheetInfo && (
                      <button
                        type="button"
                        disabled={busy || mergedPlayers.length === 0}
                        onClick={handlePushMergedToSheet}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-4 py-2 text-xs font-black text-slate-950 hover:bg-amber-300 disabled:opacity-50"
                      >
                        <CloudUpload className="h-3.5 w-3.5" />
                        <span>同步目前資料寫入試算表（{mergedPlayers.length} 筆）</span>
                      </button>
                    )}
                  </div>
                </div>

                <div className="grid gap-4 lg:grid-cols-2">
                  <div>
                    <label className="flex items-center gap-1.5 text-xs font-bold text-slate-300">
                      <Link2 className="h-3.5 w-3.5 text-amber-400" />
                      <span>連接現有試算表（貼上網址或 ID）</span>
                    </label>
                    <div className="mt-2 flex gap-2">
                      <input
                        type="text"
                        value={sheetInput}
                        onChange={(e) => setSheetInput(e.target.value)}
                        placeholder="https://docs.google.com/spreadsheets/d/..."
                        className="min-w-0 flex-1 rounded-xl border border-slate-700 bg-[#162038] px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
                      />
                      <button
                        type="button"
                        disabled={busy}
                        onClick={handleConnectSheet}
                        className="shrink-0 rounded-xl bg-amber-400 px-4 py-2 text-xs font-black text-slate-950 hover:bg-amber-300 disabled:opacity-50"
                      >
                        連接
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="flex items-center gap-1.5 text-xs font-bold text-slate-300">
                      <PlusCircle className="h-3.5 w-3.5 text-emerald-400" />
                      <span>一鍵建立全新統計試算表</span>
                    </label>
                    <div className="mt-2 flex gap-2">
                      <input
                        type="text"
                        value={newSheetTitle}
                        onChange={(e) => setNewSheetTitle(e.target.value)}
                        className="min-w-0 flex-1 rounded-xl border border-slate-700 bg-[#162038] px-3 py-2 text-xs text-white focus:border-emerald-400 focus:outline-none"
                      />
                      <button
                        type="button"
                        disabled={busy}
                        onClick={handleCreateNewSheet}
                        className="shrink-0 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-black text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
                      >
                        建立新表
                      </button>
                    </div>
                  </div>
                </div>

                {sheetInfo && (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-500/35 bg-emerald-950/25 px-4 py-2.5 text-xs">
                    <div className="flex flex-wrap items-center gap-3">
                      <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                      <span className="font-black text-emerald-200">{sheetInfo.title}</span>
                      <span className="text-slate-400">分頁：{sheetInfo.sheetName}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={handleRefreshSheet}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1 font-bold text-slate-200 hover:bg-slate-700"
                      >
                        <RefreshCw className={`h-3.5 w-3.5 ${busy ? 'animate-spin' : ''}`} />
                        <span>重新讀取試算表</span>
                      </button>
                      <a
                        href={sheetInfo.spreadsheetUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3 py-1 font-bold text-emerald-200 hover:bg-emerald-500/25"
                      >
                        <span>開啟試算表</span>
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    </div>
                  </div>
                )}

                {/* Optional Cross-Device Collection Setup */}
                <div className="border-t border-slate-800 pt-3">
                  <button
                    type="button"
                    onClick={() => setShowCrossDeviceGuide((v) => !v)}
                    className="text-xs font-bold text-sky-300 hover:underline"
                  >
                    {showCrossDeviceGuide
                      ? '收合「GitHub Pages 跨裝置自動彙整至 Google 試算表設定」'
                      : '展開「GitHub Pages 跨裝置自動彙整至 Google 試算表設定」（選用）'}
                  </button>

                  {showCrossDeviceGuide && (
                    <div className="mt-3 space-y-3 rounded-xl border border-slate-700/70 bg-[#162038] p-4 text-xs">
                      <p className="leading-relaxed text-slate-300">
                        若多位朋友使用不同手機／電腦遊玩您的 GitHub Pages 靜態網站，可於您的 Google 試算表點選
                        <strong className="text-white">「擴充功能 → Apps Script」</strong>
                        貼上下方程式並部署為「網頁應用程式（執行身分：我、存取權：所有人）」，再將部署網址設於環境變數
                        <code className="mx-1 rounded bg-slate-900 px-1.5 py-0.5 text-amber-300">
                          VITE_PLAYER_SYNC_URL
                        </code>
                        或貼在下方，玩家端無須任何設定就會自動回寫至您的試算表。
                      </p>
                      <div className="flex gap-2">
                        <input
                          type="url"
                          value={appsScriptUrl}
                          onChange={(e) => setAppsScriptUrl(e.target.value)}
                          placeholder="https://script.google.com/macros/s/.../exec"
                          className="min-w-0 flex-1 rounded-xl border border-slate-700 bg-[#0E1629] px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={handleSaveAppsScriptUrl}
                          className="shrink-0 rounded-xl bg-sky-400 px-4 py-2 text-xs font-black text-slate-950 hover:bg-sky-300"
                        >
                          儲存網址
                        </button>
                      </div>
                      <div className="relative">
                        <pre className="max-h-40 overflow-auto rounded-xl border border-slate-800 bg-[#0B1221] p-3 text-[11px] text-slate-300">
                          {APPS_SCRIPT_TEMPLATE}
                        </pre>
                        <button
                          type="button"
                          onClick={handleCopyScript}
                          className="absolute right-2 top-2 inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 text-[11px] font-bold text-slate-200 hover:bg-slate-700"
                        >
                          {copiedScript ? (
                            <Check className="h-3 w-3 text-emerald-400" />
                          ) : (
                            <Copy className="h-3 w-3" />
                          )}
                          <span>{copiedScript ? '已複製' : '複製腳本'}</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Account Management & Deletion */}
              <div className="rounded-2xl border border-slate-700/80 bg-[#162038] p-5">
                <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                  <div className="flex items-center gap-2">
                    <Users className="h-5 w-5 text-amber-400" />
                    <h3 className="text-base font-black text-white">
                      玩家帳號管理（刪除測試／多餘帳號）
                    </h3>
                  </div>
                  <span className="text-xs text-slate-400">共 {mergedPlayers.length} 個帳號（本機 {localAccounts.length} / 試算表 {sheetPlayers.length}）</span>
                </div>

                {mergedPlayers.length === 0 ? (
                  <div className="py-6 text-center text-xs text-slate-400">
                    目前尚無任何註冊帳號。
                  </div>
                ) : (
                  <div className="mt-3 max-h-60 overflow-auto divide-y divide-slate-800/70">
                    {mergedPlayers.map((acc) => {
                      const isInLocal = localAccounts.some(
                        (a) => a.username.toLowerCase() === acc.username.toLowerCase(),
                      );
                      const isInSheet = sheetPlayers.some(
                        (a) => a.username.toLowerCase() === acc.username.toLowerCase(),
                      );
                      return (
                        <div key={acc.username} className="flex items-center justify-between py-2.5 text-xs">
                          <div>
                            <div className="flex items-center gap-1.5 font-bold text-white">
                              <span>{acc.nickname}</span>
                              <span className="text-slate-400">(@{acc.username})</span>
                              {isInLocal && (
                                <span className="rounded bg-sky-500/20 px-1.5 py-0.5 text-[10px] font-bold text-sky-300">
                                  本機
                                </span>
                              )}
                              {isInSheet && (
                                <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-bold text-emerald-300">
                                  試算表
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-slate-400">
                              {acc.educationLevel} · {acc.studyStatus} · {acc.gender} · 現金 ${acc.cash.toLocaleString()}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              requestSheetConfirm({
                                title: `確認刪除玩家帳號「${acc.username}」`,
                                description: `將從本機儲存${isInSheet ? '及 Google 試算表' : ''}中移除該帳號與相關紀錄。`,
                                actionButtonLabel: '確認徹底刪除',
                                details: [
                                  { label: '玩家帳號', value: acc.username },
                                  { label: '玩家暱稱', value: acc.nickname },
                                  {
                                    label: '儲存位置',
                                    value:
                                      isInLocal && isInSheet
                                        ? '本機儲存 ＋ Google 試算表'
                                        : isInLocal
                                          ? '本機儲存'
                                          : 'Google 試算表',
                                  },
                                ],
                                onConfirm: async () => {
                                  if (isInLocal) {
                                    const nextAccounts = localAccounts.filter(
                                      (a) => a.username.toLowerCase() !== acc.username.toLowerCase(),
                                    );
                                    onLocalAccountsChange?.(nextAccounts);
                                  }
                                  onDeleteAccount?.(acc.username);

                                  if (isInSheet) {
                                    const token = getCachedGoogleAccessToken();
                                    if (token && sheetInfo) {
                                      try {
                                        await deleteSheetPlayer(
                                          token,
                                          sheetInfo.spreadsheetId,
                                          sheetInfo.sheetName,
                                          acc.username,
                                        );
                                      } catch (err) {
                                        console.warn('Failed to delete from Google Sheet API:', err);
                                      }
                                    }
                                    void deletePlayerFromRemoteSheet(acc.username);
                                    onSheetPlayersLoaded(
                                      sheetPlayers.filter(
                                        (a) => a.username.toLowerCase() !== acc.username.toLowerCase(),
                                      ),
                                    );
                                  }
                                  setStatusMsg(`已成功刪除玩家帳號「${acc.username}」。`);
                                },
                              });
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-rose-500/40 bg-rose-500/15 px-3 py-1.5 font-bold text-rose-200 hover:bg-rose-500/25"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>刪除帳號</span>
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}

                <div className="mt-3 rounded-lg border border-slate-800 bg-[#0A101F] p-3 text-[11px] leading-relaxed text-slate-300">
                  💡 <strong>小提示</strong>：若測試帳號（如 <code>test_user</code>）已存在於 Google 試算表中，您也可以直接打開您的 Google 試算表，在<strong>「玩家統計比較」</strong>與<strong>「對戰與懲罰紀錄」</strong>工作表，點選該列最左側的列號右鍵選擇<strong>「刪除資料列」</strong>！
                </div>
              </div>

              {/* Statistics Dashboard (Owner Only) */}
              <StatisticsDashboard
                players={mergedPlayers}
                matchLogs={mergedMatchLogs}
                sourceLabel={
                  sheetInfo
                    ? `目前顯示：Google 試算表「${sheetInfo.title}」＋ 本機玩家資料`
                    : '目前顯示：本機瀏覽器已建立的玩家資料（連接 Google 試算表後可匯總並儲存）'
                }
              />
            </>
          ) : (
            <div className="rounded-xl border border-dashed border-slate-700 bg-[#0E1629] px-6 py-12 text-center text-xs text-slate-400">
              請先完成上方管理員 Google 帳號驗證，即可檢視所有玩家的學歷、正在就讀／已經畢業、性別與勝負統計，並同步至您的 Google 試算表。
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
