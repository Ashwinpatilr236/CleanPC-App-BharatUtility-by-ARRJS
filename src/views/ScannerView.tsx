import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  FolderSearch,
  Play,
  ShieldCheck,
  Square,
  Trash2,
} from 'lucide-react';
import { GlassCard, SafetyBadge, SectionHeader } from '../components/GlassCard';
import type {
  AppSettings,
  CleanupExecutionResult,
  LeftoverAppFolder,
  NavSection,
  ScanProgress,
  SmartScanResult,
} from '../types/cleanpc';
import { formatBytes } from '../utils/format';

interface ScannerViewProps {
  scanProgress: ScanProgress;
  scanResult: SmartScanResult | null;
  settings: AppSettings;
  onStartScan: () => void;
  onCancelScan: () => void;
  onNavigate: (tab: NavSection) => void;
  onCleanupComplete: (res: CleanupExecutionResult) => void;
  onNotify: (msg: string) => void;
}

export const ScannerView: React.FC<ScannerViewProps> = ({
  scanProgress,
  scanResult,
  settings,
  onStartScan,
  onCancelScan,
  onNavigate,
  onCleanupComplete,
  onNotify,
}) => {
  const isScanning = scanProgress.status === 'scanning';
  const [selectedCatIds, setSelectedCatIds] = useState<Set<string>>(new Set());
  const [leftovers, setLeftovers] = useState<LeftoverAppFolder[]>([]);
  const [leftoversLoading, setLeftoversLoading] = useState(false);
  const [selectedLeftoverPaths, setSelectedLeftoverPaths] = useState<Set<string>>(new Set());
  const [cleaning, setCleaning] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [lastReport, setLastReport] = useState<CleanupExecutionResult | null>(null);

  useEffect(() => {
    if (scanResult && !scanResult.cancelled) {
      const safe = scanResult.categories
        .filter((c) => c.safetyLevel === 'safe' && c.totalBytes > 0)
        .map((c) => c.id);
      setSelectedCatIds(new Set(safe));

      // Automatically scan leftover non-system app folders alongside Smart Scan
      setLeftoversLoading(true);
      window.cleanpc
        .findLeftoverAppFolders()
        .then((res) => setLeftovers(res))
        .finally(() => setLeftoversLoading(false));
    }
  }, [scanResult]);

  const toggleCat = (id: string) => {
    setSelectedCatIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleLeftover = (p: string) => {
    setSelectedLeftoverPaths((prev) => {
      const next = new Set(prev);
      if (next.has(p)) next.delete(p);
      else next.add(p);
      return next;
    });
  };

  const categories = scanResult?.categories || [];
  const selectedCategoriesBytes = categories
    .filter((c) => selectedCatIds.has(c.id))
    .reduce((acc, c) => acc + c.totalBytes, 0);
  const selectedLeftoversBytes = leftovers
    .filter((l) => selectedLeftoverPaths.has(l.path))
    .reduce((acc, l) => acc + l.sizeBytes, 0);
  const totalSelectedBytes = selectedCategoriesBytes + selectedLeftoversBytes;

  const handleConfirmClean = async () => {
    setConfirmOpen(false);
    setCleaning(true);
    try {
      let report: CleanupExecutionResult | null = null;
      if (selectedCatIds.size > 0 && scanResult) {
        report = await window.cleanpc.executeCleanup(
          scanResult.categories,
          Array.from(selectedCatIds),
          settings.preferRecycleBin
        );
      }

      if (selectedLeftoverPaths.size > 0) {
        const paths = Array.from(selectedLeftoverPaths);
        const res = await window.cleanpc.deleteFilesToRecycleBin(paths);
        setLeftovers((prev) => prev.filter((l) => !selectedLeftoverPaths.has(l.path)));
        setSelectedLeftoverPaths(new Set());
        onNotify(
          `Moved ${res.deleted} leftover folder(s) to Recycle Bin (${formatBytes(res.recoveredBytes)} recovered).`
        );
      }

      if (report) {
        setLastReport(report);
        onCleanupComplete(report);
      }
    } finally {
      setCleaning(false);
    }
  };

  const handleDeleteSingleLeftover = async (item: LeftoverAppFolder) => {
    const res = await window.cleanpc.deleteFilesToRecycleBin([item.path]);
    setLeftovers((prev) => prev.filter((l) => l.path !== item.path));
    setSelectedLeftoverPaths((prev) => {
      const next = new Set(prev);
      next.delete(item.path);
      return next;
    });
    onNotify(`Moved ${item.name} to Recycle Bin (${formatBytes(res.recoveredBytes)}).`);
  };

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Smart PC Scanner"
        subtitle="Scans all C: user profiles, temp files, caches, Recycle Bin & leftover app folders with direct cleanup"
        actions={
          <>
            {(selectedCatIds.size > 0 || selectedLeftoverPaths.size > 0) && !isScanning && (
              <button
                onClick={() => setConfirmOpen(true)}
                disabled={cleaning}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold text-white bg-rose-500 hover:bg-rose-400 transition cursor-pointer disabled:opacity-60"
              >
                <Trash2 className="w-4 h-4" />
                {cleaning ? 'Cleaning...' : `Clean Selected (${formatBytes(totalSelectedBytes)})`}
              </button>
            )}
            {isScanning ? (
              <button
                onClick={onCancelScan}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold text-white bg-rose-500 hover:bg-rose-400 transition cursor-pointer"
              >
                <Square className="w-4 h-4 fill-current" />
                Cancel Scan
              </button>
            ) : (
              <button
                onClick={onStartScan}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold text-white bg-gradient-to-r from-sky-500 to-cyan-500 hover:from-sky-400 hover:to-cyan-400 shadow-lg shadow-sky-500/25 transition cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current" />
                Start Smart Scan
              </button>
            )}
          </>
        }
      />

      {lastReport && (
        <GlassCard className="p-4 border-emerald-500/30 bg-emerald-500/5 flex items-center gap-3 text-xs">
          <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
          <span>
            <strong className="text-emerald-400">Cleanup Complete:</strong> Removed{' '}
            {lastReport.filesDeleted.toLocaleString()} item(s) • Recovered{' '}
            <strong>{formatBytes(lastReport.bytesRecovered)}</strong>
          </span>
        </GlassCard>
      )}

      {/* Live Progress Card */}
      <GlassCard className="p-6">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-sky-500/15 border border-sky-500/25 flex items-center justify-center text-sky-400">
              <FolderSearch className={`w-6 h-6 ${isScanning ? 'animate-pulse' : ''}`} />
            </div>
            <div>
              <div className="font-semibold text-base">
                {isScanning
                  ? 'Scanning Windows System Locations...'
                  : scanProgress.status === 'completed'
                  ? 'Smart Scan Completed'
                  : scanProgress.status === 'cancelled'
                  ? 'Scan Cancelled Safely'
                  : 'Ready to Scan'}
              </div>
              <p className="text-xs text-[var(--text-muted)] truncate max-w-xl">
                {scanProgress.currentLocation ||
                  'Click Start Smart Scan to inspect all C: user profiles, caches, and leftover app folders.'}
              </p>
            </div>
          </div>

          <div className="text-right">
            <span className="text-2xl font-bold text-sky-400">{scanProgress.percentComplete}%</span>
          </div>
        </div>

        <div className="h-3 rounded-full bg-slate-500/15 overflow-hidden border border-[var(--border-glass)]">
          <div
            className="h-full rounded-full bg-gradient-to-r from-sky-500 to-cyan-400 transition-all duration-200"
            style={{ width: `${scanProgress.percentComplete}%` }}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mt-5">
          <div className="p-3.5 rounded-xl bg-slate-500/5 border border-[var(--border-glass)]">
            <span className="text-xs text-[var(--text-muted)] block">Files Examined</span>
            <span className="text-lg font-semibold mt-0.5 block">
              {scanProgress.filesExamined.toLocaleString()}
            </span>
          </div>
          <div className="p-3.5 rounded-xl bg-slate-500/5 border border-[var(--border-glass)]">
            <span className="text-xs text-[var(--text-muted)] block">Storage Examined</span>
            <span className="text-lg font-semibold mt-0.5 block">
              {formatBytes(scanProgress.totalBytesExamined)}
            </span>
          </div>
          <div className="p-3.5 rounded-xl bg-slate-500/5 border border-[var(--border-glass)]">
            <span className="text-xs text-[var(--text-muted)] block">Potentially Recoverable</span>
            <span className="text-lg font-semibold text-emerald-400 mt-0.5 block">
              {formatBytes(scanProgress.recoverableBytes)}
            </span>
          </div>
        </div>
      </GlassCard>

      {/* Results by Category with Direct Select & Clean */}
      {scanResult && (
        <GlassCard className="p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="text-lg font-semibold">Scan Results by Category</h2>
              <p className="text-xs text-[var(--text-muted)]">
                Completed in {(scanResult.durationMs / 1000).toFixed(1)}s • Select categories to clean directly or review in Cleanup Center.
              </p>
            </div>
            <button
              onClick={() => onNavigate('cleanup')}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-medium glass-panel glass-panel-hover cursor-pointer"
            >
              Open Full Cleanup Center →
            </button>
          </div>

          <div className="divide-y divide-[var(--border-glass)]">
            {scanResult.categories.map((cat) => (
              <div key={cat.id} className="py-3.5 flex flex-wrap items-center justify-between gap-4">
                <label className="flex items-start gap-3 max-w-2xl cursor-pointer">
                  <input
                    type="checkbox"
                    checked={selectedCatIds.has(cat.id)}
                    onChange={() => toggleCat(cat.id)}
                    className="mt-1 rounded accent-sky-500"
                  />
                  <div className="space-y-1">
                    <div className="flex items-center gap-2.5">
                      <span className="font-medium text-sm">{cat.name}</span>
                      <SafetyBadge level={cat.safetyLevel} />
                      {cat.requiresAdmin && (
                        <span className="text-[11px] px-2 py-0.5 rounded-full bg-slate-500/15 text-[var(--text-muted)]">
                          May require Admin
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[var(--text-muted)]">{cat.description}</p>
                  </div>
                </label>

                <div className="text-right">
                  <div className="font-semibold text-sm">{formatBytes(cat.totalBytes)}</div>
                  <div className="text-xs text-[var(--text-muted)]">
                    {cat.fileCount.toLocaleString()} item(s)
                  </div>
                </div>
              </div>
            ))}
          </div>
        </GlassCard>
      )}

      {/* Leftover Application Folders (Non-System) */}
      {(scanResult || leftovers.length > 0 || leftoversLoading) && (
        <GlassCard className="p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-semibold text-base flex items-center gap-2">
                <FolderSearch className="w-4 h-4 text-sky-400" />
                Leftover Application Folders (Non-System)
              </h3>
              <p className="text-xs text-[var(--text-muted)]">
                Folders in Program Files &amp; AppData not matching installed apps (Windows/Microsoft/System files strictly excluded).
              </p>
            </div>
            <button
              onClick={() => {
                setLeftoversLoading(true);
                window.cleanpc
                  .findLeftoverAppFolders()
                  .then(setLeftovers)
                  .finally(() => setLeftoversLoading(false));
              }}
              disabled={leftoversLoading}
              className="px-3.5 py-2 rounded-xl text-xs font-medium glass-panel glass-panel-hover cursor-pointer"
            >
              {leftoversLoading ? 'Scanning C: Drive...' : 'Rescan Leftovers'}
            </button>
          </div>

          {leftoversLoading ? (
            <p className="text-xs text-[var(--text-muted)] py-4">Scanning Program Files and AppData...</p>
          ) : leftovers.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)] py-2">No leftover application folders detected.</p>
          ) : (
            <div className="divide-y divide-[var(--border-glass)] max-h-72 overflow-y-auto pr-1">
              {leftovers.map((l) => (
                <div key={l.path} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                  <label className="flex items-center gap-3 min-w-0 flex-1 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={selectedLeftoverPaths.has(l.path)}
                      onChange={() => toggleLeftover(l.path)}
                      className="rounded accent-rose-500"
                    />
                    <div className="min-w-0">
                      <div className="font-semibold">
                        {l.name} <span className="text-[var(--text-muted)]">({l.source})</span>
                      </div>
                      <div className="text-[var(--text-muted)] truncate">{l.path}</div>
                    </div>
                  </label>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-semibold">{formatBytes(l.sizeBytes)}</span>
                    <button
                      onClick={() => window.cleanpc.openInExplorer(l.path)}
                      className="p-1.5 rounded-lg hover:bg-slate-500/15 text-sky-400 cursor-pointer"
                      title="Open in Explorer"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => handleDeleteSingleLeftover(l)}
                      className="px-2.5 py-1 rounded-lg bg-rose-500/15 text-rose-400 border border-rose-500/30 hover:bg-rose-500/25 cursor-pointer"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </GlassCard>
      )}

      {/* Confirmation Modal */}
      {confirmOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <GlassCard className="w-full max-w-md p-6 space-y-4">
            <h3 className="font-semibold text-lg flex items-center gap-2 text-rose-400">
              <Trash2 className="w-5 h-5" />
              Confirm Cleanup
            </h3>
            <p className="text-xs text-[var(--text-secondary)]">
              Clean <strong>{selectedCatIds.size}</strong> category(ies) and{' '}
              <strong>{selectedLeftoverPaths.size}</strong> leftover folder(s) totaling{' '}
              <strong>{formatBytes(totalSelectedBytes)}</strong>?
            </p>
            <p className="text-xs text-[var(--text-muted)]">
              Leftover folders and eligible items are moved safely to the Windows Recycle Bin.
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                onClick={() => setConfirmOpen(false)}
                className="px-4 py-2 rounded-xl text-xs glass-panel cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={handleConfirmClean}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-white bg-rose-500 hover:bg-rose-400 cursor-pointer"
              >
                Confirm &amp; Clean
              </button>
            </div>
          </GlassCard>
        </div>
      )}

      <div className="flex items-center gap-2 text-xs text-[var(--text-muted)] px-1">
        <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
        <span>
          Safety Guarantee: System32, WinSxS, user Documents, Pictures, Videos, and personal project folders are strictly protected.
        </span>
      </div>
    </div>
  );
};
