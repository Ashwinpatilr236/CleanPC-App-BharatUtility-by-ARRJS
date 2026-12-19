import fs from 'node:fs';
import path from 'node:path';
import type {
  FileTypeBreakdown,
  FolderEntry,
  ScanFileItem,
  StorageAnalysisResult,
} from '../../src/types/cleanpc';

const TYPE_GROUPS: { category: string; exts: string[] }[] = [
  { category: 'Videos', exts: ['.mp4', '.mkv', '.avi', '.mov', '.wmv', '.flv', '.webm', '.m4v'] },
  { category: 'Images', exts: ['.jpg', '.jpeg', '.png', '.gif', '.bmp', '.webp', '.svg', '.heic', '.raw'] },
  { category: 'Audio', exts: ['.mp3', '.wav', '.flac', '.aac', '.ogg', '.m4a', '.wma'] },
  { category: 'Archives & Disk Images', exts: ['.zip', '.rar', '.7z', '.tar', '.gz', '.iso', '.img', '.vhd', '.vhdx'] },
  { category: 'Installers & Executables', exts: ['.exe', '.msi', '.msix', '.dll', '.sys', '.appx'] },
  { category: 'Documents', exts: ['.pdf', '.doc', '.docx', '.xls', '.xlsx', '.ppt', '.pptx', '.txt', '.csv', '.md'] },
  { category: 'Code & Databases', exts: ['.ts', '.tsx', '.js', '.py', '.rs', '.json', '.db', '.sqlite', '.sql', '.log'] },
];

function classifyExt(ext: string): string {
  const lower = ext.toLowerCase();
  for (const g of TYPE_GROUPS) {
    if (g.exts.includes(lower)) return g.category;
  }
  return 'Other';
}

export async function analyzeStoragePath(targetPath: string, maxDepth = 5): Promise<StorageAnalysisResult> {
  const resolved = path.resolve(targetPath);
  let accessDeniedCount = 0;

  const typeStats = new Map<string, { sizeBytes: number; fileCount: number; exts: Set<string> }>();
  const largestFiles: ScanFileItem[] = [];

  const pushLargest = (item: ScanFileItem) => {
    if (largestFiles.length < 50) {
      largestFiles.push(item);
      if (largestFiles.length === 50) {
        largestFiles.sort((a, b) => b.sizeBytes - a.sizeBytes);
      }
    } else if (item.sizeBytes > largestFiles[largestFiles.length - 1].sizeBytes) {
      largestFiles[largestFiles.length - 1] = item;
      largestFiles.sort((a, b) => b.sizeBytes - a.sizeBytes);
    }
  };

  let yieldedCounter = 0;

  const measureDir = async (
    dir: string,
    depth: number
  ): Promise<{ sizeBytes: number; fileCount: number; folderCount: number; denied: boolean }> => {
    if (depth > maxDepth) {
      return { sizeBytes: 0, fileCount: 0, folderCount: 0, denied: false };
    }

    let entries: fs.Dirent[];
    try {
      entries = await fs.promises.readdir(dir, { withFileTypes: true });
    } catch {
      accessDeniedCount++;
      return { sizeBytes: 0, fileCount: 0, folderCount: 0, denied: true };
    }

    let sizeBytes = 0;
    let fileCount = 0;
    let folderCount = 0;

    for (const entry of entries) {
      if (entry.isSymbolicLink()) continue;
      const full = path.join(dir, entry.name);

      if (entry.isDirectory()) {
        folderCount++;
        const sub = await measureDir(full, depth + 1);
        sizeBytes += sub.sizeBytes;
        fileCount += sub.fileCount;
        folderCount += sub.folderCount;
      } else if (entry.isFile()) {
        try {
          const st = await fs.promises.stat(full);
          sizeBytes += st.size;
          fileCount++;
          const ext = path.extname(entry.name).toLowerCase();
          const cat = classifyExt(ext);
          const cur = typeStats.get(cat) || { sizeBytes: 0, fileCount: 0, exts: new Set<string>() };
          cur.sizeBytes += st.size;
          cur.fileCount++;
          if (ext) cur.exts.add(ext);
          typeStats.set(cat, cur);

          pushLargest({
            path: full,
            name: entry.name,
            sizeBytes: st.size,
            modifiedAt: st.mtime.toISOString(),
            extension: ext,
          });
        } catch {
          accessDeniedCount++;
        }
      }

      yieldedCounter++;
      if (yieldedCounter % 150 === 0) {
        await new Promise((r) => setImmediate(r));
      }
    }

    return { sizeBytes, fileCount, folderCount, denied: false };
  };

  let topEntries: fs.Dirent[] = [];
  try {
    topEntries = await fs.promises.readdir(resolved, { withFileTypes: true });
  } catch {
    accessDeniedCount++;
  }

  const folderEntries: FolderEntry[] = [];
  let totalBytes = 0;

  for (const entry of topEntries) {
    if (entry.isSymbolicLink()) continue;
    const full = path.join(resolved, entry.name);

    if (entry.isDirectory()) {
      let modifiedAt = new Date().toISOString();
      try {
        const st = await fs.promises.stat(full);
        modifiedAt = st.mtime.toISOString();
      } catch {
        // ignore
      }
      const res = await measureDir(full, 1);
      totalBytes += res.sizeBytes;
      folderEntries.push({
        name: entry.name,
        path: full,
        sizeBytes: res.sizeBytes,
        fileCount: res.fileCount,
        folderCount: res.folderCount,
        isDirectory: true,
        modifiedAt,
        percentOfParent: 0,
        accessDenied: res.denied,
      });
    } else if (entry.isFile()) {
      try {
        const st = await fs.promises.stat(full);
        totalBytes += st.size;
        const ext = path.extname(entry.name).toLowerCase();
        const cat = classifyExt(ext);
        const cur = typeStats.get(cat) || { sizeBytes: 0, fileCount: 0, exts: new Set<string>() };
        cur.sizeBytes += st.size;
        cur.fileCount++;
        if (ext) cur.exts.add(ext);
        typeStats.set(cat, cur);

        pushLargest({
          path: full,
          name: entry.name,
          sizeBytes: st.size,
          modifiedAt: st.mtime.toISOString(),
          extension: ext,
        });

        folderEntries.push({
          name: entry.name,
          path: full,
          sizeBytes: st.size,
          fileCount: 1,
          folderCount: 0,
          isDirectory: false,
          modifiedAt: st.mtime.toISOString(),
          extension: ext,
          percentOfParent: 0,
        });
      } catch {
        accessDeniedCount++;
      }
    }
  }

  for (const item of folderEntries) {
    item.percentOfParent = totalBytes > 0 ? Math.round((item.sizeBytes / totalBytes) * 1000) / 10 : 0;
  }
  folderEntries.sort((a, b) => b.sizeBytes - a.sizeBytes);
  largestFiles.sort((a, b) => b.sizeBytes - a.sizeBytes);

  const fileTypes: FileTypeBreakdown[] = Array.from(typeStats.entries())
    .map(([category, data]) => ({
      category,
      extensions: Array.from(data.exts).slice(0, 8),
      sizeBytes: data.sizeBytes,
      fileCount: data.fileCount,
      percent: totalBytes > 0 ? Math.round((data.sizeBytes / totalBytes) * 1000) / 10 : 0,
    }))
    .sort((a, b) => b.sizeBytes - a.sizeBytes);

  return {
    targetPath: resolved,
    totalBytes,
    entries: folderEntries,
    largestFiles,
    fileTypes,
    scannedAt: new Date().toISOString(),
    accessDeniedCount,
  };
}
