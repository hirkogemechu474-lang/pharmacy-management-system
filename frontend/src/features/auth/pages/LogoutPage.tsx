import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { AuthLayout } from '../components/AuthLayout';
import { useAuth } from '../hooks/useAuth';

export function LogoutPage() {
  const { user, loading, logout } = useAuth();
  const navigate = useNavigate();
  const [signingOut, setSigningOut] = useState(false);
  const [signedOut, setSignedOut] = useState(false);
  const [signedOutName, setSignedOutName] = useState('');
  const [logoutWarning, setLogoutWarning] = useState('');

  if (loading) {
    return <div className="loading">Loading...</div>;
  }

  if (!user && !signedOut && !signingOut) {
    return <Navigate to="/auth/login" replace />;
  }

  const displayName = user
    ? `${user.firstName} ${user.lastName}`.trim() || user.email
    : signedOutName;

  const handleLogout = async () => {
    setSigningOut(true);
    setLogoutWarning('');
    setSignedOutName(displayName);

    try {
      await logout();
    } catch {
      setLogoutWarning(
        'This device is signed out, but the server could not confirm the session ended. If needed, sign out of other devices from your account settings next time you sign in.',
      );
    } finally {
      setSignedOut(true);
      setSigningOut(false);
    }
  };

  return (
    <AuthLayout
      title={signedOut ? 'You’re signed out' : 'Sign out'}
      subtitle={
        signedOut
          ? 'Your PharmaFlow session has ended on this device.'
          : 'Take a moment to securely end your current session.'
      }
    >
      <div className="logout-panel" aria-live="polite">
        <div className={`logout-status-icon${signedOut ? ' complete' : ''}`}>
          <span aria-hidden="true">{signedOut ? '✓' : '↗'}</span>
        </div>

        {signedOut ? (
          <>
            <div className="logout-account">
              <span className="logout-avatar" aria-hidden="true">
                {displayName.charAt(0).toUpperCase()}
              </span>
              <div>
                <strong>{displayName}</strong>
                <span>Session ended</span>
              </div>
            </div>
            {logoutWarning ? (
              <div className="form-banner form-banner-error" role="alert">
                {logoutWarning}
              </div>
            ) : null}
            <button
              type="button"
              className="auth-submit"
              onClick={() => navigate('/auth/login', { replace: true })}
            >
              Return to sign in
            </button>
          </>
        ) : (
          <>
            <div className="logout-account">
              <span className="logout-avatar" aria-hidden="true">
                {displayName.charAt(0).toUpperCase()}
              </span>
              <div>
                <strong>{displayName}</strong>
                <span>{user?.email}</span>
              </div>
            </div>
            <p className="logout-message">
              You’ll need to sign in again to access your pharmacy workspace.
            </p>
            <div className="logout-actions">
              <button
                type="button"
                className="logout-cancel"
                onClick={() =>
                  navigate(user?.role === 'customer' ? '/catalog' : '/dashboard')
                }
                disabled={signingOut}
              >
                Stay signed in
              </button>
              <button
                type="button"
                className="logout-confirm"
                onClick={() => void handleLogout()}
                disabled={signingOut}
              >
                {signingOut ? 'Signing out…' : 'Sign out securely'}
              </button>
            </div>
          </>
        )}
      </div>
    </AuthLayout>
  );
}
