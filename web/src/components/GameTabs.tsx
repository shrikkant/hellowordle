import Link from 'next/link';

/** Switches between the two daily games; sits directly under the header. */
export default function GameTabs({ active }: { active: 'word' | 'chaukdi' }) {
  return (
    <nav className="game-tabs" aria-label="Games">
      <Link href="/" className={active === 'word' ? 'active' : ''} aria-current={active === 'word' ? 'page' : undefined}>
        Word
      </Link>
      <Link
        href="/chaukdi"
        className={active === 'chaukdi' ? 'active' : ''}
        aria-current={active === 'chaukdi' ? 'page' : undefined}
      >
        Chaukdi
      </Link>
    </nav>
  );
}
