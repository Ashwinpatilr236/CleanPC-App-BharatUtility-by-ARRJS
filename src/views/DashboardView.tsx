import React from 'react';
import {
  Activity,
  AlertTriangle,
  AppWindow,
  ArrowRight,
  Copy,
  Cpu,
  Download,
  HardDrive,
  MemoryStick,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { GlassCard, SectionHeader, StatusBadge } from '../components/GlassCard';
import type {
  AppNotification,
  DuplicateScanResult,
  HealthSeverity,
  NavSection,
  ScanProgress,
  SmartRecommendation,
  SmartScanResult,
  SystemOverview,
  WindowsUpdateStatus,
} from '../types/cleanpc';
import { formatBytes, formatDateTime, formatUptime } from '../utils/format';

interface DashboardViewProps {
  overview: SystemOverview | null;
  scanResult: SmartScanResult | null;
  scanProgress: ScanProgress;
  duplicateResult: DuplicateScanResult | null;
  installedAppCount: number | null;
  updateStatus: WindowsUpdateStatus | null;
  recommendations: SmartRecommendation[];
  notifications: AppNotification[];
  overallHealth: HealthSeverity;
  onStartSmartScan: () => void;
  onNavigate: (tab: NavSection) => void;
  onRefreshOverview: () => void;
}

const StorageRing: React.FC<{ percent: number }> = ({ percent }) => {
  const radius = 32;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.min(100, Math.max(0, percent));
  const offset = circumference - (clamped / 100) * circumference;
  const strokeColor =
    clamped >= 90 ? '#f43f5e' : clamped >= 80 ? '#f59e0b' : '#0ea5e9';

  return (
    <div className="relative w-20 h-20 shrink-0 flex items-center justify-center">
      <svg className="w-20 h-20 -rotate-90" viewBox="0 0 80 80">
        <circle
          cx="40"
          cy="40"
          r={radius}
          fill="none"
          stroke="rgba(148,163,184,0.18)"
          strokeWidth="7"
        />
        <circle
          cx="40"
          cy="40"
          r={radius}
          fill="none"
          stroke={strokeColor}
          strokeWidth="7"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          className="transition-all duration-500"
        />
      </svg>
      <div className="absolute text-center">
        <span className="text-sm font-bold block leading-none">{Math.round(clamped)}%</span>
        <span className="text-[10px] text-[var(--text-muted)]">Used</span>
      </div>
    </div>
  );
};

export const DashboardView: React.FC<DashboardViewProps> = ({
  overview,
  scanResult,
  scanProgress,
  duplicateResult,
  installedAppCount,
  updateStatus,
  recommendations,
  notifications,
  overallHealth,
  onStartSmartScan,
  onNavigate,
  onRefreshOverview,
}) => {
  const sysDrive = overview?.drives.find((d) => d.isSystemDrive) || overview?.drives[0];
  const isScanning = scanProgress.status === 'scanning';
  const warningNotifs = notifications.filter((n) => n.severity === 'warning' || n.severity === 'critical');

  return (
    <div className="space-y-5 min-w-0">
      <SectionHeader
        title="System Dashboard"
        subtitle="Real-time Windows storage, health, and maintenance overview"
        actions={
          <>
            <button
              onClick={onRefreshOverview}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-medium glass-panel glass-panel-hover cursor-pointer"
              title="Refresh system metrics"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Refresh
            </button>
            <button
              onClick={onStartSmartScan}
              disabled={isScanning}
              className="inline-flex items-center gap-2 px-5 py-2 rounded-xl text-xs font-semibold text-white bg-gradient-to-r from-sky-500 to-cyan-500 hover:from-sky-400 hover:to-cyan-400 shadow-lg shadow-sky-500/25 transition disabled:opacity-60 cursor-pointer"
            >
              <Sparkles className={`w-3.5 h-3.5 ${isScanning ? 'animate-spin' : ''}`} />
              {isScanning ? 'Scanning PC...' : 'Smart Scan'}
            </button>
          </>
        }
      />

      {/* Top Hero Row: Overall Health + C: Drive Storage */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 min-w-0">
        <GlassCard className="p-5 flex flex-col justify-between min-w-0">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Overall PC Health
              </span>
              <StatusBadge severity={overallHealth} />
            </div>
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-sky-500/15 border border-sky-500/25 flex items-center justify-center text-sky-400 shrink-0">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="font-semibold text-sm truncate">
                  {overview?.hostname || 'Windows PC'}
                </div>
                <p className="text-xs text-[var(--text-muted)] truncate">
                  {overview ? overview.osName : 'Loading system info...'}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-1 text-[11px]">
              <div className="p-2 rounded-xl bg-slate-500/5 border border-[var(--border-glass)] flex items-center gap-2">
                <Cpu className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                <span>CPU: <strong>{overview ? `${overview.cpuUsagePercent}%` : '—'}</strong></span>
              </div>
              <div className="p-2 rounded-xl bg-slate-500/5 border border-[var(--border-glass)] flex items-center gap-2">
                <MemoryStick className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                <span>RAM: <strong>{overview ? `${overview.ramUsagePercent}%` : '—'}</strong></span>
              </div>
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-[var(--border-glass)] grid grid-cols-2 gap-3 text-xs">
            <div>
              <span className="text-[var(--text-muted)] block">Last Scan</span>
              <span className="font-medium mt-0.5 block truncate">
                {formatDateTime(overview?.lastScanTime || null)}
              </span>
            </div>
            <div>
              <span className="text-[var(--text-muted)] block">Uptime</span>
              <span className="font-medium mt-0.5 block">
                {overview ? formatUptime(overview.uptimeSeconds) : '—'}
              </span>
            </div>
          </div>
        </GlassCard>

        <GlassCard className="p-5 lg:col-span-2 flex flex-col justify-between min-w-0">
          {sysDrive ? (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-4 min-w-0">
                <StorageRing percent={sysDrive.usedPercent} />
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <HardDrive className="w-4 h-4 text-cyan-400 shrink-0" />
                    <h2 className="font-semibold text-base truncate">
                      {sysDrive.letter} Drive ({sysDrive.label})
                    </h2>
                  </div>
                  <p className="text-xs text-[var(--text-muted)] mt-0.5">
                    {sysDrive.fileSystem} • {sysDrive.driveType} • {formatBytes(sysDrive.freeBytes)} available
                  </p>
                </div>
              </div>
              <button
                onClick={() => onNavigate('analyzer')}
                className="self-start sm:self-center inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium glass-panel glass-panel-hover text-sky-400 cursor-pointer shrink-0"
              >
                Analyze Drive <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <div className="py-6 text-center text-sm text-[var(--text-muted)]">
              Reading drive capacity from Windows...
            </div>
          )}

          {sysDrive && (
            <div className="mt-4 grid grid-cols-3 gap-3 text-sm">
              <div className="p-3 rounded-xl bg-slate-500/5 border border-[var(--border-glass)] min-w-0">
                <span className="text-[11px] text-[var(--text-muted)] block">Total Capacity</span>
                <span className="font-semibold text-base truncate block">{formatBytes(sysDrive.totalBytes)}</span>
              </div>
              <div className="p-3 rounded-xl bg-slate-500/5 border border-[var(--border-glass)] min-w-0">
                <span className="text-[11px] text-[var(--text-muted)] block">Used Storage</span>
                <span className="font-semibold text-base truncate block">{formatBytes(sysDrive.usedBytes)}</span>
              </div>
              <div className="p-3 rounded-xl bg-slate-500/5 border border-[var(--border-glass)] min-w-0">
                <span className="text-[11px] text-[var(--text-muted)] block">Available Free</span>
                <span
                  className={`font-semibold text-base truncate block ${
                    sysDrive.usedPercent >= 90 ? 'text-rose-400' : 'text-emerald-400'
                  }`}
                >
                  {formatBytes(sysDrive.freeBytes)}
                </span>
              </div>
            </div>
          )}
        </GlassCard>
      </div>

      {/* Key Metrics Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 min-w-0">
        <GlassCard hover className="p-4 min-w-0">
          <button
            onClick={() => (scanResult ? onNavigate('cleanup') : onStartSmartScan())}
            className="w-full text-left cursor-pointer"
          >
            <div className="flex items-center justify-between text-[var(--text-muted)] text-xs font-medium">
              <span>Recoverable Space</span>
              <Trash2 className="w-4 h-4 text-sky-400 shrink-0" />
            </div>
            <div className="mt-2 text-xl font-semibold">
              {scanResult ? formatBytes(scanResult.recoverableBytes) : 'Ready to Scan'}
            </div>
            <p className="text-xs text-sky-400 mt-1 flex items-center gap-1">
              {scanResult
                ? `${scanResult.categories.length} categories analyzed`
                : 'Click to run Smart Scan'}
              <ArrowRight className="w-3 h-3" />
            </p>
          </button>
        </GlassCard>

        <GlassCard hover className="p-4 min-w-0">
          <button onClick={() => onNavigate('apps')} className="w-full text-left cursor-pointer">
            <div className="flex items-center justify-between text-[var(--text-muted)] text-xs font-medium">
              <span>Installed Apps</span>
              <AppWindow className="w-4 h-4 text-cyan-400 shrink-0" />
            </div>
            <div className="mt-2 text-xl font-semibold">
              {installedAppCount !== null ? installedAppCount : '—'}
            </div>
            <p className="text-xs text-[var(--text-muted)] mt-1">
              View Visual App Gallery →
            </p>
          </button>
        </GlassCard>

        <GlassCard hover className="p-4 min-w-0">
          <button onClick={() => onNavigate('duplicates')} className="w-full text-left cursor-pointer">
            <div className="flex items-center justify-between text-[var(--text-muted)] text-xs font-medium">
              <span>Duplicate Findings</span>
              <Copy className="w-4 h-4 text-indigo-400 shrink-0" />
            </div>
            <div className="mt-2 text-xl font-semibold">
              {duplicateResult ? formatBytes(duplicateResult.totalPotentialSavingsBytes) : 'Find Duplicates'}
            </div>
            <p className="text-xs text-sky-400 mt-1 flex items-center gap-1">
              {duplicateResult
                ? `${duplicateResult.groups.length} group(s) (${duplicateResult.totalDuplicateFiles} copies)`
                : 'Scan with SHA-256'}
              <ArrowRight className="w-3 h-3" />
            </p>
          </button>
        </GlassCard>

        <GlassCard hover className="p-4 min-w-0">
          <button onClick={() => onNavigate('updates')} className="w-full text-left cursor-pointer">
            <div className="flex items-center justify-between text-[var(--text-muted)] text-xs font-medium">
              <span>Pending Windows Updates</span>
              <Download className="w-4 h-4 text-amber-400 shrink-0" />
            </div>
            <div className="mt-2 text-xl font-semibold">
              {updateStatus ? updateStatus.pendingUpdates.length : '—'}
            </div>
            <p className="text-xs text-[var(--text-muted)] mt-1">
              {updateStatus
                ? updateStatus.pendingUpdates.length === 0
                  ? 'System is up to date'
                  : 'Updates ready in Windows Update'
                : 'Checking Windows Update...'}
            </p>
          </button>
        </GlassCard>
      </div>

      {/* Recommendations & Drives */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 min-w-0">
        <GlassCard className="p-5 min-w-0">
          <div className="flex items-center justify-between gap-2 mb-4">
            <h3 className="font-semibold text-sm flex items-center gap-2">
              <Activity className="w-4 h-4 text-sky-400 shrink-0" />
              Smart Recommendations
            </h3>
            <span className="text-[11px] text-[var(--text-muted)] truncate">
              Based on real telemetry
            </span>
          </div>

          {recommendations.length === 0 ? (
            <div className="py-6 text-center text-sm text-[var(--text-muted)]">
              No urgent issues detected. Run a Smart Scan for deeper cleanup insights.
            </div>
          ) : (
            <div className="space-y-3">
              {recommendations.slice(0, 4).map((rec) => (
                <div
                  key={rec.id}
                  className="p-3.5 rounded-xl bg-slate-500/5 border border-[var(--border-glass)] flex items-start justify-between gap-3"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge severity={rec.severity} />
                      <span className="font-medium text-sm">{rec.title}</span>
                    </div>
                    <p className="text-xs text-[var(--text-secondary)]">{rec.whatDetected}</p>
                    <p className="text-xs text-[var(--text-muted)]">{rec.recommendedAction}</p>
                  </div>
                  <button
                    onClick={() => onNavigate(rec.actionTarget)}
                    className="shrink-0 p-2 rounded-lg hover:bg-sky-500/15 text-sky-400 transition cursor-pointer"
                    title="Open recommended tool"
                  >
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </GlassCard>

        <GlassCard className="p-5 min-w-0">
          <div className="flex items-center justify-between gap-2 mb-4">
            <h3 className="font-semibold text-sm flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
              System Warnings &amp; Drives
            </h3>
            <button
              onClick={() => onNavigate('analyzer')}
              className="text-xs text-sky-400 hover:underline cursor-pointer shrink-0"
            >
              Open Storage Analyzer
            </button>
          </div>

          {warningNotifs.length > 0 && (
            <div className="space-y-2 mb-4">
              {warningNotifs.slice(0, 3).map((n) => (
                <div
                  key={n.id}
                  className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/25 text-xs"
                >
                  <div className="font-semibold text-amber-400">{n.title}</div>
                  <div className="text-[var(--text-secondary)] mt-0.5">{n.message}</div>
                </div>
              ))}
            </div>
          )}

          <div className="space-y-3">
            {(overview?.drives || []).map((d) => (
              <div
                key={d.letter}
                className="p-3 rounded-xl bg-slate-500/5 border border-[var(--border-glass)]"
              >
                <div className="flex items-center justify-between gap-2 text-xs font-medium mb-1.5">
                  <span className="truncate">
                    {d.letter} ({d.label}) • {d.fileSystem}
                  </span>
                  <span className="shrink-0">
                    {formatBytes(d.freeBytes)} free of {formatBytes(d.totalBytes)}
                  </span>
                </div>
                <div className="h-2 rounded-full bg-slate-500/15 overflow-hidden">
                  <div
                    className={`h-full rounded-full ${
                      d.usedPercent >= 90 ? 'bg-rose-500' : 'bg-sky-500'
                    }`}
                    style={{ width: `${Math.min(100, d.usedPercent)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </GlassCard>
      </div>
    </div>
  );
};
