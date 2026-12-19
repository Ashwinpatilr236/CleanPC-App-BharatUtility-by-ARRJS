import type {
  DriverInfoItem,
  ProcessItem,
  WindowsServiceItem,
} from '../../src/types/cleanpc';
import { runPowerShell } from './safety';

const ESSENTIAL_PROCESSES = [
  'system', 'idle', 'smss', 'csrss', 'wininit', 'services', 'lsass', 'svchost',
  'winlogon', 'dwm', 'explorer', 'taskmgr', 'msmpeng', 'securityhealthservice',
  'registry', 'fontdrvhost', 'sihost', 'ctfmon',
];

const ESSENTIAL_SERVICES = [
  'rpcss', 'dcomlaunch', 'lsm', 'samss', 'eventlog', 'winmgmt', 'dhcp', 'dnscache',
  'windefend', 'mpssvc', 'bfe', 'wuauserv', 'trustedinstaller', 'cryptsvc', 'plugplay',
];

export async function getRunningProcesses(): Promise<ProcessItem[]> {
  const script = `
Get-Process | Sort-Object WorkingSet64 -Descending | Select-Object -First 120 | ForEach-Object {
  $p = $_
  $exe = $null
  $pub = "Unknown"
  try {
    $exe = $p.Path
    if ($exe) {
      $vi = [System.Diagnostics.FileVersionInfo]::GetVersionInfo($exe)
      if ($vi.CompanyName) { $pub = $vi.CompanyName.Trim() }
    }
  } catch {}
  [PSCustomObject]@{
    pid = [int]$p.Id
    name = $p.ProcessName
    memoryBytes = [double]$p.WorkingSet64
    cpuSeconds = if ($p.CPU) { [math]::Round($p.CPU, 1) } else { 0 }
    executablePath = $exe
    publisher = $pub
  }
} | ConvertTo-Json -Compress
`;
  try {
    const out = await runPowerShell(script, 15000);
    if (!out) return [];
    const parsed = JSON.parse(out);
    const list = Array.isArray(parsed) ? parsed : [parsed];
    return list.map((item) => {
      const name = String(item.name || '');
      const isEssential = ESSENTIAL_PROCESSES.includes(name.toLowerCase());
      return {
        pid: Number(item.pid) || 0,
        name,
        memoryBytes: Number(item.memoryBytes) || 0,
        cpuSeconds: Number(item.cpuSeconds) || 0,
        executablePath: item.executablePath ? String(item.executablePath) : null,
        publisher: String(item.publisher || 'Unknown'),
        signatureStatus: item.publisher?.toLowerCase().includes('microsoft') ? 'Microsoft Signed' : 'Standard',
        isEssential,
      };
    });
  } catch {
    return [];
  }
}

export async function endUserProcess(pid: number, name: string): Promise<{ ok: boolean; error?: string }> {
  if (ESSENTIAL_PROCESSES.includes(name.toLowerCase())) {
    return { ok: false, error: 'Essential Windows system processes cannot be terminated.' };
  }
  try {
    process.kill(pid);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

export async function getWindowsServices(): Promise<WindowsServiceItem[]> {
  const script = `
Get-CimInstance Win32_Service | Select-Object -First 200 | ForEach-Object {
  [PSCustomObject]@{
    name = $_.Name
    displayName = $_.DisplayName
    status = $_.State
    startType = $_.StartMode
    description = if ($_.Description) { $_.Description } else { "" }
  }
} | Sort-Object displayName | ConvertTo-Json -Compress
`;
  try {
    const out = await runPowerShell(script, 18000);
    if (!out) return [];
    const parsed = JSON.parse(out);
    const list = Array.isArray(parsed) ? parsed : [parsed];
    return list.map((s) => {
      const name = String(s.name || '');
      const isEssential = ESSENTIAL_SERVICES.includes(name.toLowerCase());
      const st = String(s.status || 'Unknown');
      const sm = String(s.startType || 'Unknown');
      return {
        name,
        displayName: String(s.displayName || name),
        status: st === 'Running' || st === 'Stopped' || st === 'Paused' ? st : 'Unknown',
        startType: sm === 'Auto' || sm === 'Automatic' ? 'Automatic' : sm === 'Manual' ? 'Manual' : sm === 'Disabled' ? 'Disabled' : 'Unknown',
        description: String(s.description || ''),
        canModify: !isEssential,
        isEssential,
      };
    });
  } catch {
    return [];
  }
}

export async function controlWindowsService(
  name: string,
  action: 'start' | 'stop' | 'auto' | 'manual' | 'disabled'
): Promise<{ ok: boolean; error?: string }> {
  if (ESSENTIAL_SERVICES.includes(name.toLowerCase())) {
    return { ok: false, error: 'Essential Windows services are protected.' };
  }
  const safeName = name.replace(/'/g, "''");
  let script = '';
  if (action === 'start') script = `Start-Service -Name '${safeName}' -ErrorAction Stop`;
  else if (action === 'stop') script = `Stop-Service -Name '${safeName}' -ErrorAction Stop`;
  else if (action === 'auto') script = `Set-Service -Name '${safeName}' -StartupType Automatic -ErrorAction Stop`;
  else if (action === 'manual') script = `Set-Service -Name '${safeName}' -StartupType Manual -ErrorAction Stop`;
  else if (action === 'disabled') script = `Set-Service -Name '${safeName}' -StartupType Disabled -ErrorAction Stop`;

  try {
    await runPowerShell(script, 15000);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

export async function getInstalledDrivers(): Promise<DriverInfoItem[]> {
  const script = `
Get-CimInstance Win32_PnPSignedDriver | Where-Object { $_.DeviceName -and $_.DriverVersion } | Select-Object -First 150 | ForEach-Object {
  [PSCustomObject]@{
    deviceName = $_.DeviceName
    provider = if ($_.DriverProviderName) { $_.DriverProviderName } else { "Unknown" }
    driverVersion = $_.DriverVersion
    driverDate = if ($_.DriverDate) { $_.DriverDate.ToString("yyyy-MM-dd") } else { "Unknown" }
    deviceClass = if ($_.DeviceClass) { $_.DeviceClass } else { "System" }
    isSigned = [bool]$_.IsSigned
  }
} | Sort-Object deviceClass, deviceName | ConvertTo-Json -Compress
`;
  try {
    const out = await runPowerShell(script, 20000);
    if (!out) return [];
    const parsed = JSON.parse(out);
    const list = Array.isArray(parsed) ? parsed : [parsed];
    return list.map((d) => ({
      deviceName: String(d.deviceName || ''),
      provider: String(d.provider || 'Unknown'),
      driverVersion: String(d.driverVersion || ''),
      driverDate: String(d.driverDate || 'Unknown'),
      deviceClass: String(d.deviceClass || 'System'),
      isSigned: Boolean(d.isSigned),
    }));
  } catch {
    return [];
  }
}
