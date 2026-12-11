import { EXTRA_TRIVIA_QUESTIONS } from './extraTriviaQuestions.ts';
import { MORE_TRIVIA_QUESTIONS } from './moreTriviaQuestions.ts';

export type TriviaCategory =
  | '自然生態'
  | '宇宙天文'
  | '台灣美食'
  | '世界奇觀'
  | '生活妙招'
  | '音樂影視'
  | '科學奧秘'
  | '歷史秘辛'
  | '體育競技'
  | '財經邏輯';

export interface TriviaQuestion {
  id: string;
  category: TriviaCategory;
  question: string;
  options: [string, string, string, string];
  correctIndex: number;
  explanation: string;
}

export interface BossProfile {
  id: string;
  stageNumber: number;
  unlockRequirementBossId: string | null;
  name: string;
  title: string;
  city: string;
  entryFee: number;
  startingCash: number;
  accuracy: number;
  accuracyMin?: number;
  accuracyMax?: number;
  isRandomMirrorStage?: boolean;
  minReactionMs: number;
  maxReactionMs: number;
  catchphrase: string;
  punishLine: string;
  bankruptLine: string;
}

export interface BossRecordStats {
  wins: number;
  losses: number;
  spankedBoss: number;
  spankedByBoss: number;
  ultimateSpankedBoss?: number;
  ultimateSpankedByBoss?: number;
}

export interface SettlementDetail {
  scoreDiff: number;
  winnerMaxStreak: number;
  streakMultiplier: number;
  totalFine: number;
  rawFineBeforeDefense?: number;
  fineReductionRatio?: number;
  correctDiff?: number;
  isUltimateDefeat?: boolean;
  ultimateReason?: 'CORRECT_DIFF' | 'FIVE_STREAK_BANKRUPT';
}

export const GAME_CONFIG = {
  INITIAL_CASH: 500,
  RESCUE_CASH: 500,
  QUESTIONS_PER_MATCH: 5,
  QUESTION_TIME_MS: 8000,
  MAX_PUNISH_HITS: 5,
  ULTIMATE_DEFEAT_STREAK: 5,
  SPECIAL_CORRECT_DIFF_MIN: 3,
  SPECIAL_CORRECT_DIFF_MAX: 5,
  ULTIMATE_PUNISH_HITS: 8,
  STAKE_OPTIONS: [300, 600, 1000] as const,
};

export type ProtagonistPunishStatus = 'NORMAL' | 'PUNISHED' | 'ULTIMATE_PUNISHED';

export interface ProtagonistAbility {
  protagonistId: string;
  name: string;
  shortLabel: string;
  summary: string;
  specialtyCategories?: TriviaCategory[];
  specialtyScoreBonusRatio?: number;
  streakMinForBonus?: number;
  streakExtraBonusRatio?: number;
  fastAnswerRemainingRatio?: number;
  fastAnswerBonusRatio?: number;
  fineDefenseReductionRatio?: number;
}

export const PROTAGONIST_ABILITIES: Record<string, ProtagonistAbility> = {
  protag_1: {
    protagonistId: 'protag_1',
    name: '專科精通',
    shortLabel: '理史題 +6%',
    summary: '答對「科學奧秘 / 宇宙天文 / 歷史秘辛」分數 +6%',
    specialtyCategories: ['科學奧秘', '宇宙天文', '歷史秘辛'],
    specialtyScoreBonusRatio: 0.06,
  },
  protag_2: {
    protagonistId: 'protag_2',
    name: '海風守護',
    shortLabel: '防禦減傷 12% · 生活 +6%',
    summary: '戰敗結算賠款防禦減免 12%，答對「生活妙招 / 自然生態 / 台灣美食」分數 +6%',
    specialtyCategories: ['生活妙招', '自然生態', '台灣美食'],
    specialtyScoreBonusRatio: 0.06,
    fineDefenseReductionRatio: 0.12,
  },
  protag_3: {
    protagonistId: 'protag_3',
    name: '冷靜防禦',
    shortLabel: '防禦減傷 15% · 財經 +5%',
    summary: '戰敗結算賠款防禦減免 15%，答對「財經邏輯 / 科學奧秘」分數 +5%',
    specialtyCategories: ['財經邏輯', '科學奧秘'],
    specialtyScoreBonusRatio: 0.05,
    fineDefenseReductionRatio: 0.15,
  },
  protag_4: {
    protagonistId: 'protag_4',
    name: '陽光連擊',
    shortLabel: '2連對起 +6%',
    summary: '達成 2 連對起，每次答對得分額外 +6%',
    streakMinForBonus: 2,
    streakExtraBonusRatio: 0.06,
  },
  protag_5: {
    protagonistId: 'protag_5',
    name: '極速衝刺',
    shortLabel: '4秒內快答 +5% · 體育 +6%',
    summary: '剩餘時間 ≥ 50%（4 秒內搶答）額外 +5%，答對「體育競技 / 世界奇觀」分數再 +6%',
    specialtyCategories: ['體育競技', '世界奇觀'],
    specialtyScoreBonusRatio: 0.06,
    fastAnswerRemainingRatio: 0.5,
    fastAnswerBonusRatio: 0.05,
  },
  protag_6: {
    protagonistId: 'protag_6',
    name: '弓道沉穩',
    shortLabel: '防禦減傷 10% · 文藝 +6%',
    summary: '戰敗結算賠款防禦減免 10%，答對「歷史秘辛 / 世界奇觀 / 音樂影視」分數 +6%',
    specialtyCategories: ['歷史秘辛', '世界奇觀', '音樂影視'],
    specialtyScoreBonusRatio: 0.06,
    fineDefenseReductionRatio: 0.1,
  },
};

export function getProtagonistAbility(protagonistId?: string | null): ProtagonistAbility {
  if (protagonistId && PROTAGONIST_ABILITIES[protagonistId]) {
    return PROTAGONIST_ABILITIES[protagonistId];
  }
  return PROTAGONIST_ABILITIES.protag_1;
}

export function computeProtagonistQuestionScoreFactor(
  protagonistId: string | undefined,
  context: {
    category?: TriviaCategory;
    remainingMs: number;
    newStreak: number;
    questionMultiplier?: number;
  },
): { factor: number; triggeredTags: string[] } {
  const ability = getProtagonistAbility(protagonistId);
  let bonusSum = 0;
  const triggeredTags: string[] = [];

  if (
    context.category &&
    ability.specialtyCategories?.includes(context.category) &&
    ability.specialtyScoreBonusRatio &&
    ability.specialtyScoreBonusRatio > 0
  ) {
    bonusSum += ability.specialtyScoreBonusRatio;
    triggeredTags.push(`專長題 +${Math.round(ability.specialtyScoreBonusRatio * 100)}%`);
  }

  if (
    typeof ability.streakMinForBonus === 'number' &&
    context.newStreak >= ability.streakMinForBonus &&
    ability.streakExtraBonusRatio &&
    ability.streakExtraBonusRatio > 0
  ) {
    bonusSum += ability.streakExtraBonusRatio;
    triggeredTags.push(`連擊 +${Math.round(ability.streakExtraBonusRatio * 100)}%`);
  }

  if (
    typeof ability.fastAnswerRemainingRatio === 'number' &&
    context.remainingMs >= GAME_CONFIG.QUESTION_TIME_MS * ability.fastAnswerRemainingRatio &&
    ability.fastAnswerBonusRatio &&
    ability.fastAnswerBonusRatio > 0
  ) {
    bonusSum += ability.fastAnswerBonusRatio;
    triggeredTags.push(`極速 +${Math.round(ability.fastAnswerBonusRatio * 100)}%`);
  }

  return {
    factor: Number((1 + bonusSum).toFixed(4)),
    triggeredTags,
  };
}

export function getStreakMultiplier(streak: number): number {
  if (streak >= 5) return 2.5;
  if (streak === 4) return 2.0;
  if (streak === 3) return 1.6;
  if (streak === 2) return 1.3;
  return 1.0;
}

export function getQuestionBonusMultiplier(
  questionIndex: number,
  totalQuestions: number = GAME_CONFIG.QUESTIONS_PER_MATCH,
): number {
  if (totalQuestions <= 0) return 1;
  return questionIndex >= totalQuestions - 1 ? 2 : 1;
}

export function calculateQuestionScore(
  isCorrect: boolean,
  remainingMs: number,
  newStreak: number,
  questionMultiplier: number = 1,
  abilityFactor: number = 1,
): number {
  if (!isCorrect) return 0;
  const clamped = Math.max(0, Math.min(GAME_CONFIG.QUESTION_TIME_MS, remainingMs));
  const base = 100 + Math.round((clamped / GAME_CONFIG.QUESTION_TIME_MS) * 100);
  const safeAbilityFactor =
    Number.isFinite(abilityFactor) && abilityFactor > 0 ? abilityFactor : 1;
  return Math.round(base * getStreakMultiplier(newStreak) * questionMultiplier * safeAbilityFactor);
}

export function calculateSettlementFine(
  winnerScore: number,
  loserScore: number,
  winnerMaxStreak: number,
  options?: {
    winnerCorrectCount?: number;
    loserCorrectCount?: number;
    loserCashBeforeFine?: number;
    loserFineReductionRatio?: number;
  },
): SettlementDetail {
  const scoreDiff = Math.max(0, winnerScore - loserScore);
  const streakMultiplier = Number((1 + Math.max(0, winnerMaxStreak - 1) * 0.25).toFixed(2));
  const rawFine = Math.round(scoreDiff * 1.2 * streakMultiplier);
  const rawReduction = options?.loserFineReductionRatio ?? 0;
  const clampedReduction =
    Number.isFinite(rawReduction) && rawReduction > 0
      ? Math.min(0.85, Math.max(0, rawReduction))
      : 0;
  const totalFine =
    clampedReduction > 0
      ? Math.max(0, Math.round(rawFine * (1 - clampedReduction)))
      : rawFine;

  const hasCorrectCounts =
    typeof options?.winnerCorrectCount === 'number' &&
    typeof options?.loserCorrectCount === 'number';
  const correctDiff = hasCorrectCounts
    ? Math.abs((options?.winnerCorrectCount ?? 0) - (options?.loserCorrectCount ?? 0))
    : undefined;

  const triggeredByCorrectDiff =
    typeof correctDiff === 'number' &&
    correctDiff >= GAME_CONFIG.SPECIAL_CORRECT_DIFF_MIN &&
    correctDiff <= GAME_CONFIG.SPECIAL_CORRECT_DIFF_MAX;

  const willBankruptByFine =
    typeof options?.loserCashBeforeFine === 'number' &&
    scoreDiff > 0 &&
    options.loserCashBeforeFine - totalFine <= 0;

  const triggeredByFiveStreakBankrupt =
    winnerMaxStreak >= GAME_CONFIG.ULTIMATE_DEFEAT_STREAK && willBankruptByFine;

  const isUltimateDefeat = triggeredByCorrectDiff || triggeredByFiveStreakBankrupt;
  const ultimateReason = triggeredByCorrectDiff
    ? 'CORRECT_DIFF'
    : triggeredByFiveStreakBankrupt
      ? 'FIVE_STREAK_BANKRUPT'
      : undefined;

  return {
    scoreDiff,
    winnerMaxStreak,
    streakMultiplier,
    totalFine,
    ...(clampedReduction > 0
      ? {
          rawFineBeforeDefense: rawFine,
          fineReductionRatio: clampedReduction,
        }
      : {}),
    correctDiff,
    isUltimateDefeat,
    ultimateReason,
  };
}

export interface CharacterDefaultTexts {
  catchphrase: string;
  winTaunt: string;
  lossTaunt: string;
}

export const DEFAULT_PROTAGONIST_TEXTS: Record<string, CharacterDefaultTexts> = {
  protag_1: {
    catchphrase: '操場熱身完畢！身為滿分學霸的我絕對不會輸！',
    winTaunt: '「嘿嘿嘿～慘敗了吧，要被我打屁股囉！下次要多多加油！」',
    lossTaunt: '「啊啊啊⋯⋯怎麼被你打敗到破產了，我的屁股⋯⋯太丟臉了吧⋯⋯」',
  },
  protag_2: {
    catchphrase: '海風與太陽都站在我這邊，準備好接下夏日快答了嗎？',
    winTaunt: '「海風都幫我助攻啦！你的屁股要接受我的教訓喔～」',
    lossTaunt: '「嗚⋯⋯曬著太陽分心答錯直接破產，在海邊挨打好害羞啦⋯⋯」',
  },
  protag_3: {
    catchphrase: '時間壓力下還能冷靜判斷才是致勝關鍵。',
    winTaunt: '「破產結局早就跟你預告了，這幾下打屁股讓你好好認清實力的差距。」',
    lossTaunt: '「啊啊啊不⋯⋯竟然被打敗破產了，輪到我被打屁股懲罰了⋯⋯真不甘心。」',
  },
  protag_4: {
    catchphrase: '今天在頂樓曬過太陽，手感超好！一起來場開心搶答吧！',
    winTaunt: '「耶！大成功！這幾下輕輕拍醒你，下場再一起開心對決吧！」',
    lossTaunt: '「哎呀～直接破產被打屁股了啦！我的小屁股不會再被懲罰，下次一定要雪恥！」',
  },
  protag_5: {
    catchphrase: '起跑姿勢準備就緒，比拚答題速度我可不會讓半步。',
    winTaunt: '「反應慢了半秒就註定輸掉全場，這幾下打屁股幫你調整一下專注力。」',
    lossTaunt: '「居然被擊敗了⋯⋯既然破產就只好接受這幾下打屁股吧。」',
  },
  protag_6: {
    catchphrase: '弓道場練出的專注力，八秒快答絕對正中紅心！',
    winTaunt: '「正中靶心！連對斷掉的話，就乖乖接受這幾記清脆掌擊吧！」',
    lossTaunt: '「唔⋯⋯竟然失手拉偏到破產，弓道社王牌挨打真的好丟臉啊⋯⋯」',
  },
};

export interface ProtagonistLobbyMonologue {
  moodLabel: string;
  monologue: string;
}

const PROTAGONIST_PUNISHED_MONOLOGUES: Record<
  string,
  { punished: string; ultimatePunished: string }
> = {
  protag_1: {
    punished:
      '「嗚⋯⋯上次在舞台上大意破產被打屁股，真的好丟臉！我已經把錯題全複習好了，這局絕對要贏回來！」',
    ultimatePunished:
      '「竟然被換上終極懲罰連打八掌⋯⋯這輩子沒這麼害羞過！學霸的尊嚴不容踐踏，快進對戰讓我贏回來雪恥！」',
  },
  protag_2: {
    punished:
      '「嗚哇～上次在海邊分心挨打屁股還熱熱的啦⋯⋯不過海風又站在我這邊了，這次一定要把勝利贏回來！」',
    ultimatePunished:
      '「終極懲罰被打得屁股快燒起來了啦！才不要再輸第二次，這次我一定會撐住防禦一口氣贏回來！」',
  },
  protag_3: {
    punished:
      '「上次失誤被打屁股的屈辱我還記著。我已經重整冷靜防禦與判斷節奏，這一次我會親手加倍贏回來。」',
    ultimatePunished:
      '「竟然落到終極懲罰的田地⋯⋯這份恥辱絕不能就這樣算了。請立刻發起挑戰，我要親手把面子全贏回來！」',
  },
  protag_4: {
    punished:
      '「哎呀～上次破產被打屁股真的好痛喔！但我不會認輸的，馬上打起精神維持連擊，這次一定要贏回來！」',
    ultimatePunished:
      '「嗚嗚⋯⋯終極懲罰八下真的又痛又害羞！擦乾眼淚再出發，今天我一定要靠陽光連擊把勝利贏回來！」',
  },
  protag_5: {
    punished:
      '「田徑隊的字典裡沒有退縮⋯⋯上次被打屁股的教訓刻在心裡了，這次起跑衝刺全開，絕對要把勝利搶回來！」',
    ultimatePunished:
      '「咬牙撐完終極懲罰的八掌⋯⋯這份不甘心就是我極速衝刺的燃料！快上場吧，這一次我絕對會徹底贏回來！」',
  },
  protag_6: {
    punished:
      '「弓道講求心無旁騖，上次矢志不專才受罰挨打⋯⋯現在呼吸已經調勻，下一箭必當正中紅心贏回來！」',
    ultimatePunished:
      '「身為王牌卻蒙受終極懲罰之恥⋯⋯雙頰與身後都還發燙著。請再給我一局，我必將這份屈辱百倍贏回來！」',
  },
};

export function getProtagonistLobbyMonologue(
  protagonistId: string,
  punishStatus: ProtagonistPunishStatus,
  customCatchphrase?: string,
): ProtagonistLobbyMonologue {
  if (punishStatus === 'ULTIMATE_PUNISHED') {
    const line =
      PROTAGONIST_PUNISHED_MONOLOGUES[protagonistId]?.ultimatePunished ??
      PROTAGONIST_PUNISHED_MONOLOGUES.protag_1.ultimatePunished;
    return {
      moodLabel: '終極打屁股受罰中 · 誓言雪恥',
      monologue: line,
    };
  }
  if (punishStatus === 'PUNISHED') {
    const line =
      PROTAGONIST_PUNISHED_MONOLOGUES[protagonistId]?.punished ??
      PROTAGONIST_PUNISHED_MONOLOGUES.protag_1.punished;
    return {
      moodLabel: '被打屁股受罰中 · 決心贏回',
      monologue: line,
    };
  }
  const baseLine =
    customCatchphrase?.trim() ||
    DEFAULT_PROTAGONIST_TEXTS[protagonistId]?.catchphrase ||
    '八秒快答隨時迎戰！';
  const formatted = baseLine.startsWith('「') ? baseLine : `「${baseLine}」`;
  return {
    moodLabel: '出戰就緒 · 角色自述',
    monologue: formatted,
  };
}

export const BOSS_SLUMP_CONFIG = {
  MIN_STAGE_AFTER: 5,
  SLUMP_CHANCE: 0.1,
};

export function createBossSlumpAnswerPlan(
  stageNumber: number,
  totalQuestions: number,
): boolean[] | null {
  if (stageNumber <= BOSS_SLUMP_CONFIG.MIN_STAGE_AFTER || stageNumber >= 11) return null;
  if (Math.random() >= BOSS_SLUMP_CONFIG.SLUMP_CHANCE) return null;
  const targetCorrect = Math.random() < 0.5 ? 2 : 3;
  const clampedTarget = Math.max(0, Math.min(totalQuestions, targetCorrect));
  const indices = Array.from({ length: totalQuestions }, (_, i) => i);
  for (let i = indices.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [indices[i], indices[j]] = [indices[j], indices[i]];
  }
  const correctSet = new Set(indices.slice(0, clampedTarget));
  return Array.from({ length: totalQuestions }, (_, i) => correctSet.has(i));
}

export function rollBossAnswerIndex(
  correctIndex: number,
  accuracy: number,
  forcedCorrect?: boolean | null,
): number {
  if (forcedCorrect === true) {
    return correctIndex;
  }
  const wrongIndices = [0, 1, 2, 3].filter((i) => i !== correctIndex);
  if (forcedCorrect === false) {
    return wrongIndices[Math.floor(Math.random() * wrongIndices.length)];
  }
  const clamped = Math.max(0.05, Math.min(1, accuracy));
  if (Math.random() < clamped) {
    return correctIndex;
  }
  return wrongIndices[Math.floor(Math.random() * wrongIndices.length)];
}

export function rollEffectiveBossAccuracy(
  boss: Pick<BossProfile, 'accuracy' | 'accuracyMin' | 'accuracyMax'>,
  customAccuracy?: number,
): number {
  if (typeof customAccuracy === 'number' && Number.isFinite(customAccuracy)) {
    return Math.max(0.1, Math.min(1, customAccuracy));
  }
  if (
    typeof boss.accuracyMin === 'number' &&
    typeof boss.accuracyMax === 'number' &&
    boss.accuracyMax > boss.accuracyMin
  ) {
    return boss.accuracyMin + Math.random() * (boss.accuracyMax - boss.accuracyMin);
  }
  return boss.accuracy;
}

function pickRandomLine(lines: string[]): string {
  return lines[Math.floor(Math.random() * lines.length)] ?? lines[0];
}

export function generateAuthenticBossTaunt(
  boss: BossProfile,
  outcome: 'WIN' | 'LOSS' | 'TIE',
  bankruptPunished: boolean,
  detail: SettlementDetail | null,
  customTexts?: {
    catchphrase?: string;
    winTaunt?: string;
    lossTaunt?: string;
  },
): string {
  const diff = detail?.scoreDiff ?? 0;
  const streak = detail?.winnerMaxStreak ?? 1;

  if (bankruptPunished && outcome === 'LOSS' && customTexts?.winTaunt?.trim()) {
    return customTexts.winTaunt.trim();
  }
  if (bankruptPunished && outcome === 'WIN' && customTexts?.lossTaunt?.trim()) {
    return customTexts.lossTaunt.trim();
  }

  if (outcome === 'TIE') {
    switch (boss.id) {
      case 'boss_mai':
        return pickRandomLine([
          '「切⋯⋯居然跟我同分！差一點就能親手打你屁股了，下次別想逃！」',
          '「平手算你走運！下節體育課跑完操場再來比一場，我手掌已經熱好囉！」',
        ]);
      case 'boss_student':
        return pickRandomLine([
          '「竟然跟我同分？果然有兩把刷子，下節下課在圖書館再戰一回！」',
          '「模擬考級別的拉鋸戰啊⋯⋯這局平手，回社團後我會多背十頁題庫再來！」',
        ]);
      case 'boss_saori':
        return pickRandomLine([
          '「這場測驗竟然同分呢，文理兼備很不錯喔，下次老師再出進階題考考你。」',
          '「平手收場算你過關一半啦，回去記得多讀兩篇課外讀物再來找老師喔。」',
        ]);
      case 'boss_teacher':
        return pickRandomLine([
          '「這場隨堂測驗算平手，回去記得把錯題和公式再複習一遍喔。」',
          '「能在我的考卷上拿到同分很不錯呢，下次小考老師會再提高難度。」',
        ]);
      case 'boss_mio':
        return pickRandomLine([
          '「聊天室刷起來！這場居然跟實況主打平手，等我調整好鍵盤滑鼠再戰一局！」',
          '「同分加時賽預備！剛才只是熱手暖場，下一局我可不會這麼好講話！」',
        ]);
      case 'boss_anchor':
        return pickRandomLine([
          '「雙方比分緊咬平手，收視率高到導播都不敢切進廣告了！」',
          '「棚內計分板顯示完全平手！這場 SNG 連線對決下週加開延長賽！」',
        ]);
      case 'boss_kotone':
        return pickRandomLine([
          '「真有趣，在私人俱樂部竟有人能跟本小姐打成平手，下局賭注我會再加碼喔。」',
          '「平手只是招待你的前菜而已，下次可要拿出真正配得上頭等席的實力。」',
        ]);
      case 'boss_luna':
        return pickRandomLine([
          '「星盤與塔羅竟然停在完全平衡的位置？這場平手連占星師也感到驚奇呢。」',
          '「命運的鐘擺暫時靜止在中央，下一回合再讓星象揭曉真正的勝負吧。」',
        ]);
      case 'boss_reina':
        return pickRandomLine([
          '「同步率 100.0%——演算結果竟是完全平手，你的思考速度值得系統建立檔案。」',
          '「量子演算法與你的反應幾乎零誤差同步，下次我會解除運算限制再戰。」',
        ]);
      case 'boss_final_random':
        return pickRandomLine([
          '「竟然能在 99% 極限試煉打成平手？下一次隨機召喚可不會這麼輕易收場！」',
          '「與全明星試煉維持完全平手，這份抗壓能力確實配得上最終舞台！」',
        ]);
      default:
        return pickRandomLine([
          '「能跟知識女王打成平手，算你勉強通過殿堂的熱身考驗。」',
          '「同分收場只是序幕，下一次踏上主舞台可沒這般輕鬆。」',
        ]);
    }
  }

  if (boss.id === 'boss_mai') {
    if (outcome === 'LOSS' && bankruptPunished) {
      return pickRandomLine([
        `「終於等到這刻啦！輸了 ${diff} 分破產對吧？小屁股過來吧!最喜歡打屁股的我今天一定拍個夠！」`,
        `「輸掉 ${diff} 分就是最好的禮物～乖乖趴好，你小屁股的手感我可期待好久了！」`,
      ]);
    }
    if (outcome === 'WIN' && bankruptPunished) {
      return pickRandomLine([
        `「嗚哇⋯⋯明明我是超想打別人屁股的人，怎麼被你 ${streak} 連對打到破產換成我被打啦！」`,
        `「啊啊⋯⋯還沒準備好就被 ${streak} 連對逼到歸零，我的小屁股...輕一點啦拜託！」`,
      ]);
    }
    if (outcome === 'LOSS') {
      return pickRandomLine([
        `「嘖，只輸 ${diff} 分沒把你打到破產好可惜！下回合我一定要讓你被打屁股！」`,
        '「差一點就能親手教訓你了耶，下次記得連對斷掉乖乖讓我打幾下喔！」',
      ]);
    }
    return pickRandomLine([
      `「可惡，被你 ${streak} 連對逃過手掌心了！等我練好反應速度再把你抓回來打！」`,
      '「算你反應快！下次我一定要親手打屁股給你看！」',
    ]);
  }

  if (boss.id === 'boss_student') {
    if (outcome === 'LOSS' && bankruptPunished) {
      return pickRandomLine([
        `「這麼簡單的題目都還答錯?!分差拉開 ${diff} 分！站好讓我打屁股，幫你把錯題記進錯題本！」`,
        `「忘記準備了吧？輸了 ${diff} 分，小屁股要被我小小懲罰一下囉」`,
      ]);
    }
    if (outcome === 'WIN' && bankruptPunished) {
      return pickRandomLine([
        `「嗚⋯⋯我明明背熟題目了，怎麼會被你的 ${streak} 連對打到破產⋯⋯丟臉死我了啊啊啊！」`,
        `「居然在教室後面挨打⋯⋯你的 ${streak} 連對也太狠了吧，拜託你輕一點啦！」`,
      ]);
    }
    if (outcome === 'LOSS') {
      return pickRandomLine([
        '「差一點點就要上講台挨打囉！多寫兩回歷屆試題再來挑戰學姊吧～」',
        `「雖然只差 ${diff} 分沒破產，但學姊的考古題實力可不是開玩笑的喔！」`,
      ]);
    }
    return pickRandomLine([
      `「好強！連對 ${streak} 題把學姊的分數追過去了，下次模擬考見真章！」`,
      '「算你厲害！學姊這就回圖書館加緊K書，下次一定搶回榜首！」',
    ]);
  }

  if (boss.id === 'boss_saori') {
    if (outcome === 'LOSS' && bankruptPunished) {
      return pickRandomLine([
        `「這次的題目很簡單，但你分差落後 ${diff} 分囉。過來讓我打屁股，老師這幾下溫柔的屁股會讓你把重點記進心裡。」`,
        `「太可惜了，輸了 ${diff} 分破產，居然被我打敗了嘿嘿，就當作國語課後輔導的小小懲罰吧。」`,
      ]);
    }
    if (outcome === 'WIN' && bankruptPunished) {
      return pickRandomLine([
        `「哎呀⋯⋯沒想到會被 ${streak} 連對逼到破產，在教室被你打屁股真是太羞恥了⋯⋯」`,
        `「我課本都拿不穩了⋯⋯被打出 ${streak} 連對完敗，這次懲罰你要小力一點喔⋯⋯」`,
      ]);
    }
    if (outcome === 'LOSS') {
      return pickRandomLine([
        `「這次差 ${diff} 分但還沒到處罰的程度，回去再把成語典故好好複習一遍喔。」`,
        '「表現得很有潛力呢，只要答題更細心一點，很快就能追上老師了。」',
      ]);
    }
    return pickRandomLine([
      `「真是了不起的 ${streak} 連對！看來老師也得回去多準備更深奧的題目了。」`,
      '「能跟上這場節奏真的很棒，老師替你的表現感到開心喔！」',
    ]);
  }

  if (boss.id === 'boss_teacher') {
    if (outcome === 'LOSS' && bankruptPunished) {
      return pickRandomLine([
        `「上課不專心!!!足足差了 ${diff} 分！不用找藉口，直接上講台領取這五下愛的教育。」`,
        `「總分落後 ${diff} 分，這幾下小屁股幫你記得這次的失敗！」`,
      ]);
    }
    if (outcome === 'WIN' && bankruptPunished) {
      return pickRandomLine([
        `「哎呀⋯⋯老師竟然錯了，被學生連對 ${streak} 題打到破產，在講台前好丟臉啊⋯⋯」`,
        `「啊⋯⋯竟然在自己的理化教室被 ${streak} 連對壓制到挨打，下次一定出更難的考卷！」`,
      ]);
    }
    if (outcome === 'LOSS') {
      return pickRandomLine([
        `「基礎觀念還是不夠熟喔，這次先口頭警告，再落後 ${diff} 分以上老師就不客氣了！」`,
        '「離及格邊緣還差一點火候，回家把講義寫完再來找老師補考。」',
      ]);
    }
    return pickRandomLine([
      '「不愧是我的得意門生！不過下次隨堂測驗我可不會這麼輕易放水喔。」',
      `「能打出 ${streak} 連對代表平常有認真複習，這堂課就算你滿分過關！」`,
    ]);
  }

  if (boss.id === 'boss_mio') {
    if (outcome === 'LOSS' && bankruptPunished) {
      return pickRandomLine([
        `「GG！被拉開 ${diff} 分直接破產，實況主今天親自幫你補課打屁股！」`,
        `「狂輸 ${diff} 分哈哈哈！這幾下小屁股就當給你的實況訂閱懲罰秀囉～」`,
      ]);
    }
    if (outcome === 'WIN' && bankruptPunished) {
      return pickRandomLine([
        `「欸欸欸麥克風還在開啊！居然被觀眾看到我被 ${streak} 連對打到破產打屁股，明天剪輯師要笑瘋了啦！」`,
        `「電競女神竟然翻車了⋯⋯被打出 ${streak} 連對直接歸零，太丟臉啦...不要把這段剪成精華啊！」`,
      ]);
    }
    if (outcome === 'LOSS') {
      return pickRandomLine([
        `「正確率跟反應都差我一點點喔！才差 ${diff} 分就沒破產，下局我可要全力加速了！」`,
        '「差點就把你的護盾打穿送去懲罰區啦，快回去練練手速再來排一場！」',
      ]);
    }
    return pickRandomLine([
      `「哇這波 ${streak} 連對操作太秀了吧！聊天室都在問你是哪路大神呢！」`,
      '「這場對決節奏超爽快，下次我們直接在決賽直播台再碰頭！」',
    ]);
  }

  if (boss.id === 'boss_anchor') {
    if (outcome === 'LOSS' && bankruptPunished) {
      return pickRandomLine([
        `「歡迎收看破產快報！本台實況轉播你慘輸 ${diff} 分的畫面，大家都要看你被我打屁股囉！」`,
        `「即時新聞插播：挑戰者狂輸 ${diff} 分，主播現場執行愛的打屁股~」`,
      ]);
    }
    if (outcome === 'WIN' && bankruptPunished) {
      return pickRandomLine([
        `「導播快切進廣告！我的金牌主播形象怎麼會因為 被你${streak} 連對在鏡頭前破產被打屁股啦！」`,
        `「快關掉！Live 現場居然被打出 ${streak} 連對大逆轉，我的屁股啊啊啊⋯⋯」`,
      ]);
    }
    if (outcome === 'LOSS') {
      return pickRandomLine([
        '「剛剛差幾百塊就要在攝影棚現場處決了喔！回去看重播檢討一下答題節奏吧。」',
        `「這段差 ${diff} 分的精彩精華，我會剪進晚間新聞的趣味花絮喔！」`,
      ]);
    }
    return pickRandomLine([
      '「臨場反應比我的提詞機還要快！下回棚內特別企劃我們再一決高下。」',
      `「剛才那波 ${streak} 連對簡直是電視台等級的完美表現，導播都忍不住鼓掌了！」`,
    ]);
  }

  if (boss.id === 'boss_kotone') {
    if (outcome === 'LOSS' && bankruptPunished) {
      return pickRandomLine([
        `「敢踏進高級俱樂部還輸掉 ${diff} 分？既然沒錢買單，就由本小姐親手賞你幾記優雅又響亮的教訓吧。」`,
        `「連對斷掉的下場就是負債歸零，輸了 ${diff} 分還想賴帳？站好乖乖領受這幾下屁股！」`,
      ]);
    }
    if (outcome === 'WIN' && bankruptPunished) {
      return pickRandomLine([
        `「不⋯⋯不可能！本小姐堂堂理事千金，怎麼會在自家俱樂部被你的 ${streak} 連對逼到破產打屁股⋯⋯」`,
        `「別碰這件訂製套裝⋯⋯被 ${streak} 連對破產已是奇恥大辱，居然還要接受這種懲罰，太失態了！」`,
      ]);
    }
    if (outcome === 'LOSS') {
      return pickRandomLine([
        `「算你財力還撐得住這 ${diff} 分的罰款，下次可沒這麼便宜放你走出俱樂部喔。」`,
        '「稍微能陪本小姐消遣一下呢，但離征服頂端舞台還差得遠了。」',
      ]);
    }
    return pickRandomLine([
      `「居然能打出 ${streak} 連對讓本小姐甘拜下風，你倒是有資格前往最後的女王殿堂。」`,
      '「眼光與實力都值得肯定，這張俱樂部的黃金通行證就算送給你了。」',
    ]);
  }

  if (boss.id === 'boss_luna') {
    if (outcome === 'LOSS' && bankruptPunished) {
      return pickRandomLine([
        `「星盤早已預言你會在這裡連對中斷！落後 ${diff} 分破產，就乖乖讓占卜師親手幫你改運吧～」`,
        `「抽到逆位塔羅還輸了 ${diff} 分對吧？別亂動，這幾記手掌會把你的厄運全部拍散喔！」`,
      ]);
    }
    if (outcome === 'WIN' && bankruptPunished) {
      return pickRandomLine([
        `「嗚哇⋯⋯占星水晶都裂開了！今天星象逆行加上你的 ${streak} 連對，換成我在占卜殿堂挨打好丟臉啊⋯⋯」`,
        `「明明占卜說今天勝率超過九成的⋯⋯怎麼被你 ${streak} 連對打到破產了啦，輕一點喔！」`,
      ]);
    }
    if (outcome === 'LOSS') {
      return pickRandomLine([
        `「剛才占卜手感還在暖機呢，才輸 ${diff} 分算你躲過一劫，下回合星象轉正我可不會放水！」`,
        '「差一點就能觸發塔羅的懲罰儀式了呢，下次記得別再讓我看穿你的猶豫囉～」',
      ]);
    }
    return pickRandomLine([
      `「星盤浮動偏低果然影響到判斷了⋯⋯居然被你打出 ${streak} 連對逆轉，算你運氣與實力兼具！」`,
      '「今天星象站在你那邊呢，下次滿月占卜時我們再重新較量！」',
    ]);
  }

  if (boss.id === 'boss_reina') {
    if (outcome === 'LOSS' && bankruptPunished) {
      return pickRandomLine([
        `「算力鎖定 100%，你的失誤完全在演算模型之內！落後 ${diff} 分破產，現場執行系統懲罰程序。」`,
        `「對抗量子演算卻中斷連擊輸了 ${diff} 分，這幾下清脆的掌擊就是最直覺的系統校準。」`,
      ]);
    }
    if (outcome === 'WIN' && bankruptPunished) {
      return pickRandomLine([
        `「警告、核心過熱⋯⋯居然在訊號浮動期被你的 ${streak} 連對突破防線破產，這種實驗室懲罰記錄千萬別外流⋯⋯」`,
        `「運算誤差竟擴大到直接歸零⋯⋯被 ${streak} 連對打敗還要接受實戰懲罰，太失策了⋯⋯」`,
      ]);
    }
    if (outcome === 'LOSS') {
      return pickRandomLine([
        `「還差一點就把你的資金槽徹底清零了呢，僅差 ${diff} 分算你勉強通過壓力測試。」`,
        '「當訊號恢復滿載時，你的連擊節奏將無所遁形，準備好下一輪測試吧。」',
      ]);
    }
    return pickRandomLine([
      `「竟能趁著運算頻率浮動打出 ${streak} 連對超車⋯⋯我會重新修正這套量子模型的。」`,
      '「不錯的臨場決策能力，但真正的極限試煉才在下一扇門後等著你。」',
    ]);
  }

  if (boss.id === 'boss_final_random') {
    if (outcome === 'LOSS' && bankruptPunished) {
      return pickRandomLine([
        `「99% 準確率的終極王座可不是靠運氣就能跨越的！落後 ${diff} 分破產，乖乖收下這場最終懲罰吧！」`,
        `「不論隨機召喚出誰，99% 的壓迫感都是絕對的！輸掉 ${diff} 分就老實領受這幾記掌聲吧！」`,
      ]);
    }
    if (outcome === 'WIN' && bankruptPunished) {
      return pickRandomLine([
        `「難以置信⋯⋯竟然能以 ${streak} 連對正面擊潰 99% 準確率的最終王座！這場勝利與懲罰我心服口服！」`,
        `「99% 的極限演算居然被你的 ${streak} 連對完全壓制⋯⋯太強了，輕一點拍打吧！」`,
      ]);
    }
    if (outcome === 'LOSS') {
      return pickRandomLine([
        `「能在 99% 試煉撐住沒直接破產已經很了不起了，下一次再挑戰這 ${diff} 分的門檻吧。」`,
        '「終極王座的大門就在眼前，調整呼吸後再重新迎戰隨機對手吧。」',
      ]);
    }
    return pickRandomLine([
      `「在 99% 極限試煉打出 ${streak} 連對勝出，你已經是名副其實的超級智慧王！」`,
      '「連最終王座也無法阻擋你的鋒芒，下次再看看會隨機抽到哪位對手迎戰吧！」',
    ]);
  }

  // boss_queen (知識女王)
  if (outcome === 'LOSS' && bankruptPunished) {
    return pickRandomLine([
      `「在女王的知識殿堂主場竟敢斷連擊？${diff} 分的差距就是絕對壓制，乖乖在舞台上領受這幾記掌聲吧！」`,
      `「敢押大注登上王座挑戰卻落後 ${diff} 分，這幾掌就是王座為你寫下的敗北印記。」`,
    ]);
  }
  if (outcome === 'WIN' && bankruptPunished) {
    return pickRandomLine([
      `「可惡⋯⋯殿堂主場的氣勢居然被你的 ${streak} 連對給破防了！別以為贏一次就能動搖女王的王座！」`,
      `「連我也會算錯連擊倍率嗎⋯⋯被打出 ${streak} 連對而破產受罰，這筆帳女王記住了！」`,
    ]);
  }
  if (outcome === 'LOSS') {
    return pickRandomLine([
      '「算你運氣好保住一點資金，下次在決賽舞台可沒這麼容易逃過處刑！」',
      `「能撐過 ${diff} 分差距還沒歸零算你頑強，但王座依然遙不可及。」`,
    ]);
  }
  return pickRandomLine([
    '「能跟女王打到這個分數確實厲害，但真正的知識殿堂還沒這麼快認輸。」',
    `「${streak} 連對的氣勢確實驚人，下次女王會用雙倍速度奪回主導權。」`,
  ]);
}

export function generateProtagonistOpponentTaunt(
  protagonistId: string,
  playerOutcome: 'WIN' | 'LOSS' | 'TIE',
  bankruptPunished: boolean,
  customTexts?: {
    catchphrase?: string;
    winTaunt?: string;
    lossTaunt?: string;
  },
): string {
  // Flip perspective: when player LOST, opponent protagonist WON!
  const oppOutcome: 'WIN' | 'LOSS' | 'TIE' =
    playerOutcome === 'WIN' ? 'LOSS' : playerOutcome === 'LOSS' ? 'WIN' : 'TIE';
  return generateMultiplayerTaunt(protagonistId, oppOutcome, bankruptPunished, customTexts);
}

export function generateMultiplayerTaunt(
  protagonistId: string,
  outcome: 'WIN' | 'LOSS' | 'TIE',
  bankruptPunished: boolean,
  customTexts?: {
    catchphrase?: string;
    winTaunt?: string;
    lossTaunt?: string;
  },
): string {
  if (outcome === 'TIE') {
    return '「兩人節奏幾乎完全同步！這場同分對決下回一定要分出高下！」';
  }
  if (bankruptPunished && outcome === 'WIN' && customTexts?.winTaunt?.trim()) {
    return customTexts.winTaunt.trim();
  }
  if (bankruptPunished && outcome === 'LOSS' && customTexts?.lossTaunt?.trim()) {
    return customTexts.lossTaunt.trim();
  }
  switch (protagonistId) {
    case 'protag_2':
      if (outcome === 'WIN') {
        return bankruptPunished
          ? '「海風都幫我助攻啦！沙灘上這幾掌可是充滿夏日熱情的教訓喔～」'
          : '「海邊衝浪節奏就是比你快一拍，下次記得擦防曬再來迎戰！」';
      }
      return bankruptPunished
        ? '「嗚⋯⋯曬著太陽分心答錯直接破產，在海邊挨打好害羞啦⋯⋯」'
        : '「差點就在海灘上被抓去打屁股了，下次一定用連對扳回一城！」';
    case 'protag_3':
      if (outcome === 'WIN') {
        return bankruptPunished
          ? '「機率早就算好了，這幾掌只是讓連對斷掉的你認清實力的差距。」'
          : '「題目解答毫無懸念，冷靜判斷才是致勝的唯一法則。」';
      }
      return bankruptPunished
        ? '「失策⋯⋯竟然在這麼基礎的題組失誤破產，這種懲罰真令人不甘心。」'
        : '「這一局算我大意，下回合不會再讓你有超前分差的機會。」';
    case 'protag_4':
      if (outcome === 'WIN') {
        return bankruptPunished
          ? '「耶！連對大成功！這幾下輕輕拍醒你，下場再一起開心對決吧！」'
          : '「今天手感超棒的，下次再來頂樓比一場更刺激的！」';
      }
      return bankruptPunished
        ? '「哇啊直接破產被打屁股了啦！雖然好痛，但認輸領完重振資金再來雪恥！」'
        : '「哎呀差一點就追上了，下局我一定要把連對維持到底！」';
    case 'protag_5':
      if (outcome === 'WIN') {
        return bankruptPunished
          ? '「起跑反應慢了半秒就註定輸掉全場，這幾掌幫你調整一下專注力。」'
          : '「速度與準確率都在我的配速之中，期待你下一次的挑戰。」';
      }
      return bankruptPunished
        ? '「配速完全被打亂了⋯⋯既然破產就乾脆地接受這幾掌吧。」'
        : '「這次節奏被你搶先一步，下一局跑道上見真章。」';
    case 'protag_6':
      if (outcome === 'WIN') {
        return bankruptPunished
          ? '「八秒專注力正中紅心！這幾記手掌就當幫你校正瞄準節奏吧！」'
          : '「心無雜念才能百發百中，下回合歡迎再來切磋！」';
      }
      return bankruptPunished
        ? '「竟然連對斷線破產了⋯⋯在弓道場外面挨打真的太害羞啦⋯⋯」'
        : '「這次瞄準稍微偏了一點，下一局絕對正中靶心逆轉！」';
    default:
      if (outcome === 'WIN') {
        return bankruptPunished
          ? '「運動場訓練出的反應速度可不是蓋的！這幾掌收下吧！」'
          : '「連對加分超爽快！下次再來挑戰我的五連擊紀錄！」';
      }
      return bankruptPunished
        ? '「嗚哇⋯⋯分差被拉這麼大直接破產，手下留情不要拍太用力啊！」'
        : '「差點就要挨打了，趕快熱身一下準備下一場復仇戰！」';
  }
}

export function getRolePunishPresets(
  opponentId?: string,
  isOpponentPunisher: boolean = false,
): string[] {
  if (isOpponentPunisher) {
    switch (opponentId) {
      case 'boss_mai':
        return [
          '「啪！超喜歡這種清脆的手感～叫你連對斷掉，乖乖讓我拍個過癮！」',
          '「還敢轉頭看嗎？這記重掌是體育股長最愛的節奏教訓喔！」',
          '「哨聲響起，再補一記紮實掌擊，下次答題可別再慢半拍啦！」',
          '「手心熱呼呼的正好順手，再收下這最後一掌吧！」',
        ];
      case 'boss_student':
        return [
          '「這幾掌幫你把漏背的模擬考重點拍進腦袋！」',
          '「在圖書館答輸學姊，當然要乖乖領受錯題懲罰！」',
          '「下課鐘還沒響呢，這記手掌先幫你補滿錯題學分！」',
          '「連對斷掉的代價就是這幾下，下次考試記得再多複習！」',
        ];
      case 'boss_saori':
        return [
          '「老師出手會拿捏力道，但這幾掌一定要讓你牢牢記住喔。」',
          '「上課要專心聽講，這記巴掌當作國語文法的課後提醒。」',
          '「連對沒接好太可惜了，站好接受老師的溫柔處罰吧。」',
          '「最後這掌收尾，回去要好好複習再來找老師挑戰喔。」',
        ];
      case 'boss_teacher':
        return [
          '「實驗計算出錯可是很嚴重的，上講台領受這記愛的巴掌！」',
          '「物理公式又背錯了對吧？這掌幫你清醒一下腦袋！」',
          '「隨堂測驗破產不及格，教鞭先收起來，老師親自動手！」',
          '「最後一記響亮教育掌，下次不准再隨便中斷連對了！」',
        ];
      case 'boss_mio':
        return [
          '「聊天室刷起來！實況主親手送上清脆爆擊打屁股！」',
          '「這記連擊巴掌直接剪進本週精華，鏡頭特寫拍清楚囉！」',
          '「破產的挑戰者乖乖挨打，彈幕都在幫這掌聲倒數呢！」',
          '「GG 收工！這最後一掌送給今天勇氣可嘉的觀眾朋友！」',
        ];
      case 'boss_anchor':
        return [
          '「SNG 現場連線實況！這記黃金時段頭條巴掌收視保證破表！」',
          '「導播鏡頭拉近！全國觀眾正在見證這記清脆響亮的教訓！」',
          '「提詞機也寫著破產必罰，主播親手補上一記現場處決！」',
          '「新聞播報最後補上一掌，明晚同一時間歡迎再來雪恥！」',
        ];
      case 'boss_kotone':
        return [
          '「既然付不出違約金，就乖乖領受本小姐這記優雅卻毫不留情的掌擊！」',
          '「在高級俱樂部輸到歸零可真難看，這掌替你長點記性。」',
          '「手掌落下清脆得剛剛好，連空氣都彌漫著勝者的從容呢。」',
          '「最後這記落款收尾，想挑戰高門檻就回去練好本事再來。」',
        ];
      case 'boss_luna':
        return [
          '「塔羅牌指示今天最適合幫破產挑戰者拍打改運囉～啪！」',
          '「星象顯示你的屁股正需要這幾記清脆掌擊來消除厄運呢！」',
          '「別躲了喔，占星師的手掌可是準確度百分百的！」',
          '「最後一掌幫你把連對運氣拍回來，下次再來抽牌對決吧！」',
        ];
      case 'boss_reina':
        return [
          '「系統計算出最佳擊打角度與力道，執行清脆掌擊！」',
          '「量子模擬顯示這幾下能有效提升你下場的反應神經速度。」',
          '「破產誤差歸零完成，請安靜接受剩餘次數的校準拍打。」',
          '「最終懲罰程序執行完畢，已記錄本場對決數據。」',
        ];
      case 'boss_final_random':
        return [
          '「面對 99% 終極試煉仍敢中斷連對？這幾掌就是最終王座的洗禮！」',
          '「在全明星隨機殿堂落敗破產，全場都在見證這記震撼掌聲！」',
          '「極限試煉毫不手軟，再收下這記清脆響亮的終極教訓！」',
          '「最終掌印落下，記住這份差一點就能觸及王座的滋味吧！」',
        ];
      default:
        return [
          '「在知識女王的主場落敗，乖乖領受這記威嚴十足的殿堂掌擊！」',
          '「分差拉開的絕望就用這幾下巴掌印記在腦海裡吧！」',
          '「王座之下無人能僥倖逃罰，再收下這記清脆懲處！」',
          '「最後一掌完美定音，等你有足夠底氣再來仰望這座舞台！」',
        ];
    }
  }

  switch (opponentId) {
    case 'boss_mai':
      return [
        '「不是最喜歡打別人屁股嗎？今天換妳乖乖站好領受這記手掌！」',
        '「體育股長哨子掉地上了吧？這掌幫妳把節奏感拍回來！」',
        '「穿著短裙或泳裝也逃不掉連對逆轉，再收下一記！」',
        '「清脆響亮的逆轉掌聲，以後還敢隨便小看挑戰者嗎？」',
      ];
    case 'boss_student':
      return [
        '「這幾掌幫學姊把漏背的模擬考重點拍進腦袋！」',
        '「圖書館學霸也有滑鐵盧的時候，乖乖接受錯題懲罰吧！」',
        '「下課鐘還沒響呢，這記手掌先幫妳補上學分！」',
        '「連對被逆轉了吧？下次考試前記得再多複習兩遍！」',
      ];
    case 'boss_saori':
      return [
        '「國語老師今天也看錯題意了吧？換學生上講台發放貼身掌罰！」',
        '「破產的代價可不輕喔，這記清脆巴掌幫老師醒醒神！」',
        '「連對五題壓制全場，請老師乖乖配合這堂特別輔導課！」',
        '「溫柔的老師臉紅求饒了呢，再收下這最後一記響亮懲罰！」',
      ];
    case 'boss_teacher':
      return [
        '「老師今天自己算錯公式，換學生來上講台發放愛的巴掌！」',
        '「實驗數據大翻車！這幾掌幫老師把化學式重新校正！」',
        '「隨堂測驗不及格的代價，老師也要親自示範挨打喔！」',
        '「粉筆灰先放一邊，乖乖領受這堂課的實作懲罰吧！」',
      ];
    case 'boss_mio':
      return [
        '「電競女神實況翻車現場！聊天室全體見證這記清脆巴掌！」',
        '「手速再快也擋不住八秒連對逆轉，這掌直接衝上發燒影片！」',
        '「麥克風收音超清楚對吧？再補上一記讓彈幕狂刷 666！」',
        '「今天就讓挑戰者接管直播台，幫實況主送上這份震撼教育！」',
      ];
    case 'boss_anchor':
      return [
        '「即時頭條快報：金牌主播收視率破產，現場實況挨打中！」',
        '「導播千萬別切廣告，全國觀眾都在見證這記清脆巴掌！」',
        '「提詞機也救不了這波分差，主播台直接變成懲罰現場！」',
        '「這段高畫質拍打實況，明晚黃金時段記得重播喔！」',
      ];
    case 'boss_kotone':
      return [
        '「再高級的俱樂部也護不住破產的資產，千金小姐請乖乖挨打！」',
        '「連對分數把金卡徹底榨乾啦，這掌讓妳記住挑戰者的實力！」',
        '「高跟靴先站穩囉，接下來這記清脆掌擊可不會手下留情！」',
        '「最後一掌完美收工，多謝千金小姐大方送上的豐富獎金！」',
      ];
    case 'boss_queen':
      return [
        '「連對五題直接攻破殿堂！請女王暫時離開王座領罰吧！」',
        '「星光主舞台今天換人作主，這幾掌幫妳記得挑戰者的名字！」',
        '「再高的底金也擋不住連擊分差，乖乖收下這份逆轉教訓！」',
        '「泳池主場配這記響亮掌印，今天這局勝利屬於我！」',
      ];
    case 'boss_luna':
      return [
        '「星象算錯了吧？換挑戰者來幫占卜師拍打改運囉！」',
        '「塔羅逆位大破產！這記清脆巴掌比水晶球還靈驗呢！」',
        '「紫髮飄起來囉，乖乖在占星舞台領受這堂改運懲罰！」',
        '「最後一掌替妳重置星盤運勢，下次占卜前記得先算算我的連對！」',
      ];
    case 'boss_reina':
      return [
        '「量子系統過載翻車啦！就由我來幫總裁物理降溫重開機！」',
        '「訊號浮動期被八秒連對抓到破綻了吧？這記巴掌精準命中！」',
        '「冷靜的情報總裁臉紅求饒了呢，再補上一記系統校準掌！」',
        '「實驗室全螢幕都在轉播這段懲罰實況，最後一掌完美收工！」',
      ];
    case 'boss_final_random':
      return [
        '「就算是 99% 準確率的隨機王座，一樣照樣拿下破產拍打！」',
        '「正面突破最終試煉！這幾記巴掌寫滿了新科智慧王的榮耀！」',
        '「無論抽出哪位最強對手，今天站到最後的贏家都是我！」',
        '「最後一掌響徹全場！正式登頂超級智慧王最高殿堂！」',
      ];
    default:
      return [
        '手掌高高舉起，「啪！」一聲清脆打在屁股上！',
        '使出一記紮實的掌擊，打得對方臉紅求饒！',
        '掌風俐落揮下，提醒對方下次記得維持連對！',
        '連續拍打節奏不停，全場都在見證這場教訓！',
      ];
  }
}

export const BOSS_PROFILES: BossProfile[] = [
  {
    id: 'boss_mai',
    stageNumber: 1,
    unlockRequirementBossId: null,
    name: '葉月舞',
    title: '風紀體育股長',
    city: '校園社團走廊',
    entryFee: 200,
    startingCash: 500,
    accuracy: 0.65,
    minReactionMs: 2100,
    maxReactionMs: 4200,
    catchphrase: '我最喜歡看挑戰者答錯破產，乖乖站好被我打屁股了！準備好讓屁股接受我的懲罰了嗎？',
    punishLine: '「嘿嘿，超喜歡你屁股的手感！誰叫你失敗破產了呢，再多拍幾下好好記住恥辱吧！」',
    bankruptLine: '「嗚啊⋯⋯我的屁股⋯⋯明明是我最想打別人屁股的，怎麼變成我破產了啦⋯⋯」',
  },
  {
    id: 'boss_student',
    stageNumber: 2,
    unlockRequirementBossId: 'boss_mai',
    name: '蘇晴嵐',
    title: '資優學霸',
    city: '校園圖書館',
    entryFee: 300,
    startingCash: 750,
    accuracy: 0.7,
    minReactionMs: 1900,
    maxReactionMs: 3900,
    catchphrase: '題庫我昨晚剛背完一遍，我會連對所以不要掉以輕心喔！',
    punishLine: '「不好意思～你破產囉！讓我來打你的小屁股幫你提神醒腦！」',
    bankruptLine: '「嗚哇⋯⋯我明明背熟題庫，怎麼還破產了，太丟臉了，我的小屁股啊！」',
  },
  {
    id: 'boss_saori',
    stageNumber: 3,
    unlockRequirementBossId: 'boss_student',
    name: '橘紗織',
    title: '溫柔國語教師',
    city: '學院教職員室',
    entryFee: 450,
    startingCash: 1000,
    accuracy: 0.75,
    minReactionMs: 1700,
    maxReactionMs: 3600,
    catchphrase: '答題就像寫文章一樣講究連貫，一旦答錯可是要接受老師特別輔導的喔。',
    punishLine: '「嘿嘿～老師我已經打過很多學生的屁股了，你不是唯一失敗的，乖乖站好讓小屁股接受這幾下愛的提醒吧。」',
    bankruptLine: '「哎呀⋯⋯不小心被打敗啦，老師也要被打屁股，太害羞了⋯⋯請你手下留情。」',
  },
  {
    id: 'boss_teacher',
    stageNumber: 4,
    unlockRequirementBossId: 'boss_saori',
    name: '顧若琳',
    title: '日系理化老師',
    city: '明星高中教室',
    entryFee: 600,
    startingCash: 1400,
    accuracy: 0.8,
    minReactionMs: 1500,
    maxReactionMs: 3300,
    catchphrase: '答題要穩定連對，分數落後太多可是要上講台被我小懲罰的喔。',
    punishLine: '「我教過的都忘了嗎⋯⋯我要打你的屁股！破產大敗的話老師的懲罰可不輕喔，乖乖站好接受愛的教育！」',
    bankruptLine: '「哎呀⋯⋯沒想到竟然輸給學生這麼多分，真是失態了，我的屁股啊啊啊啊。」',
  },
  {
    id: 'boss_mio',
    stageNumber: 5,
    unlockRequirementBossId: 'boss_teacher',
    name: '神崎澪',
    title: '電競實況女神',
    city: '電競直播攝影棚',
    entryFee: 1000,
    startingCash: 2200,
    accuracy: 0.85,
    minReactionMs: 1300,
    maxReactionMs: 2900,
    catchphrase: '直播間三萬觀眾都在看，你等下準備公開受罰吧！可是很丟臉的喔。',
    punishLine: '「哈哈哈～就說過會被我打敗吧。準備在大家面前被我打屁股吧～這下可是大恥辱喔！」',
    bankruptLine: '「麥克風跟畫面快關掉！我怎麼會破產啦！唉呦⋯⋯我的屁股⋯⋯太丟臉了啦！」',
  },
  {
    id: 'boss_anchor',
    stageNumber: 6,
    unlockRequirementBossId: 'boss_mio',
    name: '溫雪菲',
    title: '金牌主播',
    city: '電視台攝影棚',
    entryFee: 1500,
    startingCash: 3200,
    accuracy: 0.9,
    minReactionMs: 1100,
    maxReactionMs: 2600,
    catchphrase: '全國觀眾都在看，準備好破產受罰吧！你的屁股可是要被全國轉播的喔！',
    punishLine: '「哈哈～收視率爆表！全國都看著你被打屁股，是不是超級羞恥啊？」',
    bankruptLine: '「導播快切畫面⋯⋯啊！我怎麼會在直播上破產，我的屁股⋯⋯不要再看了，太羞恥了！」',
  },
  {
    id: 'boss_kotone',
    stageNumber: 7,
    unlockRequirementBossId: 'boss_anchor',
    name: '白鳥琴音',
    title: '名門千金理事',
    city: '空中私人俱樂部',
    entryFee: 2400,
    startingCash: 4800,
    accuracy: 0.95,
    minReactionMs: 900,
    maxReactionMs: 2300,
    catchphrase: '敢花重金來找我挑戰？輸了可是要留下教訓的喔。',
    punishLine: '「破產的下場，就是由本小姐親手給你教訓吧，你的屁股要留下一輩子的恥辱了。」',
    bankruptLine: '「本小姐的私人資金竟然被榨乾了，屁股也失守了⋯⋯我會記住這次屁股的恥辱的！」',
  },
  {
    id: 'boss_queen',
    stageNumber: 8,
    unlockRequirementBossId: 'boss_kotone',
    name: '伊莉絲',
    title: '知識女王',
    city: '星光榮耀主舞台',
    entryFee: 3500,
    startingCash: 6800,
    accuracy: 0.98,
    minReactionMs: 750,
    maxReactionMs: 2000,
    catchphrase: '敢來挑戰知識女王主場？只要斷一次連擊就準備歸零吧。',
    punishLine: '「輸給女王就別想保留顏面，親手給你最難忘的教訓！」',
    bankruptLine: '「不可能⋯⋯我竟然被打屁股了！」',
  },
  {
    id: 'boss_luna',
    stageNumber: 9,
    unlockRequirementBossId: 'boss_queen',
    name: '月城露娜',
    title: '星象占卜師',
    city: '神秘占星殿堂',
    entryFee: 4200,
    startingCash: 8200,
    accuracy: 0.86,
    accuracyMin: 0.72,
    accuracyMax: 0.99,
    minReactionMs: 700,
    maxReactionMs: 1950,
    catchphrase: '答對率隨星象運勢在 72%～99% 之間浮動，敢賭一把你今天的塔羅運氣嗎？',
    punishLine: '「嘻嘻～星盤早就算到你會破產囉！乖乖站好讓占卜師親手幫你拍打改運吧！」',
    bankruptLine: '「嗚⋯⋯水晶球失靈了啦，怎麼在星象浮動時破產換成我被打屁股啊⋯⋯」',
  },
  {
    id: 'boss_reina',
    stageNumber: 10,
    unlockRequirementBossId: 'boss_luna',
    name: '九條玲奈',
    title: '量子駭客總裁',
    city: '霓虹中控實驗室',
    entryFee: 5000,
    startingCash: 10000,
    accuracy: 0.90,
    accuracyMin: 0.78,
    accuracyMax: 1.0,
    minReactionMs: 650,
    maxReactionMs: 1850,
    catchphrase: '我的量子演算準確率會在 78%～100% 之間即時波動，一旦訊號滿載你將毫無勝算！',
    punishLine: '「哼哼，運算頻率正好衝上 100%！破產的代價就是老實領受這幾記掌擊校準！」',
    bankruptLine: '「警告、防護系統過熱⋯⋯居然在波動期被打到破產受罰，這段畫面不准存檔⋯⋯」',
  },
  {
    id: 'boss_final_random',
    stageNumber: 11,
    unlockRequirementBossId: 'boss_reina',
    name: '終極隨機王座',
    title: '全明星鏡像試煉',
    city: '無盡星輝終點站',
    entryFee: 6000,
    startingCash: 12000,
    accuracy: 0.99,
    isRandomMirrorStage: true,
    minReactionMs: 600,
    maxReactionMs: 1700,
    catchphrase: '最終試煉將隨機抽選全體關主或全體主角之一迎戰，且擁有高達 99% 的極限答對率！',
    punishLine: '「嘻嘻～連最終 99% 試煉都敢硬闖卻破產了，乖乖在全明星面前接受打屁股吧！」',
    bankruptLine: '「竟然能正面突破 99% 準確率的最終王座⋯⋯這場終極懲罰我甘拜下風！」',
  },
];

export function getDefaultCharacterTexts(characterId: string): CharacterDefaultTexts {
  const boss = BOSS_PROFILES.find((b) => b.id === characterId);
  if (boss) {
    return {
      catchphrase: boss.catchphrase,
      winTaunt: boss.punishLine,
      lossTaunt: boss.bankruptLine,
    };
  }
  return (
    DEFAULT_PROTAGONIST_TEXTS[characterId] ?? {
      catchphrase: '八秒快答隨時迎戰！',
      winTaunt: '「連對得分成功，這幾掌收下吧！」',
      lossTaunt: '「一時大意被追過分差了，下次一定討回來！」',
    }
  );
}

const RAW_TRIVIA_BANK: TriviaQuestion[] = [
  {
    id: 'q001',
    category: '生活妙招',
    question: '家裡剪紙、剪包裝袋的「剪刀」用久變鈍時，隨手拿哪一種常見廚房用品剪個幾刀就能簡單磨利刀鋒？',
    options: ['多層鋁箔紙', '濕擦紙巾', '透明保鮮膜', '厚菜瓜海綿'],
    correctIndex: 0,
    explanation: '將多層折疊的鋁箔紙反覆剪成條狀，金屬箔摩擦能微幅拋磨刀刃毛邊，恢復日常裁剪銳利度。',
  },
  {
    id: 'q002',
    category: '科學奧秘',
    question: '南極帝王企鵝在零下數十度的暴風雪中，整個族群會擠成一團並輪流移動位置，這主要是為了什麼？',
    options: ['搶奪身邊食物', '輪流進內圈禦寒', '躲避北極熊獵捕', '進行求偶跳舞'],
    correctIndex: 1,
    explanation: '企鵝群聚取暖時會緩慢像波浪般輪替，確保每隻企鵝都能分攤吹風與進內圈保暖的機會。',
  },
  {
    id: 'q003',
    category: '科學奧秘',
    question: '純水在結冰時會有一個相當罕見卻對地球生命至關重要的反常物理特性，這使得冰塊總能浮在水面上，原因是？',
    options: ['冰塊裡面全包滿氦氣', '冰塊會排斥下方重力', '冰的密度比液態水低', '水底溫度永遠超過百度'],
    correctIndex: 2,
    explanation: '水在 4°C 時密度最大，結冰後氫鍵形成空曠六角晶格使體積膨脹、密度降低（約 0.917），所以冰浮在水表隔絕寒氣讓水下魚蝦得以過冬。',
  },
  {
    id: 'q004',
    category: '生活妙招',
    question: '冰箱打開時總覺得混雜著各種剩菜氣味，下列哪一種常見材料放進透氣小碗擺在冰箱角落，吸除異味的效果公認最好？',
    options: ['一碗純白米飯', '切成片的生洋蔥', '幾顆未開封冰糖', '乾燥咖啡渣或小蘇打'],
    correctIndex: 3,
    explanation: '小蘇打粉能中和酸性食物腐敗氣味，徹底烤乾或曬乾的咖啡渣孔隙多、吸附異味極佳，記得定期更換避免發霉。',
  },
  {
    id: 'q005',
    category: '體育競技',
    question: 'F1 一級方程式賽車比賽進行期間，賽道旁工作人員揮動大家最常見、象徵「本場賽事正式結束、衝線完賽」的旗幟圖案是？',
    options: ['黑白方格旗', '紅白條紋旗', '純綠色旗幟', '藍黃交叉旗'],
    correctIndex: 0,
    explanation: '黑白方格旗（Checkered Flag）在領先車手完成全部圈數衝過終點線時揮舞，代表比賽正式結束，紅旗則代表事故立即暫停賽事。',
  },
  {
    id: 'q006',
    category: '科學奧秘',
    question: '舞台製造白色煙霧或冰淇淋保冷常使用的「乾冰」，在常溫下直接昇華不會變成液體水，它的真實化學成分是？',
    options: ['零下 100 度的純冰塊', '固態二氧化碳', '固態液態氮', '壓縮水蒸氣'],
    correctIndex: 1,
    explanation: '乾冰是二氧化碳在低溫（約 -78.5°C）凝華而成的固體，昇華時強力吸熱使空氣水氣凝結成白霧。',
  },
  {
    id: 'q007',
    category: '台灣美食',
    question: '台灣冬令進補代表料理「麻油雞」，下鍋乾煸老薑時傳統會選用哪一種麻油，才能炒出厚實濃郁的溫補香氣？',
    options: ['白麻油', '橄欖油', '黑麻油', '椰子油'],
    correctIndex: 2,
    explanation: '黑芝麻低溫焙炒壓榨出的黑麻油（胡麻油）香氣濃郁且性溫，最適合與老薑、米酒搭配烹調麻油雞。',
  },
  {
    id: 'q008',
    category: '體育競技',
    question: '棒球比賽中最激動人心的「滿貫全壘打（Grand Slam）」，是指在什麼壘包狀況下擊出全壘打、可一口氣為球隊灌進幾分？',
    options: ['壘上無人，得 1 分', '得 5 分並提前結束', '一三壘有人，得 3 分', '滿壘時轟出，得 4 分'],
    correctIndex: 3,
    explanation: '一、二、三壘皆有跑者（滿壘）時擊出全壘打，三名跑者連同打者本人全部跑回本壘，單棒攻下上限 4 分！',
  },
  {
    id: 'q009',
    category: '世界奇觀',
    question: '義大利著名地標「比薩斜塔」並不是設計師故意蓋歪的，它早在 12 世紀蓋到第三層時就開始傾斜的最主要原因是什麼？',
    options: ['軟土層與地基過淺', '強烈大地震震歪', '戰火砲擊損毀地基', '上方鐘樓重量失衡'],
    correctIndex: 0,
    explanation: '比薩當地軟土沖積地層支撐力不足加上僅深 3 公尺的淺層地基，導致塔身才蓋幾層便開始往南側下陷傾斜。',
  },
  {
    id: 'q010',
    category: '體育競技',
    question: '奧運與國際田徑場標準橢圓形塑膠跑道中，最內圈（第一道）完整跑完一圈的距離剛好是多少公尺？',
    options: ['200 公尺', '400 公尺', '500 公尺', '800 公尺'],
    correctIndex: 1,
    explanation: '標準田徑場內圈周長固定為 400 公尺，因此 400 公尺賽跑剛好繞操場一圈（外圈選手起跑線需前移補償距離）。',
  },
  {
    id: 'q011',
    category: '音樂影視',
    question: '2019 年上映、由奉俊昊執導並創下奧斯卡史上首部奪得「最佳影片」大獎的非英語電影是哪一部韓國作品？',
    options: ['《屍速列車》', '《魷魚遊戲》', '《寄生上流》', '《分手的決心》'],
    correctIndex: 2,
    explanation: '《寄生上流》（Parasite）橫掃第 92 屆奧斯卡最佳影片、最佳導演、最佳原創劇本與最佳國際電影。',
  },
  {
    id: 'q012',
    category: '自然生態',
    question: '長頸鹿擁有長達兩公尺的修長脖子方便啃食高處樹梢，令人驚訝的是牠脖子裡的「頸椎骨」共有幾節？',
    options: ['共有 28 節頸椎', '只有 1 根整條長骨', '共有 42 節頸椎', '和人一樣共 7 節'],
    correctIndex: 3,
    explanation: '絕大多數哺乳動物包含長頸鹿與人類都剛好有 7 節頸椎，只是長頸鹿每一節頸椎骨都極度拉長至二十多公分。',
  },
  {
    id: 'q013',
    category: '世界奇觀',
    question: '位於美國亞利桑那州、長達四百四十多公里且地層岩壁呈現紅橘漸層的「大峽谷」，主要是被哪一條大河經數百萬年切穿形成？',
    options: ['科羅拉多河', '密西西比河', '亞馬遜河', '哈德遜河'],
    correctIndex: 0,
    explanation: '隨著科羅拉多高原地殼隆起，科羅拉多河不斷向下侵蝕，把跨越近二十億年地質歷史的岩層清晰展現在大峽谷兩壁。',
  },
  {
    id: 'q014',
    category: '自然生態',
    question: '無尾熊幾乎一整天都待在樹上睡覺與進食，牠們的日常主食幾乎只靠哪一種含有微毒生物鹼的樹葉維生？',
    options: ['相思樹葉', '尤加利葉', '楓香嫩葉', '構樹葉片'],
    correctIndex: 1,
    explanation: '尤加利樹葉營養價值偏低且含毒素，無尾熊擁有極長的盲腸可分解毒素，並靠長時間睡眠節省熱量消耗。',
  },
  {
    id: 'q015',
    category: '歷史秘辛',
    question: '1969 年 7 月美國「阿波羅 11 號」任務成功登陸月球，第一個踩上月球表面並說出「這是我的一小步，卻是人類的一大步」的太空人是？',
    options: ['艾德林', '柯林斯', '阿姆斯壯', '加加林'],
    correctIndex: 2,
    explanation: '尼爾・阿姆斯壯與巴茲・艾德林駕駛「鷹號」登月艙降落於寧靜海，邁克爾・柯林斯則駕駛指揮艙繞月接應。',
  },
  {
    id: 'q016',
    category: '體育競技',
    question: '職業拳擊或綜合格鬥（MMA）賽事轉播中最常聽到的勝負結果縮寫「KO」，原本是哪一個英文單字（片語）的簡稱？',
    options: ['King Over', 'Keep Out', 'Kick Off', 'Knockout'],
    correctIndex: 3,
    explanation: 'Knockout（擊倒）意指對手被擊倒後無法於裁判數秒內起身再戰；若由裁判主動終止比賽則稱為 TKO（技術擊倒）。',
  },
  {
    id: 'q017',
    category: '世界奇觀',
    question: '美國亞利桑那州壯闊深邃的「大峽谷（Grand Canyon）」，在長達數百萬年地質史中主要是由哪一條河川不斷切割侵蝕而成？',
    options: ['科羅拉多河', '密西西比河', '尼亞加拉河', '哥倫比亞河'],
    correctIndex: 0,
    explanation: '科羅拉多河隨著高原抬升持續向下切蝕岩層，揭露出跨越十幾億年的地球岩層歷史。',
  },
  {
    id: 'q018',
    category: '歷史秘辛',
    question: '1961 年 4 月 12 日搭乘蘇聯「東方一號」太空船繞行地球一圈、成為人類史上第一位進入外太空的太空人是誰？',
    options: ['阿姆斯壯', '加加林', '約翰・葛倫', '泰勒斯可娃'],
    correctIndex: 1,
    explanation: '尤里・加加林的 108 分鐘歷史性太空飛行成為太空時代里程碑，他在軌道上留下名言：「地球是藍色的。」',
  },
  {
    id: 'q019',
    category: '財經邏輯',
    question: '股市投資人常講的「複利效應」，之所以能長期發揮雪球越滾越大的威力，最關鍵的機制是每一期的利息收益會如何處理？',
    options: ['全部領出現金花掉', '自動拿去折抵手續費', '併入本金再生新利息', '只計算原始固定本金'],
    correctIndex: 2,
    explanation: '複利會把上一期產生的股息或利息再投入成為下一期的本金一起生息，隨著投資年數拉長會呈現指數級加速成長曲線。',
  },
  {
    id: 'q020',
    category: '歷史秘辛',
    question: '1519 年起率領西班牙船隊向西航行，雖在中途於菲律賓不幸陣亡，但其船隊剩餘船員仍堅持完成人類首次「環球航行」的航海家是？',
    options: ['達伽馬', '哥倫布', '庫克船長', '麥哲倫'],
    correctIndex: 3,
    explanation: '費迪南・麥哲倫船隊歷時三年（1519–1522），最終由艾爾卡諾率「維多利亞號」倖存船員回到西班牙，直接實證地球為圓形。',
  },
  {
    id: 'q021',
    category: '宇宙天文',
    question: '現代宇宙學認為我們的宇宙大約在 138 億年前由一個極高密度與高溫狀態急速膨脹誕生，該理論稱為？',
    options: ['大霹靂理論', '穩態宇宙論', '地心說理論', '平行宇宙假說'],
    correctIndex: 0,
    explanation: '大霹靂理論（Big Bang）獲得宇宙膨脹觀測與宇宙微波背景輻射證據強力支持。',
  },
  {
    id: 'q022',
    category: '台灣美食',
    question: '嘉義代表性庶民美食「火雞肉飯」之所以香味逼人，除了撕絲火雞肉之外，淋在白飯上的關鍵油脂香氣通常是什麼？',
    options: ['麻油與米酒', '火雞油與油蔥酥', '黑松露橄欖油', '奶油白醬汁'],
    correctIndex: 1,
    explanation: '香噴噴的火雞油或豬油搭配炸到金黃酥脆的紅蔥頭油蔥酥醬汁，是嘉義火雞肉飯的靈魂所在。',
  },
  {
    id: 'q023',
    category: '世界奇觀',
    question: '位於義大利首都羅馬、於西元 80 年落成並曾舉行角鬥士決鬥與戲劇表演的橢圓形古羅馬巨型建築稱作？',
    options: ['比薩斜塔群', '帕德嫩神廟', '羅馬競技場', '龐貝大浴場'],
    correctIndex: 2,
    explanation: '羅馬競技場（Colosseum）曾可容納五萬名以上觀眾，內部還有精密的地下升降機關讓猛獸與角鬥士登場。',
  },
  {
    id: 'q024',
    category: '自然生態',
    question: '高聳入雲的「竹子」雖然常被當作建材與工藝原料，但在現代植物學親緣分類裡，竹子其實屬於哪一科的巨大植物？',
    options: ['松柏杉木裸子植物', '豆科蔓藤類喬木', '棕櫚科無分支木本', '禾本科大型草類'],
    correctIndex: 3,
    explanation: '竹子與稻米、小麥、甘蔗一樣屬於單子葉禾本科草本植物，莖部中空有節且不會產生樹木般的年輪次生增粗。',
  },
  {
    id: 'q025',
    category: '科學奧秘',
    question: '化學元素週期表中排列在最左上角第 1 號（原子序 1）、同時也是全宇宙含量最豐富的最輕元素是什麼？',
    options: ['氫', '氧', '氦', '鋰'],
    correctIndex: 0,
    explanation: '氫（H）原子結構最簡單（通常只有一個質子與一個電子），約占宇宙總正常物質質量的 75%。',
  },
  {
    id: 'q026',
    category: '世界奇觀',
    question: '西班牙巴塞隆納自 1882 年動工蓋了超過一世紀仍令世人驚嘆、由建築鬼才高第設計的大教堂是哪一座？',
    options: ['巴黎聖母院', '聖家堂', '米蘭大教堂', '科隆大教堂'],
    correctIndex: 1,
    explanation: '聖家堂（Sagrada Família）結合大自然幾何美學，未完工即被列為聯合國世界遺產。',
  },
  {
    id: 'q027',
    category: '生活妙招',
    question: '食品包裝上的「有效日期」與「賞味期限（最佳食用期）」在法規與概念上有什麼差別？',
    options: ['兩者意義完全相同', '過了賞味就變劇毒', '安全期限與風味期', '有效日期只限罐頭'],
    correctIndex: 2,
    explanation: '台灣食藥署規定包裝須標「有效日期」，過期不宜食用；日系「賞味期限」則指品質與風味最佳期間。',
  },
  {
    id: 'q028',
    category: '音樂影視',
    question: '標準 88 鍵鋼琴的音域從最低音到最高音，一共橫跨了幾個完整的「八度」再多一點？',
    options: ['5 個多八度', '10 個多八度', '12 個多八度', '7 個多八度'],
    correctIndex: 3,
    explanation: '標準 88 鍵鋼琴共有 7 又 1/4 個八度（7 個八度又多 3 個音，從 A0 到 C8）。',
  },
  {
    id: 'q029',
    category: '財經邏輯',
    question: '機率直覺陷阱：如果一枚完全公正的硬幣連續 4 次擲出正面，那麼緊接著第 5 次投擲出現「反面」的理論機率是多少？',
    options: ['依然是 50%', '低於 20%', '遠高於 50%', '100% 出反面'],
    correctIndex: 0,
    explanation: '公正硬幣沒有記憶力，每次拋擲皆為統計上的獨立事件（1/2 = 50%），以為連正後面易出反面稱為「賭徒謬誤」。',
  },
  {
    id: 'q030',
    category: '歷史秘辛',
    question: '1945 年 8 月第二次世界大戰進入尾聲，美軍對日本哪兩座城市投下人類實戰史唯二的原子彈，加速戰爭結束？',
    options: ['東京與大阪', '廣島與長崎', '京都與神戶', '橫濱與名古屋'],
    correctIndex: 1,
    explanation: '美軍分別於 1945 年 8 月 6 日與 9 日轟炸廣島及長崎，日本隨後於 8 月 15 日宣布無條件投降。',
  },
  {
    id: 'q031',
    category: '體育競技',
    question: '桌球（乒乓球）現行國際規則中，每一局通常先得幾分且領先 2 分即可贏下該局？',
    options: ['21 分', '15 分', '11 分', '25 分'],
    correctIndex: 2,
    explanation: '桌球自 2001 年起由 21 分制改為每局 11 分制，使比賽節奏更緊湊刺激。',
  },
  {
    id: 'q032',
    category: '音樂影視',
    question: '台灣音樂盛事「金曲獎」歷史上，獲得最多次「最佳華語男歌手獎」的歌手是哪兩位保持紀錄？',
    options: ['林俊傑與韋禮安', '周杰倫與王力宏', '張學友與陶喆', '殷正洋與陳奕迅'],
    correctIndex: 3,
    explanation: '殷正洋與陳奕迅皆曾三度奪得金曲獎最佳國語/華語男歌手獎（各 3 座），並列紀錄保持人。',
  },
  {
    id: 'q033',
    category: '自然生態',
    question: '乾燥地帶流沙在季風長期吹拂下容易侵蝕農田村落，環境工程上最能持久固定沙丘、阻止沙漠化擴散的生態方法是？',
    options: ['種植耐旱固沙植物', '全面鋪設柏油路', '每天噴灑大量自來水', '堆疊大量玻璃碎片'],
    correctIndex: 0,
    explanation: '以草方格搭配梭梭樹、黃柳或台灣常見的馬鞍藤與木麻黃防風林，能以深廣根系鎖住沙土並降低地表風速。',
  },
  {
    id: 'q034',
    category: '科學奧秘',
    question: '北極熊雖然看起來全身雪白，但牠們的毛髮在顯微鏡下其實是什麼顏色，且皮膚是什麼顏色？',
    options: ['白色實心毛＋粉紅皮膚', '透明中空毛＋黑色皮膚', '淺黃毛＋藍色皮膚', '銀灰毛＋白色皮膚'],
    correctIndex: 1,
    explanation: '北極熊毛髮透明中空能散射光線呈現白色並保溫，底下的皮膚其實是黑色以利吸收太陽熱能。',
  },
  {
    id: 'q035',
    category: '生活妙招',
    question: '切洋蔥時容易刺激眼睛流淚，下列哪一種處理小妙招最有助於減少刺激性揮發物質？',
    options: ['邊切邊吹熱風', '先塗抹胡椒粉', '冷藏或沾水切', '用鈍刀壓碎切'],
    correctIndex: 2,
    explanation: '冷藏降溫可降低促淚酶活性並減少硫化物揮發速度，水洗刀具也能吸附部分氣體。',
  },
  {
    id: 'q036',
    category: '自然生態',
    question: '橫越沙漠的單峰或雙峰駱駝能長時間不喝水也不進食，那高高隆起的「駝峰」裡其實儲存了哪一種主要物質？',
    options: ['含氧氣泡軟骨囊', '一公噸純淨礦泉水', '壓縮乾燥青草纖維', '高能量脂肪組織'],
    correctIndex: 3,
    explanation: '駝峰儲存大量濃縮脂肪，既能代謝產生能量與水氣副產物，又集中隔絕在背部避免全身發熱排汗流失水分。',
  },
  {
    id: 'q037',
    category: '台灣美食',
    question: '經典客家菜「客家小炒」講求鹹香下飯，傳統必備的四樣固定食材為五花肉、豆干、芹菜以及哪一種乾貨海味？',
    options: ['乾魷魚', '海帶結', '鹹魚乾', '乾干貝'],
    correctIndex: 0,
    explanation: '過去客家人常在拜拜後將祭祀用的三牲（豬肉、魷魚泡發切條）加上豆干與芹菜快炒，成就這道經典名菜。',
  },
  {
    id: 'q038',
    category: '台灣美食',
    question: '高雄「旗山老街」在日治時期曾經享有「香蕉王國」核心產區美譽，至今當地仍盛行以哪一種水果開發蛋捲、冰棒等伴手禮？',
    options: ['芒果', '香蕉', '蓮霧', '釋迦'],
    correctIndex: 1,
    explanation: '高雄旗山因氣候土質佳，過去大量外銷香蕉至日本並帶動地方繁榮，被譽為香蕉重鎮。',
  },
  {
    id: 'q039',
    category: '財經邏輯',
    question: '存股投資人計算一檔股票的「現金殖利率」時，通常是拿「每股每年配發的現金股利」除以哪一個數字？',
    options: ['公司總市值', '公司總員工數', '每股股價', '銀行定存利率'],
    correctIndex: 2,
    explanation: '現金殖利率 = 現金股利 ÷ 每股股價（現價或買進成本價）× 100%，代表投入該股每年配息報酬率。',
  },
  {
    id: 'q040',
    category: '台灣美食',
    question: '台中知名伴手禮「太陽餅」外皮層層酥鬆，裡面那層香甜不膩且略帶軟 Q 感的白色內餡主要是用什麼熬製？',
    options: ['奶油乳酪', '白豆沙混冬瓜', '練乳麻糬', '麥芽糖'],
    correctIndex: 3,
    explanation: '傳統台中太陽餅以酥油油皮包覆麥芽糖與豬油／奶油調製的麥芽糖餡，配熱茶吃最絕配。',
  },
  {
    id: 'q041',
    category: '財經邏輯',
    question: '當中央銀行為了對抗過熱的通貨膨脹而宣布「升息」（調高政策基準利率）時，對於背負浮動利率房貸的民眾最直接的財務影響為何？',
    options: ['每月房貸利息負擔增加', '房貸本金自動打九折', '政府免費幫還一半利息', '房貸年限自動縮短一半'],
    correctIndex: 0,
    explanation: '升息提高資金借貸成本，有利定存族利息增加，但對房貸或車貸族而言每月要繳的利息支出會變多。',
  },
  {
    id: 'q042',
    category: '歷史秘辛',
    question: '中國東漢時期曾擔任尚方令並總結改良植物纖維工藝，利用樹皮、麻頭、破布與舊漁網大幅降低書寫材料成本的「造紙術」推手是？',
    options: ['畢昇', '蔡倫', '張衡', '祖沖之'],
    correctIndex: 1,
    explanation: '蔡倫於東漢和帝時期系統改良造紙流程（「蔡侯紙」），使輕便廉價的紙張得以取代笨重竹簡與昂貴絲帛，加速人類知識傳播。',
  },
  {
    id: 'q043',
    category: '歷史秘辛',
    question: '1903 年 12 月 17 日在美國北卡羅萊納州小鷹鎮成功試飛「飛行者一號」，完成人類史上首次有動力受控飛行的是誰？',
    options: ['達文西氏', '愛迪生氏', '萊特兄弟', '林白先生'],
    correctIndex: 2,
    explanation: '萊特兄弟（奧維爾與威爾伯）首次飛行雖僅維持 12 秒飛了 36 公尺，卻真正打開人類征服藍天的航空時代。',
  },
  {
    id: 'q044',
    category: '歷史秘辛',
    question: '1974 年在中國陝西西安附近農民打井時意外挖掘出來，震驚世界考古學界的龐大陪葬軍陣遺跡是？',
    options: ['三星堆青銅面具', '唐代乾陵石人', '明十三陵地宮', '秦始皇兵馬俑'],
    correctIndex: 3,
    explanation: '秦始皇陵兵馬俑坑埋藏數千尊與真人等高、神情與髮型各異的陶俑陶馬與青銅兵器，被譽為世界第八大奇蹟。',
  },
  {
    id: 'q045',
    category: '生活妙招',
    question: '剛買來的整串新鮮檸檬擠汁前總是硬邦邦擠不出幾滴，擠汁前多做哪個動作可以大幅增加出汁量？',
    options: ['桌上用力滾壓或溫水泡', '放進冷凍庫冰兩天', '用砂紙把外皮磨薄', '泡在冰鹽水一個小時'],
    correctIndex: 0,
    explanation: '將檸檬放在桌面用手掌邊壓邊滾動（或微波加熱約 10 秒）能破壞內部果囊壁，讓檸檬汁一次大量釋放。',
  },
  {
    id: 'q046',
    category: '宇宙天文',
    question: '太陽核心每秒鐘都在進行哪一種高溫高壓物理反應，把氫轉變成氦並釋放驚人的光和熱？',
    options: ['化學燃燒反應', '核融合反應', '核分裂反應', '地熱對流'],
    correctIndex: 1,
    explanation: '恆星主要依靠核心的氫核融合反應產生龐大能量，與人類目前核電廠使用的核分裂不同。',
  },
  {
    id: 'q047',
    category: '歷史秘辛',
    question: '明朝永樂年間派遣鄭和率領龐大船隊「七下西洋」，船隊最遠曾經抵達非洲哪一帶？',
    options: ['南非好望角', '西非迦納海岸', '東非沿海一帶', '北非摩洛哥'],
    correctIndex: 2,
    explanation: '鄭和船隊跨越印度洋，最遠抵達紅海與東非索馬利亞、肯亞沿岸等地並帶回長頸鹿等貢品。',
  },
  {
    id: 'q048',
    category: '宇宙天文',
    question: '土星最大的衛星「泰坦（土衛六）」也是太陽系中唯一擁有濃厚大氣層且表面存在液態湖泊與降雨的衛星，它的湖泊成分主要是？',
    options: ['低溫純淨液態氧', '高濃度液態鹽水', '滾燙熔融液態硫', '液態甲烷與乙烷'],
    correctIndex: 3,
    explanation: '泰坦表面溫度低至約攝氏零下 179 度，冰岩構成陸地，而低溫下呈液態的甲烷與乙烷則形成了當地的河流與海洋。',
  },
  {
    id: 'q049',
    category: '自然生態',
    question: '海龜媽媽上岸挖洞產卵埋好蛋後就會游回大海；決定窩裡小海龜最終孵化成公龜或母龜的關鍵自然因素是？',
    options: ['沙堆孵育溫度高低', '潮汐漲落海水鹹度', '蛋殼表面斑點大小', '母龜產卵前吃的食物'],
    correctIndex: 0,
    explanation: '海龜與多種鱷魚採用「溫度決定性別」機制，沙坑溫度較高時容易孵出雌龜，溫度較低時則容易孵出雄龜。',
  },
  {
    id: 'q050',
    category: '音樂影視',
    question: '迪士尼動畫《冰雪奇緣》中唱遍大街小巷的神曲《Let It Go》，主角艾莎在演唱這首歌的同時用魔法建造了什麼東西？',
    options: ['一座熱帶大花園', '一座冰雪大城堡', '一艘巨大海盜船', '一條彩虹天梯橋'],
    correctIndex: 1,
    explanation: '艾莎卸下長期壓抑的恐懼後，在北山上高唱並釋放全部冰霜魔法，為自己築起一座璀璨晶瑩的冰宮並變身女王。',
  },
  {
    id: 'q051',
    category: '音樂影視',
    question: '流行樂團「五月天」於 2004 年發行、收錄《倔強》與《孫悟空》等經典歌曲並唱響華人搖滾熱潮的代表專輯名稱是？',
    options: ['《愛情萬歲》', '《後青春期的詩》', '《神的孩子都在跳舞》', '《第二人生》'],
    correctIndex: 2,
    explanation: '五月天第五張錄音室專輯《神的孩子都在跳舞》囊括眾多熱血與勵志經典，在 2000 年代影響深遠。',
  },
  {
    id: 'q052',
    category: '歷史秘辛',
    question: '古代美索不達米亞兩河流域蘇美爾人發明、使用削尖蘆葦桿壓印在濕泥板上再曬乾的世界最古老文字系統之一稱為？',
    options: ['甲骨文', '腓尼基字母', '瑪雅文字', '楔形文字'],
    correctIndex: 3,
    explanation: '因筆畫頭粗尾細像木楔般銳利而被稱為「楔形文字」，最早主要用來記錄糧食帳目與法典。',
  },
  {
    id: 'q053',
    category: '自然生態',
    question: '台灣北海岸野柳地質公園知名的「女王頭」、燭台石等奇特蕈狀岩景觀，主要是海浪侵蝕加上哪種自然作用雕塑而成？',
    options: ['岩層軟硬差別侵蝕', '海底珊瑚向上推擠', '遠古冰河滑動摩擦', '火山熔岩急速冷卻'],
    correctIndex: 0,
    explanation: '野柳岩石上方含較多鈣質而堅硬不易受損，下方砂岩層較鬆軟易被海風與海水沖蝕，長久累積形成頂大底細的蕈狀奇岩。',
  },
  {
    id: 'q054',
    category: '世界奇觀',
    question: '被譽為「天空之城」、隱身在安地斯山脈雲霧中的古印加帝國遺跡「馬丘比丘」位於哪個國家？',
    options: ['墨西哥', '秘魯', '智利', '哥倫比亞'],
    correctIndex: 1,
    explanation: '馬丘比丘位於秘魯庫斯科西北方的安地斯山脊上，是世界新七大奇蹟之一。',
  },
  {
    id: 'q055',
    category: '財經邏輯',
    question: '心理學與經濟決策常提到的「沈沒成本謬誤（Sunk Cost Fallacy）」是指哪一種行為？',
    options: ['將錢存進海底銀行', '只買市場最便宜的商品', '因已投入成本捨不得停損', '完全忽略未來通貨膨脹'],
    correctIndex: 2,
    explanation: '例如難看的電影因已花錢買票而硬坐完、或虧損投資不願停損，理性決策應著眼未來而非過去已花費的成本。',
  },
  {
    id: 'q056',
    category: '財經邏輯',
    question: '在市場交易裡，如果某家大宗商品公司或投資團隊只看好未來價格「會下跌」而先借入資產賣出、等跌價再買回賺價差的策略稱作？',
    options: ['買進做多', '長期存股', '定期定額', '放空做空'],
    correctIndex: 3,
    explanation: '放空（Short Selling）是「先在高價借券賣出、待價格崩跌後低價買回還券」賺取下跌段價差，但看錯方向虧損風險極高。',
  },
  {
    id: 'q057',
    category: '生活妙招',
    question: '日常保養皮鞋或真皮包包若不小心淋到小雨變濕，回家後絕對「不能」用什麼方式急救乾燥，以免皮革龜裂變硬？',
    options: ['高溫吹風機熱風狂烘', '陰涼處塞報紙陰乾', '以乾棉布輕輕按壓吸濕', '置於除濕機附近緩慢乾'],
    correctIndex: 0,
    explanation: '高溫熱風與烈日直曬會快速抽乾皮革纖維中的油脂與水分，導致皮面收縮變脆龜裂，應以乾布吸乾後陰乾並補上保養油。',
  },
  {
    id: 'q058',
    category: '體育競技',
    question: '關於職業籃球「NBA 三分線」與奧運「FIBA 國際籃球三分線」頂弧距離籃框中心點的比較，下列敘述何者正確？',
    options: ['兩者距離完全一樣', 'NBA 三分線距離較遠', '國際賽三分線距離較遠', 'NBA 沒有底角三分線'],
    correctIndex: 1,
    explanation: 'NBA 三分線更遠（弧頂約 7.24 公尺，FIBA 約 6.75 公尺），這也是部分射手打國際賽命中率更高的原因之一。',
  },
  {
    id: 'q059',
    category: '世界奇觀',
    question: '印度阿格拉著名白色大理石建築「泰姬瑪哈陵」，是蒙兀兒皇帝為了紀念誰而耗時二十餘年興建？',
    options: ['開國國王', '母親太后', '摯愛皇后', '陣亡將軍'],
    correctIndex: 2,
    explanation: '沙賈汗皇帝為紀念摯愛皇后慕塔芝・瑪哈而建，被譽為世界最美愛情建築。',
  },
  {
    id: 'q060',
    category: '體育競技',
    question: '現行國際奧會制度下，夏季奧運與冬季奧運各自是每隔幾年舉辦一次，且兩者之間會相隔多久輪流登場？',
    options: ['各每 2 年辦一次', '夏 4 年冬 8 年一次', '每年夏冬各舉辦一次', '各每 4 年、錯開 2 年'],
    correctIndex: 3,
    explanation: '夏奧與冬奧各自每 4 年舉辦一次，但自 1994 年起兩者錯開為相隔兩年交替舉行。',
  },
  {
    id: 'q061',
    category: '體育競技',
    question: '現代「夏季奧林匹克運動會」固定每四年舉辦一次，而第一屆重啟的現代奧運會於 1896 年在古代奧運發源地的哪座城市舉行？',
    options: ['希臘雅典', '義大利羅馬', '英國倫敦', '法國巴黎'],
    correctIndex: 0,
    explanation: '在法國教育家顧拜旦倡議下，第一屆現代奧運於 1896 年重返希臘雅典舉行，共有十四個國家的男運動員共襄盛舉。',
  },
  {
    id: 'q062',
    category: '台灣美食',
    question: '台灣傳統喜餅或伴手禮的「傳統鳳梨酥」，過去內餡為了兼顧口感與成本，常會混入哪一種瓜類熬煮？',
    options: ['絲瓜', '冬瓜', '苦瓜', '木瓜'],
    correctIndex: 1,
    explanation: '傳統台式鳳梨酥常以冬瓜醬搭配鳳梨餡調整甜度與綿密口感，近年則另有 100% 土鳳梨酥流派。',
  },
  {
    id: 'q063',
    category: '台灣美食',
    question: '台南安平與府城經典點心「蝦捲」外皮酥脆、內含鮮甜火燒蝦與青蔥荸薺，傳統包裹餡料的外層薄膜常使用什麼食材？',
    options: ['鮮嫩海苔片', '高麗菜葉片', '豬網油與腐皮', '薄蛋餅皮片'],
    correctIndex: 2,
    explanation: '古早味台南蝦捲以豬腹網膜（豬網油）或豆皮（腐皮）捲起新鮮蝦仁與魚漿後沾粉油炸，外衣薄脆不油膩。',
  },
  {
    id: 'q064',
    category: '財經邏輯',
    question: '連鎖咖啡店推出週年慶「指定飲品買二送一」（三杯同價），換算下來相當於平均每一杯大約打了幾折？',
    options: ['約 8 折', '約 5 折', '約 75 折', '約 67 折'],
    correctIndex: 3,
    explanation: '用 2 杯的價錢買到 3 杯，實際支付比例為 2 ÷ 3 ≈ 66.7%，約等於打 67 折（約 6.67 折）。',
  },
  {
    id: 'q065',
    category: '音樂影視',
    question: '流行樂團常用的「爵士鼓」中，擺放在地上並用右腳踩踏板擊打、發出全套鼓組最渾厚低音拍點的大鼓叫什麼？',
    options: ['底鼓', '鈴鼓', '銅鈸', '小鼓'],
    correctIndex: 0,
    explanation: '底鼓（大鼓，Bass Drum / Kick）提供低頻律動基石，與小鼓（Snare）交錯構成現代流行與搖滾節奏骨幹。',
  },
  {
    id: 'q066',
    category: '財經邏輯',
    question: '企業營運計算「毛利率」時，公式裡的「營業毛利」是指營業收入減去哪一項支出後所得出的金額？',
    options: ['全體股東現金股利', '銷貨生產直接成本', '去年繳交的所得稅', '董事長私人旅遊費'],
    correctIndex: 1,
    explanation: '營業毛利 ＝ 營業收入 − 銷貨成本（原物料、製造人工等直接成本）；毛利率高低能看出產品本身的定價權與競爭力。',
  },
  {
    id: 'q067',
    category: '自然生態',
    question: '世界上有超過四分之三的活火山與八至九成的強震都集中發生在同一條馬蹄形板塊交界帶上，這條地帶俗稱？',
    options: ['地中海綠洲地震帶', '東非大裂谷靜止帶', '環太平洋火山火環', '大西洋平緩中洋脊'],
    correctIndex: 2,
    explanation: '環太平洋火山帶（Ring of Fire）因太平洋板塊四周劇烈隱沒碰撞，包含日本、台灣、智利與美國西岸皆位於其中。',
  },
  {
    id: 'q068',
    category: '體育競技',
    question: '奧運游泳比賽裡的「自由式」項目，在正式規則上其實意味著什麼？',
    options: ['只限游捷泳姿勢', '每 50 公尺換姿', '須雙腳綁住游泳', '泳姿幾乎不限制'],
    correctIndex: 3,
    explanation: '「自由式」本意是泳姿自由選擇，只是因為捷泳速度最快，所有選手都會游捷泳。',
  },
  {
    id: 'q069',
    category: '體育競技',
    question: '網球比賽的單局計分方式別具一格，從 0 分（Love）開始，該局贏得前三個分數依序唸作什麼？',
    options: ['15、30、40', '10、20、30', '1、2、3', '25、50、75'],
    correctIndex: 0,
    explanation: '網球計分為 0 → 15 → 30 → 40 → 獲勝，若雙方戰成 40:40 平手則稱為 Deuce（丟士），須連贏兩分才算勝局。',
  },
  {
    id: 'q070',
    category: '財經邏輯',
    question: '投資理財常利用「定期定額」在股市下跌買進更多單位、漲回時獲利的現象，常被畫成什麼形狀的曲線？',
    options: ['死亡交叉線', '微笑曲線', '垂直斷崖線', '螺旋線'],
    correctIndex: 1,
    explanation: '在價格先跌後漲呈 V 或 U 型時持續定期扣款，低檔累積低成本籌碼，反彈後更快轉虧為盈，稱為微笑曲線。',
  },
  {
    id: 'q071',
    category: '科學奧秘',
    question: '生物體遺傳物質 DNA 在細胞內呈現的經典立體結構是由哪兩位科學家於 1953 年共同提出？',
    options: ['巴斯德與孟德爾', '牛頓與虎克', '華生與克里克', '達爾文與拉馬克'],
    correctIndex: 2,
    explanation: '華生與克里克結合羅莎琳・富蘭克林的 X 光繞射照片，發表了 DNA 雙螺旋模型。',
  },
  {
    id: 'q072',
    category: '自然生態',
    question: '每年國慶前後十月間，在屏東滿州鄉與墾丁社頂公園天空形成壯觀「鷹河」過境南飛的代表性猛禽候鳥是？',
    options: ['黑面琵鷺', '魚鷹翠鳥', '台灣藍鵲', '灰面鵟鷹'],
    correctIndex: 3,
    explanation: '灰面鵟鷹俗稱「國慶鳥」，每年十月中旬大規模集結恆春半島乘熱氣流南飛菲律賓度冬，隔年三月再北返。',
  },
  {
    id: 'q073',
    category: '宇宙天文',
    question: '太陽系八大行星大多由西向東自轉，唯獨哪一顆類地行星呈現「由東向西」逆向自轉（太陽從西邊升起）？',
    options: ['金星', '水星', '火星', '土星'],
    correctIndex: 0,
    explanation: '金星的自轉方向與公轉相反，而且自轉一圈（約 243 地球日）比它繞太陽公轉一圈（約 225 日）還久！',
  },
  {
    id: 'q074',
    category: '台灣美食',
    question: '宜蘭羅東夜市及辦桌料理常見的傳統炸物名菜「糕渣」，雖然表面看起來溫溫靜靜，咬下去內部卻極為燙口，它的基底主料是？',
    options: ['起司條配地瓜泥', '雞高湯配太白粉', '白蘿蔔配在來米', '生豆腐配糯米粉'],
    correctIndex: 1,
    explanation: '宜蘭糕渣將濃郁雞骨高湯拌入粉漿冷藏凝凍後切塊油炸，象徵宜蘭人「外冷內熱」的性格，吃的時候務必小心燙舌。',
  },
  {
    id: 'q075',
    category: '生活妙招',
    question: '不小心被熱湯燙傷時，標準急救口訣「沖、脫、泡、蓋、送」的第一步「沖」，建議用流動冷水持續沖洗降溫約多久？',
    options: ['30 秒即可', '沖 2 分鐘改塗牙膏', '至少 15 至 30 分鐘', '直接冰塊猛壓 1 分鐘'],
    correctIndex: 2,
    explanation: '持續沖流動冷水 15–30 分鐘能把深層熱能帶走減少水泡傷害；切記不要塗抹牙膏、醬油或香灰以免感染。',
  },
  {
    id: 'q076',
    category: '自然生態',
    question: '現今陸地上短距離衝刺速度最快的哺乳動物是「獵豹」，牠全速追捕獵物時最高時速大約可達多少？',
    options: ['約 240 公里', '約 60 公里', '約 180 公里', '約 110 公里'],
    correctIndex: 3,
    explanation: '獵豹流線型脊椎像強力彈簧，可在幾秒內加速到時速約 100 至 110 多公里，是陸地極速紀錄保持者。',
  },
  {
    id: 'q077',
    category: '台灣美食',
    question: '台灣夏季熱賣的消暑聖品「燒仙草」或「仙草凍」，是將晾乾陳放的哪一種草本植物長時間熬煮成汁後凝結？',
    options: ['仙草', '艾草', '薄荷', '魚腥草'],
    correctIndex: 0,
    explanation: '仙草（涼粉草，主要產區如新竹關西）曬乾熬煮出膠質後加入少量澱粉即可凝固成消暑仙草凍。',
  },
  {
    id: 'q078',
    category: '體育競技',
    question: '棒球比賽中，投手要達成難度極高的「完全比賽（Perfect Game）」，必須滿足什麼條件？',
    options: ['單場投出 27 次三振', '27 上 27 下無人上壘', '全場沒有被擊出全壘打', '全場完封只被敲 1 安打'],
    correctIndex: 1,
    explanation: '完全比賽比無安打比賽更嚴苛：整場 9 局對方打者 27 上 27 下、無任何人能踏上一壘（無安打、無保送、無失誤）。',
  },
  {
    id: 'q079',
    category: '體育競技',
    question: '高爾夫球比賽中，如果選手只用了比該球洞「標準桿（Par）」少一桿（-1）的成績就將小白球擊入洞中，這個好成績術語叫做？',
    options: ['柏忌球', '老鷹球', '博蒂小鳥', '一桿進洞'],
    correctIndex: 2,
    explanation: '比標準桿少 1 桿稱「小鳥（Birdie / 博蒂）」、少 2 桿稱「老鷹（Eagle）」、多 1 桿則是「柏忌（Bogey）」。',
  },
  {
    id: 'q080',
    category: '科學奧秘',
    question: '生物學分類上，真正的「昆蟲綱」動物成蟲期通常具備幾隻腳？因此蜘蛛（8 隻腳）並不屬於昆蟲！',
    options: ['4 隻腳', '10 隻腳', '8 隻腳', '6 隻腳'],
    correctIndex: 3,
    explanation: '昆蟲標準特徵為身體分頭、胸、腹三節，且胸部共有 3 對共 6 隻腳；蜘蛛則屬蛛形綱節肢動物。',
  },
  {
    id: 'q081',
    category: '財經邏輯',
    question: '指針時鐘思考題：當標準時鐘走到「3 點 15 分」整時，時針與分針之間的夾角剛好是 0 度重疊嗎？',
    options: ['否，夾角約 7.5 度', '對，完全重疊為 0 度', '否，夾角剛好 30 度', '否，夾角剛好 90 度'],
    correctIndex: 0,
    explanation: '分針指向數字 3（90 度），但時針在 3 點過 15 分時已向 4 點方向移動了 15÷60 × 30° = 7.5 度！',
  },
  {
    id: 'q082',
    category: '宇宙天文',
    question: '太陽系八大行星之中，自轉軸傾角高達約 98 度、看起來像是整個「橫躺著滾動公轉」的冰巨星是？',
    options: ['土星', '天王星', '海王星', '火星'],
    correctIndex: 1,
    explanation: '天文學家推測天王星早期可能遭受巨大原行星撞擊，導致它幾乎躺平在軌道上滾動。',
  },
  {
    id: 'q083',
    category: '財經邏輯',
    question: '行為經濟學與心理學著名的「沉沒成本謬誤（Sunk Cost Fallacy）」，指的是人們在決策時常常因為捨不得哪一件事而繼續犯錯？',
    options: ['未來還沒賺到的獎金', '朋友無償贈送的禮券', '已付出無法收回的成本', '銀行定期定額存款'],
    correctIndex: 2,
    explanation: '例如「因為花了錢買爛電影票就硬著頭皮看完浪費兩小時」，理性決策應該只評估未來得失，別讓收不回的過去成本綁架未來。',
  },
  {
    id: 'q084',
    category: '宇宙天文',
    question: '天文學常用單位「光年」（Light-year）是用來測量哪一種物理量？',
    options: ['恆星年齡', '星體亮度', '時間長度', '距離長度'],
    correctIndex: 3,
    explanation: '光年是指光在真空中一年內行進的距離，約為 9.46 兆公里。',
  },
  {
    id: 'q085',
    category: '自然生態',
    question: '海洋生態系裡肉眼難以看清的微細「浮游植物」除了是小魚小蝦食物來源外，還替地球大氣提供了約一半的哪一種關鍵物質？',
    options: ['地球半數以上氧氣', '極區降雪所需的雲氣', '海面懸浮礦物鹽粉', '大量氮氣與甲烷'],
    correctIndex: 0,
    explanation: '海洋中的矽藻與藍綠菌等浮游植物行龐大光合作用，吸收二氧化碳並釋放約全球 50% 至 70% 的氧氣，功不可沒。',
  },
  {
    id: 'q086',
    category: '體育競技',
    question: '高爾夫球術語中，比該洞標準桿（Par）少一桿進洞稱為什麼？',
    options: ['老鷹球', '小鳥球', '柏忌球', '一桿進洞'],
    correctIndex: 1,
    explanation: '少 1 桿稱 Birdie（小鳥球）、少 2 桿稱 Eagle（老鷹球）、多 1 桿稱 Bogey（柏忌）。',
  },
  {
    id: 'q087',
    category: '生活妙招',
    question: '戴眼鏡或清潔手機螢幕時，為什麼不建議直接拿乾燥的面紙或粗糙衛生紙用力乾擦鏡片？',
    options: ['會吸走螢幕剩餘電量', '紙漿成分會溶解玻璃', '纖維與灰塵易刮傷鍍膜', '鏡片溫差過大易碎裂'],
    correctIndex: 2,
    explanation: '乾擦時灰塵顆粒加上粗糙紙漿纖維容易刮傷鏡片防眩與疏油鍍膜，應先水沖再用拭鏡布吸乾。',
  },
  {
    id: 'q088',
    category: '歷史秘辛',
    question: '中國歷史上第一位統一文字（小篆）、貨幣與度量衡的皇帝是誰？',
    options: ['漢武帝', '隋文帝', '唐太宗', '秦始皇'],
    correctIndex: 3,
    explanation: '秦始皇嬴政於西元前 221 年滅六國統一中原，推行「書同文、車同軌」等統一制度。',
  },
  {
    id: 'q089',
    category: '自然生態',
    question: '生長在乾旱沙漠的仙人掌把原本寬扁的葉片退化成細小尖刺，對生存最關鍵的好處是什麼？',
    options: ['大幅減少水分散失', '方便捕捉飛蟲吃', '協助快速進行光合', '加速吸收風沙礦物'],
    correctIndex: 0,
    explanation: '將葉片特化成針刺能把蒸散作用降到最低，同時改由肥厚綠色莖部行光合作用並儲存大量水分。',
  },
  {
    id: 'q090',
    category: '體育競技',
    question: '十瓶制保齡球運動共計十局，如果一名選手神乎其技從頭到尾連續擊出 12 次全倒（Strike），整場比賽「滿分」總分是多少？',
    options: ['120 分', '300 分', '200 分', '360 分'],
    correctIndex: 1,
    explanation: '每次全倒最高可累加後面兩球的瓶數成為單局 30 分，第十局全倒還可額外加投兩球，滿分恰好為 300 分。',
  },
  {
    id: 'q091',
    category: '台灣美食',
    question: '傳統台式早餐店或台南小吃常見的「碗粿」，主要是由哪一種台灣稻米磨成米漿蒸熟製成？',
    options: ['蓬萊米', '紫黑米', '在來米', '長秈糯米'],
    correctIndex: 2,
    explanation: '在來米（秈稻）支鏈澱粉較少、黏性低且口感紮實不軟爛，是製作碗粿、蘿蔔糕與傳統米粉的最佳米種。',
  },
  {
    id: 'q092',
    category: '自然生態',
    question: '城市與河口旁邊的自然「濕地」常被生態學家比喻為「大地之腎」，這個稱號主要形容濕地具備哪一項核心環境功能？',
    options: ['吸收地震的垂直衝擊', '大量產生高溫天然溫泉', '製造強烈夏季午後雷雨', '淨化水質與滯洪蓄水'],
    correctIndex: 3,
    explanation: '濕地豐富的泥炭、微生物與水生植物根系能過濾吸附水中重金屬與氮磷汙染物，同時在暴雨期間吸收洪峰保護周邊城鎮。',
  },
  {
    id: 'q093',
    category: '財經邏輯',
    question: '邏輯謎題：比賽跑步時，如果你在終點前成功超越了「第二名」，請問你現在是第幾名？',
    options: ['第二名', '第一名', '第三名', '第四名'],
    correctIndex: 0,
    explanation: '超越第二名只會取代他的位置成為「第二名」，第一名還跑在前面喔！',
  },
  {
    id: 'q094',
    category: '生活妙招',
    question: '從超市買回來的盒裝雞蛋放進冰箱保存時，為什麼建議不要長期擺在「冰箱門邊蛋架」，而是放進內部層架？',
    options: ['門邊燈光會讓蛋孵化', '頻繁開關門易震動變質', '門邊完全沒有冷氣流通', '蛋殼會經常被門夾碎'],
    correctIndex: 1,
    explanation: '門邊溫度最不穩定且開關門晃動大，會加速蛋白水樣化變質；雞蛋尖端朝下連盒放冰箱內部層架最保鮮。',
  },
  {
    id: 'q095',
    category: '音樂影視',
    question: '包辦《星際大戰》、《大白鯊》、《法櫃奇兵》、《侏羅紀公園》與《哈利波特》經典旋律的傳奇美國電影配樂大師是？',
    options: ['霍華・蕭爾', '漢斯・季默', '約翰・威廉斯', '坂本龍一'],
    correctIndex: 2,
    explanation: '約翰・威廉斯（John Williams）獲得超過 50 次奧斯卡提名，堪稱好萊塢電影配樂史的活傳奇。',
  },
  {
    id: 'q096',
    category: '宇宙天文',
    question: '1957 年 10 月人類史上第一顆人造地球衛星「史普尼克 1 號」（Sputnik 1）是由哪個國家率先發射升空？',
    options: ['美國', '法國', '英國', '蘇聯'],
    correctIndex: 3,
    explanation: '蘇聯成功發射史普尼克 1 號，正式揭開冷戰時期美蘇「太空競賽」的序幕。',
  },
  {
    id: 'q097',
    category: '體育競技',
    question: '足球比賽中，如果己方後衛刻意用腳將球「回傳」給自己的守門員，守門員在禁區內可以如何處理這顆球？',
    options: ['不可用手僅能用腳或頭', '直接撿起來丟出邊線', '雙手抱起再大腳開球', '換隊友戴手套進場接'],
    correctIndex: 0,
    explanation: '現代足球為鼓勵進攻、防止門將頻繁抱球拖時間，嚴格禁止門將用手接隊友刻意用腳踢回的回傳球（頭頂回傳則允許）。',
  },
  {
    id: 'q098',
    category: '歷史秘辛',
    question: '號稱「永不沉沒」的豪華郵輪鐵達尼號，是在哪一年首航撞上冰山而沉沒於北大西洋？',
    options: ['1898 年', '1912 年', '1925 年', '1939 年'],
    correctIndex: 1,
    explanation: '鐵達尼號於 1912 年 4 月 14 日夜裡撞上冰山，隔日凌晨沉沒。',
  },
  {
    id: 'q099',
    category: '音樂影視',
    question: '經典電影《鐵達尼號》由席琳狄翁演唱、傳唱全球的動人主題曲《My Heart Will Go On》穿插了一種充滿愛爾蘭風情的吹奏樂器，它是？',
    options: ['蘇格蘭大風笛', '金屬薩克斯風', '錫哨笛與愛爾蘭笛', '低音法國大號'],
    correctIndex: 2,
    explanation: '這首曲子開頭悠揚哀婉的哨笛旋律（Tin Whistle / Uilleann Pipes）成為影史最令人難忘的前奏之一。',
  },
  {
    id: 'q100',
    category: '科學奧秘',
    question: '在標準一大氣壓（1 atm）環境下，純水結冰凝固的冰點與煮沸成水蒸氣的沸點分別為攝氏幾度？',
    options: ['4°C 與 120°C', '0°C 與 90°C', '-10°C 與 100°C', '0°C 與 100°C'],
    correctIndex: 3,
    explanation: '攝氏溫標（°C）正是以標準大氣壓下純水的冰點（0°C）與沸點（100°C）作為基準刻度。',
  },
];

let rngInvocationCounter = 0;

function mixSeed32(seed: number): number {
  let z = (seed | 0) + 0x9e3779b9;
  z = Math.imul(z ^ (z >>> 16), 0x85ebca6b);
  z = Math.imul(z ^ (z >>> 13), 0xc2b2ae35);
  return (z ^ (z >>> 16)) >>> 0;
}

function createMulberry32(seed: number): () => number {
  let state = mixSeed32(seed) || 0x6d2b79f5;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Creates a fair pseudo-random number generator seeded from:
 * - Current user timestamp (Date.now() + high-res performance.now())
 * - Monotonic call counter (guarantees distinct seeds even within 1ms)
 * - Web/Node Crypto CSPRNG entropy (when available)
 * - Optional caller-provided salt/seedHint
 */
export function createTimeSeededRng(seedHint?: number): () => number {
  rngInvocationCounter = (rngInvocationCounter + 1) >>> 0;
  const nowMs = Date.now();
  const loTime = nowMs & 0xffffffff;
  const hiTime = Math.floor(nowMs / 0x100000000) & 0xffffffff;
  const perfNow =
    typeof performance !== 'undefined' && typeof performance.now === 'function'
      ? Math.floor(performance.now() * 1000) >>> 0
      : 0;

  let cryptoEnt = 0;
  try {
    if (typeof globalThis.crypto?.getRandomValues === 'function') {
      const buf = new Uint32Array(2);
      globalThis.crypto.getRandomValues(buf);
      cryptoEnt = (buf[0] ^ Math.imul(buf[1], 0x9e3779b1)) >>> 0;
    }
  } catch {
    cryptoEnt = 0;
  }

  const mathSalt = Math.floor(Math.random() * 0xffffffff) >>> 0;
  const hintVal = typeof seedHint === 'number' && Number.isFinite(seedHint) ? seedHint >>> 0 : 0;

  const combinedSeed =
    (mixSeed32(loTime) ^
      mixSeed32(hiTime + rngInvocationCounter * 0x45d9f3b) ^
      mixSeed32(perfNow + hintVal) ^
      cryptoEnt ^
      mathSalt) >>>
    0;

  return createMulberry32(combinedSeed);
}

export function shuffleArray<T>(items: readonly T[], rng: () => number = createTimeSeededRng()): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

const COMBINED_RAW_BANK: TriviaQuestion[] = [
  ...RAW_TRIVIA_BANK,
  ...EXTRA_TRIVIA_QUESTIONS,
  ...MORE_TRIVIA_QUESTIONS,
];

export const TRIVIA_BANK: TriviaQuestion[] = COMBINED_RAW_BANK.map((q, idx) => {
  const targetIndex = idx % 4;
  if (q.correctIndex === targetIndex) return q;
  const rotated: [string, string, string, string] = [...q.options] as [
    string,
    string,
    string,
    string,
  ];
  const prevAtTarget = rotated[targetIndex];
  rotated[targetIndex] = rotated[q.correctIndex];
  rotated[q.correctIndex] = prevAtTarget;
  return {
    ...q,
    options: rotated,
    correctIndex: targetIndex,
  };
});

const TRIVIA_BY_ID = new Map<string, TriviaQuestion>(TRIVIA_BANK.map((q) => [q.id, q]));

function shuffleQuestionOptions(
  q: TriviaQuestion,
  rng: () => number = createTimeSeededRng(),
): TriviaQuestion {
  const indices = shuffleArray([0, 1, 2, 3], rng);
  const nextOptions: [string, string, string, string] = [
    q.options[indices[0]],
    q.options[indices[1]],
    q.options[indices[2]],
    q.options[indices[3]],
  ];
  const nextCorrectIndex = indices.indexOf(q.correctIndex);
  return {
    ...q,
    options: nextOptions,
    correctIndex: nextCorrectIndex,
  };
}

/**
 * Creates a fresh time-seeded shuffled deck containing every question ID once.
 */
export function createShuffledQuestionDeck(seedHint?: number): string[] {
  const rng = createTimeSeededRng(seedHint);
  return shuffleArray(
    TRIVIA_BANK.map((q) => q.id),
    rng,
  );
}

const RECENT_QUESTION_COOLDOWN = 80;

/**
 * Draws `count` questions from a persistent shuffled deck (`deckIds`) with:
 * - Fresh time-seeded re-shuffle of remaining unseen items on every draw
 * - Equal per-question probability (exhausts 100% of the deck before any repeat)
 * - Rolling cooldown (`recentIds`) across cycle boundaries so tail questions
 *   never immediately repeat at the start of the next 400-question cycle.
 */
export function pickFairMatchQuestions(
  deckIds: readonly string[],
  count: number = GAME_CONFIG.QUESTIONS_PER_MATCH,
  seedHint?: number,
  recentIds: readonly string[] = [],
): { questions: TriviaQuestion[]; nextDeck: string[]; nextRecentIds: string[] } {
  const rng = createTimeSeededRng(seedHint);
  const seenInDeck = new Set<string>();
  const validDeck: string[] = [];
  for (const id of deckIds) {
    if (TRIVIA_BY_ID.has(id) && !seenInDeck.has(id)) {
      seenInDeck.add(id);
      validDeck.push(id);
    }
  }

  let workingDeck =
    validDeck.length > 0
      ? shuffleArray(validDeck, rng)
      : createShuffledQuestionDeck(seedHint);

  const validRecent = recentIds.filter((id) => TRIVIA_BY_ID.has(id)).slice(-RECENT_QUESTION_COOLDOWN);
  const cooldownSet = new Set<string>(validRecent);
  const chosen: TriviaQuestion[] = [];
  const chosenIds = new Set<string>();
  const categoryCountInMatch = new Map<TriviaCategory, number>();

  const takeFromDeck = (pool: string[], needed: number, honorCooldown: boolean): string[] => {
    const pickedNow: TriviaQuestion[] = [];
    const pickedNowIds = new Set<string>();

    const tryPickPass = (maxPerCategory: number, skipCooldown: boolean) => {
      for (const id of pool) {
        if (pickedNow.length >= needed) break;
        if (chosenIds.has(id) || pickedNowIds.has(id)) continue;
        if (skipCooldown && cooldownSet.has(id)) continue;
        const q = TRIVIA_BY_ID.get(id);
        if (!q) continue;
        const curCatCount = categoryCountInMatch.get(q.category) ?? 0;
        if (curCatCount >= maxPerCategory) continue;
        pickedNow.push(q);
        pickedNowIds.add(q.id);
        chosenIds.add(q.id);
        categoryCountInMatch.set(q.category, curCatCount + 1);
      }
    };

    // Pass 1: distinct categories, respecting cross-cycle cooldown if requested
    tryPickPass(1, honorCooldown);
    // Pass 2: allow up to 2 per category if needed, still respecting cooldown
    if (pickedNow.length < needed) tryPickPass(2, honorCooldown);
    // Pass 3: consume any remaining tail questions (never strand unseen items)
    if (pickedNow.length < needed) tryPickPass(count, false);

    chosen.push(...pickedNow);
    return pool.filter((id) => !pickedNowIds.has(id));
  };

  // Exhaust current remaining unseen deck while respecting cooldown in Pass 1 & Pass 2
  // (Pass 3 automatically consumes any remaining tail items when near end of cycle)
  workingDeck = takeFromDeck(workingDeck, count, true);

  if (chosen.length < count) {
    const freshDeck = createShuffledQuestionDeck((seedHint ?? 0) ^ Math.floor(rng() * 0xffffffff));
    workingDeck = takeFromDeck(freshDeck, count - chosen.length, true);
  }

  if (workingDeck.length === 0) {
    workingDeck = createShuffledQuestionDeck((seedHint ?? 0) ^ Math.floor(rng() * 0xffffffff));
  }

  const randomizedOrder = shuffleArray(chosen, rng);
  const finalQuestions = randomizedOrder.map((q) => shuffleQuestionOptions(q, rng));
  const nextRecentIds = [
    ...validRecent,
    ...finalQuestions.map((q) => q.id),
  ].slice(-RECENT_QUESTION_COOLDOWN);

  return {
    questions: finalQuestions,
    nextDeck: workingDeck,
    nextRecentIds,
  };
}

/**
 * Picks questions using time-seeded RNG while consuming ALL unseen questions
 * (not in excludeIds) before cycling back to the full bank.
 */
export function pickMatchQuestions(
  count: number = GAME_CONFIG.QUESTIONS_PER_MATCH,
  excludeIds?: Iterable<string>,
  seedHint?: number,
): TriviaQuestion[] {
  const rng = createTimeSeededRng(seedHint);
  const excluded = new Set(excludeIds ?? []);
  const unseenPool = shuffleArray(
    TRIVIA_BANK.filter((q) => !excluded.has(q.id)),
    rng,
  );
  const unseenIds = unseenPool.map((q) => q.id);
  return pickFairMatchQuestions(unseenIds, count, seedHint).questions;
}
