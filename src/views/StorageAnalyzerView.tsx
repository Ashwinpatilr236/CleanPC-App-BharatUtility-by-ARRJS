import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ExternalLink,
  File,
  Folder,
  FolderOpen,
  HardDrive,
  Search,
} from 'lucide-react';
import { GlassCard, SectionHeader } from '../components/GlassCard';
import type { DriveInfo, StorageAnalysisResult } from '../types/cleanpc';
import { formatBytes } from '../utils/format';

interface StorageAnalyzerViewProps {
  drives: DriveInfo[];
}

export const StorageAnalyzerView: React.FC<StorageAnalyzerViewProps> = ({ drives }) => {
  const [selectedPath, setSelectedPath] = useState<string>('C:\\');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<StorageAnalysisResult | null>(null);
  const [search, setSearch] = useState('');
  const [minSizeMb, setMinSizeMb] = useState<number>(0);
  const [sortBy, setSortBy] = useState<'size' | 'name'>('size');
  const [historyStack, setHistoryStack] = useState<string[]>([]);

  const runAnalysis = async (target: string, pushHistory = false) => {
    if (pushHistory && result?.targetPath && result.targetPath !== target) {
      setHistoryStack((prev) => [...prev, result.targetPath]);
    }
    setSelectedPath(target);
    setLoading(true);
    try {
      const res = await window.cleanpc.analyzeStorage(target);
      setResult(res);
    } finally {
      setLoading(false);
    }
  };

  const handleBrowse = async () => {
    const picked = await window.cleanpc.selectFolder();
    if (picked) {
      await runAnalysis(picked, true);
    }
  };

  const handleBack = async () => {
    if (historyStack.length === 0) return;
    const prev = historyStack[historyStack.length - 1];
    setHistoryStack((s) => s.slice(0, -1));
    await runAnalysis(prev, false);
  };

  const filteredEntries = useMemo(() => {
    if (!result) return [];
    const minBytes = minSizeMb * 1024 * 1024;
    const q = search.trim().toLowerCase();
    return result.entries
      .filter((e) => e.sizeBytes >= minBytes && (!q || e.name.toLowerCase().includes(q)))
      .sort((a, b) => (sortBy === 'size' ? b.sizeBytes - a.sizeBytes : a.name.localeCompare(b.name)));
  }, [result, search, minSizeMb, sortBy]);

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Advanced Storage Analyzer"
        subtitle="Read-only drive & folder size analysis — inspect what consumes your storage"
        actions={
          <>
            <button
              onClick={handleBrowse}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-sm font-medium glass-panel glass-panel-hover cursor-pointer"
            >
              <FolderOpen className="w-4 h-4 text-sky-400" />
              Choose Folder
            </button>
            <button
              onClick={() => runAnalysis(selectedPath, false)}
              disabled={loading}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold text-white bg-gradient-to-r from-sky-500 to-cyan-500 hover:from-sky-400 hover:to-cyan-400 transition disabled:opacity-60 cursor-pointer"
            >
              {loading ? 'Analyzing...' : 'Analyze Now'}
            </button>
          </>
        }
      />

      {/* Drive Quick Selectors */}
      <div className="flex flex-wrap items-center gap-2.5">
        {drives.map((d) => (
          <button
            key={d.letter}
            onClick={() => {
              setHistoryStack([]);
              runAnalysis(`${d.letter}\\`, false);
            }}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-medium border transition cursor-pointer ${
              selectedPath.toUpperCase().startsWith(d.letter.toUpperCase())
                ? 'bg-sky-500/15 border-sky-500/40 text-sky-400'
                : 'glass-panel glass-panel-hover'
            }`}
          >
            <HardDrive className="w-3.5 h-3.5" />
            <span>
              {d.letter} ({formatBytes(d.usedBytes)} / {formatBytes(d.totalBytes)})
            </span>
          </button>
        ))}
      </div>

      {/* Controls & Search */}
      <GlassCard className="p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          {historyStack.length > 0 && (
            <button
              onClick={handleBack}
              className="p-2 rounded-lg glass-panel glass-panel-hover cursor-pointer"
              title="Back to parent folder"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
          )}
          <span className="text-sm font-medium truncate max-w-md" title={result?.targetPath || selectedPath}>
            {result?.targetPath || selectedPath}
          </span>
          <button
            onClick={() => window.cleanpc.openInExplorer(result?.targetPath || selectedPath)}
            className="inline-flex items-center gap-1 text-xs text-sky-400 hover:underline ml-2 cursor-pointer"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            Open in Explorer
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter items..."
              className="pl-8 pr-3 py-1.5 rounded-xl text-xs bg-slate-500/10 border border-[var(--border-glass)] focus:outline-none focus:border-sky-500"
            />
          </div>
          <select
            value={minSizeMb}
            onChange={(e) => setMinSizeMb(Number(e.target.value))}
            className="px-3 py-1.5 rounded-xl text-xs bg-slate-500/10 border border-[var(--border-glass)] focus:outline-none"
          >
            <option value={0}>All sizes</option>
            <option value={10}>&gt;= 10 MB</option>
            <option value={100}>&gt;= 100 MB</option>
            <option value={500}>&gt;= 500 MB</option>
            <option value={1024}>&gt;= 1 GB</option>
          </select>
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'size' | 'name')}
            className="px-3 py-1.5 rounded-xl text-xs bg-slate-500/10 border border-[var(--border-glass)] focus:outline-none"
          >
            <option value="size">Sort by Size</option>
            <option value="name">Sort by Name</option>
          </select>
        </div>
      </GlassCard>

      {!result && !loading && (
        <GlassCard className="p-10 text-center text-sm text-[var(--text-muted)]">
          Select a drive or folder above and click <strong>Analyze Now</strong> to inspect folder sizes and file-type distribution.
        </GlassCard>
      )}

      {loading && (
        <GlassCard className="p-10 text-center text-sm text-[var(--text-muted)]">
          Analyzing directory tree safely (read-only)... Large drives may take a few seconds.
        </GlassCard>
      )}

      {result && !loading && (
        <>
          {/* Visual Proportional Treemap */}
          <GlassCard className="p-5">
            <h2 className="font-semibold text-sm mb-3">Visual Storage Map (Top Folders &amp; Items)</h2>
            <div className="flex flex-wrap gap-1.5 min-h-[76px]">
              {result.entries.slice(0, 12).map((item, idx) => {
                const flexGrow = Math.max(4, Math.round(item.percentOfParent));
                const colors = [
                  'bg-sky-500/20 border-sky-500/40',
                  'bg-cyan-500/20 border-cyan-500/40',
                  'bg-indigo-500/20 border-indigo-500/40',
                  'bg-emerald-500/20 border-emerald-500/40',
                  'bg-amber-500/20 border-amber-500/40',
                ];
                return (
                  <button
                    key={item.path}
                    onClick={() => item.isDirectory && runAnalysis(item.path, true)}
                    style={{ flexGrow }}
                    className={`min-w-[110px] p-2.5 rounded-xl border text-left transition hover:brightness-125 cursor-pointer ${colors[idx % colors.length]}`}
                    title={`${item.path} (${formatBytes(item.sizeBytes)})`}
                  >
                    <div className="font-medium text-xs truncate">{item.name}</div>
                    <div className="text-[11px] text-[var(--text-muted)]">
                      {formatBytes(item.sizeBytes)} ({item.percentOfParent}%)
                    </div>
                  </button>
                );
              })}
            </div>
          </GlassCard>

          <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
          {/* Folder & File Breakdown */}
          <GlassCard className="p-5 xl:col-span-2">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-semibold text-base">
                Folder &amp; Item Breakdown ({formatBytes(result.totalBytes)})
              </h2>
              {result.accessDeniedCount > 0 && (
                <span className="text-xs text-[var(--text-muted)]">
                  {result.accessDeniedCount} protected system item(s) skipped
                </span>
              )}
            </div>

            <div className="space-y-2 max-h-[460px] overflow-y-auto pr-1">
              {filteredEntries.map((item) => {
                const isHeavy = item.percentOfParent >= 20;
                return (
                  <div
                    key={item.path}
                    className={`p-3 rounded-xl border transition flex items-center justify-between gap-3 ${
                      isHeavy
                        ? 'bg-amber-500/5 border-amber-500/25'
                        : 'bg-slate-500/5 border-[var(--border-glass)]'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      {item.isDirectory ? (
                        <Folder className={`w-4 h-4 shrink-0 ${isHeavy ? 'text-amber-400' : 'text-sky-400'}`} />
                      ) : (
                        <File className="w-4 h-4 shrink-0 text-[var(--text-muted)]" />
                      )}
                      <div className="min-w-0 flex-1">
                        {item.isDirectory ? (
                          <button
                            onClick={() => runAnalysis(item.path, true)}
                            className="font-medium text-sm hover:text-sky-400 truncate block text-left cursor-pointer"
                            title={`Drill into ${item.path}`}
                          >
                            {item.name}
                          </button>
                        ) : (
                          <span className="font-medium text-sm truncate block">{item.name}</span>
                        )}
                        <div className="flex items-center gap-2 mt-1">
                          <div className="h-1.5 w-32 rounded-full bg-slate-500/15 overflow-hidden">
                            <div
                              className={`h-full rounded-full ${isHeavy ? 'bg-amber-400' : 'bg-sky-400'}`}
                              style={{ width: `${Math.min(100, item.percentOfParent)}%` }}
                            />
                          </div>
                          <span className="text-[11px] text-[var(--text-muted)]">
                            {item.percentOfParent}% • {item.fileCount.toLocaleString()} file(s)
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <span className="font-semibold text-sm">{formatBytes(item.sizeBytes)}</span>
                      <button
                        onClick={() => window.cleanpc.openInExplorer(item.path)}
                        className="p-1.5 rounded-lg hover:bg-slate-500/15 text-[var(--text-muted)] hover:text-sky-400 cursor-pointer"
                        title="Open in Windows Explorer"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </GlassCard>

          {/* Right Column: File Types + Largest Files */}
          <div className="space-y-5">
            <GlassCard className="p-5">
              <h3 className="font-semibold text-base mb-3">File-Type Breakdown</h3>
              <div className="space-y-3">
                {result.fileTypes.slice(0, 7).map((ft) => (
                  <div key={ft.category}>
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="font-medium">{ft.category}</span>
                      <span className="text-[var(--text-muted)]">
                        {formatBytes(ft.sizeBytes)} ({ft.percent}%)
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-500/15 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-sky-500 to-cyan-400"
                        style={{ width: `${Math.min(100, ft.percent)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </GlassCard>

            <GlassCard className="p-5">
              <h3 className="font-semibold text-base mb-3">Largest Files</h3>
              <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                {result.largestFiles.slice(0, 10).map((f) => (
                  <div
                    key={f.path}
                    className="flex items-center justify-between gap-2 text-xs p-2 rounded-lg bg-slate-500/5 border border-[var(--border-glass)]"
                  >
                    <span className="truncate" title={f.path}>
                      {f.name}
                    </span>
                    <span className="font-semibold shrink-0">{formatBytes(f.sizeBytes)}</span>
                  </div>
                ))}
              </div>
            </GlassCard>
          </div>
        </div>
        </>
      )}
    </div>
  );
};
