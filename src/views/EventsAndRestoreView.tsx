import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertOctagon,
  CalendarClock,
  ExternalLink,
  FileWarning,
  Plus,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react';
import { GlassCard, SectionHeader } from '../components/GlassCard';
import type {
  BsodDumpItem,
  ScheduledScanConfig,
  WindowsEventItem,
} from '../types/cleanpc';
import { formatBytes, formatDateTime } from '../utils/format';

export const EventViewerView: React.FC = () => {
  const [events, setEvents] = useState<WindowsEventItem[]>([]);
  const [level, setLevel] = useState<'critical-error' | 'warning' | 'all'>('critical-error');
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');

  const load = async (lvl = level) => {
    setLoading(true);
    try {
      setEvents(await window.cleanpc.getWindowsEvents(lvl));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load(level);
  }, [level]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return events.filter(
      (e) =>
        !q ||
        e.source.toLowerCase().includes(q) ||
        e.message.toLowerCase().includes(q) ||
        String(e.id).includes(q)
    );
  }, [events, search]);

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Windows Event Viewer"
        subtitle="Inspect System & Application logs for Critical, Error, and Warning events"
        actions={
          <button
            onClick={() => load(level)}
            disabled={loading}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold text-white bg-gradient-to-r from-sky-500 to-cyan-500 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh Logs
          </button>
        }
      />

      <GlassCard className="p-4 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter by Event ID, source, or message..."
            className="w-full pl-9 pr-3 py-2 rounded-xl text-xs bg-slate-500/10 border border-[var(--border-glass)] focus:outline-none"
          />
        </div>
        <select
          value={level}
          onChange={(e) => setLevel(e.target.value as typeof level)}
          className="px-3 py-2 rounded-xl text-xs bg-slate-500/10 border border-[var(--border-glass)]"
        >
          <option value="critical-error">Critical &amp; Errors</option>
          <option value="warning">Critical, Errors &amp; Warnings</option>
          <option value="all">All Levels</option>
        </select>
      </GlassCard>

      <GlassCard className="divide-y divide-[var(--border-glass)] max-h-[500px] overflow-y-auto">
        {filtered.length === 0 ? (
          <div className="p-8 text-center text-sm text-[var(--text-muted)]">
            {loading ? 'Reading Windows Event Logs...' : 'No matching events found.'}
          </div>
        ) : (
          filtered.map((ev, i) => (
            <div key={`${ev.id}-${ev.timestamp}-${i}`} className="p-3.5 text-xs space-y-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span
                    className={`px-2 py-0.5 rounded-full font-medium ${
                      ev.level === 'Critical' || ev.level === 'Error'
                        ? 'bg-rose-500/15 text-rose-400'
                        : ev.level === 'Warning'
                        ? 'bg-amber-500/15 text-amber-400'
                        : 'bg-sky-500/15 text-sky-400'
                    }`}
                  >
                    {ev.level}
                  </span>
                  <span className="font-semibold">Event {ev.id}</span>
                  <span className="text-[var(--text-muted)]">• {ev.source} ({ev.logName})</span>
                </div>
                <span className="text-[var(--text-muted)]">{formatDateTime(ev.timestamp)}</span>
              </div>
              <p className="text-[var(--text-secondary)]">{ev.message}</p>
            </div>
          ))
        )}
      </GlassCard>
    </div>
  );
};

export const BsodAnalyzerView: React.FC = () => {
  const [dumps, setDumps] = useState<BsodDumpItem[]>([]);
  const [loading, setLoading] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      setDumps(await window.cleanpc.getBsodDumps());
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
        title="BSOD Crash Dump Analyzer"
        subtitle="Inspect Windows Minidump and MEMORY.DMP files safely (crash dumps are never auto-deleted)"
        actions={
          <button
            onClick={load}
            disabled={loading}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold text-white bg-gradient-to-r from-sky-500 to-cyan-500 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Scan Crash Dumps
          </button>
        }
      />

      <GlassCard className="p-5">
        {dumps.length === 0 ? (
          <div className="py-8 text-center text-sm text-emerald-400">
            No Windows BSOD crash dumps found in C:\Windows\Minidump or MEMORY.DMP.
          </div>
        ) : (
          <div className="space-y-3">
            {dumps.map((d) => (
              <div
                key={d.path}
                className="p-4 rounded-xl bg-rose-500/5 border border-rose-500/25 flex flex-wrap items-center justify-between gap-3 text-xs"
              >
                <div className="flex items-center gap-3">
                  <AlertOctagon className="w-5 h-5 text-rose-400 shrink-0" />
                  <div>
                    <div className="font-semibold text-sm">{d.fileName} ({d.type})</div>
                    <div className="text-[var(--text-muted)]">
                      {formatDateTime(d.timestamp)} • {formatBytes(d.sizeBytes)} • {d.path}
                    </div>
                  </div>
                </div>
                <button
                  onClick={() => window.cleanpc.openInExplorer(d.path)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg glass-panel cursor-pointer"
                >
                  <ExternalLink className="w-3.5 h-3.5" /> Open Location
                </button>
              </div>
            ))}
          </div>
        )}
      </GlassCard>

      <GlassCard className="p-4 text-xs text-[var(--text-muted)] flex items-start gap-2.5">
        <FileWarning className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
        <span>
          Note: Full symbol-level kernel stack unwinding requires WinDbg/Windows Debugging Tools. CleanPC reports verified dump files and timestamps without guessing an unverified driver blame.
        </span>
      </GlassCard>
    </div>
  );
};

export const ScheduledScansView: React.FC<{ onNotify: (msg: string) => void }> = ({ onNotify }) => {
  const [schedules, setSchedules] = useState<ScheduledScanConfig[]>([]);

  useEffect(() => {
    window.cleanpc.getSchedules().then(setSchedules);
  }, []);

  const addSchedule = async () => {
    const next: ScheduledScanConfig = {
      id: `sched_${Date.now()}`,
      name: 'Custom Scan Schedule (Scan Only)',
      frequency: 'weekly',
      time: '09:00',
      enabled: true,
      lastRunAt: null,
    };
    setSchedules(await window.cleanpc.saveSchedule(next));
    onNotify('Added scheduled scan (scan-only, never auto-deletes files).');
  };

  const toggle = async (s: ScheduledScanConfig) => {
    setSchedules(await window.cleanpc.saveSchedule({ ...s, enabled: !s.enabled }));
  };

  const remove = async (id: string) => {
    setSchedules(await window.cleanpc.deleteSchedule(id));
  };

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Scheduled Scans & Alerts"
        subtitle="Automated scans never delete files automatically — you always review and confirm cleanup"
        actions={
          <button
            onClick={addSchedule}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold text-white bg-gradient-to-r from-sky-500 to-cyan-500 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> Add Schedule
          </button>
        }
      />

      <GlassCard className="divide-y divide-[var(--border-glass)]">
        {schedules.map((s) => (
          <div key={s.id} className="p-4 flex items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-3">
              <CalendarClock className="w-4 h-4 text-sky-400" />
              <div>
                <div className="font-semibold text-sm">{s.name}</div>
                <div className="text-[var(--text-muted)] capitalize">
                  {s.frequency} at {s.time}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => toggle(s)}
                className={`px-3 py-1.5 rounded-lg border cursor-pointer ${
                  s.enabled ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-400' : 'glass-panel'
                }`}
              >
                {s.enabled ? 'Enabled' : 'Disabled'}
              </button>
              <button onClick={() => remove(s.id)} className="p-1.5 text-rose-400 cursor-pointer">
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>
        ))}
      </GlassCard>
    </div>
  );
};
