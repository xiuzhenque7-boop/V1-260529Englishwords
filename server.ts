/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import express from "express";
import path from "path";
import dotenv from "dotenv";
import { GoogleGenAI, Type } from "@google/genai";
import { createServer as createViteServer } from "vite";

dotenv.config();

// Initialize Express
const app = express();
const PORT = 3000;

// Increase payload bounds for high-res screenshots and photo uploads
app.use(express.json({ limit: "50mb" }));
app.use(express.urlencoded({ limit: "50mb", extended: true }));

// Helper to initialize Gemini Client Lazily
let genaiClient: GoogleGenAI | null = null;
function getGenAI(): GoogleGenAI {
  if (!genaiClient) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      console.warn("WARNING: GEMINI_API_KEY environment variable is not defined.");
    }
    genaiClient = new GoogleGenAI({
      apiKey: apiKey || "MOCK_KEY",
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });
  }
  return genaiClient;
}

interface GenerateContentParams {
  model: string;
  contents: any;
  config?: any;
}

let lastQuotaExceededTime = 0;
const QUOTA_COOLDOWN_MS = 60000; // 1-minute global cooldown for Gemini requests to prevent spamming rate limits

// Resilient wrapper that retries on rate limits/transient 503s with backoff and falls back to more available models if needed.
async function generateContentWithRetryAndFallback(params: GenerateContentParams): Promise<any> {
  const timeSinceQuota = Date.now() - lastQuotaExceededTime;
  if (timeSinceQuota < QUOTA_COOLDOWN_MS) {
    console.warn(`[Gemini API] Quota-lock cooldown is active (${Math.round((QUOTA_COOLDOWN_MS - timeSinceQuota) / 1000)}s remaining). Short-circuiting directly to local & backup offline dictionary engines.`);
    const cooldownErr = new Error("You exceeded your current quota, please check your plan and billing details (Quota Cooldown Active).");
    (cooldownErr as any).status = 429;
    throw cooldownErr;
  }

  const ai = getGenAI();
  const modelsToTry = [
    params.model,
    "gemini-flash-latest",
    "gemini-3.1-flash-lite",
    "gemini-3.1-pro-preview"
  ];
  const uniqueModels = Array.from(new Set(modelsToTry));
  
  let lastError: any = null;
  
  for (const model of uniqueModels) {
    const currentParams = { ...params, model };
    const maxAttempts = 2; // Keep attempts count standard to proceed to other models fast
    
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        console.log(`[Gemini API] Requesting ${model} (Attempt ${attempt}/${maxAttempts})...`);
        const response = await ai.models.generateContent(currentParams);
        return response;
      } catch (err: any) {
        lastError = err;
        const errMessage = err?.message || String(err);
        const errStatus = err?.status || err?.code || 0;
        
        console.warn(`[Gemini API] Error on model ${model} (Attempt ${attempt}/${maxAttempts}): status=${errStatus}, msg=${errMessage}`);
        
        // Exceeded quota: breaking immediately on current model to try fallback models fast
        const isQuotaExceeded = errStatus === 429 ||
                                errMessage.toLowerCase().includes("quota") ||
                                errMessage.toLowerCase().includes("resource_exhausted") ||
                                errMessage.toLowerCase().includes("resource exhausted") ||
                                errMessage.toLowerCase().includes("exceeded your current quota");
                                
        if (isQuotaExceeded) {
          console.warn(`[Gemini API] Quota exceeded on model ${model}. Activating global Quota-Lock cooldown and transitioning to fallback model.`);
          lastQuotaExceededTime = Date.now();
          break; // break the retry attempts for this model and proceed to next model in the list
        }

        // Retries on 503 (Service Unavailable), 500 (Internal) etc.
        const isTransient = errStatus === 503 || errStatus === 500 ||
                            errMessage.toLowerCase().includes("high demand") ||
                            errMessage.toLowerCase().includes("unavailable") ||
                            errMessage.toLowerCase().includes("timeout");
                            
        if (!isTransient) {
          // If it's a structural or non-transient error, break the retry loop and try fallback model if available
          break;
        }
        
        if (attempt < maxAttempts) {
          const delay = Math.pow(2, attempt) * 400; // backoff delay
          console.log(`[Gemini API] Scheduling retry in ${delay}ms...`);
          await new Promise((resolve) => setTimeout(resolve, delay));
        }
      }
    }
    
    console.warn(`[Gemini API] Model ${model} failed all attempts or hit quota limits. Moving to the next model...`);
  }
  
  throw lastError || new Error("All Gemini models failed to generate content.");
}

function getFriendlyErrorMessage(err: any): string {
  const msg = err?.message || String(err);
  if (
    msg.includes("quota") ||
    msg.includes("Quota") ||
    msg.includes("limit") ||
    msg.includes("RESOURCE_EXHAUSTED") ||
    msg.includes("429") ||
    msg.toLowerCase().includes("high demand") ||
    msg.toLowerCase().includes("exhausted")
  ) {
    return "💡 您今天可能已达到 Gemini AI 免费额度的调用上限（每日20次限制），或 API 引擎遇到临时极高负载。您可以点击系统右上角的设置菜单 (Settings) 中更新或绑定您自己的 API Key (即可无限额使用，享有极速响应)！当然，您目前可以随时使用本页面自带的「手动拼写输入」或「表格文档导入」功能来实现本地极速收录，顺畅无缝地继续学习！";
  }
  return msg;
}

// In-Memory Dictionary Cache to preserve API quota and guarantee instant response for common test/usage vocabulary!
const DICTIONARY_CACHE: Record<string, {
  phonetic: string;
  translation: string;
  example: string;
  exampleTranslation: string;
}> = {
  "challenge": {
    phonetic: "/ˈtʃæl.ɪndʒ/",
    translation: "n. 挑战; vt. 挑战，质疑",
    example: "Learning a new language is a great challenge.",
    exampleTranslation: "学习一门新语言是一个巨大的挑战。"
  },
  "intelligence": {
    phonetic: "/ɪnˈtel.ɪ.dʒəns/",
    translation: "n. 智力，智慧; 情报",
    example: "Artificial intelligence is changing the way we work.",
    exampleTranslation: "人工智能正在改变我们的工作方式。"
  },
  "essential": {
    phonetic: "/ɪˈsen.ʃəl/",
    translation: "adj. 极其重要的，必不可少的; 本质的",
    example: "Water is essential for life.",
    exampleTranslation: "水是生命所必需的。"
  },
  "vocabulary": {
    phonetic: "/vəˈkæb.jə.ler.i/",
    translation: "n. 词汇，词汇量; 词汇表",
    example: "Reading is a great way to expand your vocabulary.",
    exampleTranslation: "阅读是扩大词汇量的好方法。"
  },
  "journey": {
    phonetic: "/ˈdʒɜː.ni/",
    translation: "n. 旅程，一趟旅行; vt. 旅行",
    example: "Enjoy the journey of learning English.",
    exampleTranslation: "享受学习英语的旅程。"
  },
  "apple": {
    phonetic: "/ˈæp.əl/",
    translation: "n. 苹果",
    example: "An apple a day keeps the doctor away.",
    exampleTranslation: "一天一个苹果，医生远离我。"
  },
  "banana": {
    phonetic: "/bəˈnɑː.nə/",
    translation: "n. 香蕉",
    example: "The monkey is happily eating a banana.",
    exampleTranslation: "猴子正在高兴地吃着香蕉。"
  },
  "cat": {
    phonetic: "/kæt/",
    translation: "n. 猫",
    example: "The white cat is sleeping on the warm sofa.",
    exampleTranslation: "那只白猫正躺在温暖的沙发上睡觉。"
  },
  "dog": {
    phonetic: "/dɒɡ/",
    translation: "n. 狗",
    example: "A loyal dog is always guard at the door.",
    exampleTranslation: "一只忠诚的狗总是守在门口。"
  },
  "science": {
    phonetic: "/ˈsaɪ.əns/",
    translation: "n. 科学，自然科学; 学问",
    example: "Science helps us understand the laws of nature.",
    exampleTranslation: "科学帮助我们理解自然界的规律。"
  },
  "technology": {
    phonetic: "/tekˈnɒl.ə.dʒi/",
    translation: "n. 科技，技术; 工业技术",
    example: "Modern technology has made communication much easier.",
    exampleTranslation: "现代科技使沟通变得更加容易。"
  },
  "education": {
    phonetic: "/ˌedʒ.ʊˈkeɪ.ʃən/",
    translation: "n. 教育; 培养，训练",
    example: "Education is the key to unlocking potential.",
    exampleTranslation: "教育是释放潜能的关键。"
  },
  "experience": {
    phonetic: "/ɪkˈspɪə.ri.əns/",
    translation: "n. 经验，体验; vt. 经历，体验",
    example: "He has years of working experience in software design.",
    exampleTranslation: "他在软件设计方面有多年的工作经验。"
  },
  "beautiful": {
    phonetic: "/ˈbjuː.tɪ.fəl/",
    translation: "adj. 美丽的，完美的，出色的",
    example: "The sunset over the mountain looks so beautiful.",
    exampleTranslation: "落日余晖洒在山峦上看起来如此美丽。"
  },
  "wonderful": {
    phonetic: "/ˈwʌn.də.fəl/",
    translation: "adj. 奇妙的，极好的，令人惊叹的",
    example: "We had a wonderful time in the amusement park.",
    exampleTranslation: "我们在游乐园里度过了一段极好的时光。"
  },
  "excellent": {
    phonetic: "/ˈek.səl.ənt/",
    translation: "adj. 卓越的，极好的，杰出的",
    example: "She received an excellent grade on her final assignment.",
    exampleTranslation: "她在期末作业中获得了极其优异的成绩。"
  },
  "important": {
    phonetic: "/ɪmˈpɔː.tənt/",
    translation: "adj. 重要的，重大的，有势力的",
    example: "It is important to review vocabulary every day.",
    exampleTranslation: "每天复习词汇是非常重要的。"
  },
  "student": {
    phonetic: "/ˈstjuː.dənt/",
    translation: "n. 学生，学者",
    example: "Every student must submit the homework by tomorrow.",
    exampleTranslation: "每个学生必须在明天之前提交作业。"
  },
  "teacher": {
    phonetic: "/ˈtiː.tʃər/",
    translation: "n. 教师，导师，老师",
    example: "Our chemistry teacher conducts interesting experiments.",
    exampleTranslation: "我们的 chemistry 老师进行着十分有趣的实验。"
  },
  "pioneer": {
    phonetic: "/ˌpaɪəˈnɪər/",
    translation: "n. 先锋，开拓者; vt. 开拓，倡导",
    example: "She was a pioneer in the field of computer science.",
    exampleTranslation: "她是计算机科学领域的先驱者。"
  },
  "innovate": {
    phonetic: "/ˈɪn.ə.veɪt/",
    translation: "vi. 创新，革新; vt. 创立，引入",
    example: "Companies must innovate to survive in the market.",
    exampleTranslation: "企业必须不断创新才能在市场中生存。"
  },
  "curiosity": {
    phonetic: "/ˌkjʊə.riˈɒs.ə.ti/",
    translation: "n. 好奇心，求知欲; 奇特罕见之物",
    example: "Children have an innate curiosity about everything.",
    exampleTranslation: "孩子们对一切事物都有一种天生的好奇心。"
  },
  "adventure": {
    phonetic: "/ədˈven.tʃər/",
    translation: "n. 冒险，奇遇; vt. 冒险",
    example: "They set off on an adventure into the deep forest.",
    exampleTranslation: "他们启程前往茂密森林深处探险。"
  }
};

// Dynamic runtime cache initialized with the preset vocabulary
const DYNAMIC_DICTIONARY_CACHE: Record<string, {
  phonetic: string;
  translation: string;
  example: string;
  exampleTranslation: string;
}> = { ...DICTIONARY_CACHE };

function getCachedWord(word: string) {
  const norm = word.toLowerCase().trim();
  return DYNAMIC_DICTIONARY_CACHE[norm] || null;
}

function cacheWord(word: string, entry: { phonetic: string; translation: string; example: string; exampleTranslation: string }) {
  const norm = word.toLowerCase().trim();
  DYNAMIC_DICTIONARY_CACHE[norm] = {
    phonetic: entry.phonetic || "/.../",
    translation: entry.translation || "释义未获取",
    example: entry.example || `Please study the word: ${word}`,
    exampleTranslation: entry.exampleTranslation || `请学习单词：${word}`
  };
}

// 1. OCR Endpoint - Extracts English words from a base64 image and directly enriches them with phonetics, translation, and examples
app.post("/api/words/ocr", async (req, res) => {
  try {
    const { image, mimeType } = req.body;
    if (!image) {
      return res.status(400).json({ error: "Missing required basic parameter: image" });
    }

    const imagePart = {
      inlineData: {
        mimeType: mimeType || "image/jpeg",
        data: image,
      },
    };
    
    const textPart = {
      text: "Analyze this image containing printed or written English text. Identify and extract any English vocabulary words, terms, or vocabulary lists. Clean up duplicates, ignore non-English phrases or random long essays. Return a clean array of individual dictionary-form English words suited for dictionary lookup.",
    };

    // Stage 1: Robust & Simple Multimodal OCR to extract English words with auto fallback support
    let extractedWords: string[] = [];
    try {
      const ocrResponse = await generateContentWithRetryAndFallback({
        model: "gemini-3.5-flash",
        contents: { parts: [imagePart, textPart] },
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              extractedWords: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: "Array of clean English words found in the image."
              }
            },
            required: ["extractedWords"]
          }
        }
      });

      const ocrText = ocrResponse.text || "{}";
      const ocrData = JSON.parse(ocrText.trim());
      extractedWords = ocrData.extractedWords || [];
    } catch (ocrErr: any) {
      console.warn("Structured OCR failed, falling back to heuristic text OCR:", ocrErr);
      
      const errMessage = ocrErr?.message || String(ocrErr);
      const errStatus = ocrErr?.status || ocrErr?.code || 0;
      const isQuota = errStatus === 429 || 
                      errMessage.includes("quota") || 
                      errMessage.includes("Quota") || 
                      errMessage.includes("RESOURCE_EXHAUSTED") ||
                      errMessage.includes("limit");
                      
      if (isQuota) {
        console.warn("OCR failed due to quota exhaust. Short circuiting fallback steps.");
        throw ocrErr;
      }

      try {
        const fallbackOcr = await generateContentWithRetryAndFallback({
          model: "gemini-3.5-flash",
          contents: { parts: [imagePart, { text: "List all English words found in this image, one word per line, no translation." }] }
        });
        const words = (fallbackOcr.text || "")
          .replace(/[^a-zA-Z\s]/g, " ")
          .split(/\s+/)
          .map(w => w.trim())
          .filter(w => w.length > 1);
        extractedWords = Array.from(new Set(words));
      } catch (fallbackOcrErr: any) {
        console.error("Critical: OCR parsing completely failed:", fallbackOcrErr);
        throw fallbackOcrErr;
      }
    }

    // Standardize to lowercase and filter out duplicates
    extractedWords = Array.from(new Set(extractedWords.map(w => w.trim()).filter(w => w.length > 1)));

    if (extractedWords.length === 0) {
      return res.json({ extractedWords: [], enrichedWords: [] });
    }

    // Stage 2: Robust Text-based dictionary enrichment with caching support
    const cachedResults: any[] = [];
    const cacheMisses: string[] = [];

    extractedWords.forEach((w) => {
      const cached = getCachedWord(w);
      if (cached) {
        cachedResults.push({
          word: w,
          ...cached
        });
      } else {
        cacheMisses.push(w);
      }
    });

    let enrichedMisses: any[] = [];

    if (cacheMisses.length > 0) {
      try {
        const enrichmentPrompt = `For each of these English words, generate the standard international phonetic alphabet (IPA phonetic symbol wrapped in slashes, e.g. /ˈæp.əl/), brief professional Chinese translation/meaning (including part of speech, e.g. 'n. 苹果; vt. 称赞'), an informative simple English example sentence, and the Chinese translation of that example sentence. Format strictly matching the schema:\nWords List: ${JSON.stringify(cacheMisses)}`;

        const enrichResponse = await generateContentWithRetryAndFallback({
          model: "gemini-3.5-flash",
          contents: enrichmentPrompt,
          config: {
            responseMimeType: "application/json",
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                enrichedWords: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      word: { type: Type.STRING },
                      phonetic: { type: Type.STRING, description: "Phonetic symbol wrapped in slashes, e.g. /ˈjuː.bɪ.kwɪ.təs/" },
                      translation: { type: Type.STRING, description: "Chinese explanation, e.g. 'adj. 无处不在的'" },
                      example: { type: Type.STRING, description: "English illustrative example sentence" },
                      exampleTranslation: { type: Type.STRING, description: "Chinese interpretation for the example sentence" }
                    },
                    required: ["word", "phonetic", "translation", "example", "exampleTranslation"]
                  }
                }
              },
              required: ["enrichedWords"]
            }
          }
        });

        const enrichText = enrichResponse.text || "{}";
        const enrichData = JSON.parse(enrichText.trim());
        const mockArray = enrichData.enrichedWords || [];
        
        for (const item of mockArray) {
          if (item && item.word) {
            cacheWord(item.word, item);
            enrichedMisses.push(item);
          }
        }
      } catch (enrichErr: any) {
        console.warn("Linguistic enrichment failed in OCR flow, using server side public dictionary fallback:", enrichErr);
        try {
          // Run resilient server-side public dictionary backup in parallel
          enrichedMisses = await Promise.all(cacheMisses.map(async (w) => {
            try {
              const url = `https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(w.toLowerCase().trim())}`;
              const dicRes = await fetch(url);
              if (dicRes.ok) {
                const dicData: any = await dicRes.json();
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
                  const enrichedItem = {
                    phonetic: cleanPhonetic,
                    translation: defText || "英汉/英英对照解析",
                    example: sampleSentence || `Study the word: ${w}`,
                    exampleTranslation: "练习拼写和记忆该词汇。"
                  };
                  cacheWord(w, enrichedItem);
                  return {
                    word: w,
                    ...enrichedItem
                  };
                }
              }
            } catch (apiErr) {
              console.warn(`Public dictionary fallback for OCR word ${w} failed:`, apiErr);
            }
            const fallbackItem = {
              phonetic: "/.../",
              translation: "AI额度不足 & 未获取到音标（可后续手动编辑修改）",
              example: `Please study the word: ${w}`,
              exampleTranslation: `请学习单词：${w}`
            };
            cacheWord(w, fallbackItem);
            return {
              word: w,
              ...fallbackItem
            };
          }));
        } catch (innerErr) {
          console.error("Critical: Public dictionary backup failed in OCR flow:", innerErr);
          enrichedMisses = cacheMisses.map(w => ({
            word: w,
            phonetic: "/.../",
            translation: "在线字典释义暂不可用",
            example: `Please study the word: ${w}`,
            exampleTranslation: `请学习单词：${w}`
          }));
        }
      }
    }

    // Merge cached results and newly enriched misses in original order of extractedWords
    const finalEnrichedList = extractedWords.map((w) => {
      const cached = getCachedWord(w);
      if (cached) {
        return {
          word: w,
          ...cached
        };
      }
      return {
        word: w,
        phonetic: "/.../",
        translation: "在线字典释义暂不可用",
        example: `Please study the word: ${w}`,
        exampleTranslation: `请学习单词：${w}`
      };
    });

    // Ensure all returned objects are normalized nicely
    const normalizedEnriched = finalEnrichedList.map((item: any) => {
      return {
        word: item.word || "",
        phonetic: item.phonetic || "/.../",
        translation: item.translation || "释义未获取",
        example: item.example || "No example sentence generated.",
        exampleTranslation: item.exampleTranslation || "暂无例句翻译。"
      };
    });

    return res.json({ 
      extractedWords: extractedWords, 
      enrichedWords: normalizedEnriched 
    });

  } catch (err: any) {
    console.error("OCR Endpoint Error:", err);
    return res.status(500).json({ error: getFriendlyErrorMessage(err) });
  }
});

// 2. Vocabulary Enrichment Endpoint - Batch generates phonetic symbols, meanings, and examples
app.post("/api/words/enrich", async (req, res) => {
  try {
    const { words } = req.body;
    if (!words || !Array.isArray(words) || words.length === 0) {
      return res.status(400).json({ error: "Required parameter 'words' must be a non-empty array." });
    }

    // Limit batch size to 15 to ensure speedy responsive answers
    const batch = words.slice(0, 15);

    // Filter out words that are already in the cache!
    const results: any[] = [];
    const cacheMisses: string[] = [];

    batch.forEach((w) => {
      const cached = getCachedWord(w);
      if (cached) {
        results.push({
          word: w,
          ...cached
        });
      } else {
        cacheMisses.push(w);
      }
    });

    // If everything is satisfied by the cache, return immediately!
    if (cacheMisses.length > 0) {
      let enrichedMisses: any[] = [];
      try {
        const prompt = `For each of these English words, generate the standard international phonetic alphabet (IPA phonetic symbol), brief professional Chinese translation/meaning (including part of speech), an informative simple English example sentence, and the Chinese translation of that example sentence. Format the response strictly matching the schema for high-quality structured output.\nWords List: ${JSON.stringify(cacheMisses)}`;

        const response = await generateContentWithRetryAndFallback({
          model: "gemini-3.5-flash",
          contents: prompt,
          config: {
            responseMimeType: "application/json",
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                enrichedWords: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      word: { type: Type.STRING },
                      phonetic: { type: Type.STRING, description: "Phonetic symbol wrapped in slashes, e.g. /ˈæp.əl/" },
                      translation: { type: Type.STRING, description: "Chinese explanation, e.g. 'n. 苹果; vt. 称赞'" },
                      example: { type: Type.STRING, description: "English illustrative sentence suitable for learning." },
                      exampleTranslation: { type: Type.STRING, description: "Chinese interpretation for the example sentence." }
                    },
                    required: ["word", "phonetic", "translation", "example", "exampleTranslation"]
                  }
                }
              },
              required: ["enrichedWords"]
            }
          }
        });

        const bodyText = response.text || "{}";
        const data = JSON.parse(bodyText.trim());
        const mockArray = data.enrichedWords || [];
        
        for (const item of mockArray) {
          if (item && item.word) {
            cacheWord(item.word, item);
          }
        }
      } catch (genaiErr: any) {
        console.warn("Gemini enrichment failed for misses. Initiating server side public dictionary fallback...", genaiErr);
        try {
          await Promise.all(cacheMisses.map(async (w) => {
            try {
              const url = `https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(w.toLowerCase().trim())}`;
              const dicRes = await fetch(url);
              if (dicRes.ok) {
                const dicData: any = await dicRes.json();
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
                  const enrichedItem = {
                    phonetic: cleanPhonetic,
                    translation: defText || "英汉/英英对照解析",
                    example: sampleSentence || `Study the word: ${w}`,
                    exampleTranslation: "练习拼写和记忆该词汇。"
                  };
                  cacheWord(w, enrichedItem);
                  return;
                }
              }
            } catch (apiErr) {
              console.warn(`Server side public dictionary query for ${w} failed:`, apiErr);
            }
            const fallbackItem = {
              phonetic: "/.../",
              translation: "（AI额度已满，可用首页面板 [编辑] 补充修改）",
              example: `Practice spelling the word: ${w}`,
              exampleTranslation: "练习拼写该词汇。"
            };
            cacheWord(w, fallbackItem);
          }));
        } catch (innerErr) {
          console.error("Critical: server side public dictionary fallback failed for misses:", innerErr);
          cacheMisses.forEach(w => {
            cacheWord(w, {
              phonetic: "/.../",
              translation: "暂无译文，请点击手动修改",
              example: `Study the word: ${w}`,
              exampleTranslation: `学习单词：${w}`
            });
          });
        }
      }
    }

    // Merge in original order of 'batch'
    const finalEnrichedList = batch.map(w => {
      const cached = getCachedWord(w);
      if (cached) {
        return {
          word: w,
          ...cached
        };
      }
      return {
        word: w,
        phonetic: "/.../",
        translation: "暂无译文，请点击手动修改",
        example: `Study the word: ${w}`,
        exampleTranslation: `学习单词：${w}`
      };
    });

    return res.json({ enrichedWords: finalEnrichedList });
  } catch (err: any) {
    console.error("Enrichment Endpoint Error:", err);
    return res.status(500).json({ error: getFriendlyErrorMessage(err) });
  }
});

// Serve Frontend using Vite or static dist
async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
    console.log("Mounted Vite Dev Middleware.");
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
    console.log("Serving static files from dist directory.");
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Express custom server bootstrapped at http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Server Startup Failure:", err);
});
