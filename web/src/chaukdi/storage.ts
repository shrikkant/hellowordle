import type { ChaukdiStatus } from './logic';
import type { PuzzleResult, Stats } from '../game/storage';

export interface SavedChaukdi {
  puzzleNumber: number;
  guesses: string[][];
  status: ChaukdiStatus;
}

const GAME_PREFIX = 'wb-chaukdi-game-';
const RESULTS_KEY = 'wb-chaukdi-results';

const hasStorage = () => typeof window !== 'undefined' && !!window.localStorage;

export function loadGame(puzzleNumber: number): SavedChaukdi | null {
  if (!hasStorage()) return null;
  try {
    const raw = localStorage.getItem(GAME_PREFIX + puzzleNumber);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function saveGame(game: SavedChaukdi): void {
  if (!hasStorage()) return;
  localStorage.setItem(GAME_PREFIX + game.puzzleNumber, JSON.stringify(game));
}

/** Per-puzzle outcomes; `guesses` holds the number of mistakes made (0-4). */
export function getResults(): Record<number, PuzzleResult> {
  if (!hasStorage()) return {};
  try {
    const raw = localStorage.getItem(RESULTS_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function recordResult(puzzleNumber: number, won: boolean, mistakes: number): void {
  if (!hasStorage()) return;
  const results = getResults();
  if (results[puzzleNumber]) return;
  results[puzzleNumber] = { won, guesses: mistakes };
  localStorage.setItem(RESULTS_KEY, JSON.stringify(results));
}

// Same streak rules as the word game; the distribution counts wins by mistakes made (0-3).
export function getLocalStats(): Stats {
  const results = getResults();
  const numbers = Object.keys(results).map(Number).sort((a, b) => a - b);
  const distribution: Record<number, number> = { 0: 0, 1: 0, 2: 0, 3: 0 };
  let wins = 0;
  let maxStreak = 0;
  let run = 0;
  let prev: number | null = null;
  for (const n of numbers) {
    const r = results[n];
    if (r.won) {
      wins++;
      if (r.guesses != null) distribution[r.guesses] = (distribution[r.guesses] ?? 0) + 1;
      run = prev === n - 1 && run > 0 ? run + 1 : 1;
    } else {
      run = 0;
    }
    maxStreak = Math.max(maxStreak, run);
    prev = n;
  }
  return {
    played: numbers.length,
    winPct: numbers.length ? Math.round((wins / numbers.length) * 100) : 0,
    currentStreak: run,
    maxStreak,
    distribution,
  };
}
