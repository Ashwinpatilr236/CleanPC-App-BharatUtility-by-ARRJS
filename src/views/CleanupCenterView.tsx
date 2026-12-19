import React, { useEffect, useState } from 'react';
import { CheckCircle2, Eye, ShieldCheck, Sparkles, Trash2, X } from 'lucide-react';
import { GlassCard, SafetyBadge, SectionHeader } from '../components/GlassCard';
import type {
  AppSettings,
  CleanupCategoryResult,
  CleanupExecutionResult,
  SmartScanResult,
} from '../types/cleanpc';
import { formatBytes } from '../utils/format';

interface CleanupCenterViewProps {
  scanResult: SmartScanResult | null;
  settings: AppSettings;
  onStartScan: () => void;
  onCleanupComplete: (res: CleanupExecutionResult) => void;
}

export const CleanupCenterView: React.FC<CleanupCenterViewProps> = ({
  scanResult,
  settings,
  onStartScan,
  onCleanupComplete,
}) => {
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [previewCategory, setPreviewCategory] = useState<CleanupCategoryResult | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [cleaning, setCleaning] = useState(false);
  const [progress, setProgress] = useState<{ currentCategory: string; percent: number } | null>(null);
  const [lastReport, setLastReport] = useState<CleanupExecutionResult | null>(null);

  useEffect(() => {
    const unsub = window.cleanpc.onCleanupProgress((p) => setProgress(p));
    return unsub;
  }, []);

  useEffect(() => {
    if (scanResult) {
      // Pre-select safe categories with items
      const safe = scanResult.categories
        .filter((c) => c.safetyLevel === 'safe' && c.totalBytes > 0)
        .map((c) => c.id);
      setSelectedIds(new Set(safe));
    }
  }, [scanResult]);

  const categories = scanResult?.categories || [];

  const toggleCategory = (id: string) => {
    const next = new Set(selectedIds);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelectedIds(next);
  };

  const selectSafe = () => {
    setSelectedIds(
      new Set(categories.filter((c) => c.safetyLevel === 'safe' && c.totalBytes > 0).map((c) => c.id))
    );
  };

  const selectedCategories = categories.filter((c) => selectedIds.has(c.id));
  const selectedTotalBytes = selectedCategories.reduce((acc, c) => acc + c.totalBytes, 0);
  const selectedTotalFiles = selectedCategories.reduce((acc, c) => acc + c.fileCount, 0);

  const handleConfirmCleanup = async () => {
    setConfirmOpen(false);
    setCleaning(true);
    try {
      const res = await window.cleanpc.executeCleanup(
        categories,
        Array.from(selectedIds),
        settings.preferRecycleBin
      );
      setLastReport(res);
      onCleanupComplete(res);
    } finally {
      setCleaning(false);
      setProgress(null);
    }
  };

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Windows Cleanup Center"
        subtitle="Review, preview, and safely clean temporary files, caches, and Recycle Bin"
        actions={
          <>
            {categories.length > 0 && (
              <button
                onClick={selectSafe}
                className="px-3.5 py-2 rounded-xl text-xs font-medium glass-panel glass-panel-hover cursor-pointer"
              >
                Select Safe Categories
              </button>
            )}
            <button
              onClick={() => setConfirmOpen(true)}
              disabled={selectedIds.size === 0 || cleaning || !scanResult}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold text-white bg-gradient-to-r from-sky-500 to-cyan-500 hover:from-sky-400 hover:to-cyan-400 shadow-lg shadow-sky-500/25 disabled:opacity-50 cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
              Review &amp; Clean ({formatBytes(selectedTotalBytes)})
            </button>
          </>
        }
      />

      {cleaning && progress && (
        <GlassCard className="p-5">
          <div className="flex items-center justify-between text-sm font-medium mb-2">
            <span>Cleaning: {progress.currentCategory}</span>
            <span>{progress.percent}%</span>
          </div>
          <div className="h-2.5 rounded-full bg-slate-500/15 overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-cyan-400 transition-all"
              style={{ width: `${progress.percent}%` }}
            />
          </div>
        </GlassCard>
      )}

      {lastReport && (
        <GlassCard className="p-5 border-emerald-500/30 bg-emerald-500/5">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
              <div>
                <h3 className="font-semibold text-sm text-emerald-400">Cleanup Complete</h3>
                <p className="text-xs text-[var(--text-secondary)] mt-1">
                  Removed <strong>{lastReport.filesDeleted.toLocaleString()}</strong> item(s) •{' '}
                  Recovered <strong>{formatBytes(lastReport.bytesRecovered)}</strong>
                  {lastReport.filesFailed > 0 && ` • ${lastReport.filesFailed} locked item(s) skipped`}
                </p>
                <p className="text-xs text-[var(--text-muted)] mt-1">
                  System drive free space: {formatBytes(lastReport.beforeFreeBytes)} →{' '}
                  <strong>{formatBytes(lastReport.afterFreeBytes)}</strong>
                </p>
              </div>
            </div>
            <button
              onClick={() => setLastReport(null)}
              className="p-1 text-[var(--text-muted)] hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </GlassCard>
      )}

      {!scanResult ? (
        <GlassCard className="p-10 text-center space-y-4">
          <p className="text-sm text-[var(--text-muted)]">
            Run a Smart Scan first to discover safe cleanup categories on this Windows PC.
          </p>
          <button
            onClick={onStartScan}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold text-white bg-gradient-to-r from-sky-500 to-cyan-500 cursor-pointer"
          >
            <Sparkles className="w-4 h-4" />
            Run Smart Scan
          </button>
        </GlassCard>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {categories.map((cat) => {
            const checked = selectedIds.has(cat.id);
            return (
              <GlassCard
                key={cat.id}
                className={`p-4 border transition ${
                  checked ? 'border-sky-500/40 bg-sky-500/5' : ''
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <label className="flex items-start gap-3 cursor-pointer flex-1">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleCategory(cat.id)}
                      className="mt-1 rounded accent-sky-500"
                    />
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-sm">{cat.name}</span>
                        <SafetyBadge level={cat.safetyLevel} />
                      </div>
                      <p className="text-xs text-[var(--text-muted)]">{cat.description}</p>
                      <p className="text-[11px] text-sky-400/90">{cat.safetyNote}</p>
                    </div>
                  </label>

                  <div className="text-right shrink-0">
                    <div className="font-semibold text-sm">{formatBytes(cat.totalBytes)}</div>
                    <div className="text-xs text-[var(--text-muted)]">
                      {cat.fileCount.toLocaleString()} files
                    </div>
                    <button
                      onClick={() => setPreviewCategory(cat)}
                      className="mt-2 inline-flex items-center gap-1 text-xs text-sky-400 hover:underline cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      Preview
                    </button>
                  </div>
                </div>
              </GlassCard>
            );
          })}
        </div>
      )}

      {/* File Preview Modal */}
      {previewCategory && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <GlassCard className="w-full max-w-2xl p-6 max-h-[80vh] flex flex-col">
            <div className="flex items-center justify-between pb-3 border-b border-[var(--border-glass)]">
              <div>
                <h3 className="font-semibold text-base">{previewCategory.name}</h3>
                <p className="text-xs text-[var(--text-muted)]">
                  {previewCategory.fileCount.toLocaleString()} item(s) • {formatBytes(previewCategory.totalBytes)}
                </p>
              </div>
              <button
                onClick={() => setPreviewCategory(null)}
                className="p-1.5 rounded-lg hover:bg-slate-500/15 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="mt-3 overflow-y-auto flex-1 space-y-1.5 pr-1">
              {previewCategory.files.length === 0 ? (
                <p className="text-xs text-[var(--text-muted)] py-6 text-center">
                  No files in this category.
                </p>
              ) : (
                previewCategory.files.slice(0, 200).map((f, idx) => (
                  <div
                    key={`${f.path}-${idx}`}
                    className="flex items-center justify-between gap-2 text-xs p-2 rounded-lg bg-slate-500/5"
                  >
                    <span className="truncate" title={f.path}>
                      {f.path}
                    </span>
                    <span className="font-medium shrink-0">{formatBytes(f.sizeBytes)}</span>
                  </div>
                ))
              )}
            </div>
          </GlassCard>
        </div>
      )}

      {/* Explicit Confirmation Modal */}
      {confirmOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <GlassCard className="w-full max-w-md p-6 space-y-4">
            <div className="flex items-center gap-2.5 text-sky-400">
              <ShieldCheck className="w-6 h-6" />
              <h3 className="font-semibold text-lg">Confirm Cleanup</h3>
            </div>
            <p className="text-sm text-[var(--text-secondary)]">
              You are about to clean <strong>{selectedCategories.length}</strong> category(ies) totaling{' '}
              <strong>{formatBytes(selectedTotalBytes)}</strong> across{' '}
              <strong>{selectedTotalFiles.toLocaleString()}</strong> item(s).
            </p>
            <ul className="text-xs text-[var(--text-muted)] list-disc pl-5 space-y-1">
              {selectedCategories.map((c) => (
                <li key={c.id}>
                  {c.name} ({formatBytes(c.totalBytes)})
                </li>
              ))}
            </ul>
            <p className="text-xs text-[var(--text-muted)]">
              {settings.preferRecycleBin
                ? 'Eligible items will be moved to the Windows Recycle Bin where practical.'
                : 'Temporary items will be removed directly.'}
            </p>
            <div className="flex justify-end gap-2.5 pt-2">
              <button
                onClick={() => setConfirmOpen(false)}
                className="px-4 py-2 rounded-xl text-xs font-medium glass-panel glass-panel-hover cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={handleConfirmCleanup}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-white bg-gradient-to-r from-sky-500 to-cyan-500 cursor-pointer"
              >
                Confirm &amp; Clean
              </button>
            </div>
          </GlassCard>
        </div>
      )}
    </div>
  );
};
