import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import type {
  DiskHealthInfo,
  HealthSeverity,
  LiveMetricsSample,
  PcDetailedInfo,
  RamOptimizeResult,
} from '../../src/types/cleanpc';
import { runPowerShell } from './safety';

const execFileAsync = promisify(execFile);

export async function getPcDetailedInfo(): Promise<PcDetailedInfo> {
  const script = `
$cpu = Get-CimInstance Win32_Processor | Select-Object -First 1
$board = Get-CimInstance Win32_BaseBoard | Select-Object -First 1
$bios = Get-CimInstance Win32_BIOS | Select-Object -First 1
$os = Get-CimInstance Win32_OperatingSystem | Select-Object -First 1
$memArr = Get-CimInstance Win32_PhysicalMemoryArray | Select-Object -First 1
$mems = @(Get-CimInstance Win32_PhysicalMemory)
$gpus = @(Get-CimInstance Win32_VideoController)
$disks = @(Get-CimInstance Win32_DiskDrive)
$bat = Get-CimInstance Win32_Battery -ErrorAction SilentlyContinue | Select-Object -First 1
$nets = @(Get-CimInstance Win32_NetworkAdapterConfiguration | Where-Object { $_.IPEnabled -eq $true })
$monitors = @(Get-CimInstance Win32_VideoController | Where-Object { $_.CurrentHorizontalResolution -gt 0 })
$caches = @(Get-CimInstance Win32_CacheMemory -ErrorAction SilentlyContinue)

$l1 = ($caches | Where-Object { $_.Level -eq 3 } | Measure-Object -Property InstalledSize -Sum).Sum
$bootMode = if ($env:firmware_type) { $env:firmware_type } else { "UEFI / Unknown" }
$secureBoot = "Unavailable"
try { $secureBoot = if (Confirm-SecureBootUEFI) { "Enabled" } else { "Disabled" } } catch { $secureBoot = "Unavailable / Legacy" }
$tpmStatus = "Unavailable"
try {
  $tpm = Get-Tpm -ErrorAction Stop
  $tpmStatus = if ($tpm.TpmPresent) { "Present (Ready: $($tpm.TpmReady))" } else { "Not Present" }
} catch {
  $tpmStatus = "Requires Admin / Unavailable"
}

$lic = Get-CimInstance SoftwareLicensingProduct -Filter "ApplicationID='55c92734-d682-4d71-983e-d6ec3f16059f' and PartialProductKey IS NOT NULL" -ErrorAction SilentlyContinue | Select-Object -First 1
$actStatus = if ($lic -and $lic.LicenseStatus -eq 1) { "Licensed (Activated)" } elseif ($lic) { "Status $($lic.LicenseStatus)" } else { "Unknown" }

$memModules = @()
foreach ($m in $mems) {
  $ff = switch ([int]$m.FormFactor) { 8 { "DIMM" } 12 { "SO-DIMM" } default { "RAM Module" } }
  $memModules += [PSCustomObject]@{
    capacityBytes = [double]$m.Capacity
    speedMhz = if ($m.Speed) { [int]$m.Speed } else { $null }
    manufacturer = if ($m.Manufacturer) { $m.Manufacturer.Trim() } else { "Unknown" }
    partNumber = if ($m.PartNumber) { $m.PartNumber.Trim() } else { "Unknown" }
    formFactor = $ff
    slot = if ($m.DeviceLocator) { $m.DeviceLocator.Trim() } else { "Slot" }
  }
}

$gpuList = @()
foreach ($g in $gpus) {
  $gpuList += [PSCustomObject]@{
    name = $g.Name
    manufacturer = if ($g.AdapterCompatibility) { $g.AdapterCompatibility } else { "Unknown" }
    vramBytes = if ($g.AdapterRAM -and $g.AdapterRAM -gt 0) { [double]$g.AdapterRAM } else { $null }
    driverVersion = if ($g.DriverVersion) { $g.DriverVersion } else { "Unknown" }
    driverDate = if ($g.DriverDate) { $g.DriverDate.ToString("yyyy-MM-dd") } else { "Unknown" }
    status = if ($g.Status) { $g.Status } else { "OK" }
  }
}

$diskList = @()
foreach ($dk in $disks) {
  $diskList += [PSCustomObject]@{
    model = $dk.Model
    interfaceType = if ($dk.InterfaceType) { $dk.InterfaceType } else { "Unknown" }
    mediaType = if ($dk.MediaType) { $dk.MediaType } else { "Fixed Disk" }
    sizeBytes = [double]$dk.Size
    partitions = [int]$dk.Partitions
    status = if ($dk.Status) { $dk.Status } else { "OK" }
  }
}

$netList = @()
foreach ($n in $nets) {
  $ad = Get-CimInstance Win32_NetworkAdapter -Filter "Index=$($n.Index)" -ErrorAction SilentlyContinue
  $netList += [PSCustomObject]@{
    name = $n.Description
    macAddress = if ($n.MACAddress) { $n.MACAddress } else { "N/A" }
    ipAddresses = @($n.IPAddress)
    speedMbps = if ($ad -and $ad.Speed -gt 0) { [math]::Round($ad.Speed / 1000000) } else { $null }
    status = if ($ad -and $ad.NetConnectionStatus -eq 2) { "Connected" } else { "Active" }
  }
}

$dispList = @()
foreach ($d in $monitors) {
  $dispList += [PSCustomObject]@{
    name = $d.Name
    resolution = "$($d.CurrentHorizontalResolution) x $($d.CurrentVerticalResolution)"
    refreshRateHz = if ($d.CurrentRefreshRate) { [int]$d.CurrentRefreshRate } else { $null }
  }
}

[PSCustomObject]@{
  cpu = [PSCustomObject]@{
    name = if ($cpu.Name) { $cpu.Name.Trim() } else { "Unknown CPU" }
    manufacturer = if ($cpu.Manufacturer) { $cpu.Manufacturer } else { "Unknown" }
    architecture = $env:PROCESSOR_ARCHITECTURE
    socket = if ($cpu.SocketDesignation) { $cpu.SocketDesignation } else { "Unknown" }
    stepping = if ($cpu.Description) { $cpu.Description } else { "Unknown" }
    virtualization = if ($cpu.VirtualizationFirmwareEnabled) { "Enabled" } else { "Disabled / Unknown" }
    cores = [int]$cpu.NumberOfCores
    threads = [int]$cpu.NumberOfLogicalProcessors
    baseClockMhz = [int]$cpu.MaxClockSpeed
    maxClockMhz = [int]$cpu.MaxClockSpeed
    currentClockMhz = [int]$cpu.CurrentClockSpeed
    l1CacheKb = if ($l1 -gt 0) { [int]$l1 } else { $null }
    l2CacheKb = if ($cpu.L2CacheSize) { [int]$cpu.L2CacheSize } else { $null }
    l3CacheKb = if ($cpu.L3CacheSize) { [int]$cpu.L3CacheSize } else { $null }
  }
  motherboard = [PSCustomObject]@{
    manufacturer = if ($board.Manufacturer) { $board.Manufacturer.Trim() } else { "Unknown" }
    product = if ($board.Product) { $board.Product.Trim() } else { "Unknown" }
    serialNumber = if ($board.SerialNumber) { $board.SerialNumber.Trim() } else { "N/A" }
    biosVendor = if ($bios.Manufacturer) { $bios.Manufacturer.Trim() } else { "Unknown" }
    biosVersion = if ($bios.SMBIOSBIOSVersion) { $bios.SMBIOSBIOSVersion.Trim() } else { "Unknown" }
    biosDate = if ($bios.ReleaseDate) { $bios.ReleaseDate.ToString("yyyy-MM-dd") } else { "Unknown" }
    bootMode = $bootMode
    secureBoot = $secureBoot
    tpmStatus = $tpmStatus
  }
  totalSlots = if ($memArr -and $memArr.MemoryDevices) { [int]$memArr.MemoryDevices } else { $null }
  ramModules = $memModules
  gpus = $gpuList
  storageDrives = $diskList
  battery = [PSCustomObject]@{
    present = [bool]($bat -ne $null)
    name = if ($bat) { $bat.Name } else { "Desktop / No Battery" }
    chargePercent = if ($bat) { [int]$bat.EstimatedChargeRemaining } else { $null }
    status = if ($bat) { [string]$bat.BatteryStatus } else { "Unavailable" }
  }
  networks = $netList
  displays = $dispList
  os = [PSCustomObject]@{
    caption = $os.Caption
    version = $os.Version
    build = $os.BuildNumber
    architecture = $os.OSArchitecture
    installDate = if ($os.InstallDate) { $os.InstallDate.ToString("yyyy-MM-dd") } else { "Unknown" }
    activationStatus = $actStatus
  }
} | ConvertTo-Json -Depth 5 -Compress
`;

  const totalRam = os.totalmem();
  const freeRam = os.freemem();
  const usedRam = Math.max(0, totalRam - freeRam);

  try {
    const out = await runPowerShell(script, 25000);
    if (out) {
      const p = JSON.parse(out);
      const modules = Array.isArray(p.ramModules) ? p.ramModules : [];
      return {
        cpu: p.cpu,
        motherboard: p.motherboard,
        ram: {
          totalBytes: totalRam,
          usedBytes: usedRam,
          freeBytes: freeRam,
          speedMhz: modules[0]?.speedMhz ?? null,
          memoryType: modules[0]?.speedMhz
            ? modules[0].speedMhz >= 4800
              ? 'DDR5'
              : modules[0].speedMhz >= 2133
              ? 'DDR4'
              : 'DDR3'
            : 'Unknown',
          populatedSlots: modules.length,
          totalSlots: p.totalSlots ?? null,
          modules,
        },
        gpus: Array.isArray(p.gpus) ? p.gpus : [],
        storageDrives: Array.isArray(p.storageDrives) ? p.storageDrives : [],
        battery: {
          present: Boolean(p.battery?.present),
          name: p.battery?.name || 'No Battery',
          chargePercent: p.battery?.chargePercent ?? null,
          status: p.battery?.status || 'Unavailable',
          designCapacityMwh: null,
          fullChargeCapacityMwh: null,
        },
        networks: Array.isArray(p.networks) ? p.networks : [],
        displays: Array.isArray(p.displays) ? p.displays : [],
        os: {
          ...p.os,
          uptimeSeconds: Math.floor(os.uptime()),
        },
      };
    }
  } catch {
    // fallback below
  }

  return {
    cpu: {
      name: os.cpus()[0]?.model || 'Processor',
      manufacturer: 'Unknown',
      architecture: os.arch(),
      socket: 'Unknown',
      stepping: 'Unknown',
      virtualization: 'Unknown',
      cores: os.cpus().length,
      threads: os.cpus().length,
      baseClockMhz: os.cpus()[0]?.speed || 0,
      maxClockMhz: os.cpus()[0]?.speed || 0,
      currentClockMhz: os.cpus()[0]?.speed || 0,
      l1CacheKb: null,
      l2CacheKb: null,
      l3CacheKb: null,
    },
    motherboard: {
      manufacturer: 'Unknown',
      product: 'Unknown',
      serialNumber: 'N/A',
      biosVendor: 'Unknown',
      biosVersion: 'Unknown',
      biosDate: 'Unknown',
      bootMode: 'Unknown',
      secureBoot: 'Unknown',
      tpmStatus: 'Unknown',
    },
    ram: {
      totalBytes: totalRam,
      usedBytes: usedRam,
      freeBytes: freeRam,
      speedMhz: null,
      memoryType: 'Unknown',
      populatedSlots: 0,
      totalSlots: null,
      modules: [],
    },
    gpus: [],
    storageDrives: [],
    battery: {
      present: false,
      name: 'Unavailable',
      chargePercent: null,
      status: 'Unavailable',
      designCapacityMwh: null,
      fullChargeCapacityMwh: null,
    },
    networks: [],
    displays: [],
    os: {
      caption: 'Microsoft Windows',
      version: os.release(),
      build: os.release(),
      architecture: os.arch(),
      installDate: 'Unknown',
      activationStatus: 'Unknown',
      uptimeSeconds: Math.floor(os.uptime()),
    },
  };
}

export async function getLiveMetricsSample(): Promise<LiveMetricsSample> {
  const script = `
$cpuPct = (Get-CimInstance Win32_Processor | Measure-Object -Property LoadPercentage -Average).Average
$disk = Get-CimInstance Win32_PerfFormattedData_PerfDisk_PhysicalDisk -Filter "Name='_Total'" -ErrorAction SilentlyContinue
$net = Get-CimInstance Win32_PerfFormattedData_Tcpip_NetworkInterface -ErrorAction SilentlyContinue | Measure-Object -Property BytesTotalPersec -Sum
$procCount = (Get-Process).Count
$gpuPct = $null
try {
  $gpuSamples = (Get-Counter '\\GPU Engine(*)\\Utilization Percentage' -ErrorAction Stop).CounterSamples
  $sumGpu = ($gpuSamples | Measure-Object -Property CookedValue -Sum).Sum
  $gpuPct = [math]::Min(100, [math]::Round($sumGpu, 1))
} catch { $gpuPct = $null }

$temp = $null
try {
  $tz = Get-CimInstance -Namespace root/wmi -ClassName MSAcpi_ThermalZoneTemperature -ErrorAction Stop | Select-Object -First 1
  if ($tz -and $tz.CurrentTemperature) { $temp = [math]::Round(($tz.CurrentTemperature - 2732) / 10.0, 1) }
} catch { $temp = $null }

[PSCustomObject]@{
  cpuPercent = if ($cpuPct -ne $null) { [int]$cpuPct } else { 0 }
  diskActivePercent = if ($disk) { [math]::Min(100, [int]$disk.PercentDiskTime) } else { $null }
  networkKbps = if ($net -and $net.Sum -ne $null) { [math]::Round($net.Sum / 1024.0, 1) } else { $null }
  gpuPercent = $gpuPct
  temperatureC = $temp
  processCount = [int]$procCount
} | ConvertTo-Json -Compress
`;
  const totalRam = os.totalmem();
  const freeRam = os.freemem();
  const usedRam = Math.max(0, totalRam - freeRam);
  const ramPercent = totalRam > 0 ? Math.round((usedRam / totalRam) * 100) : 0;

  try {
    const out = await runPowerShell(script, 8000);
    if (out) {
      const p = JSON.parse(out);
      return {
        timestamp: Date.now(),
        cpuPercent: Number(p.cpuPercent) || 0,
        ramPercent,
        ramUsedBytes: usedRam,
        ramTotalBytes: totalRam,
        diskActivePercent: p.diskActivePercent !== null ? Number(p.diskActivePercent) : null,
        networkKbps: p.networkKbps !== null ? Number(p.networkKbps) : null,
        gpuPercent: p.gpuPercent !== null && p.gpuPercent !== undefined ? Number(p.gpuPercent) : null,
        temperatureC: p.temperatureC !== null ? Number(p.temperatureC) : null,
        processCount: Number(p.processCount) || 0,
      };
    }
  } catch {
    // fallback
  }

  return {
    timestamp: Date.now(),
    cpuPercent: 0,
    ramPercent,
    ramUsedBytes: usedRam,
    ramTotalBytes: totalRam,
    diskActivePercent: null,
    networkKbps: null,
    gpuPercent: null,
    temperatureC: null,
    processCount: 0,
  };
}

export async function optimizeRamUsage(): Promise<RamOptimizeResult> {
  const totalRam = os.totalmem();
  const beforeUsed = Math.max(0, totalRam - os.freemem());
  const beforePercent = Math.round((beforeUsed / totalRam) * 1000) / 10;

  const script = `
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public class MemTrim {
  [DllImport("psapi.dll")]
  public static extern bool EmptyWorkingSet(IntPtr hProcess);
}
"@
$trimmed = 0
Get-Process | ForEach-Object {
  try {
    if ($_.Handle -ne [IntPtr]::Zero) {
      if ([MemTrim]::EmptyWorkingSet($_.Handle)) { $trimmed++ }
    }
  } catch {}
}
$trimmed
`;
  let processesTrimmed = 0;
  try {
    const out = await runPowerShell(script, 15000);
    processesTrimmed = parseInt(out, 10) || 0;
  } catch {
    // ignore
  }

  await new Promise((r) => setTimeout(r, 350));
  const afterUsed = Math.max(0, totalRam - os.freemem());
  const afterPercent = Math.round((afterUsed / totalRam) * 1000) / 10;
  const freedBytes = Math.max(0, beforeUsed - afterUsed);

  return {
    beforeUsedBytes: beforeUsed,
    afterUsedBytes: afterUsed,
    beforePercent,
    afterPercent,
    freedBytes,
    processesTrimmed,
  };
}

export async function getDetailedDiskHealth(): Promise<DiskHealthInfo[]> {
  const script = `
$res = @()
try {
  $disks = Get-PhysicalDisk -ErrorAction Stop
  foreach ($d in $disks) {
    $rel = $null
    try { $rel = $d | Get-StorageReliabilityCounter -ErrorAction SilentlyContinue } catch {}
    $res += [PSCustomObject]@{
      name = $d.FriendlyName
      mediaType = [string]$d.MediaType
      busType = [string]$d.BusType
      healthStatus = [string]$d.HealthStatus
      operationalStatus = [string]$d.OperationalStatus
      sizeBytes = [double]$d.Size
      temperatureC = if ($rel -and $rel.Temperature) { [int]$rel.Temperature } else { $null }
      powerOnHours = if ($rel -and $rel.PowerOnHours) { [int]$rel.PowerOnHours } else { $null }
      wearPercent = if ($rel -and $rel.Wear -ne $null) { [int]$rel.Wear } else { $null }
      firmwareVersion = if ($d.FirmwareVersion) { $d.FirmwareVersion } else { "Unknown" }
    }
  }
} catch {}
$res | ConvertTo-Json -Compress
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
      else if (raw === 'unhealthy' || raw === 'critical') healthStatus = 'critical';
      return {
        name: String(d.name || 'Disk'),
        mediaType: String(d.mediaType || 'Unknown'),
        busType: String(d.busType || 'Unknown'),
        healthStatus,
        operationalStatus: String(d.operationalStatus || 'OK'),
        sizeBytes: Number(d.sizeBytes) || 0,
        temperatureC: d.temperatureC !== null && d.temperatureC !== undefined ? Number(d.temperatureC) : null,
        powerOnHours: d.powerOnHours !== null && d.powerOnHours !== undefined ? Number(d.powerOnHours) : null,
        wearPercent: d.wearPercent !== null && d.wearPercent !== undefined ? Number(d.wearPercent) : null,
        firmwareVersion: String(d.firmwareVersion || 'Unknown'),
      };
    });
  } catch {
    return [];
  }
}

export async function runGuidedRepairCommand(
  action: 'sfc-verify' | 'sfc-scannow' | 'dism-check' | 'dism-restore' | 'chkdsk-scan',
  elevate = false
): Promise<{ ok: boolean; output: string; requiresAdmin: boolean }> {
  const map: Record<typeof action, { cmd: string; args: string[] }> = {
    'sfc-verify': { cmd: 'sfc.exe', args: ['/verifyonly'] },
    'sfc-scannow': { cmd: 'sfc.exe', args: ['/scannow'] },
    'dism-check': { cmd: 'dism.exe', args: ['/Online', '/Cleanup-Image', '/CheckHealth'] },
    'dism-restore': { cmd: 'dism.exe', args: ['/Online', '/Cleanup-Image', '/RestoreHealth'] },
    'chkdsk-scan': { cmd: 'chkdsk.exe', args: ['C:', '/scan'] },
  };
  const spec = map[action];

  if (elevate) {
    const outFile = path.join(os.tmpdir(), `cleanpc-repair-${Date.now()}.txt`);
    const cmdLine = `${spec.cmd} ${spec.args.join(' ')} > "${outFile}" 2>&1`;
    const ps = `Start-Process -FilePath "cmd.exe" -ArgumentList '/c','${cmdLine.replace(/'/g, "''")}' -Verb RunAs -Wait`;
    try {
      await runPowerShell(ps, 300000);
      const text = fs.existsSync(outFile)
        ? fs.readFileSync(outFile, 'utf-8').replace(/\0/g, '').trim()
        : 'Elevated command completed.';
      try { fs.unlinkSync(outFile); } catch {}
      return { ok: true, output: text || 'Completed.', requiresAdmin: false };
    } catch (err) {
      return {
        ok: false,
        output: err instanceof Error ? err.message : 'Elevated operation cancelled or failed.',
        requiresAdmin: true,
      };
    }
  }

  try {
    const { stdout, stderr } = await execFileAsync(spec.cmd, spec.args, {
      timeout: 180000,
      windowsHide: true,
    });
    const text = (stdout + '\n' + stderr).replace(/\0/g, '').trim();
    return { ok: true, output: text || 'Completed.', requiresAdmin: false };
  } catch (err: unknown) {
    const e = err as { message?: string; stdout?: string; stderr?: string };
    const combined = `${e.stdout || ''} ${e.stderr || ''} ${e.message || ''}`.replace(/\0/g, '').trim();
    const needsAdmin =
      combined.includes('740') ||
      combined.toLowerCase().includes('administrator') ||
      combined.toLowerCase().includes('elevation') ||
      combined.toLowerCase().includes('command failed');
    return {
      ok: false,
      output: needsAdmin
        ? 'Administrator privileges required. Click "Run Elevated (Admin)" to run this command with UAC and preview the output here.'
        : combined,
      requiresAdmin: needsAdmin,
    };
  }
}
