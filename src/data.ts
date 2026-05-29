/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Word } from "./types";

export const PRESET_WORDS: Word[] = [
  {
    id: "preset-1",
    word: "challenge",
    phonetic: "/ˈtʃæl.ɪndʒ/",
    translation: "n. 挑战; vt. 挑战，质疑",
    example: "Learning a new language is a great challenge.",
    exampleTranslation: "学习一门新语言是一个巨大的挑战。",
    dateAdded: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000).toISOString(),
    source: "manual",
    correctCount: 2,
    wrongCount: 1,
    streak: 1,
    status: "learning"
  },
  {
    id: "preset-2",
    word: "intelligence",
    phonetic: "/ɪnˈtel.ɪ.dʒəns/",
    translation: "n. 智力，智慧; 情报",
    example: "Artificial intelligence is changing the way we work.",
    exampleTranslation: "人工智能正在改变我们的工作方式。",
    dateAdded: new Date(Date.now() - 4 * 24 * 60 * 60 * 1000).toISOString(),
    source: "manual",
    correctCount: 4,
    wrongCount: 0,
    streak: 4,
    status: "mastered"
  },
  {
    id: "preset-3",
    word: "essential",
    phonetic: "/ɪˈsen.ʃəl/",
    translation: "adj. 极其重要的，必不可少的; 本质的",
    example: "Water is essential for life.",
    exampleTranslation: "水是生命所必需的。",
    dateAdded: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString(),
    source: "manual",
    correctCount: 0,
    wrongCount: 0,
    streak: 0,
    status: "new"
  },
  {
    id: "preset-4",
    word: "vocabulary",
    phonetic: "/vəˈkæb.jə.ler.i/",
    translation: "n. 词汇，词汇量; 词汇表",
    example: "Reading is a great way to expand your vocabulary.",
    exampleTranslation: "阅读是扩大词汇量的好方法。",
    dateAdded: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString(),
    source: "manual",
    correctCount: 1,
    wrongCount: 2,
    streak: 0,
    status: "learning"
  },
  {
    id: "preset-5",
    word: "journey",
    phonetic: "/ˈdʒɜː.ni/",
    translation: "n. 旅程，一趟旅行; vt. 旅行",
    example: "Enjoy the journey of learning English.",
    exampleTranslation: "享受学习英语的旅程。",
    dateAdded: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000).toISOString(),
    source: "manual",
    correctCount: 0,
    wrongCount: 0,
    streak: 0,
    status: "new"
  }
];
