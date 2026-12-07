import type { TileState } from './logic';

export type ShareOutcome = 'shared' | 'copied' | 'downloaded' | 'cancelled';

const SITE = 'wordbaazi.com';
const FONT = "'Helvetica Neue', Helvetica, Arial, sans-serif";

// Indexed by guesses used on a win; same words as the in-game win toasts.
const WIN_SHOUTS = ['Chha gaye!', 'Zabardast!', 'Kya baat hai!', 'Shabash!', 'Badhiya!', 'Bach gaye!'];

/**
 * The caption sent with the card. Written for someone who has never heard of
 * the game: what happened, a dare, what the game is, and where to play.
 */
export function shareText(puzzleNumber: number, guessCount: number, won: boolean): string {
  const brag = won
    ? `I cracked Wordbaazi #${puzzleNumber} in ${guessCount}/6 🎯 Can you beat me?`
    : `Wordbaazi #${puzzleNumber} beat me 😅 Can you crack it?`;
  return `${brag}\nGuess the 5-letter word in 6 tries. Free, nothing to install:`;
}

export function cssVar(name: string, fallback: string): string {
  // Read from body: that's where the high-contrast class swaps the palette.
  return getComputedStyle(document.body).getPropertyValue(name).trim() || fallback;
}

export function roundedRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, r: number, h: number = w) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export interface CardSpec {
  mark: [string, string]; // wordmark: ink part + accent part
  tagline: string; // what the game is, for someone who has never seen it
  shout: string; // big headline
  detail: string; // the result in words
  grid: string[][]; // one fill colour per square, row by row (no letters: spoiler-free)
  dare: string; // the challenge to the person receiving it
  cta: string; // button label
}

// Card geometry, in image pixels.
const WIDTH = 1080;
const GAP = 14;
const GRID_TOP = 480;

/**
 * Draws a result card that explains itself and invites a reply: wordmark and
 * one-line description, the result as a headline, the spoiler-free grid, a
 * dare, and a button-shaped call to action.
 */
export function renderCard(spec: CardSpec): HTMLCanvasElement {
  const ink = cssVar('--text', '#1e293b');
  const accent = cssVar('--correct', '#0e7c86');
  const cols = spec.grid[0].length;
  const tile = cols === 5 ? 124 : 150;
  const gridHeight = spec.grid.length * tile + (spec.grid.length - 1) * GAP;

  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = GRID_TOP + gridHeight + 370;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  // Soft band behind the header so the card reads as a designed thing, not a screenshot.
  ctx.fillStyle = '#f1f5f9';
  ctx.fillRect(0, 0, WIDTH, 212);

  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  ctx.font = `800 80px ${FONT}`;
  const aW = ctx.measureText(spec.mark[0]).width;
  const bW = ctx.measureText(spec.mark[1]).width;
  const markX = (WIDTH - aW - bW) / 2;
  ctx.fillStyle = ink;
  ctx.fillText(spec.mark[0], markX, 112);
  ctx.fillStyle = accent;
  ctx.fillText(spec.mark[1], markX + aW, 112);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#475569';
  ctx.font = `600 38px ${FONT}`;
  ctx.fillText(spec.tagline, WIDTH / 2, 172);

  ctx.fillStyle = accent;
  ctx.font = `800 104px ${FONT}`;
  ctx.fillText(spec.shout, WIDTH / 2, 340);
  ctx.fillStyle = ink;
  ctx.font = `700 50px ${FONT}`;
  ctx.fillText(spec.detail, WIDTH / 2, 418);

  const gridLeft = (WIDTH - (cols * tile + (cols - 1) * GAP)) / 2;
  spec.grid.forEach((row, r) => {
    row.forEach((fill, c) => {
      ctx.fillStyle = fill;
      roundedRect(ctx, gridLeft + c * (tile + GAP), GRID_TOP + r * (tile + GAP), tile, 26);
      ctx.fill();
    });
  });

  const below = GRID_TOP + gridHeight;
  ctx.fillStyle = ink;
  ctx.font = `800 68px ${FONT}`;
  ctx.fillText(spec.dare, WIDTH / 2, below + 118);

  // Call to action, shaped like a button so it reads as "tap here".
  ctx.font = `700 46px ${FONT}`;
  const ctaW = ctx.measureText(spec.cta).width + 120;
  ctx.fillStyle = accent;
  roundedRect(ctx, (WIDTH - ctaW) / 2, below + 172, ctaW, 55, 110);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.fillText(spec.cta, WIDTH / 2, below + 243);

  return canvas;
}

export function renderShareCard(puzzleNumber: number, rows: TileState[][], won: boolean): HTMLCanvasElement {
  const colors: Record<TileState, string> = {
    correct: cssVar('--correct', '#0e7c86'),
    present: cssVar('--present', '#e8a020'),
    absent: cssVar('--absent', '#3d4451'),
  };
  return renderCard({
    mark: ['Word', 'baazi'],
    tagline: 'Guess the 5-letter word in 6 tries',
    shout: won ? WIN_SHOUTS[rows.length - 1] : 'Uff!',
    detail: won ? `I cracked puzzle #${puzzleNumber} in ${rows.length}/6` : `Puzzle #${puzzleNumber} beat me`,
    grid: rows.map((row) => row.map((state) => colors[state])),
    dare: won ? 'Can you beat me?' : 'Can you crack it?',
    cta: `Play free at ${SITE}`,
  });
}

/**
 * Shares the result card through the native share sheet where the browser can
 * share files; otherwise copies the image to the clipboard, and failing that
 * downloads it.
 */
export function shareResult(puzzleNumber: number, rows: TileState[][], won: boolean): Promise<ShareOutcome> {
  return shareCanvas(
    renderShareCard(puzzleNumber, rows, won),
    `wordbaazi-${puzzleNumber}.png`,
    `${shareText(puzzleNumber, rows.length, won)}\nhttps://${SITE}`,
  );
}

/** Delivers a rendered card: share sheet, then clipboard, then download. */
export async function shareCanvas(canvas: HTMLCanvasElement, name: string, text: string): Promise<ShareOutcome> {
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error('Could not render the result image');

  const file = new File([blob], name, { type: 'image/png' });

  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], text });
      return 'shared';
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return 'cancelled';
      // Any other failure: fall through to the clipboard/download paths.
    }
  }

  try {
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
    return 'copied';
  } catch {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return 'downloaded';
  }
}
