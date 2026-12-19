import React from 'react';
import { Power, RefreshCw, Shield } from 'lucide-react';
import { GlassCard, SectionHeader } from '../components/GlassCard';
import type { StartupEntry } from '../types/cleanpc';

interface StartupManagerViewProps {
  entries: StartupEntry[];
  loading: boolean;
  onRefresh: () => void;
  onNotify: (msg: string) => void;
}

export const StartupManagerView: React.FC<StartupManagerViewProps> = ({
  entries,
  loading,
  onRefresh,
  onNotify,
}) => {
  const handleToggle = async (entry: StartupEntry) => {
    const res = await window.cleanpc.toggleStartupEntry(entry, !entry.enabled);
    if (res.ok) {
      onNotify(`${entry.name} ${!entry.enabled ? 'enabled' : 'disabled'} at startup.`);
      onRefresh();
    } else {
      onNotify(res.error || 'Could not toggle startup entry.');
    }
  };

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Startup Manager"
        subtitle="Manage applications configured to launch when you sign in to Windows"
        actions={
          <button
            onClick={onRefresh}
            disabled={loading}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold text-white bg-gradient-to-r from-sky-500 to-cyan-500 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        }
      />

      <GlassCard className="divide-y divide-[var(--border-glass)]">
        {entries.length === 0 ? (
          <div className="p-8 text-center text-sm text-[var(--text-muted)]">
            {loading ? 'Loading Windows startup entries...' : 'No user startup entries found.'}
          </div>
        ) : (
          entries.map((entry) => (
            <div key={entry.id} className="p-4 flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1 min-w-0 flex-1">
                <div className="flex items-center gap-2.5">
                  <Power className={`w-4 h-4 ${entry.enabled ? 'text-emerald-400' : 'text-[var(--text-muted)]'}`} />
                  <span className="font-semibold text-sm">{entry.name}</span>
                  <span
                    className={`text-[11px] px-2 py-0.5 rounded-full border ${
                      entry.impact === 'High'
                        ? 'bg-amber-500/15 text-amber-400 border-amber-500/30'
                        : 'bg-slate-500/10 text-[var(--text-muted)] border-[var(--border-glass)]'
                    }`}
                  >
                    Impact: {entry.impact}
                  </span>
                  {entry.isEssential && (
                    <span className="inline-flex items-center gap-1 text-[11px] text-sky-400">
                      <Shield className="w-3 h-3" /> Essential
                    </span>
                  )}
                </div>
                <p className="text-xs text-[var(--text-muted)] truncate" title={entry.command}>
                  {entry.location} • {entry.publisher} • {entry.command}
                </p>
              </div>

              <div className="flex items-center gap-3">
                <span
                  className={`text-xs font-medium ${
                    entry.enabled ? 'text-emerald-400' : 'text-[var(--text-muted)]'
                  }`}
                >
                  {entry.enabled ? 'Enabled' : 'Disabled'}
                </span>
                <button
                  onClick={() => handleToggle(entry)}
                  disabled={!entry.canToggle}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-medium border transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                    entry.enabled
                      ? 'bg-rose-500/10 border-rose-500/30 text-rose-400 hover:bg-rose-500/20'
                      : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/20'
                  }`}
                  title={
                    entry.canToggle
                      ? 'Toggle startup state'
                      : 'Protected or system-wide HKLM entry (use Windows Task Manager)'
                  }
                >
                  {entry.enabled ? 'Disable' : 'Enable'}
                </button>
              </div>
            </div>
          ))
        )}
      </GlassCard>
    </div>
  );
};
