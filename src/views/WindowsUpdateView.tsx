import React from 'react';
import { CheckCircle2, Download, ExternalLink, RefreshCw } from 'lucide-react';
import { GlassCard, SectionHeader, StatusBadge } from '../components/GlassCard';
import type { WindowsUpdateStatus } from '../types/cleanpc';

interface WindowsUpdateViewProps {
  status: WindowsUpdateStatus | null;
  loading: boolean;
  onRefresh: () => void;
}

export const WindowsUpdateView: React.FC<WindowsUpdateViewProps> = ({
  status,
  loading,
  onRefresh,
}) => {
  return (
    <div className="space-y-6">
      <SectionHeader
        title="Windows Update Center"
        subtitle="Official Windows Update status, build info, and pending updates"
        actions={
          <>
            <button
              onClick={() => window.cleanpc.openWindowsSettings('ms-settings:windowsupdate')}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-medium glass-panel glass-panel-hover cursor-pointer"
            >
              <ExternalLink className="w-3.5 h-3.5 text-sky-400" />
              Open Windows Update Settings
            </button>
            <button
              onClick={onRefresh}
              disabled={loading}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold text-white bg-gradient-to-r from-sky-500 to-cyan-500 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              Check Status
            </button>
          </>
        }
      />

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <GlassCard className="p-4">
          <span className="text-xs text-[var(--text-muted)]">Windows Build</span>
          <div className="text-lg font-semibold mt-1">
            {status ? `${status.osVersion} (Build ${status.osBuild})` : '—'}
          </div>
        </GlassCard>
        <GlassCard className="p-4">
          <span className="text-xs text-[var(--text-muted)]">Update Service (wuauserv)</span>
          <div className="mt-1.5 flex items-center gap-2">
            <StatusBadge severity={status?.status || 'unknown'} />
            <span className="text-sm font-medium">{status?.updateServiceStatus || 'Unknown'}</span>
          </div>
        </GlassCard>
        <GlassCard className="p-4">
          <span className="text-xs text-[var(--text-muted)]">Last Installed HotFix</span>
          <div className="text-lg font-semibold mt-1">
            {status?.lastHotFixId ? `${status.lastHotFixId} (${status.lastHotFixDate || ''})` : '—'}
          </div>
        </GlassCard>
      </div>

      <GlassCard className="p-5">
        <h2 className="font-semibold text-base mb-4 flex items-center gap-2">
          <Download className="w-4 h-4 text-sky-400" />
          Pending Updates ({status?.pendingUpdates.length ?? 0})
        </h2>

        {status?.error && (
          <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/25 text-xs text-amber-400 mb-4">
            Windows Update Agent reported: {status.error}
          </div>
        )}

        {!status ? (
          <div className="py-8 text-center text-sm text-[var(--text-muted)]">
            Querying Windows Update Agent...
          </div>
        ) : status.pendingUpdates.length === 0 ? (
          <div className="py-8 text-center text-sm text-emerald-400 flex items-center justify-center gap-2">
            <CheckCircle2 className="w-5 h-5" />
            No pending updates found in local Windows Update cache.
          </div>
        ) : (
          <div className="space-y-2.5">
            {status.pendingUpdates.map((u, i) => (
              <div
                key={`${u.title}-${i}`}
                className="p-3.5 rounded-xl bg-slate-500/5 border border-[var(--border-glass)] flex items-center justify-between gap-3"
              >
                <div>
                  <div className="font-medium text-sm">{u.title}</div>
                  <div className="text-xs text-[var(--text-muted)] mt-0.5">
                    {u.kbArticleIds.join(', ') || 'Windows Update'} • Severity: {u.severity} •{' '}
                    {u.isDownloaded ? 'Downloaded' : 'Not yet downloaded'}
                  </div>
                </div>
                <button
                  onClick={() => window.cleanpc.openWindowsSettings('ms-settings:windowsupdate')}
                  className="px-3 py-1.5 rounded-lg text-xs font-medium bg-sky-500/15 text-sky-400 border border-sky-500/30 hover:bg-sky-500/25 cursor-pointer"
                >
                  Install in Windows
                </button>
              </div>
            ))}
          </div>
        )}
      </GlassCard>
    </div>
  );
};
