import { useAuth } from '../context/AuthContext.jsx';

export default function Navbar({ onAddClick }) {
  const { user, logout, authActionLoading } = useAuth();

  return (
    <header className="navbar">
      <div className="container navbar-inner">
        <div className="brand">
          <span className="brand-badge" aria-hidden="true">
            JT
          </span>
          <span>JobTrack Portal</span>
        </div>

        <div className="navbar-actions">
          {user && (
            <div className="user-pill">
              <span className="user-pill-name">{user.name}</span>
              <span className="user-pill-email">{user.email}</span>
            </div>
          )}
          <button type="button" className="btn btn-primary" onClick={onAddClick}>
            + Add Application
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={logout}
            disabled={authActionLoading}
          >
            {authActionLoading ? 'Logging out...' : 'Log Out'}
          </button>
        </div>
      </div>
    </header>
  );
}
