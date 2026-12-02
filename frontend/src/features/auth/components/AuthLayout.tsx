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
            <h1>Everything your pharmacy needs, in one place.</h1>
            <p>
              A secure workspace for managing daily operations, supporting your
              team, and caring for your customers.
            </p>
          </div>
          <div className="auth-feature-stack" aria-label="PharmaFlow features">
            <div className="auth-feature-card">
              <span className="auth-feature-icon" aria-hidden="true">+</span>
              <div>
                <strong>Inventory &amp; purchasing</strong>
                <span>Keep medicines, batches, and suppliers organized.</span>
              </div>
            </div>
            <div className="auth-feature-card">
              <span className="auth-feature-icon" aria-hidden="true">↗</span>
              <div>
                <strong>Sales &amp; customer orders</strong>
                <span>Support smooth checkout and order follow-up.</span>
              </div>
            </div>
            <div className="auth-feature-card">
              <span className="auth-feature-icon" aria-hidden="true">✓</span>
              <div>
                <strong>Secure team workspace</strong>
                <span>Role-aware access for your pharmacy team.</span>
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
