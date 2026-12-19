import React, { useMemo, useState } from 'react';
import { ExternalLink, FileArchive, FolderOpen, Play, Square, Trash2 } from 'lucide-react';
import { GlassCard, SectionHeader } from '../components/GlassCard';
import type { LargeFileScanResult } from '../types/cleanpc';
import { formatBytes } from '../utils/format';

interface LargeFilesViewProps {
  onNotify: (msg: string) => void;
}

export const LargeFilesView: React.FC<LargeFilesViewProps> = ({ onNotify }) => {
  const [targetPath, setTargetPath] = useState('C:\\Users');
  const [minSizeMb, setMinSizeMb] = useState(500);
  const [minAgeDays, setMinAgeDays] = useState(0);
  const [categoryFilter, setCategoryFilter] = useState<string>('All');
  const [scanning, setScanning] = useState(false);
  const [result, setResult] = useState<LargeFileScanResult | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());

  const handleBrowse = async () => {
    const p = await window.cleanpc.selectFolder();
    if (p) setTargetPath(p);
  };

  const handleScan = async () => {
    setScanning(true);
    setSelected(new Set());
    try {
      const res = await window.cleanpc.findLargeFiles(
        targetPath,
        minSizeMb * 1024 * 1024,
        minAgeDays
      );
      setResult(res);
    } finally {
      setScanning(false);
    }
  };

  const filteredFiles = useMemo(() => {
    if (!result) return [];
    if (categoryFilter === 'All') return result.files;
    return result.files.filter((f) => f.category === categoryFilter);
  }, [result, categoryFilter]);

  const toggleSelect = (p: string) => {
    const next = new Set(selected);
    if (next.has(p)) next.delete(p);
    else next.add(p);
    setSelected(next);
  };

  const handleDeleteSelected = async () => {
    if (selected.size === 0) return;
    const res = await window.cleanpc.deleteFilesToRecycleBin(Array.from(selected));
    onNotify(
      `Moved ${res.deleted} file(s) to Recycle Bin (${formatBytes(res.recoveredBytes)} recovered).`
    );
    setSelected(new Set());
    await handleScan();
  };

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Large & Old File Finder"
        subtitle="Locate large videos, archives, installers, and old files — review before deleting"
        actions={
          scanning ? (
            <button
              onClick={() => window.cleanpc.cancelLargeFiles()}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold text-white bg-rose-500 cursor-pointer"
            >
              <Square className="w-4 h-4 fill-current" />
              Cancel
            </button>
          ) : (
            <button
              onClick={handleScan}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold text-white bg-gradient-to-r from-sky-500 to-cyan-500 cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current" />
              Scan Large Files
            </button>
          )
        }
      />

      <GlassCard className="p-4 flex flex-wrap items-center gap-3">
        <button
          onClick={handleBrowse}
          className="inline-flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium glass-panel glass-panel-hover cursor-pointer"
        >
          <FolderOpen className="w-4 h-4 text-sky-400" />
          Browse
        </button>
        <input
          value={targetPath}
          onChange={(e) => setTargetPath(e.target.value)}
          className="flex-1 min-w-[200px] px-3 py-2 rounded-xl text-xs bg-slate-500/10 border border-[var(--border-glass)] focus:outline-none"
        />
        <select
          value={minSizeMb}
          onChange={(e) => setMinSizeMb(Number(e.target.value))}
          className="px-3 py-2 rounded-xl text-xs bg-slate-500/10 border border-[var(--border-glass)]"
        >
          <option value={500}>&gt;= 500 MB</option>
          <option value={1024}>&gt;= 1 GB</option>
          <option value={5120}>&gt;= 5 GB</option>
        </select>
        <select
          value={minAgeDays}
          onChange={(e) => setMinAgeDays(Number(e.target.value))}
          className="px-3 py-2 rounded-xl text-xs bg-slate-500/10 border border-[var(--border-glass)]"
        >
          <option value={0}>Any age</option>
          <option value={90}>Older than 90 days</option>
          <option value={180}>Older than 180 days</option>
          <option value={365}>Older than 1 year</option>
        </select>
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="px-3 py-2 rounded-xl text-xs bg-slate-500/10 border border-[var(--border-glass)]"
        >
          <option value="All">All Types</option>
          <option value="Video">Videos</option>
          <option value="Archive">Archives</option>
          <option value="Installer">Installers</option>
          <option value="Disk Image">Disk Images</option>
          <option value="Download">Downloads</option>
          <option value="Other">Other</option>
        </select>
      </GlassCard>

      {result && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="text-sm">
            Found <strong>{filteredFiles.length}</strong> file(s) totaling{' '}
            <strong>{formatBytes(filteredFiles.reduce((a, b) => a + b.sizeBytes, 0))}</strong>
          </div>
          {selected.size > 0 && (
            <button
              onClick={handleDeleteSelected}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold text-white bg-rose-500 hover:bg-rose-400 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Move {selected.size} Selected to Recycle Bin
            </button>
          )}
        </div>
      )}

      <GlassCard className="divide-y divide-[var(--border-glass)] max-h-[500px] overflow-y-auto">
        {!result ? (
          <div className="p-8 text-center text-sm text-[var(--text-muted)]">
            {scanning ? 'Scanning for large files...' : 'Click Scan Large Files to inspect large items.'}
          </div>
        ) : filteredFiles.length === 0 ? (
          <div className="p-8 text-center text-sm text-[var(--text-muted)]">
            No files matched your size/age filters.
          </div>
        ) : (
          filteredFiles.map((f) => (
            <div key={f.path} className="p-3.5 flex items-center justify-between gap-3 text-xs">
              <label className="flex items-center gap-3 min-w-0 flex-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={selected.has(f.path)}
                  onChange={() => toggleSelect(f.path)}
                  className="rounded accent-rose-500"
                />
                <FileArchive className="w-4 h-4 text-sky-400 shrink-0" />
                <div className="min-w-0 flex-1">
                  <div className="font-medium text-sm truncate">{f.name}</div>
                  <div className="text-[var(--text-muted)] truncate" title={f.path}>
                    {f.directory} • {f.category} • {f.ageDays} days old
                  </div>
                </div>
              </label>
              <div className="flex items-center gap-3 shrink-0">
                <span className="font-semibold text-sm">{formatBytes(f.sizeBytes)}</span>
                <button
                  onClick={() => window.cleanpc.openInExplorer(f.path)}
                  className="p-1.5 rounded-lg hover:bg-slate-500/15 text-[var(--text-muted)] hover:text-sky-400 cursor-pointer"
                  title="Open in Explorer"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))
        )}
      </GlassCard>
    </div>
  );
};
