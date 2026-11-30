import type { ReactNode } from 'react';

interface AuthLayoutProps {
  title: string;
  subtitle?: string;
  children: ReactNode;
}

export function AuthLayout({ title, subtitle, children }: AuthLayoutProps) {
  return (
    <div className="auth-screen">
      <section className="auth-brand-panel">
        <div className="brand-wrapper">
          <div className="brand-mark">
            <span className="mark-glyph">+</span>
          </div>
          <div className="brand-identity">
            <strong className="brand-name">PharmaFlow</strong>
            <span className="brand-kind">Pharmacy ERP</span>
          </div>
          <div className="brand-stats">
            <div className="stat">
              <strong>98%</strong>
              <span>Stock health</span>
            </div>
            <div className="stat">
              <strong>42</strong>
              <span>Active orders</span>
            </div>
            <div className="stat">
              <strong>24/7</strong>
              <span>Secure access</span>
            </div>
          </div>
          <div className="brand-glow brand-glow-top" aria-hidden="true" />
          <div className="brand-glow brand-glow-bottom" aria-hidden="true" />
        </div>
      </section>

      <section className="auth-panel">
        <div className="auth-card">{children}</div>
      </section>
    </div>
  );
}
