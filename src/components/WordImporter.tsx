/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef } from "react";
import { Upload, Image, FileText, Plus, Check, Loader2, X, Sparkles, AlertCircle } from "lucide-react";
import { Word } from "../types";

interface WordImporterProps {
  onWordsAdded: (newWords: Word[]) => void;
  existingWords: Word[];
}

export default function WordImporter({ onWordsAdded, existingWords }: WordImporterProps) {
  const [importMode, setImportMode] = useState<"text" | "file" | "photo">("text");
  const [rawText, setRawText] = useState("");
  const [isProcessing, setIsProcessing] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ type: "success" | "error" | "info"; text: string } | null>(null);
  
  // OCR & Import steps
  const [candidateWords, setCandidateWords] = useState<string[]>([]);
  const [selectedCandidates, setSelectedCandidates] = useState<Record<string, boolean>>({});
  const [candidateEnrichedData, setCandidateEnrichedData] = useState<Record<string, { phonetic: string, translation: string, example: string, exampleTranslation: string }>>({});
  
  const fileInputRef = useRef<HTMLInputElement>(null);
  const photoInputRef = useRef<HTMLInputElement>(null);

  const showStatus = (text: string, type: "success" | "error" | "info" = "info") => {
    setStatusMsg({ type, text });
    setTimeout(() => setStatusMsg(prev => prev?.text === text ? null : prev), 6000);
  };

  // Helper to extract words with standard regex
  const parseEnglishWords = (text: string): string[] => {
    const found = text.match(/[a-zA-Z]+/g) || [];
    const unique = Array.from(
      new Set(
        found
          .map(w => w.trim().toLowerCase())
          .filter(w => w.length >= 2 && !/^(the|and|or|a|an|of|to|in|is|are|it|is|on|at|by|for)$/i.test(w))
      )
    );
    return unique;
  };

  // Handle direct text paste import
  const handleTextImport = () => {
    if (!rawText.trim()) {
      showStatus("请输入一些内容！", "error");
      return;
    }
    const words = parseEnglishWords(rawText);
    if (words.length === 0) {
      showStatus("未在文本中检测到有效的英文单词（长度至少为2）", "error");
      return;
    }
    
    setCandidateWords(words);
    setCandidateEnrichedData({}); // Clear any previous photo state
    // Auto-select all by default
    const sel: Record<string, boolean> = {};
    words.forEach(w => {
      sel[w] = true;
    });
    setSelectedCandidates(sel);
    showStatus(`检测到 ${words.length} 个不重复单词。请确认后提交AI自动生成音标和例句！`, "success");
  };

  // Process File drops/clicks
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const text = event.target?.result as string;
      const words = parseEnglishWords(text);
      if (words.length === 0) {
        showStatus("未能解析出有效的英文单词", "error");
        return;
      }
      setCandidateWords(words);
      setCandidateEnrichedData({}); // Clear pre-enriched state
      const sel: Record<string, boolean> = {};
      words.forEach(w => {
        sel[w] = true;
      });
      setSelectedCandidates(sel);
      showStatus(`成功检测到 ${words.length} 个候选单词。`, "success");
    };
    reader.onerror = () => {
      showStatus("读取文件失败", "error");
    };
    reader.readAsText(file);
  };

  // Process Photo triggers OCR + Enrichment directly in one step!
  const handlePhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      showStatus("选择的文件不是有效的图片格式", "error");
      return;
    }

    setIsProcessing(true);
    showStatus("正在上传并请求 Gemini AI 识别照片中的英文单词并直接翻译、音标、造句中...", "info");

    const reader = new FileReader();
    reader.onload = async (event) => {
      try {
        const base64Data = (event.target?.result as string).split(",")[1];
        
        const response = await fetch("/api/words/ocr", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            image: base64Data,
            mimeType: file.type
          })
        });

        if (!response.ok) {
          let errMsg = "OCR 请求处理失败";
          try {
            const errJson = await response.json();
            if (errJson && errJson.error) {
              errMsg = `${errMsg}: ${errJson.error}`;
            }
          } catch (_) {}
          throw new Error(errMsg);
        }

        const data = await response.json();
        const extracted = data.extractedWords || [];
        const enriched = data.enrichedWords || [];
        
        if (extracted.length === 0) {
          showStatus("未能在您上传的图片中抠出可识别的英文单词，请更换更清晰的字迹照片", "error");
          setCandidateWords([]);
          setCandidateEnrichedData({});
        } else {
          setCandidateWords(extracted);
          
          // Save the rich pre-enriched results for direct showing and zero-config import!
          const record: Record<string, any> = {};
          enriched.forEach((item: any) => {
            if (item && item.word) {
              record[item.word.toLowerCase()] = {
                phonetic: item.phonetic,
                translation: item.translation,
                example: item.example,
                exampleTranslation: item.exampleTranslation
              };
            }
          });
          setCandidateEnrichedData(record);

          const sel: Record<string, boolean> = {};
          extracted.forEach((w: string) => {
            sel[w] = true;
          });
          setSelectedCandidates(sel);
          showStatus(`成功识别并批量精练出 ${extracted.length} 个英文词汇，音标、中文义释及填空备用例句已直接解析生成！`, "success");
        }
      } catch (error: any) {
        const isQuota = error.message && (
          error.message.includes("quota") ||
          error.message.includes("Quota") ||
          error.message.includes("429") ||
          error.message.includes("RESOURCE_EXHAUSTED") ||
          error.message.includes("limit") ||
          error.message.includes("配额已满")
        );
        if (isQuota) {
          showStatus(
            "💡 提示：今日 Gemini AI 基础免费调用配额已用完。您可以点击右上角「Settings」绑定您专属的 API Key 获得无限极速通道。当前，您可以点按上方切换为「手动粘贴」或「文件导入」方式秒速录词。系统依然会利用我们的安全备用底层字典库为您补齐好音标、中文释义和例句！",
            "error"
          );
        } else {
          showStatus(`照片AI识词失败: ${error.message || "服务暂时不可用"}`, "error");
        }
      } finally {
        setIsProcessing(false);
      }
    };
    reader.readAsDataURL(file);
  };

  // Run AI Enrichment and insert validated Word nodes
  const handleBulkEnrichAndAdd = async () => {
    const toEnrich = Object.keys(selectedCandidates).filter(w => selectedCandidates[w]);
    if (toEnrich.length === 0) {
      showStatus("请勾选至少一个单词进行添加！", "error");
      return;
    }

    // Filter out words that already exist in our vocab to avoid duplicates
    const existMap = new Set(existingWords.map(ew => ew.word.toLowerCase()));
    const nonDuplicated = toEnrich.filter(w => !existMap.has(w.toLowerCase()));

    if (nonDuplicated.length === 0) {
      showStatus("您勾选的所有单词均在词库中已存在！", "info");
      return;
    }

    setIsProcessing(true);

    // If we already have pre-enriched details for ALL nonDuplicated words, directly add them!
    const allPreEnriched = nonDuplicated.every(w => {
      const lower = w.toLowerCase();
      return candidateEnrichedData[lower] && candidateEnrichedData[lower].translation && candidateEnrichedData[lower].translation !== "自动提取结果";
    });

    if (allPreEnriched) {
      try {
        const finalWords: Word[] = nonDuplicated.map((w, idx) => {
          const lower = w.toLowerCase();
          const item = candidateEnrichedData[lower];
          return {
            id: `word-${Date.now()}-${idx}-${Math.random()}`,
            word: w,
            phonetic: item.phonetic || "/暂无/",
            translation: item.translation || "暂无释义",
            example: item.example || "No example available.",
            exampleTranslation: item.exampleTranslation || "暂无例句解释。",
            dateAdded: new Date().toISOString(),
            source: importMode === "photo" ? "photo" : importMode === "file" ? "file" : "manual",
            correctCount: 0,
            wrongCount: 0,
            streak: 0,
            status: "new"
          };
        });

        onWordsAdded(finalWords);
        showStatus(`一键直接秒录：成功添加生词及对应的音标、例句共 ${finalWords.length} 首！`, "success");
        setCandidateWords([]);
        setCandidateEnrichedData({});
        setRawText("");
      } catch (err: any) {
        showStatus(`直接导入出错: ${err.message}`, "error");
      } finally {
        setIsProcessing(false);
      }
      return;
    }

    showStatus(`正在对 ${nonDuplicated.length} 个单词调用 AI 进行标准音标、准确释义及例句精修生成...`, "info");

    try {
      // Direct API invoke
      const response = await fetch("/api/words/enrich", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ words: nonDuplicated })
      });

      if (!response.ok) {
        let errMsg = "模型解释词汇失败，服务可能处于高负载或配额已满。";
        try {
          const errJson = await response.json();
          if (errJson && errJson.error) {
            errMsg = errJson.error;
          }
        } catch (_) {}
        throw new Error(errMsg);
      }

      const data = await response.json();
      const enriched: any[] = data.enrichedWords || [];

      if (enriched.length === 0) {
        throw new Error("未能够生成有效的解释词条");
      }

      // Convert server format into full client storage nodes
      const finalWords: Word[] = enriched.map((item, idx) => ({
        id: `word-${Date.now()}-${idx}-${Math.random()}`,
        word: item.word || nonDuplicated[idx],
        phonetic: item.phonetic || "/暂无/",
        translation: item.translation || "暂无释义",
        example: item.example || "No example available.",
        exampleTranslation: item.exampleTranslation || "暂无例句解释。",
        dateAdded: new Date().toISOString(),
        source: importMode === "photo" ? "photo" : importMode === "file" ? "file" : "manual",
        correctCount: 0,
        wrongCount: 0,
        streak: 0,
        status: "new"
      }));

      onWordsAdded(finalWords);
      showStatus(`成功生成并添加 ${finalWords.length} 个单词到您的词书！`, "success");
      
      // Clean candidates
      setCandidateWords([]);
      setCandidateEnrichedData({});
      setRawText("");
    } catch (error: any) {
      console.warn("AI enrichment failed, initiating resilient public API & offline fallbacks:", error);
      showStatus("💡 Gemini AI 今日免费配额调用已满。已为您启动「备用公共词典引擎 + 本地引擎」免限额极速补全中...", "info");

      try {
        const fallbacks: Word[] = [];
        
        for (let i = 0; i < nonDuplicated.length; i++) {
          const w = nonDuplicated[i];
          let fallbackItem: any = null;
          
          try {
            // Attempt public free dictionary API (runs directly in browser, completely rate-limit safe)
            const dicRes = await fetch(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(w.toLowerCase().trim())}`);
            if (dicRes.ok) {
              const dicData = await dicRes.json();
              if (Array.isArray(dicData) && dicData.length > 0) {
                const entry = dicData[0];
                const cleanPhonetic = entry.phonetic || (entry.phonetics && entry.phonetics.find((p: any) => p.text)?.text) || "/.../";
                let defText = "";
                let sampleSentence = "";
                
                if (entry.meanings && entry.meanings.length > 0) {
                  const meaning = entry.meanings[0];
                  const pos = meaning.partOfSpeech || "";
                  const def = meaning.definitions && meaning.definitions[0];
                  if (def) {
                    defText = `${pos}. ${def.definition}`;
                    sampleSentence = def.example || "";
                  }
                }
                
                fallbackItem = {
                  word: w,
                  phonetic: cleanPhonetic,
                  translation: defText || "英汉/英英对照解析",
                  example: sampleSentence || `Please practice spelling: ${w}`,
                  exampleTranslation: "练习拼写该词汇。"
                };
              }
            }
          } catch (apiErr) {
            console.warn(`Public dictionary query for ${w} failed:`, apiErr);
          }
          
          if (!fallbackItem) {
            fallbackItem = {
              word: w,
              phonetic: "/.../",
              translation: "（AI额度已满，可在首页面板点击 [编辑] 修改词义）",
              example: `Practice spelling the word: ${w}`,
              exampleTranslation: "练习拼写该词汇。"
            };
          }
          
          fallbacks.push({
            id: `word-${Date.now()}-${i}-${Math.random()}`,
            word: fallbackItem.word,
            phonetic: fallbackItem.phonetic,
            translation: fallbackItem.translation,
            example: fallbackItem.example,
            exampleTranslation: fallbackItem.exampleTranslation,
            dateAdded: new Date().toISOString(),
            source: importMode === "photo" ? "photo" : importMode === "file" ? "file" : "manual",
            correctCount: 0,
            wrongCount: 0,
            streak: 0,
            status: "new"
          });
        }
        
        onWordsAdded(fallbacks);
        showStatus(`成功完成不限流极速导入！已添加 ${fallbacks.length} 个单词，您可在主菜单「核心词库」列表中点击「编辑」快速补充修改！`, "success");
        setCandidateWords([]);
        setCandidateEnrichedData({});
        setRawText("");
      } catch (fallbackErr: any) {
        showStatus(`备用本地引擎处理失败: ${fallbackErr.message || "请求异常"}`, "error");
      }
    } finally {
      setIsProcessing(false);
    }
  };

  const toggleSelectAll = () => {
    const anyUnselected = candidateWords.some(w => !selectedCandidates[w]);
    const nextState: Record<string, boolean> = {};
    candidateWords.forEach(w => {
      nextState[w] = anyUnselected;
    });
    setSelectedCandidates(nextState);
  };

  const handleCheckboxToggle = (word: string) => {
    setSelectedCandidates(prev => ({
      ...prev,
      [word]: !prev[word]
    }));
  };

  return (
    <div id="word-importer-container" className="bg-white rounded-3xl border border-slate-200 shadow-sm p-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6 border-b border-slate-200 pb-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-800 flex items-center gap-2">
            <Plus className="w-5 h-5 text-indigo-500" />
            添加与录入单词
          </h2>
          <p className="text-xs text-slate-400 mt-1">支持纯文本提取、TXT/CSV文件导入、以及纸质单词单照片拍照OCR识词</p>
        </div>
        <div className="flex bg-slate-100 p-1 rounded-lg text-sm font-medium">
          <button
            onClick={() => { setImportMode("text"); setCandidateWords([]); }}
            className={`px-3 py-1.5 rounded-md transition-colors ${importMode === "text" ? "bg-white text-indigo-600 shadow-xs" : "text-slate-600 hover:text-slate-900"}`}
          >
            手动粘贴
          </button>
          <button
            onClick={() => { setImportMode("file"); setCandidateWords([]); }}
            className={`px-3 py-1.5 rounded-md transition-colors ${importMode === "file" ? "bg-white text-indigo-600 shadow-xs" : "text-slate-600 hover:text-slate-900"}`}
          >
            文件导入
          </button>
          <button
            onClick={() => { setImportMode("photo"); setCandidateWords([]); }}
            className={`px-3 py-1.5 rounded-md transition-colors ${importMode === "photo" ? "bg-white text-indigo-600 shadow-xs" : "text-slate-600 hover:text-slate-900"}`}
          >
            照片录词
          </button>
        </div>
      </div>

      {statusMsg && (
        <div className={`p-4 mb-4 rounded-lg flex items-start gap-2 text-sm ${
          statusMsg.type === "success" 
            ? "bg-emerald-50 text-emerald-800 border-l-4 border-emerald-500" 
            : statusMsg.type === "error" 
              ? "bg-rose-50 text-rose-800 border-l-4 border-rose-500" 
              : "bg-indigo-50 text-indigo-800 border-l-4 border-indigo-400"
        }`}>
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
          <p>{statusMsg.text}</p>
        </div>
      )}

      {/* Manual Paste */}
      {importMode === "text" && candidateWords.length === 0 && (
        <div className="space-y-4">
          <textarea
            value={rawText}
            onChange={(e) => setRawText(e.target.value)}
            placeholder="在此处直接揉入要默写的英文。比如粘贴: 'apple translation challenge dictionary' 或者任意包含英文段落的文章，系统会自动提取出里面所有的英文生词..."
            rows={5}
            className="w-full text-sm p-4 border border-slate-200 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-indigo-100 focus:border-indigo-500 font-sans tracking-wide leading-relaxed"
          />
          <button
            onClick={handleTextImport}
            className="w-full bg-slate-900 hover:bg-slate-800 text-white font-medium text-sm py-3 px-4 rounded-xl shadow-xs transition-colors cursor-pointer flex items-center justify-center gap-2"
          >
            <Sparkles className="w-4 h-4 text-amber-400" />
            快速扫描并提取单词
          </button>
        </div>
      )}

      {/* File Dropper */}
      {importMode === "file" && candidateWords.length === 0 && (
        <div 
          onClick={() => fileInputRef.current?.click()}
          className="border-2 border-dashed border-slate-200 hover:border-indigo-400 cursor-pointer rounded-xl p-8 flex flex-col items-center justify-center bg-slate-50 hover:bg-indigo-50/20 transition-all"
        >
          <input
            type="file"
            ref={fileInputRef}
            onChange={handleFileChange}
            accept=".txt,.csv"
            className="hidden"
          />
          <FileText className="w-12 h-12 text-slate-400 mb-3" />
          <p className="text-sm font-medium text-slate-700">点击此处或者拖放文件进行扫描</p>
          <p className="text-xs text-slate-400 mt-1">支持普通 .txt 以及 .csv 英文词单文件</p>
        </div>
      )}

      {/* Photo OCR Upload */}
      {importMode === "photo" && candidateWords.length === 0 && (
        <div 
          onClick={() => !isProcessing && photoInputRef.current?.click()}
          className={`border-2 border-dashed border-slate-200 rounded-xl p-8 flex flex-col items-center justify-center transition-all ${
            isProcessing ? "opacity-50 cursor-not-allowed bg-slate-100" : "hover:border-indigo-400 hover:bg-indigo-50/20 cursor-pointer bg-slate-50"
          }`}
        >
          <input
            type="file"
            ref={photoInputRef}
            onChange={handlePhotoChange}
            accept="image/*"
            className="hidden"
            disabled={isProcessing}
          />
          {isProcessing ? (
            <Loader2 className="w-12 h-12 text-indigo-500 animate-spin mb-3" />
          ) : (
            <Image className="w-12 h-12 text-slate-400 mb-3" />
          )}
          <p className="text-sm font-medium text-slate-700">点击上传或拍照识词</p>
          <p className="text-xs text-slate-400 mt-1">上传试卷、教材、手写生词本图片，AI 自动扫描抓取全部英文词汇</p>
        </div>
      )}

      {/* Candidate Words Picker List (OCR/Import summary) */}
      {candidateWords.length > 0 && (
        <div className="mt-4 border border-indigo-50 bg-indigo-50/10 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between text-sm">
            <span className="font-semibold text-slate-700 flex items-center gap-1.5">
              <span>候选词清单 ({candidateWords.length})</span>
            </span>
            <div className="flex items-center gap-3">
              <button
                onClick={toggleSelectAll}
                className="text-xs text-indigo-600 hover:text-indigo-800 font-medium bg-indigo-50 px-2 py-1 rounded"
              >
                全选 / 全不选
              </button>
              <button
                onClick={() => setCandidateWords([])}
                className="text-xs text-rose-500 hover:text-rose-700 flex items-center gap-0.5"
              >
                <X className="w-3.5 h-3.5" /> 清空
              </button>
            </div>
          </div>

          {/* Grid Layout or Detailed Cards Layout depending on whether enriched data is present */}
          {Object.keys(candidateEnrichedData).length > 0 ? (
            <div className="space-y-4 max-h-[420px] overflow-y-auto pr-1">
              {candidateWords.map((word) => {
                const alreadyExists = existingWords.some(ew => ew.word.toLowerCase() === word.toLowerCase());
                const enriched = candidateEnrichedData[word.toLowerCase()];
                return (
                  <div
                    key={word}
                    onClick={() => !alreadyExists && handleCheckboxToggle(word)}
                    className={`flex flex-col p-4 rounded-2xl text-xs transition-all border cursor-pointer text-left ${
                      alreadyExists 
                        ? "bg-slate-50 opacity-60 border-slate-200 cursor-not-allowed"
                        : selectedCandidates[word]
                          ? "bg-indigo-50/50 border-indigo-200 text-slate-800"
                          : "bg-white hover:bg-slate-50/80 border-slate-200 text-slate-800"
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <div className="pt-1 shrink-0">
                        <input
                          type="checkbox"
                          checked={alreadyExists || !!selectedCandidates[word]}
                          disabled={alreadyExists}
                          onChange={() => {}} // handled by click
                          className="rounded text-indigo-600 focus:ring-indigo-400 pointer-events-none w-4 h-4"
                        />
                      </div>
                      <div className="space-y-2 flex-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-base font-extrabold text-slate-800 font-mono tracking-tight">{word}</span>
                          {enriched?.phonetic && (
                            <span className="text-xs font-mono text-slate-500 font-medium bg-slate-100 px-2 py-0.5 rounded-md">{enriched.phonetic}</span>
                          )}
                          {alreadyExists && (
                            <span className="text-[10px] bg-slate-100 text-slate-500 font-bold px-1.5 py-0.5 rounded-md border border-slate-200">
                              词库已存
                            </span>
                          )}
                        </div>
                        {enriched?.translation && (
                          <p className="text-xs text-indigo-600 font-bold">{enriched.translation}</p>
                        )}
                        {enriched?.example && (
                          <div className="bg-slate-50/80 border border-slate-100 rounded-xl p-3 mt-1 space-y-1">
                            <p className="text-[11px] text-slate-600 italic font-medium font-serif leading-relaxed">
                              "{enriched.example}"
                            </p>
                            {enriched.exampleTranslation && (
                              <p className="text-[10px] text-slate-400 leading-normal">
                                {enriched.exampleTranslation}
                              </p>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2 max-h-48 overflow-y-auto scrollbar-thin p-1">
              {candidateWords.map((word) => {
                const alreadyExists = existingWords.some(ew => ew.word.toLowerCase() === word.toLowerCase());
                return (
                  <div
                    key={word}
                    onClick={() => !alreadyExists && handleCheckboxToggle(word)}
                    className={`flex items-center gap-2 p-2 rounded-lg text-xs font-mono transition-all border shrink-0 cursor-pointer ${
                      alreadyExists 
                        ? "bg-slate-50 text-slate-400 border-slate-100 line-through cursor-not-allowed"
                        : selectedCandidates[word]
                          ? "bg-indigo-50/60 border-indigo-200 text-indigo-800 font-semibold"
                          : "bg-white hover:bg-slate-50 border-slate-100 text-slate-600"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={alreadyExists || !!selectedCandidates[word]}
                      disabled={alreadyExists}
                      onChange={() => {}} // handled by div click
                      className="rounded text-indigo-600 focus:ring-indigo-400 pointer-events-none"
                    />
                    <span className="truncate" title={alreadyExists ? "词库已存在" : word}>
                      {word}
                    </span>
                    {alreadyExists && (
                      <span className="text-[10px] scale-90 px-1 py-0.5 rounded bg-slate-100 text-slate-400 ml-auto shrink-0 font-sans">
                        有
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          <div className="flex gap-3 pt-3 border-t border-slate-100">
            <button
              onClick={() => {
                setCandidateWords([]);
                setCandidateEnrichedData({});
                setRawText("");
              }}
              disabled={isProcessing}
              className="px-4 py-2 text-sm border border-slate-200 rounded-xl font-medium text-slate-600 hover:bg-slate-50 transition-colors disabled:opacity-50"
            >
              取消
            </button>
            <button
              onClick={handleBulkEnrichAndAdd}
              disabled={isProcessing || Object.values(selectedCandidates).filter(Boolean).length === 0}
              className="flex-1 bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-400 text-white font-medium text-sm py-2 px-4 rounded-xl shadow-xs transition-colors flex items-center justify-center gap-2"
            >
              {isProcessing ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  正在导入单词到本地词库...
                </>
              ) : Object.keys(candidateEnrichedData).length > 0 ? (
                <>
                  <Check className="w-4 h-4 text-emerald-300 animate-bounce" />
                  可以直接导入选中词 (音标、释义、例句已就绪)
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4 text-amber-300" />
                  导入并让 AI 批量智能精修 (音标+释义+例句)
                </>
              )}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
