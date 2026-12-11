import React from 'react';
import { Coins, Sparkles } from 'lucide-react';
import { GAME_CONFIG, getProtagonistAbility } from '../shared/gameData';
import { PROTAGONIST_ROLES } from '../clientAssets';

export const RulesAndHostingGuide: React.FC = () => {
  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-6">
      <section className="rounded-2xl border border-slate-700/70 bg-[#162038] p-6 shadow-xl">
        <div className="flex items-center gap-2.5">
          <Coins className="h-5 w-5 text-amber-400" />
          <h2 className="text-xl font-black text-white">超級智慧王「連對 × 分差破產」規則說明</h2>
        </div>
        <p className="mt-2 text-sm leading-relaxed text-slate-300">
          超級智慧王採「每題限時 {GAME_CONFIG.QUESTION_TIME_MS / 1000} 秒、單題答錯不扣錢，局末依連續答對與分數差距一次結算」的高張力規則：只要連對被中斷，對手的連對倍率就會瞬間拉開分差，隨時可能讓你或關主一局直接破產（破產後可領取 $500 重振資金再戰）。
        </p>

        <div className="mt-5 overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-700 text-xs text-slate-400">
                <th className="py-2.5 pr-4 font-semibold">遊戲機制</th>
                <th className="py-2.5 pl-4 font-semibold text-amber-300">規則說明</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800 text-slate-200">
              <tr>
                <td className="py-3 pr-4 font-bold text-white whitespace-nowrap">作答時間</td>
                <td className="py-3 pl-4 font-semibold text-sky-300">
                  每題限時 {GAME_CONFIG.QUESTION_TIME_MS / 1000} 秒快答，答對時剩餘時間越多、基礎分數越高
                </td>
              </tr>
              <tr>
                <td className="py-3 pr-4 font-bold text-white whitespace-nowrap">開局押注</td>
                <td className="py-3 pl-4">進場依關卡扣繳押注（$200–$6,000）進入獎金池</td>
              </tr>
              <tr>
                <td className="py-3 pr-4 font-bold text-white whitespace-nowrap">答錯單題</td>
                <td className="py-3 pl-4 font-semibold text-emerald-300">
                  不直接扣錢，但連對 Combo 立即歸零！
                </td>
              </tr>
              <tr>
                <td className="py-3 pr-4 font-bold text-white whitespace-nowrap">連續答對加成</td>
                <td className="py-3 pl-4 font-semibold text-amber-300">
                  2 連對 ×1.3、3 連對 ×1.6、4 連對 ×2.0、5 連對 ×2.5 積分暴衝
                </td>
              </tr>
              <tr>
                <td className="py-3 pr-4 font-bold text-white whitespace-nowrap">最後一題加倍</td>
                <td className="py-3 pl-4 font-semibold text-amber-300">
                  第 5 題（最後一題）答對得分直接兩倍（×2），隨時翻盤逆轉！
                </td>
              </tr>
              <tr>
                <td className="py-3 pr-4 font-bold text-white whitespace-nowrap">主角專屬能力</td>
                <td className="py-3 pl-4 text-slate-200">
                  每位出戰主角皆擁有專屬特性（專科題型加分、快速作答加分、連對增益或結算防禦減傷）。
                </td>
              </tr>
              <tr>
                <td className="py-3 pr-4 font-bold text-white whitespace-nowrap">結算賠款公式</td>
                <td className="py-3 pl-4 font-semibold text-rose-300">
                  敗方賠款 ＝ 分數差距 × 1.2 × 勝方最高連對係數（最高 ×2.0；若有防禦減傷角色則依比例減免）
                </td>
              </tr>
              <tr>
                <td className="py-3 pr-4 font-bold text-white whitespace-nowrap">破產與隱藏條件</td>
                <td className="py-3 pl-4 font-semibold text-rose-300">
                  <span className="inline-flex items-center gap-1.5">
                    <Sparkles className="h-4 w-4 shrink-0 text-amber-400" />
                    <span>
                      結算現金 ≤ $0 即宣告破產；在特定壓制條件下即使扣款後仍有餘額也可能直接破產——至於破產後究竟會發生什麼事，就留待你在對戰舞台親自揭曉！
                    </span>
                  </span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <div className="mt-6 border-t border-slate-800 pt-5">
          <h3 className="text-sm font-black text-white">出戰角色專屬能力一覽</h3>
          <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
            {PROTAGONIST_ROLES.map((role) => {
              const ability = getProtagonistAbility(role.id);
              return (
                <div
                  key={role.id}
                  className="rounded-xl border border-slate-700/70 bg-[#0E1629] px-3.5 py-2.5 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-black text-white">
                      {role.name} · <span className="text-slate-400 font-semibold">{role.tagline}</span>
                    </span>
                    <span className="font-bold text-amber-300">{ability.name}</span>
                  </div>
                  <p className="mt-1 leading-relaxed text-slate-300">{ability.summary}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>
    </div>
  );
};

