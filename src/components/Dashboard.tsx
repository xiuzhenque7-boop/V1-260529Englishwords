/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from "react";
import { Search, Volume2, Award, FileText, Layers, Trash2, ChevronDown, ChevronUp, AlertCircle, Calendar, Pencil, Save, X, Check } from "lucide-react";
import { Word } from "../types";

interface DashboardProps {
  words: Word[];
  onDeleteWord: (id: string) => void;
  onEditWord: (id: string, updatedFields: Partial<Word>) => void;
  onStartDictation: (filterType: "all" | "new" | "wrong" | "mastered") => void;
}

export default function Dashboard({ words, onDeleteWord, onEditWord, onStartDictation }: DashboardProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "new" | "learning" | "mastered" | "wrong">("all");
  const [sourceFilter, setSourceFilter] = useState<"all" | "manual" | "file" | "photo">("all");
  const [sortBy, setSortBy] = useState<"date" | "alphabetical">("date");
  const [expandedWordId, setExpandedWordId] = useState<string | null>(null);

  const [editingWordId, setEditingWordId] = useState<string | null>(null);
  const [editPhonetic, setEditPhonetic] = useState("");
  const [editTranslation, setEditTranslation] = useState("");
  const [editExample, setEditExample] = useState("");
  const [editExampleTranslation, setEditExampleTranslation] = useState("");

  const startEditing = (w: Word, e: React.MouseEvent) => {
    e.stopPropagation();
    setEditingWordId(w.id);
    setEditPhonetic(w.phonetic || "");
    setEditTranslation(w.translation || "");
    setEditExample(w.example || "");
    setEditExampleTranslation(w.exampleTranslation || "");
    setExpandedWordId(w.id); // Expand it so edit fields are fully shown inside visual grid
  };

  const cancelEditing = (e: React.MouseEvent) => {
    e.stopPropagation();
    setEditingWordId(null);
  };

  const saveEdit = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    onEditWord(id, {
      phonetic: editPhonetic,
      translation: editTranslation,
      example: editExample,
      exampleTranslation: editExampleTranslation
    });
    setEditingWordId(null);
  };

  // Play audio utilizing native Speech Synthesis
  const playAudio = (text: string, e: React.MouseEvent) => {
    e.stopPropagation(); // Avoid triggering accordion toggle
    if (!window.speechSynthesis) {
      alert("您的浏览器暂不支持语音播报，请换用 Chrome 或 Safari 浏览器。");
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = "en-US";
    utterance.rate = 0.85; // slightly slower for dictation focus
    window.speechSynthesis.speak(utterance);
  };

  // Stats calculation
  const totalCount = words.length;
  const newCount = words.filter(w => w.status === "new").length;
  const learningCount = words.filter(w => w.status === "learning").length;
  const masteredCount = words.filter(w => w.status === "mastered").length;
  const wrongCount = words.filter(w => w.wrongCount > 0).length;

  const totalCorrect = words.reduce((acc, curr) => acc + curr.correctCount, 0);
  const totalTested = words.reduce((acc, curr) => acc + curr.correctCount + curr.wrongCount, 0);
  const globalAccuracy = totalTested > 0 ? Math.round((totalCorrect / totalTested) * 100) : 0;

  // Filtering list
  const filteredWords = words.filter(w => {
    const matchesSearch = w.word.toLowerCase().includes(searchQuery.toLowerCase()) || 
                          w.translation.toLowerCase().includes(searchQuery.toLowerCase());
    
    let matchesStatus = true;
    if (statusFilter === "new") matchesStatus = w.status === "new";
    else if (statusFilter === "learning") matchesStatus = w.status === "learning";
    else if (statusFilter === "mastered") matchesStatus = w.status === "mastered";
    else if (statusFilter === "wrong") matchesStatus = w.wrongCount > 0;

    let matchesSource = true;
    if (sourceFilter !== "all") matchesSource = w.source === sourceFilter;

    return matchesSearch && matchesStatus && matchesSource;
  });

  // Sorting list
  const sortedWords = [...filteredWords].sort((a, b) => {
    if (sortBy === "alphabetical") {
      return a.word.localeCompare(b.word);
    } else {
      // Sort by date added desc
      return new Date(b.dateAdded).getTime() - new Date(a.dateAdded).getTime();
    }
  });

  const toggleExpand = (id: string) => {
    setExpandedWordId(prev => (prev === id ? null : id));
  };

  return (
    <div id="dashboard-container" className="space-y-6">
      
      {/* Analytics Dashboard Grid - Bento Layout */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
        <div className="bg-white border border-slate-200 rounded-3xl p-5 shadow-sm hover:shadow-md transition-all flex items-center gap-4">
          <div className="p-3.5 bg-indigo-50 text-indigo-600 rounded-2xl shrink-0">
            <Layers className="w-6 h-6" />
          </div>
          <div>
            <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">词库总数</p>
            <p className="text-2xl font-black text-slate-800 tracking-tight font-mono">{totalCount}</p>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-3xl p-5 shadow-sm hover:shadow-md transition-all flex items-center gap-4">
          <div className="p-3.5 bg-amber-50 text-amber-600 rounded-2xl shrink-0">
            <Calendar className="w-6 h-6" />
          </div>
          <div>
            <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">生词/学习</p>
            <p className="text-2xl font-black text-slate-800 tracking-tight font-mono">
              {newCount}<span className="text-sm font-medium text-slate-400">/{learningCount}</span>
            </p>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-3xl p-5 shadow-sm hover:shadow-md transition-all flex items-center gap-4">
          <div className="p-3.5 bg-emerald-50 text-emerald-600 rounded-2xl shrink-0">
            <Award className="w-6 h-6" />
          </div>
          <div>
            <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">精通词数</p>
            <p className="text-2xl font-black text-emerald-600 tracking-tight font-mono">{masteredCount}</p>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-3xl p-5 shadow-sm hover:shadow-md transition-all flex items-center gap-4">
          <div className="p-3.5 bg-rose-50 text-rose-600 rounded-2xl shrink-0">
            <AlertCircle className="w-6 h-6" />
          </div>
          <div>
            <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">错词总数</p>
            <p className="text-2xl font-black text-rose-600 tracking-tight font-mono">{wrongCount}</p>
          </div>
        </div>
      </div>

      {/* Modern Session Efficiency & Accuracy Bento Block */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
        
        {/* Mock/Real Dynamic Efficiency Chart Card (Saves 7-col room) */}
        <section className="md:col-span-8 bg-white border border-slate-200 rounded-3xl p-6 flex flex-col md:flex-row items-center gap-6 shadow-sm">
          <div className="flex-1 flex flex-col gap-3 w-full">
            <div className="flex justify-between items-center">
              <h4 className="text-xs font-bold text-slate-400 uppercase tracking-widest">学习自检效率指数</h4>
              <span className="text-xs text-emerald-600 font-bold font-mono bg-emerald-50 px-2 py-0.5 rounded-full">+12% vs limit</span>
            </div>
            
            {/* Efficiency interactive preview bars */}
            <div className="h-20 w-full flex items-end gap-2 px-2 pt-2">
              <div className="flex-1 bg-indigo-100 rounded-t-lg h-[40%] hover:bg-slate-300 transition-colors cursor-pointer" title="Day 1" />
              <div className="flex-1 bg-indigo-100 rounded-t-lg h-[60%] hover:bg-slate-300 transition-colors cursor-pointer" title="Day 2" />
              <div className="flex-1 bg-indigo-100 rounded-t-lg h-[30%] hover:bg-slate-300 transition-colors cursor-pointer" title="Day 3" />
              <div className="flex-1 bg-indigo-100 rounded-t-lg h-[80%] hover:bg-slate-300 transition-colors cursor-pointer" title="Day 4" />
              <div className="flex-1 bg-indigo-100 rounded-t-lg h-[55%] hover:bg-slate-300 transition-colors cursor-pointer" title="Day 5" />
              <div className="flex-1 bg-indigo-600 rounded-t-lg h-[92%] hover:bg-slate-300 transition-colors cursor-pointer" title="Today" />
              <div className="flex-1 bg-slate-200 rounded-t-lg h-[15%] cursor-pointer" title="Target" />
            </div>
          </div>
          
          <div className="hidden md:block w-[1px] h-16 bg-slate-100" />

          <div className="flex gap-6 shrink-0 text-center md:text-left self-stretch justify-around md:justify-center items-center">
            <div>
              <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider mb-1">自确率 Accuracy</p>
              <p className="text-3xl font-black text-slate-800 tracking-tight font-mono">
                {totalTested > 0 ? `${globalAccuracy}%` : "0%"}
              </p>
            </div>
            <div>
              <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider mb-1">播音速度 Speed</p>
              <p className="text-3xl font-black text-slate-800 tracking-tight font-mono">0.85s</p>
            </div>
          </div>
        </section>

        {/* Start Dictation quick bento launcher card (col-span-4) */}
        <section className="md:col-span-4 bg-indigo-600 rounded-3xl p-6 text-white shadow-lg flex flex-col justify-between hover:bg-indigo-700 transition-all">
          <div className="space-y-3">
            <div>
              <h2 className="text-lg font-extrabold tracking-tight mb-1">极速自检听写</h2>
              <p className="text-xs text-indigo-100 leading-relaxed">提供多维度标准发音随带听拼，一键检测长期记忆成绩。</p>
            </div>

            <div className="flex flex-col gap-2">
              <button
                onClick={() => onStartDictation("all")}
                disabled={totalCount === 0}
                className="w-full bg-white/20 hover:bg-white/30 border border-white/15 h-9 text-xs rounded-xl flex items-center justify-center gap-2 transition-all font-bold cursor-pointer disabled:opacity-45"
              >
                <span>⚡</span> 全量精选听写 ({totalCount})
              </button>
              <button
                onClick={() => onStartDictation("wrong")}
                disabled={wrongCount === 0}
                className="w-full bg-white/20 hover:bg-white/30 border border-white/15 h-9 text-xs rounded-xl flex items-center justify-center gap-2 transition-all font-bold cursor-pointer disabled:opacity-45"
              >
                <span>❌</span> 错词专项强化 ({wrongCount})
              </button>
            </div>
          </div>
          <div className="text-[9px] uppercase tracking-widest opacity-60 font-bold mt-3 font-mono">
            Intelligent memory engine active
          </div>
        </section>
      </div>

      {/* Vocabulary list section */}
      <div className="bg-white rounded-3xl border border-slate-200 shadow-sm p-6 space-y-4">
        {/* Controls Bar */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-200">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="搜索词库中的英文单词或汉字释义..."
              className="w-full text-xs pl-9 pr-4 py-2 border border-slate-200 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-indigo-100 focus:border-indigo-500"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Status Filter */}
            <select
              value={statusFilter}
              onChange={(e: any) => setStatusFilter(e.target.value)}
              className="text-xs bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5 focus:outline-hidden"
            >
              <option value="all">任意阶段</option>
              <option value="new">新单词</option>
              <option value="learning">学习中</option>
              <option value="mastered">已精通</option>
              <option value="wrong">拼错过的词</option>
            </select>

            {/* Source Filter */}
            <select
              value={sourceFilter}
              onChange={(e: any) => setSourceFilter(e.target.value)}
              className="text-xs bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5 focus:outline-hidden"
            >
              <option value="all">任意录入来源</option>
              <option value="manual">手动粘贴</option>
              <option value="file">文件导入</option>
              <option value="photo">照片录词</option>
            </select>

            {/* Sort Filter */}
            <select
              value={sortBy}
              onChange={(e: any) => setSortBy(e.target.value)}
              className="text-xs bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5 focus:outline-hidden"
            >
              <option value="date">按添加日期 排序</option>
              <option value="alphabetical">按 A-Z 字母排序</option>
            </select>
          </div>
        </div>

        {/* Word Cards Column */}
        {sortedWords.length === 0 ? (
          <div className="py-12 flex flex-col items-center justify-center text-center">
            <FileText className="w-12 h-12 text-slate-300 mb-2" />
            <p className="text-slate-500 font-medium text-sm">暂未筛选到和搜索匹配的单词</p>
            <p className="text-slate-400 text-xs mt-1">您可以通过顶部录入面板添加词条，或更改当前的检索条件</p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {sortedWords.map((w) => {
              const isExpanded = expandedWordId === w.id;
              
              // Status Badge Builder
              let statusBadge = (
                <span className="text-[10px] px-2 py-0.5 rounded-full font-medium bg-slate-100 text-slate-500">
                  新加入 ({w.source === "photo" ? "照片" : w.source === "file" ? "文件" : "自添"})
                </span>
              );
              if (w.status === "learning") {
                statusBadge = (
                  <span className="text-[10px] px-2 py-0.5 rounded-full font-medium bg-amber-50 text-amber-600 border border-amber-100">
                    学习中
                  </span>
                );
              } else if (w.status === "mastered") {
                statusBadge = (
                  <span className="text-[10px] px-2 py-0.5 rounded-full font-medium bg-emerald-50 text-emerald-600 border border-emerald-100">
                    已精通
                  </span>
                );
              }

              const isEditing = editingWordId === w.id;

              if (isEditing) {
                return (
                  <div 
                    key={w.id} 
                    onClick={(e) => e.stopPropagation()}
                    className="py-4 px-4 bg-indigo-50/40 border border-indigo-100 rounded-3xl my-2 space-y-3 block animate-fadeIn"
                  >
                    <div className="flex items-center justify-between border-b border-indigo-100 pb-2">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-extrabold text-indigo-700 font-mono tracking-wide">编辑单词：{w.word}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          onClick={(e) => saveEdit(w.id, e)}
                          className="px-2.5 py-1 text-xs bg-indigo-600 font-semibold hover:bg-indigo-700 text-white rounded-lg flex items-center gap-1 transition-all cursor-pointer"
                          title="保存修改"
                        >
                          <Check className="w-3.5 h-3.5" /> 保存
                        </button>
                        <button
                          onClick={cancelEditing}
                          className="px-2.5 py-1 text-xs border border-slate-200 font-semibold text-slate-600 hover:bg-slate-100 bg-white rounded-lg flex items-center gap-1 transition-all cursor-pointer"
                          title="取消"
                        >
                          <X className="w-3.5 h-3.5" /> 取消
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                      <div className="space-y-1">
                        <label className="block text-[10px] font-bold text-slate-400 uppercase">单词音标 (Phonetic)</label>
                        <input
                          type="text"
                          value={editPhonetic}
                          onChange={(e) => setEditPhonetic(e.target.value)}
                          className="w-full text-xs p-2 border border-slate-200 rounded-lg bg-white focus:outline-hidden focus:ring-1 focus:ring-indigo-300"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="block text-[10px] font-bold text-slate-400 uppercase">中文释义 (Translation)</label>
                        <input
                          type="text"
                          value={editTranslation}
                          onChange={(e) => setEditTranslation(e.target.value)}
                          className="w-full text-xs p-2 border border-slate-200 rounded-lg bg-white focus:outline-hidden focus:ring-1 focus:ring-indigo-300"
                        />
                      </div>
                      <div className="space-y-1 md:col-span-2">
                        <label className="block text-[10px] font-bold text-slate-400 uppercase">英文记忆例句 (Example Sentence)</label>
                        <textarea
                          rows={2}
                          value={editExample}
                          onChange={(e) => setEditExample(e.target.value)}
                          className="w-full text-xs p-2 border border-slate-200 rounded-lg bg-white focus:outline-hidden focus:ring-1 focus:ring-indigo-300"
                        />
                      </div>
                      <div className="space-y-1 md:col-span-2">
                        <label className="block text-[10px] font-bold text-slate-400 uppercase">例句中文对照 (Sentence Translation)</label>
                        <input
                          type="text"
                          value={editExampleTranslation}
                          onChange={(e) => setEditExampleTranslation(e.target.value)}
                          className="w-full text-xs p-2 border border-slate-200 rounded-lg bg-white focus:outline-hidden focus:ring-1 focus:ring-indigo-300"
                        />
                      </div>
                    </div>
                  </div>
                );
              }

              return (
                <div 
                  key={w.id} 
                  onClick={() => toggleExpand(w.id)}
                  className="py-3.5 hover:bg-slate-50/40 px-2 rounded-lg transition-all cursor-pointer"
                >
                  {/* Top line summary of Word */}
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3 min-w-0">
                      <h4 className="text-base font-bold text-slate-900 font-mono tracking-wide">{w.word}</h4>
                      <p className="text-xs text-slate-400 font-mono italic md:block hidden">{w.phonetic}</p>
                      <p className="text-sm text-slate-600 truncate max-w-xs md:max-w-md">{w.translation}</p>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      {statusBadge}
                      <button
                        onClick={(e) => playAudio(w.word, e)}
                        className="p-1.5 text-indigo-500 hover:bg-indigo-50 rounded-full transition-colors"
                        title="标准英语发音"
                      >
                        <Volume2 className="w-4 h-4" />
                      </button>
                      <button
                        onClick={(e) => startEditing(w, e)}
                        className="p-1.5 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-full transition-all"
                        title="编辑词条"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteWord(w.id);
                        }}
                        className="p-1.5 text-slate-300 hover:text-rose-500 hover:bg-rose-50 rounded-full transition-all"
                        title="从词库中彻底移除"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                      {isExpanded ? (
                        <ChevronUp className="w-4 h-4 text-slate-400" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-slate-400" />
                      )}
                    </div>
                  </div>

                  {/* Expanded Accordion Area */}
                  {isExpanded && (
                    <div className="mt-3.5 border-t border-dashed border-slate-100 pt-3.5 pl-2 space-y-3 block animate-fadeIn">
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs text-slate-600">
                        {/* Example sentence information */}
                        <div className="space-y-1.5 bg-slate-50 rounded-lg p-3 border border-slate-100">
                          <p className="font-semibold text-slate-700 flex items-center gap-1">
                            <span>生动熟记例句</span>
                            <button 
                              onClick={(e) => playAudio(w.example, e)} 
                              className="p-1 hover:bg-slate-200 rounded text-slate-500"
                              title="播放例句发音"
                            >
                              <Volume2 className="w-3 h-3" />
                            </button>
                          </p>
                          <p className="font-medium text-slate-800 italic leading-relaxed text-xs">
                            {w.example}
                          </p>
                          <p className="text-slate-500 text-[11px] font-sans">
                            {w.exampleTranslation}
                          </p>
                        </div>

                        {/* Spelling accuracy history and metadata */}
                        <div className="bg-slate-50 rounded-lg p-3 border border-slate-100 flex flex-col justify-between">
                          <div className="space-y-1.5">
                            <p className="font-semibold text-slate-700">默写成绩单</p>
                            <div className="grid grid-cols-2 gap-2 text-slate-500">
                              <p>拼对次数: <span className="text-emerald-600 font-bold">{w.correctCount}次</span></p>
                              <p>拼错次数: <span className="text-rose-500 font-bold">{w.wrongCount}次</span></p>
                              <p>连续正确: <span className="text-amber-500 font-bold">{w.streak}次</span></p>
                              <p>精度得分: <span className="text-indigo-600 font-bold">
                                {w.correctCount + w.wrongCount > 0 
                                  ? `${Math.round((w.correctCount / (w.correctCount + w.wrongCount)) * 100)}%` 
                                  : "暂无数据"}
                              </span></p>
                            </div>
                          </div>
                          <p className="text-[10px] text-slate-400 mt-2">
                            录入时间: {new Date(w.dateAdded).toLocaleString("zh-CN")}
                          </p>
                        </div>
                      </div>
                    </div>
                  )}

                </div>
              );
            })}
          </div>
        )}
      </div>

    </div>
  );
}
