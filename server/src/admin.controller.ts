import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { AdminGuard } from './admin.guard';
import { pool } from './db';

// Day boundaries for every "per day" figure. Players are mostly in India and
// the puzzle rolls over at local midnight, so UTC days would split an evening.
const TZ = process.env.ADMIN_TZ || 'Asia/Kolkata';

const RANGES = [7, 30, 90];

function clampInt(value: string | undefined, fallback: number, min: number, max: number): number {
  const n = Number(value);
  if (!Number.isInteger(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

// "Active" throughout means: a signed-in user finished at least one puzzle.
// That is the only activity the server records — anonymous play and visits
// that end without a finished game never reach the database.
@Controller('admin')
@UseGuards(AdminGuard)
export class AdminController {
  @Get('overview')
  async overview(@Query('days') daysParam?: string) {
    const requested = Number(daysParam);
    const days = RANGES.includes(requested) ? requested : 30;

    const [totals, active, series, distribution, deletions] = await Promise.all([
      pool.query<{ users: number; games: number; wins: number; pending_deletions: number }>(
        `SELECT
           (SELECT count(*)::int FROM users) AS users,
           (SELECT count(*)::int FROM games) AS games,
           (SELECT count(*)::int FROM games WHERE won) AS wins,
           (SELECT count(*)::int FROM deletion_requests WHERE status = 'pending') AS pending_deletions`,
      ),
      // Rolling windows of whole local days, each ending today.
      pool.query<{ today: number; yesterday: number; d7: number; d30: number }>(
        `WITH t AS (SELECT (now() AT TIME ZONE $1::text)::date AS today),
              g AS (SELECT user_id, (created_at AT TIME ZONE $1::text)::date AS day FROM games
                    WHERE created_at >= now() - interval '32 days')
         SELECT
           count(DISTINCT user_id) FILTER (WHERE day = t.today)::int AS today,
           count(DISTINCT user_id) FILTER (WHERE day = t.today - 1)::int AS yesterday,
           count(DISTINCT user_id) FILTER (WHERE day > t.today - 7)::int AS d7,
           count(DISTINCT user_id) FILTER (WHERE day > t.today - 30)::int AS d30
         FROM g CROSS JOIN t`,
        [TZ],
      ),
      pool.query<{ day: string; active_users: number; games: number; wins: number; signups: number }>(
        `WITH t AS (SELECT (now() AT TIME ZONE $1::text)::date AS today),
              days AS (SELECT generate_series(t.today - ($2::int - 1), t.today, interval '1 day')::date AS day FROM t),
              g AS (SELECT (created_at AT TIME ZONE $1::text)::date AS day,
                           count(DISTINCT user_id)::int AS active_users,
                           count(*)::int AS games,
                           (count(*) FILTER (WHERE won))::int AS wins
                    FROM games
                    WHERE created_at >= now() - make_interval(days => $2::int + 1)
                    GROUP BY 1),
              u AS (SELECT (created_at AT TIME ZONE $1::text)::date AS day, count(*)::int AS signups
                    FROM users
                    WHERE created_at >= now() - make_interval(days => $2::int + 1)
                    GROUP BY 1)
         SELECT to_char(d.day, 'YYYY-MM-DD') AS day,
                coalesce(g.active_users, 0) AS active_users,
                coalesce(g.games, 0) AS games,
                coalesce(g.wins, 0) AS wins,
                coalesce(u.signups, 0) AS signups
         FROM days d
         LEFT JOIN g ON g.day = d.day
         LEFT JOIN u ON u.day = d.day
         ORDER BY d.day`,
        [TZ, days],
      ),
      pool.query<{ guesses: number | null; n: number }>(
        `SELECT CASE WHEN won THEN guesses END AS guesses, count(*)::int AS n FROM games GROUP BY 1`,
      ),
      pool.query<{ id: string; email: string; note: string | null; created_at: Date }>(
        `SELECT id, email, note, created_at FROM deletion_requests
         WHERE status = 'pending' ORDER BY created_at ASC LIMIT 50`,
      ),
    ]);

    const t = totals.rows[0];
    const a = active.rows[0];
    const guessDistribution: Record<string, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0, missed: 0 };
    for (const r of distribution.rows) {
      if (r.guesses === null) guessDistribution.missed += r.n;
      else if (r.guesses >= 1 && r.guesses <= 6) guessDistribution[r.guesses] += r.n;
    }

    return {
      timeZone: TZ,
      days,
      totals: {
        users: t.users,
        games: t.games,
        winPct: t.games === 0 ? 0 : Math.round((t.wins / t.games) * 100),
        pendingDeletions: t.pending_deletions,
      },
      active: { today: a.today, yesterday: a.yesterday, last7: a.d7, last30: a.d30 },
      series: series.rows.map((r) => ({
        day: r.day,
        activeUsers: r.active_users,
        games: r.games,
        wins: r.wins,
        signups: r.signups,
      })),
      guessDistribution,
      deletionRequests: deletions.rows.map((r) => ({
        id: String(r.id),
        email: r.email,
        note: r.note,
        createdAt: r.created_at,
      })),
    };
  }

  @Get('users')
  async users(@Query('q') qParam?: string, @Query('limit') limitParam?: string, @Query('offset') offsetParam?: string) {
    const q = typeof qParam === 'string' ? qParam.trim().toLowerCase().slice(0, 100) : '';
    const limit = clampInt(limitParam, 50, 1, 200);
    const offset = clampInt(offsetParam, 0, 0, 1_000_000);

    const filter = `($1 = '' OR position($1 in lower(coalesce(u.email, ''))) > 0
                             OR position($1 in lower(coalesce(u.name, ''))) > 0)`;
    const [list, count] = await Promise.all([
      pool.query(
        `SELECT u.id, u.name, u.email, u.picture, u.is_admin, u.created_at,
                count(g.user_id)::int AS games,
                (count(g.user_id) FILTER (WHERE g.won))::int AS wins,
                max(g.created_at) AS last_played_at
         FROM users u
         LEFT JOIN games g ON g.user_id = u.id
         WHERE ${filter}
         GROUP BY u.id
         ORDER BY greatest(max(g.created_at), u.created_at) DESC, u.id
         LIMIT $2 OFFSET $3`,
        [q, limit, offset],
      ),
      pool.query<{ n: number }>(`SELECT count(*)::int AS n FROM users u WHERE ${filter}`, [q]),
    ]);

    return {
      total: count.rows[0].n,
      limit,
      offset,
      users: list.rows.map((r) => ({
        id: r.id,
        name: r.name,
        email: r.email,
        picture: r.picture,
        isAdmin: r.is_admin,
        createdAt: r.created_at,
        games: r.games,
        wins: r.wins,
        lastPlayedAt: r.last_played_at,
      })),
    };
  }

  @Get('activity')
  async activity(@Query('limit') limitParam?: string) {
    const limit = clampInt(limitParam, 50, 1, 200);
    const { rows } = await pool.query(
      `SELECT g.user_id, g.puzzle_number, g.won, g.guesses, g.created_at, u.name, u.email, u.picture
       FROM games g JOIN users u ON u.id = g.user_id
       ORDER BY g.created_at DESC
       LIMIT $1`,
      [limit],
    );
    return {
      games: rows.map((r) => ({
        userId: r.user_id,
        name: r.name,
        email: r.email,
        picture: r.picture,
        puzzleNumber: r.puzzle_number,
        won: r.won,
        guesses: r.guesses,
        createdAt: r.created_at,
      })),
    };
  }
}
