import { API_URL } from '../../../shared/api/config';

export function SocialLoginButtons() {
  return (
    <>
      <div className="social-divider">
        <span>or continue with</span>
      </div>
      <div className="social-buttons">
        <button
          type="button"
          className="btn-social google"
          onClick={() => {
            window.location.href = `${API_URL}/auth/google`;
          }}
        >
          <span className="social-google-mark" aria-hidden="true">G</span>
          Continue with Google
        </button>
        <button
          type="button"
          className="btn-social apple"
          onClick={() => {
            window.location.href = `${API_URL}/auth/google`;
          }}
        >
          <span className="social-apple-mark" aria-hidden="true">●</span>
          Continue with Apple
        </button>
      </div>
    </>
  );
}
