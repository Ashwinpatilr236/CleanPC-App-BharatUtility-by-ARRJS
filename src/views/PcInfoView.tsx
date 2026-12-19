import React, { useEffect, useState } from 'react';
import {
  Battery,
  Copy,
  Cpu,
  Download,
  HardDrive,
  MemoryStick,
  Monitor,
  Network,
  RefreshCw,
  Server,
} from 'lucide-react';
import { GlassCard, SectionHeader } from '../components/GlassCard';
import type { PcDetailedInfo } from '../types/cleanpc';
import { formatBytes, formatUptime } from '../utils/format';

export const PcInfoView: React.FC<{ onNotify: (msg: string) => void }> = ({ onNotify }) => {
  const [info, setInfo] = useState<PcDetailedInfo | null>(null);
  const [loading, setLoading] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      setInfo(await window.cleanpc.getPcDetailedInfo());
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleCopy = () => {
    if (!info) return;
    navigator.clipboard.writeText(JSON.stringify(info, null, 2));
    onNotify('All hardware & OS specifications copied to clipboard.');
  };

  const handleExportTxt = () => {
    if (!info) return;
    const blob = new Blob([JSON.stringify(info, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `CleanPC-Hardware-Specs-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify('Hardware specifications exported.');
  };

  return (
    <div className="space-y-5">
      <SectionHeader
        title="PC Information Center"
        subtitle="Complete CPU-Z-style hardware, cache, SPD memory, motherboard, GPU, storage & OS specifications"
        actions={
          <>
            <button
              onClick={handleCopy}
              disabled={!info}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium glass-panel glass-panel-hover cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" /> Copy
            </button>
            <button
              onClick={handleExportTxt}
              disabled={!info}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium glass-panel glass-panel-hover cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" /> Export JSON
            </button>
            <button
              onClick={load}
              disabled={loading}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold text-white bg-gradient-to-r from-sky-500 to-cyan-500 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </>
        }
      />

      {!info ? (
        <GlassCard className="p-10 text-center text-sm text-[var(--text-muted)]">
          Reading Windows WMI / SMBIOS hardware specifications...
        </GlassCard>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* CPU & Caches */}
          <GlassCard className="p-5 space-y-3">
            <h3 className="font-semibold flex items-center gap-2 text-sky-400">
              <Cpu className="w-4 h-4" /> Processor &amp; Cache Hierarchy
            </h3>
            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div className="col-span-2 p-2.5 rounded-xl bg-slate-500/5">
                <span className="text-[var(--text-muted)] block">Processor Name</span>
                <span className="font-semibold text-sm">{info.cpu.name}</span>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-500/5">
                <span className="text-[var(--text-muted)] block">Manufacturer / Socket</span>
                <span className="font-semibold">{info.cpu.manufacturer} • {info.cpu.socket}</span>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-500/5">
                <span className="text-[var(--text-muted)] block">Architecture / Stepping</span>
                <span className="font-semibold">{info.cpu.architecture} • {info.cpu.stepping}</span>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-500/5">
                <span className="text-[var(--text-muted)] block">Cores / Threads</span>
                <span className="font-semibold">{info.cpu.cores} Cores / {info.cpu.threads} Threads</span>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-500/5">
                <span className="text-[var(--text-muted)] block">Current / Max Clock</span>
                <span className="font-semibold">{info.cpu.currentClockMhz} / {info.cpu.maxClockMhz} MHz</span>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-500/5">
                <span className="text-[var(--text-muted)] block">Virtualization</span>
                <span className="font-semibold">{info.cpu.virtualization}</span>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-500/5">
                <span className="text-[var(--text-muted)] block">L1 / L2 / L3 Cache</span>
                <span className="font-semibold">
                  {info.cpu.l1CacheKb ?? '—'} / {info.cpu.l2CacheKb ?? '—'} / {info.cpu.l3CacheKb ?? '—'} KB
                </span>
              </div>
            </div>
          </GlassCard>

          {/* Mainboard & BIOS */}
          <GlassCard className="p-5 space-y-3">
            <h3 className="font-semibold flex items-center gap-2 text-cyan-400">
              <Server className="w-4 h-4" /> Motherboard &amp; BIOS / UEFI
            </h3>
            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div className="p-2.5 rounded-xl bg-slate-500/5">
                <span className="text-[var(--text-muted)] block">Board</span>
                <span className="font-semibold">{info.motherboard.manufacturer} {info.motherboard.product}</span>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-500/5">
                <span className="text-[var(--text-muted)] block">Serial Number</span>
                <span className="font-semibold font-mono">{info.motherboard.serialNumber}</span>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-500/5">
                <span className="text-[var(--text-muted)] block">BIOS Vendor &amp; Version</span>
                <span className="font-semibold">{info.motherboard.biosVendor} ({info.motherboard.biosVersion})</span>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-500/5">
                <span className="text-[var(--text-muted)] block">BIOS Date</span>
                <span className="font-semibold">{info.motherboard.biosDate}</span>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-500/5">
                <span className="text-[var(--text-muted)] block">Boot / Secure Boot</span>
                <span className="font-semibold">{info.motherboard.bootMode} • {info.motherboard.secureBoot}</span>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-500/5">
                <span className="text-[var(--text-muted)] block">TPM Status</span>
                <span className="font-semibold">{info.motherboard.tpmStatus}</span>
              </div>
            </div>
          </GlassCard>

          {/* Memory & SPD */}
          <GlassCard className="p-5 space-y-3">
            <h3 className="font-semibold flex items-center gap-2 text-indigo-400">
              <MemoryStick className="w-4 h-4" /> Memory (RAM) &amp; SPD Slots
            </h3>
            <div className="grid grid-cols-3 gap-2.5 text-xs">
              <div className="p-2.5 rounded-xl bg-slate-500/5">
                <span className="text-[var(--text-muted)] block">Installed</span>
                <span className="font-semibold">{formatBytes(info.ram.totalBytes)}</span>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-500/5">
                <span className="text-[var(--text-muted)] block">Type &amp; Speed</span>
                <span className="font-semibold">{info.ram.memoryType} • {info.ram.speedMhz ? `${info.ram.speedMhz} MHz` : '—'}</span>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-500/5">
                <span className="text-[var(--text-muted)] block">Slots Used</span>
                <span className="font-semibold">{info.ram.populatedSlots}{info.ram.totalSlots ? ` / ${info.ram.totalSlots}` : ''}</span>
              </div>
            </div>
            <div className="space-y-1.5 text-[11px]">
              {info.ram.modules.map((m, i) => (
                <div key={i} className="p-2 rounded-lg bg-slate-500/5 flex flex-wrap justify-between gap-2">
                  <span className="font-semibold">{m.slot} — {m.manufacturer} ({m.formFactor})</span>
                  <span className="text-[var(--text-muted)]">Part: {m.partNumber}</span>
                  <span className="font-semibold">{formatBytes(m.capacityBytes)} @ {m.speedMhz || '—'} MHz</span>
                </div>
              ))}
            </div>
          </GlassCard>

          {/* Graphics & Display */}
          <GlassCard className="p-5 space-y-3">
            <h3 className="font-semibold flex items-center gap-2 text-emerald-400">
              <Monitor className="w-4 h-4" /> Graphics Adapters &amp; Displays
            </h3>
            <div className="space-y-2 text-xs">
              {info.gpus.map((g, i) => (
                <div key={i} className="p-2.5 rounded-xl bg-slate-500/5">
                  <div className="font-semibold">{g.name}</div>
                  <div className="text-[var(--text-muted)] mt-0.5">
                    Driver: {g.driverVersion} ({g.driverDate}) • VRAM: {g.vramBytes ? formatBytes(g.vramBytes) : 'Shared System Memory'}
                  </div>
                </div>
              ))}
              {info.displays.map((d, i) => (
                <div key={i} className="p-2.5 rounded-xl bg-slate-500/5 flex justify-between">
                  <span>Monitor: {d.name}</span>
                  <span className="font-semibold">{d.resolution} {d.refreshRateHz ? `@ ${d.refreshRateHz} Hz` : ''}</span>
                </div>
              ))}
            </div>
          </GlassCard>

          {/* Storage Drives & Network */}
          <GlassCard className="p-5 space-y-3">
            <h3 className="font-semibold flex items-center gap-2 text-sky-400">
              <HardDrive className="w-4 h-4" /> Storage Drives &amp; Network
            </h3>
            <div className="space-y-2 text-xs">
              {info.storageDrives.map((dk, i) => (
                <div key={i} className="p-2.5 rounded-xl bg-slate-500/5 flex justify-between gap-2">
                  <div>
                    <div className="font-semibold">{dk.model}</div>
                    <div className="text-[var(--text-muted)]">{dk.interfaceType} • {dk.mediaType} • {dk.partitions} partition(s)</div>
                  </div>
                  <span className="font-semibold shrink-0">{formatBytes(dk.sizeBytes)}</span>
                </div>
              ))}
              {info.networks.map((n, i) => (
                <div key={i} className="p-2.5 rounded-xl bg-slate-500/5">
                  <div className="font-semibold flex items-center gap-1.5">
                    <Network className="w-3.5 h-3.5 text-sky-400" /> {n.name}
                  </div>
                  <div className="text-[var(--text-muted)] mt-0.5">
                    IP: {n.ipAddresses.join(', ')} • MAC: {n.macAddress} • {n.speedMbps ? `${n.speedMbps} Mbps` : n.status}
                  </div>
                </div>
              ))}
            </div>
          </GlassCard>

          {/* OS & Battery */}
          <GlassCard className="p-5 space-y-3">
            <h3 className="font-semibold flex items-center gap-2 text-amber-400">
              <Battery className="w-4 h-4" /> Operating System &amp; Battery
            </h3>
            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div className="col-span-2 p-2.5 rounded-xl bg-slate-500/5">
                <span className="text-[var(--text-muted)] block">Windows Edition</span>
                <span className="font-semibold">{info.os.caption} (Build {info.os.build})</span>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-500/5">
                <span className="text-[var(--text-muted)] block">Activation / Install Date</span>
                <span className="font-semibold">{info.os.activationStatus} • {info.os.installDate}</span>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-500/5">
                <span className="text-[var(--text-muted)] block">Uptime</span>
                <span className="font-semibold">{formatUptime(info.os.uptimeSeconds)}</span>
              </div>
              <div className="col-span-2 p-2.5 rounded-xl bg-slate-500/5 flex justify-between">
                <span>Battery: {info.battery.present ? info.battery.name : 'Not present (Desktop PC)'}</span>
                <span className="font-semibold">
                  {info.battery.present && info.battery.chargePercent !== null
                    ? `${info.battery.chargePercent}%`
                    : 'Desktop PC'}
                </span>
              </div>
            </div>
          </GlassCard>
        </div>
      )}
    </div>
  );
};
