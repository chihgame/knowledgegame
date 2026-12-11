import React, { useMemo } from 'react';
import {
  Award,
  BarChart3,
  GraduationCap,
  Swords,
  Trophy,
  Users,
} from 'lucide-react';
import {
  EDUCATION_LEVELS,
  GENDER_OPTIONS,
  STUDY_STATUSES,
  type PlayerAccountRecord,
  type SheetMatchLogEntry,
} from '../utils/googleSheetsSync';

interface StatisticsDashboardProps {
  players: PlayerAccountRecord[];
  matchLogs: SheetMatchLogEntry[];
  sourceLabel: string;
}

interface GroupAgg {
  count: number;
  studyingCount: number;
  graduatedCount: number;
  totalCash: number;
  totalWins: number;
  totalLosses: number;
  totalSpankedBoss: number;
  totalSpankedByBoss: number;
  totalUltimateSpankedBoss: number;
  totalUltimateSpankedByBoss: number;
  totalStage: number;
}

function emptyAgg(): GroupAgg {
  return {
    count: 0,
    studyingCount: 0,
    graduatedCount: 0,
    totalCash: 0,
    totalWins: 0,
    totalLosses: 0,
    totalSpankedBoss: 0,
    totalSpankedByBoss: 0,
    totalUltimateSpankedBoss: 0,
    totalUltimateSpankedByBoss: 0,
    totalStage: 0,
  };
}

function addPlayerToAgg(agg: GroupAgg, p: PlayerAccountRecord): void {
  agg.count += 1;
  if (p.studyStatus === '正在就讀') agg.studyingCount += 1;
  if (p.studyStatus === '已經畢業') agg.graduatedCount += 1;
  agg.totalCash += p.cash;
  agg.totalWins += p.totalWins;
  agg.totalLosses += p.totalLosses;
  agg.totalSpankedBoss += p.totalSpankedBoss;
  agg.totalSpankedByBoss += p.totalSpankedByBoss;
  agg.totalUltimateSpankedBoss += p.totalUltimateSpankedBoss ?? 0;
  agg.totalUltimateSpankedByBoss += p.totalUltimateSpankedByBoss ?? 0;
  agg.totalStage += p.highestUnlockedStage;
}

function calcWinRate(wins: number, losses: number): string {
  const total = wins + losses;
  if (total === 0) return '—';
  return `${Math.round((wins / total) * 100)}%`;
}

export const StatisticsDashboard: React.FC<StatisticsDashboardProps> = ({
  players,
  matchLogs,
  sourceLabel,
}) => {
  const summary = useMemo(() => {
    const overall = emptyAgg();
    const byStatus: Record<(typeof STUDY_STATUSES)[number], GroupAgg> = {
      正在就讀: emptyAgg(),
      已經畢業: emptyAgg(),
    };
    const byEducation: Record<string, GroupAgg> = {};
    for (const lv of EDUCATION_LEVELS) {
      byEducation[lv] = emptyAgg();
    }
    const byGender: Record<string, GroupAgg> = {};
    for (const g of GENDER_OPTIONS) {
      byGender[g] = emptyAgg();
    }

    for (const p of players) {
      addPlayerToAgg(overall, p);
      addPlayerToAgg(byStatus[p.studyStatus], p);
      if (!byEducation[p.educationLevel]) byEducation[p.educationLevel] = emptyAgg();
      addPlayerToAgg(byEducation[p.educationLevel], p);
      if (!byGender[p.gender]) byGender[p.gender] = emptyAgg();
      addPlayerToAgg(byGender[p.gender], p);
    }

    return { overall, byStatus, byEducation, byGender };
  }, [players]);

  const totalPlayers = summary.overall.count;
  const studyingPct =
    totalPlayers > 0 ? Math.round((summary.overall.studyingCount / totalPlayers) * 100) : 0;
  const graduatedPct =
    totalPlayers > 0 ? Math.round((summary.overall.graduatedCount / totalPlayers) * 100) : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-sky-300">
        <div className="flex items-center gap-2 font-bold">
          <BarChart3 className="h-4 w-4" />
          <span>{sourceLabel}</span>
        </div>
        <span className="text-slate-400">共彙整 {totalPlayers} 名玩家比較資料</span>
      </div>

      {/* Top KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-700/80 bg-[#0E1629] p-5">
          <div className="flex items-center justify-between text-xs font-bold text-slate-400">
            <span>登錄玩家總數</span>
            <Users className="h-4 w-4 text-amber-400" />
          </div>
          <div className="mt-2 font-mono-num text-3xl font-black text-white">
            {totalPlayers} 位
          </div>
          <div className="mt-1 text-xs text-slate-400">
            平均現金 $
            {totalPlayers > 0
              ? Math.round(summary.overall.totalCash / totalPlayers).toLocaleString()
              : 0}
          </div>
        </div>

        <div className="rounded-2xl border border-sky-500/40 bg-[#0E1629] p-5">
          <div className="flex items-center justify-between text-xs font-bold text-sky-300">
            <span>正在就讀 / 已經畢業</span>
            <GraduationCap className="h-4 w-4 text-sky-400" />
          </div>
          <div className="mt-2 flex items-baseline gap-2 font-mono-num text-2xl font-black">
            <span className="text-sky-300">{summary.overall.studyingCount}</span>
            <span className="text-slate-500">/</span>
            <span className="text-emerald-300">{summary.overall.graduatedCount}</span>
          </div>
          <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-800">
            <div className="flex h-full w-full">
              <div className="bg-sky-400" style={{ width: `${studyingPct}%` }} />
              <div className="bg-emerald-400" style={{ width: `${graduatedPct}%` }} />
            </div>
          </div>
          <div className="mt-1 flex justify-between text-[11px] text-slate-400">
            <span>正在就讀 {studyingPct}%</span>
            <span>已經畢業 {graduatedPct}%</span>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-700/80 bg-[#0E1629] p-5">
          <div className="flex items-center justify-between text-xs font-bold text-slate-400">
            <span>總對戰場次與勝率</span>
            <Swords className="h-4 w-4 text-emerald-400" />
          </div>
          <div className="mt-2 font-mono-num text-3xl font-black text-white">
            {summary.overall.totalWins + summary.overall.totalLosses} 場
          </div>
          <div className="mt-1 text-xs text-slate-300">
            總勝率{' '}
            <span className="font-mono-num font-black text-emerald-400">
              {calcWinRate(summary.overall.totalWins, summary.overall.totalLosses)}
            </span>
            （{summary.overall.totalWins}勝 {summary.overall.totalLosses}敗）
          </div>
        </div>

        <div className="rounded-2xl border border-slate-700/80 bg-[#0E1629] p-5">
          <div className="flex items-center justify-between text-xs font-bold text-slate-400">
            <span>懲罰累計統計</span>
            <Award className="h-4 w-4 text-rose-400" />
          </div>
          <div className="mt-2 flex items-baseline gap-3 font-mono-num text-2xl font-black">
            <span className="text-emerald-400">打 {summary.overall.totalSpankedBoss}</span>
            <span className="text-rose-400">挨 {summary.overall.totalSpankedByBoss}</span>
          </div>
          <div className="mt-1 text-xs text-slate-400">
            含終極懲罰：打{' '}
            <span className="font-mono-num font-bold text-amber-300">
              {summary.overall.totalUltimateSpankedBoss}
            </span>{' '}
            / 遭{' '}
            <span className="font-mono-num font-bold text-fuchsia-300">
              {summary.overall.totalUltimateSpankedByBoss}
            </span>{' '}
            次
          </div>
        </div>
      </div>

      {/* Studying vs Graduated Direct Comparison */}
      <section className="rounded-2xl border border-slate-700/80 bg-[#0E1629] p-5">
        <div className="flex items-center gap-2 border-b border-slate-800 pb-3">
          <GraduationCap className="h-5 w-5 text-amber-400" />
          <h3 className="text-base font-black text-white">
            「正在就讀」vs「已經畢業」表現比較
          </h3>
        </div>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          {STUDY_STATUSES.map((status) => {
            const g = summary.byStatus[status];
            const isStudying = status === '正在就讀';
            const avgCash = g.count > 0 ? Math.round(g.totalCash / g.count) : 0;
            const avgStage = g.count > 0 ? (g.totalStage / g.count).toFixed(1) : '—';
            return (
              <div
                key={status}
                className={`rounded-xl border p-4 ${
                  isStudying
                    ? 'border-sky-500/40 bg-sky-950/20'
                    : 'border-emerald-500/40 bg-emerald-950/20'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span
                    className={`rounded-lg px-2.5 py-1 text-xs font-black ${
                      isStudying
                        ? 'bg-sky-500/20 text-sky-300'
                        : 'bg-emerald-500/20 text-emerald-300'
                    }`}
                  >
                    {status}
                  </span>
                  <span className="font-mono-num text-lg font-black text-white">
                    {g.count} 位玩家
                  </span>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-2.5 text-xs">
                  <div className="rounded-lg bg-[#162038] p-2.5">
                    <div className="text-slate-400">平均持有現金</div>
                    <div className="mt-0.5 font-mono-num text-sm font-black text-amber-400">
                      ${avgCash.toLocaleString()}
                    </div>
                  </div>
                  <div className="rounded-lg bg-[#162038] p-2.5">
                    <div className="text-slate-400">群體總勝率</div>
                    <div className="mt-0.5 font-mono-num text-sm font-black text-white">
                      {calcWinRate(g.totalWins, g.totalLosses)}
                    </div>
                  </div>
                  <div className="rounded-lg bg-[#162038] p-2.5">
                    <div className="text-slate-400">平均突破關卡</div>
                    <div className="mt-0.5 font-mono-num text-sm font-black text-sky-300">
                      第 {avgStage} 關
                    </div>
                  </div>
                  <div className="rounded-lg bg-[#162038] p-2.5">
                    <div className="text-slate-400">打 / 挨屁股</div>
                    <div className="mt-0.5 font-mono-num text-sm font-black">
                      <span className="text-emerald-400">{g.totalSpankedBoss}</span>
                      <span className="mx-1 text-slate-500">/</span>
                      <span className="text-rose-400">{g.totalSpankedByBoss}</span>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Education x StudyStatus + Gender Tables */}
      <div className="grid gap-5 lg:grid-cols-2">
        <section className="rounded-2xl border border-slate-700/80 bg-[#0E1629] p-5">
          <h3 className="text-sm font-black text-white">學歷 × 就學狀態比較表</h3>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400">
                  <th className="py-2 pr-3 font-bold">學歷</th>
                  <th className="py-2 px-2 text-right font-bold">人數</th>
                  <th className="py-2 px-2 text-right font-bold text-sky-300">正在就讀</th>
                  <th className="py-2 px-2 text-right font-bold text-emerald-300">已經畢業</th>
                  <th className="py-2 pl-2 text-right font-bold">勝率</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {EDUCATION_LEVELS.map((lv) => {
                  const row = summary.byEducation[lv] ?? emptyAgg();
                  return (
                    <tr key={lv} className="text-slate-200">
                      <td className="py-2 pr-3 font-bold text-white">{lv}</td>
                      <td className="py-2 px-2 text-right font-mono-num">{row.count}</td>
                      <td className="py-2 px-2 text-right font-mono-num text-sky-300">
                        {row.studyingCount}
                      </td>
                      <td className="py-2 px-2 text-right font-mono-num text-emerald-300">
                        {row.graduatedCount}
                      </td>
                      <td className="py-2 pl-2 text-right font-mono-num text-amber-300">
                        {calcWinRate(row.totalWins, row.totalLosses)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        <section className="rounded-2xl border border-slate-700/80 bg-[#0E1629] p-5">
          <h3 className="text-sm font-black text-white">性別與勝負比較表</h3>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400">
                  <th className="py-2 pr-3 font-bold">性別</th>
                  <th className="py-2 px-2 text-right font-bold">人數</th>
                  <th className="py-2 px-2 text-right font-bold text-sky-300">正在就讀</th>
                  <th className="py-2 px-2 text-right font-bold text-emerald-300">已經畢業</th>
                  <th className="py-2 pl-2 text-right font-bold">勝率</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {GENDER_OPTIONS.map((g) => {
                  const row = summary.byGender[g] ?? emptyAgg();
                  return (
                    <tr key={g} className="text-slate-200">
                      <td className="py-2 pr-3 font-bold text-white">{g}</td>
                      <td className="py-2 px-2 text-right font-mono-num">{row.count}</td>
                      <td className="py-2 px-2 text-right font-mono-num text-sky-300">
                        {row.studyingCount}
                      </td>
                      <td className="py-2 px-2 text-right font-mono-num text-emerald-300">
                        {row.graduatedCount}
                      </td>
                      <td className="py-2 pl-2 text-right font-mono-num text-amber-300">
                        {calcWinRate(row.totalWins, row.totalLosses)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {/* Player Roster Progress Table */}
      <section className="rounded-2xl border border-slate-700/80 bg-[#0E1629] p-5">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <Trophy className="h-4 w-4 text-amber-400" />
            <h3 className="text-base font-black text-white">所有玩家資料與勝負比較表</h3>
          </div>
          <span className="text-xs text-slate-400">依勝場與持有現金排序</span>
        </div>

        {players.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-400">
            目前尚無任何玩家資料。
          </div>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400">
                  <th className="py-2 pr-3 font-bold">暱稱（帳號）</th>
                  <th className="py-2 px-2 font-bold">學歷</th>
                  <th className="py-2 px-2 font-bold">就學狀態</th>
                  <th className="py-2 px-2 font-bold">性別</th>
                  <th className="py-2 px-2 text-right font-bold">勝 / 敗（勝率）</th>
                  <th className="py-2 px-2 text-right font-bold">打 / 挨屁股</th>
                  <th className="py-2 px-2 text-right font-bold">終極打 / 挨</th>
                  <th className="py-2 px-2 text-right font-bold">最高關卡</th>
                  <th className="py-2 pl-2 text-right font-bold">現金</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {[...players]
                  .sort((a, b) => b.totalWins - a.totalWins || b.cash - a.cash)
                  .map((p) => (
                    <tr key={p.username} className="hover:bg-slate-800/40">
                      <td className="py-2.5 pr-3">
                        <div className="font-black text-white">{p.nickname}</div>
                        <div className="text-[11px] text-slate-400">@{p.username}</div>
                      </td>
                      <td className="py-2.5 px-2 text-slate-200">{p.educationLevel}</td>
                      <td className="py-2.5 px-2">
                        <span
                          className={`rounded px-2 py-0.5 text-[11px] font-black ${
                            p.studyStatus === '正在就讀'
                              ? 'bg-sky-500/20 text-sky-300'
                              : 'bg-emerald-500/20 text-emerald-300'
                          }`}
                        >
                          {p.studyStatus}
                        </span>
                      </td>
                      <td className="py-2.5 px-2 text-slate-300">{p.gender}</td>
                      <td className="py-2.5 px-2 text-right font-mono-num text-slate-200">
                        {p.totalWins}勝 {p.totalLosses}敗 ({calcWinRate(p.totalWins, p.totalLosses)})
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono-num">
                        <span className="text-emerald-400">{p.totalSpankedBoss}</span>
                        <span className="mx-1 text-slate-500">/</span>
                        <span className="text-rose-400">{p.totalSpankedByBoss}</span>
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono-num">
                        <span className="text-amber-300">{p.totalUltimateSpankedBoss ?? 0}</span>
                        <span className="mx-1 text-slate-500">/</span>
                        <span className="text-fuchsia-300">{p.totalUltimateSpankedByBoss ?? 0}</span>
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono-num text-sky-300">
                        第 {p.highestUnlockedStage} 關
                      </td>
                      <td className="py-2.5 pl-2 text-right font-mono-num font-black text-amber-400">
                        ${p.cash.toLocaleString()}
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Match & Spank Detail Log Table */}
      <section className="rounded-2xl border border-slate-700/80 bg-[#0E1629] p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <Award className="h-4 w-4 text-rose-400" />
            <h3 className="text-base font-black text-white">
              每場比賽與打屁股對象明細（對應分頁：對戰與懲罰紀錄）
            </h3>
          </div>
          <span className="text-xs text-slate-400">共 {matchLogs.length} 筆對戰紀錄</span>
        </div>

        {matchLogs.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-400">
            尚無對戰紀錄，玩家打完比賽後會自動寫入「對戰與懲罰紀錄」分頁。
          </div>
        ) : (
          <div className="mt-3 max-h-96 overflow-auto">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 bg-[#0E1629]">
                <tr className="border-b border-slate-800 text-slate-400">
                  <th className="py-2 pr-3 font-bold">對戰時間</th>
                  <th className="py-2 px-2 font-bold">玩家</th>
                  <th className="py-2 px-2 font-bold">對手（模式）</th>
                  <th className="py-2 px-2 font-bold">勝負</th>
                  <th className="py-2 px-2 font-bold">懲罰狀態</th>
                  <th className="py-2 px-2 font-bold">被誰打屁股／打誰屁股</th>
                  <th className="py-2 px-2 text-right font-bold">結算現金</th>
                  <th className="py-2 pl-2 font-bold">紀錄／嗆聲</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {matchLogs.slice(0, 100).map((log) => {
                  const status = log.punishmentStatus || (log.isUltimatePunishment ? '終極懲罰' : log.bankruptPunished ? '普通懲罰' : '無懲罰');
                  return (
                  <tr key={`${log.matchId}_${log.username}`} className="hover:bg-slate-800/40">
                    <td className="whitespace-nowrap py-2.5 pr-3 font-mono-num text-[11px] text-slate-400">
                      {log.recordedAt || '—'}
                    </td>
                    <td className="py-2.5 px-2">
                      <div className="font-bold text-white">{log.nickname}</div>
                      <div className="text-[11px] text-slate-400">@{log.username}</div>
                    </td>
                    <td className="py-2.5 px-2">
                      <div className="font-bold text-slate-200">{log.opponentName}</div>
                      <div className="text-[11px] text-slate-400">{log.mode}</div>
                    </td>
                    <td className="py-2.5 px-2 font-bold">
                      <span
                        className={
                          log.result === 'WIN'
                            ? 'text-emerald-400'
                            : log.result === 'LOSS'
                              ? 'text-rose-400'
                              : 'text-slate-300'
                        }
                      >
                        {log.result === 'WIN' ? '勝' : log.result === 'LOSS' ? '敗' : '平手'}
                      </span>
                    </td>
                    <td className="py-2.5 px-2">
                      {status === '終極懲罰' ? (
                        <span className="inline-block rounded bg-fuchsia-500/20 px-2 py-0.5 text-[11px] font-black text-fuchsia-300">
                          終極懲罰
                        </span>
                      ) : status === '普通懲罰' ? (
                        <span className="inline-block rounded bg-amber-500/20 px-2 py-0.5 text-[11px] font-black text-amber-300">
                          普通懲罰
                        </span>
                      ) : (
                        <span className="text-slate-500">無懲罰</span>
                      )}
                    </td>
                    <td className="py-2.5 px-2">
                      {status !== '無懲罰' && log.result !== 'TIE' ? (
                        <span
                          className={`inline-block rounded px-2 py-0.5 text-[11px] font-black ${
                            log.result === 'LOSS'
                              ? 'bg-rose-500/20 text-rose-300'
                              : 'bg-emerald-500/20 text-emerald-300'
                          }`}
                        >
                          {log.spankDetail}
                        </span>
                      ) : (
                        <span className="text-slate-500">無懲罰</span>
                      )}
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono-num font-bold text-amber-400">
                      ${log.cashAfter.toLocaleString()}
                    </td>
                    <td className="max-w-xs truncate py-2.5 pl-2 text-[11px] text-slate-300" title={log.tauntComment}>
                      {log.tauntComment || '—'}
                    </td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
