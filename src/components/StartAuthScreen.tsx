import React, { useState } from 'react';
import {
  GraduationCap,
  KeyRound,
  LogIn,
  Sparkles,
  UserPlus,
} from 'lucide-react';
import { GAME_CONFIG } from '../shared/gameData';
import { DEFAULT_PROTAGONIST, STAGE_BG_IMAGE } from '../clientAssets';
import {
  ACTIVE_ACCOUNT_STORAGE_KEY,
  EDUCATION_LEVELS,
  GENDER_OPTIONS,
  LAST_USED_USERNAME_KEY,
  STUDY_STATUSES,
  type EducationLevel,
  type GenderOption,
  type PlayerAccountRecord,
  type StudyStatus,
  fetchRemoteSheetPlayers,
  mergePlayerLists,
  syncPlayerToRemoteSheet,
} from '../utils/googleSheetsSync';
import { hashPassword, verifyPassword } from '../utils/passwordHash';

interface StartAuthScreenProps {
  localAccounts: PlayerAccountRecord[];
  onLocalAccountsChange: (accounts: PlayerAccountRecord[]) => void;
  onLoginSuccess: (account: PlayerAccountRecord) => void;
}

const VALID_USERNAME_RE = /^[a-zA-Z0-9_.\u4e00-\u9fff-]{2,24}$/;
const UNSAFE_PREFIX_RE = /^[=+\-@\t\r]/;

export const StartAuthScreen: React.FC<StartAuthScreenProps> = ({
  localAccounts,
  onLocalAccountsChange,
  onLoginSuccess,
}) => {
  const [authMode, setAuthMode] = useState<'REGISTER' | 'LOGIN'>(() =>
    localAccounts.length > 0 ? 'LOGIN' : 'REGISTER',
  );
  const [authBusy, setAuthBusy] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Registration form fields
  const [regUsername, setRegUsername] = useState<string>('');
  const [regPassword, setRegPassword] = useState<string>('');
  const [regPasswordConfirm, setRegPasswordConfirm] = useState<string>('');
  const [regNickname, setRegNickname] = useState<string>('');
  const [regEducation, setRegEducation] = useState<EducationLevel>('大學');
  const [regStudyStatus, setRegStudyStatus] = useState<StudyStatus>('正在就讀');
  const [regGender, setRegGender] = useState<GenderOption>('生理女');
  const [regConfirmedAge15, setRegConfirmedAge15] = useState<boolean>(false);

  // Login form fields
  const [loginUsername, setLoginUsername] = useState<string>(() => {
    try {
      return (
        localStorage.getItem(LAST_USED_USERNAME_KEY) ||
        (localAccounts[0]?.username ?? '')
      );
    } catch {
      return localAccounts[0]?.username ?? '';
    }
  });
  const [loginPassword, setLoginPassword] = useState<string>('');

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const username = regUsername.trim();
    const nickname = regNickname.trim();

    if (!VALID_USERNAME_RE.test(username) || UNSAFE_PREFIX_RE.test(username)) {
      setErrorMsg('帳號需為 2–24 字元（英數字、底線、點或中文），且不可包含特殊符號開頭。');
      return;
    }
    if (regPassword.length < 4) {
      setErrorMsg('密碼長度至少需 4 個字元。');
      return;
    }
    if (regPassword !== regPasswordConfirm) {
      setErrorMsg('兩次輸入的密碼不一致，請重新確認。');
      return;
    }
    if (!nickname || nickname.length > 16 || UNSAFE_PREFIX_RE.test(nickname)) {
      setErrorMsg('請輸入 1–16 字元的玩家暱稱（不可用符號開頭）。');
      return;
    }
    if (!regConfirmedAge15) {
      setErrorMsg('須確認年滿 15 歲方可註冊帳號。');
      return;
    }

    if (localAccounts.some((p) => p.username.toLowerCase() === username.toLowerCase())) {
      setErrorMsg(`帳號「${username}」已經註冊過了，請更換帳號或切換至「帳號登入」。`);
      return;
    }

    setAuthBusy(true);
    try {
      // Check remote sheet for duplicate username across devices
      try {
        const remote = await fetchRemoteSheetPlayers();
        if (remote.some((p) => p.username.toLowerCase() === username.toLowerCase())) {
          setErrorMsg(`帳號「${username}」已經在其他裝置註冊過了，請直接以該帳號登入。`);
          setAuthMode('LOGIN');
          setLoginUsername(username);
          setAuthBusy(false);
          return;
        }
      } catch {
        // Ignore network check failure and continue
      }

      const passwordHash = await hashPassword(regPassword);
      const nowIso = new Date().toISOString();
      const newAccount: PlayerAccountRecord = {
        username,
        passwordHash,
        nickname,
        educationLevel: regEducation,
        studyStatus: regStudyStatus,
        gender: regGender,
        selectedProtagonistId: DEFAULT_PROTAGONIST.id,
        cash: GAME_CONFIG.INITIAL_CASH,
        totalWins: 0,
        totalLosses: 0,
        totalSpankedBoss: 0,
        totalSpankedByBoss: 0,
        totalUltimateSpankedBoss: 0,
        totalUltimateSpankedByBoss: 0,
        highestUnlockedStage: 1,
        bossCashMap: {},
        bossStats: {},
        protagonistPunishMap: {},
        history: [],
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      const nextAccounts = [...localAccounts, newAccount];
      onLocalAccountsChange(nextAccounts);
      try {
        localStorage.setItem(LAST_USED_USERNAME_KEY, newAccount.username);
        localStorage.setItem(ACTIVE_ACCOUNT_STORAGE_KEY, newAccount.username);
      } catch {
        // Ignore storage errors
      }

      // Sync to Google Sheet (allow up to 4s, but don't block login if offline)
      try {
        await Promise.race([
          syncPlayerToRemoteSheet(newAccount),
          new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 4000)),
        ]);
      } catch {
        // Fall back gracefully; local account is already established
      }

      onLoginSuccess(newAccount);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '建立帳號時發生錯誤，請稍後再試。');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const username = loginUsername.trim();
    if (!username || !loginPassword) {
      setErrorMsg('請輸入帳號與密碼。');
      return;
    }

    setAuthBusy(true);
    try {
      let target = localAccounts.find(
        (p) => p.username.toLowerCase() === username.toLowerCase(),
      );

      // If not found in local browser storage, attempt to fetch from Google Sheet
      if (!target) {
        try {
          const remote = await fetchRemoteSheetPlayers();
          target = remote.find((p) => p.username.toLowerCase() === username.toLowerCase());
          if (target) {
            const next = mergePlayerLists([target], localAccounts);
            onLocalAccountsChange(next);
          }
        } catch {
          // Ignore remote lookup error
        }
      }

      if (!target) {
        setErrorMsg(`找不到帳號「${username}」，請先申請新帳號後再進入遊戲。`);
        return;
      }

      if (target.passwordHash) {
        const matched = await verifyPassword(loginPassword, target.passwordHash);
        if (!matched) {
          setErrorMsg('密碼錯誤，請重新確認後再登入。');
          return;
        }
      }

      try {
        localStorage.setItem(LAST_USED_USERNAME_KEY, target.username);
        localStorage.setItem(ACTIVE_ACCOUNT_STORAGE_KEY, target.username);
      } catch {
        // Ignore storage errors
      }

      onLoginSuccess(target);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '登入驗證失敗。');
    } finally {
      setAuthBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col justify-between bg-[#0B1221] text-slate-100">
      <div>
        <div className="relative overflow-hidden border-b border-slate-800 bg-[#0E1629]">
          <img
            src={STAGE_BG_IMAGE}
            alt="超級智慧王舞台背景"
            referrerPolicy="no-referrer"
            className="absolute inset-0 h-full w-full object-cover opacity-25"
          />
          <div className="relative mx-auto max-w-3xl px-4 py-10 text-center">
            <div className="inline-flex items-center gap-2 rounded-lg border border-amber-400/40 bg-amber-400/10 px-3 py-1 text-xs font-black text-amber-300">
              <Sparkles className="h-3.5 w-3.5" />
              <span>超級智慧王 · 限時 8 秒快答對決</span>
            </div>
            <h1 className="mt-3 text-3xl font-black tracking-tight text-white sm:text-4xl">
              挑戰者報到：申請帳號開始對決！
            </h1>
            <p className="mt-2 text-sm text-slate-300">
              請先建立玩家帳號或登入現有帳號，填寫基本資料後即可進入大廳迎戰各路知識關主。
            </p>
          </div>
        </div>

        <div className="mx-auto max-w-xl px-4 py-8">
          <div className="rounded-2xl border border-slate-700/80 bg-[#162038] p-6 shadow-2xl sm:p-8">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-4">
              <h2 className="text-lg font-black text-white">
                {authMode === 'REGISTER' ? '申請新玩家帳號' : '玩家帳號登入'}
              </h2>
              <div className="inline-flex rounded-xl border border-slate-700 bg-[#0E1629] p-1">
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('REGISTER');
                    setErrorMsg(null);
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-black transition-colors ${
                    authMode === 'REGISTER'
                      ? 'bg-amber-400 text-slate-950'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  <span>申請帳號</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('LOGIN');
                    setErrorMsg(null);
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-black transition-colors ${
                    authMode === 'LOGIN'
                      ? 'bg-amber-400 text-slate-950'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <LogIn className="h-3.5 w-3.5" />
                  <span>帳號登入</span>
                </button>
              </div>
            </div>

            {errorMsg && (
              <div className="mt-4 rounded-xl border border-rose-500/50 bg-rose-950/50 px-4 py-3 text-xs font-bold text-rose-200">
                {errorMsg}
              </div>
            )}

            {authMode === 'REGISTER' ? (
              <form onSubmit={handleRegisterSubmit} className="mt-5 space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="reg-username"
                      className="block text-xs font-bold text-slate-300"
                    >
                      帳號（登入用）
                    </label>
                    <input
                      id="reg-username"
                      type="text"
                      required
                      maxLength={24}
                      value={regUsername}
                      onChange={(e) => setRegUsername(e.target.value)}
                      placeholder="例如：mei_2026"
                      className="mt-1.5 w-full rounded-xl border border-slate-700 bg-[#0E1629] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="reg-nickname"
                      className="block text-xs font-bold text-slate-300"
                    >
                      遊戲暱稱（對戰顯示）
                    </label>
                    <input
                      id="reg-nickname"
                      type="text"
                      required
                      maxLength={16}
                      value={regNickname}
                      onChange={(e) => setRegNickname(e.target.value)}
                      placeholder="輸入您的暱稱"
                      className="mt-1.5 w-full rounded-xl border border-slate-700 bg-[#0E1629] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="reg-password"
                      className="block text-xs font-bold text-slate-300"
                    >
                      設定密碼（至少 4 碼）
                    </label>
                    <input
                      id="reg-password"
                      type="password"
                      required
                      minLength={4}
                      value={regPassword}
                      onChange={(e) => setRegPassword(e.target.value)}
                      placeholder="請輸入密碼"
                      className="mt-1.5 w-full rounded-xl border border-slate-700 bg-[#0E1629] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="reg-password-confirm"
                      className="block text-xs font-bold text-slate-300"
                    >
                      確認密碼
                    </label>
                    <input
                      id="reg-password-confirm"
                      type="password"
                      required
                      minLength={4}
                      value={regPasswordConfirm}
                      onChange={(e) => setRegPasswordConfirm(e.target.value)}
                      placeholder="再次輸入密碼"
                      className="mt-1.5 w-full rounded-xl border border-slate-700 bg-[#0E1629] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="reg-education"
                      className="block text-xs font-bold text-slate-300"
                    >
                      學歷
                    </label>
                    <select
                      id="reg-education"
                      value={regEducation}
                      onChange={(e) => setRegEducation(e.target.value as EducationLevel)}
                      className="mt-1.5 w-full rounded-xl border border-slate-700 bg-[#0E1629] px-3.5 py-2.5 text-sm font-semibold text-white focus:border-amber-400 focus:outline-none"
                    >
                      {EDUCATION_LEVELS.map((lv) => (
                        <option key={lv} value={lv}>
                          {lv}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <span className="block text-xs font-bold text-slate-300">
                      就學狀態（正在就讀／已經畢業）
                    </span>
                    <div className="mt-1.5 grid grid-cols-2 gap-2">
                      {STUDY_STATUSES.map((status) => {
                        const selected = regStudyStatus === status;
                        return (
                          <button
                            key={status}
                            type="button"
                            onClick={() => setRegStudyStatus(status)}
                            className={`flex items-center justify-center gap-1.5 rounded-xl border py-2.5 text-xs font-black transition-all ${
                              selected
                                ? status === '正在就讀'
                                  ? 'border-sky-400 bg-sky-400/20 text-sky-200 shadow'
                                  : 'border-emerald-400 bg-emerald-400/20 text-emerald-200 shadow'
                                : 'border-slate-700 bg-[#0E1629] text-slate-400 hover:text-slate-200'
                            }`}
                          >
                            <GraduationCap className="h-3.5 w-3.5" />
                            <span>{status}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                <div>
                  <span className="block text-xs font-bold text-slate-300">你的性別</span>
                  <div className="mt-1.5 grid grid-cols-2 gap-2">
                    {GENDER_OPTIONS.map((g) => {
                      const selected = regGender === g;
                      return (
                        <button
                          key={g}
                          type="button"
                          onClick={() => setRegGender(g)}
                          className={`rounded-xl border py-2 text-xs font-bold transition-all ${
                            selected
                              ? 'border-amber-400 bg-amber-400/20 text-amber-200'
                              : 'border-slate-700 bg-[#0E1629] text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          {g}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="flex items-center gap-3 rounded-xl border border-slate-700/80 bg-[#0E1629] px-4 py-3">
                  <input
                    id="reg-age-checkbox"
                    type="checkbox"
                    required
                    checked={regConfirmedAge15}
                    onChange={(e) => setRegConfirmedAge15(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-700 bg-slate-900 text-amber-400 focus:ring-amber-400"
                  />
                  <label htmlFor="reg-age-checkbox" className="text-xs font-bold text-slate-200 cursor-pointer">
                    我已確認本人已年滿 15 歲
                  </label>
                </div>

                <button
                  type="submit"
                  disabled={authBusy}
                  className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-amber-400 px-6 py-3.5 text-sm font-black text-slate-950 transition-colors hover:bg-amber-300 disabled:opacity-60"
                >
                  <UserPlus className="h-4 w-4" />
                  <span>{authBusy ? '建立中⋯⋯' : '完成註冊並進入遊戲大廳'}</span>
                </button>
              </form>
            ) : (
              <form onSubmit={handleLoginSubmit} className="mt-5 space-y-4">
                <div>
                  <label
                    htmlFor="login-username"
                    className="block text-xs font-bold text-slate-300"
                  >
                    帳號
                  </label>
                  <input
                    id="login-username"
                    type="text"
                    required
                    value={loginUsername}
                    onChange={(e) => setLoginUsername(e.target.value)}
                    placeholder="輸入申請時設定的帳號"
                    className="mt-1.5 w-full rounded-xl border border-slate-700 bg-[#0E1629] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="login-password"
                    className="block text-xs font-bold text-slate-300"
                  >
                    密碼
                  </label>
                  <input
                    id="login-password"
                    type="password"
                    required
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    placeholder="輸入密碼"
                    className="mt-1.5 w-full rounded-xl border border-slate-700 bg-[#0E1629] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
                  />
                </div>

                <div className="rounded-xl border border-slate-700/70 bg-[#0E1629] px-3.5 py-2.5 text-xs text-slate-400">
                  <div className="flex items-center gap-2">
                    <KeyRound className="h-3.5 w-3.5 text-amber-400" />
                    <span>登入後將自動恢復您的個人進度、資金與突破關卡。</span>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={authBusy}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-amber-400 px-6 py-3.5 text-sm font-black text-slate-950 transition-colors hover:bg-amber-300 disabled:opacity-60"
                >
                  <LogIn className="h-4 w-4" />
                  <span>{authBusy ? '登入驗證中⋯⋯' : '登入並進入遊戲大廳'}</span>
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
