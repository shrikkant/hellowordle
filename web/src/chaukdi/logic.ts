import { PUZZLES } from './puzzles';
import type { ChaukdiPuzzle } from './puzzles';

export type ChaukdiStatus = 'playing' | 'won' | 'lost';

export const MAX_MISTAKES = 4;

// Chaukdi launch: this local date is puzzle #1. Set it to the real launch day
// before shipping; every client must use the same date.
const EPOCH = new Date(2026, 11, 7);

export function getPuzzleNumber(now: Date = new Date()): number {
  const start = new Date(EPOCH.getFullYear(), EPOCH.getMonth(), EPOCH.getDate());
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.max(1, Math.round((today.getTime() - start.getTime()) / 86400000) + 1);
}

export function getPuzzleDate(puzzleNumber: number): Date {
  return new Date(EPOCH.getFullYear(), EPOCH.getMonth(), EPOCH.getDate() + (puzzleNumber - 1));
}

export function getPuzzle(puzzleNumber: number): ChaukdiPuzzle {
  const i = puzzleNumber - 1;
  return PUZZLES[((i % PUZZLES.length) + PUZZLES.length) % PUZZLES.length];
}

/** Level (0-3) of the group a word belongs to. */
export function levelOf(puzzle: ChaukdiPuzzle, word: string): number {
  return puzzle.groups.findIndex((g) => g.words.includes(word));
}

/** The group level a guess solves, or -1 when the four words are not one group. */
export function solvedLevel(puzzle: ChaukdiPuzzle, guess: string[]): number {
  const level = levelOf(puzzle, guess[0]);
  return guess.every((w) => levelOf(puzzle, w) === level) ? level : -1;
}

/** True when exactly three of the four words share a group. */
export function isOneAway(puzzle: ChaukdiPuzzle, guess: string[]): boolean {
  const counts = [0, 0, 0, 0];
  guess.forEach((w) => counts[levelOf(puzzle, w)]++);
  return counts.includes(3);
}

export const sameGuess = (a: string[], b: string[]) => a.length === b.length && a.every((w) => b.includes(w));

export interface Progress {
  solved: number[]; // group levels in the order they were found
  mistakes: number;
  status: ChaukdiStatus;
}

/** Everything about a game follows from its list of guesses. */
export function progressOf(puzzle: ChaukdiPuzzle, guesses: string[][]): Progress {
  const solved: number[] = [];
  let mistakes = 0;
  for (const g of guesses) {
    const level = solvedLevel(puzzle, g);
    if (level >= 0) solved.push(level);
    else mistakes++;
  }
  const status: ChaukdiStatus = solved.length === 4 ? 'won' : mistakes >= MAX_MISTAKES ? 'lost' : 'playing';
  return { solved, mistakes, status };
}
