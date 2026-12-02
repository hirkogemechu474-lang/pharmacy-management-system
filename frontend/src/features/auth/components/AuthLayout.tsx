import type { ReactNode } from 'react';

interface AuthLayoutProps {
  title: string;
  subtitle?: string;
  children: ReactNode;
}

export function AuthLayout({ title, subtitle, children }: AuthLayoutProps) {
  return (
    <div className="auth-screen">
      <section className="auth-brand-panel" aria-label="PharmaFlow overview">
        <div className="auth-brand-content">
          <div className="auth-brand-copy">
            <h1>Effortlessly manage your team and operations.</h1>
            <p>
              Log in to access your pharmacy dashboard and manage the entire team.
            </p>
          </div>
          <div className="auth-dashboard-preview" aria-label="Pharmacy dashboard preview">
            <div className="preview-main">
              <div className="preview-topline">
                <div>
                  <span>Today's sales</span>
                  <strong>$189,374</strong>
                  <small>+2.32% this month</small>
                </div>
                <div className="preview-period">Jan-Feb <span>⌄</span></div>
              </div>
              <div className="preview-metrics">
                <div>
                  <span>Sales profit</span>
                  <strong>$25,684</strong>
                  <small>+18.2%</small>
                </div>
                <div className="preview-chart" aria-hidden="true">
                  <svg viewBox="0 0 180 74">
                    <path d="M4 58 C30 62, 34 30, 62 34 S94 64, 116 42 S150 10, 176 20" fill="none" stroke="#6871f4" strokeWidth="5" strokeLinecap="round" />
                    <path d="M4 58 C30 62, 34 30, 62 34 S94 64, 116 42 S150 10, 176 20 L176 74 L4 74 Z" fill="url(#preview-fill)" opacity=".16" />
                    <defs>
                      <linearGradient id="preview-fill" x1="0" y1="0" x2="0" y2="1">
                        <stop stopColor="#6871f4" />
                        <stop offset="1" stopColor="#6871f4" stopOpacity="0" />
                      </linearGradient>
                    </defs>
                  </svg>
                </div>
              </div>
            </div>
            <div className="preview-side">
              <div className="preview-side-head">
                <span>Sales overview</span>
                <small>Monthly⌄</small>
              </div>
              <div className="preview-donut">
                <div className="preview-donut-center"><strong>6,248</strong><span>Units</span></div>
              </div>
              <div className="preview-legend">
                <span><i className="legend-purple" /> Sales</span>
                <span><i className="legend-blue" /> Returns</span>
              </div>
            </div>
          </div>
        </div>
        <div className="auth-brand-glow auth-brand-glow-top" aria-hidden="true" />
        <div className="auth-brand-glow auth-brand-glow-bottom" aria-hidden="true" />
      </section>

      <section className="auth-panel">
        <div className="auth-card">
          <div className="auth-logo">
            <span className="auth-logo-mark" aria-hidden="true">
              <i /><i /><i /><i />
            </span>
            <strong>PharmaFlow</strong>
          </div>
          <div className="auth-card-header">
            <h1>{title}</h1>
            {subtitle ? <p>{subtitle}</p> : null}
          </div>
          {children}
        </div>
        <footer className="auth-footer">
          <span>Copyright © 2026 PharmaFlow</span>
          <a href="/privacy">Privacy Policy</a>
        </footer>
      </section>
    </div>
  );
}
