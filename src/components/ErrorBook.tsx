/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from "react";
import { AlertCircle, Volume2, RotateCcw, Play, Sparkles, ShieldCheck } from "lucide-react";
import { Word } from "../types";

interface ErrorBookProps {
  words: Word[];
  onResetWrongCount: (id: string) => void;
  onStartDictation: () => void;
}

export default function ErrorBook({ words, onResetWrongCount, onStartDictation }: ErrorBookProps) {
  // Filter out any word that has ever been spelled incorrectly (wrongCount > 0)
  const wrongWordsList = words.filter(w => w.wrongCount > 0);

  // Play audio voice pronunciation helper
  const playAudio = (text: string) => {
    if (!window.speechSynthesis) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = "en-US";
    utterance.rate = 0.85;
    window.speechSynthesis.speak(utterance);
  };

  return (
    <div id="error-book-view" className="space-y-6">
      
      {/* Summary Header */}
      <div className="bg-rose-50/50 border border-slate-200 rounded-3xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex gap-3 items-start">
          <div className="p-3 bg-rose-100 text-rose-600 rounded-2xl shrink-0 mt-0.5">
            <AlertCircle className="w-5 h-5 animate-pulse" />
          </div>
          <div className="space-y-1">
            <h3 className="font-bold text-slate-800 text-sm">错词本综合盘点</h3>
            <p className="text-slate-500 text-xs leading-relaxed max-w-xl">
              系统时刻追踪您在背诵和默写中发生拼写失误的生词。目前错词本中共有 <span className="text-rose-600 font-bold">{wrongWordsList.length}</span> 个错误单词记录，攻克他们是掌握词汇量的核心捷径。
            </p>
          </div>
        </div>

        {wrongWordsList.length > 0 && (
          <button
            onClick={onStartDictation}
            className="shrink-0 bg-rose-600 hover:bg-rose-700 text-white font-semibold text-xs py-2.5 px-4 rounded-xl shadow-xs transition-colors cursor-pointer flex items-center gap-1.5"
          >
            <Play className="w-4 h-4 fill-white" />
            开启“错词消灭”强化多轮默写
          </button>
        )}
      </div>

      {wrongWordsList.length === 0 ? (
        <div className="bg-white rounded-3xl border border-slate-200 p-12 text-center flex flex-col items-center justify-center">
          <div className="w-16 h-16 bg-emerald-50 rounded-full flex items-center justify-center text-emerald-500 mb-4 border border-emerald-100">
            <ShieldCheck className="w-8 h-8" />
          </div>
          <p className="font-bold text-slate-800 text-sm">暂无错词记录，简直就是拼词大师！</p>
          <p className="text-xs text-slate-400 mt-1 max-w-sm">
            当您完成默写并在拼写比对中犯下任何字母失误时，系统会自动捕捉生成词条并收纳于此。加油保持精进！
          </p>
        </div>
      ) : (
        <div className="bg-white rounded-3xl border border-slate-200 overflow-hidden shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 text-slate-500 border-b border-slate-100 font-medium">
                  <th className="py-3 px-4 font-semibold">单词拼写 (Word)</th>
                  <th className="py-3 px-4 font-semibold">标准音标 (IPA)</th>
                  <th className="py-3 px-4 font-semibold">准确释义 (Translation)</th>
                  <th className="py-3 px-4 font-semibold text-center">累计犯错 (Errors)</th>
                  <th className="py-3 px-4 font-semibold text-center">连续拼对 (Streak)</th>
                  <th className="py-3 px-4 font-semibold text-right">学习状态 (Status)</th>
                  <th className="py-3 px-4 font-semibold text-right">操作管理 (Actions)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {wrongWordsList.map((word) => {
                  const errorRatio = Math.round((word.wrongCount / (word.correctCount + word.wrongCount)) * 100);

                  return (
                    <tr key={word.id} className="hover:bg-slate-50/30 transition-all font-sans">
                      {/* Word cell */}
                      <td className="py-3 px-4 font-bold font-mono tracking-wide text-slate-900 text-sm">
                        <div className="flex items-center gap-1.5">
                          <span>{word.word}</span>
                          <button
                            onClick={() => playAudio(word.word)}
                            className="p-1 hover:bg-slate-100 rounded text-indigo-500 transition-colors"
                          >
                            <Volume2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>

                      {/* Phonetical symbol */}
                      <td className="py-3 px-4 font-mono italic text-slate-400">
                        {word.phonetic}
                      </td>

                      {/* Meaning description */}
                      <td className="py-3 px-4 text-slate-600 max-w-xs truncate" title={word.translation}>
                        {word.translation}
                      </td>

                      {/* Count of wrong spellings */}
                      <td className="py-3 px-4 text-center">
                        <span className="inline-flex items-center justify-center font-bold px-2 py-0.5 rounded-full bg-rose-50 text-rose-600 border border-rose-100 min-w-8">
                          {word.wrongCount} 次
                        </span>
                      </td>

                      {/* Streaks successfully completed */}
                      <td className="py-3 px-4 text-center">
                        <span className="font-mono font-semibold text-slate-500">
                          {word.streak} 次
                        </span>
                      </td>

                      {/* Status indicator badge */}
                      <td className="py-3 px-4 text-right">
                        {word.status === "mastered" ? (
                          <span className="text-[10px] font-bold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-100">
                            已重新掌握
                          </span>
                        ) : (
                          <span className="text-[10px] font-bold text-amber-500 bg-amber-50 px-2 py-0.5 rounded-full border border-amber-100 animate-pulse">
                            仍需强化
                          </span>
                        )}
                      </td>

                      {/* Resetting metrics cell */}
                      <td className="py-3 px-4 text-right">
                        <button
                          onClick={() => onResetWrongCount(word.id)}
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-indigo-600 bg-slate-100 hover:bg-indigo-50 px-2 py-1 rounded transition-colors cursor-pointer"
                          title="清零错误次数，使单词从错词本消亡"
                        >
                          <RotateCcw className="w-3 h-3" />
                          重置消灭
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Instructional Pedagogic Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-slate-50 rounded-xl p-4 border border-slate-100 space-y-2">
          <p className="font-semibold text-xs text-slate-700 flex items-center gap-1">
            <Sparkles className="w-4 h-4 text-amber-500" />
            为什么错词本十分关键？
          </p>
          <p className="text-slate-500 text-xs leading-relaxed">
            认知科学表明，反复主动拼写犯过错误的词可以重塑拼写长期记忆。在默写模式中专门筛选过往错词，能有针对性缩窄您的大脑盲区。
          </p>
        </div>

        <div className="bg-slate-50 rounded-xl p-4 border border-slate-100 space-y-2">
          <p className="font-semibold text-xs text-slate-700 flex items-center gap-1">
            <ShieldCheck className="w-4 h-4 text-emerald-500" />
            什么是“毕业归档毕业销词”？
          </p>
          <p className="text-slate-500 text-xs leading-relaxed">
            若一个错词在之后的测试中连续累计拼对 3 次，它将自动归入“已掌握”。如果您觉得某个单词已经熟稔无需再考，可以直接手动触发“重置消灭”按钮，彻底清零使其毕业归档。
          </p>
        </div>
      </div>

    </div>
  );
}
