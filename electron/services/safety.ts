import { execFile, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

const PROTECTED_PREFIXES = [
  'c:\\windows\\system32',
  'c:\\windows\\syswow64',
  'c:\\windows\\winsxs',
  'c:\\windows\\boot',
  'c:\\windows\\servicing',
  'c:\\program files\\windows defender',
  'c:\\programdata\\microsoft\\windows defender',
];

const PROTECTED_USER_SUBFOLDERS = ['documents', 'pictures', 'videos', 'music', 'desktop'];

export function normalizeWinPath(p: string): string {
  return path.resolve(p).toLowerCase();
}

/**
 * Safety guard: prevents automated or category cleanup from ever touching
 * critical Windows directories or user personal folders.
 */
export function isProtectedPath(targetPath: string): boolean {
  const norm = normalizeWinPath(targetPath);

  for (const prefix of PROTECTED_PREFIXES) {
    if (norm === prefix || norm.startsWith(prefix + '\\')) {
      return true;
    }
  }

  // Protect root drives
  if (/^[a-z]:\\?$/i.test(norm)) {
    return true;
  }

  // Protect user personal folders from automated category cleanup
  const userProfile = process.env.USERPROFILE ? normalizeWinPath(process.env.USERPROFILE) : '';
  if (userProfile) {
    for (const sub of PROTECTED_USER_SUBFOLDERS) {
      const protectedSub = `${userProfile}\\${sub}`;
      if (norm === protectedSub || norm.startsWith(protectedSub + '\\')) {
        return true;
      }
    }
  }

  return false;
}

/**
 * Runs a PowerShell script safely without shell interpolation issues using -EncodedCommand.
 */
export async function runPowerShell(script: string, timeoutMs = 30000): Promise<string> {
  const encoded = Buffer.from(script, 'utf16le').toString('base64');
  const { stdout } = await execFileAsync(
    'powershell.exe',
    ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', encoded],
    {
      timeout: timeoutMs,
      maxBuffer: 16 * 1024 * 1024,
      windowsHide: true,
    }
  );
  return stdout.trim();
}

/**
 * Moves a batch of files to the Windows Recycle Bin using Microsoft.VisualBasic.FileIO.
 * Falls back to reporting errors rather than silently force-deleting.
 */
export async function moveFilesToRecycleBin(
  filePaths: string[]
): Promise<{ deleted: number; failed: number; recoveredBytes: number; errors: string[] }> {
  let deleted = 0;
  let failed = 0;
  let recoveredBytes = 0;
  const errors: string[] = [];

  // Process in chunks of 40 so PowerShell command stays fast and bounded
  const chunkSize = 40;
  for (let i = 0; i < filePaths.length; i += chunkSize) {
    const chunk = filePaths.slice(i, i + chunkSize).filter((p) => !isProtectedPath(p));
    if (chunk.length === 0) continue;

    const sizes = new Map<string, number>();
    for (const p of chunk) {
      try {
        const st = await fs.promises.stat(p);
        sizes.set(p, st.size);
      } catch {
        sizes.set(p, 0);
      }
    }

    const jsonPaths = JSON.stringify(chunk);
  const script = `
Add-Type -AssemblyName Microsoft.VisualBasic
$paths = '${jsonPaths.replace(/'/g, "''")}' | ConvertFrom-Json
$results = @()
foreach ($p in $paths) {
  try {
    if (Test-Path -LiteralPath $p -PathType Container) {
      [Microsoft.VisualBasic.FileIO.FileSystem]::DeleteDirectory(
        $p,
        [Microsoft.VisualBasic.FileIO.UIOption]::OnlyErrorDialogs,
        [Microsoft.VisualBasic.FileIO.RecycleOption]::SendToRecycleBin
      )
      $results += [PSCustomObject]@{ path = $p; ok = $true; err = "" }
    } elseif (Test-Path -LiteralPath $p -PathType Leaf) {
      [Microsoft.VisualBasic.FileIO.FileSystem]::DeleteFile(
        $p,
        [Microsoft.VisualBasic.FileIO.UIOption]::OnlyErrorDialogs,
        [Microsoft.VisualBasic.FileIO.RecycleOption]::SendToRecycleBin
      )
      $results += [PSCustomObject]@{ path = $p; ok = $true; err = "" }
    } else {
      $results += [PSCustomObject]@{ path = $p; ok = $false; err = "Item not found" }
    }
  } catch {
    $results += [PSCustomObject]@{ path = $p; ok = $false; err = $_.Exception.Message }
  }
}
$results | ConvertTo-Json -Compress
`;
    try {
      const out = await runPowerShell(script, 60000);
      if (out) {
        const parsed = JSON.parse(out);
        const list = Array.isArray(parsed) ? parsed : [parsed];
        for (const item of list) {
          if (item.ok) {
            deleted++;
            recoveredBytes += sizes.get(item.path) ?? 0;
          } else {
            failed++;
            if (item.err) errors.push(`${path.basename(item.path)}: ${item.err}`);
          }
        }
      }
    } catch (err) {
      failed += chunk.length;
      errors.push(err instanceof Error ? err.message : String(err));
    }
  }

  return { deleted, failed, recoveredBytes, errors: errors.slice(0, 20) };
}

/**
 * Permanently deletes safe temporary/cache files (used when Recycle Bin is bypassed or for temp caches).
 */
export async function deleteTempFilesDirectly(
  filePaths: string[]
): Promise<{ deleted: number; failed: number; recoveredBytes: number; errors: string[] }> {
  let deleted = 0;
  let failed = 0;
  let recoveredBytes = 0;
  const errors: string[] = [];

  for (const p of filePaths) {
    if (isProtectedPath(p)) {
      failed++;
      errors.push(`Blocked protected path: ${p}`);
      continue;
    }
    try {
      const st = await fs.promises.stat(p);
      await fs.promises.unlink(p);
      deleted++;
      recoveredBytes += st.size;
    } catch (err) {
      failed++;
      if (errors.length < 20) {
        errors.push(`${path.basename(p)}: ${err instanceof Error ? err.message : String(err)}`);
      }
    }
  }

  return { deleted, failed, recoveredBytes, errors };
}

export async function emptyWindowsRecycleBin(): Promise<{ ok: boolean; error?: string }> {
  try {
    await runPowerShell('Clear-RecycleBin -Force -ErrorAction Stop', 45000);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

export function openInExplorer(targetPath: string): void {
  const resolved = path.resolve(targetPath);
  if (fs.existsSync(resolved) && fs.statSync(resolved).isFile()) {
    spawn('explorer.exe', ['/select,', resolved], { detached: true, stdio: 'ignore' }).unref();
  } else {
    spawn('explorer.exe', [resolved], { detached: true, stdio: 'ignore' }).unref();
  }
}

export function openWindowsSettingsUri(uri: string): void {
  spawn('cmd.exe', ['/c', 'start', '', uri], { detached: true, stdio: 'ignore', windowsHide: true }).unref();
}
