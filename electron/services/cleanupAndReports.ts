import fs from 'node:fs';
import path from 'node:path';
import type {
  AppSettings,
  CleanupCategoryResult,
  CleanupExecutionResult,
  DiagnosticCheckResult,
  DuplicateScanResult,
  InstalledApp,
  SmartRecommendation,
  SmartScanResult,
  StartupEntry,
  SystemOverview,
  WindowsUpdateStatus,
} from '../../src/types/cleanpc';
import {
  deleteTempFilesDirectly,
  emptyWindowsRecycleBin,
  moveFilesToRecycleBin,
} from './safety';
import { getDrivesInfo } from './systemInfo';

const DEFAULT_SETTINGS: AppSettings = {
  theme: 'system',
  autoScanOnLaunch: false,
  lowSpaceThresholdPercent: 85,
  preferRecycleBin: true,
  notificationsEnabled: true,
  scanExclusions: [],
  githubRepo: 'Ashwinpatilr236/CleanPC-App-BharatUtility-by-ARRJS',
};

export class LocalStore {
  private settingsPath: string;
  private historyPath: string;

  constructor(userDataDir: string) {
    fs.mkdirSync(userDataDir, { recursive: true });
    this.settingsPath = path.join(userDataDir, 'cleanpc-settings.json');
    this.historyPath = path.join(userDataDir, 'cleanpc-history.json');
  }

  getSettings(): AppSettings {
    try {
      if (fs.existsSync(this.settingsPath)) {
        const raw = JSON.parse(fs.readFileSync(this.settingsPath, 'utf-8'));
        return { ...DEFAULT_SETTINGS, ...raw };
      }
    } catch {
      // ignore corrupt settings
    }
    return { ...DEFAULT_SETTINGS };
  }

  saveSettings(next: Partial<AppSettings>): AppSettings {
    const merged = { ...this.getSettings(), ...next };
    fs.writeFileSync(this.settingsPath, JSON.stringify(merged, null, 2), 'utf-8');
    return merged;
  }

  getHistory(): CleanupExecutionResult[] {
    try {
      if (fs.existsSync(this.historyPath)) {
        const raw = JSON.parse(fs.readFileSync(this.historyPath, 'utf-8'));
        return Array.isArray(raw) ? raw : [];
      }
    } catch {
      // ignore
    }
    return [];
  }

  appendHistory(entry: CleanupExecutionResult): CleanupExecutionResult[] {
    const list = [entry, ...this.getHistory()].slice(0, 100);
    fs.writeFileSync(this.historyPath, JSON.stringify(list, null, 2), 'utf-8');
    return list;
  }
}

export async function executeCleanupCategories(
  categories: CleanupCategoryResult[],
  selectedIds: string[],
  preferRecycleBin: boolean,
  onProgress?: (info: { currentCategory: string; percent: number }) => void
): Promise<CleanupExecutionResult> {
  const drivesBefore = await getDrivesInfo();
  const sysBefore = drivesBefore.find((d) => d.isSystemDrive) || drivesBefore[0];
  const beforeFreeBytes = sysBefore?.freeBytes || 0;

  const selected = categories.filter((c) => selectedIds.includes(c.id));
  let filesDeleted = 0;
  let filesFailed = 0;
  let bytesRecovered = 0;
  let usedRecycleBin = false;
  const errors: string[] = [];
  const cleanedNames: string[] = [];

  for (let i = 0; i < selected.length; i++) {
    const cat = selected[i];
    onProgress?.({
      currentCategory: cat.name,
      percent: Math.round(((i + 0.5) / Math.max(1, selected.length)) * 100),
    });

    if (cat.id === 'recycle-bin') {
      const res = await emptyWindowsRecycleBin();
      if (res.ok) {
        filesDeleted += cat.fileCount;
        bytesRecovered += cat.totalBytes;
        cleanedNames.push(cat.name);
      } else {
        filesFailed += cat.fileCount;
        if (res.error) errors.push(`Recycle Bin: ${res.error}`);
      }
      continue;
    }

    const filePaths = cat.files.map((f) => f.path).filter(Boolean);
    if (filePaths.length === 0) {
      cleanedNames.push(cat.name);
      continue;
    }

    const useRb = preferRecycleBin && cat.useRecycleBin !== false;
    if (useRb) {
      usedRecycleBin = true;
      const res = await moveFilesToRecycleBin(filePaths);
      filesDeleted += res.deleted;
      filesFailed += res.failed;
      bytesRecovered += res.recoveredBytes;
      errors.push(...res.errors);
    } else {
      const res = await deleteTempFilesDirectly(filePaths);
      filesDeleted += res.deleted;
      filesFailed += res.failed;
      bytesRecovered += res.recoveredBytes;
      errors.push(...res.errors);
    }
    cleanedNames.push(cat.name);
  }

  const drivesAfter = await getDrivesInfo();
  const sysAfter = drivesAfter.find((d) => d.isSystemDrive) || drivesAfter[0];
  const afterFreeBytes = sysAfter?.freeBytes || beforeFreeBytes;

  onProgress?.({ currentCategory: 'Completed', percent: 100 });

  return {
    id: `clean_${Date.now()}`,
    timestamp: new Date().toISOString(),
    categoriesCleaned: cleanedNames,
    filesDeleted,
    filesFailed,
    bytesRecovered,
    usedRecycleBin,
    beforeFreeBytes,
    afterFreeBytes,
    errors: errors.slice(0, 30),
  };
}

export function buildSmartRecommendations(params: {
  overview: SystemOverview | null;
  scan: SmartScanResult | null;
  duplicates: DuplicateScanResult | null;
  apps: InstalledApp[];
  startup: StartupEntry[];
  updates: WindowsUpdateStatus | null;
  diagnostics: DiagnosticCheckResult[];
}): SmartRecommendation[] {
  const recs: SmartRecommendation[] = [];
  const { overview, scan, duplicates, apps, startup, updates, diagnostics } = params;

  const sysDrive = overview?.drives.find((d) => d.isSystemDrive) || overview?.drives[0];
  if (sysDrive && (sysDrive.usedPercent >= 85 || sysDrive.freeBytes < 15 * 1024 ** 3)) {
    const isCrit = sysDrive.usedPercent >= 95 || sysDrive.freeBytes < 5 * 1024 ** 3;
    recs.push({
      id: 'rec-low-disk',
      severity: isCrit ? 'critical' : 'warning',
      title: `${sysDrive.letter} drive is ${isCrit ? 'critically ' : ''}low on free space`,
      whatDetected: `${sysDrive.letter} has ${(sysDrive.freeBytes / 1024 ** 3).toFixed(1)} GB free out of ${(sysDrive.totalBytes / 1024 ** 3).toFixed(1)} GB (${sysDrive.usedPercent}% used).`,
      whyItMatters: 'Windows needs sufficient free space on the system drive for virtual memory, updates, and smooth performance.',
      recommendedAction: 'Run Cleanup Center for safe temporary files and inspect large folders in Storage Analyzer.',
      potentialSavingsBytes: scan ? scan.recoverableBytes : null,
      risks: 'Low risk when cleaning safe temporary categories; always review large personal files before deleting.',
      actionTarget: 'cleanup',
    });
  }

  if (scan && scan.recoverableBytes >= 250 * 1024 * 1024) {
    recs.push({
      id: 'rec-temp-junk',
      severity: 'warning',
      title: 'Significant temporary & cache storage detected',
      whatDetected: `${(scan.recoverableBytes / 1024 ** 3).toFixed(2)} GB of recoverable temporary, cache, or Recycle Bin files found.`,
      whyItMatters: 'Accumulated browser caches, crash dumps, and temp files consume valuable SSD/HDD space.',
      recommendedAction: 'Open Windows Cleanup Center, select Safe categories, and review before confirming.',
      potentialSavingsBytes: scan.recoverableBytes,
      risks: 'Safe categories only remove regenerable caches and temporary files.',
      actionTarget: 'cleanup',
    });
  }

  if (duplicates && duplicates.totalPotentialSavingsBytes >= 50 * 1024 * 1024) {
    recs.push({
      id: 'rec-duplicates',
      severity: 'warning',
      title: `${duplicates.groups.length} duplicate file group(s) found`,
      whatDetected: `${duplicates.totalDuplicateFiles} redundant copy/copies verified by SHA-256 hash.`,
      whyItMatters: 'Exact duplicate files waste storage without adding value.',
      recommendedAction: 'Review duplicate groups in Duplicate Finder and send unwanted copies to Recycle Bin.',
      potentialSavingsBytes: duplicates.totalPotentialSavingsBytes,
      risks: 'CleanPC always retains at least one copy per group and moves deleted copies to the Recycle Bin.',
      actionTarget: 'duplicates',
    });
  }

  const largeApps = apps.filter((a) => !a.isSystemComponent && a.sizeBytes && a.sizeBytes > 2 * 1024 ** 3);
  if (largeApps.length > 0) {
    const totalAppBytes = largeApps.reduce((acc, a) => acc + (a.sizeBytes || 0), 0);
    recs.push({
      id: 'rec-large-apps',
      severity: 'healthy',
      title: `${largeApps.length} large installed application(s) detected`,
      whatDetected: `${largeApps.slice(0, 3).map((a) => a.name).join(', ')} exceed 2 GB each.`,
      whyItMatters: 'Unused large applications are one of the fastest ways to reclaim gigabytes of space.',
      recommendedAction: 'Review Installed Applications and use the official Windows uninstaller for any apps you no longer use.',
      potentialSavingsBytes: totalAppBytes,
      risks: 'Uninstalling removes the application; only uninstall software you recognize and no longer need.',
      actionTarget: 'apps',
    });
  }

  if (updates && updates.pendingUpdates.length > 0) {
    recs.push({
      id: 'rec-updates',
      severity: 'warning',
      title: `${updates.pendingUpdates.length} pending Windows update(s)`,
      whatDetected: updates.pendingUpdates.map((u) => u.title).slice(0, 2).join('; '),
      whyItMatters: 'Pending Windows updates often include important security patches and stability fixes.',
      recommendedAction: 'Open Windows Update Center and install pending updates via official Windows Settings.',
      potentialSavingsBytes: null,
      risks: 'Installing updates may require a system restart.',
      actionTarget: 'updates',
    });
  }

  const highImpactStartup = startup.filter((s) => s.enabled && s.impact === 'High' && !s.isEssential);
  if (highImpactStartup.length > 0) {
    recs.push({
      id: 'rec-startup',
      severity: 'warning',
      title: `${highImpactStartup.length} high-impact startup app(s) enabled`,
      whatDetected: highImpactStartup.map((s) => s.name).join(', '),
      whyItMatters: 'Apps launching at sign-in slow down boot time and consume background RAM/CPU.',
      recommendedAction: 'Disable non-essential startup entries in Startup Manager.',
      potentialSavingsBytes: null,
      risks: 'Disabled apps can still be launched manually whenever you need them.',
      actionTarget: 'startup',
    });
  }

  const diskDiag = diagnostics.find((d) => d.id === 'disk-health');
  if (diskDiag && (diskDiag.status === 'warning' || diskDiag.status === 'critical')) {
    recs.push({
      id: 'rec-disk-health',
      severity: diskDiag.status,
      title: 'Physical disk health warning detected',
      whatDetected: diskDiag.summary,
      whyItMatters: 'SMART/PhysicalDisk warnings can indicate impending drive degradation.',
      recommendedAction: 'Back up important files immediately and inspect PC Health & Diagnostics.',
      potentialSavingsBytes: null,
      risks: 'Hardware failure risk — back up data before running heavy disk operations.',
      actionTarget: 'health',
    });
  }

  return recs;
}

export function generateHtmlHealthReport(data: {
  overview: SystemOverview | null;
  scan: SmartScanResult | null;
  diagnostics: DiagnosticCheckResult[];
  updates: WindowsUpdateStatus | null;
  history: CleanupExecutionResult[];
}): string {
  const fmtGb = (b: number) => `${(b / 1024 ** 3).toFixed(2)} GB`;
  const now = new Date().toLocaleString();

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>CleanPC App – System Health Report</title>
<style>
  body { font-family: 'Segoe UI', system-ui, sans-serif; background: #0f172a; color: #e2e8f0; margin: 0; padding: 32px; }
  .card { background: #1e293b; border: 1px solid #334155; border-radius: 12px; padding: 20px; margin-bottom: 20px; }
  h1, h2 { margin-top: 0; color: #38bdf8; }
  table { width: 100%; border-collapse: collapse; margin-top: 10px; }
  th, td { text-align: left; padding: 8px 10px; border-bottom: 1px solid #334155; font-size: 14px; }
  .badge { padding: 2px 8px; border-radius: 999px; font-size: 12px; font-weight: 600; }
  .healthy { background: #064e3b; color: #6ee7b7; }
  .warning { background: #78350f; color: #fcd34d; }
  .critical { background: #7f1d1d; color: #fca5a5; }
  .unknown { background: #334155; color: #cbd5e1; }
</style>
</head>
<body>
  <h1>CleanPC App – BharatUtility by ARRJS</h1>
  <p><strong>Tagline:</strong> Clean Smarter. Run Better. | <strong>Generated:</strong> ${now}</p>

  <div class="card">
    <h2>System Overview</h2>
    <p><strong>Device:</strong> ${data.overview?.hostname || 'N/A'} | <strong>OS:</strong> ${data.overview?.osName || 'Windows'} (Build ${data.overview?.osBuild || 'N/A'})</p>
    <p><strong>CPU:</strong> ${data.overview?.cpuModel || 'N/A'} (${data.overview?.cpuUsagePercent ?? 0}% load) | <strong>RAM:</strong> ${fmtGb(data.overview?.usedRamBytes || 0)} / ${fmtGb(data.overview?.totalRamBytes || 0)}</p>
    <table>
      <tr><th>Drive</th><th>Label</th><th>File System</th><th>Used</th><th>Free</th><th>Total</th></tr>
      ${(data.overview?.drives || []).map((d) => `<tr><td>${d.letter}</td><td>${d.label}</td><td>${d.fileSystem}</td><td>${fmtGb(d.usedBytes)} (${d.usedPercent}%)</td><td>${fmtGb(d.freeBytes)}</td><td>${fmtGb(d.totalBytes)}</td></tr>`).join('')}
    </table>
  </div>

  <div class="card">
    <h2>Diagnostics</h2>
    <table>
      <tr><th>Check</th><th>Status</th><th>Summary</th></tr>
      ${data.diagnostics.map((d) => `<tr><td>${d.name}</td><td><span class="badge ${d.status}">${d.status.toUpperCase()}</span></td><td>${d.summary}</td></tr>`).join('')}
    </table>
  </div>

  <div class="card">
    <h2>Recent Cleanup History</h2>
    <table>
      <tr><th>Date</th><th>Categories</th><th>Files Removed</th><th>Recovered</th></tr>
      ${data.history.slice(0, 15).map((h) => `<tr><td>${new Date(h.timestamp).toLocaleString()}</td><td>${h.categoriesCleaned.join(', ')}</td><td>${h.filesDeleted}</td><td>${fmtGb(h.bytesRecovered)}</td></tr>`).join('')}
    </table>
  </div>
</body>
</html>`;
}
