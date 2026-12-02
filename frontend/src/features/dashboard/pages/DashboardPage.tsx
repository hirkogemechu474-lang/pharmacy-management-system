import { useEffect, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { AppShell } from '../../../shared/components/AppShell';
import { MetricCard } from '../../../shared/components/MetricCard';
import { TrendLineChart } from '../../../shared/components/charts/TrendLineChart';
import { useAuth } from '../../auth/hooks/useAuth';
import { useAnalyticsAutoRefresh } from '../../realtime/hooks/useAnalyticsAutoRefresh';
import { dashboardService } from '../services/dashboard.service';
import type { DashboardOverview } from '../types/dashboard.types';
import {
  formatCurrency,
  formatDateTime,
  formatRole,
  getErrorMessage,
} from '../../../shared/utils/format';
import { AdminUserManagementSection } from '../components/AdminUserManagementSection';

const RANGE_OPTIONS = [7, 30, 90];

export function DashboardPage() {
  const { user } = useAuth();
  const [rangeDays, setRangeDays] = useState(7);
  const [overview, setOverview] = useState<DashboardOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const dashboardScopes =
    user?.role === 'admin'
      ? (['inventory', 'catalog', 'purchases', 'sales', 'returns', 'users'] as const)
      : (['inventory', 'catalog', 'purchases', 'sales', 'returns'] as const);

  async function loadOverview(nextRangeDays = rangeDays) {
    setError('');
    const data = await dashboardService.getOverview(nextRangeDays);
    setOverview(data);
    return data;
  }

  const { markRefreshed } = useAnalyticsAutoRefresh({
    scopes: [...dashboardScopes],
    enabled: Boolean(user),
    onRefresh: async () => {
      if (!user) {
        return;
      }

      await loadOverview(rangeDays);
    },
  });

  useEffect(() => {
    let active = true;

    if (user?.role === 'customer') {
      setLoading(false);
      return () => {
        active = false;
      };
    }

    setLoading(true);
    setError('');

    void loadOverview(rangeDays)
      .then(() => {
        if (!active) {
          return;
        }

        markRefreshed();
      })
      .catch((loadError) => {
        if (!active) {
          return;
        }

        setError(getErrorMessage(loadError, 'Unable to load dashboard.'));
      })
      .finally(() => {
        if (!active) {
          return;
        }

        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [markRefreshed, rangeDays]);

  if (!user) {
    return null;
  }

  if (user.role === 'customer') {
    return <Navigate to="/catalog" replace />;
  }

  const displayName =
    `${user.firstName} ${user.lastName}`.trim() || user.email.split('@')[0];
  const isAdmin = user.role === 'admin';
  const topProducts = overview?.topProducts ?? [];
  const topProductMax = Math.max(
    ...topProducts.map((product) => product.quantitySold),
    1,
  );

  return (
    <AppShell
      pageTitle="Dashboard"
      pageSubtitle={`Welcome, ${displayName}. ${formatRole(user.role)} workspace overview.`}
      actions={
        <select
          className="workspace-select dashboard-range-select"
          value={rangeDays}
          onChange={(event) => setRangeDays(Number(event.target.value))}
        >
          {RANGE_OPTIONS.map((option) => (
            <option key={option} value={option}>
              Last {option} Days
            </option>
          ))}
        </select>
      }
    >
      {error ? <div className="error-message">{error}</div> : null}

      <section className="metric-grid">
        {(overview?.metrics ?? []).map((metric) => (
          <MetricCard
            key={metric.id}
            id={metric.id}
            label={metric.label}
            value={metric.value}
            helper={metric.helper}
            tone={metric.tone}
          />
        ))}
        {loading && !overview
          ? Array.from({ length: 4 }).map((_, index) => (
              <div key={index} className="metric-card skeleton-card" />
            ))
          : null}
      </section>

      <section className="workspace-grid">
        <article className="surface-card surface-card-wide">
          <div className="surface-card-header">
            <div>
              <span className="surface-card-eyebrow">Pharmacy performance</span>
              <h2>Sales analytics</h2>
            </div>
            <span className="dashboard-period-label">Last {rangeDays} days</span>
          </div>
          {overview ? (
            <TrendLineChart
              data={overview.salesTrend}
              series={[
                { key: 'sales', label: 'Sales', color: '#1b66d1' },
                { key: 'returns', label: 'Returns', color: '#ef6a4b' },
                { key: 'purchases', label: 'Purchases', color: '#27b08b' },
              ]}
            />
          ) : (
            <div className="surface-empty">Loading chart data…</div>
          )}
        </article>

        <article className="surface-card">
          <div className="surface-card-header">
            <div>
              <h2>Top Selling</h2>
            </div>
            <button type="button" className="dashboard-period-button">
              This Month⌄
            </button>
          </div>

          {topProducts.length ? (
            <div className="dashboard-top-selling">
              <div className="dashboard-selling-grid">
              {topProducts.slice(0, 5).map((product) => (
                <div key={product.id} className="dashboard-selling-column">
                  <div
                    className="dashboard-selling-bar"
                    style={{
                      height: `${(product.quantitySold / topProductMax) * 100}%`,
                    }}
                    title={`${product.productName}: ${product.quantitySold} units sold`}
                  >
                    <span>{product.quantitySold}</span>
                  </div>
                  <small title={product.productName}>{product.productName.slice(0, 7)}</small>
                </div>
              ))}
              </div>
            </div>
          ) : (
            <div className="surface-empty">
              {loading ? 'Loading sales data…' : 'No product sales in this date range.'}
            </div>
          )}
        </article>
      </section>

      <article className="surface-card dashboard-orders-card">
        <div className="surface-card-header">
          <div>
            <span className="surface-card-eyebrow">Inventory &amp; sales</span>
            <h2>Recent pharmacy activity</h2>
          </div>
          <Link to="/reports" className="dashboard-period-button">View reports</Link>
        </div>
        {overview?.recentTransactions?.length ? (
          <div className="table-card dashboard-orders-table">
            <table className="workspace-table">
              <thead>
                <tr>
                  <th>Reference</th>
                  <th>Activity</th>
                  <th>Value</th>
                  <th>Items</th>
                  <th>Date</th>
                </tr>
              </thead>
              <tbody>
                {overview.recentTransactions.slice(0, 5).map((transaction) => (
                  <tr key={transaction.id}>
                    <td><strong>#{transaction.id.slice(0, 8).toUpperCase()}</strong></td>
                    <td>
                      <span className={`dashboard-activity-kind ${transaction.kind}`}>
                        {transaction.kind}
                      </span>
                      <span className="dashboard-activity-title">{transaction.title}</span>
                      <span className="workspace-table-subcopy"> · {transaction.subtitle}</span>
                    </td>
                    <td>{formatCurrency(transaction.amount)}</td>
                    <td>{transaction.itemCount}</td>
                    <td>{formatDateTime(transaction.date)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="surface-empty">
            {loading ? 'Loading pharmacy activity…' : 'No recent pharmacy activity yet.'}
          </div>
        )}
      </article>

      {isAdmin ? <AdminUserManagementSection /> : null}
    </AppShell>
  );
}
