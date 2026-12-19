import React, { useEffect, useState } from 'react';
import { Copy, ExternalLink, Eye, FolderOpen, Play, ShieldAlert, Square, Trash2, X } from 'lucide-react';
import { GlassCard, SectionHeader } from '../components/GlassCard';
import type { DuplicateScanResult } from '../types/cleanpc';
import { formatBytes, formatDateTime } from '../utils/format';

interface DuplicateFinderViewProps {
  result: DuplicateScanResult | null;
  onResultChange: (res: DuplicateScanResult) => void;
  onNotify: (msg: string) => void;
  onScanningChange?: (scanning: boolean) => void;
}

const IMAGE_EXTS = ['.png', '.jpg', '.jpeg', '.webp', '.gif', '.bmp'];
const isImageFile = (name: string) => IMAGE_EXTS.some((ext) => name.toLowerCase().endsWith(ext));

export const DuplicateFinderView: React.FC<DuplicateFinderViewProps> = ({
  result,
  onResultChange,
  onNotify,
  onScanningChange,
}) => {
  const [targetPath, setTargetPath] = useState<string>('C:\\Users');
  const [minSizeKb, setMinSizeKb] = useState<number>(500);
  const [scanning, setScanning] = useState(false);
  const [progress, setProgress] = useState<{ phase: string; filesScanned: number; currentDir: string } | null>(null);
  const [selectedPaths, setSelectedPaths] = useState<Set<string>>(new Set());
  const [deleting, setDeleting] = useState(false);
  const [previewImg, setPreviewImg] = useState<{ name: string; path: string; dataUrl: string } | null>(null);

  useEffect(() => {
    const unsub = window.cleanpc.onDuplicatesProgress((info) => setProgress(info));
    return unsub;
  }, []);

  const handleBrowse = async () => {
    const p = await window.cleanpc.selectFolder();
    if (p) setTargetPath(p);
  };

  const handleScan = async () => {
    setScanning(true);
    onScanningChange?.(true);
    setSelectedPaths(new Set());
    try {
      const res = await window.cleanpc.findDuplicates(targetPath, minSizeKb * 1024);
      onResultChange(res);
    } finally {
      setScanning(false);
      onScanningChange?.(false);
      setProgress(null);
    }
  };

  const handlePreviewImage = async (name: string, filePath: string) => {
    const dataUrl = await window.cleanpc.getImagePreview(filePath);
    if (dataUrl) {
      setPreviewImg({ name, path: filePath, dataUrl });
    } else {
      onNotify('Image preview unavailable (file too large or unreadable).');
    }
  };

  const toggleFileSelection = (groupId: string, filePath: string) => {
    if (!result) return;
    const group = result.groups.find((g) => g.id === groupId);
    if (!group) return;

    const next = new Set(selectedPaths);
    if (next.has(filePath)) {
      next.delete(filePath);
    } else {
      // Enforce retaining at least one copy
      const selectedInGroup = group.files.filter((f) => next.has(f.path)).length;
      if (selectedInGroup >= group.files.length - 1) {
        onNotify('Safety rule: At least one copy in every duplicate group must be retained.');
        return;
      }
      next.add(filePath);
    }
    setSelectedPaths(next);
  };

  const selectAllExtraCopies = () => {
    if (!result) return;
    const next = new Set<string>();
    for (const g of result.groups) {
      // Keep the first copy, select the rest
      for (const f of g.files.slice(1)) {
        next.add(f.path);
      }
    }
    setSelectedPaths(next);
  };

  const handleDeleteSelected = async () => {
    if (!result || selectedPaths.size === 0) return;
    setDeleting(true);
    try {
      const res = await window.cleanpc.deleteDuplicates(result.groups, Array.from(selectedPaths));
      onNotify(
        `Moved ${res.deleted} duplicate file(s) to Recycle Bin (${formatBytes(res.recoveredBytes)} recovered).`
      );
      setSelectedPaths(new Set());
      // Re-scan to refresh accurate state
      const refreshed = await window.cleanpc.findDuplicates(targetPath, minSizeKb * 1024);
      onResultChange(refreshed);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Duplicate File Finder"
        subtitle="Exact duplicate detection using file size + partial hash + full SHA-256 verification"
        actions={
          scanning ? (
            <button
              onClick={() => window.cleanpc.cancelDuplicates()}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold text-white bg-rose-500 hover:bg-rose-400 cursor-pointer"
            >
              <Square className="w-4 h-4 fill-current" />
              Cancel Scan
            </button>
          ) : (
            <button
              onClick={handleScan}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold text-white bg-gradient-to-r from-sky-500 to-cyan-500 hover:from-sky-400 hover:to-cyan-400 cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current" />
              Find Duplicates
            </button>
          )
        }
      />

      <GlassCard className="p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 flex-1 min-w-[260px]">
          <button
            onClick={handleBrowse}
            className="inline-flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium glass-panel glass-panel-hover cursor-pointer"
          >
            <FolderOpen className="w-4 h-4 text-sky-400" />
            Browse Folder
          </button>
          <input
            value={targetPath}
            onChange={(e) => setTargetPath(e.target.value)}
            className="flex-1 px-3 py-2 rounded-xl text-xs bg-slate-500/10 border border-[var(--border-glass)] focus:outline-none focus:border-sky-500"
          />
        </div>

        <div className="flex items-center gap-2 text-xs">
          <span className="text-[var(--text-muted)]">Minimum size:</span>
          <select
            value={minSizeKb}
            onChange={(e) => setMinSizeKb(Number(e.target.value))}
            className="px-3 py-2 rounded-xl bg-slate-500/10 border border-[var(--border-glass)] focus:outline-none"
          >
            <option value={100}>100 KB</option>
            <option value={500}>500 KB</option>
            <option value={1024}>1 MB</option>
            <option value={10240}>10 MB</option>
            <option value={51200}>50 MB</option>
          </select>
        </div>
      </GlassCard>

      {scanning && progress && (
        <GlassCard className="p-5">
          <div className="flex items-center justify-between text-sm font-medium">
            <span>{progress.phase}...</span>
            <span>{progress.filesScanned.toLocaleString()} files examined</span>
          </div>
          <p className="text-xs text-[var(--text-muted)] mt-1 truncate">{progress.currentDir}</p>
        </GlassCard>
      )}

      {result && !scanning && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="text-sm">
              Found <strong>{result.groups.length}</strong> duplicate group(s) • Potential savings:{' '}
              <strong className="text-emerald-400">
                {formatBytes(result.totalPotentialSavingsBytes)}
              </strong>
            </div>
            <div className="flex items-center gap-2.5">
              {result.groups.length > 0 && (
                <>
                  <button
                    onClick={selectAllExtraCopies}
                    className="px-3.5 py-2 rounded-xl text-xs font-medium glass-panel glass-panel-hover cursor-pointer"
                  >
                    Select Extra Copies (Keep 1 Each)
                  </button>
                  <button
                    onClick={handleDeleteSelected}
                    disabled={selectedPaths.size === 0 || deleting}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold text-white bg-rose-500 hover:bg-rose-400 disabled:opacity-50 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    {deleting ? 'Moving to Recycle Bin...' : `Move ${selectedPaths.size} to Recycle Bin`}
                  </button>
                </>
              )}
            </div>
          </div>

          {result.groups.length === 0 ? (
            <GlassCard className="p-8 text-center text-sm text-[var(--text-muted)]">
              No exact duplicate files found above {minSizeKb} KB in {result.targetPath}.
            </GlassCard>
          ) : (
            <div className="space-y-4">
              {result.groups.map((group) => (
                <GlassCard key={group.id} className="p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-3 border-b border-[var(--border-glass)]">
                    <div className="flex items-center gap-2">
                      <Copy className="w-4 h-4 text-sky-400" />
                      <span className="font-semibold text-sm">{group.files[0]?.name}</span>
                      <span className="text-xs text-[var(--text-muted)]">
                        • {formatBytes(group.sizeBytes)} each • {group.files.length} copies
                      </span>
                    </div>
                    <span className="text-xs font-medium text-emerald-400">
                      Save up to {formatBytes(group.potentialSavingsBytes)}
                    </span>
                  </div>

                  <div className="space-y-2">
                    {group.files.map((f) => {
                      const checked = selectedPaths.has(f.path);
                      return (
                        <div
                          key={f.path}
                          className={`p-2.5 rounded-xl border flex items-center justify-between gap-3 text-xs ${
                            checked
                              ? 'bg-rose-500/10 border-rose-500/30'
                              : 'bg-slate-500/5 border-[var(--border-glass)]'
                          }`}
                        >
                          <label className="flex items-center gap-3 min-w-0 flex-1 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleFileSelection(group.id, f.path)}
                              className="rounded accent-rose-500"
                            />
                            <div className="min-w-0 flex-1">
                              <div className="truncate font-medium" title={f.path}>
                                {f.path}
                              </div>
                              <div className="text-[11px] text-[var(--text-muted)]">
                                Modified: {formatDateTime(f.modifiedAt)}
                              </div>
                            </div>
                          </label>
                          <div className="flex items-center gap-1 shrink-0">
                            {isImageFile(f.name) && (
                              <button
                                onClick={() => handlePreviewImage(f.name, f.path)}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg hover:bg-sky-500/15 text-sky-400 cursor-pointer"
                                title="Preview Image"
                              >
                                <Eye className="w-3.5 h-3.5" />
                                Preview
                              </button>
                            )}
                            <button
                              onClick={() => window.cleanpc.openInExplorer(f.path)}
                              className="p-1.5 rounded-lg hover:bg-slate-500/15 text-[var(--text-muted)] hover:text-sky-400 cursor-pointer"
                              title="Reveal in Explorer"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </GlassCard>
              ))}
            </div>
          )}
        </>
      )}

      <div className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
        <ShieldAlert className="w-4 h-4 text-sky-400 shrink-0" />
        <span>
          CleanPC never deletes all copies in a group automatically and sends removed duplicates to the Windows Recycle Bin.
        </span>
      </div>

      {previewImg && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <GlassCard className="max-w-2xl w-full p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div className="min-w-0">
                <div className="font-semibold text-sm truncate">{previewImg.name}</div>
                <div className="text-[11px] text-[var(--text-muted)] truncate">{previewImg.path}</div>
              </div>
              <button
                onClick={() => setPreviewImg(null)}
                className="p-1.5 rounded-lg hover:bg-slate-500/15 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="max-h-[65vh] overflow-hidden rounded-xl bg-black/30 flex items-center justify-center p-2">
              <img
                src={previewImg.dataUrl}
                alt={previewImg.name}
                className="max-h-[60vh] max-w-full object-contain rounded-lg"
              />
            </div>
          </GlassCard>
        </div>
      )}
    </div>
  );
};
