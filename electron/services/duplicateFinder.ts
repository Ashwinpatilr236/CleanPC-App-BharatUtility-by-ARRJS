import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { DuplicateFileEntry, DuplicateGroup, DuplicateScanResult } from '../../src/types/cleanpc';
import { moveFilesToRecycleBin, normalizeWinPath } from './safety';

const SKIP_DIRS = ['windows', 'program files', 'program files (x86)', '$recycle.bin', 'system volume information', 'node_modules', '.git'];

async function computePartialHash(filePath: string, size: number): Promise<string> {
  const chunkSize = 8192;
  const fh = await fs.promises.open(filePath, 'r');
  try {
    const hash = crypto.createHash('sha256');
    const bufStart = Buffer.alloc(Math.min(chunkSize, size));
    await fh.read(bufStart, 0, bufStart.length, 0);
    hash.update(bufStart);

    if (size > chunkSize * 2) {
      const bufEnd = Buffer.alloc(chunkSize);
      await fh.read(bufEnd, 0, chunkSize, size - chunkSize);
      hash.update(bufEnd);
    }
    return hash.digest('hex');
  } finally {
    await fh.close();
  }
}

function computeFullSha256(filePath: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash('sha256');
    const stream = fs.createReadStream(filePath, { highWaterMark: 64 * 1024 });
    stream.on('data', (chunk) => hash.update(chunk));
    stream.on('end', () => resolve(hash.digest('hex')));
    stream.on('error', reject);
  });
}

export class DuplicateFinder {
  private abortController: AbortController | null = null;

  cancel(): void {
    if (this.abortController) {
      this.abortController.abort();
    }
  }

  async findDuplicates(
    targetPath: string,
    minSizeBytes = 1024 * 100, // default 100 KB
    onProgress?: (info: { phase: string; filesScanned: number; currentDir: string }) => void
  ): Promise<DuplicateScanResult> {
    if (this.abortController) {
      this.abortController.abort();
    }
    this.abortController = new AbortController();
    const signal = this.abortController.signal;

    const startTime = Date.now();
    const resolved = path.resolve(targetPath);
    const sizeMap = new Map<number, DuplicateFileEntry[]>();
    let filesScanned = 0;

    const walk = async (dir: string, depth = 0): Promise<void> => {
      if (signal.aborted || depth > 14) return;
      const baseName = path.basename(dir).toLowerCase();
      if (depth > 0 && SKIP_DIRS.includes(baseName)) return;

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
          try {
            const st = await fs.promises.stat(full);
            filesScanned++;
            if (st.size >= minSizeBytes) {
              const list = sizeMap.get(st.size) || [];
              list.push({
                path: full,
                name: entry.name,
                directory: dir,
                sizeBytes: st.size,
                modifiedAt: st.mtime.toISOString(),
                createdAt: st.birthtime.toISOString(),
              });
              sizeMap.set(st.size, list);
            }
          } catch {
            // ignore locked files
          }

          if (filesScanned % 100 === 0) {
            onProgress?.({ phase: 'Scanning file sizes', filesScanned, currentDir: dir });
            await new Promise((r) => setImmediate(r));
          }
        }
      }
    };

    await walk(resolved);

    const groups: DuplicateGroup[] = [];
    let groupIdx = 0;

    if (!signal.aborted) {
      const sizeCandidates = Array.from(sizeMap.entries()).filter(([, list]) => list.length > 1);
      onProgress?.({ phase: 'Computing cryptographic hashes', filesScanned, currentDir: resolved });

      for (const [sizeBytes, files] of sizeCandidates) {
        if (signal.aborted) break;

        // Stage 2: partial hash
        const partialMap = new Map<string, DuplicateFileEntry[]>();
        for (const f of files) {
          if (signal.aborted) break;
          try {
            const ph = await computePartialHash(f.path, sizeBytes);
            const list = partialMap.get(ph) || [];
            list.push(f);
            partialMap.set(ph, list);
          } catch {
            // skip unreadable
          }
        }

        // Stage 3: full SHA-256 for partial-hash collisions
        for (const [, partialMatches] of partialMap.entries()) {
          if (signal.aborted) break;
          if (partialMatches.length < 2) continue;

          const fullMap = new Map<string, DuplicateFileEntry[]>();
          for (const f of partialMatches) {
            if (signal.aborted) break;
            try {
              const fullHash = await computeFullSha256(f.path);
              const list = fullMap.get(fullHash) || [];
              list.push(f);
              fullMap.set(fullHash, list);
            } catch {
              // skip unreadable
            }
          }

          for (const [hash, exactMatches] of fullMap.entries()) {
            if (exactMatches.length > 1) {
              groupIdx++;
              groups.push({
                id: `dup_${groupIdx}_${hash.slice(0, 8)}`,
                hash,
                sizeBytes,
                potentialSavingsBytes: sizeBytes * (exactMatches.length - 1),
                files: exactMatches,
              });
            }
          }
        }
      }
    }

    groups.sort((a, b) => b.potentialSavingsBytes - a.potentialSavingsBytes);

    const totalDuplicateFiles = groups.reduce((acc, g) => acc + g.files.length - 1, 0);
    const totalPotentialSavingsBytes = groups.reduce((acc, g) => acc + g.potentialSavingsBytes, 0);

    return {
      targetPath: resolved,
      filesScanned,
      groups,
      totalDuplicateFiles,
      totalPotentialSavingsBytes,
      cancelled: signal.aborted,
      durationMs: Date.now() - startTime,
    };
  }
}

/**
 * Deletes user-selected duplicate files while strictly enforcing that
 * at least one copy in every group is retained.
 */
export async function deleteSelectedDuplicates(
  groups: DuplicateGroup[],
  selectedPathsToDelete: string[]
): Promise<{ deleted: number; failed: number; recoveredBytes: number; errors: string[] }> {
  const deleteSet = new Set(selectedPathsToDelete.map(normalizeWinPath));
  const safeToDelete: string[] = [];
  const errors: string[] = [];

  for (const group of groups) {
    const remaining = group.files.filter((f) => !deleteSet.has(normalizeWinPath(f.path)));
    if (remaining.length === 0 && group.files.length > 0) {
      // Safety rule: never delete all copies in a group
      const kept = group.files[0];
      errors.push(`Safety block: Retained at least one copy (${kept.name}) in group ${group.id}.`);
      for (const f of group.files.slice(1)) {
        if (deleteSet.has(normalizeWinPath(f.path))) {
          safeToDelete.push(f.path);
        }
      }
    } else {
      for (const f of group.files) {
        if (deleteSet.has(normalizeWinPath(f.path))) {
          safeToDelete.push(f.path);
        }
      }
    }
  }

  if (safeToDelete.length === 0) {
    return { deleted: 0, failed: 0, recoveredBytes: 0, errors };
  }

  const res = await moveFilesToRecycleBin(safeToDelete);
  return {
    deleted: res.deleted,
    failed: res.failed,
    recoveredBytes: res.recoveredBytes,
    errors: [...errors, ...res.errors],
  };
}
