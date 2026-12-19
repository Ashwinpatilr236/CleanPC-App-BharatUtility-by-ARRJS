import React, { useEffect, useState } from 'react';
import { Activity, Cpu, HardDrive, MemoryStick, Network, Pause, Play, Sparkles } from 'lucide-react';
import { GlassCard, SectionHeader } from '../components/GlassCard';
import type { LiveMetricsSample, RamOptimizeResult } from '../types/cleanpc';
import { formatBytes } from '../utils/format';

const Sparkline: React.FC<{ values: number[]; color: string; max?: number }> = ({
  values,
  color,
  max = 100,
}) => {
  if (values.length < 2) {
    return <div className="h-14 flex items-center text-[11px] text-[var(--text-muted)]">Sampling...</div>;
  }
  const w = 240;
  const h = 56;
  const pts = values
    .map((v, i) => {
      const x = (i / (values.length - 1)) * w;
      const y = h - Math.min(1, Math.max(0, v / max)) * (h - 6) - 3;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-14 overflow-visible">
      <polyline fill="none" stroke={color} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" points={pts} />
    </svg>
  );
};

export const HardwareMonitorView: React.FC<{ onNotify?: (msg: string) => void }> = ({ onNotify }) => {
  const [samples, setSamples] = useState<LiveMetricsSample[]>([]);
  const [paused, setPaused] = useState(false);
  const [intervalMs, setIntervalMs] = useState(2000);
  const [optimizing, setOptimizing] = useState(false);
  const [ramResult, setRamResult] = useState<RamOptimizeResult | null>(null);

  useEffect(() => {
    if (paused) return;
    let active = true;
    const tick = async () => {
      const s = await window.cleanpc.getLiveMetricsSample();
      if (active) {
        setSamples((prev) => [...prev.slice(-29), s]);
      }
    };
    tick();
    const timer = setInterval(tick, intervalMs);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [paused, intervalMs]);

  const handleOptimizeRam = async () => {
    setOptimizing(true);
    try {
      const res = await window.cleanpc.optimizeRamUsage();
      setRamResult(res);
      onNotify?.(
        `RAM trimmed across ${res.processesTrimmed} process(es): ${formatBytes(res.freedBytes)} freed (${res.beforePercent}% → ${res.afterPercent}%).`
      );
    } finally {
      setOptimizing(false);
    }
  };

  const latest = samples[samples.length - 1];

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Live Hardware Monitor & RAM Optimizer"
        subtitle="Real-time Windows performance telemetry and safe standby memory trimming"
        actions={
          <>
            <button
              onClick={handleOptimizeRam}
              disabled={optimizing}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold text-white bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 cursor-pointer disabled:opacity-60"
            >
              <Sparkles className={`w-3.5 h-3.5 ${optimizing ? 'animate-spin' : ''}`} />
              {optimizing ? 'Optimizing RAM...' : 'Reduce RAM Usage'}
            </button>
            <select
              value={intervalMs}
              onChange={(e) => setIntervalMs(Number(e.target.value))}
              className="px-3 py-2 rounded-xl text-xs bg-slate-500/10 border border-[var(--border-glass)]"
            >
              <option value={1000}>1s Refresh</option>
              <option value={2000}>2s Refresh</option>
              <option value={5000}>5s Refresh</option>
            </select>
            <button
              onClick={() => setPaused((p) => !p)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold text-white bg-gradient-to-r from-sky-500 to-cyan-500 cursor-pointer"
            >
              {paused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
              {paused ? 'Resume' : 'Pause'}
            </button>
          </>
        }
      />

      {ramResult && (
        <GlassCard className="p-4 border-emerald-500/30 bg-emerald-500/5 text-xs flex flex-wrap items-center justify-between gap-2">
          <span>
            <strong className="text-emerald-400">RAM Optimization Complete:</strong> Trimmed{' '}
            {ramResult.processesTrimmed} processes • Usage {ramResult.beforePercent}% →{' '}
            <strong>{ramResult.afterPercent}%</strong> ({formatBytes(ramResult.freedBytes)} freed)
          </span>
        </GlassCard>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
        <GlassCard className="p-5 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[var(--text-muted)] flex items-center gap-1.5">
              <Cpu className="w-4 h-4 text-sky-400" /> CPU Utilization
            </span>
            <span className="text-lg font-bold">{latest ? `${latest.cpuPercent}%` : '—'}</span>
          </div>
          <Sparkline values={samples.map((s) => s.cpuPercent)} color="#38bdf8" />
        </GlassCard>

        <GlassCard className="p-5 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[var(--text-muted)] flex items-center gap-1.5">
              <MemoryStick className="w-4 h-4 text-cyan-400" /> RAM Usage
            </span>
            <span className="text-lg font-bold">
              {latest ? `${latest.ramPercent}% (${formatBytes(latest.ramUsedBytes)})` : '—'}
            </span>
          </div>
          <Sparkline values={samples.map((s) => s.ramPercent)} color="#22d3ee" />
        </GlassCard>

        <GlassCard className="p-5 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[var(--text-muted)] flex items-center gap-1.5">
              <HardDrive className="w-4 h-4 text-indigo-400" /> Disk Activity
            </span>
            <span className="text-lg font-bold">
              {latest && latest.diskActivePercent !== null ? `${latest.diskActivePercent}%` : '0%'}
            </span>
          </div>
          <Sparkline values={samples.map((s) => s.diskActivePercent ?? 0)} color="#818cf8" />
        </GlassCard>

        <GlassCard className="p-5 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[var(--text-muted)] flex items-center gap-1.5">
              <Network className="w-4 h-4 text-emerald-400" /> Network Throughput
            </span>
            <span className="text-lg font-bold">
              {latest && latest.networkKbps !== null ? `${latest.networkKbps} KB/s` : '0 KB/s'}
            </span>
          </div>
          <Sparkline
            values={samples.map((s) => s.networkKbps ?? 0)}
            color="#34d399"
            max={Math.max(100, ...samples.map((s) => s.networkKbps ?? 0))}
          />
        </GlassCard>

        <GlassCard className="p-5 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[var(--text-muted)] flex items-center gap-1.5">
              <Activity className="w-4 h-4 text-rose-400" /> GPU Engine (WDDM)
            </span>
            <span className="text-lg font-bold">
              {latest && latest.gpuPercent !== null ? `${latest.gpuPercent}%` : 'Idle'}
            </span>
          </div>
          <Sparkline values={samples.map((s) => s.gpuPercent ?? 0)} color="#fb7185" />
        </GlassCard>

        <GlassCard className="p-5 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[var(--text-muted)] flex items-center gap-1.5">
              <Activity className="w-4 h-4 text-amber-400" /> Active Processes
            </span>
            <span className="text-lg font-bold">{latest ? latest.processCount : '—'}</span>
          </div>
          <Sparkline
            values={samples.map((s) => s.processCount)}
            color="#fbbf24"
            max={Math.max(200, ...samples.map((s) => s.processCount))}
          />
        </GlassCard>
      </div>
    </div>
  );
};
