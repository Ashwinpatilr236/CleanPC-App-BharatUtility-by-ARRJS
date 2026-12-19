import React from 'react';
import { Activity, Cpu, HardDrive, MemoryStick, RefreshCw, ShieldCheck } from 'lucide-react';
import { GlassCard, SectionHeader, StatusBadge } from '../components/GlassCard';
import type { DiagnosticCheckResult, SystemOverview } from '../types/cleanpc';
import { formatBytes, formatUptime } from '../utils/format';

interface HealthDiagnosticsViewProps {
  overview: SystemOverview | null;
  diagnostics: DiagnosticCheckResult[];
  running: boolean;
  onRunDiagnostics: () => void;
}

export const HealthDiagnosticsView: React.FC<HealthDiagnosticsViewProps> = ({
  overview,
  diagnostics,
  running,
  onRunDiagnostics,
}) => {
  return (
    <div className="space-y-6">
      <SectionHeader
        title="PC Health & Diagnostics"
        subtitle="Live hardware telemetry, Windows integrity checks (SFC & DISM), and disk health"
        actions={
          <>
            {diagnostics.some((d) => d.requiresAdmin && d.status === 'unknown') && (
              <button
                onClick={() => window.cleanpc.relaunchAsAdmin()}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold bg-amber-500/15 text-amber-400 border border-amber-500/30 hover:bg-amber-500/25 cursor-pointer"
              >
                <ShieldCheck className="w-4 h-4" />
                Restart as Admin
              </button>
            )}
            <button
              onClick={onRunDiagnostics}
              disabled={running}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold text-white bg-gradient-to-r from-sky-500 to-cyan-500 hover:from-sky-400 hover:to-cyan-400 cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-4 h-4 ${running ? 'animate-spin' : ''}`} />
              {running ? 'Running Diagnostics...' : 'Run Full Diagnostics'}
            </button>
          </>
        }
      />

      {/* Live Resource Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <GlassCard className="p-4">
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span>CPU Load</span>
            <Cpu className="w-4 h-4 text-sky-400" />
          </div>
          <div className="mt-2 text-2xl font-semibold">
            {overview ? `${overview.cpuUsagePercent}%` : '—'}
          </div>
          <p className="text-xs text-[var(--text-muted)] truncate mt-1">
            {overview ? `${overview.cpuCores} logical cores • ${overview.cpuModel}` : ''}
          </p>
        </GlassCard>

        <GlassCard className="p-4">
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span>Memory (RAM)</span>
            <MemoryStick className="w-4 h-4 text-cyan-400" />
          </div>
          <div className="mt-2 text-2xl font-semibold">
            {overview ? `${overview.ramUsagePercent}%` : '—'}
          </div>
          <p className="text-xs text-[var(--text-muted)] mt-1">
            {overview
              ? `${formatBytes(overview.usedRamBytes)} / ${formatBytes(overview.totalRamBytes)}`
              : ''}
          </p>
        </GlassCard>

        <GlassCard className="p-4">
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span>Windows Defender</span>
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="mt-2">
            <StatusBadge severity={overview?.defenderStatus || 'unknown'} />
          </div>
          <p className="text-xs text-[var(--text-muted)] mt-2">
            Activation: {overview?.activationStatus || 'Unknown'}
          </p>
        </GlassCard>

        <GlassCard className="p-4">
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span>System Uptime</span>
            <Activity className="w-4 h-4 text-indigo-400" />
          </div>
          <div className="mt-2 text-2xl font-semibold">
            {overview ? formatUptime(overview.uptimeSeconds) : '—'}
          </div>
          <p className="text-xs text-[var(--text-muted)] mt-1">
            {overview ? `Build ${overview.osBuild} (${overview.architecture})` : ''}
          </p>
        </GlassCard>
      </div>

      {/* Diagnostic Checks */}
      <GlassCard className="p-5">
        <h2 className="font-semibold text-base mb-4 flex items-center gap-2">
          <HardDrive className="w-4 h-4 text-sky-400" />
          Diagnostic Results
        </h2>

        {diagnostics.length === 0 ? (
          <div className="py-8 text-center text-sm text-[var(--text-muted)]">
            Click <strong>Run Full Diagnostics</strong> to verify drive SMART health, network connectivity, DISM image health, and SFC integrity.
          </div>
        ) : (
          <div className="space-y-3">
            {diagnostics.map((d) => (
              <div
                key={d.id}
                className="p-4 rounded-xl bg-slate-500/5 border border-[var(--border-glass)] space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span className="font-semibold text-sm">{d.name}</span>
                    <StatusBadge severity={d.status} />
                    {d.requiresAdmin && (
                      <span className="text-[11px] px-2 py-0.5 rounded-full bg-slate-500/15 text-[var(--text-muted)]">
                        Admin Check
                      </span>
                    )}
                  </div>
                  <span className="text-[11px] text-[var(--text-muted)]">
                    {new Date(d.checkedAt).toLocaleTimeString()}
                  </span>
                </div>
                <p className="text-xs text-[var(--text-secondary)]">{d.summary}</p>
                {d.details && (
                  <pre className="text-[11px] text-[var(--text-muted)] bg-black/20 p-2.5 rounded-lg overflow-x-auto whitespace-pre-wrap">
                    {d.details}
                  </pre>
                )}
              </div>
            ))}
          </div>
        )}
      </GlassCard>
    </div>
  );
};
