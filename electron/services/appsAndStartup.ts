import { app } from 'electron';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import type { AppCategory, InstalledApp, StartupEntry } from '../../src/types/cleanpc';
import { openWindowsSettingsUri, runPowerShell } from './safety';

const PROTECTED_PUBLISHERS = ['microsoft corporation', 'intel', 'amd', 'nvidia', 'realtek'];
const PROTECTED_STARTUP_NAMES = ['securityhealth', 'windows defender', 'onedrive', 'ctfmon', 'realtek'];

function classifyApp(name: string, publisher: string, isSys: boolean): AppCategory {
  if (isSys) return 'System Applications';
  const n = name.toLowerCase();
  const p = publisher.toLowerCase();
  if (n.includes('chrome') || n.includes('edge') || n.includes('firefox') || n.includes('brave') || n.includes('opera')) {
    return 'Browsers';
  }
  if (n.includes('code') || n.includes('git') || n.includes('node') || n.includes('python') || n.includes('rust') || n.includes('docker') || n.includes('studio') || n.includes('sdk')) {
    return 'Development Tools';
  }
  if (n.includes('defender') || n.includes('antivirus') || n.includes('security') || n.includes('vpn') || n.includes('firewall')) {
    return 'Security Software';
  }
  if (n.includes('office') || n.includes('word') || n.includes('excel') || n.includes('notion') || n.includes('obsidian') || n.includes('acrobat') || n.includes('teams') || n.includes('zoom')) {
    return 'Productivity';
  }
  if (n.includes('vlc') || n.includes('spotify') || n.includes('obs') || n.includes('media') || n.includes('player') || n.includes('steam') || n.includes('game')) {
    return 'Media & Entertainment';
  }
  if (n.includes('7-zip') || n.includes('winrar') || n.includes('cleanpc') || n.includes('powertoys') || n.includes('utility') || p.includes('arrjs')) {
    return 'Utilities';
  }
  return 'Other Applications';
}

function cleanIconOrExePath(raw: string | null): string | null {
  if (!raw) return null;
  let cleaned = raw.trim().replace(/^"/, '').replace(/".*$/, '');
  const commaIdx = cleaned.indexOf(',');
  if (commaIdx > 0) cleaned = cleaned.slice(0, commaIdx);
  cleaned = cleaned.replace(/^"|"$/g, '').trim();
  if (cleaned && fs.existsSync(cleaned)) return cleaned;
  return null;
}

export async function getInstalledApps(): Promise<InstalledApp[]> {
  const script = `
$paths = @(
  'HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*',
  'HKLM:\\SOFTWARE\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*',
  'HKCU:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*'
)
$apps = Get-ItemProperty $paths -ErrorAction SilentlyContinue | Where-Object { $_.DisplayName -and $_.DisplayName.Trim() -ne '' } | ForEach-Object {
  $sz = if ($_.EstimatedSize) { [double]$_.EstimatedSize * 1024 } else { $null }
  [PSCustomObject]@{
    id = $_.PSChildName
    name = $_.DisplayName.Trim()
    publisher = if ($_.Publisher) { $_.Publisher.Trim() } else { "Unknown Publisher" }
    version = if ($_.DisplayVersion) { $_.DisplayVersion.Trim() } else { "" }
    installDate = if ($_.InstallDate) { $_.InstallDate.Trim() } else { "" }
    sizeBytes = $sz
    installLocation = if ($_.InstallLocation) { $_.InstallLocation.Trim() } else { $null }
    displayIcon = if ($_.DisplayIcon) { $_.DisplayIcon.Trim() } else { $null }
    uninstallCommand = if ($_.UninstallString) { $_.UninstallString } else { $null }
    systemComponent = if ($_.SystemComponent -eq 1) { $true } else { $false }
    registryKey = $_.PSPath
  }
}
$apps | Sort-Object name -Unique | ConvertTo-Json -Compress
`;

  try {
    const out = await runPowerShell(script, 20000);
    if (!out) return [];
    const parsed = JSON.parse(out);
    const list = Array.isArray(parsed) ? parsed : [parsed];

    const apps: InstalledApp[] = [];
    for (const a of list) {
      const name = String(a.name || '');
      const publisher = String(a.publisher || 'Unknown Publisher');
      const lowerName = name.toLowerCase();
      const lowerPub = publisher.toLowerCase();

      const isSystemComponent =
        Boolean(a.systemComponent) ||
        lowerName.includes('visual c++') ||
        lowerName.includes('.net') ||
        lowerName.includes('driver') ||
        lowerName.includes('security') ||
        lowerName.includes('defender') ||
        PROTECTED_PUBLISHERS.some(
          (p) =>
            lowerPub.includes(p) &&
            (lowerName.includes('runtime') || lowerName.includes('redistributable') || lowerName.includes('driver'))
        );

      const sizeBytes = a.sizeBytes !== null && a.sizeBytes !== undefined ? Number(a.sizeBytes) : null;

      let potentialNote: string | null = null;
      if (!isSystemComponent) {
        if (sizeBytes && sizeBytes > 2 * 1024 * 1024 * 1024) {
          potentialNote = 'Large application (>2 GB) — review if still needed';
        } else if (
          lowerName.includes('toolbar') ||
          lowerName.includes('mcafee') ||
          lowerName.includes('norton') ||
          lowerName.includes('bonjour')
        ) {
          potentialNote = 'Often pre-installed / bundled — review if you use it';
        }
      }

      let installDate = String(a.installDate || '');
      if (/^\d{8}$/.test(installDate)) {
        installDate = `${installDate.slice(0, 4)}-${installDate.slice(4, 6)}-${installDate.slice(6, 8)}`;
      }

      const exePath = cleanIconOrExePath(a.displayIcon ? String(a.displayIcon) : null);
      let iconDataUrl: string | null = null;
      if (exePath && app?.getFileIcon) {
        try {
          const img = await app.getFileIcon(exePath, { size: 'normal' });
          if (!img.isEmpty()) iconDataUrl = img.toDataURL();
        } catch {
          iconDataUrl = null;
        }
      }

      apps.push({
        id: String(a.id || name),
        name,
        publisher,
        version: String(a.version || '—'),
        installDate: installDate || '—',
        sizeBytes,
        installLocation: a.installLocation ? String(a.installLocation) : null,
        executablePath: exePath,
        iconDataUrl,
        category: classifyApp(name, publisher, isSystemComponent),
        uninstallCommand: a.uninstallCommand ? String(a.uninstallCommand) : null,
        canUninstall: Boolean(a.uninstallCommand) && !isSystemComponent,
        isSystemComponent,
        potentialNote,
        registryKey: String(a.registryKey || ''),
      });
    }
    return apps;
  } catch {
    return [];
  }
}

export function launchOfficialUninstaller(uninstallCommand: string | null): { launched: boolean; method: string } {
  if (!uninstallCommand) {
    openWindowsSettingsUri('ms-settings:appsfeatures');
    return { launched: true, method: 'Opened Windows Apps & Features settings' };
  }

  try {
    const trimmed = uninstallCommand.trim();
    let exe = '';
    let args: string[] = [];

    if (trimmed.startsWith('"')) {
      const endQuote = trimmed.indexOf('"', 1);
      if (endQuote > 1) {
        exe = trimmed.slice(1, endQuote);
        const rest = trimmed.slice(endQuote + 1).trim();
        if (rest) args = rest.match(/(?:[^\s"]+|"[^"]*")+/g) || [];
      }
    } else if (/\.exe\b/i.test(trimmed)) {
      const match = trimmed.match(/^(.+?\.exe)\b(.*)$/i);
      if (match) {
        exe = match[1].trim();
        const rest = match[2].trim();
        if (rest) args = rest.match(/(?:[^\s"]+|"[^"]*")+/g) || [];
      }
    }

    if (exe && (fs.existsSync(exe) || exe.toLowerCase().includes('msiexec'))) {
      spawn(exe, args, {
        detached: true,
        stdio: 'ignore',
        windowsHide: false,
      }).unref();
      return { launched: true, method: 'Launched official application uninstaller' };
    }

    // Fallback for shell/rundll32/etc. commands
    spawn('cmd.exe', ['/c', trimmed], {
      detached: true,
      stdio: 'ignore',
      windowsHide: true,
    }).unref();
    return { launched: true, method: 'Launched official application uninstaller' };
  } catch {
    openWindowsSettingsUri('ms-settings:appsfeatures');
    return { launched: true, method: 'Opened Windows Apps & Features settings' };
  }
}

export async function getStartupEntries(): Promise<StartupEntry[]> {
  const script = `
$entries = @()

function Get-RunEntries($hiveName, $regPath, $approvedPath, $locLabel) {
  if (-not (Test-Path $regPath)) { return @() }
  $props = Get-ItemProperty -Path $regPath -ErrorAction SilentlyContinue
  $approvedProps = if (Test-Path $approvedPath) { Get-ItemProperty -Path $approvedPath -ErrorAction SilentlyContinue } else { $null }
  $res = @()
  foreach ($p in $props.PSObject.Properties) {
    if ($p.Name -in @('PSPath','PSParentPath','PSChildName','PSDrive','PSProvider')) { continue }
    $enabled = $true
    if ($approvedProps -and $approvedProps.PSObject.Properties[$p.Name]) {
      $bytes = $approvedProps.($p.Name)
      if ($bytes -is [byte[]] -and $bytes.Length -ge 1) {
        $enabled = ($bytes[0] -eq 2 -or $bytes[0] -eq 0)
      }
    }
    $res += [PSCustomObject]@{
      id = "$hiveName::$($p.Name)"
      name = $p.Name
      command = [string]$p.Value
      location = $locLabel
      enabled = $enabled
      hive = $hiveName
      subKey = "Software\\Microsoft\\Windows\\CurrentVersion\\Run"
    }
  }
  return $res
}

$entries += Get-RunEntries "HKCU" "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Run" "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\StartupApproved\\Run" "Registry (Current User)"
$entries += Get-RunEntries "HKLM" "HKLM:\\Software\\Microsoft\\Windows\\CurrentVersion\\Run" "HKLM:\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\StartupApproved\\Run" "Registry (All Users)"

$entries | ConvertTo-Json -Compress
`;

  const result: StartupEntry[] = [];

  try {
    const out = await runPowerShell(script, 15000);
    if (out) {
      const parsed = JSON.parse(out);
      const list = Array.isArray(parsed) ? parsed : [parsed];
      for (const item of list) {
        const name = String(item.name || '');
        const lower = name.toLowerCase();
        const isEssential = PROTECTED_STARTUP_NAMES.some((p) => lower.includes(p));
        const hive = item.hive === 'HKLM' ? 'HKLM' : 'HKCU';
        result.push({
          id: String(item.id || name),
          name,
          command: String(item.command || ''),
          location: String(item.location || 'Registry'),
          publisher: item.command?.toLowerCase().includes('microsoft') ? 'Microsoft' : 'Third-Party / Local',
          enabled: Boolean(item.enabled),
          impact: lower.includes('steam') || lower.includes('discord') || lower.includes('teams') || lower.includes('adobe') ? 'High' : 'Medium',
          canToggle: !isEssential && hive === 'HKCU',
          isEssential,
          registryHive: hive,
          registrySubKey: String(item.subKey || ''),
        });
      }
    }
  } catch {
    // ignore
  }

  const userStartup = path.join(process.env.APPDATA || '', 'Microsoft', 'Windows', 'Start Menu', 'Programs', 'Startup');
  if (fs.existsSync(userStartup)) {
    try {
      const files = fs.readdirSync(userStartup);
      for (const f of files) {
        if (f.toLowerCase() === 'desktop.ini') continue;
        const full = path.join(userStartup, f);
        const isDisabled = f.toLowerCase().endsWith('.disabled');
        result.push({
          id: `folder::${f}`,
          name: f.replace(/\.lnk(\.disabled)?$/i, ''),
          command: full,
          location: 'Startup Folder (User)',
          publisher: 'User Shortcut',
          enabled: !isDisabled,
          impact: 'Low',
          canToggle: true,
          isEssential: false,
          startupFilePath: full,
        });
      }
    } catch {
      // ignore
    }
  }

  return result;
}

export async function toggleStartupEntry(entry: StartupEntry, enable: boolean): Promise<{ ok: boolean; error?: string }> {
  if (entry.isEssential) {
    return { ok: false, error: 'Essential Windows startup entries cannot be disabled.' };
  }

  if (entry.startupFilePath) {
    try {
      const cur = entry.startupFilePath;
      if (enable && cur.endsWith('.disabled')) {
        fs.renameSync(cur, cur.slice(0, -'.disabled'.length));
      } else if (!enable && !cur.endsWith('.disabled')) {
        fs.renameSync(cur, `${cur}.disabled`);
      }
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  }

  if (entry.registryHive === 'HKCU') {
    const valByte = enable ? '2' : '3';
    const safeName = entry.name.replace(/'/g, "''");
    const script = `
$path = "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\StartupApproved\\Run"
if (-not (Test-Path $path)) { New-Item -Path $path -Force | Out-Null }
$bytes = [byte[]](${valByte},0,0,0,0,0,0,0,0,0,0,0)
Set-ItemProperty -Path $path -Name '${safeName}' -Value $bytes -Type Binary -Force
`;
    try {
      await runPowerShell(script, 10000);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  }

  return {
    ok: false,
    error: 'System-wide (HKLM) startup items require Task Manager or Administrator elevation.',
  };
}
