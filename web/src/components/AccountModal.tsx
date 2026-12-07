import Modal from './Modal';
import type { User } from '../game/storage';

interface AccountModalProps {
  user: User | null;
  configured: boolean;
  renderButton: (el: HTMLElement | null) => void;
  onSignOut: () => void;
  onClose: () => void;
}

export default function AccountModal({ user, configured, renderButton, onSignOut, onClose }: AccountModalProps) {
  return (
    <Modal onClose={onClose}>
      <div className="stats">
        <h2>Account</h2>
        {user ? (
          <div className="signin-cta">
            <img className="avatar" src={user.picture} alt="" style={{ width: 56, height: 56 }} referrerPolicy="no-referrer" />
            <span>
              Signed in as <b>{user.name}</b>
            </span>
            <span style={{ color: 'var(--gray)', fontSize: 13 }}>{user.email}</span>
            <button className="link-btn" onClick={onSignOut}>
              Sign out
            </button>
          </div>
        ) : configured ? (
          <div className="signin-cta">
            <span>Sign in with Google to save your stats across devices.</span>
            <div ref={renderButton} />
          </div>
        ) : (
          <div className="signin-cta">
            <span>
              Google Sign-In isn’t configured yet. Set <code>NEXT_PUBLIC_GOOGLE_CLIENT_ID</code> in{' '}
              <code>web/.env</code> — see the README.
            </span>
          </div>
        )}
      </div>
    </Modal>
  );
}
