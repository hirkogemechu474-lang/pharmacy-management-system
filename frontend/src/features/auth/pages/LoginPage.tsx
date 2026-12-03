import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { AuthLayout } from '../components/AuthLayout';
import { SocialLoginButtons } from '../components/SocialLoginButtons';

function getLoginErrorMessage(error: unknown): string {
  if (typeof error !== 'object' || error === null) {
    return 'Unable to sign in. Please check your details and try again.';
  }

  const candidate = error as {
    graphQLErrors?: Array<{ message?: unknown }>;
    errors?: Array<{ message?: unknown }>;
    response?: { data?: { message?: unknown } };
    networkError?: { message?: unknown; statusCode?: unknown };
    message?: unknown;
  };
  const messages = candidate.graphQLErrors ?? candidate.errors ?? [];
  const graphqlMessage = messages.find(
    (item) => typeof item.message === 'string',
  )?.message;
  const httpMessage = candidate.response?.data?.message;

  if (typeof graphqlMessage === 'string') return graphqlMessage;
  if (typeof httpMessage === 'string') return httpMessage;
  if (
    candidate.networkError &&
    (candidate.networkError.statusCode === 502 ||
      candidate.networkError.statusCode === 503 ||
      candidate.networkError.statusCode === 504)
  ) {
    return 'The sign-in service is temporarily unavailable. Please wait a moment and try again.';
  }
  if (typeof candidate.message === 'string' && candidate.message.includes('Failed to fetch')) {
    return 'Cannot reach the sign-in service. Check your connection and try again.';
  }
  return 'Unable to sign in. Please check your details and try again.';
}

export function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const { login } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const result = await login(email.trim().toLowerCase(), password);
      if (result && 'requiresTwoFactor' in result) {
        sessionStorage.setItem('totpTempToken', result.tempToken);
        navigate('/auth/totp-verify', {
          state: { tempToken: result.tempToken },
        });
      } else {
        navigate(result.user.role === 'customer' ? '/catalog' : '/dashboard');
      }
    } catch (err: unknown) {
      setError(getLoginErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout title="Welcome back" subtitle="Sign in to your pharmacy account">
      <div className="login-form-side">
        <div className="form-card">
          {error && (
            <div className="form-banner form-banner-error" role="alert">
              <span className="banner-icon" aria-hidden="true">!</span>
              {error}
            </div>
          )}

            <form onSubmit={handleSubmit} noValidate className="auth-form">
              <div className="field-group">
                <label htmlFor="email" className="field-label">
                  Email address
                </label>
                <div className="field-input">
                  <span className="field-icon">@</span>
                  <input
                    id="email"
                    type="email"
                    autoComplete="email"
                    autoCapitalize="none"
                    spellCheck={false}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@pharmacy.com"
                    required
                  />
                </div>
              </div>

              <div className="field-group">
                <div className="field-label-row">
                  <label htmlFor="password" className="field-label">
                    Password
                  </label>
                </div>
                <div className="field-input">
                  <input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    required
                  />
                  <button
                    type="button"
                    className="field-toggle"
                    onClick={() => setShowPassword(!showPassword)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? 'Hide' : 'Show'}
                  </button>
                </div>
              </div>

              <div className="auth-actions-row">
                <Link to="/auth/forgot-password" className="forgot-link">
                  Forgot password?
                </Link>
              </div>

              <button
                type="submit"
                className="auth-submit"
                disabled={loading}
              >
                <span className="submit-label">
                  {loading ? 'Signing in…' : 'Log In'}
                </span>
                {loading && (
                  <span className="submit-spinner" aria-hidden="true">
                    ↻
                  </span>
                )}
              </button>
            </form>

            <SocialLoginButtons />

            <div className="form-footer">
              Don't have an account?{' '}
              <Link to="/auth/register" className="footer-link">
                Create an account
              </Link>
            </div>
          </div>
        </div>
    </AuthLayout>
  );
}
