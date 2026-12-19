import type {
  DiagnosticCheckResult,
  DuplicateScanResult,
  InstalledApp,
  SmartRecommendation,
  SmartScanResult,
  StartupEntry,
  SystemOverview,
  WindowsUpdateStatus,
} from '../types/cleanpc';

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
      whatDetected:
        largeApps.length === 1
          ? `${largeApps[0].name} exceeds 2 GB.`
          : `${largeApps.slice(0, 3).map((a) => a.name).join(', ')} exceed 2 GB each.`,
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
