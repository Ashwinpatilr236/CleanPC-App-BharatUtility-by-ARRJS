import { app, BrowserWindow, dialog, ipcMain, net, shell } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import type {
  AppSettings,
  CleanupCategoryResult,
  CleanupExecutionResult,
  CustomStartupTask,
  DiagnosticCheckResult,
  DuplicateGroup,
  ScheduledScanConfig,
  SmartScanResult,
  StartupEntry,
  SystemOverview,
  WindowsChangeEvent,
  WindowsUpdateStatus,
} from '../src/types/cleanpc';
import {
  getInstalledApps,
  getStartupEntries,
  launchOfficialUninstaller,
  toggleStartupEntry,
} from './services/appsAndStartup';
import {
  executeCleanupCategories,
  generateHtmlHealthReport,
  LocalStore,
} from './services/cleanupAndReports';
import { deleteSelectedDuplicates, DuplicateFinder } from './services/duplicateFinder';
import {
  getDetailedDiskHealth,
  getLiveMetricsSample,
  getPcDetailedInfo,
  optimizeRamUsage,
  runGuidedRepairCommand,
} from './services/hardwareInfo';
import { getWindowsUpdateStatus, runDiagnosticChecks } from './services/healthAndUpdates';
import { LargeFileFinder } from './services/largeFiles';
import {
  controlWindowsService,
  endUserProcess,
  getInstalledDrivers,
  getRunningProcesses,
  getWindowsServices,
} from './services/processesAndServices';
import {
  CustomTasksAndSchedulesStore,
} from './services/recoveryAndTasks';
import { moveFilesToRecycleBin, openInExplorer, openWindowsSettingsUri } from './services/safety';
import { findLeftoverAppFolders, SmartScanner } from './services/scanner';
import {
  getBsodDumps,
  getPrivacySettingsOverview,
  getSecurityOverview,
  getWindowsEvents,
} from './services/securityAndEvents';
import { analyzeStoragePath } from './services/storageAnalyzer';
import { getSystemOverview } from './services/systemInfo';

let mainWindow: BrowserWindow | null = null;
const scanner = new SmartScanner();
const duplicateFinder = new DuplicateFinder();
const largeFileFinder = new LargeFileFinder();
let store: LocalStore;
let taskStore: CustomTasksAndSchedulesStore;

function createWindow() {
  const iconPath = path.join(__dirname, '..', '..', 'assets', 'icon.ico');
  mainWindow = new BrowserWindow({
    width: 1380,
    height: 880,
    minWidth: 1080,
    minHeight: 720,
    title: 'CleanPC App – BharatUtility by ARRJS',
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
    backgroundColor: '#090d16',
    titleBarStyle: 'hidden',
    titleBarOverlay: {
      color: '#0c121e',
      symbolColor: '#e2e8f0',
      height: 44,
    },
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  const devUrl = process.env.VITE_DEV_SERVER_URL || (!app.isPackaged ? 'http://localhost:5173' : '');
  if (devUrl) {
    mainWindow.loadURL(devUrl);
  } else {
    mainWindow.loadFile(path.join(__dirname, '..', '..', 'dist', 'index.html'));
  }
}

function compareSemver(a: string, b: string): number {
  const pa = a.replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  const pb = b.replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const diff = (pa[i] || 0) - (pb[i] || 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

function registerIpcHandlers() {
  ipcMain.handle('app:version', () => app.getVersion());

  ipcMain.handle('app:set-titlebar-theme', (_e, isDark: boolean) => {
    if (mainWindow && typeof mainWindow.setTitleBarOverlay === 'function') {
      mainWindow.setTitleBarOverlay({
        color: isDark ? '#0c121e' : '#f8fafc',
        symbolColor: isDark ? '#e2e8f0' : '#0f172a',
        height: 44,
      });
    }
  });

  ipcMain.handle('app:open-external', async (_e, url: string) => {
    if (url.startsWith('https://')) {
      await shell.openExternal(url);
    }
  });

  ipcMain.handle('app:relaunch-admin', async () => {
    const exe = process.env.PORTABLE_EXECUTABLE_FILE || process.execPath;
    const args = app.isPackaged ? [] : [app.getAppPath()];
    const argList = args.length
      ? ` -ArgumentList ${args.map((a) => `'${a.replace(/'/g, "''")}'`).join(',')}`
      : '';
    const ps = `Start-Process -FilePath '${exe.replace(/'/g, "''")}'${argList} -Verb RunAs`;
    try {
      const { execFile } = require('node:child_process');
      const { promisify } = require('node:util');
      await promisify(execFile)('powershell.exe', ['-NoProfile', '-WindowStyle', 'Hidden', '-Command', ps], {
        windowsHide: true,
      });
      setTimeout(() => app.quit(), 400);
      return { ok: true };
    } catch {
      // User cancelled UAC or launch failed — keep current app open
      return { ok: false };
    }
  });

  ipcMain.handle('app:check-github-update', async (_e, repo: string) => {
    const checkedAt = new Date().toISOString();
    const currentVersion = app.getVersion();
    const cleanRepo = repo.trim().replace(/^https?:\/\/github\.com\//i, '').replace(/\/+$/, '');
    if (!/^[\w.-]+\/[\w.-]+$/.test(cleanRepo)) {
      return {
        checkedAt,
        currentVersion,
        latestVersion: null,
        updateAvailable: false,
        releaseName: null,
        releaseNotes: null,
        publishedAt: null,
        htmlUrl: null,
        error: 'Invalid GitHub repository format. Use owner/repo (e.g. arrjs/cleanpc-app).',
      };
    }

    try {
      const resp = await net.fetch(`https://api.github.com/repos/${cleanRepo}/releases/latest`, {
        headers: {
          Accept: 'application/vnd.github+json',
          'User-Agent': 'CleanPC-App-BharatUtility',
        },
      });
      if (!resp.ok) {
        return {
          checkedAt,
          currentVersion,
          latestVersion: null,
          updateAvailable: false,
          releaseName: null,
          releaseNotes: null,
          publishedAt: null,
          htmlUrl: `https://github.com/${cleanRepo}/releases`,
          error:
            resp.status === 404
              ? `No published releases found on github.com/${cleanRepo}.`
              : `GitHub API returned HTTP ${resp.status}.`,
        };
      }
      const data = (await resp.json()) as Record<string, unknown>;
      const tag = String(data.tag_name || '');
      const latestVersion = tag.replace(/^v/i, '');
      const updateAvailable = latestVersion ? compareSemver(latestVersion, currentVersion) > 0 : false;
      return {
        checkedAt,
        currentVersion,
        latestVersion: latestVersion || null,
        updateAvailable,
        releaseName: data.name ? String(data.name) : tag,
        releaseNotes: data.body ? String(data.body).slice(0, 1200) : null,
        publishedAt: data.published_at ? String(data.published_at) : null,
        htmlUrl: data.html_url ? String(data.html_url) : `https://github.com/${cleanRepo}/releases`,
        error: null,
      };
    } catch (err) {
      return {
        checkedAt,
        currentVersion,
        latestVersion: null,
        updateAvailable: false,
        releaseName: null,
        releaseNotes: null,
        publishedAt: null,
        htmlUrl: `https://github.com/${cleanRepo}/releases`,
        error: err instanceof Error ? err.message : 'Network error checking GitHub.',
      };
    }
  });

  ipcMain.handle('system:overview', (_e, lastScanTime: string | null) =>
    getSystemOverview(lastScanTime)
  );
  ipcMain.handle('system:open-explorer', (_e, targetPath: string) => {
    openInExplorer(targetPath);
  });
  ipcMain.handle('system:open-settings', (_e, uri: string) => {
    openWindowsSettingsUri(uri);
  });
  ipcMain.handle('system:launch-path', async (_e, targetPath: string) => {
    if (targetPath && fs.existsSync(targetPath)) {
      await shell.openPath(targetPath);
    }
  });
  ipcMain.handle('system:select-folder', async () => {
    if (!mainWindow) return null;
    const res = await dialog.showOpenDialog(mainWindow, {
      properties: ['openDirectory'],
      title: 'Select Folder',
    });
    return res.canceled ? null : res.filePaths[0] || null;
  });

  // Smart Scanner
  ipcMain.handle('scanner:start', () =>
    scanner.runScan((progress) => {
      mainWindow?.webContents.send('scanner:progress', progress);
    })
  );
  ipcMain.handle('scanner:cancel', () => scanner.cancel());

  // Storage Analyzer
  ipcMain.handle('analyzer:run', (_e, targetPath: string) => analyzeStoragePath(targetPath));

  // Duplicate Finder
  ipcMain.handle('duplicates:find', (_e, targetPath: string, minSizeBytes: number) =>
    duplicateFinder.findDuplicates(targetPath, minSizeBytes, (info) => {
      mainWindow?.webContents.send('duplicates:progress', info);
    })
  );
  ipcMain.handle('duplicates:cancel', () => duplicateFinder.cancel());
  ipcMain.handle('duplicates:delete', (_e, groups: DuplicateGroup[], selectedPaths: string[]) =>
    deleteSelectedDuplicates(groups, selectedPaths)
  );

  // Apps & Startup
  ipcMain.handle('apps:list', () => getInstalledApps());
  ipcMain.handle('apps:uninstall', (_e, cmd: string | null) => launchOfficialUninstaller(cmd));
  ipcMain.handle('startup:list', () => getStartupEntries());
  ipcMain.handle('startup:toggle', (_e, entry: StartupEntry, enable: boolean) =>
    toggleStartupEntry(entry, enable)
  );

  // Large & Old Files
  ipcMain.handle('large-files:scan', (_e, targetPath: string, minSizeBytes: number, minAgeDays: number) =>
    largeFileFinder.scan(targetPath, minSizeBytes, minAgeDays)
  );
  ipcMain.handle('large-files:cancel', () => largeFileFinder.cancel());
  ipcMain.handle('files:recycle', (_e, paths: string[]) => moveFilesToRecycleBin(paths));
  ipcMain.handle('files:image-preview', async (_e, filePath: string) => {
    try {
      const ext = path.extname(filePath).toLowerCase();
      if (!['.png', '.jpg', '.jpeg', '.webp', '.gif', '.bmp'].includes(ext)) return null;
      const st = await fs.promises.stat(filePath);
      if (st.size > 15 * 1024 * 1024) return null;
      const buf = await fs.promises.readFile(filePath);
      const mime = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : ext === '.gif' ? 'image/gif' : 'image/jpeg';
      return `data:${mime};base64,${buf.toString('base64')}`;
    } catch {
      return null;
    }
  });
  ipcMain.handle('scanner:leftovers', async () => {
    const apps = await getInstalledApps();
    return findLeftoverAppFolders(apps);
  });

  // Health & Updates
  ipcMain.handle('health:diagnostics', () => runDiagnosticChecks());
  ipcMain.handle('updates:status', () => getWindowsUpdateStatus());

  // Hardware, Live Monitor, Disk SMART, Guided Repair
  ipcMain.handle('hardware:detailed', () => getPcDetailedInfo());
  ipcMain.handle('hardware:live', () => getLiveMetricsSample());
  ipcMain.handle('hardware:disk-health', () => getDetailedDiskHealth());
  ipcMain.handle('hardware:optimize-ram', () => optimizeRamUsage());
  ipcMain.handle(
    'repair:run',
    (_e, action: 'sfc-verify' | 'sfc-scannow' | 'dism-check' | 'dism-restore' | 'chkdsk-scan', elevate?: boolean) =>
      runGuidedRepairCommand(action, Boolean(elevate))
  );

  // Processes, Services, Drivers
  ipcMain.handle('processes:list', () => getRunningProcesses());
  ipcMain.handle('processes:end', (_e, pid: number, name: string) => endUserProcess(pid, name));
  ipcMain.handle('services:list', () => getWindowsServices());
  ipcMain.handle(
    'services:control',
    (_e, name: string, action: 'start' | 'stop' | 'auto' | 'manual' | 'disabled') =>
      controlWindowsService(name, action)
  );
  ipcMain.handle('drivers:list', () => getInstalledDrivers());

  // Security, Events, BSOD, Privacy, Changes
  ipcMain.handle('security:overview', () => getSecurityOverview());
  ipcMain.handle('events:list', (_e, level: 'all' | 'critical-error' | 'warning') =>
    getWindowsEvents(level)
  );
  ipcMain.handle('bsod:list', () => getBsodDumps());
  ipcMain.handle('privacy:list', () => getPrivacySettingsOverview());
  ipcMain.handle('changes:list', () => taskStore.getChanges());
  ipcMain.handle('changes:record', (_e, ev: WindowsChangeEvent) => taskStore.recordChange(ev));

  // Custom Tasks, Restore Points, Schedules
  ipcMain.handle('tasks:list', () => taskStore.getTasks());
  ipcMain.handle('tasks:save', (_e, task: CustomStartupTask) => taskStore.saveTask(task));
  ipcMain.handle('tasks:delete', (_e, id: string) => taskStore.deleteTask(id));
  ipcMain.handle('tasks:run', (_e, task: CustomStartupTask) => taskStore.runTaskNow(task));
  ipcMain.handle('schedules:list', () => taskStore.getSchedules());
  ipcMain.handle('schedules:save', (_e, sched: ScheduledScanConfig) => taskStore.saveSchedule(sched));
  ipcMain.handle('schedules:delete', (_e, id: string) => taskStore.deleteSchedule(id));

  // Cleanup & History & Settings
  ipcMain.handle(
    'cleanup:execute',
    async (_e, categories: CleanupCategoryResult[], selectedIds: string[], preferRecycleBin: boolean) => {
      const result = await executeCleanupCategories(
        categories,
        selectedIds,
        preferRecycleBin,
        (info) => mainWindow?.webContents.send('cleanup:progress', info)
      );
      store.appendHistory(result);
      return result;
    }
  );

  ipcMain.handle('settings:get', () => store.getSettings());
  ipcMain.handle('settings:save', (_e, next: Partial<AppSettings>) => store.saveSettings(next));
  ipcMain.handle('history:get', () => store.getHistory());

  ipcMain.handle(
    'report:export',
    async (
      _e,
      payload: {
        overview: SystemOverview | null;
        scan: SmartScanResult | null;
        diagnostics: DiagnosticCheckResult[];
        updates: WindowsUpdateStatus | null;
        history: CleanupExecutionResult[];
        format: 'html' | 'json';
      }
    ) => {
      if (!mainWindow) return { savedPath: null };
      const ext = payload.format === 'json' ? 'json' : 'html';
      const res = await dialog.showSaveDialog(mainWindow, {
        title: 'Export CleanPC System Health Report',
        defaultPath: `CleanPC-Health-Report-${new Date().toISOString().slice(0, 10)}.${ext}`,
        filters: [
          payload.format === 'json'
            ? { name: 'JSON Report', extensions: ['json'] }
            : { name: 'HTML Report', extensions: ['html'] },
        ],
      });
      if (res.canceled || !res.filePath) return { savedPath: null };

      const content =
        payload.format === 'json' ? JSON.stringify(payload, null, 2) : generateHtmlHealthReport(payload);
      fs.writeFileSync(res.filePath, content, 'utf-8');
      return { savedPath: res.filePath };
    }
  );
}

app.whenReady().then(() => {
  app.setAppUserModelId('com.arrjs.bharatutility.cleanpc');
  const userData = app.getPath('userData');
  store = new LocalStore(userData);
  taskStore = new CustomTasksAndSchedulesStore(userData);
  registerIpcHandlers();
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
