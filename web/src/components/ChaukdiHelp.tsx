import Modal from './Modal';

export default function ChaukdiHelp({ onClose }: { onClose: () => void }) {
  return (
    <Modal onClose={onClose}>
      <div className="htp">
        <h1>How To Play</h1>
        <p className="subtitle">Sort 16 words into four groups of four.</p>
        <ul>
          <li>Tap four words you think belong together, then hit Submit.</li>
          <li>Right? The group locks in. Wrong? You lose one of your four lives.</li>
          <li>Watch for words that seem to fit two groups — only one split works for all sixteen.</li>
        </ul>
        <h2>Example</h2>
        <div className="example">
          <div className="ck-solved ck-l1 ck-example">
            <div className="ck-solved-title">Things you fly</div>
            <div className="ck-solved-words">KITE, PLANE, DRONE, FLAG</div>
          </div>
          <p>The link can be a plain category, a hidden word, or a play on sounds.</p>
        </div>
        <h2>Four levels</h2>
        <div className="ck-legend">
          {['Easiest', 'Easy-ish', 'Tricky', 'Trickiest'].map((label, i) => (
            <div key={label} className={`ck-legend-chip ck-l${i + 1}`}>
              <span className="ck-pips" aria-hidden="true">
                {Array.from({ length: i + 1 }, (_, k) => (
                  <i key={k} />
                ))}
              </span>
              {label}
            </div>
          ))}
        </div>
        <p className="footer-note">A new Chaukdi drops every day at midnight.</p>
      </div>
    </Modal>
  );
}
