import { contextBridge, ipcRenderer } from 'electron';
import type {
  AppSettings,
  AppUpdateCheckResult,
  BsodDumpItem,
  CleanupCategoryResult,
  CleanupExecutionResult,
  CustomStartupTask,
  DiagnosticCheckResult,
  DiskHealthInfo,
  DriverInfoItem,
  DuplicateGroup,
  DuplicateScanResult,
  InstalledApp,
  LargeFileScanResult,
  LeftoverAppFolder,
  LiveMetricsSample,
  PcDetailedInfo,
  PrivacySettingStatus,
  ProcessItem,
  RamOptimizeResult,
  ScanProgress,
  ScheduledScanConfig,
  SecurityOverviewData,
  SmartScanResult,
  StartupEntry,
  StorageAnalysisResult,
  SystemOverview,
  WindowsChangeEvent,
  WindowsEventItem,
  WindowsServiceItem,
  WindowsUpdateStatus,
} from '../src/types/cleanpc';

export const cleanpcApi = {
  // System & Drives
  getSystemOverview: (lastScanTime: string | null): Promise<SystemOverview> =>
    ipcRenderer.invoke('system:overview', lastScanTime),
  openInExplorer: (targetPath: string): Promise<void> =>
    ipcRenderer.invoke('system:open-explorer', targetPath),
  openWindowsSettings: (uri: string): Promise<void> =>
    ipcRenderer.invoke('system:open-settings', uri),
  selectFolder: (): Promise<string | null> =>
    ipcRenderer.invoke('system:select-folder'),
  launchPath: (targetPath: string): Promise<void> =>
    ipcRenderer.invoke('system:launch-path', targetPath),

  // Smart PC Scanner
  startSmartScan: (): Promise<SmartScanResult> =>
    ipcRenderer.invoke('scanner:start'),
  cancelSmartScan: (): Promise<void> =>
    ipcRenderer.invoke('scanner:cancel'),
  onScanProgress: (cb: (progress: ScanProgress) => void) => {
    const handler = (_e: Electron.IpcRendererEvent, p: ScanProgress) => cb(p);
    ipcRenderer.on('scanner:progress', handler);
    return () => {
      ipcRenderer.removeListener('scanner:progress', handler);
    };
  },

  // Storage Analyzer
  analyzeStorage: (targetPath: string): Promise<StorageAnalysisResult> =>
    ipcRenderer.invoke('analyzer:run', targetPath),

  // Duplicate File Finder
  findDuplicates: (targetPath: string, minSizeBytes: number): Promise<DuplicateScanResult> =>
    ipcRenderer.invoke('duplicates:find', targetPath, minSizeBytes),
  cancelDuplicates: (): Promise<void> =>
    ipcRenderer.invoke('duplicates:cancel'),
  onDuplicatesProgress: (cb: (info: { phase: string; filesScanned: number; currentDir: string }) => void) => {
    const handler = (_e: Electron.IpcRendererEvent, info: { phase: string; filesScanned: number; currentDir: string }) => cb(info);
    ipcRenderer.on('duplicates:progress', handler);
    return () => {
      ipcRenderer.removeListener('duplicates:progress', handler);
    };
  },
  deleteDuplicates: (
    groups: DuplicateGroup[],
    selectedPaths: string[]
  ): Promise<{ deleted: number; failed: number; recoveredBytes: number; errors: string[] }> =>
    ipcRenderer.invoke('duplicates:delete', groups, selectedPaths),

  // Installed Apps & Startup
  getInstalledApps: (): Promise<InstalledApp[]> =>
    ipcRenderer.invoke('apps:list'),
  uninstallApp: (uninstallCommand: string | null): Promise<{ launched: boolean; method: string }> =>
    ipcRenderer.invoke('apps:uninstall', uninstallCommand),
  getStartupEntries: (): Promise<StartupEntry[]> =>
    ipcRenderer.invoke('startup:list'),
  toggleStartupEntry: (entry: StartupEntry, enable: boolean): Promise<{ ok: boolean; error?: string }> =>
    ipcRenderer.invoke('startup:toggle', entry, enable),

  // Large & Old Files
  findLargeFiles: (targetPath: string, minSizeBytes: number, minAgeDays: number): Promise<LargeFileScanResult> =>
    ipcRenderer.invoke('large-files:scan', targetPath, minSizeBytes, minAgeDays),
  cancelLargeFiles: (): Promise<void> =>
    ipcRenderer.invoke('large-files:cancel'),
  deleteFilesToRecycleBin: (paths: string[]): Promise<{ deleted: number; failed: number; recoveredBytes: number; errors: string[] }> =>
    ipcRenderer.invoke('files:recycle', paths),
  getImagePreview: (filePath: string): Promise<string | null> =>
    ipcRenderer.invoke('files:image-preview', filePath),
  findLeftoverAppFolders: (): Promise<LeftoverAppFolder[]> =>
    ipcRenderer.invoke('scanner:leftovers'),

  // Health Diagnostics & Windows Updates
  runDiagnostics: (): Promise<DiagnosticCheckResult[]> =>
    ipcRenderer.invoke('health:diagnostics'),
  getWindowsUpdates: (): Promise<WindowsUpdateStatus> =>
    ipcRenderer.invoke('updates:status'),

  // CPU-Z PC Info, Live Monitor, Disk SMART, Guided Repair
  getPcDetailedInfo: (): Promise<PcDetailedInfo> =>
    ipcRenderer.invoke('hardware:detailed'),
  getLiveMetricsSample: (): Promise<LiveMetricsSample> =>
    ipcRenderer.invoke('hardware:live'),
  getDetailedDiskHealth: (): Promise<DiskHealthInfo[]> =>
    ipcRenderer.invoke('hardware:disk-health'),
  optimizeRamUsage: (): Promise<RamOptimizeResult> =>
    ipcRenderer.invoke('hardware:optimize-ram'),
  runGuidedRepair: (
    action: 'sfc-verify' | 'sfc-scannow' | 'dism-check' | 'dism-restore' | 'chkdsk-scan',
    elevate?: boolean
  ): Promise<{ ok: boolean; output: string; requiresAdmin: boolean }> =>
    ipcRenderer.invoke('repair:run', action, elevate),

  // Processes, Services, Drivers
  getRunningProcesses: (): Promise<ProcessItem[]> =>
    ipcRenderer.invoke('processes:list'),
  endProcess: (pid: number, name: string): Promise<{ ok: boolean; error?: string }> =>
    ipcRenderer.invoke('processes:end', pid, name),
  getWindowsServices: (): Promise<WindowsServiceItem[]> =>
    ipcRenderer.invoke('services:list'),
  controlWindowsService: (
    name: string,
    action: 'start' | 'stop' | 'auto' | 'manual' | 'disabled'
  ): Promise<{ ok: boolean; error?: string }> =>
    ipcRenderer.invoke('services:control', name, action),
  getInstalledDrivers: (): Promise<DriverInfoItem[]> =>
    ipcRenderer.invoke('drivers:list'),

  // Security, Events, BSOD, Privacy, Changes
  getSecurityOverview: (): Promise<SecurityOverviewData> =>
    ipcRenderer.invoke('security:overview'),
  getWindowsEvents: (level: 'all' | 'critical-error' | 'warning'): Promise<WindowsEventItem[]> =>
    ipcRenderer.invoke('events:list', level),
  getBsodDumps: (): Promise<BsodDumpItem[]> =>
    ipcRenderer.invoke('bsod:list'),
  getPrivacySettings: (): Promise<PrivacySettingStatus[]> =>
    ipcRenderer.invoke('privacy:list'),
  getWindowsChanges: (): Promise<WindowsChangeEvent[]> =>
    ipcRenderer.invoke('changes:list'),
  recordWindowsChange: (ev: WindowsChangeEvent): Promise<WindowsChangeEvent[]> =>
    ipcRenderer.invoke('changes:record', ev),

  // Custom Startup Tasks, Restore Points, Scheduled Scans
  getCustomTasks: (): Promise<CustomStartupTask[]> =>
    ipcRenderer.invoke('tasks:list'),
  saveCustomTask: (task: CustomStartupTask): Promise<{ ok: boolean; tasks: CustomStartupTask[]; error?: string }> =>
    ipcRenderer.invoke('tasks:save', task),
  deleteCustomTask: (id: string): Promise<CustomStartupTask[]> =>
    ipcRenderer.invoke('tasks:delete', id),
  runCustomTaskNow: (task: CustomStartupTask): Promise<{ ok: boolean; error?: string }> =>
    ipcRenderer.invoke('tasks:run', task),
  getSchedules: (): Promise<ScheduledScanConfig[]> =>
    ipcRenderer.invoke('schedules:list'),
  saveSchedule: (sched: ScheduledScanConfig): Promise<ScheduledScanConfig[]> =>
    ipcRenderer.invoke('schedules:save', sched),
  deleteSchedule: (id: string): Promise<ScheduledScanConfig[]> =>
    ipcRenderer.invoke('schedules:delete', id),

  // Cleanup & Reports & Settings
  executeCleanup: (
    categories: CleanupCategoryResult[],
    selectedIds: string[],
    preferRecycleBin: boolean
  ): Promise<CleanupExecutionResult> =>
    ipcRenderer.invoke('cleanup:execute', categories, selectedIds, preferRecycleBin),
  onCleanupProgress: (cb: (info: { currentCategory: string; percent: number }) => void) => {
    const handler = (_e: Electron.IpcRendererEvent, info: { currentCategory: string; percent: number }) => cb(info);
    ipcRenderer.on('cleanup:progress', handler);
    return () => {
      ipcRenderer.removeListener('cleanup:progress', handler);
    };
  },
  getSettings: (): Promise<AppSettings> =>
    ipcRenderer.invoke('settings:get'),
  saveSettings: (next: Partial<AppSettings>): Promise<AppSettings> =>
    ipcRenderer.invoke('settings:save', next),
  getHistory: (): Promise<CleanupExecutionResult[]> =>
    ipcRenderer.invoke('history:get'),
  exportHealthReport: (payload: {
    overview: SystemOverview | null;
    scan: SmartScanResult | null;
    diagnostics: DiagnosticCheckResult[];
    updates: WindowsUpdateStatus | null;
    history: CleanupExecutionResult[];
    format: 'html' | 'json';
  }): Promise<{ savedPath: string | null }> =>
    ipcRenderer.invoke('report:export', payload),

  getAppVersion: (): Promise<string> => ipcRenderer.invoke('app:version'),
  setTitlebarTheme: (isDark: boolean): Promise<void> =>
    ipcRenderer.invoke('app:set-titlebar-theme', isDark),
  openExternalUrl: (url: string): Promise<void> =>
    ipcRenderer.invoke('app:open-external', url),
  relaunchAsAdmin: (): Promise<void> =>
    ipcRenderer.invoke('app:relaunch-admin'),
  checkGithubUpdate: (repo: string): Promise<AppUpdateCheckResult> =>
    ipcRenderer.invoke('app:check-github-update', repo),
};

contextBridge.exposeInMainWorld('cleanpc', cleanpcApi);
