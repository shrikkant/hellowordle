'use client';

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import {
  MAX_MISTAKES,
  getPuzzle,
  getPuzzleDate,
  getPuzzleNumber,
  isOneAway,
  levelOf,
  progressOf,
  sameGuess,
  solvedLevel,
} from '../chaukdi/logic';
import { getLocalStats, getResults, loadGame, recordResult, saveGame } from '../chaukdi/storage';
import { shareResult } from '../chaukdi/share';
import type { Stats } from '../game/storage';
import { fetchChaukdiGame, fetchChaukdiStats, postChaukdiGame } from '../api';
import { gtmEvent } from '../gtm';
import { useGoogleAuth } from '../useGoogleAuth';
import Header from './Header';
import GameTabs from './GameTabs';
import StatsPanel from './StatsPanel';
import Archive from './Archive';
import AccountModal from './AccountModal';
import ChaukdiHelp from './ChaukdiHelp';

// Indexed by mistakes made on a win.
const WIN_TOASTS = ['Chha gaye!', 'Zabardast!', 'Shabash!', 'Bach gaye!'];

// Animation beats, in ms. Keep in step with the keyframes in globals.css.
const HOP_MS = 620; // four tiles hop one after another
const GATHER_MS = 380; // tiles slide into the row they are about to become
const SHAKE_MS = 480;
const REVEAL_GAP_MS = 650; // pause between groups revealed after a loss

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

let toastId = 0;

export default function ChaukdiGame() {
  const today = useMemo(() => getPuzzleNumber(), []);
  const [puzzleNumber, setPuzzleNumber] = useState(today);
  const puzzle = useMemo(() => getPuzzle(puzzleNumber), [puzzleNumber]);

  const [guesses, setGuesses] = useState<string[][]>([]);
  const [order, setOrder] = useState<string[]>(puzzle.tiles);
  const [selected, setSelected] = useState<string[]>([]);
  // Groups shown to the player after a loss, in reveal order.
  const [revealed, setRevealed] = useState<number[]>([]);
  // 'hop' and 'shake' drive tile animations; any non-idle phase locks input.
  const [phase, setPhase] = useState<'idle' | 'hop' | 'gather' | 'shake' | 'reveal'>('idle');
  const [toasts, setToasts] = useState<{ id: number; text: string }[]>([]);
  const [showHelp, setShowHelp] = useState(false);
  const [showStats, setShowStats] = useState(false);
  const [showAccount, setShowAccount] = useState(false);
  const [showArchive, setShowArchive] = useState(false);
  const [serverStats, setServerStats] = useState<Stats | null>(null);

  const guessesRef = useRef<string[][]>([]);
  guessesRef.current = guesses;
  // Bumped on every puzzle switch so a finishing animation can't write into the next puzzle.
  const session = useRef(0);

  const toast = useCallback((text: string, duration = 1500) => {
    const id = ++toastId;
    setToasts((t) => [{ id, text }, ...t]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), duration);
  }, []);

  const { user, configured, renderButton, signOut } = useGoogleAuth(toast);

  const progress = useMemo(() => progressOf(puzzle, guesses), [puzzle, guesses]);
  const shown = useMemo(() => [...progress.solved, ...revealed], [progress.solved, revealed]);
  const tiles = useMemo(() => order.filter((w) => !shown.includes(levelOf(puzzle, w))), [order, shown, puzzle]);
  const finished = progress.status !== 'playing';

  /** Put a stored game on screen with no animation. */
  const showSaved = useCallback((n: number, saved: string[][]) => {
    const p = getPuzzle(n);
    const prog = progressOf(p, saved);
    session.current++;
    setPuzzleNumber(n);
    setGuesses(saved);
    setOrder(p.tiles);
    setSelected([]);
    setPhase('idle');
    setRevealed(prog.status === 'lost' ? [0, 1, 2, 3].filter((l) => !prog.solved.includes(l)) : []);
  }, []);

  // Hydrate persisted state after mount (SSR renders the untouched grid).
  useEffect(() => {
    const saved = loadGame(today);
    if (saved) showSaved(today, saved.guesses);
    if (!localStorage.getItem('wb-chaukdi-seen')) setShowHelp(true);
    localStorage.setItem('wb-chaukdi-seen', '1');
  }, [today, showSaved]);

  // Signed in with no local copy of this puzzle: pull a finished game from the server.
  useEffect(() => {
    if (!user || loadGame(puzzleNumber)) return;
    let cancelled = false;
    fetchChaukdiGame(puzzleNumber)
      .then((game) => {
        if (cancelled || !game.found || game.board.length === 0) return;
        // Don't clobber a game the user started while the fetch was in flight.
        if (guessesRef.current.length > 0) return;
        saveGame({ puzzleNumber, guesses: game.board, status: game.won ? 'won' : 'lost' });
        recordResult(puzzleNumber, game.won, game.mistakes);
        showSaved(puzzleNumber, game.board);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [user, puzzleNumber, showSaved]);

  useEffect(() => {
    if (user && showStats) {
      fetchChaukdiStats().then(setServerStats).catch(() => setServerStats(null));
    }
  }, [user, showStats]);

  // FLIP: whenever the grid's layout changes (shuffle, a group locking in),
  // tiles glide from where they were to where they now are.
  const nodes = useRef(new Map<string, HTMLElement>());
  const rects = useRef(new Map<string, DOMRect>());
  const layoutKey = `${puzzleNumber}|${tiles.join(',')}`;
  useLayoutEffect(() => {
    const next = new Map<string, DOMRect>();
    nodes.current.forEach((el, word) => next.set(word, el.getBoundingClientRect()));
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    next.forEach((rect, word) => {
      const prev = rects.current.get(word);
      if (!prev || reduce) return;
      const dx = prev.left - rect.left;
      const dy = prev.top - rect.top;
      if (dx === 0 && dy === 0) return;
      nodes.current
        .get(word)!
        .animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], {
          duration: 340,
          easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)',
        });
    });
    rects.current = next;
  }, [layoutKey]);
  useEffect(() => {
    const remeasure = () => nodes.current.forEach((el, word) => rects.current.set(word, el.getBoundingClientRect()));
    window.addEventListener('resize', remeasure);
    return () => window.removeEventListener('resize', remeasure);
  }, []);

  const finish = useCallback(
    (finalGuesses: string[][], won: boolean, mistakes: number) => {
      saveGame({ puzzleNumber, guesses: finalGuesses, status: won ? 'won' : 'lost' });
      recordResult(puzzleNumber, won, mistakes);
      gtmEvent('chaukdi_complete', { puzzle_number: puzzleNumber, won, mistakes, signed_in: !!user });
      toast(won ? WIN_TOASTS[mistakes] : 'Koi nahi, kal phir!', 2200);
      if (user) postChaukdiGame(puzzleNumber, won, mistakes, finalGuesses).catch(() => {});
      setTimeout(() => setShowStats(true), 1600);
    },
    [puzzleNumber, user, toast],
  );

  const toggle = (word: string) => {
    if (phase !== 'idle' || finished) return;
    setSelected((s) => (s.includes(word) ? s.filter((w) => w !== word) : s.length < 4 ? [...s, word] : s));
  };

  const shuffle = () => {
    if (phase !== 'idle') return;
    setOrder((o) => {
      const next = [...o];
      for (let i = next.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [next[i], next[j]] = [next[j], next[i]];
      }
      return next;
    });
  };

  /** Slide a group's four tiles into the top row of what is left. */
  const gather = (words: string[]) => setOrder((o) => [...words, ...o.filter((w) => !words.includes(w))]);

  const submit = async () => {
    if (phase !== 'idle' || finished || selected.length !== 4) return;
    if (guesses.some((g) => sameGuess(g, selected))) {
      toast('Already tried that');
      return;
    }
    const mine = session.current;
    const guess = [...selected];
    const level = solvedLevel(puzzle, guess);
    const nextGuesses = [...guesses, guess];
    const next = progressOf(puzzle, nextGuesses);

    setPhase('hop');
    await wait(HOP_MS);
    if (session.current !== mine) return;

    if (level >= 0) {
      setPhase('gather');
      gather(guess);
      await wait(GATHER_MS);
      if (session.current !== mine) return;
      setSelected([]);
      setGuesses(nextGuesses);
    } else {
      setPhase('shake');
      await wait(SHAKE_MS);
      if (session.current !== mine) return;
      setGuesses(nextGuesses);
      if (next.status === 'playing' && isOneAway(puzzle, guess)) toast('One away!');
    }

    if (next.status === 'playing') {
      saveGame({ puzzleNumber, guesses: nextGuesses, status: 'playing' });
      setPhase('idle');
      return;
    }

    if (next.status === 'lost') {
      // Show the player what they missed, one group at a time.
      setSelected([]);
      setPhase('reveal');
      for (const l of [0, 1, 2, 3].filter((x) => !next.solved.includes(x))) {
        await wait(REVEAL_GAP_MS);
        if (session.current !== mine) return;
        gather(puzzle.groups[l].words);
        await wait(GATHER_MS);
        if (session.current !== mine) return;
        setRevealed((r) => [...r, l]);
      }
    }
    setPhase('idle');
    finish(nextGuesses, next.status === 'won', next.mistakes);
  };

  const switchPuzzle = (n: number) => {
    if (phase !== 'idle') return; // don't switch mid-animation
    setShowArchive(false);
    showSaved(n, loadGame(n)?.guesses ?? []);
  };

  const onShare = async () => {
    try {
      const outcome = await shareResult(
        puzzleNumber,
        guesses.map((g) => g.map((w) => levelOf(puzzle, w))),
        progress.mistakes,
        progress.status === 'won',
      );
      if (outcome === 'cancelled') return;
      if (outcome === 'copied') toast('Result image copied');
      if (outcome === 'downloaded') toast('Result image saved');
      gtmEvent('share', { game: 'chaukdi', puzzle_number: puzzleNumber, won: progress.status === 'won', method: outcome });
    } catch {
      toast('Could not share');
    }
  };

  const onSignOut = () => {
    signOut();
    setServerStats(null);
  };

  const stats = user && serverStats ? serverStats : getLocalStats();
  const livesLeft = MAX_MISTAKES - progress.mistakes;

  return (
    <div className="app">
      <Header
        user={user}
        onArchive={() => setShowArchive(true)}
        onStats={() => setShowStats(true)}
        onHelp={() => setShowHelp(true)}
        onAccount={() => setShowAccount(true)}
      />
      <GameTabs active="chaukdi" />
      {puzzleNumber !== today && (
        <div className="archive-banner">
          <span>
            Archive · Chaukdi #{puzzleNumber} ·{' '}
            {new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' }).format(getPuzzleDate(puzzleNumber))}
          </span>
          <button className="link-btn" onClick={() => switchPuzzle(today)}>
            Back to today
          </button>
        </div>
      )}

      <main className="ck">
        <p className="ck-prompt">{finished ? `Chaukdi #${puzzleNumber}` : 'Find four groups of four'}</p>

        <div className="ck-grid">
          {shown.map((level) => {
            const group = puzzle.groups[level];
            return (
              <div key={`g${level}`} className={`ck-solved ck-l${level + 1}`}>
                <span className="ck-pips" aria-label={`Level ${level + 1} of 4`}>
                  {Array.from({ length: level + 1 }, (_, k) => (
                    <i key={k} />
                  ))}
                </span>
                <div className="ck-solved-title">{group.title}</div>
                <div className="ck-solved-words">{group.words.join(', ')}</div>
              </div>
            );
          })}
          {tiles.map((word) => {
            const pick = selected.indexOf(word);
            const cls = [
              'ck-tile',
              pick >= 0 ? 'selected' : '',
              pick >= 0 && phase === 'hop' ? 'hop' : '',
              pick >= 0 && phase === 'shake' ? 'shake' : '',
            ].join(' ');
            return (
              <button
                key={word}
                ref={(el) => {
                  if (el) nodes.current.set(word, el);
                  else nodes.current.delete(word);
                }}
                className={cls}
                style={{ '--len': Math.max(word.length, 5), '--i': Math.max(pick, 0) } as CSSProperties}
                aria-pressed={pick >= 0}
                onClick={() => toggle(word)}
              >
                {word}
              </button>
            );
          })}
        </div>

        {finished ? (
          <div className="ck-done">
            <p className="ck-result">
              {progress.status === 'won'
                ? progress.mistakes === 0
                  ? 'Flawless — no mistakes.'
                  : `Solved with ${progress.mistakes} mistake${progress.mistakes === 1 ? '' : 's'}.`
                : `You found ${progress.solved.length} of 4 groups.`}
            </p>
            {phase === 'idle' && (
              <div className="ck-actions">
                <button className="ck-btn" onClick={() => setShowStats(true)}>
                  Stats
                </button>
                <button className="ck-btn primary" onClick={onShare}>
                  Share
                </button>
              </div>
            )}
          </div>
        ) : (
          <>
            <div className="ck-lives" aria-label={`${livesLeft} of ${MAX_MISTAKES} lives left`}>
              <span>Lives</span>
              {Array.from({ length: MAX_MISTAKES }, (_, i) => (
                <i key={i} className={i < livesLeft ? '' : 'spent'} />
              ))}
            </div>
            <div className="ck-actions">
              <button className="ck-btn" onClick={shuffle} disabled={phase !== 'idle'}>
                Shuffle
              </button>
              <button className="ck-btn" onClick={() => setSelected([])} disabled={phase !== 'idle' || selected.length === 0}>
                Clear
              </button>
              <button className="ck-btn primary" onClick={submit} disabled={phase !== 'idle' || selected.length !== 4}>
                Submit
              </button>
            </div>
          </>
        )}
      </main>

      <div className="toast-wrap">
        {toasts.map((t) => (
          <div className="toast" key={t.id}>
            {t.text}
          </div>
        ))}
      </div>

      {showArchive && (
        <Archive
          today={today}
          current={puzzleNumber}
          results={getResults()}
          onPick={switchPuzzle}
          onClose={() => setShowArchive(false)}
          signInToPlay={!user && configured}
          hasSaved={(n) => !!loadGame(n)}
          renderButton={renderButton}
          dateOf={getPuzzleDate}
          solvedLabel={(r) => (r.guesses ? `${r.guesses} mistake${r.guesses === 1 ? '' : 's'}` : 'Flawless')}
        />
      )}
      {showHelp && <ChaukdiHelp onClose={() => setShowHelp(false)} />}
      {showStats && (
        <StatsPanel
          stats={stats}
          user={user}
          highlightGuess={progress.status === 'won' ? progress.mistakes : null}
          onShare={finished && phase === 'idle' ? onShare : undefined}
          onClose={() => setShowStats(false)}
          configured={configured}
          renderButton={renderButton}
          onSignIn={() => {
            setShowStats(false);
            setShowAccount(true);
          }}
          onSignOut={onSignOut}
          distTitle="Mistakes Made"
          buckets={[0, 1, 2, 3]}
        />
      )}
      {showAccount && (
        <AccountModal
          user={user}
          configured={configured}
          renderButton={renderButton}
          onSignOut={onSignOut}
          onClose={() => setShowAccount(false)}
        />
      )}
    </div>
  );
}
