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

// 1. OCR Endpoint - Extracts English words from a base64 image and directly enriches them with phonetics, translation, and examples
app.post("/api/words/ocr", async (req, res) => {
  try {
    const { image, mimeType } = req.body;
    if (!image) {
      return res.status(400).json({ error: "Missing required basic parameter: image" });
    }

    const ai = getGenAI();
    const imagePart = {
      inlineData: {
        mimeType: mimeType || "image/jpeg",
        data: image,
      },
    };
    
    const textPart = {
      text: "Analyze this image containing printed or written English text. Identify and extract any English vocabulary words, terms, or vocabulary lists. Clean up duplicates, ignore non-English phrases or random long essays. For each extracted English word, generate the standard international phonetic alphabet (IPA phonetic symbol wrapped in slashes, e.g. /ˈæp.əl/), brief professional Chinese translation/meaning (including part of speech, e.g. 'n. 苹果; vt. 称赞'), an informative simple English example sentence, and the Chinese translation of that example sentence.",
    };

    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash",
      contents: { parts: [imagePart, textPart] },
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
              },
              description: "Array of extracted, unique, clean English words with full dictionary enrichment."
            }
          },
          required: ["enrichedWords"]
        }
      }
    });

    const bodyText = response.text || "{}";
    try {
      const data = JSON.parse(bodyText.trim());
      const enriched = data.enrichedWords || [];
      const extracted = enriched.map((item: any) => item.word);
      return res.json({ 
        extractedWords: extracted, 
        enrichedWords: enriched 
      });
    } catch {
      // In case structured generation output fails, fallback to simple heuristic word extraction
      const words = bodyText
        .replace(/[^a-zA-Z\s]/g, " ")
        .split(/\s+/)
        .map(w => w.trim().toLowerCase())
        .filter(w => w.length > 1);
      const unique = Array.from(new Set(words));
      const fallbackEnriched = unique.map(w => ({
        word: w,
        phonetic: "/.../",
        translation: "自动提取结果",
        example: `Please study the word: ${w}`,
        exampleTranslation: `请学习单词：${w}`
      }));
      return res.json({ 
        extractedWords: unique, 
        enrichedWords: fallbackEnriched 
      });
    }
  } catch (err: any) {
    console.error("OCR Endpoint Error:", err);
    return res.status(500).json({ error: err.message || "Failed to process image OCR" });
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
    const ai = getGenAI();

    const prompt = `For each of these English words, generate the standard international phonetic alphabet (IPA phonetic symbol), brief professional Chinese translation/meaning (including part of speech), an informative simple English example sentence, and the Chinese translation of that example sentence. Format the response strictly matching the schema for high-quality structured output.\nWords List: ${JSON.stringify(batch)}`;

    const response = await ai.models.generateContent({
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
    try {
      const data = JSON.parse(bodyText.trim());
      return res.json({ enrichedWords: data.enrichedWords || [] });
    } catch {
      // Fallback if structured output had any glitch
      const mockResult = batch.map(w => ({
        word: w,
        phonetic: "/.../",
        translation: "译文加载失败，请重试",
        example: `Study the word: ${w}`,
        exampleTranslation: `学习单词：${w}`
      }));
      return res.json({ enrichedWords: mockResult });
    }
  } catch (err: any) {
    console.error("Enrichment Endpoint Error:", err);
    return res.status(500).json({ error: err.message || "Failed to enrich words" });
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
