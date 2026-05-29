/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from "react";
import { Volume2, CheckCircle2, XCircle, RotateCw, ChevronRight, HelpCircle, ArrowLeft, Trophy, Sparkles, BookOpen } from "lucide-react";
import { Word, TestResult } from "../types";

interface DictationSessionProps {
  words: Word[];
  onSessionFinish: (results: TestResult[]) => void;
  onBack: () => void;
  presetFilter?: "all" | "new" | "wrong" | "mastered" | null;
}

export default function DictationSession({ words, onSessionFinish, onBack, presetFilter = null }: DictationSessionProps) {
  // Setup state
  const [isSetup, setIsSetup] = useState(true);
  const [selectedFilter, setSelectedFilter] = useState<"all" | "new" | "wrong" | "mastered">(presetFilter || "all");
  const [sessionLimit, setSessionLimit] = useState<number>(10); // 5, 10, 15, or -1 (all)
  
  // Game/Test State
  const [testQueue, setTestQueue] = useState<Word[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [userSpelling, setUserSpelling] = useState("");
  const [userHasChecked, setUserHasChecked] = useState(false);
  const [isAnswerCorrect, setIsAnswerCorrect] = useState(false);
  const [autoPlayAudio, setAutoPlayAudio] = useState(true);
  
  // Accumulated answers for summary
  const [sessionResults, setSessionResults] = useState<TestResult[]>([]);
  const [isSessionFinished, setIsSessionFinished] = useState(false);
  
  const inputRef = useRef<HTMLInputElement>(null);

  // Trigger setup immediately if preset filter given
  useEffect(() => {
    if (presetFilter) {
      setSelectedFilter(presetFilter);
    }
  }, [presetFilter]);

  // Pronounce helper
  const speakWord = (text: string) => {
    if (!window.speechSynthesis) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = "en-US";
    utterance.rate = 0.8;
    window.speechSynthesis.speak(utterance);
  };

  // Start the actual test session
  const startSession = () => {
    // 1. Filter candidates
    let candidates = [...words];
    if (selectedFilter === "new") {
      candidates = candidates.filter(w => w.status === "new");
    } else if (selectedFilter === "wrong") {
      candidates = candidates.filter(w => w.wrongCount > 0);
    } else if (selectedFilter === "mastered") {
      candidates = candidates.filter(w => w.status === "mastered");
    }

    if (candidates.length === 0) {
      alert("没有符合筛选条件的单词！请重新选择。");
      return;
    }

    // Shuffle candidates
    candidates.sort(() => 0.5 - Math.random());

    // Slice candidates to limit
    const queue = sessionLimit === -1 ? candidates : candidates.slice(0, sessionLimit);
    
    setTestQueue(queue);
    setCurrentIndex(0);
    setUserSpelling("");
    setUserHasChecked(false);
    setSessionResults([]);
    setIsSessionFinished(false);
    setIsSetup(false);

    // Auto voice first word
    if (autoPlayAudio && queue.length > 0) {
      setTimeout(() => speakWord(queue[0].word), 400);
    }
  };

  const handleSpellingSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (userHasChecked) {
      // Advance to next word
      advanceQueue();
      return;
    }

    const currentWord = testQueue[currentIndex];
    const cleanedAnswer = userSpelling.trim().toLowerCase();
    const cleanedCorrect = currentWord.word.trim().toLowerCase();
    const match = cleanedAnswer === cleanedCorrect;

    setIsAnswerCorrect(match);
    setUserHasChecked(true);

    if (match) {
      speakWord(currentWord.word);
    }

    // Document result node
    const resultNode: TestResult = {
      wordId: currentWord.id,
      word: currentWord.word,
      userAnswer: userSpelling.trim(),
      isCorrect: match,
      phonetic: currentWord.phonetic,
      translation: currentWord.translation,
      example: currentWord.example,
      exampleTranslation: currentWord.exampleTranslation
    };

    setSessionResults(prev => [...prev, resultNode]);
  };

  const advanceQueue = () => {
    setUserSpelling("");
    setUserHasChecked(false);
    const nextIndex = currentIndex + 1;
    
    if (nextIndex >= testQueue.length) {
      // End of dictation queue
      setIsSessionFinished(true);
      onSessionFinish(sessionResults); // notify top-level tracker as well to update localStorage scores
    } else {
      setCurrentIndex(nextIndex);
      // Optional autovoice of the next word
      if (autoPlayAudio) {
        setTimeout(() => speakWord(testQueue[nextIndex].word), 200);
      }
      setTimeout(() => inputRef.current?.focus(), 150);
    }
  };

  // Re-focus on load
  useEffect(() => {
    if (!isSetup && !isSessionFinished && !userHasChecked) {
      inputRef.current?.focus();
    }
  }, [currentIndex, isSetup, isSessionFinished, userHasChecked]);

  // Utility to replace key target word with blank dashes inside context example sentences
  const blankOutWord = (sentence: string, targetWord: string) => {
    const regex = new RegExp(`\\b${targetWord}\\b`, "gi");
    if (!regex.test(sentence)) {
      // fallback in case of dynamic spelling variations
      const parts = targetWord.split("");
      const blank = "—".repeat(parts.length) || "______";
      return sentence.replace(targetWord, blank);
    }
    return sentence.replace(regex, (match) => "—".repeat(match.length));
  };

  // Setup view UI
  if (isSetup) {
    const candidatesCount = (filt: string) => {
      if (filt === "new") return words.filter(w => w.status === "new").length;
      if (filt === "wrong") return words.filter(w => w.wrongCount > 0).length;
      if (filt === "mastered") return words.filter(w => w.status === "mastered").length;
      return words.length;
    };

    return (
      <div id="dictation-setup-panel" className="bg-white border border-slate-100 shadow-sm rounded-xl p-6 max-w-2xl mx-auto">
        <div className="flex items-center gap-2 mb-6">
          <button onClick={onBack} className="p-2 hover:bg-slate-50 border border-slate-100 rounded-lg transition-colors cursor-pointer">
            <ArrowLeft className="w-4 h-4 text-slate-600" />
          </button>
          <h2 className="text-lg font-bold text-slate-800">设置默写测试任务</h2>
        </div>

        <div className="space-y-6">
          {/* Target vocabulary sources */}
          <div className="space-y-2">
            <label className="text-xs font-semibold text-slate-500 uppercase tracking-wider block">筛选出题词包</label>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setSelectedFilter("all")}
                className={`p-4 rounded-xl text-left border transition-all ${
                  selectedFilter === "all"
                    ? "border-indigo-500 bg-indigo-50/20 ring-2 ring-indigo-500/10 text-indigo-900"
                    : "border-slate-200 hover:bg-slate-50 text-slate-700"
                }`}
              >
                <div className="font-bold text-sm">全部单词 ({candidatesCount("all")})</div>
                <div className="text-[11px] text-slate-400 mt-1">从词库的所有记录中，不留死角进行随机抽查。</div>
              </button>

              <button
                type="button"
                onClick={() => setSelectedFilter("new")}
                className={`p-4 rounded-xl text-left border transition-all ${
                  selectedFilter === "new"
                    ? "border-indigo-500 bg-indigo-50/20 ring-2 ring-indigo-500/10 text-indigo-900"
                    : "border-slate-200 hover:bg-slate-50 text-slate-700"
                }`}
              >
                <div className="font-bold text-sm">新生生词包 ({candidatesCount("new")})</div>
                <div className="text-[11px] text-slate-400 mt-1">仅考查刚录入、未通过任一次测试的纯生词。</div>
              </button>

              <button
                type="button"
                onClick={() => setSelectedFilter("wrong")}
                className={`p-4 rounded-xl text-left border transition-all ${
                  selectedFilter === "wrong"
                    ? "border-rose-500 bg-rose-50/10 ring-2 ring-rose-500/10 text-rose-900"
                    : "border-slate-200 hover:bg-slate-50 text-slate-700"
                }`}
              >
                <div className="font-bold text-sm text-rose-700">错词重温强化 ({candidatesCount("wrong")})</div>
                <div className="text-[11px] text-slate-400 mt-1">抽取错词本中记录过、此前拼写过关或犯错的词条。</div>
              </button>

              <button
                type="button"
                onClick={() => setSelectedFilter("mastered")}
                className={`p-4 rounded-xl text-left border transition-all ${
                  selectedFilter === "mastered"
                    ? "border-indigo-500 bg-indigo-50/20 ring-2 ring-indigo-500/10 text-indigo-900"
                    : "border-slate-200 hover:bg-slate-50 text-slate-700"
                }`}
              >
                <div className="font-bold text-sm text-emerald-700">精通词库复查 ({candidatesCount("mastered")})</div>
                <div className="text-[11px] text-slate-400 mt-1">测试已经连续3次拼对、已达完全掌握等级的词汇。</div>
              </button>
            </div>
          </div>

          {/* Test amount slider */}
          <div className="space-y-2">
            <label className="text-xs font-semibold text-slate-500 uppercase tracking-wider block">测试出题数量</label>
            <div className="flex gap-2">
              {[5, 10, 15, 20, -1].map((amt) => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => setSessionLimit(amt)}
                  className={`flex-1 py-2 text-xs font-semibold rounded-lg border transition-all ${
                    sessionLimit === amt
                      ? "bg-slate-900 border-slate-900 text-white"
                      : "bg-white hover:bg-slate-50 border-slate-200 text-slate-700"
                  }`}
                >
                  {amt === -1 ? "不限" : `${amt} 词`}
                </button>
              ))}
            </div>
          </div>

          <div className="bg-slate-50 rounded-xl p-4 border border-slate-100 flex items-center justify-between text-xs text-slate-500">
            <span>开启自动发音语音提示（在新切换到单词时，自动真人读音）：</span>
            <button
              onClick={() => setAutoPlayAudio(!autoPlayAudio)}
              className={`w-12 h-6 rounded-full p-1 transition-colors ${autoPlayAudio ? "bg-indigo-600" : "bg-slate-300"}`}
            >
              <div className={`bg-white w-4 h-4 rounded-full transition-transform ${autoPlayAudio ? "translate-x-6" : ""}`} />
            </button>
          </div>

          {/* Proceed submit action */}
          <button
            onClick={startSession}
            disabled={candidatesCount(selectedFilter) === 0}
            className="w-full bg-indigo-600 hover:bg-indigo-700 text-white disabled:bg-indigo-300 font-bold text-sm py-3.5 rounded-xl cursor-pointer shadow-md transition-all flex items-center justify-center gap-2"
          >
            开启默写测试之旅 →
          </button>
        </div>
      </div>
    );
  }

  // Finished Session Report
  if (isSessionFinished) {
    const isPerfect = sessionResults.every(r => r.isCorrect);
    const correctCount = sessionResults.filter(r => r.isCorrect).length;
    const accuracy = sessionResults.length > 0 ? Math.round((correctCount / sessionResults.length) * 100) : 0;

    let bannerMsg = "加油！好记性不如烂笔头。";
    let subMsg = "多背多背，总能通通掌握！";

    if (accuracy === 100) {
      bannerMsg = "满分！出神入化 🌟";
      subMsg = "简直完美！你对本轮词包的拼写已在骨子里了！";
    } else if (accuracy >= 80) {
      bannerMsg = "极其优秀！神乎其神";
      subMsg = "错词寥寥无几，稍微记忆它们就能轻松拿下满分！";
    } else if (accuracy >= 50) {
      bannerMsg = "合格，成果显着";
      subMsg = "掌握了大半词汇，别灰心，立即针对错词复习拼写。";
    }

    return (
      <div id="dictation-report" className="bg-white border border-slate-100 shadow-sm rounded-xl p-6 max-w-2xl mx-auto space-y-6">
        <div className="flex items-center justify-between border-b border-slate-100 pb-4">
          <h2 className="text-lg font-bold text-slate-800">默写成绩简报</h2>
          <button onClick={onBack} className="text-xs bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold px-3 py-1.5 rounded-lg transition-colors cursor-pointer">
            返回词库主菜单
          </button>
        </div>

        {/* Dashboard trophy score */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 text-white text-center flex flex-col items-center justify-center relative overflow-hidden">
          <div className="absolute top-0 right-0 p-3 opacity-15">
            <Trophy className="w-32 h-32 text-amber-400 rotate-12" />
          </div>
          
          <div className="p-3 bg-slate-800 rounded-full mb-3 text-amber-400">
            <Sparkles className="w-6 h-6 animate-pulse" />
          </div>

          <h3 className="text-xl font-bold tracking-tight mb-1">{bannerMsg}</h3>
          <p className="text-xs text-slate-400 mb-5 max-w-sm">{subMsg}</p>

          <div className="grid grid-cols-3 gap-6 w-full max-w-md border-t border-slate-800 pt-5">
            <div>
              <p className="text-[10px] text-slate-500 uppercase font-semibold">本轮总题数</p>
              <p className="text-lg font-mono font-bold mt-0.5">{sessionResults.length} 词</p>
            </div>
            <div>
              <p className="text-[10px] text-rose-400 uppercase font-semibold">拼错词数</p>
              <p className="text-lg font-mono font-bold text-rose-400 mt-0.5">{sessionResults.length - correctCount}</p>
            </div>
            <div>
              <p className="text-[10px] text-emerald-400 uppercase font-semibold">拼对准确率</p>
              <p className="text-lg font-mono font-bold text-emerald-400 mt-0.5">{accuracy}%</p>
            </div>
          </div>
        </div>

        {/* Result grid detail lists */}
        <div className="space-y-3">
          <h4 className="text-xs font-bold text-slate-500 block uppercase tracking-wider">答题词明细</h4>
          <div className="border border-slate-100 rounded-xl divide-y divide-slate-100 max-h-80 overflow-y-auto">
            {sessionResults.map((r, i) => (
              <div key={i} className="p-4 hover:bg-slate-50/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-sm text-slate-800 font-mono tracking-wide">{r.word}</span>
                    <span className="text-xs text-slate-400 font-mono italic">{r.phonetic}</span>
                  </div>
                  <p className="text-xs text-slate-600">{r.translation}</p>
                  
                  {/* Shows user response compared strictly to correct form */}
                  <div className="text-[11px] flex flex-wrap items-center gap-1.5 text-slate-500">
                    <span>您的输入:</span>
                    <span className={`font-mono px-1.5 py-0.5 rounded font-semibold ${
                      r.isCorrect ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700 line-through"
                    }`}>
                      {r.userAnswer || "[留空未填]"}
                    </span>
                    {!r.isCorrect && (
                      <>
                        <span>正确答案:</span>
                        <span className="bg-emerald-50 text-emerald-700 font-mono font-bold px-1.5 py-0.5 rounded">
                          {r.word}
                        </span>
                      </>
                    )}
                  </div>
                </div>

                <div className="shrink-0">
                  {r.isCorrect ? (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-600 bg-emerald-50 border border-emerald-100 px-2 py-1 rounded-md">
                      <CheckCircle2 className="w-3.5 h-3.5" /> 拼写正确
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-600 bg-rose-50 border border-rose-100 px-2 py-1 rounded-md">
                      <XCircle className="w-3.5 h-3.5" /> 拼写错误
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Retry & exit action handles */}
        <div className="flex gap-4 pt-3 border-t border-slate-100">
          <button
            onClick={() => {
              setIsSetup(true);
              setIsSessionFinished(false);
            }}
            className="flex-1 border border-slate-200 hover:bg-slate-50 font-semibold text-sm py-3 rounded-xl transition-all flex items-center justify-center gap-2 cursor-pointer"
          >
            <RotateCw className="w-4 h-4 text-slate-500" />
            重新设置考试
          </button>
          
          <button
            onClick={onBack}
            className="flex-1 bg-slate-900 hover:bg-slate-800 font-semibold text-sm py-3 rounded-xl text-white shadow-xs transition-all flex items-center justify-center gap-2 cursor-pointer"
          >
            <BookOpen className="w-4 h-4" />
            回顾/管理单词库
          </button>
        </div>
      </div>
    );
  }

  // Active testing view
  const currentTestWord = testQueue[currentIndex];
  if (!currentTestWord) return null;

  return (
    <div id="dictation-active-panel" className="bg-white border border-slate-200 shadow-sm rounded-3xl p-8 max-w-2xl mx-auto space-y-6 relative overflow-hidden">
      {/* Top Session progress badge */}
      <div className="absolute top-0 right-0 p-6 flex items-center gap-3">
        <span className="text-slate-400 font-mono text-xs font-semibold">
          #{currentIndex + 1} / {testQueue.length}
        </span>
      </div>

      <div className="flex items-center gap-2">
        <button onClick={onBack} className="p-2 hover:bg-slate-50 text-slate-400 hover:text-slate-600 rounded-xl border border-slate-100 transition-colors">
          <ArrowLeft className="w-4 h-4" />
        </button>
        <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">听写测试 Dictation Task</span>
      </div>

      <div className="w-full bg-slate-100 h-1 rounded-full overflow-hidden">
        <div 
          style={{ width: `${((currentIndex + 1) / testQueue.length) * 100}%` }}
          className="bg-indigo-600 h-full rounded-full transition-all duration-300"
        />
      </div>

      {/* Primary Clue elements Card - Styled to match central exhibit panel in design */}
      <div className="border border-slate-200 bg-slate-50/50 rounded-3xl p-8 flex flex-col items-center justify-center text-center relative overflow-hidden">
        
        {/* Play Pronunciation Voice button */}
        <div className="mb-6">
          <button
            type="button"
            onClick={() => speakWord(currentTestWord.word)}
            className="w-16 h-16 bg-white hover:bg-indigo-50 border border-slate-200 hover:border-indigo-200 rounded-full shadow-xs flex items-center justify-center cursor-pointer text-indigo-600 group transition-all duration-300 mx-auto"
            title="听单词标准发音"
          >
            <Volume2 className="w-7 h-7 transform group-hover:scale-110 transition-transform" />
          </button>
          <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider mt-2.5 block">Standard Pronunciation (+音频)</span>
        </div>

        {/* Translation Guidance block */}
        <div className="mb-6 w-full max-w-md">
          <span className="text-[10px] uppercase font-bold text-indigo-600 bg-indigo-50 border border-indigo-100/60 px-2 py-0.5 rounded-full">中文翻译 Meaning</span>
          <h2 className="text-xl font-bold text-slate-800 mt-3 leading-relaxed">
            {currentTestWord.translation}
          </h2>
          {currentTestWord.phonetic && (
            <p className="text-xs text-slate-400 font-mono italic mt-1">{currentTestWord.phonetic}</p>
          )}
        </div>

        {/* Blanked illustrative Context example sentence */}
        {currentTestWord.example && (
          <div className="w-full max-w-md bg-white border border-slate-100 rounded-2xl p-4 text-left">
            <p className="text-slate-600 text-sm italic font-serif leading-relaxed">
              "{blankOutWord(currentTestWord.example, currentTestWord.word)}"
            </p>
            {currentTestWord.exampleTranslation && (
              <p className="text-xs text-slate-400 mt-1.5 font-sans">
                {currentTestWord.exampleTranslation}
              </p>
            )}
          </div>
        )}
      </div>

      {/* Answer typing and submission box */}
      <form onSubmit={handleSpellingSubmit} className="space-y-4">
        <label className="text-xs font-bold text-slate-500 uppercase tracking-widest block text-center">秘钥拼写 Spelling Input</label>
        
        <div className="relative">
          <input
            type="text"
            ref={inputRef}
            disabled={userHasChecked}
            value={userSpelling}
            onChange={(e) => setUserSpelling(e.target.value)}
            autoCapitalize="off"
            autoCorrect="off"
            autoComplete="off"
            spellCheck={false}
            placeholder="Type the word here..."
            className="w-full h-16 bg-slate-50 rounded-2xl px-6 text-xl text-center font-bold font-mono tracking-wider border-2 border-slate-200 focus:border-indigo-500 outline-none transition-all placeholder:text-slate-300 disabled:bg-slate-100 disabled:text-slate-600"
          />
        </div>

        {/* Immediate feedback block */}
        {userHasChecked && (
          <div className={`p-5 rounded-2xl flex flex-col md:flex-row md:items-center justify-between gap-4 animate-fadeIn border ${
            isAnswerCorrect ? "bg-emerald-50 text-emerald-800 border-emerald-200" : "bg-rose-50 text-rose-800 border-rose-200"
          }`}>
            <div className="space-y-1 text-sm text-left">
              <p className="font-extrabold flex items-center gap-1.5 text-base">
                {isAnswerCorrect ? (
                  <>
                    <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0" />
                    恭喜您，拼写得当！
                  </>
                ) : (
                  <>
                    <XCircle className="w-5 h-5 text-rose-500 shrink-0" />
                    拼错啦，请再核查！
                  </>
                )}
              </p>
              
              {!isAnswerCorrect && (
                <p className="text-xs leading-relaxed text-rose-700 font-medium">
                  您的拼写: <span className="font-mono bg-rose-100 px-1.5 py-0.5 rounded font-bold">{userSpelling || "[留白]"}</span>，
                  正确密码应该是: <span className="font-mono bg-emerald-100 text-emerald-900 font-bold px-1.5 py-0.5 rounded">{currentTestWord.word}</span>
                </p>
              )}
              {isAnswerCorrect && (
                <p className="text-xs text-emerald-600">
                  很好！完美进入下一题
                </p>
              )}
            </div>

            <button
              type="button"
              onClick={advanceQueue}
              className={`py-3 px-5 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 shrink-0 transition-all ${
                isAnswerCorrect 
                  ? "bg-emerald-600 text-white hover:bg-emerald-700 shadow-sm" 
                  : "bg-rose-600 text-white hover:bg-rose-700 shadow-sm"
              }`}
            >
              继续下一词 Continue
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Confirm Spelling action */}
        {!userHasChecked && (
          <button
            type="submit"
            className="w-full h-14 bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold text-sm rounded-xl transition-all flex items-center justify-center gap-2 cursor-pointer shadow-sm"
          >
            提交比对 SUBMIT
          </button>
        )}
      </form>

    </div>
  );
}
