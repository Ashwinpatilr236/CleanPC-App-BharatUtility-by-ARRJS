import React, { useEffect, useState } from 'react';
import { HardDrive, RefreshCw, ShieldAlert, Wrench } from 'lucide-react';
import { GlassCard, SectionHeader, StatusBadge } from '../components/GlassCard';
import type { DiskHealthInfo } from '../types/cleanpc';
import { formatBytes } from '../utils/format';

export const DiskHealthView: React.FC = () => {
  const [disks, setDisks] = useState<DiskHealthInfo[]>([]);
  const [loading, setLoading] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      setDisks(await window.cleanpc.getDetailedDiskHealth());
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Disk & SSD Health (SMART)"
        subtitle="Physical drive health, bus type, temperature, power-on hours, and wear indicators"
        actions={
          <button
            onClick={load}
            disabled={loading}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold text-white bg-gradient-to-r from-sky-500 to-cyan-500 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh Drives
          </button>
        }
      />

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {disks.map((d, i) => (
          <GlassCard key={`${d.name}-${i}`} className="p-5 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-sky-500/15 border border-sky-500/25 flex items-center justify-center text-sky-400">
                  <HardDrive className="w-5 h-5" />
                </div>
                <div>
                  <div className="font-semibold text-sm">{d.name}</div>
                  <div className="text-xs text-[var(--text-muted)]">
                    {d.mediaType} • {d.busType} • {formatBytes(d.sizeBytes)}
                  </div>
                </div>
              </div>
              <StatusBadge severity={d.healthStatus} />
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
              <div className="p-2.5 rounded-xl bg-slate-500/5">
                <span className="text-[var(--text-muted)] block">Temp</span>
                <span className="font-semibold">{d.temperatureC !== null ? `${d.temperatureC} °C` : 'Unavailable'}</span>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-500/5">
                <span className="text-[var(--text-muted)] block">Power-On</span>
                <span className="font-semibold">{d.powerOnHours !== null ? `${d.powerOnHours}h` : 'Unavailable'}</span>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-500/5">
                <span className="text-[var(--text-muted)] block">Wear</span>
                <span className="font-semibold">{d.wearPercent !== null ? `${d.wearPercent}%` : 'Unavailable'}</span>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-500/5">
                <span className="text-[var(--text-muted)] block">Firmware</span>
                <span className="font-semibold truncate block">{d.firmwareVersion}</span>
              </div>
            </div>
          </GlassCard>
        ))}
      </div>

      <div className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
        <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0" />
        <span>
          SMART status alone cannot guarantee future drive reliability. Always keep backups of critical personal files.
        </span>
      </div>
    </div>
  );
};

type RepairActionId = 'chkdsk-scan' | 'sfc-verify' | 'sfc-scannow' | 'dism-check' | 'dism-restore';

function parseRepairSummary(
  id: RepairActionId,
  ok: boolean,
  needsAdmin: boolean,
  raw: string
): { statusLabel: string; tone: 'healthy' | 'warning' | 'critical'; headline: string; cleanLog: string } {
  const lower = raw.toLowerCase();
  // Strip noisy CHKDSK progress lines
  const cleanLines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !/^progress:\s*\d+\s*of\s*\d+/i.test(l) && !/stage:\s*\d+%/i.test(l));
  const cleanLog = cleanLines.join('\n') || raw;

  if (needsAdmin) {
    return {
      statusLabel: 'Admin Required',
      tone: 'warning',
      headline: 'Administrator permission is required to run this Windows check. Click "Run Elevated (Admin UAC)" above.',
      cleanLog,
    };
  }

  if (id === 'chkdsk-scan') {
    if (lower.includes('found no problems') || lower.includes('no further action is required')) {
      return {
        statusLabel: 'Everything Looks Good',
        tone: 'healthy',
        headline: 'Your C: drive filesystem is healthy. Windows scanned the drive and found no problems.',
        cleanLog,
      };
    }
    if (lower.includes('found errors') || lower.includes('corrupt')) {
      return {
        statusLabel: 'Issues Detected',
        tone: 'critical',
        headline: 'Windows detected filesystem errors on C:. Back up important files and schedule a disk repair.',
        cleanLog,
      };
    }
  }

  if (id === 'sfc-verify' || id === 'sfc-scannow') {
    if (lower.includes('did not find any integrity violations')) {
      return {
        statusLabel: 'Everything Looks Good',
        tone: 'healthy',
        headline: 'All protected Windows system files are healthy — no integrity violations found.',
        cleanLog,
      };
    }
    if (lower.includes('successfully repaired')) {
      return {
        statusLabel: 'Repaired Successfully',
        tone: 'healthy',
        headline: 'Corrupted Windows system files were found and successfully repaired by Windows.',
        cleanLog,
      };
    }
    if (lower.includes('unable to fix')) {
      return {
        statusLabel: 'Repair Incomplete',
        tone: 'warning',
        headline: 'Some corrupted files could not be fixed automatically. Run DISM Image Repair (/RestoreHealth) first, then re-run SFC.',
        cleanLog,
      };
    }
  }

  if (id === 'dism-check' || id === 'dism-restore') {
    if (lower.includes('no component store corruption detected')) {
      return {
        statusLabel: 'Everything Looks Good',
        tone: 'healthy',
        headline: 'Your Windows system image is healthy — no component store corruption detected.',
        cleanLog,
      };
    }
    if (lower.includes('restore operation completed successfully')) {
      return {
        statusLabel: 'Repaired Successfully',
        tone: 'healthy',
        headline: 'Windows system image was repaired successfully.',
        cleanLog,
      };
    }
  }

  return {
    statusLabel: ok ? 'Completed' : 'Check Failed',
    tone: ok ? 'healthy' : 'warning',
    headline: ok
      ? 'The Windows check completed. Expand Technical Details below if you want to inspect the full log.'
      : 'The operation did not complete cleanly. Check Technical Details below.',
    cleanLog,
  };
}

const REPAIR_OPS: {
  id: RepairActionId;
  title: string;
  desc: string;
  risk: 'Safe (Read-Only)' | 'Advanced (Requires Admin)';
  duration: string;
}[] = [
  {
    id: 'chkdsk-scan',
    title: 'CHKDSK Online Scan (C:)',
    desc: 'Checks NTFS filesystem metadata for errors online without taking the volume offline.',
    risk: 'Safe (Read-Only)',
    duration: '1–3 minutes',
  },
  {
    id: 'sfc-verify',
    title: 'SFC Verify Integrity (sfc /verifyonly)',
    desc: 'Verifies protected Windows system files without making changes.',
    risk: 'Safe (Read-Only)',
    duration: '2–5 minutes',
  },
  {
    id: 'dism-check',
    title: 'DISM Component Store Check (/CheckHealth)',
    desc: 'Checks whether Windows component store corruption has been flagged.',
    risk: 'Safe (Read-Only)',
    duration: '10–30 seconds',
  },
  {
    id: 'sfc-scannow',
    title: 'SFC System File Repair (sfc /scannow)',
    desc: 'Scans and repairs corrupted Windows system files using cached copies.',
    risk: 'Advanced (Requires Admin)',
    duration: '3–8 minutes',
  },
  {
    id: 'dism-restore',
    title: 'DISM Image Repair (/RestoreHealth)',
    desc: 'Repairs Windows component store corruption using Windows Update.',
    risk: 'Advanced (Requires Admin)',
    duration: '5–15 minutes',
  },
];

export const StorageRepairView: React.FC = () => {
  const [runningId, setRunningId] = useState<RepairActionId | null>(null);
  const [output, setOutput] = useState<{
    id: RepairActionId;
    title: string;
    ok: boolean;
    text: string;
    needsAdmin: boolean;
  } | null>(null);

  const [showRawLog, setShowRawLog] = useState(false);

  const runOp = async (op: (typeof REPAIR_OPS)[number], elevate = false) => {
    setRunningId(op.id);
    setOutput(null);
    setShowRawLog(false);
    try {
      const res = await window.cleanpc.runGuidedRepair(op.id, elevate);
      setOutput({
        id: op.id,
        title: op.title,
        ok: res.ok,
        text: res.output,
        needsAdmin: res.requiresAdmin,
      });
    } finally {
      setRunningId(null);
    }
  };

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Storage & Windows Repair Center"
        subtitle="Guided CHKDSK, SFC, and DISM diagnostics and verified repair workflows"
      />

      {runningId && (
        <GlassCard className="p-4 border-sky-500/30 bg-sky-500/5 text-xs flex items-center gap-3">
          <RefreshCw className="w-4 h-4 text-sky-400 animate-spin shrink-0" />
          <span>
            Running <strong>{REPAIR_OPS.find((o) => o.id === runningId)?.title}</strong>... Please wait (and approve UAC prompt if requested).
          </span>
        </GlassCard>
      )}

      {output && (() => {
        const summary = parseRepairSummary(output.id, output.ok, output.needsAdmin, output.text);
        const badgeClass =
          summary.tone === 'healthy'
            ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
            : summary.tone === 'critical'
            ? 'bg-rose-500/15 text-rose-400 border-rose-500/30'
            : 'bg-amber-500/15 text-amber-400 border-amber-500/30';

        return (
          <GlassCard className="p-5 space-y-3 border-sky-500/30">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <h3 className="font-semibold text-sm">{output.title}</h3>
                <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold border ${badgeClass}`}>
                  {summary.statusLabel}
                </span>
              </div>
              <div className="flex items-center gap-2">
                {output.needsAdmin && (
                  <button
                    onClick={() => {
                      const op = REPAIR_OPS.find((o) => o.id === output.id);
                      if (op) runOp(op, true);
                    }}
                    className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-amber-500/20 text-amber-400 border border-amber-500/40 hover:bg-amber-500/30 cursor-pointer"
                  >
                    Run Elevated (Admin UAC)
                  </button>
                )}
                <button
                  onClick={() => setShowRawLog((s) => !s)}
                  className="px-3 py-1.5 rounded-lg text-xs glass-panel glass-panel-hover cursor-pointer"
                >
                  {showRawLog ? 'Hide Technical Log' : 'Show Technical Log'}
                </button>
              </div>
            </div>

            <p className="text-sm text-[var(--text-primary)]">{summary.headline}</p>

            {showRawLog && (
              <pre className="text-xs bg-black/30 p-3 rounded-xl overflow-x-auto whitespace-pre-wrap text-[var(--text-secondary)] max-h-64 overflow-y-auto">
                {summary.cleanLog}
              </pre>
            )}
          </GlassCard>
        );
      })()}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {REPAIR_OPS.map((op) => (
          <GlassCard key={op.id} className="p-5 flex flex-col justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-semibold text-sm flex items-center gap-2">
                  <Wrench className="w-4 h-4 text-sky-400" />
                  {op.title}
                </h3>
                <span
                  className={`text-[11px] px-2 py-0.5 rounded-full border ${
                    op.risk.startsWith('Safe')
                      ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                      : 'bg-amber-500/15 text-amber-400 border-amber-500/30'
                  }`}
                >
                  {op.risk}
                </span>
              </div>
              <p className="text-xs text-[var(--text-muted)]">{op.desc}</p>
              <p className="text-[11px] text-[var(--text-secondary)]">Expected duration: {op.duration}</p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() => runOp(op, op.id !== 'chkdsk-scan')}
                disabled={runningId !== null}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-white bg-gradient-to-r from-sky-500 to-cyan-500 disabled:opacity-50 cursor-pointer"
              >
                {runningId === op.id
                  ? 'Running...'
                  : op.id === 'chkdsk-scan'
                  ? 'Run Operation'
                  : 'Run as Admin (UAC)'}
              </button>
            </div>
          </GlassCard>
        ))}
      </div>
    </div>
  );
};
