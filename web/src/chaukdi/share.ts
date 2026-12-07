import { cssVar, renderCard, shareCanvas } from '../game/share';
import type { ShareOutcome } from '../game/share';

const SITE = 'wordbaazi.com';

// Indexed by mistakes made on a win; same words as the in-game win toasts.
const WIN_SHOUTS = ['Chha gaye!', 'Zabardast!', 'Shabash!', 'Bach gaye!'];

const score = (mistakes: number) => (mistakes === 0 ? 'with no mistakes' : `with ${mistakes} mistake${mistakes === 1 ? '' : 's'}`);

/** The caption sent with the card: the result, a dare, and what the game is. */
export function shareText(puzzleNumber: number, mistakes: number, won: boolean): string {
  const brag = won
    ? `I solved Chaukdi #${puzzleNumber} ${score(mistakes)} 🎯 Can you beat me?`
    : `Chaukdi #${puzzleNumber} beat me 😅 Can you crack it?`;
  return `${brag}\nSort 16 words into 4 hidden groups. Free, nothing to install:`;
}

/** Spoiler-free card: one row per guess, each square coloured by the group its word belonged to. */
export function renderShareCard(puzzleNumber: number, rows: number[][], mistakes: number, won: boolean): HTMLCanvasElement {
  const colors = [
    cssVar('--ck-1', '#f2b53a'),
    cssVar('--ck-2', '#62aaea'),
    cssVar('--ck-3', '#0e7c86'),
    cssVar('--ck-4', '#33306b'),
  ];
  return renderCard({
    mark: ['Chauk', 'di'],
    tagline: 'Sort 16 words into 4 hidden groups',
    shout: won ? WIN_SHOUTS[mistakes] : 'Uff!',
    detail: won ? `I solved puzzle #${puzzleNumber} ${score(mistakes)}` : `Puzzle #${puzzleNumber} beat me`,
    grid: rows.map((row) => row.map((level) => colors[level])),
    dare: won ? 'Can you beat me?' : 'Can you crack it?',
    cta: `Play free at ${SITE}/chaukdi`,
  });
}

export function shareResult(puzzleNumber: number, rows: number[][], mistakes: number, won: boolean): Promise<ShareOutcome> {
  return shareCanvas(
    renderShareCard(puzzleNumber, rows, mistakes, won),
    `chaukdi-${puzzleNumber}.png`,
    `${shareText(puzzleNumber, mistakes, won)}\nhttps://${SITE}/chaukdi`,
  );
}
