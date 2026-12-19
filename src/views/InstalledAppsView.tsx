import React, { useMemo, useState } from 'react';
import {
  AppWindow,
  CheckSquare,
  ExternalLink,
  FolderOpen,
  LayoutGrid,
  List,
  Play,
  RefreshCw,
  Search,
  Shield,
  Trash2,
  X,
} from 'lucide-react';
import { GlassCard, SectionHeader } from '../components/GlassCard';
import type { AppCategory, InstalledApp, StartupEntry } from '../types/cleanpc';
import { formatBytes } from '../utils/format';

interface InstalledAppsViewProps {
  apps: InstalledApp[];
  startupEntries: StartupEntry[];
  loading: boolean;
  onRefresh: () => void;
  onNotify: (msg: string) => void;
}

const CATEGORIES: ('All' | AppCategory)[] = [
  'All',
  'Browsers',
  'Development Tools',
  'Productivity',
  'Media & Entertainment',
  'Utilities',
  'Security Software',
  'System Applications',
  'Other Applications',
];

export const InstalledAppsView: React.FC<InstalledAppsViewProps> = ({
  apps,
  startupEntries,
  loading,
  onRefresh,
  onNotify,
}) => {
  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [category, setCategory] = useState<'All' | AppCategory>('All');
  const [selectedApp, setSelectedApp] = useState<InstalledApp | null>(null);
  const [selectedKeys, setSelectedKeys] = useState<Set<string>>(new Set());
  const [confirmBatchOpen, setConfirmBatchOpen] = useState(false);

  const appKey = (a: InstalledApp) => `${a.id}::${a.registryKey}`;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return apps.filter((a) => {
      if (category !== 'All' && a.category !== category) return false;
      if (q && !a.name.toLowerCase().includes(q) && !a.publisher.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [apps, search, category]);

  const toggleSelect = (a: InstalledApp, e?: React.MouseEvent | React.ChangeEvent) => {
    e?.stopPropagation();
    if (!a.canUninstall) return;
    const k = appKey(a);
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(k)) next.delete(k);
      else next.add(k);
      return next;
    });
  };

  const selectedApps = useMemo(
    () => apps.filter((a) => selectedKeys.has(appKey(a))),
    [apps, selectedKeys]
  );

  const handleUninstall = async (appItem: InstalledApp) => {
    const res = await window.cleanpc.uninstallApp(appItem.uninstallCommand);
    onNotify(`${appItem.name}: ${res.method}`);
  };

  const handleBatchUninstall = async () => {
    setConfirmBatchOpen(false);
    let launched = 0;
    for (const a of selectedApps) {
      await window.cleanpc.uninstallApp(a.uninstallCommand);
      launched++;
    }
    onNotify(`Launched official uninstaller for ${launched} selected application(s).`);
    setSelectedKeys(new Set());
  };

  const getMatchingStartup = (appName: string) => {
    const lower = appName.toLowerCase();
    return startupEntries.filter(
      (s) => lower.includes(s.name.toLowerCase()) || s.name.toLowerCase().includes(lower.split(' ')[0])
    );
  };

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Installed Application Gallery"
        subtitle="Visual Windows application inventory with extracted icons, multi-select uninstall, and safe preview"
        actions={
          <>
            {selectedApps.length > 0 && (
              <>
                <button
                  onClick={() => setSelectedKeys(new Set())}
                  className="px-3 py-2 rounded-xl text-xs font-medium glass-panel glass-panel-hover cursor-pointer"
                >
                  Clear ({selectedApps.length})
                </button>
                <button
                  onClick={() => setConfirmBatchOpen(true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold text-white bg-rose-500 hover:bg-rose-400 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Uninstall Selected ({selectedApps.length})
                </button>
              </>
            )}
            <div className="flex items-center rounded-xl glass-panel p-1">
              <button
                onClick={() => setViewMode('grid')}
                className={`p-1.5 rounded-lg cursor-pointer ${viewMode === 'grid' ? 'bg-sky-500/20 text-sky-400' : 'text-[var(--text-muted)]'}`}
                title="Grid View"
              >
                <LayoutGrid className="w-4 h-4" />
              </button>
              <button
                onClick={() => setViewMode('list')}
                className={`p-1.5 rounded-lg cursor-pointer ${viewMode === 'list' ? 'bg-sky-500/20 text-sky-400' : 'text-[var(--text-muted)]'}`}
                title="List View"
              >
                <List className="w-4 h-4" />
              </button>
            </div>
            <button
              onClick={() => window.cleanpc.openWindowsSettings('ms-settings:appsfeatures')}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-medium glass-panel glass-panel-hover cursor-pointer"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              Apps &amp; Features
            </button>
            <button
              onClick={onRefresh}
              disabled={loading}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold text-white bg-gradient-to-r from-sky-500 to-cyan-500 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </>
        }
      />

      {/* Search & Category Filters */}
      <GlassCard className="p-4 space-y-3">
        <div className="relative">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search installed applications or publishers..."
            className="w-full pl-9 pr-3 py-2 rounded-xl text-xs bg-slate-500/10 border border-[var(--border-glass)] focus:outline-none focus:border-sky-500"
          />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            {CATEGORIES.map((c) => (
              <button
                key={c}
                onClick={() => setCategory(c)}
                className={`px-3 py-1 rounded-full text-[11px] font-medium border transition cursor-pointer ${
                  category === c
                    ? 'bg-sky-500/15 border-sky-500/40 text-sky-400'
                    : 'glass-panel glass-panel-hover text-[var(--text-muted)]'
                }`}
              >
                {c}
              </button>
            ))}
          </div>
          <span className="text-[11px] text-[var(--text-muted)] flex items-center gap-1">
            <CheckSquare className="w-3.5 h-3.5" /> Tick checkboxes to multi-select for uninstall
          </span>
        </div>
      </GlassCard>

      {/* Grid or List View */}
      {viewMode === 'grid' ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {filtered.map((appItem) => {
            const checked = selectedKeys.has(appKey(appItem));
            return (
              <GlassCard
                key={appKey(appItem)}
                hover
                className={`p-4 flex flex-col justify-between relative ${
                  checked ? 'border-rose-500/50 bg-rose-500/5' : ''
                }`}
              >
                {appItem.canUninstall && (
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={(e) => toggleSelect(appItem, e)}
                    title="Select for uninstall"
                    className="absolute top-3.5 right-3.5 w-4 h-4 accent-rose-500 cursor-pointer z-10"
                  />
                )}
                <button
                  onClick={() => setSelectedApp(appItem)}
                  className="text-left w-full space-y-3 cursor-pointer pr-6"
                >
                  <div className="flex items-start gap-3">
                    <div className="w-11 h-11 rounded-xl bg-slate-500/10 border border-[var(--border-glass)] flex items-center justify-center shrink-0 overflow-hidden">
                      {appItem.iconDataUrl ? (
                        <img src={appItem.iconDataUrl} alt="" className="w-8 h-8 object-contain" />
                      ) : (
                        <AppWindow className="w-6 h-6 text-sky-400" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="font-semibold text-sm truncate" title={appItem.name}>
                        {appItem.name}
                      </div>
                      <div className="text-xs text-[var(--text-muted)] truncate">{appItem.publisher}</div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)] pt-2 border-t border-[var(--border-glass)]">
                    <span>{appItem.category}</span>
                    <span className="font-medium text-[var(--text-secondary)]">
                      {appItem.sizeBytes ? formatBytes(appItem.sizeBytes) : `v${appItem.version}`}
                    </span>
                  </div>
                </button>
              </GlassCard>
            );
          })}
        </div>
      ) : (
        <GlassCard className="overflow-hidden">
          <div className="overflow-x-auto max-h-[520px] overflow-y-auto">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 bg-[var(--bg-sidebar)] backdrop-blur-md border-b border-[var(--border-glass)] text-[var(--text-muted)]">
                <tr>
                  <th className="py-3 px-3 w-8"></th>
                  <th className="py-3 px-4 font-medium">Application</th>
                  <th className="py-3 px-4 font-medium">Category</th>
                  <th className="py-3 px-4 font-medium">Version</th>
                  <th className="py-3 px-4 font-medium">Size</th>
                  <th className="py-3 px-4 font-medium text-right">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-glass)]">
                {filtered.map((appItem) => {
                  const checked = selectedKeys.has(appKey(appItem));
                  return (
                    <tr
                      key={appKey(appItem)}
                      onClick={() => setSelectedApp(appItem)}
                      className={`hover:bg-slate-500/5 cursor-pointer ${checked ? 'bg-rose-500/5' : ''}`}
                    >
                      <td className="py-2.5 px-3" onClick={(e) => e.stopPropagation()}>
                        {appItem.canUninstall && (
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) => toggleSelect(appItem, e)}
                            className="accent-rose-500 cursor-pointer"
                          />
                        )}
                      </td>
                      <td className="py-2.5 px-4 flex items-center gap-2.5">
                        {appItem.iconDataUrl ? (
                          <img src={appItem.iconDataUrl} alt="" className="w-5 h-5 object-contain" />
                        ) : (
                          <AppWindow className="w-4 h-4 text-sky-400" />
                        )}
                        <div>
                          <div className="font-medium text-sm">{appItem.name}</div>
                          <div className="text-[11px] text-[var(--text-muted)]">{appItem.publisher}</div>
                        </div>
                      </td>
                      <td className="py-2.5 px-4 text-[var(--text-muted)]">{appItem.category}</td>
                      <td className="py-2.5 px-4 text-[var(--text-muted)]">{appItem.version}</td>
                      <td className="py-2.5 px-4 font-medium">
                        {appItem.sizeBytes ? formatBytes(appItem.sizeBytes) : '—'}
                      </td>
                      <td className="py-2.5 px-4 text-right text-sky-400">Preview →</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </GlassCard>
      )}

      {/* Multi-Select Uninstall Confirmation Modal */}
      {confirmBatchOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <GlassCard className="w-full max-w-md p-6 space-y-4">
            <h3 className="text-lg font-bold text-rose-400">Confirm Multi-App Uninstall</h3>
            <p className="text-xs text-[var(--text-secondary)]">
              CleanPC will launch the official Windows uninstaller for each of the{' '}
              <strong>{selectedApps.length}</strong> selected application(s):
            </p>
            <ul className="text-xs text-[var(--text-muted)] list-disc pl-5 max-h-44 overflow-y-auto space-y-1">
              {selectedApps.map((a) => (
                <li key={appKey(a)}>{a.name}</li>
              ))}
            </ul>
            <div className="flex justify-end gap-2 pt-2">
              <button
                onClick={() => setConfirmBatchOpen(false)}
                className="px-4 py-2 rounded-xl text-xs glass-panel cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={handleBatchUninstall}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-white bg-rose-500 hover:bg-rose-400 cursor-pointer"
              >
                Launch Uninstallers
              </button>
            </div>
          </GlassCard>
        </div>
      )}

      {/* Detail Preview Panel */}
      {selectedApp && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <GlassCard className="w-full max-w-lg p-6 space-y-5">
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-4">
                <div className="w-16 h-16 rounded-2xl bg-slate-500/10 border border-[var(--border-glass)] flex items-center justify-center overflow-hidden">
                  {selectedApp.iconDataUrl ? (
                    <img src={selectedApp.iconDataUrl} alt="" className="w-12 h-12 object-contain" />
                  ) : (
                    <AppWindow className="w-8 h-8 text-sky-400" />
                  )}
                </div>
                <div>
                  <h3 className="text-lg font-bold">{selectedApp.name}</h3>
                  <p className="text-xs text-[var(--text-muted)]">{selectedApp.publisher}</p>
                  <span className="inline-block mt-1 px-2.5 py-0.5 rounded-full text-[11px] bg-sky-500/15 text-sky-400 border border-sky-500/30">
                    {selectedApp.category}
                  </span>
                </div>
              </div>
              <button
                onClick={() => setSelectedApp(null)}
                className="p-1.5 rounded-lg hover:bg-slate-500/15 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-slate-500/5 border border-[var(--border-glass)]">
                <span className="text-[var(--text-muted)] block">Version</span>
                <span className="font-semibold">{selectedApp.version}</span>
              </div>
              <div className="p-3 rounded-xl bg-slate-500/5 border border-[var(--border-glass)]">
                <span className="text-[var(--text-muted)] block">Installed Size</span>
                <span className="font-semibold">
                  {selectedApp.sizeBytes ? formatBytes(selectedApp.sizeBytes) : 'Not reported'}
                </span>
              </div>
              <div className="p-3 rounded-xl bg-slate-500/5 border border-[var(--border-glass)] col-span-2">
                <span className="text-[var(--text-muted)] block">Install / Executable Path</span>
                <span className="font-mono text-[11px] break-all">
                  {selectedApp.executablePath || selectedApp.installLocation || 'Not exposed in Registry'}
                </span>
              </div>
              <div className="p-3 rounded-xl bg-slate-500/5 border border-[var(--border-glass)] col-span-2">
                <span className="text-[var(--text-muted)] block">Related Startup Entries</span>
                <span className="font-medium">
                  {getMatchingStartup(selectedApp.name).length > 0
                    ? getMatchingStartup(selectedApp.name).map((s) => `${s.name} (${s.enabled ? 'Enabled' : 'Disabled'})`).join(', ')
                    : 'None detected'}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2 border-t border-[var(--border-glass)]">
              {selectedApp.executablePath && (
                <button
                  onClick={() => window.cleanpc.launchPath(selectedApp.executablePath!)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium glass-panel glass-panel-hover cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5 text-emerald-400" />
                  Open App
                </button>
              )}
              {(selectedApp.executablePath || selectedApp.installLocation) && (
                <button
                  onClick={() =>
                    window.cleanpc.openInExplorer(
                      (selectedApp.executablePath || selectedApp.installLocation)!
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium glass-panel glass-panel-hover cursor-pointer"
                >
                  <FolderOpen className="w-3.5 h-3.5 text-sky-400" />
                  Open Location
                </button>
              )}
              {selectedApp.canUninstall ? (
                <button
                  onClick={() => handleUninstall(selectedApp)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold text-white bg-rose-500 hover:bg-rose-400 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Official Uninstall
                </button>
              ) : (
                <span className="inline-flex items-center gap-1 text-xs text-[var(--text-muted)]">
                  <Shield className="w-3.5 h-3.5" /> Protected Component
                </span>
              )}
            </div>
          </GlassCard>
        </div>
      )}
    </div>
  );
};
