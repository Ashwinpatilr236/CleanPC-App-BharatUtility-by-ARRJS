import fs from 'node:fs';
import path from 'node:path';
import type {
  BsodDumpItem,
  HealthSeverity,
  PrivacySettingStatus,
  SecurityIncident,
  SecurityOverviewData,
  WindowsEventItem,
} from '../../src/types/cleanpc';
import { runPowerShell } from './safety';

export async function getSecurityOverview(): Promise<SecurityOverviewData> {
  const script = `
$defAv = $false; $defRt = $false; $defCloud = $false; $sigVer = "Unknown"; $sigAge = $null; $lastScan = $null
try {
  $mp = Get-MpComputerStatus -ErrorAction Stop
  $defAv = [bool]$mp.AntivirusEnabled
  $defRt = [bool]$mp.RealTimeProtectionEnabled
  $defCloud = [bool]($mp.IoavProtectionEnabled)
  $sigVer = [string]$mp.AntivirusSignatureVersion
  $sigAge = [int]$mp.AntivirusSignatureAge
  if ($mp.QuickScanEndTime) { $lastScan = $mp.QuickScanEndTime.ToString("o") }
} catch {}

$fwDom = $true; $fwPriv = $true; $fwPub = $true
try {
  $fws = Get-NetFirewallProfile -ErrorAction Stop
  foreach ($f in $fws) {
    if ($f.Name -eq "Domain") { $fwDom = [bool]$f.Enabled }
    if ($f.Name -eq "Private") { $fwPriv = [bool]$f.Enabled }
    if ($f.Name -eq "Public") { $fwPub = [bool]$f.Enabled }
  }
} catch {}

$uac = $true
try {
  $uacVal = (Get-ItemProperty "HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Policies\\System" -Name EnableLUA -ErrorAction Stop).EnableLUA
  $uac = ($uacVal -eq 1)
} catch {}

$smartScreen = "Enabled"
try {
  $ss = (Get-ItemProperty "HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Explorer" -Name SmartScreenEnabled -ErrorAction SilentlyContinue).SmartScreenEnabled
  if ($ss) { $smartScreen = [string]$ss }
} catch {}

$secBoot = "Unavailable"
try { $secBoot = if (Confirm-SecureBootUEFI) { "Enabled" } else { "Disabled" } } catch {}

$tpm = $false
try { $tpm = [bool](Get-Tpm -ErrorAction Stop).TpmPresent } catch {}

$failedLogins = 0
try {
  $ev = Get-WinEvent -FilterHashtable @{LogName='Security'; Id=4625; StartTime=(Get-Date).AddDays(-7)} -MaxEvents 20 -ErrorAction Stop
  $failedLogins = @($ev).Count
} catch {}

[PSCustomObject]@{
  defAv = $defAv; defRt = $defRt; defCloud = $defCloud; sigVer = $sigVer; sigAge = $sigAge; lastScan = $lastScan
  fwDom = $fwDom; fwPriv = $fwPriv; fwPub = $fwPub
  uac = $uac; smartScreen = $smartScreen; secBoot = $secBoot; tpm = $tpm; failedLogins = $failedLogins
} | ConvertTo-Json -Compress
`;

  const now = new Date().toISOString();
  const incidents: SecurityIncident[] = [];

  try {
    const out = await runPowerShell(script, 20000);
    if (out) {
      const p = JSON.parse(out);
      const defStatus: HealthSeverity = p.defAv && p.defRt ? 'healthy' : p.defAv ? 'warning' : 'critical';
      const fwStatus: HealthSeverity = p.fwDom && p.fwPriv && p.fwPub ? 'healthy' : 'warning';

      if (!p.defRt) {
        incidents.push({
          id: 'inc-defender-rt',
          severity: 'Critical',
          timestamp: now,
          source: 'Microsoft Defender',
          description: 'Real-time antivirus protection is disabled or unavailable.',
          evidence: `AntivirusEnabled=${p.defAv}, RealTimeProtectionEnabled=${p.defRt}`,
          whyItMatters: 'Without real-time protection, malware can execute unchecked.',
          recommendedAction: 'Open Windows Security and enable Microsoft Defender real-time protection.',
          acknowledged: false,
          settingsUri: 'windowsdefender://threat',
        });
      }

      if (p.sigAge !== null && Number(p.sigAge) > 7) {
        incidents.push({
          id: 'inc-defender-sig',
          severity: 'Medium',
          timestamp: now,
          source: 'Microsoft Defender',
          description: `Security intelligence definitions are ${p.sigAge} days old.`,
          evidence: `SignatureVersion=${p.sigVer}, Age=${p.sigAge}d`,
          whyItMatters: 'Outdated definitions reduce protection against newly discovered threats.',
          recommendedAction: 'Update Microsoft Defender definitions via Windows Security or Windows Update.',
          acknowledged: false,
          settingsUri: 'windowsdefender://threat',
        });
      }

      if (!p.fwDom || !p.fwPriv || !p.fwPub) {
        incidents.push({
          id: 'inc-firewall',
          severity: 'High',
          timestamp: now,
          source: 'Windows Firewall',
          description: 'One or more Windows Firewall profiles are disabled.',
          evidence: `Domain=${p.fwDom}, Private=${p.fwPriv}, Public=${p.fwPub}`,
          whyItMatters: 'Disabled firewall profiles expose network ports to untrusted traffic.',
          recommendedAction: 'Enable all Windows Firewall profiles in Windows Security.',
          acknowledged: false,
          settingsUri: 'windowsdefender://network',
        });
      }

      if (!p.uac) {
        incidents.push({
          id: 'inc-uac',
          severity: 'High',
          timestamp: now,
          source: 'User Account Control',
          description: 'User Account Control (UAC) is disabled.',
          evidence: 'EnableLUA=0',
          whyItMatters: 'Apps may gain administrative privileges without prompting you.',
          recommendedAction: 'Enable UAC in Windows Security / Control Panel.',
          acknowledged: false,
        });
      }

      if (Number(p.failedLogins) >= 5) {
        incidents.push({
          id: 'inc-failed-logins',
          severity: 'Medium',
          timestamp: now,
          source: 'Windows Security Log (Event 4625)',
          description: `${p.failedLogins} failed sign-in attempt(s) recorded in the last 7 days.`,
          evidence: `Event ID 4625 count=${p.failedLogins}`,
          whyItMatters: 'Repeated failed sign-ins can indicate password guessing or misconfigured network credentials.',
          recommendedAction: 'Review recent sign-in activity and ensure strong account passwords.',
          acknowledged: false,
        });
      }

      return {
        defender: {
          antivirusEnabled: Boolean(p.defAv),
          realTimeProtection: Boolean(p.defRt),
          cloudProtection: Boolean(p.defCloud),
          signatureVersion: String(p.sigVer || 'Unknown'),
          signatureAgeDays: p.sigAge !== null ? Number(p.sigAge) : null,
          lastQuickScan: p.lastScan ? String(p.lastScan) : null,
          status: defStatus,
        },
        firewall: {
          domainEnabled: Boolean(p.fwDom),
          privateEnabled: Boolean(p.fwPriv),
          publicEnabled: Boolean(p.fwPub),
          status: fwStatus,
        },
        uacEnabled: Boolean(p.uac),
        smartScreenStatus: String(p.smartScreen || 'Unknown'),
        secureBootStatus: String(p.secBoot || 'Unavailable'),
        tpmPresent: Boolean(p.tpm),
        recentFailedLogins: Number(p.failedLogins) || 0,
        incidents,
      };
    }
  } catch {
    // fallback
  }

  return {
    defender: {
      antivirusEnabled: false,
      realTimeProtection: false,
      cloudProtection: false,
      signatureVersion: 'Unknown',
      signatureAgeDays: null,
      lastQuickScan: null,
      status: 'unknown',
    },
    firewall: {
      domainEnabled: true,
      privateEnabled: true,
      publicEnabled: true,
      status: 'unknown',
    },
    uacEnabled: true,
    smartScreenStatus: 'Unknown',
    secureBootStatus: 'Unavailable',
    tpmPresent: false,
    recentFailedLogins: 0,
    incidents: [],
  };
}

export async function getWindowsEvents(
  levelFilter: 'all' | 'critical-error' | 'warning' = 'critical-error'
): Promise<WindowsEventItem[]> {
  const levels = levelFilter === 'critical-error' ? '1,2' : levelFilter === 'warning' ? '1,2,3' : '1,2,3,4';
  const script = `
Get-WinEvent -FilterHashtable @{LogName=@('System','Application'); Level=@(${levels})} -MaxEvents 80 -ErrorAction SilentlyContinue | ForEach-Object {
  $lvl = switch ($_.Level) {
    1 { "Critical" }
    2 { "Error" }
    3 { "Warning" }
    default { "Information" }
  }
  [PSCustomObject]@{
    id = [int]$_.Id
    level = $lvl
    timestamp = $_.TimeCreated.ToString("o")
    source = $_.ProviderName
    logName = $_.LogName
    message = if ($_.Message) { ($_.Message -split "\`n")[0].Trim() } else { "No message" }
  }
} | ConvertTo-Json -Compress
`;
  try {
    const out = await runPowerShell(script, 15000);
    if (!out) return [];
    const parsed = JSON.parse(out);
    const list = Array.isArray(parsed) ? parsed : [parsed];
    return list.map((e) => ({
      id: Number(e.id) || 0,
      level: e.level || 'Information',
      timestamp: String(e.timestamp || new Date().toISOString()),
      source: String(e.source || 'Windows'),
      logName: String(e.logName || 'System'),
      message: String(e.message || ''),
    }));
  } catch {
    return [];
  }
}

export async function getBsodDumps(): Promise<BsodDumpItem[]> {
  const winDir = process.env.SystemRoot || 'C:\\Windows';
  const dumps: BsodDumpItem[] = [];

  const minidumpDir = path.join(winDir, 'Minidump');
  if (fs.existsSync(minidumpDir)) {
    try {
      for (const f of fs.readdirSync(minidumpDir)) {
        if (f.toLowerCase().endsWith('.dmp')) {
          const full = path.join(minidumpDir, f);
          const st = fs.statSync(full);
          dumps.push({
            fileName: f,
            path: full,
            sizeBytes: st.size,
            timestamp: st.mtime.toISOString(),
            type: 'Minidump',
          });
        }
      }
    } catch {
      // access denied
    }
  }

  const memDump = path.join(winDir, 'MEMORY.DMP');
  if (fs.existsSync(memDump)) {
    try {
      const st = fs.statSync(memDump);
      dumps.push({
        fileName: 'MEMORY.DMP',
        path: memDump,
        sizeBytes: st.size,
        timestamp: st.mtime.toISOString(),
        type: 'MemoryDump',
      });
    } catch {
      // ignore
    }
  }

  dumps.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
  return dumps;
}

export async function getPrivacySettingsOverview(): Promise<PrivacySettingStatus[]> {
  const script = `
function Get-Consent($cap) {
  $p = "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\CapabilityAccessManager\\ConsentStore\\$cap"
  if (Test-Path $p) {
    $v = (Get-ItemProperty $p -Name Value -ErrorAction SilentlyContinue).Value
    if ($v) { return [string]$v }
  }
  return "Unknown"
}
[PSCustomObject]@{
  camera = Get-Consent "webcam"
  mic = Get-Consent "microphone"
  location = Get-Consent "location"
} | ConvertTo-Json -Compress
`;
  let cam = 'Unknown';
  let mic = 'Unknown';
  let loc = 'Unknown';
  try {
    const out = await runPowerShell(script, 10000);
    if (out) {
      const p = JSON.parse(out);
      cam = String(p.camera || 'Unknown');
      mic = String(p.mic || 'Unknown');
      loc = String(p.location || 'Unknown');
    }
  } catch {
    // ignore
  }

  return [
    {
      id: 'camera',
      name: 'Camera Access',
      description: 'Controls whether desktop and Store apps can access your webcam.',
      status: cam,
      settingsUri: 'ms-settings:privacy-webcam',
    },
    {
      id: 'microphone',
      name: 'Microphone Access',
      description: 'Controls which applications can listen to your microphone.',
      status: mic,
      settingsUri: 'ms-settings:privacy-microphone',
    },
    {
      id: 'location',
      name: 'Location Services',
      description: 'Controls whether Windows and apps can determine your geographic location.',
      status: loc,
      settingsUri: 'ms-settings:privacy-location',
    },
    {
      id: 'background',
      name: 'Background App Permissions',
      description: 'Manage which apps can run tasks in the background.',
      status: 'Manage in Windows Settings',
      settingsUri: 'ms-settings:appsfeatures',
    },
  ];
}
