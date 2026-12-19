import { execFile } from 'node:child_process';
import os from 'node:os';
import { promisify } from 'node:util';
import type {
  DiagnosticCheckResult,
  HealthSeverity,
  WindowsUpdateItem,
  WindowsUpdateStatus,
} from '../../src/types/cleanpc';
import { runPowerShell } from './safety';
import { getDrivesInfo, getPhysicalDiskHealth } from './systemInfo';

const execFileAsync = promisify(execFile);

export async function runDiagnosticChecks(): Promise<DiagnosticCheckResult[]> {
  const checkedAt = new Date().toISOString();
  const results: DiagnosticCheckResult[] = [];

  // 1. Low Disk Space Check
  try {
    const drives = await getDrivesInfo();
    const sysDrive = drives.find((d) => d.isSystemDrive) || drives[0];
    if (sysDrive) {
      const freeGb = (sysDrive.freeBytes / 1024 ** 3).toFixed(1);
      let status: HealthSeverity = 'healthy';
      let summary = `${sysDrive.letter} has ${freeGb} GB free (${(100 - sysDrive.usedPercent).toFixed(1)}% available).`;
      if (sysDrive.usedPercent >= 95 || sysDrive.freeBytes < 5 * 1024 ** 3) {
        status = 'critical';
        summary = `Critically low space on ${sysDrive.letter}: only ${freeGb} GB free (${sysDrive.usedPercent}% used).`;
      } else if (sysDrive.usedPercent >= 85 || sysDrive.freeBytes < 15 * 1024 ** 3) {
        status = 'warning';
        summary = `Low disk space on ${sysDrive.letter}: ${freeGb} GB free (${sysDrive.usedPercent}% used).`;
      }
      results.push({
        id: 'disk-space',
        name: 'System Drive Storage',
        status,
        summary,
        details: drives.map((d) => `${d.letter} (${d.fileSystem}): ${(d.freeBytes / 1024 ** 3).toFixed(1)} GB free / ${(d.totalBytes / 1024 ** 3).toFixed(1)} GB`).join('\n'),
        checkedAt,
      });
    }
  } catch {
    results.push({
      id: 'disk-space',
      name: 'System Drive Storage',
      status: 'unknown',
      summary: 'Unable to query drive capacity.',
      details: '',
      checkedAt,
    });
  }

  // 2. Physical Disk SMART / Health
  try {
    const phys = await getPhysicalDiskHealth();
    if (phys.length === 0) {
      results.push({
        id: 'disk-health',
        name: 'Physical Drive Health (SMART)',
        status: 'unknown',
        summary: 'Physical disk health status unavailable.',
        details: 'Windows did not return SMART/StoragePool health data.',
        checkedAt,
      });
    } else {
      const worst: HealthSeverity = phys.some((p) => p.healthStatus === 'critical')
        ? 'critical'
        : phys.some((p) => p.healthStatus === 'warning')
        ? 'warning'
        : phys.every((p) => p.healthStatus === 'healthy')
        ? 'healthy'
        : 'unknown';
      results.push({
        id: 'disk-health',
        name: 'Physical Drive Health (SMART)',
        status: worst,
        summary:
          worst === 'healthy'
            ? `All ${phys.length} physical disk(s) report Healthy status.`
            : `One or more disks reported ${worst.toUpperCase()} status.`,
        details: phys.map((p) => `${p.name} (${p.mediaType}): ${p.healthStatus.toUpperCase()} — ${p.operationalStatus}`).join('\n'),
        checkedAt,
      });
    }
  } catch {
    results.push({
      id: 'disk-health',
      name: 'Physical Drive Health (SMART)',
      status: 'unknown',
      summary: 'Could not read physical disk health.',
      details: '',
      checkedAt,
    });
  }

  // 3. Network Connectivity
  try {
    const netOut = await runPowerShell(
      `(Get-NetConnectionProfile -ErrorAction SilentlyContinue | Select-Object -First 1 | ConvertTo-Json -Compress)`,
      8000
    );
    if (netOut) {
      const prof = JSON.parse(netOut);
      const mapConn = (v: unknown) => {
        if (v === 4 || String(v).toLowerCase() === 'internet') return 'Internet';
        if (v === 3 || String(v).toLowerCase() === 'localnetwork') return 'Local Network';
        if (v === 2 || String(v).toLowerCase() === 'subnet') return 'Subnet Only';
        if (v === 1 || String(v).toLowerCase() === 'notraffic') return 'No Traffic';
        if (v === 0 || String(v).toLowerCase() === 'disconnected') return 'Disconnected';
        return String(v ?? 'Unknown');
      };
      const ipv4 = mapConn(prof.IPv4Connectivity);
      const ipv6 = mapConn(prof.IPv6Connectivity);
      const ok = ipv4 === 'Internet' || ipv6 === 'Internet';
      results.push({
        id: 'network',
        name: 'Network Connectivity',
        status: ok ? 'healthy' : 'warning',
        summary: ok
          ? `Connected to Internet via ${prof.Name || 'Network'}.`
          : `Limited connectivity (IPv4: ${ipv4}).`,
        details: `Profile: ${prof.Name || 'Active Network'}\nIPv4: ${ipv4}\nIPv6: ${ipv6}`,
        checkedAt,
      });
    } else {
      results.push({
        id: 'network',
        name: 'Network Connectivity',
        status: 'warning',
        summary: 'No active network connection profile detected.',
        details: 'Device appears offline.',
        checkedAt,
      });
    }
  } catch {
    results.push({
      id: 'network',
      name: 'Network Connectivity',
      status: 'unknown',
      summary: 'Unable to determine network status.',
      details: '',
      checkedAt,
    });
  }

  // 4. DISM Image Health (CheckHealth is fast & read-only, needs admin)
  try {
    const { stdout } = await execFileAsync(
      'dism.exe',
      ['/Online', '/Cleanup-Image', '/CheckHealth'],
      { timeout: 25000, windowsHide: true }
    );
    const clean = stdout.toLowerCase().includes('no component store corruption detected');
    results.push({
      id: 'dism',
      name: 'Windows Image Health (DISM)',
      status: clean ? 'healthy' : 'warning',
      summary: clean ? 'No component store corruption detected.' : 'DISM reported potential image issues.',
      details: stdout.trim(),
      checkedAt,
      requiresAdmin: true,
    });
  } catch (err: unknown) {
    const e = err as { message?: string; stdout?: string; stderr?: string };
    const combined = `${e.stdout || ''} ${e.stderr || ''} ${e.message || ''}`.replace(/\0/g, '').trim();
    const needsAdmin =
      combined.includes('740') ||
      combined.toLowerCase().includes('elevation') ||
      combined.toLowerCase().includes('administrator') ||
      combined.toLowerCase().includes('command failed');
    results.push({
      id: 'dism',
      name: 'Windows Image Health (DISM)',
      status: 'unknown',
      summary: needsAdmin
        ? 'Run CleanPC as Administrator to execute DISM /CheckHealth.'
        : 'DISM check could not complete.',
      details: needsAdmin ? 'Administrator elevation is required by Windows DISM.' : combined.slice(0, 500),
      checkedAt,
      requiresAdmin: true,
    });
  }

  // 5. SFC Integrity Check (sfc /verifyonly — read-only verification)
  try {
    const { stdout } = await execFileAsync('sfc.exe', ['/verifyonly'], {
      timeout: 60000,
      windowsHide: true,
    });
    const cleanText = stdout.replace(/\0/g, '').trim();
    const ok = cleanText.toLowerCase().includes('did not find any integrity violations');
    results.push({
      id: 'sfc',
      name: 'System File Integrity (SFC)',
      status: ok ? 'healthy' : 'warning',
      summary: ok ? 'Windows Resource Protection did not find any integrity violations.' : 'SFC verification reported findings.',
      details: cleanText.slice(0, 1200),
      checkedAt,
      requiresAdmin: true,
    });
  } catch (err: unknown) {
    const e = err as { message?: string; stdout?: string; stderr?: string };
    const combined = `${e.stdout || ''} ${e.stderr || ''} ${e.message || ''}`.replace(/\0/g, '').trim();
    const needsAdmin =
      combined.toLowerCase().includes('administrator') ||
      combined.includes('740') ||
      combined.toLowerCase().includes('command failed');
    results.push({
      id: 'sfc',
      name: 'System File Integrity (SFC)',
      status: 'unknown',
      summary: needsAdmin
        ? 'Run CleanPC as Administrator to execute SFC /verifyonly.'
        : 'SFC verification did not complete.',
      details: needsAdmin ? 'Administrator elevation is required by Windows Resource Protection.' : combined.slice(0, 500),
      checkedAt,
      requiresAdmin: true,
    });
  }

  return results;
}

export async function getWindowsUpdateStatus(): Promise<WindowsUpdateStatus> {
  const checkedAt = new Date().toISOString();
  const script = `
$os = Get-CimInstance Win32_OperatingSystem
$svc = Get-Service -Name wuauserv -ErrorAction SilentlyContinue
$hotfix = Get-HotFix -ErrorAction SilentlyContinue | Sort-Object InstalledOn -Descending | Select-Object -First 1

$pending = @()
$wuError = $null
try {
  $session = New-Object -ComObject Microsoft.Update.Session
  $searcher = $session.CreateUpdateSearcher()
  $searcher.Online = $false
  $result = $searcher.Search("IsInstalled=0 and Type='Software' and IsHidden=0")
  foreach ($u in $result.Updates) {
    $kbs = @()
    foreach ($kb in $u.KBArticleIDs) { $kbs += "KB$kb" }
    $pending += [PSCustomObject]@{
      title = $u.Title
      kbArticleIds = $kbs
      severity = if ($u.MsrcSeverity) { $u.MsrcSeverity } else { "Standard" }
      isDownloaded = [bool]$u.IsDownloaded
      isMandatory = [bool]$u.IsMandatory
    }
  }
} catch {
  $wuError = $_.Exception.Message
}

[PSCustomObject]@{
  osVersion = $os.Version
  osBuild = $os.BuildNumber
  updateServiceStatus = if ($svc) { [string]$svc.Status } else { "Unknown" }
  lastHotFixId = if ($hotfix) { $hotfix.HotFixID } else { $null }
  lastHotFixDate = if ($hotfix -and $hotfix.InstalledOn) { $hotfix.InstalledOn.ToString("yyyy-MM-dd") } else { $null }
  pendingUpdates = $pending
  error = $wuError
} | ConvertTo-Json -Depth 4 -Compress
`;

  try {
    const out = await runPowerShell(script, 25000);
    if (out) {
      const parsed = JSON.parse(out);
      const rawPending = Array.isArray(parsed.pendingUpdates)
        ? parsed.pendingUpdates
        : parsed.pendingUpdates
        ? [parsed.pendingUpdates]
        : [];
      const pendingUpdates: WindowsUpdateItem[] = rawPending.map((u: Record<string, unknown>) => ({
        title: String(u.title || 'Windows Update'),
        kbArticleIds: Array.isArray(u.kbArticleIds) ? u.kbArticleIds.map(String) : [],
        severity: String(u.severity || 'Standard'),
        isDownloaded: Boolean(u.isDownloaded),
        isMandatory: Boolean(u.isMandatory),
      }));

      let status: HealthSeverity = 'healthy';
      if (parsed.error) status = 'warning';
      else if (pendingUpdates.length > 0) status = 'warning';

      return {
        osVersion: String(parsed.osVersion || os.release()),
        osBuild: String(parsed.osBuild || os.release()),
        pendingUpdates,
        lastHotFixId: parsed.lastHotFixId ? String(parsed.lastHotFixId) : null,
        lastHotFixDate: parsed.lastHotFixDate ? String(parsed.lastHotFixDate) : null,
        updateServiceStatus: String(parsed.updateServiceStatus || 'Unknown'),
        status,
        error: parsed.error ? String(parsed.error) : null,
        checkedAt,
      };
    }
  } catch (err) {
    return {
      osVersion: os.release(),
      osBuild: os.release(),
      pendingUpdates: [],
      lastHotFixId: null,
      lastHotFixDate: null,
      updateServiceStatus: 'Unknown',
      status: 'unknown',
      error: err instanceof Error ? err.message : String(err),
      checkedAt,
    };
  }

  return {
    osVersion: os.release(),
    osBuild: os.release(),
    pendingUpdates: [],
    lastHotFixId: null,
    lastHotFixDate: null,
    updateServiceStatus: 'Unknown',
    status: 'unknown',
    error: null,
    checkedAt,
  };
}
