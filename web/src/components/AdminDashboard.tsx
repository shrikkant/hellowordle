'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { ApiError, request } from '../api';
import { useGoogleAuth } from '../useGoogleAuth';

interface DayRow {
  day: string; // YYYY-MM-DD in the server's reporting time zone
  activeUsers: number;
  games: number;
  wins: number;
  signups: number;
}

interface Overview {
  timeZone: string;
  days: number;
  totals: { users: number; games: number; winPct: number; pendingDeletions: number };
  active: { today: number; yesterday: number; last7: number; last30: number };
  series: DayRow[];
  guessDistribution: Record<string, number>;
  deletionRequests: { id: string; email: string; note: string | null; createdAt: string }[];
}

interface AdminUser {
  id: string;
  name: string | null;
  email: string | null;
  picture: string | null;
  isAdmin: boolean;
  createdAt: string;
  games: number;
  wins: number;
  lastPlayedAt: string | null;
}

interface UsersPage {
  total: number;
  limit: number;
  offset: number;
  users: AdminUser[];
}

interface ActivityGame {
  userId: string;
  name: string | null;
  email: string | null;
  picture: string | null;
  puzzleNumber: number;
  won: boolean;
  guesses: number | null;
  createdAt: string;
}

type Access = 'checking' | 'signed-out' | 'forbidden' | 'error' | 'ok';
type Metric = 'activeUsers' | 'games' | 'signups';

const RANGES = [7, 30, 90];
const PAGE_SIZE = 50;
const METRICS: { key: Metric; label: string; unit: [string, string] }[] = [
  { key: 'activeUsers', label: 'Active users', unit: ['active user', 'active users'] },
  { key: 'games', label: 'Games finished', unit: ['game finished', 'games finished'] },
  { key: 'signups', label: 'New sign-ups', unit: ['new sign-up', 'new sign-ups'] },
];

const num = (n: number) => n.toLocaleString('en-IN');

// Day strings are calendar dates, not instants: build them as UTC and print
// them as UTC so the viewer's own time zone can never shift them by a day.
function formatDay(day: string, opts: Intl.DateTimeFormatOptions): string {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-IN', { ...opts, timeZone: 'UTC' });
}

function formatWhen(iso: string | null): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

// Smallest "round" axis maximum at or above the data maximum.
function niceMax(max: number): number {
  if (max <= 4) return 4;
  const pow = Math.pow(10, Math.floor(Math.log10(max)));
  for (const step of [1, 2, 4, 5, 10]) {
    if (step * pow >= max) return step * pow;
  }
  return 10 * pow;
}

function Person({ name, email, picture }: { name: string | null; email: string | null; picture: string | null }) {
  return (
    <div className="admin-person">
      {picture ? (
        <img className="avatar" src={picture} alt="" referrerPolicy="no-referrer" />
      ) : (
        <span className="avatar admin-avatar-blank" aria-hidden="true" />
      )}
      <div>
        <div className="admin-person-name">{name || 'Unnamed'}</div>
        <div className="admin-muted">{email || 'No email'}</div>
      </div>
    </div>
  );
}

function DailyChart({ series, metric }: { series: DayRow[]; metric: Metric }) {
  const [hover, setHover] = useState<number | null>(null);
  const meta = METRICS.find((m) => m.key === metric)!;
  const top = niceMax(Math.max(...series.map((d) => d[metric]), 0));
  const last = series.length - 1;
  const shown = hover !== null && hover <= last ? hover : last;
  const focus = series[shown];
  // Roughly six date labels however long the range is, always including the ends.
  const labelEvery = Math.max(1, Math.ceil(series.length / 6));

  if (!focus) return null;
  return (
    <div className="admin-chart">
      <p className="admin-chart-readout" aria-live="polite">
        <strong>{num(focus[metric])}</strong> {meta.unit[focus[metric] === 1 ? 0 : 1]}
        <span className="admin-muted">
          {' · '}
          {formatDay(focus.day, { weekday: 'short', day: 'numeric', month: 'short' })}
          {shown === last ? ' (today so far)' : ''}
        </span>
      </p>
      <div className="admin-plot-wrap">
        <div className="admin-yaxis" aria-hidden="true">
          <span>{num(top)}</span>
          <span>{num(top / 2)}</span>
          <span>0</span>
        </div>
        <div className="admin-plot" onMouseLeave={() => setHover(null)}>
          {series.map((d, i) => (
            <button
              key={d.day}
              type="button"
              className={`admin-col${i === shown ? ' is-focus' : ''}`}
              aria-label={`${formatDay(d.day, { day: 'numeric', month: 'long' })}: ${d[metric]} ${meta.unit[d[metric] === 1 ? 0 : 1]}`}
              onMouseEnter={() => setHover(i)}
              onFocus={() => setHover(i)}
              onBlur={() => setHover(null)}
              onClick={() => setHover(i)}
            >
              <span className="admin-bar" style={{ height: `${(d[metric] / top) * 100}%` }} />
            </button>
          ))}
        </div>
      </div>
      <div className="admin-xaxis" aria-hidden="true">
        {series.map((d, i) => (
          <span key={d.day}>
            {i === last || (i % labelEvery === 0 && last - i >= labelEvery / 2) ? (
              <em>{formatDay(d.day, { day: 'numeric', month: 'short' })}</em>
            ) : null}
          </span>
        ))}
      </div>
    </div>
  );
}

export default function AdminDashboard() {
  const [authError, setAuthError] = useState('');
  const { user, configured, renderButton, signOut } = useGoogleAuth(setAuthError);

  const [access, setAccess] = useState<Access>('checking');
  const [days, setDays] = useState(30);
  const [metric, setMetric] = useState<Metric>('activeUsers');
  const [overview, setOverview] = useState<Overview | null>(null);
  const [activity, setActivity] = useState<ActivityGame[]>([]);

  const [query, setQuery] = useState('');
  const [search, setSearch] = useState('');
  const [offset, setOffset] = useState(0);
  const [users, setUsers] = useState<UsersPage | null>(null);

  const fail = useCallback((e: unknown) => {
    const status = e instanceof ApiError ? e.status : 0;
    setAccess(status === 401 ? 'signed-out' : status === 403 ? 'forbidden' : 'error');
  }, []);

  const userId = user?.id;

  useEffect(() => {
    let stale = false;
    Promise.all([
      request<Overview>(`/api/admin/overview?days=${days}`),
      request<{ games: ActivityGame[] }>('/api/admin/activity?limit=50'),
    ])
      .then(([o, a]) => {
        if (stale) return;
        setOverview(o);
        setActivity(a.games);
        setAccess('ok');
      })
      .catch((e) => !stale && fail(e));
    return () => {
      stale = true;
    };
  }, [days, userId, fail]);

  useEffect(() => {
    const t = setTimeout(() => {
      setSearch(query.trim());
      setOffset(0);
    }, 300);
    return () => clearTimeout(t);
  }, [query]);

  useEffect(() => {
    if (access !== 'ok') return;
    let stale = false;
    request<UsersPage>(`/api/admin/users?limit=${PAGE_SIZE}&offset=${offset}&q=${encodeURIComponent(search)}`)
      .then((u) => !stale && setUsers(u))
      .catch((e) => !stale && fail(e));
    return () => {
      stale = true;
    };
  }, [access, search, offset, fail]);

  const header = (
    <header className="header">
      <div className="header-left" />
      <Link href="/" className="header-title">
        Word<span className="brand-accent">baazi</span>
      </Link>
      <div className="header-right">
        {user && <img className="avatar" src={user.picture} alt={user.name} referrerPolicy="no-referrer" />}
      </div>
    </header>
  );

  if (access !== 'ok' || !overview) {
    return (
      <main className="admin-page">
        {header}
        <section className="admin admin-gate">
          <h1>Admin</h1>
          {access === 'checking' && <p className="admin-muted">Loading…</p>}
          {access === 'signed-out' && (
            <>
              <p>Sign in with an admin account to continue.</p>
              {configured ? (
                <div ref={renderButton} />
              ) : (
                <p className="admin-muted">Google sign-in is not configured for this build.</p>
              )}
              {authError && (
                <p className="form-note form-note-error" role="alert">
                  <strong>Not signed in.</strong> {authError}
                </p>
              )}
            </>
          )}
          {access === 'forbidden' && (
            <>
              <p>
                <strong>No access.</strong> {user?.email ?? 'This account'} is not an admin.
              </p>
              <button
                type="button"
                className="link-btn"
                onClick={() => {
                  signOut();
                  setAccess('signed-out');
                }}
              >
                Sign in with a different account
              </button>
            </>
          )}
          {access === 'error' && (
            <p className="form-note form-note-error" role="alert">
              <strong>Could not load.</strong> The server did not answer. Reload to try again.
            </p>
          )}
        </section>
      </main>
    );
  }

  const { totals, active, series, guessDistribution } = overview;
  const distRows = ['1', '2', '3', '4', '5', '6', 'missed'];
  const distMax = Math.max(...distRows.map((k) => guessDistribution[k] ?? 0), 1);
  const delta = active.today - active.yesterday;
  const pageEnd = users ? Math.min(users.offset + users.users.length, users.total) : 0;

  return (
    <main className="admin-page">
      {header}
      <section className="admin">
        <div className="admin-titlebar">
          <h1>Admin</h1>
          <div className="admin-seg" role="group" aria-label="Date range">
            {RANGES.map((r) => (
              <button key={r} type="button" aria-pressed={days === r} onClick={() => setDays(r)}>
                {r} days
              </button>
            ))}
          </div>
        </div>
        <p className="admin-muted admin-note">
          Counts cover signed-in players only: a user is &ldquo;active&rdquo; on a day they finish a puzzle. Days are in{' '}
          {overview.timeZone} time.
        </p>

        <div className="admin-tiles">
          <div className="admin-tile">
            <div className="admin-tile-label">Active today</div>
            <div className="admin-tile-value">{num(active.today)}</div>
            <div className="admin-muted">
              {delta === 0 ? 'Same as' : `${delta > 0 ? '▲' : '▼'} ${num(Math.abs(delta))} vs`} yesterday ({num(active.yesterday)})
            </div>
          </div>
          <div className="admin-tile">
            <div className="admin-tile-label">Active, last 7 days</div>
            <div className="admin-tile-value">{num(active.last7)}</div>
          </div>
          <div className="admin-tile">
            <div className="admin-tile-label">Active, last 30 days</div>
            <div className="admin-tile-value">{num(active.last30)}</div>
          </div>
          <div className="admin-tile">
            <div className="admin-tile-label">Registered users</div>
            <div className="admin-tile-value">{num(totals.users)}</div>
          </div>
          <div className="admin-tile">
            <div className="admin-tile-label">Games finished</div>
            <div className="admin-tile-value">{num(totals.games)}</div>
            <div className="admin-muted">{totals.winPct}% solved</div>
          </div>
        </div>

        <div className="admin-card">
          <div className="admin-card-head">
            <h2>Daily {METRICS.find((m) => m.key === metric)!.label.toLowerCase()}</h2>
            <div className="admin-seg" role="group" aria-label="Metric">
              {METRICS.map((m) => (
                <button key={m.key} type="button" aria-pressed={metric === m.key} onClick={() => setMetric(m.key)}>
                  {m.label}
                </button>
              ))}
            </div>
          </div>
          <DailyChart series={series} metric={metric} />
          <details className="admin-details">
            <summary>Show as table</summary>
            <div className="admin-table-wrap">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Day</th>
                    <th className="r">Active users</th>
                    <th className="r">Games</th>
                    <th className="r">Solved</th>
                    <th className="r">Sign-ups</th>
                  </tr>
                </thead>
                <tbody>
                  {[...series].reverse().map((d) => (
                    <tr key={d.day}>
                      <td>{formatDay(d.day, { weekday: 'short', day: 'numeric', month: 'short' })}</td>
                      <td className="r">{num(d.activeUsers)}</td>
                      <td className="r">{num(d.games)}</td>
                      <td className="r">{d.games ? `${Math.round((d.wins / d.games) * 100)}%` : '—'}</td>
                      <td className="r">{num(d.signups)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        </div>

        <div className="admin-grid">
          <div className="admin-card">
            <h2>Recent activity</h2>
            {activity.length === 0 ? (
              <p className="admin-muted">No finished games yet.</p>
            ) : (
              <ul className="admin-feed">
                {activity.map((g) => (
                  <li key={`${g.userId}-${g.puzzleNumber}`}>
                    <Person name={g.name} email={g.email} picture={g.picture} />
                    <div className="admin-feed-result">
                      <div className={g.won ? 'admin-won' : 'admin-lost'}>
                        #{g.puzzleNumber} · {g.won ? `Solved in ${g.guesses}` : 'Missed'}
                      </div>
                      <div className="admin-muted">{formatWhen(g.createdAt)}</div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div>
            <div className="admin-card">
              <h2>Guesses to solve</h2>
              <div className="admin-dist">
                {distRows.map((k) => {
                  const n = guessDistribution[k] ?? 0;
                  return (
                    <div className="admin-dist-row" key={k}>
                      <span className="admin-dist-key">{k === 'missed' ? 'Missed' : k}</span>
                      <span className="admin-dist-track">
                        <span
                          className={`admin-dist-bar${k === 'missed' ? ' is-missed' : ''}`}
                          style={{ width: `${(n / distMax) * 100}%` }}
                        />
                      </span>
                      <span className="admin-dist-n">{num(n)}</span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="admin-card">
              <h2>Pending deletion requests ({num(totals.pendingDeletions)})</h2>
              {overview.deletionRequests.length === 0 ? (
                <p className="admin-muted">Nothing waiting.</p>
              ) : (
                <ul className="admin-feed">
                  {overview.deletionRequests.map((r) => (
                    <li key={r.id}>
                      <div>
                        <div className="admin-person-name">{r.email}</div>
                        {r.note && <div className="admin-muted">{r.note}</div>}
                      </div>
                      <div className="admin-muted admin-feed-result">{formatDate(r.createdAt)}</div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>

        <div className="admin-card">
          <div className="admin-card-head">
            <h2>Users</h2>
            <input
              className="admin-search"
              type="search"
              placeholder="Search name or email"
              aria-label="Search users by name or email"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          {!users ? (
            <p className="admin-muted">Loading…</p>
          ) : users.users.length === 0 ? (
            <p className="admin-muted">{search ? `No users match “${search}”.` : 'No users yet.'}</p>
          ) : (
            <>
              <div className="admin-table-wrap">
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>User</th>
                      <th className="r">Games</th>
                      <th className="r">Solved</th>
                      <th>Last played</th>
                      <th>Joined</th>
                    </tr>
                  </thead>
                  <tbody>
                    {users.users.map((u) => (
                      <tr key={u.id}>
                        <td>
                          <Person name={u.isAdmin ? `${u.name || 'Unnamed'} · admin` : u.name} email={u.email} picture={u.picture} />
                        </td>
                        <td className="r">{num(u.games)}</td>
                        <td className="r">{u.games ? `${Math.round((u.wins / u.games) * 100)}%` : '—'}</td>
                        <td>{u.lastPlayedAt ? formatWhen(u.lastPlayedAt) : 'Never'}</td>
                        <td>{formatDate(u.createdAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="admin-pager">
                <span className="admin-muted">
                  {num(users.offset + 1)}–{num(pageEnd)} of {num(users.total)}
                </span>
                <button type="button" disabled={users.offset === 0} onClick={() => setOffset(Math.max(0, offset - PAGE_SIZE))}>
                  Previous
                </button>
                <button type="button" disabled={pageEnd >= users.total} onClick={() => setOffset(offset + PAGE_SIZE)}>
                  Next
                </button>
              </div>
            </>
          )}
        </div>
      </section>
    </main>
  );
}
