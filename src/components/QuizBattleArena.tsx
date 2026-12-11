import React, { useEffect } from 'react';
import { Check, X, LogOut, Flame } from 'lucide-react';
import {
  GAME_CONFIG,
  calculateSettlementFine,
  getQuestionBonusMultiplier,
  getStreakMultiplier,
  type TriviaCategory,
} from '../shared/gameData';

export interface ArenaFighter {
  id: string;
  name: string;
  subtitle: string;
  avatar: string;
  cash: number;
  maxCashReference: number;
  score: number;
  correctCount?: number;
  streak: number;
  maxStreak: number;
  answeredIndex: number | null;
  lastScoreDelta: number;
  abilityName?: string;
  abilityShort?: string;
  defenseReductionRatio?: number;
  lastAbilityTags?: string[];
}

interface QuizBattleArenaProps {
  modeLabel: string;
  pot: number;
  phase: 'COUNTDOWN' | 'QUESTION' | 'REVEAL';
  questionIndex: number;
  totalQuestions: number;
  remainingMs: number;
  questionDurationMs: number;
  question: {
    category: TriviaCategory;
    question: string;
    options: [string, string, string, string];
  } | null;
  revealData: {
    correctIndex: number;
    explanation: string;
  } | null;
  you: ArenaFighter;
  opponent: ArenaFighter;
  onSelectAnswer: (index: number) => void;
  onForfeit: () => void;
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D'] as const;

export const QuizBattleArena: React.FC<QuizBattleArenaProps> = ({
  modeLabel,
  pot,
  phase,
  questionIndex,
  totalQuestions,
  remainingMs,
  questionDurationMs,
  question,
  revealData,
  you,
  opponent,
  onSelectAnswer,
  onForfeit,
}) => {
  const maxSec = Math.max(1, Math.round(questionDurationMs / 1000));
  const secondsLeft = Math.max(0, Math.min(maxSec, Math.ceil(remainingMs / 1000)));
  const timerProgress = Math.max(0, Math.min(1, remainingMs / questionDurationMs));
  const circumference = 2 * Math.PI * 30;
  const dashOffset = circumference * (1 - timerProgress);
  const questionBonusMultiplier = getQuestionBonusMultiplier(questionIndex, totalQuestions);
  const isFinalQuestion = questionBonusMultiplier > 1;

  // Live projected settlement calculation based on current leader, score gap, and max streak
  const leader = you.score >= opponent.score ? you : opponent;
  const trailer = you.score >= opponent.score ? opponent : you;
  const projected = calculateSettlementFine(leader.score, trailer.score, leader.maxStreak, {
    winnerCorrectCount: leader.correctCount,
    loserCorrectCount: trailer.correctCount,
    loserCashBeforeFine: trailer.cash,
    loserFineReductionRatio: trailer.defenseReductionRatio,
  });
  const projectedBankrupt =
    (leader.score !== trailer.score && trailer.cash - projected.totalFine <= 0) ||
    Boolean(projected.isUltimateDefeat);

  useEffect(() => {
    if (phase !== 'QUESTION' || you.answeredIndex !== null) return;
    const handleKey = (e: KeyboardEvent) => {
      const key = e.key.toUpperCase();
      if (key === '1' || key === 'A') onSelectAnswer(0);
      if (key === '2' || key === 'B') onSelectAnswer(1);
      if (key === '3' || key === 'C') onSelectAnswer(2);
      if (key === '4' || key === 'D') onSelectAnswer(3);
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [phase, you.answeredIndex, onSelectAnswer]);

  const renderFighterCard = (fighter: ArenaFighter, isYou: boolean) => {
    const streakMult = getStreakMultiplier(fighter.streak);
    const isTrailingDanger =
      leader.id !== fighter.id && projectedBankrupt;
    const cashRatio = Math.max(0, Math.min(100, (fighter.cash / fighter.maxCashReference) * 100));

    return (
      <div
        className={`flex flex-1 items-center gap-3 rounded-xl border px-4 py-3 transition-colors ${
          isTrailingDanger
            ? 'border-rose-500/80 bg-rose-950/35'
            : 'border-slate-700/70 bg-[#162038]'
        } ${isYou ? '' : 'flex-row-reverse text-right'}`}
      >
        <div className="relative shrink-0">
          <img
            src={fighter.avatar}
            alt={fighter.name}
            referrerPolicy="no-referrer"
            className={`h-24 w-[72px] rounded-xl object-cover object-top ring-2 ${
              isTrailingDanger ? 'ring-rose-500' : isYou ? 'ring-amber-400' : 'ring-sky-400'
            }`}
          />
          {phase === 'QUESTION' && fighter.answeredIndex !== null && (
            <span className="absolute -bottom-1 -right-1 rounded bg-emerald-500 px-1.5 py-0.5 text-[10px] font-black text-slate-950">
              已鎖定
            </span>
          )}
        </div>

        <div className="min-w-0 flex-1">
          <div className={`flex items-baseline gap-2 ${isYou ? '' : 'flex-row-reverse'}`}>
            <span className="truncate text-sm font-black text-white">{fighter.name}</span>
            <span className="truncate text-xs text-slate-400">{fighter.subtitle}</span>
          </div>

          <div className={`mt-1 flex items-baseline gap-3 ${isYou ? '' : 'flex-row-reverse'}`}>
            <span className="font-mono-num text-lg font-black text-amber-400">
              ${fighter.cash.toLocaleString()}
            </span>
            <span className="font-mono-num text-sm font-black text-sky-300">
              {fighter.score.toLocaleString()} 分
            </span>
          </div>

          {/* Streak & Cash Bar */}
          <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-900">
            <div
              className={`h-full transition-all duration-300 ${
                isTrailingDanger ? 'bg-rose-500' : 'bg-emerald-400'
              }`}
              style={{ width: `${cashRatio}%` }}
            />
          </div>

          <div
            className={`mt-1 flex items-center gap-2 text-xs ${
              isYou ? '' : 'flex-row-reverse'
            }`}
          >
            <span className="font-mono-num font-bold text-slate-300">
              答對 {fighter.correctCount ?? 0} 題
            </span>
            <span className="inline-flex items-center gap-1 font-bold text-amber-300">
              <Flame className="h-3 w-3" />
              {fighter.streak > 0
                ? `${fighter.streak} 連對 (×${streakMult})`
                : `最高 ${fighter.maxStreak} 連對`}
            </span>
            {phase === 'REVEAL' && fighter.lastScoreDelta > 0 && (
              <span className="font-mono-num font-bold text-emerald-400">
                +{fighter.lastScoreDelta} 分
                {fighter.lastAbilityTags && fighter.lastAbilityTags.length > 0 && (
                  <span className="ml-1 text-[11px] font-semibold text-amber-300">
                    （{fighter.lastAbilityTags.join('、')}）
                  </span>
                )}
              </span>
            )}
          </div>
          {fighter.abilityName && fighter.abilityShort && (
            <div
              className={`mt-1 truncate text-[11px] text-slate-400 ${
                isYou ? '' : 'text-right'
              }`}
            >
              <span className="font-bold text-sky-300">{fighter.abilityName}</span>
              <span aria-hidden="true"> · </span>
              <span>{fighter.abilityShort}</span>
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="mx-auto max-w-4xl px-4 py-5">
      {/* Top Action Strip */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
        <div className="flex flex-wrap items-center gap-2">
          <span>{modeLabel}</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono-num font-bold text-amber-400">獎金池 ${pot.toLocaleString()}</span>
          {leader.score !== trailer.score && (
            <>
              <span aria-hidden="true">·</span>
              <span className={projectedBankrupt ? 'font-bold text-rose-400' : 'text-slate-300'}>
                目前分差 {projected.scoreDiff} 分 × {projected.streakMultiplier} 連對加成
                {projected.fineReductionRatio ? ` × 防禦減傷 ${Math.round(projected.fineReductionRatio * 100)}%` : ''} ＝ 預估結算罰款 ${projected.totalFine.toLocaleString()}
                {projected.isUltimateDefeat
                  ? `（${trailer.name} 達強制破產條件，將直接破產！）`
                  : projectedBankrupt
                    ? `（${trailer.name} 達破產線！）`
                    : ''}
              </span>
            </>
          )}
        </div>
      </div>

      {/* Classic 知識王 VS Header */}
      <div className="flex flex-col items-stretch gap-3 md:flex-row md:items-center">
        {renderFighterCard(you, true)}

        <div className="flex shrink-0 flex-col items-center justify-center px-2">
          <div className="relative flex h-20 w-20 items-center justify-center">
            <svg className="h-20 w-20 -rotate-90" viewBox="0 0 72 72">
              <circle cx="36" cy="36" r="30" fill="#0F172A" stroke="#1E293B" strokeWidth="5" />
              <circle
                cx="36"
                cy="36"
                r="30"
                fill="none"
                stroke={secondsLeft <= 2 ? '#EF4444' : '#F59E0B'}
                strokeWidth="5"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={phase === 'COUNTDOWN' ? 0 : dashOffset}
                className="transition-[stroke-dashoffset] duration-100"
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span
                className={`font-mono-num text-2xl font-black leading-none ${
                  secondsLeft <= 2 && phase === 'QUESTION' ? 'text-rose-400' : 'text-white'
                }`}
              >
                {phase === 'COUNTDOWN' ? '準備' : secondsLeft}
              </span>
              <span className="mt-0.5 font-mono-num text-[10px] font-bold text-slate-400">
                Q{questionIndex + 1}/{totalQuestions}
              </span>
            </div>
          </div>
          {isFinalQuestion && (phase === 'QUESTION' || phase === 'REVEAL') && (
            <span className="mt-1.5 inline-flex items-center gap-1 rounded bg-gradient-to-r from-amber-500 to-rose-500 px-2 py-0.5 text-[11px] font-black tracking-wide text-slate-950 shadow-lg animate-pulse">
              分數兩倍 ×2
            </span>
          )}
        </div>

        {renderFighterCard(opponent, false)}
      </div>

      {/* Countdown Intro State */}
      {phase === 'COUNTDOWN' && (
        <div className="mt-6 rounded-2xl border border-amber-400/30 bg-[#162038] p-10 text-center shadow-xl">
          <p className="text-sm font-semibold text-amber-300">
            連對 Combo × 最後一題分數兩倍 × 分數差距破產機制啟動
          </p>
          <h2 className="mt-2 text-3xl font-black text-white">對戰即將開始！</h2>
          <p className="mt-3 text-sm text-slate-300">
            每題限時 {GAME_CONFIG.QUESTION_TIME_MS / 1000} 秒，答錯單題不扣錢，但會中斷連對；第 {totalQuestions} 題（最後一題）分數兩倍，結束依「分差 × 最高連對加成」一次結算，歸零即刻打屁股！
          </p>
        </div>
      )}

      {/* Question & Options Stage */}
      {(phase === 'QUESTION' || phase === 'REVEAL') && question && (
        <div className="mt-5 space-y-4">
          {isFinalQuestion && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-400/70 bg-gradient-to-r from-amber-500/20 via-rose-500/20 to-amber-500/20 px-4 py-2.5 text-sm font-black text-amber-200 shadow-lg">
              <span className="inline-flex items-center gap-2">
                <Flame className="h-4 w-4 text-amber-400" />
                <span>最後一題・分數兩倍！</span>
              </span>
              <span className="text-xs font-bold text-amber-300">
                本題答對基礎與連對積分全面 ×2 倍計算
              </span>
            </div>
          )}
          <div
            className={`rounded-2xl bg-white p-6 text-slate-950 shadow-2xl sm:p-8 ${
              isFinalQuestion ? 'ring-2 ring-amber-400' : ''
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-slate-500">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-bold text-indigo-700">{question.category}</span>
                <span aria-hidden="true">·</span>
                <span>第 {questionIndex + 1} / {totalQuestions} 題</span>
                <span aria-hidden="true">·</span>
                {isFinalQuestion ? (
                  <span className="rounded bg-rose-600 px-2 py-0.5 font-black text-white">
                    分數兩倍 ×2
                  </span>
                ) : (
                  <span>連續答對最高可享 2.5 倍積分</span>
                )}
              </div>
              {isFinalQuestion ? (
                <span className="font-bold text-rose-600">
                  {you.streak >= 1
                    ? `本題分數兩倍！答對將享 ${you.streak + 1} 連對 ×${getStreakMultiplier(you.streak + 1)} × 2`
                    : '最後一題答對即享分數兩倍（×2）！'}
                </span>
              ) : (
                you.streak >= 1 && (
                  <span className="font-bold text-amber-600">
                    下一題答對將達成 {you.streak + 1} 連對（×{getStreakMultiplier(you.streak + 1)}）
                  </span>
                )
              )}
            </div>

            <h3
              className="mt-3 text-xl font-black leading-snug text-slate-950 sm:text-2xl"
              style={{ textWrap: 'balance' }}
            >
              {question.question}
            </h3>

            {phase === 'REVEAL' && revealData && (
              <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700">
                <span className="font-bold text-slate-900">解析：</span>
                {revealData.explanation}
              </div>
            )}
          </div>

          {/* 4 Answer Buttons */}
          <div className="grid gap-3 sm:grid-cols-2">
            {question.options.map((optText, idx) => {
              const isYouPicked = you.answeredIndex === idx;
              const isOppPicked = phase === 'REVEAL' && opponent.answeredIndex === idx;
              const isCorrect = phase === 'REVEAL' && revealData?.correctIndex === idx;
              const isWrongPicked =
                phase === 'REVEAL' && isYouPicked && revealData?.correctIndex !== idx;

              let btnStyle =
                'border-slate-700/80 bg-[#162038] text-white hover:border-amber-400/70 hover:bg-[#1D2B4B]';
              if (phase === 'QUESTION' && isYouPicked) {
                btnStyle = 'border-amber-400 bg-amber-400/20 text-amber-200 ring-2 ring-amber-400/50';
              } else if (phase === 'REVEAL') {
                if (isCorrect) {
                  btnStyle = 'border-emerald-400 bg-emerald-500/20 text-emerald-100 ring-2 ring-emerald-400';
                } else if (isWrongPicked) {
                  btnStyle = 'border-rose-500 bg-rose-500/20 text-rose-100';
                } else {
                  btnStyle = 'border-slate-800 bg-[#11192E] text-slate-400 opacity-75';
                }
              }

              return (
                <button
                  key={idx}
                  type="button"
                  disabled={phase !== 'QUESTION' || you.answeredIndex !== null}
                  onClick={() => onSelectAnswer(idx)}
                  className={`group flex min-h-[72px] items-center justify-between gap-3 rounded-xl border px-4 py-3.5 text-left transition-all active:scale-[0.99] disabled:cursor-default ${btnStyle}`}
                >
                  <div className="flex items-center gap-3.5">
                    <span
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg font-mono-num text-sm font-black ${
                        isCorrect
                          ? 'bg-emerald-500 text-slate-950'
                          : isWrongPicked
                            ? 'bg-rose-500 text-white'
                            : isYouPicked
                              ? 'bg-amber-400 text-slate-950'
                              : 'bg-slate-800 text-slate-200 group-hover:bg-amber-400 group-hover:text-slate-950'
                      }`}
                    >
                      {OPTION_LETTERS[idx]}
                    </span>
                    <span className="text-base font-bold leading-snug">{optText}</span>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    {isYouPicked && (
                      <span className="rounded bg-amber-400 px-1.5 py-0.5 text-[11px] font-black text-slate-950">
                        你
                      </span>
                    )}
                    {isOppPicked && (
                      <span className="rounded bg-sky-400 px-1.5 py-0.5 text-[11px] font-black text-slate-950">
                        對手
                      </span>
                    )}
                    {phase === 'REVEAL' && isCorrect && (
                      <Check className="h-5 w-5 text-emerald-400" />
                    )}
                    {phase === 'REVEAL' && isWrongPicked && (
                      <X className="h-5 w-5 text-rose-400" />
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
