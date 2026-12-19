import os from 'node:os';
import type { DiskHealthInfo, DriveInfo, HealthSeverity, SystemOverview } from '../../src/types/cleanpc';
import { runPowerShell } from './safety';

function sampleCpuPercent(): Promise<number> {
  return new Promise((resolve) => {
    const start = os.cpus();
    setTimeout(() => {
      const end = os.cpus();
      let idleDiff = 0;
      let totalDiff = 0;
      for (let i = 0; i < start.length; i++) {
        const s = start[i].times;
        const e = end[i].times;
        const sTotal = s.user + s.nice + s.sys + s.idle + s.irq;
        const eTotal = e.user + e.nice + e.sys + e.idle + e.irq;
        idleDiff += e.idle - s.idle;
        totalDiff += eTotal - sTotal;
      }
      const pct = totalDiff > 0 ? Math.round(((totalDiff - idleDiff) / totalDiff) * 100) : 0;
      resolve(Math.max(0, Math.min(100, pct)));
    }, 220);
  });
}

export async function getDrivesInfo(): Promise<DriveInfo[]> {
  const script = `
$disks = Get-CimInstance -ClassName Win32_LogicalDisk | Where-Object { $_.DriveType -in @(2,3,4) -and $_.Size -gt 0 } | ForEach-Object {
  $typeName = switch ($_.DriveType) {
    2 { "Removable" }
    3 { "Local Disk" }
    4 { "Network" }
    default { "Other" }
  }
  [PSCustomObject]@{
    letter = $_.DeviceID
    label = if ($_.VolumeName) { $_.VolumeName } else { "Local Disk" }
    fileSystem = if ($_.FileSystem) { $_.FileSystem } else { "Unknown" }
    totalBytes = [double]$_.Size
    freeBytes = [double]$_.FreeSpace
    driveType = $typeName
  }
}
$disks | ConvertTo-Json -Compress
`;
  try {
    const out = await runPowerShell(script, 12000);
    if (!out) return [];
    const parsed = JSON.parse(out);
    const list = Array.isArray(parsed) ? parsed : [parsed];
    const sysDrive = (process.env.SystemDrive || 'C:').toUpperCase();

    return list.map((d) => {
      const total = Number(d.totalBytes) || 0;
      const free = Number(d.freeBytes) || 0;
      const used = Math.max(0, total - free);
      const usedPercent = total > 0 ? Math.round((used / total) * 1000) / 10 : 0;
      return {
        letter: String(d.letter || 'C:'),
        label: String(d.label || 'Local Disk'),
        fileSystem: String(d.fileSystem || 'NTFS'),
        totalBytes: total,
        usedBytes: used,
        freeBytes: free,
        usedPercent,
        driveType: String(d.driveType || 'Local Disk'),
        isSystemDrive: String(d.letter || '').toUpperCase() === sysDrive,
      };
    });
  } catch {
    return [];
  }
}

export async function getSystemOverview(lastScanTime: string | null): Promise<SystemOverview> {
  const cpuPromise = sampleCpuPercent();
  const drivesPromise = getDrivesInfo();

  const infoScript = `
$os = Get-CimInstance Win32_OperatingSystem
$lic = Get-CimInstance SoftwareLicensingProduct -Filter "ApplicationID='55c92734-d682-4d71-983e-d6ec3f16059f' and PartialProductKey IS NOT NULL" -ErrorAction SilentlyContinue | Select-Object -First 1
$actStatus = "Unknown"
if ($lic) {
  $actStatus = switch ($lic.LicenseStatus) {
    0 { "Unlicensed" }
    1 { "Licensed (Activated)" }
    2 { "OOB Grace" }
    3 { "OOT Grace" }
    4 { "Non-Genuine Grace" }
    5 { "Notification" }
    6 { "Extended Grace" }
    default { "Unknown" }
  }
}
$def = "unknown"
try {
  $mp = Get-MpComputerStatus -ErrorAction Stop
  if ($mp.RealTimeProtectionEnabled -and $mp.AntivirusEnabled) { $def = "healthy" }
  elseif ($mp.AntivirusEnabled) { $def = "warning" }
  else { $def = "critical" }
} catch { $def = "unknown" }

[PSCustomObject]@{
  osName = $os.Caption
  osVersion = $os.Version
  osBuild = $os.BuildNumber
  activationStatus = $actStatus
  defenderStatus = $def
} | ConvertTo-Json -Compress
`;

  let osMeta = {
    osName: 'Microsoft Windows',
    osVersion: os.release(),
    osBuild: os.release(),
    activationStatus: 'Unknown',
    defenderStatus: 'unknown' as HealthSeverity,
  };

  try {
    const out = await runPowerShell(infoScript, 15000);
    if (out) {
      const parsed = JSON.parse(out);
      osMeta = {
        osName: parsed.osName || osMeta.osName,
        osVersion: parsed.osVersion || osMeta.osVersion,
        osBuild: String(parsed.osBuild || osMeta.osBuild),
        activationStatus: parsed.activationStatus || 'Unknown',
        defenderStatus: (parsed.defenderStatus as HealthSeverity) || 'unknown',
      };
    }
  } catch {
    // fallback to Node os info
  }

  const [cpuUsagePercent, drives] = await Promise.all([cpuPromise, drivesPromise]);
  const totalRamBytes = os.totalmem();
  const freeRamBytes = os.freemem();
  const usedRamBytes = Math.max(0, totalRamBytes - freeRamBytes);
  const ramUsagePercent = totalRamBytes > 0 ? Math.round((usedRamBytes / totalRamBytes) * 1000) / 10 : 0;
  const cpus = os.cpus();

  return {
    hostname: os.hostname(),
    osName: osMeta.osName,
    osVersion: osMeta.osVersion,
    osBuild: osMeta.osBuild,
    architecture: os.arch(),
    cpuModel: cpus[0]?.model?.trim() || 'Windows Processor',
    cpuCores: cpus.length,
    cpuUsagePercent,
    totalRamBytes,
    usedRamBytes,
    freeRamBytes,
    ramUsagePercent,
    uptimeSeconds: Math.floor(os.uptime()),
    activationStatus: osMeta.activationStatus,
    drives,
    defenderStatus: osMeta.defenderStatus,
    lastScanTime,
  };
}

export async function getPhysicalDiskHealth(): Promise<DiskHealthInfo[]> {
  const script = `
try {
  $disks = Get-PhysicalDisk -ErrorAction Stop | ForEach-Object {
    [PSCustomObject]@{
      name = $_.FriendlyName
      mediaType = [string]$_.MediaType
      healthStatus = [string]$_.HealthStatus
      operationalStatus = [string]$_.OperationalStatus
      sizeBytes = [double]$_.Size
    }
  }
  $disks | ConvertTo-Json -Compress
} catch {
  $disks = Get-CimInstance Win32_DiskDrive | ForEach-Object {
    [PSCustomObject]@{
      name = $_.Model
      mediaType = if ($_.MediaType) { $_.MediaType } else { "Disk" }
      healthStatus = if ($_.Status -eq "OK") { "Healthy" } else { "Warning" }
      operationalStatus = $_.Status
      sizeBytes = [double]$_.Size
    }
  }
  $disks | ConvertTo-Json -Compress
}
`;
  try {
    const out = await runPowerShell(script, 15000);
    if (!out) return [];
    const parsed = JSON.parse(out);
    const list = Array.isArray(parsed) ? parsed : [parsed];
    return list.map((d) => {
      const raw = String(d.healthStatus || '').toLowerCase();
      let healthStatus: HealthSeverity = 'unknown';
      if (raw === 'healthy' || raw === 'ok') healthStatus = 'healthy';
      else if (raw === 'warning') healthStatus = 'warning';
      else if (raw === 'unhealthy' || raw === 'critical' || raw === 'error') healthStatus = 'critical';
      return {
        name: String(d.name || 'Physical Disk'),
        mediaType: String(d.mediaType || 'Unknown'),
        busType: 'Unknown',
        healthStatus,
        operationalStatus: String(d.operationalStatus || 'OK'),
        sizeBytes: Number(d.sizeBytes) || 0,
        temperatureC: null,
        powerOnHours: null,
        wearPercent: null,
        firmwareVersion: 'Unknown',
      };
    });
  } catch {
    return [];
  }
}
