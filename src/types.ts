/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface Word {
  id: string;
  word: string;
  phonetic: string;
  translation: string;
  example: string;
  exampleTranslation: string;
  dateAdded: string;
  source: 'manual' | 'file' | 'photo';
  
  // Learning statistics
  correctCount: number;
  wrongCount: number;
  streak: number; 
  status: 'new' | 'learning' | 'mastered';
  lastTestedDate?: string;
}

export interface TestResult {
  wordId: string;
  word: string;
  userAnswer: string;
  isCorrect: boolean;
  phonetic: string;
  translation: string;
  example: string;
  exampleTranslation: string;
}

export interface SessionSummary {
  id: string;
  date: string;
  completedList: TestResult[];
  correctCount: number;
  wrongCount: number;
}
