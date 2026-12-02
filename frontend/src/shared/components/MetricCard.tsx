import {
  BoxIcon,
  CalendarIcon,
  ReceiptIcon,
  UserIcon,
} from './AppIcons';
import { formatCurrency, formatNumber } from '../utils/format';
import type { UiTone } from '../../features/dashboard/types/dashboard.types';

interface MetricCardProps {
  id: string;
  label: string;
  value: number | string;
  helper: string;
  tone: UiTone;
}

function renderValue(id: string, value: number | string) {
  if (typeof value === 'string') {
    return value;
  }

  if (id === 'total-sales' || id === 'today-sales' || id === 'stock-value') {
    return formatCurrency(value);
  }

  return formatNumber(value);
}

function getMetricIcon(id: string) {
  const iconProps = { className: 'metric-card-icon-svg' };

  if (id.includes('sales')) {
    return <ReceiptIcon {...iconProps} />;
  }
  if (id.includes('stock') || id.includes('product')) {
    return <BoxIcon {...iconProps} />;
  }
  if (id.includes('expiring') || id.includes('batch')) {
    return <CalendarIcon {...iconProps} />;
  }
  return <UserIcon {...iconProps} />;
}

export function MetricCard({ id, label, value, helper, tone }: MetricCardProps) {
  return (
    <article className={`metric-card tone-${tone} metric-card-${id}`}>
      <div className="metric-card-heading">
        <div className="metric-card-label">{label}</div>
        <span className="metric-card-icon" aria-hidden="true">
          {getMetricIcon(id)}
        </span>
      </div>
      <div className="metric-card-value">{renderValue(id, value)}</div>
      <div className="metric-card-helper">{helper}</div>
    </article>
  );
}
