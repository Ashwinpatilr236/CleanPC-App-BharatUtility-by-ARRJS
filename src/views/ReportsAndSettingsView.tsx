import React, { useState } from 'react';
import { Download, ExternalLink, FileText, GitBranch, History, Monitor, Moon, RefreshCw, Sun } from 'lucide-react';
import { GlassCard, SectionHeader } from '../components/GlassCard';
import type {
  AppSettings,
  AppUpdateCheckResult,
  CleanupExecutionResult,
  ThemeMode,
} from '../types/cleanpc';
import { formatBytes, formatDateTime } from '../utils/format';

interface ReportsViewProps {
  history: CleanupExecutionResult[];
  onExportReport: (format: 'html' | 'json') => void;
}

export const ReportsView: React.FC<ReportsViewProps> = ({ history, onExportReport }) => {
  const totalRecovered = history.reduce((acc, h) => acc + h.bytesRecovered, 0);

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Reports & Cleanup History"
        subtitle="Audit past cleanups, before/after storage recovery, and export system health reports"
        actions={
          <>
            <button
              onClick={() => onExportReport('json')}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-medium glass-panel glass-panel-hover cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Export JSON
            </button>
            <button
              onClick={() => onExportReport('html')}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold text-white bg-gradient-to-r from-sky-500 to-cyan-500 cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" />
              Export HTML Health Report
            </button>
          </>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <GlassCard className="p-4">
          <span className="text-xs text-[var(--text-muted)]">Total Cleanups Logged</span>
          <div className="text-2xl font-semibold mt-1">{history.length}</div>
        </GlassCard>
        <GlassCard className="p-4">
          <span className="text-xs text-[var(--text-muted)]">Cumulative Space Recovered</span>
          <div className="text-2xl font-semibold text-emerald-400 mt-1">
            {formatBytes(totalRecovered)}
          </div>
        </GlassCard>
        <GlassCard className="p-4">
          <span className="text-xs text-[var(--text-muted)]">Last Cleanup</span>
          <div className="text-lg font-semibold mt-1">
            {history[0] ? formatDateTime(history[0].timestamp) : 'None yet'}
          </div>
        </GlassCard>
      </div>

      <GlassCard className="p-5">
        <h2 className="font-semibold text-base mb-4 flex items-center gap-2">
          <History className="w-4 h-4 text-sky-400" />
          Cleanup History
        </h2>
        {history.length === 0 ? (
          <div className="py-8 text-center text-sm text-[var(--text-muted)]">
            No cleanup actions recorded yet.
          </div>
        ) : (
          <div className="space-y-3">
            {history.map((h) => (
              <div
                key={h.id}
                className="p-3.5 rounded-xl bg-slate-500/5 border border-[var(--border-glass)] flex flex-wrap items-center justify-between gap-3 text-xs"
              >
                <div>
                  <div className="font-semibold text-sm">{h.categoriesCleaned.join(', ')}</div>
                  <div className="text-[var(--text-muted)] mt-0.5">
                    {formatDateTime(h.timestamp)} • {h.filesDeleted.toLocaleString()} item(s) removed •
                    System free: {formatBytes(h.beforeFreeBytes)} → {formatBytes(h.afterFreeBytes)}
                  </div>
                </div>
                <div className="font-semibold text-emerald-400 text-sm">
                  +{formatBytes(h.bytesRecovered)}
                </div>
              </div>
            ))}
          </div>
        )}
      </GlassCard>
    </div>
  );
};

interface SettingsViewProps {
  settings: AppSettings;
  onUpdateSettings: (next: Partial<AppSettings>) => void;
}

const OFFICIAL_GITHUB_REPO = 'Ashwinpatilr236/CleanPC-App-BharatUtility-by-ARRJS';

export const SettingsView: React.FC<SettingsViewProps> = ({ settings, onUpdateSettings }) => {
  const [checking, setChecking] = useState(false);
  const [updateInfo, setUpdateInfo] = useState<AppUpdateCheckResult | null>(null);

  const themes: { id: ThemeMode; label: string; icon: React.ReactNode }[] = [
    { id: 'dark', label: 'Dark', icon: <Moon className="w-4 h-4" /> },
    { id: 'light', label: 'Light', icon: <Sun className="w-4 h-4" /> },
    { id: 'system', label: 'System Default', icon: <Monitor className="w-4 h-4" /> },
  ];

  const handleCheckUpdate = async () => {
    setChecking(true);
    try {
      const res = await window.cleanpc.checkGithubUpdate(OFFICIAL_GITHUB_REPO);
      setUpdateInfo(res);
    } finally {
      setChecking(false);
    }
  };

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Settings & Preferences"
        subtitle="Customize theme, safety defaults, and local notifications (persisted locally)"
      />

      <GlassCard className="p-6 space-y-6">
        <div>
          <h3 className="font-semibold text-sm mb-3">Appearance Theme</h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 max-w-xl">
            {themes.map((t) => (
              <button
                key={t.id}
                onClick={() => onUpdateSettings({ theme: t.id })}
                className={`flex items-center justify-center gap-2 p-3 rounded-xl border text-sm font-medium transition cursor-pointer ${
                  settings.theme === t.id
                    ? 'bg-sky-500/15 border-sky-500 text-sky-400'
                    : 'glass-panel glass-panel-hover'
                }`}
              >
                {t.icon}
                {t.label}
              </button>
            ))}
          </div>
        </div>

        <div className="pt-4 border-t border-[var(--border-glass)] space-y-4">
          <label className="flex items-center justify-between gap-4 cursor-pointer">
            <div>
              <div className="font-medium text-sm">Prefer Windows Recycle Bin for Cleanup</div>
              <div className="text-xs text-[var(--text-muted)]">
                Moves eligible files (crash dumps, logs, duplicates, large files) to Recycle Bin instead of permanent deletion.
              </div>
            </div>
            <input
              type="checkbox"
              checked={settings.preferRecycleBin}
              onChange={(e) => onUpdateSettings({ preferRecycleBin: e.target.checked })}
              className="w-4 h-4 accent-sky-500"
            />
          </label>

          <label className="flex items-center justify-between gap-4 cursor-pointer">
            <div>
              <div className="font-medium text-sm">Low Disk Space &amp; Health Notifications</div>
              <div className="text-xs text-[var(--text-muted)]">
                Show in-app alerts when C: drive space drops below threshold or updates are pending.
              </div>
            </div>
            <input
              type="checkbox"
              checked={settings.notificationsEnabled}
              onChange={(e) => onUpdateSettings({ notificationsEnabled: e.target.checked })}
              className="w-4 h-4 accent-sky-500"
            />
          </label>

          <label className="flex items-center justify-between gap-4 cursor-pointer">
            <div>
              <div className="font-medium text-sm">Auto-Scan on Launch</div>
              <div className="text-xs text-[var(--text-muted)]">
                Automatically run a read-only Smart Scan when CleanPC App starts.
              </div>
            </div>
            <input
              type="checkbox"
              checked={settings.autoScanOnLaunch}
              onChange={(e) => onUpdateSettings({ autoScanOnLaunch: e.target.checked })}
              className="w-4 h-4 accent-sky-500"
            />
          </label>
        </div>

        {/* GitHub App Updates (Fixed Official Repo) */}
        <div className="pt-4 border-t border-[var(--border-glass)] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <GitBranch className="w-4 h-4 text-sky-400" />
                <h3 className="font-semibold text-sm">CleanPC App Updates</h3>
              </div>
              <p className="text-xs text-[var(--text-muted)] mt-0.5">
                Official release channel: <code className="text-sky-400">github.com/{OFFICIAL_GITHUB_REPO}</code>
              </p>
            </div>
            <button
              onClick={handleCheckUpdate}
              disabled={checking}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold text-white bg-gradient-to-r from-sky-500 to-cyan-500 disabled:opacity-60 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${checking ? 'animate-spin' : ''}`} />
              {checking ? 'Checking...' : 'Check for Updates'}
            </button>
          </div>

          {updateInfo && (
            <div className="p-3.5 rounded-xl bg-slate-500/5 border border-[var(--border-glass)] text-xs space-y-1.5">
              {updateInfo.error ? (
                <div className="text-amber-400 font-medium">{updateInfo.error}</div>
              ) : updateInfo.updateAvailable ? (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-semibold text-emerald-400">
                      New Update Available: v{updateInfo.latestVersion}
                    </span>
                    <span className="text-[var(--text-muted)] ml-2">
                      (Current: v{updateInfo.currentVersion})
                    </span>
                  </div>
                  {updateInfo.htmlUrl && (
                    <button
                      onClick={() => window.cleanpc.openExternalUrl(updateInfo.htmlUrl!)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 cursor-pointer"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      Download from GitHub
                    </button>
                  )}
                </div>
              ) : (
                <div className="text-emerald-400 font-medium">
                  You are on the latest version (v{updateInfo.currentVersion}).
                </div>
              )}
              {updateInfo.releaseNotes && (
                <pre className="text-[11px] text-[var(--text-muted)] whitespace-pre-wrap pt-1">
                  {updateInfo.releaseNotes}
                </pre>
              )}
            </div>
          )}
        </div>
      </GlassCard>
    </div>
  );
};
