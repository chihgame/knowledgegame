import React, { useEffect, useState, useCallback, useRef } from 'react';
import { RotateCcw, Home, Hand } from 'lucide-react';
import { GAME_CONFIG, type SettlementDetail } from '../shared/gameData';
import { CHALLENGER_PUNISH_REAR } from '../clientAssets';
import { soundFX } from '../utils/sound';

interface PunishmentStageProps {
  isYouPunisher: boolean;
  punisherName: string;
  victimName: string;
  victimAvatar: string;
  punisherAvatar: string;
  victimAvatarClass?: string;
  punisherAvatarClass?: string;
  rearSceneImage?: string;
  rearSceneClass?: string;
  buttockTarget?: { cx: number; cy: number };
  hits: number;
  maxHits: number;
  punishLog: string[];
  settlementDetail: SettlementDetail | null;
  isBossMode: boolean;
  bossPunishLine?: string;
  bossBankruptLine?: string;
  victimSpeechLine?: string;
  opponentLaughLine?: string;
  presetDescriptions?: string[];
  onStrike: (description?: string) => void;
  onClaimRescue: () => void;
  onRematch: () => void;
  onBackToLobby: () => void;
  canRematch: boolean;
}

const PRESET_DESCRIPTIONS = [
  '手掌高高舉起，「啪！」一聲清脆打在屁股上！',
  '使出一記紮實的掌擊，打得對方臉紅求饒！',
  '掌風俐落揮下，提醒對方下次記得維持連對！',
  '連續拍打節奏不停，全場都在見證這場教訓！',
];

// Offsets relative to the target character's buttocks center (cx, cy) in 300x400 overlay
const HANDPRINT_OFFSETS = [
  { dx: -26, dy: 3, rot: -14 },
  { dx: 22, dy: -8, rot: 10 },
  { dx: -12, dy: 16, rot: -5 },
  { dx: 16, dy: 6, rot: 14 },
  { dx: 0, dy: -10, rot: -2 },
  { dx: -20, dy: -12, rot: -18 },
  { dx: 26, dy: 14, rot: 16 },
  { dx: 2, dy: 12, rot: 4 },
];

export const PunishmentStage: React.FC<PunishmentStageProps> = ({
  isYouPunisher,
  punisherName,
  victimName,
  victimAvatar,
  punisherAvatar,
  victimAvatarClass = 'object-top',
  punisherAvatarClass = 'object-top',
  rearSceneImage = CHALLENGER_PUNISH_REAR.image,
  rearSceneClass = 'object-center',
  buttockTarget = { cx: CHALLENGER_PUNISH_REAR.cx, cy: CHALLENGER_PUNISH_REAR.cy },
  hits,
  maxHits,
  punishLog,
  settlementDetail,
  isBossMode,
  bossPunishLine,
  bossBankruptLine,
  victimSpeechLine,
  opponentLaughLine,
  presetDescriptions,
  onStrike,
  onClaimRescue,
  onRematch,
  onBackToLobby,
  canRematch,
}) => {
  const activePresets =
    presetDescriptions && presetDescriptions.length > 0
      ? presetDescriptions
      : PRESET_DESCRIPTIONS;
  const [shaking, setShaking] = useState(false);
  const [impactVisible, setImpactVisible] = useState(false);
  const [customDescription, setCustomDescription] = useState<string>('');
  const [transientPrints, setTransientPrints] = useState<
    { id: number; x: number; y: number; rot: number; fading: boolean }[]
  >([]);
  const prevHitsRef = useRef<number>(hits);
  const printTimeoutsRef = useRef<ReturnType<typeof setTimeout>[]>([]);

  const onStrikeRef = useRef(onStrike);
  onStrikeRef.current = onStrike;

  useEffect(() => {
    return () => {
      for (const t of printTimeoutsRef.current) clearTimeout(t);
      printTimeoutsRef.current = [];
    };
  }, []);

  const triggerHitVisual = useCallback(() => {
    setShaking(true);
    setImpactVisible(true);
    soundFX.playSlap();
    const t1 = setTimeout(() => setShaking(false), 260);
    const t2 = setTimeout(() => setImpactVisible(false), 450);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, []);

  useEffect(() => {
    if (hits === 0) {
      prevHitsRef.current = 0;
      setTransientPrints([]);
      return;
    }
    if (hits > prevHitsRef.current) {
      const off = HANDPRINT_OFFSETS[(hits - 1) % HANDPRINT_OFFSETS.length];
      const newId = hits;
      const newPrint = {
        id: newId,
        x: buttockTarget.cx + off.dx,
        y: buttockTarget.cy + off.dy,
        rot: off.rot,
        fading: false,
      };
      setTransientPrints((prev) => [...prev, newPrint]);

      const fadeTimer = setTimeout(() => {
        setTransientPrints((prev) =>
          prev.map((p) => (p.id === newId ? { ...p, fading: true } : p)),
        );
      }, 150);
      const removeTimer = setTimeout(() => {
        setTransientPrints((prev) => prev.filter((p) => p.id !== newId));
      }, 1050);
      printTimeoutsRef.current.push(fadeTimer, removeTimer);
    }
    prevHitsRef.current = hits;
    if (hits > 0) {
      return triggerHitVisual();
    }
  }, [hits, buttockTarget.cx, buttockTarget.cy, triggerHitVisual]);

  useEffect(() => {
    if (!isBossMode || isYouPunisher || hits >= maxHits) return;
    const timer = setTimeout(() => {
      const autoLine = activePresets[hits % activePresets.length];
      onStrikeRef.current(autoLine);
    }, hits === 0 ? 750 : 720);
    return () => clearTimeout(timer);
  }, [isBossMode, isYouPunisher, hits, maxHits, activePresets]);

  useEffect(() => {
    if (!isYouPunisher) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
      if (e.code === 'Space') {
        e.preventDefault();
        onStrikeRef.current(customDescription.trim() || undefined);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isYouPunisher, customDescription]);

  const completed = hits >= maxHits;
  const progressPct = Math.min(100, Math.round((hits / maxHits) * 100));
  const latestLog = punishLog.length > 0 ? punishLog[punishLog.length - 1] : null;
  const targetCx = buttockTarget.cx;
  const targetCy = buttockTarget.cy;

  return (
    <div className={`mx-auto max-w-6xl px-4 py-6 ${shaking ? 'animate-comic-shake' : ''}`}>
      <div className="overflow-hidden rounded-2xl border border-rose-500/35 bg-[#162038] shadow-2xl">
        {/* Dramatic Top Banner */}
        <div className="border-b border-rose-500/20 bg-gradient-to-r from-rose-950/90 via-rose-900/70 to-amber-950/80 px-6 py-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-xs font-semibold tracking-wider text-rose-300">
                {settlementDetail?.isUltimateDefeat
                  ? '隱藏條件達成 · 終極完敗打屁股實況'
                  : '破產終極懲罰 · 打屁股實況'}
              </p>
              <h2 className="mt-1 text-2xl font-black text-white sm:text-3xl">
                {isYouPunisher
                  ? `${victimName} ${settlementDetail?.isUltimateDefeat ? '遭遇終極完敗' : '破產了'}！準備執行打屁股！`
                  : `${settlementDetail?.isUltimateDefeat ? '終極完敗觸發' : '你破產了'}！正在接受 ${punisherName} 的打屁股懲罰`}
              </h2>
              {settlementDetail?.isUltimateDefeat && (
                <p className="mt-1 text-xs font-bold text-amber-300">
                  {settlementDetail.ultimateReason === 'CORRECT_DIFF'
                    ? `雙方答對題數相差 ${settlementDetail.correctDiff ?? 3} 題，壓制條件成立：直接破產歸零，並加重打屁股至 ${maxHits} 下！`
                    : `勝方達成 5 連對且使對手結算破產：強制破產歸零，並加重打屁股至 ${maxHits} 下！`}
                </p>
              )}
              {settlementDetail && (
                <p className="mt-1 text-xs text-rose-200/90">
                  分差 {settlementDetail.scoreDiff.toLocaleString()} 分 × 最高{' '}
                  {settlementDetail.winnerMaxStreak} 連對加成（×{settlementDetail.streakMultiplier}
                  ）＝ 賠款 ${settlementDetail.totalFine.toLocaleString()}，資產歸零！
                </p>
              )}
            </div>
            <div className="text-right">
              <div className="font-mono-num text-2xl font-black text-amber-400">
                {hits} / {maxHits} 掌
              </div>
              <p className="text-xs text-slate-300">懲罰進度 {progressPct}%</p>
            </div>
          </div>

          <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-slate-900/80">
            <div
              className="h-full bg-gradient-to-r from-amber-400 to-rose-500 transition-all duration-200"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>

        {/* Main Punishment Layout */}
        <div className="grid gap-6 p-6 lg:grid-cols-12 lg:items-start">
          {/* Left: Enlarged Awkward-Smile Victim Portrait Spotlight */}
          <div className="flex flex-col items-center rounded-xl border border-rose-500/35 bg-[#0E1629] p-4 lg:col-span-4">
            <div className="mb-2 flex w-full items-center justify-between text-xs">
              <span className="font-bold text-rose-400">
                {isYouPunisher ? '破產對手特寫' : '破產主角特寫'}
              </span>
              <span className="font-bold text-white">{victimName}</span>
            </div>

            <div className="relative w-full max-w-[270px] overflow-hidden rounded-xl ring-2 ring-rose-500/80 shadow-xl">
              <img
                src={victimAvatar}
                alt={victimName}
                referrerPolicy="no-referrer"
                className={`aspect-[3/4] w-full object-cover transition-transform duration-150 ${victimAvatarClass} ${
                  impactVisible ? 'scale-[1.03] brightness-95' : ''
                }`}
              />
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/40 to-transparent p-3 text-left">
                <div className="text-xs font-semibold text-rose-300">
                  {isYouPunisher ? '尷尬苦笑・接受懲罰中' : '尷尬苦笑・資產歸零受罰中'}
                </div>
                <div className="text-base font-black text-white">{victimName}</div>
              </div>
            </div>

            {!isYouPunisher ? (
              <div className="mt-3 w-full rounded-xl border border-rose-400/50 bg-rose-950/55 px-3.5 py-3 text-left shadow-inner">
                <div className="mb-1 flex items-center justify-between text-[11px] font-black text-rose-300">
                  <span>{victimName} 的台詞</span>
                  <span>破產挨打中</span>
                </div>
                <p className="text-sm font-bold leading-relaxed text-rose-100">
                  {victimSpeechLine || '「嗚⋯⋯怎麼會被打敗到破產⋯⋯好丟臉啊⋯⋯」'}
                </p>
              </div>
            ) : (
              <div className="mt-4 flex w-full items-center gap-3 rounded-lg border border-slate-700/70 bg-slate-900/80 p-2.5">
                <img
                  src={punisherAvatar}
                  alt={punisherName}
                  referrerPolicy="no-referrer"
                  className={`h-14 w-11 shrink-0 rounded-md object-cover ring-1 ring-amber-400/70 ${punisherAvatarClass}`}
                />
                <div className="min-w-0 text-left">
                  <div className="text-[11px] font-semibold text-amber-300">執行打屁股</div>
                  <div className="truncate text-sm font-black text-white">{punisherName}</div>
                </div>
              </div>
            )}
          </div>

          {/* Center: Character-Specific Generated Rear Scene with Hand Slap Directly on Buttocks */}
          <div className="flex flex-col items-center rounded-xl border border-slate-700/60 bg-[#0E1629] p-4 lg:col-span-4">
            <div className="relative w-full max-w-[270px] overflow-hidden rounded-xl border border-slate-700/80 bg-[#0B1221] shadow-xl">
              <img
                src={rearSceneImage || CHALLENGER_PUNISH_REAR.image}
                alt={`${victimName}懲罰背影實況`}
                referrerPolicy="no-referrer"
                className={`aspect-[3/4] w-full object-cover transition-transform duration-150 ${rearSceneClass} ${
                  impactVisible ? 'scale-[1.03]' : ''
                }`}
              />
              <svg
                viewBox="0 0 300 400"
                className="pointer-events-none absolute inset-0 h-full w-full"
                aria-label="打屁股特效疊層"
              >
                {/* Persistent Red Blush Tint on Buttocks as Hits Accumulate */}
                {hits > 0 && (
                  <g>
                    <ellipse
                      cx={targetCx}
                      cy={targetCy}
                      rx="56"
                      ry="34"
                      fill="#FB7185"
                      opacity={Math.min(0.42, 0.12 + hits * 0.06)}
                      className="transition-opacity duration-500"
                    />
                    <ellipse
                      cx={targetCx}
                      cy={targetCy}
                      rx="38"
                      ry="22"
                      fill="#F43F5E"
                      opacity={Math.min(0.38, 0.08 + hits * 0.055)}
                      className="transition-opacity duration-500"
                    />
                  </g>
                )}

                {/* Transient Open-Hand Palm Marks That Smoothly Fade Out After Each Slap */}
                {transientPrints.map((p) => (
                  <g
                    key={p.id}
                    transform={`translate(${p.x}, ${p.y}) rotate(${p.rot})`}
                    opacity={p.fading ? 0 : 0.92}
                    fill="#F43F5E"
                    stroke="#FFF1F2"
                    strokeWidth="0.9"
                    className="transition-opacity duration-700 ease-out"
                  >
                    <ellipse cx="0" cy="4" rx="10" ry="11" />
                    <rect x="-10.5" y="-14" width="3.8" height="12" rx="1.9" />
                    <rect x="-4.8" y="-17" width="3.8" height="14" rx="1.9" />
                    <rect x="0.8" y="-16" width="3.8" height="13.5" rx="1.9" />
                    <rect x="6.2" y="-12.5" width="3.5" height="11" rx="1.75" />
                    <rect
                      x="-15.5"
                      y="-3"
                      width="3.6"
                      height="10"
                      rx="1.8"
                      transform="rotate(-32 -15.5 -3)"
                    />
                  </g>
                ))}

                {/* Swinging Bare Hand Striking Directly onto Target Buttocks (targetCx, targetCy) */}
                <g
                  style={{
                    transformOrigin: '24px 290px',
                    transform: impactVisible
                      ? `translate(${targetCx - 58}px, ${targetCy - 289}px) rotate(10deg) scale(1.06)`
                      : `translate(-20px, ${targetCy - 331}px) rotate(-32deg) scale(0.95)`,
                    transition: 'transform 110ms cubic-bezier(0.16, 1, 0.3, 1)',
                  }}
                >
                  <rect x="-24" y="278" width="52" height="18" rx="9" fill="#FCD34D" stroke="#0F172A" strokeWidth="2.4" />
                  <ellipse cx="38" cy="287" rx="16" ry="15" fill="#FDE68A" stroke="#0F172A" strokeWidth="2.4" />
                  <rect x="46" y="270" width="22" height="6.5" rx="3.2" fill="#FDE68A" stroke="#0F172A" strokeWidth="1.8" />
                  <rect x="50" y="278" width="24" height="6.5" rx="3.2" fill="#FDE68A" stroke="#0F172A" strokeWidth="1.8" />
                  <rect x="50" y="286" width="23" height="6.5" rx="3.2" fill="#FDE68A" stroke="#0F172A" strokeWidth="1.8" />
                  <rect x="45" y="294" width="19" height="6" rx="3" fill="#FDE68A" stroke="#0F172A" strokeWidth="1.8" />
                  <rect x="30" y="264" width="6.5" height="15" rx="3.2" transform="rotate(-28 30 264)" fill="#FDE68A" stroke="#0F172A" strokeWidth="1.8" />
                </g>

                {/* Impact Shockwave & Comic Burst Centered Directly on Target Buttocks */}
                {impactVisible && (
                  <g transform={`translate(${targetCx}, ${targetCy})`}>
                    <circle
                      cx="0"
                      cy="0"
                      r="36"
                      fill="none"
                      stroke="#FACC15"
                      strokeWidth="4.5"
                      strokeDasharray="8 5"
                    />
                    <polygon
                      points="0,-48 11,-24 37,-32 21,-8 45,8 17,12 19,38 -1,20 -25,30 -17,4 -39,-10 -13,-20"
                      fill="#FACC15"
                      stroke="#DC2626"
                      strokeWidth="3.5"
                    />
                    <text
                      x="1"
                      y="8"
                      textAnchor="middle"
                      fill="#991B1B"
                      fontSize="24"
                      fontWeight="900"
                    >
                      啪！
                    </text>
                  </g>
                )}
              </svg>
            </div>

            <div className="mt-3 min-h-[48px] w-full rounded-lg border border-slate-700/70 bg-slate-900/90 px-4 py-2.5 text-center text-sm font-medium text-amber-200">
              {latestLog ||
                (isYouPunisher
                  ? bossBankruptLine || '「嗚⋯⋯不要打太用力，我下次會看清楚題目！」'
                  : bossPunishLine || '「破產了就要乖乖接受這五掌！」')}
            </div>

            {punishLog.length > 0 && (
              <div className="mt-3 w-full rounded-xl border border-slate-800 bg-[#0A101F] p-3">
                <div className="mb-1.5 text-xs font-bold text-slate-400">懲罰文字實況紀錄</div>
                <ul className="max-h-32 space-y-1 overflow-y-auto text-xs text-slate-200">
                  {punishLog.map((entry, idx) => (
                    <li key={idx} className="leading-relaxed">
                      {entry}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          {/* Right: Bare-Hand Action, Text Description Input & Settlement */}
          <div className="flex flex-col justify-between gap-5 lg:col-span-4">
            {isYouPunisher ? (
              <div className="space-y-4">
                <div>
                  <label
                    htmlFor="punish-desc-input"
                    className="block text-sm font-bold text-slate-200"
                  >
                    自訂打屁股與嘲諷評語（選填）
                  </label>
                  <p className="mt-0.5 text-xs text-slate-400">
                    輸入想留下的嘲諷或動作描寫，每拍一下都會即時顯示；留空會自動生成該關主道地評語並保存至戰績。
                  </p>
                  <input
                    id="punish-desc-input"
                    type="text"
                    maxLength={60}
                    placeholder="例如：這巴掌教會你連對不能斷！"
                    value={customDescription}
                    onChange={(e) => setCustomDescription(e.target.value)}
                    className="mt-2 w-full rounded-xl border border-slate-700 bg-[#0E1629] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
                  />

                  <div className="mt-2.5 grid grid-cols-1 gap-1.5">
                    {activePresets.map((preset, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => setCustomDescription(preset)}
                        className="truncate rounded-lg border border-slate-700/80 bg-slate-800/60 px-3 py-1.5 text-left text-xs text-slate-300 transition-colors hover:border-amber-400/60 hover:text-amber-200"
                      >
                        {preset}
                      </button>
                    ))}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onStrikeRef.current(customDescription.trim() || undefined)}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-rose-500 to-amber-500 px-6 py-4 text-lg font-black text-slate-950 shadow-lg transition-transform active:scale-95 hover:brightness-110"
                >
                  <Hand className="h-5 w-5" />
                  <span>打屁股！（點擊或空白鍵）</span>
                </button>
                <p className="text-center text-xs text-slate-400">
                  至少拍滿 {maxHits} 掌完成處決，也可以繼續連擊！
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="rounded-xl border border-amber-400/45 bg-[#0E1629] p-4 shadow-lg">
                  <div className="mb-2 flex items-center justify-between text-xs">
                    <span className="font-black text-amber-300">對手嘻笑畫面</span>
                    <span className="rounded bg-amber-400/20 px-2 py-0.5 text-[11px] font-black text-amber-200">
                      嘻嘻♪ 得意嘲笑中
                    </span>
                  </div>
                  <div className="relative mx-auto w-full max-w-[220px] overflow-hidden rounded-xl ring-2 ring-amber-400/75 shadow-xl">
                    <img
                      src={punisherAvatar}
                      alt={`${punisherName}嘻笑畫面`}
                      referrerPolicy="no-referrer"
                      className={`aspect-[3/4] w-full object-cover transition-transform duration-150 ${punisherAvatarClass} ${
                        impactVisible ? 'scale-[1.05] brightness-105' : ''
                      }`}
                    />
                    <div className="pointer-events-none absolute right-2 top-2 rounded-lg bg-amber-400/95 px-2 py-0.5 text-xs font-black text-slate-950 shadow">
                      {impactVisible ? '哈哈！啪♪' : '嘻嘻～♪'}
                    </div>
                    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/45 to-transparent p-2.5 text-left">
                      <div className="text-[11px] font-semibold text-amber-300">
                        執行打屁股・勝者視角
                      </div>
                      <div className="text-sm font-black text-white">{punisherName}</div>
                    </div>
                  </div>
                  <div className="mt-3 rounded-lg border border-amber-400/30 bg-amber-950/30 px-3 py-2 text-xs font-medium leading-relaxed text-amber-100">
                    {opponentLaughLine || bossPunishLine || '「破產了就要乖乖接受這幾掌喔～」'}
                  </div>
                </div>

                <div className="rounded-xl border border-rose-500/30 bg-rose-950/30 p-4 text-sm text-rose-200">
                  <p className="font-bold text-rose-100">已宣告破產，乖乖接受打屁股懲罰中</p>
                  <p className="mt-1 text-xs text-rose-200/80">
                    {completed
                      ? '已老實接受破產打屁股懲罰！點擊下方領取重振資金再戰。'
                      : isBossMode
                        ? `${punisherName} 正在揮手執行打屁股懲罰中，請稍候⋯⋯`
                        : '等待獲勝對手輸入描述並點擊打屁股中⋯⋯'}
                  </p>
                </div>
              </div>
            )}

            <div className="space-y-2.5 border-t border-slate-700/70 pt-4">
              {!isYouPunisher && (
                <button
                  type="button"
                  disabled={isBossMode && !completed}
                  onClick={onClaimRescue}
                  className="w-full rounded-xl bg-emerald-500 px-5 py-3 text-sm font-black text-slate-950 transition-colors hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-45"
                >
                  {isBossMode && !completed
                    ? `挨打中 (${hits}/${maxHits})...`
                    : `乖乖接受破產被打屁股・領取 $${GAME_CONFIG.RESCUE_CASH.toLocaleString()} 重振資金`}
                </button>
              )}

              {canRematch && (isYouPunisher ? completed : true) && (
                <button
                  type="button"
                  onClick={onRematch}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-amber-400 px-5 py-3 text-sm font-black text-slate-950 transition-colors hover:bg-amber-300"
                >
                  <RotateCcw className="h-4 w-4" />
                  <span>再戰一局</span>
                </button>
              )}

              {!canRematch && completed && (
                <p className="rounded-lg border border-slate-700/70 bg-slate-900/70 px-3 py-2 text-center text-xs text-slate-400">
                  {isYouPunisher
                    ? '對手已破產或目前資金不足此場押注，請返回大廳。'
                    : '目前現金不足此場押注，可領取重振資金或返回大廳挑戰其他關卡。'}
                </p>
              )}

              <button
                type="button"
                onClick={onBackToLobby}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-800/80 px-5 py-2.5 text-sm font-bold text-slate-200 transition-colors hover:bg-slate-700"
              >
                <Home className="h-4 w-4" />
                <span>返回遊戲大廳</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
