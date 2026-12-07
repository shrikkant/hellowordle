import Modal from './Modal';
import type { Stats, User } from '../game/storage';

interface StatsPanelProps {
  stats: Stats;
  user: User | null;
  highlightGuess: number | null; // today's winning guess count
  onShare?: () => void; // set once the current puzzle is finished
  onClose: () => void;
  configured: boolean;
  renderButton: (el: HTMLElement | null) => void;
  onSignIn: () => void; // fallback when Google Sign-In isn't configured
  onSignOut: () => void;
  distTitle?: string;
  buckets?: number[]; // distribution keys, in display order
}

export default function StatsPanel({
  stats,
  user,
  highlightGuess,
  onShare,
  onClose,
  configured,
  renderButton,
  onSignIn,
  onSignOut,
  distTitle = 'Guess Distribution',
  buckets = [1, 2, 3, 4, 5, 6],
}: StatsPanelProps) {
  const max = Math.max(1, ...Object.values(stats.distribution));
  return (
    <Modal onClose={onClose}>
      <div className="stats">
        <h2>Statistics</h2>
        <div className="stats-numbers">
          <div className="stat">
            <div className="value">{stats.played}</div>
            <div className="label">Played</div>
          </div>
          <div className="stat">
            <div className="value">{stats.winPct}</div>
            <div className="label">Win %</div>
          </div>
          <div className="stat">
            <div className="value">{stats.currentStreak}</div>
            <div className="label">Current Streak</div>
          </div>
          <div className="stat">
            <div className="value">{stats.maxStreak}</div>
            <div className="label">Max Streak</div>
          </div>
        </div>
        <h2>{distTitle}</h2>
        <div className="dist">
          {buckets.map((n) => {
            const count = stats.distribution[n] ?? 0;
            const pct = Math.max(8, Math.round((count / max) * 100));
            return (
              <div className="dist-row" key={n}>
                <div className="num">{n}</div>
                <div className="dist-bar-track">
                  <div
                    className={`dist-bar${n === highlightGuess ? ' highlight' : ''}`}
                    style={{ width: count ? `${pct}%` : undefined }}
                  >
                    {count}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
        {onShare && (
          <button className="share-btn" onClick={onShare}>
            Share
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M12 15V3M7 8l5-5 5 5M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6" />
            </svg>
          </button>
        )}
        {user ? (
          <div className="signed-in-as">
            Signed in as {user.name} ·{' '}
            <button className="link-btn" onClick={onSignOut}>
              Sign out
            </button>
          </div>
        ) : (
          <div className="signin-cta">
            <span>Sign in with Google to save your stats.</span>
            {/* Google renders its own branded button; the link is only a
                fallback for local builds with no client ID configured. */}
            {configured ? (
              <div ref={renderButton} />
            ) : (
              <button className="link-btn" onClick={onSignIn}>
                Sign in with Google
              </button>
            )}
          </div>
        )}
      </div>
    </Modal>
  );
}
