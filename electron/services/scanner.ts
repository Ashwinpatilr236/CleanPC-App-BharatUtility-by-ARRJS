import fs from 'node:fs';
import path from 'node:path';
import type {
  CleanupCategoryResult,
  InstalledApp,
  LeftoverAppFolder,
  SafetyLevel,
  ScanFileItem,
  ScanProgress,
  SmartScanResult,
} from '../../src/types/cleanpc';
import { isProtectedPath, runPowerShell } from './safety';
import { getDrivesInfo } from './systemInfo';

interface CategorySpec {
  id: string;
  name: string;
  description: string;
  safetyLevel: SafetyLevel;
  safetyNote: string;
  locations: string[];
  fileFilter?: (name: string, fullPath: string, st: fs.Stats) => boolean;
  requiresAdmin?: boolean;
  useRecycleBin?: boolean;
}

function getEnv(name: string): string {
  return process.env[name] || '';
}

function getAllUserProfileDirs(): string[] {
  const usersRoot = 'C:\\Users';
  const profiles: string[] = [];
  if (process.env.USERPROFILE) profiles.push(process.env.USERPROFILE);
  try {
    if (fs.existsSync(usersRoot)) {
      for (const entry of fs.readdirSync(usersRoot, { withFileTypes: true })) {
        if (!entry.isDirectory()) continue;
        const lower = entry.name.toLowerCase();
        if (['all users', 'default', 'default user', 'public'].includes(lower)) continue;
        profiles.push(path.join(usersRoot, entry.name));
      }
    }
  } catch {}
  return Array.from(new Set(profiles));
}

function buildCategorySpecs(): CategorySpec[] {
  const localAppData = getEnv('LOCALAPPDATA');
  const appData = getEnv('APPDATA');
  const temp = getEnv('TEMP') || getEnv('TMP');
  const winDir = getEnv('SystemRoot') || 'C:\\Windows';
  const profiles = getAllUserProfileDirs();

  const dedup = (arr: string[]) => Array.from(new Set(arr.filter((p) => p && fs.existsSync(p))));

  const allProfileTemps = profiles.map((p) => path.join(p, 'AppData', 'Local', 'Temp'));
  const allProfileBrowserCaches = profiles.flatMap((p) => [
    path.join(p, 'AppData', 'Local', 'Google', 'Chrome', 'User Data', 'Default', 'Cache'),
    path.join(p, 'AppData', 'Local', 'Google', 'Chrome', 'User Data', 'Default', 'Code Cache'),
    path.join(p, 'AppData', 'Local', 'Microsoft', 'Edge', 'User Data', 'Default', 'Cache'),
    path.join(p, 'AppData', 'Local', 'Microsoft', 'Edge', 'User Data', 'Default', 'Code Cache'),
    path.join(p, 'AppData', 'Local', 'BraveSoftware', 'Brave-Browser', 'User Data', 'Default', 'Cache'),
    path.join(p, 'AppData', 'Local', 'Microsoft', 'Windows', 'INetCache'),
    path.join(p, 'AppData', 'Local', 'Mozilla', 'Firefox', 'Profiles'),
  ]);
  const allProfileCrashDumps = profiles.flatMap((p) => [
    path.join(p, 'AppData', 'Local', 'CrashDumps'),
    path.join(p, 'AppData', 'Local', 'Microsoft', 'Windows', 'WER'),
  ]);
  const allProfileThumbs = profiles.map((p) =>
    path.join(p, 'AppData', 'Local', 'Microsoft', 'Windows', 'Explorer')
  );

  return [
    {
      id: 'user-temp',
      name: 'User Temporary Files (All Profiles)',
      description: 'Temporary files created by applications across all accessible Windows user profiles on C: drive.',
      safetyLevel: 'safe',
      safetyNote: 'Safe to remove. Files currently locked by running apps are automatically skipped.',
      locations: dedup([temp, path.join(localAppData, 'Temp'), ...allProfileTemps]),
      useRecycleBin: false,
    },
    {
      id: 'win-temp',
      name: 'Windows Temporary Files',
      description: 'System-wide temporary files stored in C:\\Windows\\Temp.',
      safetyLevel: 'safe',
      safetyNote: 'Safe to remove. Some files may require administrator permission.',
      locations: dedup([path.join(winDir, 'Temp')]),
      requiresAdmin: true,
      useRecycleBin: false,
    },
    {
      id: 'browser-cache',
      name: 'Browser & Web Cache (All Profiles)',
      description: 'Cached web assets from Edge, Chrome, Brave, Firefox, and Windows INetCache. Passwords and bookmarks are untouched.',
      safetyLevel: 'safe',
      safetyNote: 'Safe to remove. Websites may re-download cached assets on next visit.',
      locations: dedup(allProfileBrowserCaches),
      fileFilter: (_name, fullPath) => {
        if (fullPath.toLowerCase().includes('firefox\\profiles')) {
          return fullPath.toLowerCase().includes('\\cache2\\');
        }
        return true;
      },
      useRecycleBin: false,
    },
    {
      id: 'thumb-cache',
      name: 'Thumbnail Cache',
      description: 'Windows Explorer cached image and video thumbnails (thumbcache_*.db).',
      safetyLevel: 'safe',
      safetyNote: 'Safe to remove. Windows automatically regenerates thumbnails as needed.',
      locations: dedup([path.join(localAppData, 'Microsoft', 'Windows', 'Explorer'), ...allProfileThumbs]),
      fileFilter: (name) => name.toLowerCase().startsWith('thumbcache_') && name.toLowerCase().endsWith('.db'),
      useRecycleBin: false,
    },
    {
      id: 'crash-dumps',
      name: 'Crash Dumps & Error Reports',
      description: 'Application crash dumps (.dmp) and Windows Error Reporting archives.',
      safetyLevel: 'safe',
      safetyNote: 'Safe unless you are actively debugging a recent application crash.',
      locations: dedup([...allProfileCrashDumps, path.join(winDir, 'Minidump')]),
      useRecycleBin: true,
    },
    {
      id: 'old-logs',
      name: 'Old Diagnostic Logs',
      description: 'Windows CBS, DISM, and Panther setup log files older than 7 days.',
      safetyLevel: 'moderate',
      safetyNote: 'Generally safe. Keep if troubleshooting recent Windows Update or setup issues.',
      locations: dedup([
        path.join(winDir, 'Logs', 'CBS'),
        path.join(winDir, 'Logs', 'DISM'),
        path.join(winDir, 'Panther'),
      ]),
      fileFilter: (name, _p, st) => {
        const ageMs = Date.now() - st.mtimeMs;
        return name.toLowerCase().endsWith('.log') && ageMs > 7 * 24 * 3600 * 1000;
      },
      requiresAdmin: true,
      useRecycleBin: true,
    },
    {
      id: 'win-update-cache',
      name: 'Windows Update Cleanup Candidates',
      description: 'Downloaded Windows Update installer packages in SoftwareDistribution\\Download.',
      safetyLevel: 'moderate',
      safetyNote: 'Safe once updates are installed. May require administrator rights and stopping wuauserv.',
      locations: dedup([path.join(winDir, 'SoftwareDistribution', 'Download')]),
      requiresAdmin: true,
      useRecycleBin: false,
    },
    {
      id: 'app-temp',
      name: 'Application Temporary Data',
      description: 'Developer & app caches (npm-cache, pip cache, VS Code CachedData, Discord Cache).',
      safetyLevel: 'moderate',
      safetyNote: 'Safe to clear, though package managers or apps will re-cache assets when used.',
      locations: dedup([
        path.join(localAppData, 'npm-cache'),
        path.join(localAppData, 'pip', 'cache'),
        path.join(appData, 'Code', 'CachedData'),
        path.join(appData, 'Code', 'Cache'),
        path.join(appData, 'discord', 'Cache'),
      ]),
      useRecycleBin: false,
    },
  ];
}

async function queryRecycleBin(): Promise<CleanupCategoryResult> {
  const script = `
$shell = New-Object -ComObject Shell.Application
$rb = $shell.NameSpace(10)
$items = $rb.Items()
$count = 0
$total = [double]0
$sample = @()
foreach ($item in $items) {
  $count++
  $sz = [double]$item.Size
  $total += $sz
  if ($sample.Count -lt 200) {
    $sample += [PSCustomObject]@{
      path = $item.Path
      name = $item.Name
      sizeBytes = $sz
      modifiedAt = $item.ModifyDate.ToString("o")
    }
  }
}
[PSCustomObject]@{
  count = $count
  totalBytes = $total
  files = $sample
} | ConvertTo-Json -Compress
`;
  try {
    const out = await runPowerShell(script, 15000);
    if (out) {
      const parsed = JSON.parse(out);
      const rawFiles = Array.isArray(parsed.files) ? parsed.files : parsed.files ? [parsed.files] : [];
      const files: ScanFileItem[] = rawFiles.map((f: Record<string, unknown>) => ({
        path: String(f.path || ''),
        name: String(f.name || 'Recycle Bin Item'),
        sizeBytes: Number(f.sizeBytes) || 0,
        modifiedAt: String(f.modifiedAt || new Date().toISOString()),
        extension: path.extname(String(f.name || '')).toLowerCase(),
      }));
      return {
        id: 'recycle-bin',
        name: 'Recycle Bin',
        description: 'Files previously deleted by you that are still sitting in the Windows Recycle Bin.',
        safetyLevel: 'caution',
        safetyNote: 'Review Recycle Bin contents before emptying. Emptying is permanent.',
        totalBytes: Number(parsed.totalBytes) || 0,
        fileCount: Number(parsed.count) || 0,
        files,
        locations: ['Windows Recycle Bin'],
        useRecycleBin: false,
      };
    }
  } catch {
    // ignore
  }
  return {
    id: 'recycle-bin',
    name: 'Recycle Bin',
    description: 'Files previously deleted by you that are still sitting in the Windows Recycle Bin.',
    safetyLevel: 'caution',
    safetyNote: 'Review Recycle Bin contents before emptying. Emptying is permanent.',
    totalBytes: 0,
    fileCount: 0,
    files: [],
    locations: ['Windows Recycle Bin'],
    useRecycleBin: false,
  };
}

export class SmartScanner {
  private abortController: AbortController | null = null;
  private currentProgress: ScanProgress = {
    scanId: '',
    status: 'idle',
    currentLocation: '',
    filesExamined: 0,
    totalBytesExamined: 0,
    recoverableBytes: 0,
    percentComplete: 0,
  };

  getProgress(): ScanProgress {
    return { ...this.currentProgress };
  }

  cancel(): void {
    if (this.abortController) {
      this.abortController.abort();
    }
  }

  async runScan(onProgress: (progress: ScanProgress) => void): Promise<SmartScanResult> {
    if (this.abortController) {
      this.abortController.abort();
    }
    this.abortController = new AbortController();
    const signal = this.abortController.signal;

    const scanId = `scan_${Date.now()}`;
    const startedAt = new Date().toISOString();
    const startTime = Date.now();
    const specs = buildCategorySpecs();

    let filesExamined = 0;
    let totalBytesExamined = 0;
    let recoverableBytes = 0;
    let lastEmit = 0;

    const emit = (location: string, percent: number, status: ScanProgress['status'] = 'scanning', force = false) => {
      const now = Date.now();
      if (!force && now - lastEmit < 120) return;
      lastEmit = now;
      this.currentProgress = {
        scanId,
        status,
        currentLocation: location,
        filesExamined,
        totalBytesExamined,
        recoverableBytes,
        percentComplete: Math.min(100, Math.round(percent)),
      };
      onProgress(this.currentProgress);
    };

    const categories: CleanupCategoryResult[] = [];
    const totalSteps = specs.length + 1;

    for (let idx = 0; idx < specs.length; idx++) {
      if (signal.aborted) break;
      const spec = specs[idx];
      const basePercent = (idx / totalSteps) * 95;
      emit(spec.locations[0] || spec.name, basePercent, 'scanning', true);

      const collected: ScanFileItem[] = [];
      let catBytes = 0;
      let catCount = 0;

      const walk = async (dir: string, depth = 0): Promise<void> => {
        if (signal.aborted || depth > 12) return;
        if (isProtectedPath(dir)) return;

        let entries: fs.Dirent[];
        try {
          entries = await fs.promises.readdir(dir, { withFileTypes: true });
        } catch {
          return;
        }

        for (const entry of entries) {
          if (signal.aborted) return;
          const fullPath = path.join(dir, entry.name);
          if (entry.isSymbolicLink()) continue;

          if (entry.isDirectory()) {
            await walk(fullPath, depth + 1);
          } else if (entry.isFile()) {
            try {
              const st = await fs.promises.stat(fullPath);
              filesExamined++;
              totalBytesExamined += st.size;

              const matches = spec.fileFilter ? spec.fileFilter(entry.name, fullPath, st) : true;
              if (matches && !isProtectedPath(fullPath)) {
                catBytes += st.size;
                catCount++;
                recoverableBytes += st.size;
                // Store up to 5,000 file paths per category in memory for preview & cleanup
                if (collected.length < 5000) {
                  collected.push({
                    path: fullPath,
                    name: entry.name,
                    sizeBytes: st.size,
                    modifiedAt: st.mtime.toISOString(),
                    extension: path.extname(entry.name).toLowerCase(),
                  });
                }
              }
            } catch {
              // Locked or inaccessible file
            }

            if (filesExamined % 50 === 0) {
              emit(dir, basePercent + (1 / totalSteps) * 45);
              // Yield to event loop so UI and cancellation stay responsive
              await new Promise((r) => setImmediate(r));
            }
          }
        }
      };

      for (const loc of spec.locations) {
        if (signal.aborted) break;
        await walk(loc);
      }

      collected.sort((a, b) => b.sizeBytes - a.sizeBytes);

      categories.push({
        id: spec.id,
        name: spec.name,
        description: spec.description,
        safetyLevel: spec.safetyLevel,
        safetyNote: spec.safetyNote,
        totalBytes: catBytes,
        fileCount: catCount,
        files: collected,
        locations: spec.locations,
        requiresAdmin: spec.requiresAdmin,
        useRecycleBin: spec.useRecycleBin,
      });
    }

    if (!signal.aborted) {
      emit('Windows Recycle Bin', 92, 'scanning', true);
      const rb = await queryRecycleBin();
      recoverableBytes += rb.totalBytes;
      totalBytesExamined += rb.totalBytes;
      filesExamined += rb.fileCount;
      categories.push(rb);
    }

    const drives = await getDrivesInfo();
    const cancelled = signal.aborted;
    emit(cancelled ? 'Scan cancelled' : 'Scan complete', cancelled ? 0 : 100, cancelled ? 'cancelled' : 'completed', true);

    return {
      scanId,
      startedAt,
      completedAt: new Date().toISOString(),
      durationMs: Date.now() - startTime,
      cancelled,
      filesExamined,
      totalBytesExamined,
      recoverableBytes,
      categories,
      drives,
    };
  }
}

const PROTECTED_APP_FOLDER_KEYWORDS = [
  'microsoft', 'windows', 'common files', 'internet explorer', 'powershell',
  'dotnet', 'windowsapps', 'windows nt', 'windows defender', 'windows mail',
  'windows media player', 'windows photo viewer', 'windows portable devices',
  'windows security', 'intel', 'amd', 'nvidia', 'realtek', 'packages', 'temp',
  'crashdumps', 'squirreltemp', 'programs', 'cleanpc',
  // Protect active user/dev app data folders so no app data is ever accidentally flagged
  'code', 'vscode', 'android', 'npm', 'node', 'python', 'git', 'github',
  'google', 'chrome', 'edge', 'firefox', 'mozilla', 'brave', 'comet', 'perplexity',
  'antigravity', 'gemini', 'claude', 'openai', 'cursor', 'ms-playwright', 'playwright',
  'docker', 'jetbrains', 'discord', 'spotify', 'zoom', 'teams', 'slack', 'whatsapp',
  'telegram', 'steam', 'adobe', 'obs', 'vlc', '7-zip', 'winrar', 'cpuid',
];

async function dirSizeQuick(dir: string, depth = 0): Promise<number> {
  if (depth > 4) return 0;
  let total = 0;
  try {
    const entries = await fs.promises.readdir(dir, { withFileTypes: true });
    for (const e of entries) {
      if (e.isSymbolicLink()) continue;
      const full = path.join(dir, e.name);
      if (e.isDirectory()) total += await dirSizeQuick(full, depth + 1);
      else if (e.isFile()) {
        try { total += (await fs.promises.stat(full)).size; } catch {}
      }
    }
  } catch {}
  return total;
}

export async function findLeftoverAppFolders(installedApps: InstalledApp[]): Promise<LeftoverAppFolder[]> {
  const installedTokens = new Set<string>();
  for (const a of installedApps) {
    const clean = a.name.toLowerCase().replace(/[^a-z0-9 ]/g, ' ').trim();
    for (const tok of clean.split(/\s+/)) {
      if (tok.length >= 3) installedTokens.add(tok);
    }
    const pub = a.publisher.toLowerCase().replace(/[^a-z0-9 ]/g, ' ').trim();
    for (const tok of pub.split(/\s+/)) {
      if (tok.length >= 4) installedTokens.add(tok);
    }
    if (a.installLocation) {
      installedTokens.add(path.basename(a.installLocation).toLowerCase());
    }
  }

  // Also check HKCU\Software keys so active user-installed apps are never flagged as leftovers
  try {
    const regOut = await runPowerShell(
      `(Get-ChildItem 'HKCU:\\Software' -ErrorAction SilentlyContinue | Select-Object -ExpandProperty PSChildName) -join '\n'`,
      8000
    );
    for (const line of regOut.split(/\r?\n/)) {
      const k = line.trim().toLowerCase();
      if (k.length >= 3) installedTokens.add(k);
    }
  } catch {}

  const roots = [
    { dir: 'C:\\Program Files', source: 'Program Files' },
    { dir: 'C:\\Program Files (x86)', source: 'Program Files (x86)' },
    { dir: process.env.LOCALAPPDATA || '', source: 'AppData\\Local' },
    { dir: process.env.APPDATA || '', source: 'AppData\\Roaming' },
  ].filter((r) => r.dir && fs.existsSync(r.dir));

  const results: LeftoverAppFolder[] = [];

  for (const r of roots) {
    let entries: fs.Dirent[];
    try {
      entries = await fs.promises.readdir(r.dir, { withFileTypes: true });
    } catch {
      continue;
    }

    for (const entry of entries) {
      if (!entry.isDirectory() || entry.isSymbolicLink()) continue;
      const lower = entry.name.toLowerCase();
      if (lower.startsWith('.') || PROTECTED_APP_FOLDER_KEYWORDS.some((k) => lower.includes(k))) {
        continue;
      }

      const words = lower.replace(/[^a-z0-9]/g, ' ').split(/\s+/).filter((w) => w.length >= 3);
      const matchesInstalled = words.some((w) => installedTokens.has(w)) || installedTokens.has(lower);
      if (matchesInstalled) continue;

      const full = path.join(r.dir, entry.name);
      if (isProtectedPath(full)) continue;
      const sizeBytes = await dirSizeQuick(full);
      if (sizeBytes < 5 * 1024 * 1024) continue; // Only surface meaningful folders >= 5 MB

      results.push({
        name: entry.name,
        path: full,
        sizeBytes,
        source: r.source,
        reason: 'Folder does not match any currently installed application (review before deleting).',
      });
    }
  }

  results.sort((a, b) => b.sizeBytes - a.sizeBytes);
  return results.slice(0, 40);
}
