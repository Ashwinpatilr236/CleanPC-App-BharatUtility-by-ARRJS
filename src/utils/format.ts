import type { HealthSeverity, SafetyLevel } from '../types/cleanpc';

export function formatBytes(bytes: number, decimals = 1): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.min(sizes.length - 1, Math.floor(Math.log(bytes) / Math.log(k)));
  const val = bytes / Math.pow(k, i);
  return `${val.toFixed(i === 0 ? 0 : decimals)} ${sizes[i]}`;
}

export function formatUptime(seconds: number): string {
  if (!seconds || seconds < 0) return '0m';
  const d = Math.floor(seconds / 86400);
  const h = Math.floor((seconds % 86400) / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  if (d > 0) return `${d}d ${h}h ${m}m`;
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m`;
}

export function formatDateTime(iso: string | null): string {
  if (!iso) return 'Never';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function getHealthBadge(severity: HealthSeverity): { label: string; className: string } {
  switch (severity) {
    case 'healthy':
      return {
        label: 'Healthy',
        className: 'bg-emerald-500/15 text-emerald-500 border-emerald-500/30',
      };
    case 'warning':
      return {
        label: 'Warning',
        className: 'bg-amber-500/15 text-amber-500 border-amber-500/30',
      };
    case 'critical':
      return {
        label: 'Critical',
        className: 'bg-rose-500/15 text-rose-500 border-rose-500/30',
      };
    default:
      return {
        label: 'Unknown',
        className: 'bg-slate-500/15 text-slate-400 border-slate-500/30',
      };
  }
}

export function getSafetyBadge(level: SafetyLevel): { label: string; className: string } {
  switch (level) {
    case 'safe':
      return {
        label: 'Safe',
        className: 'bg-emerald-500/15 text-emerald-500 border-emerald-500/30',
      };
    case 'moderate':
      return {
        label: 'Moderate',
        className: 'bg-sky-500/15 text-sky-400 border-sky-500/30',
      };
    case 'caution':
      return {
        label: 'Review',
        className: 'bg-amber-500/15 text-amber-500 border-amber-500/30',
      };
  }
}
