import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AppWindow,
  Bell,
  BookOpen,
  Copy,
  Cpu,
  Download,
  FileText,
  FolderSearch,
  Gauge,
  HardDrive,
  LayoutDashboard,
  Lock,
  Monitor,
  Moon,
  Power,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  Sun,
} from 'lucide-react';
import type {
  AppNotification,
  AppSettings,
  CleanupExecutionResult,
  DiagnosticCheckResult,
  DuplicateScanResult,
  HealthSeverity,
  InstalledApp,
  NavSection,
  ScanProgress,
  SmartScanResult,
  StartupEntry,
  SystemOverview,
  ThemeMode,
  WindowsUpdateStatus,
} from './types/cleanpc';
import { formatBytes } from './utils/format';
import { buildSmartRecommendations } from './utils/recommendations';
import { CleanupCenterView } from './views/CleanupCenterView';
import { CustomTasksView } from './views/CustomTasksView';
import { DashboardView } from './views/DashboardView';
import { DiskHealthView, StorageRepairView } from './views/DiskHealthAndRepairView';
import { DuplicateFinderView } from './views/DuplicateFinderView';
import {
  BsodAnalyzerView,
  EventViewerView,
  ScheduledScansView,
} from './views/EventsAndRestoreView';
import { HardwareMonitorView } from './views/HardwareMonitorView';
import { HealthDiagnosticsView } from './views/HealthDiagnosticsView';
import { InstalledAppsView } from './views/InstalledAppsView';
import { LargeFilesView } from './views/LargeFilesView';
import { PcInfoView } from './views/PcInfoView';
import {
  DriverUpdatesView,
  ProcessManagerView,
  ServicesManagerView,
} from './views/ProcessesAndServicesView';
import { ProductDocsView } from './views/ProductDocsView';
import { ReportsView, SettingsView } from './views/ReportsAndSettingsView';
import { ScannerView } from './views/ScannerView';
import {
  PrivacyCheckerView,
  SecuritySuiteView,
  WindowsChangesView,
} from './views/SecuritySuiteView';
import { StartupManagerView } from './views/StartupManagerView';
import { StorageAnalyzerView } from './views/StorageAnalyzerView';
import { WindowsUpdateView } from './views/WindowsUpdateView';

const NAV_GROUPS: {
  group: string;
  items: { id: NavSection; label: string; icon: React.ReactNode }[];
}[] = [
  {
    group: 'DASHBOARD',
    items: [{ id: 'dashboard', label: 'Overview', icon: <LayoutDashboard className="w-4 h-4" /> }],
  },
  {
    group: 'CLEANUP & STORAGE',
    items: [
      { id: 'scanner', label: 'Smart Scan & Cleanup', icon: <FolderSearch className="w-4 h-4" /> },
      { id: 'analyzer', label: 'Storage Analyzer', icon: <HardDrive className="w-4 h-4" /> },
      { id: 'duplicates', label: 'Duplicate Finder', icon: <Copy className="w-4 h-4" /> },
      { id: 'large-files', label: 'Large & Old Files', icon: <HardDrive className="w-4 h-4" /> },
    ],
  },
  {
    group: 'PC MANAGEMENT',
    items: [
      { id: 'pc-info', label: 'PC Information', icon: <Cpu className="w-4 h-4" /> },
      { id: 'hardware-monitor', label: 'Hardware Monitor', icon: <Gauge className="w-4 h-4" /> },
      { id: 'apps', label: 'Installed Apps', icon: <AppWindow className="w-4 h-4" /> },
      { id: 'startup', label: 'Startup & Tasks', icon: <Power className="w-4 h-4" /> },
      { id: 'processes', label: 'Processes & Services', icon: <Activity className="w-4 h-4" /> },
    ],
  },
  {
    group: 'HEALTH & UPDATES',
    items: [
      { id: 'health', label: 'PC Health & Repair', icon: <Activity className="w-4 h-4" /> },
      { id: 'updates', label: 'Updates & Drivers', icon: <Download className="w-4 h-4" /> },
      { id: 'event-viewer', label: 'Logs & BSOD', icon: <FileText className="w-4 h-4" /> },
    ],
  },
  {
    group: 'SECURITY & PRIVACY',
    items: [
      { id: 'security-overview', label: 'Security Center', icon: <ShieldCheck className="w-4 h-4" /> },
      { id: 'privacy-checker', label: 'Privacy & Changes', icon: <Lock className="w-4 h-4" /> },
    ],
  },
  {
    group: 'REPORTS & SETTINGS',
    items: [
      { id: 'reports', label: 'Reports & History', icon: <FileText className="w-4 h-4" /> },
      { id: 'settings', label: 'Settings', icon: <Settings className="w-4 h-4" /> },
      { id: 'product-docs', label: 'About & Docs', icon: <BookOpen className="w-4 h-4" /> },
    ],
  },
];

const ALL_SEARCHABLE = NAV_GROUPS.flatMap((g) => g.items);

const SubTabs: React.FC<{
  tabs: { id: string; label: string }[];
  active: string;
  onChange: (id: string) => void;
}> = ({ tabs, active, onChange }) => (
  <div className="flex flex-wrap gap-2 mb-5">
    {tabs.map((t) => (
      <button
        key={t.id}
        onClick={() => onChange(t.id)}
        className={`px-4 py-1.5 rounded-xl text-xs font-medium border transition cursor-pointer ${
          active === t.id
            ? 'bg-sky-500/15 border-sky-500/40 text-sky-400'
            : 'glass-panel glass-panel-hover text-[var(--text-muted)]'
        }`}
      >
        {t.label}
      </button>
    ))}
  </div>
);

export function App() {
  const [activeTab, setActiveTab] = useState<NavSection>('dashboard');
  const [cleanSubTab, setCleanSubTab] = useState<'scanner' | 'cleanup'>('scanner');
  const [startupSubTab, setStartupSubTab] = useState<'startup' | 'custom'>('startup');
  const [procSubTab, setProcSubTab] = useState<'processes' | 'services'>('processes');
  const [healthSubTab, setHealthSubTab] = useState<'diagnostics' | 'repair'>('diagnostics');
  const [updatesSubTab, setUpdatesSubTab] = useState<'windows' | 'drivers'>('windows');
  const [logsSubTab, setLogsSubTab] = useState<'events' | 'bsod'>('events');
  const [secSubTab, setSecSubTab] = useState<'overview' | 'defender' | 'firewall' | 'incidents'>('overview');
  const [privSubTab, setPrivSubTab] = useState<'privacy' | 'changes'>('privacy');

  const [quickSearch, setQuickSearch] = useState('');
  const [version, setVersion] = useState('1.0.0');
  const [settings, setSettings] = useState<AppSettings>({
    theme: 'system',
    autoScanOnLaunch: false,
    lowSpaceThresholdPercent: 85,
    preferRecycleBin: true,
    notificationsEnabled: true,
    scanExclusions: [],
    githubRepo: 'Ashwinpatilr236/CleanPC-App-BharatUtility-by-ARRJS',
  });

  const [overview, setOverview] = useState<SystemOverview | null>(null);
  const [lastScanTime, setLastScanTime] = useState<string | null>(null);
  const [scanProgress, setScanProgress] = useState<ScanProgress>({
    scanId: '',
    status: 'idle',
    currentLocation: '',
    filesExamined: 0,
    totalBytesExamined: 0,
    recoverableBytes: 0,
    percentComplete: 0,
  });
  const [scanResult, setScanResult] = useState<SmartScanResult | null>(null);
  const [duplicateResult, setDuplicateResult] = useState<DuplicateScanResult | null>(null);
  const [dupScanning, setDupScanning] = useState(false);

  const [apps, setApps] = useState<InstalledApp[]>([]);
  const [appsLoading, setAppsLoading] = useState(false);

  const [startup, setStartup] = useState<StartupEntry[]>([]);
  const [startupLoading, setStartupLoading] = useState(false);

  const [diagnostics, setDiagnostics] = useState<DiagnosticCheckResult[]>([]);
  const [diagRunning, setDiagRunning] = useState(false);

  const [updateStatus, setUpdateStatus] = useState<WindowsUpdateStatus | null>(null);
  const [updatesLoading, setUpdatesLoading] = useState(false);

  const [history, setHistory] = useState<CleanupExecutionResult[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [notifOpen, setNotifOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 4500);
  }, []);

  const isScanActive = scanProgress.status === 'scanning' || dupScanning;
  const activeOpLabel =
    scanProgress.status === 'scanning'
      ? `Smart Scan (${scanProgress.percentComplete}%)`
      : dupScanning
      ? 'Duplicate Scan'
      : diagRunning
      ? 'Running Diagnostics'
      : appsLoading
      ? 'Loading Apps'
      : updatesLoading
      ? 'Checking Updates'
      : null;

  const navigateSafe = useCallback(
    (target: NavSection) => {
      if (isScanActive && target !== activeTab) {
        showToast('Smart Scan is in progress — please wait or cancel the scan before switching tabs.');
        return;
      }
      if (target === 'cleanup') {
        setCleanSubTab('cleanup');
        setActiveTab('scanner');
        return;
      }
      if (target === 'scanner') {
        setCleanSubTab('scanner');
      }
      setActiveTab(target);
    },
    [isScanActive, activeTab, showToast]
  );

  const pushNotification = useCallback(
    (severity: HealthSeverity, title: string, message: string) => {
      setNotifications((prev) => [
        {
          id: `n_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          severity,
          title,
          message,
          timestamp: new Date().toISOString(),
          read: false,
        },
        ...prev.slice(0, 24),
      ]);
    },
    []
  );

  useEffect(() => {
    const applyTheme = (mode: ThemeMode) => {
      const root = document.documentElement;
      const isDark =
        mode === 'dark'
          ? true
          : mode === 'light'
          ? false
          : window.matchMedia('(prefers-color-scheme: dark)').matches;
      root.classList.toggle('dark', isDark);
      window.cleanpc.setTitlebarTheme(isDark);
    };
    applyTheme(settings.theme);

    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const listener = () => {
      if (settings.theme === 'system') applyTheme('system');
    };
    mq.addEventListener('change', listener);
    return () => mq.removeEventListener('change', listener);
  }, [settings.theme]);

  const refreshOverview = useCallback(async () => {
    const data = await window.cleanpc.getSystemOverview(lastScanTime);
    setOverview(data);
    const sysDrive = data.drives.find((d) => d.isSystemDrive) || data.drives[0];
    if (sysDrive && sysDrive.usedPercent >= settings.lowSpaceThresholdPercent) {
      pushNotification(
        sysDrive.usedPercent >= 93 ? 'critical' : 'warning',
        `Low Space on ${sysDrive.letter}`,
        `Only ${formatBytes(sysDrive.freeBytes)} free (${sysDrive.usedPercent}% used).`
      );
    }
  }, [lastScanTime, settings.lowSpaceThresholdPercent, pushNotification]);

  const refreshApps = useCallback(async () => {
    setAppsLoading(true);
    try {
      setApps(await window.cleanpc.getInstalledApps());
    } finally {
      setAppsLoading(false);
    }
  }, []);

  const refreshStartup = useCallback(async () => {
    setStartupLoading(true);
    try {
      setStartup(await window.cleanpc.getStartupEntries());
    } finally {
      setStartupLoading(false);
    }
  }, []);

  const refreshUpdates = useCallback(async () => {
    setUpdatesLoading(true);
    try {
      const u = await window.cleanpc.getWindowsUpdates();
      setUpdateStatus(u);
      if (u.pendingUpdates.length > 0) {
        pushNotification(
          'warning',
          'Windows Updates Pending',
          `${u.pendingUpdates.length} update(s) pending in Windows Update.`
        );
      }
    } finally {
      setUpdatesLoading(false);
    }
  }, [pushNotification]);

  const handleRunDiagnostics = useCallback(async () => {
    setDiagRunning(true);
    try {
      const res = await window.cleanpc.runDiagnostics();
      setDiagnostics(res);
      const bad = res.find((d) => d.status === 'critical' || d.status === 'warning');
      if (bad) {
        pushNotification(bad.status, bad.name, bad.summary);
      }
    } finally {
      setDiagRunning(false);
    }
  }, [pushNotification]);

  const handleStartSmartScan = useCallback(async () => {
    setActiveTab('scanner');
    const res = await window.cleanpc.startSmartScan();
    if (!res.cancelled) {
      setScanResult(res);
      setLastScanTime(res.completedAt);
      pushNotification(
        'healthy',
        'Smart Scan Complete',
        `Found ${formatBytes(res.recoverableBytes)} potentially recoverable across ${res.categories.length} categories.`
      );
      refreshOverview();
    }
  }, [pushNotification, refreshOverview]);

  useEffect(() => {
    const unsubProgress = window.cleanpc.onScanProgress((p) => setScanProgress(p));
    window.cleanpc.getAppVersion().then(setVersion);
    window.cleanpc.getSettings().then((s) => {
      setSettings(s);
      if (s.autoScanOnLaunch) {
        handleStartSmartScan();
      }
    });
    window.cleanpc.getHistory().then(setHistory);
    refreshOverview();
    refreshApps();
    refreshStartup();
    refreshUpdates();

    return () => {
      unsubProgress();
    };
  }, []);

  const handleUpdateSettings = async (next: Partial<AppSettings>) => {
    const saved = await window.cleanpc.saveSettings(next);
    setSettings(saved);
    showToast('Preferences saved.');
  };

  const cycleTheme = () => {
    const order: ThemeMode[] = ['dark', 'light', 'system'];
    const next = order[(order.indexOf(settings.theme) + 1) % order.length];
    handleUpdateSettings({ theme: next });
  };

  const handleCleanupComplete = async (res: CleanupExecutionResult) => {
    setHistory(await window.cleanpc.getHistory());
    pushNotification(
      'healthy',
      'Cleanup Completed',
      `Recovered ${formatBytes(res.bytesRecovered)} (${res.filesDeleted} item(s) removed).`
    );
    showToast(`Cleanup complete: ${formatBytes(res.bytesRecovered)} recovered.`);
    const refreshed = await window.cleanpc.startSmartScan();
    if (!refreshed.cancelled) {
      setScanResult(refreshed);
      setLastScanTime(refreshed.completedAt);
    }
    refreshOverview();
  };

  const handleExportReport = async (format: 'html' | 'json') => {
    const res = await window.cleanpc.exportHealthReport({
      overview,
      scan: scanResult,
      diagnostics,
      updates: updateStatus,
      history,
      format,
    });
    if (res.savedPath) {
      showToast(`Report exported to ${res.savedPath}`);
    }
  };

  const recommendations = useMemo(
    () =>
      buildSmartRecommendations({
        overview,
        scan: scanResult,
        duplicates: duplicateResult,
        apps,
        startup,
        updates: updateStatus,
        diagnostics,
      }),
    [overview, scanResult, duplicateResult, apps, startup, updateStatus, diagnostics]
  );

  const overallHealth: HealthSeverity = useMemo(() => {
    if (!overview) return 'unknown';
    const sysDrive = overview.drives.find((d) => d.isSystemDrive) || overview.drives[0];
    if ((sysDrive && sysDrive.usedPercent >= 95) || diagnostics.some((d) => d.status === 'critical')) {
      return 'critical';
    }
    if (
      (sysDrive && sysDrive.usedPercent >= 85) ||
      diagnostics.some((d) => d.status === 'warning') ||
      (updateStatus && updateStatus.pendingUpdates.length > 0)
    ) {
      return 'warning';
    }
    return 'healthy';
  }, [overview, diagnostics, updateStatus]);

  const unreadCount = notifications.filter((n) => !n.read).length;

  const searchMatches = useMemo(() => {
    const q = quickSearch.trim().toLowerCase();
    if (!q) return [];
    return ALL_SEARCHABLE.filter((item) => item.label.toLowerCase().includes(q)).slice(0, 6);
  }, [quickSearch]);

  const activeLabel = useMemo(
    () => ALL_SEARCHABLE.find((item) => item.id === activeTab)?.label || 'Overview',
    [activeTab]
  );

  return (
    <div className="h-screen w-screen flex overflow-hidden ambient-bg">
      {/* Left Sidebar */}
      <aside className="w-60 shrink-0 glass-sidebar flex flex-col justify-between p-3">
        <div className="flex items-center gap-2.5 px-2 py-1.5 border-b border-[var(--border-glass)] mb-2 drag-region">
          <img
            src="./assets/logo/cleanpc-icon.png"
            alt="CleanPC"
            className="w-7 h-7 object-contain shrink-0 rounded-lg no-drag"
          />
          <div className="min-w-0">
            <div className="font-bold text-sm leading-tight truncate">CleanPC App</div>
            <div className="text-[10px] text-[var(--text-muted)] truncate">BharatUtility by ARRJS</div>
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto space-y-2.5 pr-1">
          {NAV_GROUPS.map((grp) => (
            <div key={grp.group} className="space-y-0.5">
              <div className="px-2.5 text-[10px] font-semibold tracking-wider text-[var(--text-muted)]">
                {grp.group}
              </div>
              {grp.items.map((item) => {
                const active = activeTab === item.id;
                const locked = isScanActive && !active;
                return (
                  <button
                    key={item.id}
                    onClick={() => navigateSafe(item.id)}
                    title={locked ? 'Scan in progress — cancel or wait before switching tabs' : undefined}
                    className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-xl text-xs font-medium transition ${
                      active
                        ? 'bg-sky-500/15 text-sky-400 border border-sky-500/30 shadow-sm cursor-pointer'
                        : locked
                        ? 'text-[var(--text-muted)] opacity-45 cursor-not-allowed border border-transparent'
                        : 'text-[var(--text-secondary)] hover:bg-slate-500/10 border border-transparent cursor-pointer'
                    }`}
                  >
                    {item.icon}
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        {/* System Information Panel */}
        <div className="mt-2 p-2.5 rounded-xl bg-slate-500/5 border border-[var(--border-glass)] text-[11px] space-y-0.5">
          <div className="font-semibold text-xs truncate">{overview?.hostname || 'Windows PC'}</div>
          <div className="text-[var(--text-muted)] truncate">{overview ? overview.osName : 'Detecting OS...'}</div>
          <div className="text-[var(--text-muted)] flex justify-between">
            <span>RAM: {overview ? `${overview.ramUsagePercent}%` : '—'}</span>
            <span>CPU: {overview ? `${overview.cpuUsagePercent}%` : '—'}</span>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        <header className="h-11 shrink-0 pl-5 pr-36 border-b border-[var(--border-glass)] flex items-center justify-between gap-3 backdrop-blur-md drag-region">
          <div className="flex items-center gap-3 text-xs min-w-0">
            <span className="font-semibold text-[var(--text-secondary)] truncate hidden md:inline">
              {activeLabel}
            </span>

            <div className="relative w-52 no-drag">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
              <input
                value={quickSearch}
                onChange={(e) => setQuickSearch(e.target.value)}
                disabled={isScanActive}
                placeholder={isScanActive ? 'Scan in progress...' : 'Jump to module...'}
                className="w-full pl-8 pr-2.5 py-1 rounded-lg text-xs bg-slate-500/10 border border-[var(--border-glass)] focus:outline-none focus:border-sky-500 disabled:opacity-50"
              />
              {searchMatches.length > 0 && !isScanActive && (
                <div className="absolute left-0 top-8 w-full z-50 glass-panel rounded-xl p-1.5 shadow-2xl space-y-0.5">
                  {searchMatches.map((m) => (
                    <button
                      key={m.label}
                      onClick={() => {
                        navigateSafe(m.id);
                        setQuickSearch('');
                      }}
                      className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs hover:bg-sky-500/15 text-left cursor-pointer"
                    >
                      {m.icon}
                      <span>{m.label}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {activeOpLabel && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-sky-500/15 text-sky-400 border border-sky-500/30 font-medium shrink-0">
                <Sparkles className="w-3 h-3 animate-spin" />
                {activeOpLabel}
                {isScanActive ? ' — Locked' : ''}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 relative no-drag shrink-0">
            {overview && (
              <div className="hidden xl:flex items-center gap-2 text-[11px] text-[var(--text-muted)] mr-1">
                <span className="px-2 py-0.5 rounded-md bg-slate-500/10 border border-[var(--border-glass)]">
                  CPU {overview.cpuUsagePercent}%
                </span>
                <span className="px-2 py-0.5 rounded-md bg-slate-500/10 border border-[var(--border-glass)]">
                  RAM {overview.ramUsagePercent}%
                </span>
              </div>
            )}

            <button
              onClick={cycleTheme}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium glass-panel glass-panel-hover cursor-pointer"
              title="Switch theme (Dark / Light / System)"
            >
              {settings.theme === 'dark' ? (
                <Moon className="w-3.5 h-3.5 text-sky-400" />
              ) : settings.theme === 'light' ? (
                <Sun className="w-3.5 h-3.5 text-amber-400" />
              ) : (
                <Monitor className="w-3.5 h-3.5 text-cyan-400" />
              )}
              <span className="capitalize">{settings.theme}</span>
            </button>

            <button
              onClick={() => {
                setNotifOpen((o) => !o);
                setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
              }}
              className="relative p-1.5 rounded-lg glass-panel glass-panel-hover cursor-pointer"
              title="Notifications"
            >
              <Bell className="w-3.5 h-3.5" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center">
                  {unreadCount}
                </span>
              )}
            </button>

            <button
              onClick={() => navigateSafe('settings')}
              className="p-1.5 rounded-lg glass-panel glass-panel-hover cursor-pointer"
              title="Settings"
            >
              <Settings className="w-3.5 h-3.5" />
            </button>

            {notifOpen && (
              <div className="absolute right-0 top-12 w-80 z-50 glass-panel rounded-2xl p-4 space-y-2.5 shadow-2xl">
                <div className="flex items-center justify-between pb-2 border-b border-[var(--border-glass)]">
                  <span className="font-semibold text-xs">Notifications</span>
                  <button
                    onClick={() => setNotifications([])}
                    className="text-[11px] text-sky-400 hover:underline cursor-pointer"
                  >
                    Clear all
                  </button>
                </div>
                {notifications.length === 0 ? (
                  <p className="text-xs text-[var(--text-muted)] py-4 text-center">No notifications yet.</p>
                ) : (
                  <div className="max-h-64 overflow-y-auto space-y-2">
                    {notifications.map((n) => (
                      <div key={n.id} className="p-2.5 rounded-xl bg-slate-500/5 border border-[var(--border-glass)] text-xs">
                        <div className="font-semibold">{n.title}</div>
                        <div className="text-[var(--text-muted)] mt-0.5">{n.message}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </header>

        <main className="flex-1 overflow-y-auto p-6">
          <div className="max-w-7xl mx-auto pb-8">
            {activeTab === 'dashboard' && (
              <DashboardView
                overview={overview}
                scanResult={scanResult}
                scanProgress={scanProgress}
                duplicateResult={duplicateResult}
                installedAppCount={apps.length}
                updateStatus={updateStatus}
                recommendations={recommendations}
                notifications={notifications}
                overallHealth={overallHealth}
                onStartSmartScan={handleStartSmartScan}
                onNavigate={navigateSafe}
                onRefreshOverview={refreshOverview}
              />
            )}
            {activeTab === 'scanner' && (
              <div>
                <SubTabs
                  tabs={[
                    { id: 'scanner', label: 'Smart PC Scanner' },
                    { id: 'cleanup', label: 'Windows Cleanup Center' },
                  ]}
                  active={cleanSubTab}
                  onChange={(id) => {
                    if (isScanActive) {
                      showToast('Smart Scan is running — please wait or cancel first.');
                      return;
                    }
                    setCleanSubTab(id as 'scanner' | 'cleanup');
                  }}
                />
                {cleanSubTab === 'scanner' ? (
                  <ScannerView
                    scanProgress={scanProgress}
                    scanResult={scanResult}
                    settings={settings}
                    onStartScan={handleStartSmartScan}
                    onCancelScan={() => window.cleanpc.cancelSmartScan()}
                    onNavigate={(t) => {
                      if (t === 'cleanup') setCleanSubTab('cleanup');
                      else navigateSafe(t);
                    }}
                    onCleanupComplete={handleCleanupComplete}
                    onNotify={showToast}
                  />
                ) : (
                  <CleanupCenterView
                    scanResult={scanResult}
                    settings={settings}
                    onStartScan={handleStartSmartScan}
                    onCleanupComplete={handleCleanupComplete}
                  />
                )}
              </div>
            )}
            {activeTab === 'analyzer' && <StorageAnalyzerView drives={overview?.drives || []} />}
            {activeTab === 'duplicates' && (
              <DuplicateFinderView
                result={duplicateResult}
                onResultChange={setDuplicateResult}
                onNotify={showToast}
                onScanningChange={setDupScanning}
              />
            )}
            {activeTab === 'large-files' && <LargeFilesView onNotify={showToast} />}
            {activeTab === 'pc-info' && <PcInfoView onNotify={showToast} />}
            {activeTab === 'hardware-monitor' && <HardwareMonitorView onNotify={showToast} />}
            {activeTab === 'apps' && (
              <InstalledAppsView
                apps={apps}
                startupEntries={startup}
                loading={appsLoading}
                onRefresh={refreshApps}
                onNotify={showToast}
              />
            )}
            {activeTab === 'startup' && (
              <div>
                <SubTabs
                  tabs={[
                    { id: 'startup', label: 'Windows Startup' },
                    { id: 'custom', label: 'Custom Startup Tasks' },
                  ]}
                  active={startupSubTab}
                  onChange={(id) => setStartupSubTab(id as 'startup' | 'custom')}
                />
                {startupSubTab === 'startup' ? (
                  <StartupManagerView
                    entries={startup}
                    loading={startupLoading}
                    onRefresh={refreshStartup}
                    onNotify={showToast}
                  />
                ) : (
                  <CustomTasksView onNotify={showToast} />
                )}
              </div>
            )}
            {activeTab === 'processes' && (
              <div>
                <SubTabs
                  tabs={[
                    { id: 'processes', label: 'Running Processes' },
                    { id: 'services', label: 'Windows Services' },
                  ]}
                  active={procSubTab}
                  onChange={(id) => setProcSubTab(id as 'processes' | 'services')}
                />
                {procSubTab === 'processes' ? (
                  <ProcessManagerView onNotify={showToast} />
                ) : (
                  <ServicesManagerView onNotify={showToast} />
                )}
              </div>
            )}
            {activeTab === 'health' && (
              <div>
                <SubTabs
                  tabs={[
                    { id: 'diagnostics', label: 'PC Health & Disk SMART' },
                    { id: 'repair', label: 'Storage & Windows Repair Center' },
                  ]}
                  active={healthSubTab}
                  onChange={(id) => setHealthSubTab(id as 'diagnostics' | 'repair')}
                />
                {healthSubTab === 'diagnostics' ? (
                  <div className="space-y-8">
                    <HealthDiagnosticsView
                      overview={overview}
                      diagnostics={diagnostics}
                      running={diagRunning}
                      onRunDiagnostics={handleRunDiagnostics}
                    />
                    <DiskHealthView />
                  </div>
                ) : (
                  <StorageRepairView />
                )}
              </div>
            )}
            {activeTab === 'updates' && (
              <div>
                <SubTabs
                  tabs={[
                    { id: 'windows', label: 'Windows Updates' },
                    { id: 'drivers', label: 'Installed Drivers' },
                  ]}
                  active={updatesSubTab}
                  onChange={(id) => setUpdatesSubTab(id as 'windows' | 'drivers')}
                />
                {updatesSubTab === 'windows' ? (
                  <WindowsUpdateView
                    status={updateStatus}
                    loading={updatesLoading}
                    onRefresh={refreshUpdates}
                  />
                ) : (
                  <DriverUpdatesView />
                )}
              </div>
            )}
            {activeTab === 'event-viewer' && (
              <div>
                <SubTabs
                  tabs={[
                    { id: 'events', label: 'Windows Event Viewer' },
                    { id: 'bsod', label: 'BSOD Crash Analyzer' },
                  ]}
                  active={logsSubTab}
                  onChange={(id) => setLogsSubTab(id as 'events' | 'bsod')}
                />
                {logsSubTab === 'events' ? <EventViewerView /> : <BsodAnalyzerView />}
              </div>
            )}
            {activeTab === 'security-overview' && (
              <div>
                <SubTabs
                  tabs={[
                    { id: 'overview', label: 'Security Overview' },
                    { id: 'defender', label: 'Microsoft Defender' },
                    { id: 'firewall', label: 'Windows Firewall' },
                    { id: 'incidents', label: 'Security Incidents' },
                  ]}
                  active={secSubTab}
                  onChange={(id) => setSecSubTab(id as 'overview' | 'defender' | 'firewall' | 'incidents')}
                />
                <SecuritySuiteView mode={secSubTab} />
              </div>
            )}
            {activeTab === 'privacy-checker' && (
              <div>
                <SubTabs
                  tabs={[
                    { id: 'privacy', label: 'Privacy & Permissions' },
                    { id: 'changes', label: 'Windows Changes Tracker' },
                  ]}
                  active={privSubTab}
                  onChange={(id) => setPrivSubTab(id as 'privacy' | 'changes')}
                />
                {privSubTab === 'privacy' ? <PrivacyCheckerView /> : <WindowsChangesView />}
              </div>
            )}
            {activeTab === 'reports' && (
              <ReportsView history={history} onExportReport={handleExportReport} />
            )}
            {activeTab === 'settings' && (
              <div className="space-y-8">
                <SettingsView settings={settings} onUpdateSettings={handleUpdateSettings} />
                <ScheduledScansView onNotify={showToast} />
              </div>
            )}
            {activeTab === 'product-docs' && <ProductDocsView version={version} />}
          </div>
        </main>
      </div>

      {toast && (
        <div className="fixed bottom-5 right-5 z-50 glass-panel px-4 py-3 rounded-xl text-xs font-medium border-sky-500/40 shadow-xl">
          {toast}
        </div>
      )}
    </div>
  );
}

export default App;
