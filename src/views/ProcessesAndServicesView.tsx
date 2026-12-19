import React, { useEffect, useMemo, useState } from 'react';
import { Cpu, ExternalLink, RefreshCw, Search, Server, Shield, XCircle } from 'lucide-react';
import { GlassCard, SectionHeader } from '../components/GlassCard';
import type { DriverInfoItem, ProcessItem, WindowsServiceItem } from '../types/cleanpc';
import { formatBytes } from '../utils/format';

export const ProcessManagerView: React.FC<{ onNotify: (msg: string) => void }> = ({ onNotify }) => {
  const [processes, setProcesses] = useState<ProcessItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');

  const load = async () => {
    setLoading(true);
    try {
      setProcesses(await window.cleanpc.getRunningProcesses());
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return processes.filter((p) => !q || p.name.toLowerCase().includes(q) || p.publisher.toLowerCase().includes(q));
  }, [processes, search]);

  const handleEnd = async (p: ProcessItem) => {
    const res = await window.cleanpc.endProcess(p.pid, p.name);
    if (res.ok) {
      onNotify(`Ended process ${p.name} (PID ${p.pid}).`);
      load();
    } else {
      onNotify(res.error || 'Could not end process.');
    }
  };

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Process Manager"
        subtitle="Inspect running Windows processes, memory usage, publisher, and safely end eligible user apps"
        actions={
          <button
            onClick={load}
            disabled={loading}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold text-white bg-gradient-to-r from-sky-500 to-cyan-500 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        }
      />

      <GlassCard className="p-3">
        <div className="relative">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter processes by name or publisher..."
            className="w-full pl-9 pr-3 py-2 rounded-xl text-xs bg-slate-500/10 border border-[var(--border-glass)] focus:outline-none"
          />
        </div>
      </GlassCard>

      <GlassCard className="overflow-hidden">
        <div className="overflow-x-auto max-h-[520px] overflow-y-auto">
          <table className="w-full text-left text-xs">
            <thead className="sticky top-0 bg-[var(--bg-sidebar)] border-b border-[var(--border-glass)] text-[var(--text-muted)]">
              <tr>
                <th className="py-3 px-4">Process</th>
                <th className="py-3 px-4">PID</th>
                <th className="py-3 px-4">Publisher</th>
                <th className="py-3 px-4">Memory</th>
                <th className="py-3 px-4">CPU Time</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-glass)]">
              {filtered.map((p) => (
                <tr key={p.pid} className="hover:bg-slate-500/5">
                  <td className="py-2.5 px-4 font-medium flex items-center gap-2">
                    <Cpu className="w-3.5 h-3.5 text-sky-400" />
                    <span>{p.name}</span>
                    {p.isEssential && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-400">System</span>
                    )}
                  </td>
                  <td className="py-2.5 px-4 text-[var(--text-muted)]">{p.pid}</td>
                  <td className="py-2.5 px-4 text-[var(--text-secondary)]">{p.publisher}</td>
                  <td className="py-2.5 px-4 font-semibold">{formatBytes(p.memoryBytes)}</td>
                  <td className="py-2.5 px-4 text-[var(--text-muted)]">{p.cpuSeconds}s</td>
                  <td className="py-2.5 px-4 text-right space-x-2">
                    {p.executablePath && (
                      <button
                        onClick={() => window.cleanpc.openInExplorer(p.executablePath!)}
                        className="p-1 text-[var(--text-muted)] hover:text-sky-400 cursor-pointer"
                        title="Open file location"
                      >
                        <ExternalLink className="w-3.5 h-3.5 inline" />
                      </button>
                    )}
                    {!p.isEssential && (
                      <button
                        onClick={() => handleEnd(p)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-500/15 text-rose-400 border border-rose-500/30 hover:bg-rose-500/25 cursor-pointer"
                      >
                        <XCircle className="w-3 h-3" /> End
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </GlassCard>
    </div>
  );
};

export const ServicesManagerView: React.FC<{ onNotify: (msg: string) => void }> = ({ onNotify }) => {
  const [services, setServices] = useState<WindowsServiceItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');

  const load = async () => {
    setLoading(true);
    try {
      setServices(await window.cleanpc.getWindowsServices());
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return services.filter(
      (s) => !q || s.displayName.toLowerCase().includes(q) || s.name.toLowerCase().includes(q)
    );
  }, [services, search]);

  const handleControl = async (s: WindowsServiceItem, action: 'start' | 'stop') => {
    const res = await window.cleanpc.controlWindowsService(s.name, action);
    if (res.ok) {
      onNotify(`Service ${s.displayName}: ${action} succeeded.`);
      load();
    } else {
      onNotify(res.error || 'Administrator privileges may be required.');
    }
  };

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Windows Service Manager"
        subtitle="Inspect Windows services, startup types, and safely manage non-essential services"
        actions={
          <button
            onClick={load}
            disabled={loading}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold text-white bg-gradient-to-r from-sky-500 to-cyan-500 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        }
      />

      <GlassCard className="p-3">
        <div className="relative">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search Windows services..."
            className="w-full pl-9 pr-3 py-2 rounded-xl text-xs bg-slate-500/10 border border-[var(--border-glass)] focus:outline-none"
          />
        </div>
      </GlassCard>

      <GlassCard className="divide-y divide-[var(--border-glass)] max-h-[520px] overflow-y-auto">
        {filtered.map((s) => (
          <div key={s.name} className="p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="min-w-0 flex-1 space-y-0.5">
              <div className="flex items-center gap-2">
                <Server className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                <span className="font-semibold text-sm">{s.displayName}</span>
                <span className="text-[var(--text-muted)]">({s.name})</span>
                {s.isEssential && (
                  <span className="inline-flex items-center gap-1 text-[10px] text-sky-400">
                    <Shield className="w-3 h-3" /> Essential
                  </span>
                )}
              </div>
              <p className="text-[var(--text-muted)] truncate">{s.description || 'Windows Service'}</p>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              <span
                className={`px-2 py-0.5 rounded-full text-[11px] font-medium ${
                  s.status === 'Running' ? 'bg-emerald-500/15 text-emerald-400' : 'bg-slate-500/15 text-[var(--text-muted)]'
                }`}
              >
                {s.status} • {s.startType}
              </span>
              {s.canModify && (
                <button
                  onClick={() => handleControl(s, s.status === 'Running' ? 'stop' : 'start')}
                  className="px-3 py-1 rounded-lg glass-panel glass-panel-hover cursor-pointer"
                >
                  {s.status === 'Running' ? 'Stop' : 'Start'}
                </button>
              )}
            </div>
          </div>
        ))}
      </GlassCard>
    </div>
  );
};

export const DriverUpdatesView: React.FC = () => {
  const [drivers, setDrivers] = useState<DriverInfoItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');

  const load = async () => {
    setLoading(true);
    try {
      setDrivers(await window.cleanpc.getInstalledDrivers());
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return drivers.filter(
      (d) => !q || d.deviceName.toLowerCase().includes(q) || d.provider.toLowerCase().includes(q)
    );
  }, [drivers, search]);

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Driver Inventory & Updates"
        subtitle="Inspect installed signed Windows drivers — update drivers only via Windows Update or official OEM websites"
        actions={
          <>
            <button
              onClick={() => window.cleanpc.openWindowsSettings('ms-settings:windowsupdate-optionalupdates')}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-medium glass-panel glass-panel-hover cursor-pointer"
            >
              <ExternalLink className="w-3.5 h-3.5 text-sky-400" />
              Windows Optional Updates
            </button>
            <button
              onClick={load}
              disabled={loading}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold text-white bg-gradient-to-r from-sky-500 to-cyan-500 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh Drivers
            </button>
          </>
        }
      />

      <GlassCard className="p-3">
        <div className="relative">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search devices or driver providers..."
            className="w-full pl-9 pr-3 py-2 rounded-xl text-xs bg-slate-500/10 border border-[var(--border-glass)] focus:outline-none"
          />
        </div>
      </GlassCard>

      <GlassCard className="overflow-hidden">
        <div className="overflow-x-auto max-h-[500px] overflow-y-auto">
          <table className="w-full text-left text-xs">
            <thead className="sticky top-0 bg-[var(--bg-sidebar)] border-b border-[var(--border-glass)] text-[var(--text-muted)]">
              <tr>
                <th className="py-3 px-4">Device</th>
                <th className="py-3 px-4">Class</th>
                <th className="py-3 px-4">Provider</th>
                <th className="py-3 px-4">Version</th>
                <th className="py-3 px-4">Driver Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-glass)]">
              {filtered.map((d, i) => (
                <tr key={`${d.deviceName}-${i}`} className="hover:bg-slate-500/5">
                  <td className="py-2.5 px-4 font-medium">{d.deviceName}</td>
                  <td className="py-2.5 px-4 text-[var(--text-muted)]">{d.deviceClass}</td>
                  <td className="py-2.5 px-4 text-[var(--text-secondary)]">{d.provider}</td>
                  <td className="py-2.5 px-4 font-mono">{d.driverVersion}</td>
                  <td className="py-2.5 px-4 text-[var(--text-muted)]">{d.driverDate}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </GlassCard>
    </div>
  );
};
