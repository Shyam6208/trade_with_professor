export function formatNumber(val: number | null | undefined, decimals = 2): string {
  if (val === null || val === undefined || Number.isNaN(val)) return '—';
  return val.toLocaleString('en-IN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export function formatPrice(val: number | null | undefined, currency?: string, unit?: string): string {
  if (val === null || val === undefined || Number.isNaN(val)) return '—';
  const formatted = val.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  if (unit === '%') return `${formatted}%`;
  if (currency === 'INR') return `₹${formatted}`;
  if (currency === 'USD' || unit?.startsWith('$')) return `$${formatted}`;
  return formatted;
}

export function formatCompactIN(val: number | null | undefined): string {
  if (val === null || val === undefined || Number.isNaN(val)) return '—';
  const abs = Math.abs(val);
  if (abs >= 1e7) return `${(val / 1e7).toFixed(2)} Cr`;
  if (abs >= 1e5) return `${(val / 1e5).toFixed(2)} L`;
  if (abs >= 1e3) return `${(val / 1e3).toFixed(1)}K`;
  return val.toLocaleString('en-IN');
}

export function formatPct(val: number | null | undefined): string {
  if (val === null || val === undefined || Number.isNaN(val)) return '—';
  const sign = val > 0 ? '+' : '';
  return `${sign}${val.toFixed(2)}%`;
}

export function pnlColor(val: number | null | undefined): string {
  if (val === null || val === undefined || val === 0) return 'text-slate-300';
  return val > 0 ? 'text-emerald-400' : 'text-rose-400';
}

export function pnlBg(val: number | null | undefined): string {
  if (val === null || val === undefined || val === 0) return 'bg-slate-800/60 text-slate-300 border-slate-700/60';
  return val > 0
    ? 'bg-emerald-500/12 text-emerald-300 border-emerald-500/30'
    : 'bg-rose-500/12 text-rose-300 border-rose-500/30';
}

export function formatISTTime(iso?: string): string {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleTimeString('en-IN', {
      timeZone: 'Asia/Kolkata',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    });
  } catch {
    return '';
  }
}

export function timeAgo(iso: string): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return `${diffSec}s ago`;
  const min = Math.floor(diffSec / 60);
  if (min < 60) return `${min}m ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h ago`;
  return `${Math.floor(hr / 24)}d ago`;
}
