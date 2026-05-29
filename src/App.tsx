/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from "react";
import { BookOpen, AlertCircle, PlusCircle, PlayCircle, GraduationCap, RotateCcw } from "lucide-react";
import { Word, TestResult } from "./types";
import { PRESET_WORDS } from "./data";
import Dashboard from "./components/Dashboard";
import DictationSession from "./components/DictationSession";
import WordImporter from "./components/WordImporter";
import ErrorBook from "./components/ErrorBook";

export default function App() {
  // Read vocabulary registry from localStorage with pre-filled English presets for robust initial display
  const [words, setWords] = useState<Word[]>(() => {
    const saved = localStorage.getItem("vocab_dictation_words");
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {
        console.error("Failed to parse saved vocabulary list", e);
      }
    }
    return PRESET_WORDS;
  });

  const [activeTab, setActiveTab] = useState<"dashboard" | "importer" | "errorbook" | "dictation">("dashboard");
  const [sessionPresetFilter, setSessionPresetFilter] = useState<"all" | "new" | "wrong" | "mastered" | null>(null);

  // Sync to local storage
  useEffect(() => {
    localStorage.setItem("vocab_dictation_words", JSON.stringify(words));
  }, [words]);

  const handleWordsAdded = (newWords: Word[]) => {
    setWords(prev => {
      // De-duplicate in case of any dynamic overlap
      const prevMap = new Map(prev.map(w => [w.word.toLowerCase(), w]));
      newWords.forEach(nw => {
        prevMap.set(nw.word.toLowerCase(), nw);
      });
      return Array.from(prevMap.values());
    });
    setActiveTab("dashboard");
  };

  const handleDeleteWord = (id: string) => {
    setWords(prev => prev.filter(w => w.id !== id));
  };

  const handleEditWord = (id: string, updatedFields: Partial<Word>) => {
    setWords(prev => prev.map(w => w.id === id ? { ...w, ...updatedFields } : w));
  };

  const handleResetWrongCount = (id: string) => {
    setWords(prev => prev.map(w => {
      if (w.id === id) {
        return {
          ...w,
          wrongCount: 0,
          streak: 0,
          status: w.correctCount >= 3 ? "mastered" : (w.correctCount > 0 ? "learning" : "new")
        };
      }
      return w;
    }));
  };

  // Process dictation test completions, recalculating scores & streak progression
  const handleSessionFinish = (results: TestResult[]) => {
    setWords(prev => prev.map(w => {
      const match = results.find(r => r.wordId === w.id);
      if (match) {
        const correctCount = w.correctCount + (match.isCorrect ? 1 : 0);
        const wrongCount = w.wrongCount + (match.isCorrect ? 0 : 1);
        const streak = match.isCorrect ? w.streak + 1 : 0;
        
        let status = w.status;
        if (match.isCorrect) {
          if (streak >= 3) {
            status = "mastered";
          } else if (status === "new") {
            status = "learning";
          }
        } else {
          // Reset status on errors
          status = "learning";
        }

        return {
          ...w,
          correctCount,
          wrongCount,
          streak,
          status,
          lastTestedDate: new Date().toISOString()
        };
      }
      return w;
    }));
  };

  const handleResetAllData = () => {
    if (window.confirm("确定要恢复出厂设置吗？这将清除您所有的生词记录、OCR识别照片以及测试错词历史。")) {
      setWords(PRESET_WORDS);
      localStorage.removeItem("vocab_dictation_words");
      setActiveTab("dashboard");
    }
  };

  const handleStartPresetDictation = (filterType: "all" | "new" | "wrong" | "mastered") => {
    setSessionPresetFilter(filterType);
    setActiveTab("dictation");
  };

  const masteredCount = words.filter(w => w.status === "mastered").length;
  const wrongCount = words.filter(w => w.wrongCount > 0).length;
  const totalCount = words.length;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col font-sans antialiased">
      
      {/* Top Header Navigation matching Bento styling */}
      <nav className="h-16 flex items-center justify-between px-6 sm:px-8 bg-white border-b border-slate-200 shrink-0 sticky top-0 z-40">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 bg-indigo-600 rounded-lg flex items-center justify-center shadow-sm">
            <GraduationCap className="w-4.5 h-4.5 text-white" />
          </div>
          <span className="text-xl font-bold tracking-tight text-slate-800">LexiFlow AI</span>
          <span className="hidden sm:inline-flex text-[10px] uppercase tracking-widest bg-indigo-50 text-indigo-700 font-bold px-2 py-0.5 rounded-full">
            Words Dictation
          </span>
        </div>
        <div className="flex items-center gap-6">
          <div className="flex items-center gap-2 bg-slate-100 px-3 py-1.5 rounded-full shrink-0">
            <div className="w-2 h-2 bg-emerald-500 rounded-full animate-pulse"></div>
            <span className="text-xs font-semibold text-slate-600 font-mono">
              {masteredCount} WORDS MASTERED
            </span>
          </div>
          <div className="w-9 h-9 bg-slate-200 rounded-full flex items-center justify-center font-bold text-slate-600 border border-white text-xs select-none">
            LF
          </div>
        </div>
      </nav>

      {/* Main Responsive Layout for Bento Cards Grid */}
      <div className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-6 lg:p-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          
          {/* Bento Navigation sidebar card (col-span-3) */}
          <section className="lg:col-span-3 bg-white border border-slate-200 rounded-3xl p-6 flex flex-col gap-6 shadow-sm">
            <div>
              <h3 className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-4">主菜单 Menu</h3>
              <nav className="flex flex-col gap-1.5">
                <button
                  onClick={() => { setActiveTab("dashboard"); setSessionPresetFilter(null); }}
                  className={`flex items-center gap-3 p-3 rounded-xl text-sm font-semibold transition-colors cursor-pointer w-full text-left ${
                    activeTab === "dashboard"
                      ? "bg-indigo-50 text-indigo-700 font-bold"
                      : "text-slate-500 hover:text-slate-900 hover:bg-slate-50/60"
                  }`}
                >
                  <span className="text-base select-none">🏠</span>
                  <span>核心词库 Dashboard</span>
                </button>

                <button
                  onClick={() => { setActiveTab("importer"); setSessionPresetFilter(null); }}
                  className={`flex items-center gap-3 p-3 rounded-xl text-sm font-semibold transition-colors cursor-pointer w-full text-left ${
                    activeTab === "importer"
                      ? "bg-indigo-50 text-indigo-700 font-bold"
                      : "text-slate-500 hover:text-slate-900 hover:bg-slate-50/60"
                  }`}
                >
                  <span className="text-base select-none">📘</span>
                  <span>添加/照片识别 Word Bank</span>
                </button>

                <button
                  onClick={() => { setActiveTab("errorbook"); setSessionPresetFilter(null); }}
                  className={`flex items-center gap-3 p-3 rounded-xl text-sm font-semibold transition-colors cursor-pointer w-full text-left ${
                    activeTab === "errorbook"
                      ? "bg-rose-50 text-rose-700 font-bold"
                      : "text-slate-500 hover:text-slate-900 hover:bg-slate-50/60"
                  }`}
                >
                  <span className="text-base select-none">❌</span>
                  <span>错词本 Mistake Log</span>
                  <span className="ml-auto bg-rose-100 text-rose-700 text-[10px] px-2 py-0.5 rounded-full font-bold">
                    {wrongCount}
                  </span>
                </button>

                <button
                  onClick={() => { setActiveTab("dictation"); setSessionPresetFilter(null); }}
                  className={`flex items-center gap-3 p-3 rounded-xl text-sm font-semibold transition-colors cursor-pointer w-full text-left ${
                    activeTab === "dictation"
                      ? "bg-indigo-600 text-white font-bold"
                      : "text-slate-500 hover:text-indigo-600 hover:bg-slate-50/60"
                  }`}
                >
                  <span className="text-base select-none">⚡</span>
                  <span>开启默写 Dictation</span>
                </button>
              </nav>
            </div>

            {/* Daily Goal Bento Progress tracker */}
            <div className="bg-slate-900 rounded-2xl p-4 text-white">
              <p className="text-xs font-medium opacity-70 mb-2">掌握度进度指标</p>
              <div className="flex items-end justify-between mb-2">
                <span className="text-2xl font-bold font-mono">
                  {totalCount > 0 ? Math.round((masteredCount / totalCount) * 100) : 0}%
                </span>
                <span className="text-[10px] opacity-70 font-mono">
                  {masteredCount}/{totalCount} Words
                </span>
              </div>
              <div className="h-1.5 w-full bg-slate-700 rounded-full overflow-hidden">
                <div 
                  style={{ width: `${totalCount > 0 ? (masteredCount / totalCount) * 100 : 0}%` }}
                  className="h-full bg-indigo-400 rounded-full transition-all duration-500"
                />
              </div>
            </div>
          </section>

          {/* Main Content Area (col-span-9) */}
          <main className="lg:col-span-9 space-y-6">
            {activeTab === "dashboard" && (
              <Dashboard
                words={words}
                onDeleteWord={handleDeleteWord}
                onEditWord={handleEditWord}
                onStartDictation={handleStartPresetDictation}
              />
            )}

            {activeTab === "importer" && (
              <WordImporter
                onWordsAdded={handleWordsAdded}
                existingWords={words}
              />
            )}

            {activeTab === "errorbook" && (
              <ErrorBook
                words={words}
                onResetWrongCount={handleResetWrongCount}
                onStartDictation={() => handleStartPresetDictation("wrong")}
              />
            )}

            {activeTab === "dictation" && (
              <DictationSession
                words={words}
                onSessionFinish={handleSessionFinish}
                onBack={() => { setActiveTab("dashboard"); setSessionPresetFilter(null); }}
                presetFilter={sessionPresetFilter}
              />
            )}
          </main>

        </div>
      </div>

      {/* Footer Branded Layout with Factory Restore options */}
      <footer className="bg-white border-t border-slate-200 py-6 mt-12 text-xs text-slate-400">
        <div className="max-w-7xl mx-auto px-6 flex flex-col md:flex-row md:items-center justify-between gap-4 text-center md:text-left">
          <p>© 2026 LexiFlow AI – 您的英文单词标准拼音发音默写与错词本管理工具</p>
          
          <button
            onClick={handleResetAllData}
            className="inline-flex items-center gap-1.5 bg-slate-50 hover:bg-slate-100 border border-slate-200 py-1.5 px-3 rounded-xl text-slate-500 hover:text-slate-800 transition-colors cursor-pointer font-bold"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            重置并恢复系统预置词库
          </button>
        </div>
      </footer>

    </div>
  );
}
