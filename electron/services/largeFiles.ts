import fs from 'node:fs';
import path from 'node:path';
import type { LargeFileItem, LargeFileScanResult } from '../../src/types/cleanpc';
import { isProtectedPath } from './safety';

const SKIP_DIRS = ['windows', 'program files', 'program files (x86)', '$recycle.bin', 'system volume information', 'winsxs'];

function classifyLargeFile(ext: string, dir: string): LargeFileItem['category'] {
  const lowerExt = ext.toLowerCase();
  const lowerDir = dir.toLowerCase();
  if (['.mp4', '.mkv', '.avi', '.mov', '.wmv', '.webm', '.flv'].includes(lowerExt)) return 'Video';
  if (['.zip', '.rar', '.7z', '.tar', '.gz', '.bz2'].includes(lowerExt)) return 'Archive';
  if (['.exe', '.msi', '.msix', '.appx'].includes(lowerExt)) return 'Installer';
  if (['.iso', '.img', '.vhd', '.vhdx', '.vmdk'].includes(lowerExt)) return 'Disk Image';
  if (lowerDir.includes('\\downloads')) return 'Download';
  return 'Other';
}

export class LargeFileFinder {
  private abortController: AbortController | null = null;

  cancel(): void {
    if (this.abortController) {
      this.abortController.abort();
    }
  }

  async scan(
    targetPath: string,
    minSizeBytes = 500 * 1024 * 1024,
    minAgeDays = 0
  ): Promise<LargeFileScanResult> {
    if (this.abortController) {
      this.abortController.abort();
    }
    this.abortController = new AbortController();
    const signal = this.abortController.signal;

    const resolved = path.resolve(targetPath);
    const files: LargeFileItem[] = [];
    const now = Date.now();
    let visited = 0;

    const walk = async (dir: string, depth = 0): Promise<void> => {
      if (signal.aborted || depth > 12) return;
      const base = path.basename(dir).toLowerCase();
      if (depth > 0 && SKIP_DIRS.includes(base)) return;

      let entries: fs.Dirent[];
      try {
        entries = await fs.promises.readdir(dir, { withFileTypes: true });
      } catch {
        return;
      }

      for (const entry of entries) {
        if (signal.aborted) return;
        const full = path.join(dir, entry.name);
        if (entry.isSymbolicLink()) continue;

        if (entry.isDirectory()) {
          await walk(full, depth + 1);
        } else if (entry.isFile()) {
          visited++;
          try {
            const st = await fs.promises.stat(full);
            const ageDays = Math.floor((now - st.mtimeMs) / (1000 * 60 * 60 * 24));
            if (st.size >= minSizeBytes && ageDays >= minAgeDays && !isProtectedPath(full)) {
              const ext = path.extname(entry.name).toLowerCase();
              files.push({
                path: full,
                name: entry.name,
                directory: dir,
                sizeBytes: st.size,
                modifiedAt: st.mtime.toISOString(),
                ageDays,
                extension: ext,
                category: classifyLargeFile(ext, dir),
              });
            }
          } catch {
            // ignore
          }
          if (visited % 150 === 0) {
            await new Promise((r) => setImmediate(r));
          }
        }
      }
    };

    await walk(resolved);
    files.sort((a, b) => b.sizeBytes - a.sizeBytes);

    return {
      targetPath: resolved,
      minSizeBytes,
      minAgeDays,
      files: files.slice(0, 500),
      totalSizeBytes: files.reduce((acc, f) => acc + f.sizeBytes, 0),
      cancelled: signal.aborted,
    };
  }
}
