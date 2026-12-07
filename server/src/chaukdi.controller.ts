import { BadRequestException, Body, Controller, Get, Param, Post, Req, UseGuards } from '@nestjs/common';
import { pool } from './db';
import { AuthGuard } from './auth.guard';

const MAX_MISTAKES = 4;

const isGuess = (g: unknown): g is string[] =>
  Array.isArray(g) && g.length === 4 && g.every((w) => typeof w === 'string' && w.length <= 32);

// Chaukdi (four groups of four). Kept apart from the word game's `games` table
// so the two games' puzzle numbers, results and streaks never mix.
@Controller('chaukdi')
@UseGuards(AuthGuard)
export class ChaukdiController {
  @Post('games')
  async saveGame(
    @Req() req: { userId: string },
    @Body() body: { puzzleNumber?: unknown; won?: unknown; mistakes?: unknown; board?: unknown },
  ) {
    if (
      !body ||
      typeof body.puzzleNumber !== 'number' ||
      !Number.isInteger(body.puzzleNumber) ||
      body.puzzleNumber < 1 ||
      typeof body.won !== 'boolean' ||
      typeof body.mistakes !== 'number' ||
      !Number.isInteger(body.mistakes) ||
      body.mistakes < 0 ||
      body.mistakes > MAX_MISTAKES ||
      !Array.isArray(body.board) ||
      body.board.length > 4 + MAX_MISTAKES ||
      !body.board.every(isGuess)
    ) {
      throw new BadRequestException('Expected { puzzleNumber: int, won: boolean, mistakes: 0-4, board: string[4][] }');
    }
    if (body.won === (body.mistakes === MAX_MISTAKES)) {
      throw new BadRequestException('a win has fewer than 4 mistakes; a loss has exactly 4');
    }
    // Idempotent: first write per (user, puzzle) wins; repeats are ignored.
    await pool.query(
      `INSERT INTO chaukdi_games (user_id, puzzle_number, won, mistakes, board_json)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (user_id, puzzle_number) DO NOTHING`,
      [req.userId, body.puzzleNumber, body.won, body.mistakes, JSON.stringify(body.board)],
    );
    return { ok: true };
  }

  @Get('games/:puzzleNumber')
  async getGame(@Req() req: { userId: string }, @Param('puzzleNumber') puzzleNumber: string) {
    const n = Number(puzzleNumber);
    if (!Number.isInteger(n) || n < 1) {
      throw new BadRequestException('puzzleNumber must be a positive integer');
    }
    const { rows } = await pool.query<{ won: boolean; mistakes: number; board_json: string }>(
      'SELECT won, mistakes, board_json FROM chaukdi_games WHERE user_id = $1 AND puzzle_number = $2',
      [req.userId, n],
    );
    if (rows.length === 0) return { found: false };
    const row = rows[0];
    let board: string[][] = [];
    try {
      const parsed = JSON.parse(row.board_json);
      if (Array.isArray(parsed)) board = parsed.filter(isGuess);
    } catch {
      // corrupt board_json: report the result without a board
    }
    return { found: true, won: row.won, mistakes: row.mistakes, board };
  }

  @Get('stats')
  async stats(@Req() req: { userId: string }) {
    const { rows } = await pool.query<{ puzzle_number: number; won: boolean; mistakes: number }>(
      'SELECT puzzle_number, won, mistakes FROM chaukdi_games WHERE user_id = $1 ORDER BY puzzle_number ASC',
      [req.userId],
    );

    const played = rows.length;
    const wins = rows.filter((r) => r.won).length;
    const winPct = played === 0 ? 0 : Math.round((wins / played) * 100);

    // Wins bucketed by mistakes made (0 = flawless).
    const distribution: Record<number, number> = { 0: 0, 1: 0, 2: 0, 3: 0 };
    for (const r of rows) {
      if (r.won && r.mistakes >= 0 && r.mistakes < MAX_MISTAKES) distribution[r.mistakes]++;
    }

    // Streaks: consecutive won puzzleNumbers; a gap in puzzle numbers or a loss breaks the run.
    let maxStreak = 0;
    let run = 0;
    let prevPuzzle: number | null = null;
    for (const r of rows) {
      if (r.won) {
        run = prevPuzzle !== null && r.puzzle_number === prevPuzzle + 1 && run > 0 ? run + 1 : 1;
      } else {
        run = 0;
      }
      maxStreak = Math.max(maxStreak, run);
      prevPuzzle = r.puzzle_number;
    }

    return { played, winPct, currentStreak: run, maxStreak, distribution };
  }
}
