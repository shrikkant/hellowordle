import { useEffect, useRef, useState } from 'react';
import Modal from './Modal';
import { getPuzzleDate } from '../game/logic';
import type { PuzzleResult } from '../game/storage';
import { gtmEvent } from '../gtm';

interface ArchiveProps {
  today: number;
  current: number;
  results: Record<number, PuzzleResult>;
  onPick: (puzzleNumber: number) => void;
  onClose: () => void;
  dateOf?: (puzzleNumber: number) => Date;
  solvedLabel?: (result: PuzzleResult) => string;
  /** Signed out (and sign-in is available): earlier puzzles ask for a sign-in first. */
  signInToPlay?: boolean;
  /** Puzzles already started on this device stay open while signed out. */
  hasSaved?: (puzzleNumber: number) => boolean;
  renderButton?: (el: HTMLElement | null) => void;
}

const fmt = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' });

export default function Archive({
  today,
  current,
  results,
  onPick,
  onClose,
  dateOf = getPuzzleDate,
  solvedLabel = (r) => `Solved in ${r.guesses}`,
  signInToPlay = false,
  hasSaved = () => false,
  renderButton,
}: ArchiveProps) {
  // The earlier puzzle a signed-out player tapped; it opens once they sign in.
  const [wanted, setWanted] = useState<number | null>(null);
  const askRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (wanted === null) return;
    if (!signInToPlay) onPick(wanted);
    else askRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [wanted, signInToPlay, onPick]);

  const rows = [];
  for (let n = today; n >= 1; n--) {
    const r = results[n];
    const locked = signInToPlay && n !== today && !r && !hasSaved(n);
    rows.push(
      <button
        key={n}
        className={`archive-row${n === current ? ' current' : ''}${locked ? ' locked' : ''}`}
        onClick={() => {
          if (!locked) return onPick(n);
          if (wanted === null) gtmEvent('archive_signin_prompt', { puzzle_number: n });
          setWanted(n);
        }}
      >
        <span className="archive-num">#{n}</span>
        <span className="archive-date">
          {n === today ? 'Today' : fmt.format(dateOf(n))}
        </span>
        <span className={`archive-status${r ? (r.won ? ' won' : ' lost') : ''}`}>
          {r ? (r.won ? solvedLabel(r) : 'Not solved') : 'Play'}
        </span>
      </button>
    );
    // The sign-in note sits right under today's row, above the puzzles it unlocks.
    if (n === today && signInToPlay && today > 1) {
      rows.push(
        <div key="ask" ref={askRef} className={`archive-ask${wanted !== null ? ' open' : ''}`}>
          <span>
            {wanted !== null ? `Sign in to play #${wanted} and every earlier puzzle.` : 'Sign in to play earlier puzzles.'}
          </span>
          {wanted !== null && renderButton && <div ref={renderButton} />}
        </div>
      );
    }
  }
  return (
    <Modal onClose={onClose}>
      <div className="stats">
        <h2>Archive</h2>
        <div className="archive-list">{rows}</div>
      </div>
    </Modal>
  );
}
