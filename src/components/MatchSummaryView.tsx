import React from 'react';
import { Trophy, RotateCcw, Home, Handshake } from 'lucide-react';
import type { SettlementDetail } from '../shared/gameData';

interface MatchSummaryViewProps {
  winnerName: string | null;
  isYouWinner: boolean;
  isTie: boolean;
  endReason: 'BANKRUPTCY' | 'POINTS' | 'TIE' | 'OPPONENT_LEFT' | null;
  settlementDetail: SettlementDetail | null;
  youName: string;
  youScore: number;
  youMaxStreak: number;
  youCash: number;
  youAvatar: string;
  oppName: string;
  oppScore: number;
  oppMaxStreak: number;
  oppCash: number;
  oppAvatar: string;
  pot: number;
  canRematch?: boolean;
  rematchDisabledReason?: string;
  onRematch: () => void;
  onBackToLobby: () => void;
}

export const MatchSummaryView: React.FC<MatchSummaryViewProps> = ({
  isYouWinner,
  isTie,
  endReason,
  settlementDetail,
  youName,
  youScore,
  youMaxStreak,
  youCash,
  youAvatar,
  oppName,
  oppScore,
  oppMaxStreak,
  oppCash,
  oppAvatar,
  pot,
  canRematch = true,
  rematchDisabledReason,
  onRematch,
  onBackToLobby,
}) => {
  return (
    <div className="mx-auto max-w-2xl px-4 py-8">
      <div className="overflow-hidden rounded-2xl border border-slate-700/80 bg-[#162038] p-6 text-center shadow-2xl sm:p-8">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-amber-400/15 text-amber-400">
          {isTie ? <Handshake className="h-8 w-8" /> : <Trophy className="h-8 w-8" />}
        </div>

        <p className="mt-4 text-xs font-semibold text-slate-400">
          {endReason === 'OPPONENT_LEFT'
            ? '對手提前離線棄權 · 獎金歸你所有'
            : isTie
              ? '雙方積分相同 · 各退回入場押注'
              : isYouWinner
                ? `贏得獎金池 $${pot.toLocaleString()}，對手尚未破產逃過一劫！`
                : '積分落敗並支付分差罰款，所幸現金尚未歸零！'}
        </p>

        <h2 className="mt-1 text-3xl font-black text-white">
          {isTie ? '平手收場！' : isYouWinner ? '本局大獲全勝！' : '惜敗給對手！'}
        </h2>

        {settlementDetail && (
          <div className="mt-4 rounded-xl border border-slate-700/70 bg-[#0E1629] px-4 py-3 text-xs text-slate-300">
            分差 <span className="font-mono-num font-bold text-white">{settlementDetail.scoreDiff.toLocaleString()}</span> 分 ×
            勝方最高 <span className="font-mono-num font-bold text-amber-300">{settlementDetail.winnerMaxStreak} 連對</span> 加成（×{settlementDetail.streakMultiplier}）
            {settlementDetail.fineReductionRatio && settlementDetail.rawFineBeforeDefense ? (
              <>
                {' '}
                ＝ 原罰款 <span className="font-mono-num line-through text-slate-500">${settlementDetail.rawFineBeforeDefense.toLocaleString()}</span>
                ，角色防禦減傷 {Math.round(settlementDetail.fineReductionRatio * 100)}% → 實付{' '}
                <span className="font-mono-num font-bold text-emerald-300">${settlementDetail.totalFine.toLocaleString()}</span>
              </>
            ) : (
              <>
                {' '}
                ＝ 結算罰款 <span className="font-mono-num font-bold text-rose-400">${settlementDetail.totalFine.toLocaleString()}</span>
              </>
            )}
          </div>
        )}

        <div className="mt-6 grid grid-cols-2 gap-4">
          <div
            className={`rounded-xl border p-4 ${
              isYouWinner
                ? 'border-amber-400/70 bg-amber-400/10'
                : 'border-slate-700 bg-[#0E1629]'
            }`}
          >
            <img
              src={youAvatar}
              alt={youName}
              referrerPolicy="no-referrer"
              className="mx-auto h-28 w-[84px] rounded-xl object-cover object-top"
            />
            <div className="mt-2 font-bold text-white">{youName}</div>
            <div className="mt-1 font-mono-num text-xl font-black text-sky-300">
              {youScore.toLocaleString()} 分
            </div>
            <div className="text-xs text-slate-400">最高 {youMaxStreak} 連對</div>
            <div className="mt-1 font-mono-num text-sm font-bold text-amber-400">
              餘額 ${youCash.toLocaleString()}
            </div>
          </div>

          <div
            className={`rounded-xl border p-4 ${
              !isTie && !isYouWinner
                ? 'border-amber-400/70 bg-amber-400/10'
                : 'border-slate-700 bg-[#0E1629]'
            }`}
          >
            <img
              src={oppAvatar}
              alt={oppName}
              referrerPolicy="no-referrer"
              className="mx-auto h-28 w-[84px] rounded-xl object-cover object-top"
            />
            <div className="mt-2 font-bold text-white">{oppName}</div>
            <div className="mt-1 font-mono-num text-xl font-black text-sky-300">
              {oppScore.toLocaleString()} 分
            </div>
            <div className="text-xs text-slate-400">最高 {oppMaxStreak} 連對</div>
            <div className="mt-1 font-mono-num text-sm font-bold text-amber-400">
              餘額 ${oppCash.toLocaleString()}
            </div>
          </div>
        </div>

        <div className="mt-6 flex flex-col gap-3 sm:flex-row">
          <button
            type="button"
            disabled={!canRematch}
            onClick={onRematch}
            className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-amber-400 px-5 py-3 text-sm font-black text-slate-950 transition-colors hover:bg-amber-300 disabled:cursor-not-allowed disabled:bg-slate-700 disabled:text-slate-400"
          >
            <RotateCcw className="h-4 w-4" />
            <span>{canRematch ? '再戰一局' : rematchDisabledReason || '資金不足，無法再戰'}</span>
          </button>
          <button
            type="button"
            onClick={onBackToLobby}
            className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-800 px-5 py-3 text-sm font-bold text-slate-200 transition-colors hover:bg-slate-700"
          >
            <Home className="h-4 w-4" />
            <span>返回大廳</span>
          </button>
        </div>
      </div>
    </div>
  );
};
