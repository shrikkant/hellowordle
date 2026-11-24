import type { TileState } from './logic';

export type ShareOutcome = 'shared' | 'copied' | 'downloaded' | 'cancelled';

const SITE = 'wordbaazi.com';
const FONT = "'Helvetica Neue', Helvetica, Arial, sans-serif";

// Card geometry, in image pixels.
const WIDTH = 1080;
const TILE = 150;
const GAP = 16;
const RADIUS = 30;
const GRID_TOP = 330;
const FOOTER = 170;

/** "Wordbaazi #92 5/6", or "X/6" for a loss. */
export function shareText(puzzleNumber: number, guessCount: number, won: boolean): string {
  return `Wordbaazi #${puzzleNumber} ${won ? guessCount : 'X'}/6`;
}

function cssVar(name: string, fallback: string): string {
  // Read from body: that's where the high-contrast class swaps the palette.
  return getComputedStyle(document.body).getPropertyValue(name).trim() || fallback;
}

function roundedRect(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + size, y, x + size, y + size, r);
  ctx.arcTo(x + size, y + size, x, y + size, r);
  ctx.arcTo(x, y + size, x, y, r);
  ctx.arcTo(x, y, x + size, y, r);
  ctx.closePath();
}

/** Draws the spoiler-free result card: wordmark, score, and the colored grid (no letters). */
export function renderShareCard(puzzleNumber: number, rows: TileState[][], won: boolean): HTMLCanvasElement {
  const colors: Record<TileState, string> = {
    correct: cssVar('--correct', '#0e7c86'),
    present: cssVar('--present', '#e8a020'),
    absent: cssVar('--absent', '#3d4451'),
  };
  const ink = cssVar('--text', '#1e293b');

  const gridHeight = rows.length * TILE + (rows.length - 1) * GAP;
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = GRID_TOP + gridHeight + FOOTER;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Wordmark: "Word" in ink, "baazi" in the brand accent, centered as one unit.
  ctx.font = `800 96px ${FONT}`;
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  const wordW = ctx.measureText('Word').width;
  const baaziW = ctx.measureText('baazi').width;
  const markX = (WIDTH - wordW - baaziW) / 2;
  ctx.fillStyle = ink;
  ctx.fillText('Word', markX, 160);
  ctx.fillStyle = colors.correct;
  ctx.fillText('baazi', markX + wordW, 160);

  ctx.textAlign = 'center';
  ctx.fillStyle = ink;
  ctx.font = `700 60px ${FONT}`;
  ctx.fillText(`#${puzzleNumber}  ·  ${won ? rows.length : 'X'}/6`, WIDTH / 2, 258);

  const gridLeft = (WIDTH - (5 * TILE + 4 * GAP)) / 2;
  rows.forEach((row, r) => {
    row.forEach((state, c) => {
      ctx.fillStyle = colors[state];
      roundedRect(ctx, gridLeft + c * (TILE + GAP), GRID_TOP + r * (TILE + GAP), TILE, RADIUS);
      ctx.fill();
    });
  });

  ctx.fillStyle = '#64748b';
  ctx.font = `600 44px ${FONT}`;
  ctx.fillText(SITE, WIDTH / 2, canvas.height - 66);

  return canvas;
}

/**
 * Shares the result card through the native share sheet where the browser can
 * share files; otherwise copies the image to the clipboard, and failing that
 * downloads it.
 */
export async function shareResult(puzzleNumber: number, rows: TileState[][], won: boolean): Promise<ShareOutcome> {
  const canvas = renderShareCard(puzzleNumber, rows, won);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error('Could not render the result image');

  const name = `wordbaazi-${puzzleNumber}.png`;
  const file = new File([blob], name, { type: 'image/png' });
  const text = `${shareText(puzzleNumber, rows.length, won)}\nhttps://${SITE}`;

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
