import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  ExternalLink,
  History,
  Lock,
  RefreshCw,
  Shield,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { GlassCard, SectionHeader, StatusBadge } from '../components/GlassCard';
import type {
  PrivacySettingStatus,
  SecurityIncident,
  SecurityOverviewData,
  WindowsChangeEvent,
} from '../types/cleanpc';
import { formatDateTime } from '../utils/format';

export const SecuritySuiteView: React.FC<{
  mode: 'overview' | 'defender' | 'firewall' | 'incidents';
}> = ({ mode }) => {
  const [data, setData] = useState<SecurityOverviewData | null>(null);
  const [loading, setLoading] = useState(false);
  const [acked, setAcked] = useState<Set<string>>(new Set());

  const load = async () => {
    setLoading(true);
    try {
      setData(await window.cleanpc.getSecurityOverview());
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const titleMap = {
    overview: 'Windows Security Center',
    defender: 'Microsoft Defender Monitor',
    firewall: 'Windows Firewall Monitor',
    incidents: 'Security Incident Monitor',
  };

  const ackIncident = (inc: SecurityIncident) => {
    setAcked((prev) => new Set(prev).add(inc.id));
  };

  return (
    <div className="space-y-6">
      <SectionHeader
        title={titleMap[mode]}
        subtitle="Diagnostic monitoring layer for Microsoft Defender, Windows Firewall, UAC, TPM & Security Events"
        actions={
          <>
            <button
              onClick={() => window.cleanpc.openWindowsSettings('windowsdefender://')}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-medium glass-panel glass-panel-hover cursor-pointer"
            >
              <ExternalLink className="w-3.5 h-3.5 text-sky-400" />
              Open Windows Security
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

      {!data ? (
        <GlassCard className="p-8 text-center text-sm text-[var(--text-muted)]">
          Inspecting Windows Security posture...
        </GlassCard>
      ) : (
        <>
          {(mode === 'overview' || mode === 'defender') && (
            <GlassCard className="p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-semibold flex items-center gap-2">
                  <ShieldCheck className="w-5 h-5 text-emerald-400" />
                  Microsoft Defender Antivirus
                </h3>
                <StatusBadge severity={data.defender.status} />
              </div>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
                <div className="p-3 rounded-xl bg-slate-500/5">
                  <span className="text-[var(--text-muted)] block">Real-Time Protection</span>
                  <span className="font-semibold">{data.defender.realTimeProtection ? 'Enabled' : 'Disabled'}</span>
                </div>
                <div className="p-3 rounded-xl bg-slate-500/5">
                  <span className="text-[var(--text-muted)] block">Signature Version</span>
                  <span className="font-semibold">{data.defender.signatureVersion}</span>
                </div>
                <div className="p-3 rounded-xl bg-slate-500/5">
                  <span className="text-[var(--text-muted)] block">Definition Age</span>
                  <span className="font-semibold">
                    {data.defender.signatureAgeDays !== null ? `${data.defender.signatureAgeDays} day(s)` : 'Unknown'}
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-slate-500/5">
                  <span className="text-[var(--text-muted)] block">Last Quick Scan</span>
                  <span className="font-semibold">{formatDateTime(data.defender.lastQuickScan)}</span>
                </div>
              </div>
            </GlassCard>
          )}

          {(mode === 'overview' || mode === 'firewall') && (
            <GlassCard className="p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-semibold flex items-center gap-2">
                  <Shield className="w-5 h-5 text-sky-400" />
                  Windows Firewall Profiles
                </h3>
                <StatusBadge severity={data.firewall.status} />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                {[
                  { label: 'Domain Profile', on: data.firewall.domainEnabled },
                  { label: 'Private Profile', on: data.firewall.privateEnabled },
                  { label: 'Public Profile', on: data.firewall.publicEnabled },
                ].map((p) => (
                  <div key={p.label} className="p-3 rounded-xl bg-slate-500/5 flex items-center justify-between">
                    <span>{p.label}</span>
                    <span className={`font-semibold ${p.on ? 'text-emerald-400' : 'text-rose-400'}`}>
                      {p.on ? 'Active' : 'Disabled'}
                    </span>
                  </div>
                ))}
              </div>
            </GlassCard>
          )}

          {mode === 'overview' && (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-xs">
              <GlassCard className="p-4">
                <span className="text-[var(--text-muted)] block">UAC</span>
                <span className="text-sm font-semibold mt-1 block">{data.uacEnabled ? 'Enabled' : 'Disabled'}</span>
              </GlassCard>
              <GlassCard className="p-4">
                <span className="text-[var(--text-muted)] block">Secure Boot</span>
                <span className="text-sm font-semibold mt-1 block">{data.secureBootStatus}</span>
              </GlassCard>
              <GlassCard className="p-4">
                <span className="text-[var(--text-muted)] block">TPM Chip</span>
                <span className="text-sm font-semibold mt-1 block">{data.tpmPresent ? 'Present' : 'Unavailable'}</span>
              </GlassCard>
              <GlassCard className="p-4">
                <span className="text-[var(--text-muted)] block">Failed Logins (7d)</span>
                <span className="text-sm font-semibold mt-1 block">{data.recentFailedLogins}</span>
              </GlassCard>
            </div>
          )}

          {(mode === 'overview' || mode === 'incidents') && (
            <GlassCard className="p-5 space-y-3">
              <h3 className="font-semibold flex items-center gap-2">
                <ShieldAlert className="w-5 h-5 text-amber-400" />
                Detected Security Findings ({data.incidents.length})
              </h3>
              {data.incidents.length === 0 ? (
                <div className="py-6 text-center text-sm text-emerald-400">
                  No active security configuration warnings detected.
                </div>
              ) : (
                <div className="space-y-3">
                  {data.incidents.map((inc) => {
                    const isAck = acked.has(inc.id);
                    return (
                      <div
                        key={inc.id}
                        className={`p-4 rounded-xl border text-xs space-y-1.5 ${
                          isAck ? 'opacity-60 border-[var(--border-glass)]' : 'bg-amber-500/5 border-amber-500/30'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-sm flex items-center gap-2">
                            <AlertTriangle className="w-4 h-4 text-amber-400" />
                            [{inc.severity}] {inc.description}
                          </span>
                          <div className="flex items-center gap-2">
                            {inc.settingsUri && (
                              <button
                                onClick={() => window.cleanpc.openWindowsSettings(inc.settingsUri!)}
                                className="px-2.5 py-1 rounded-lg bg-sky-500/15 text-sky-400 cursor-pointer"
                              >
                                Fix in Windows
                              </button>
                            )}
                            {!isAck && (
                              <button
                                onClick={() => ackIncident(inc)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg glass-panel cursor-pointer"
                              >
                                <Check className="w-3 h-3" /> Acknowledge
                              </button>
                            )}
                          </div>
                        </div>
                        <p className="text-[var(--text-muted)]">
                          <strong>Why it matters:</strong> {inc.whyItMatters} • <strong>Evidence:</strong> {inc.evidence}
                        </p>
                      </div>
                    );
                  })}
                </div>
              )}
            </GlassCard>
          )}
        </>
      )}
    </div>
  );
};

export const PrivacyCheckerView: React.FC = () => {
  const [items, setItems] = useState<PrivacySettingStatus[]>([]);
  useEffect(() => {
    window.cleanpc.getPrivacySettings().then(setItems);
  }, []);

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Privacy & Permissions Checker"
        subtitle="Inspect Windows Camera, Microphone, Location & Background app permissions"
      />
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {items.map((item) => (
          <GlassCard key={item.id} className="p-5 flex items-start justify-between gap-4">
            <div className="space-y-1">
              <div className="font-semibold text-sm flex items-center gap-2">
                <Lock className="w-4 h-4 text-sky-400" />
                {item.name}
              </div>
              <p className="text-xs text-[var(--text-muted)]">{item.description}</p>
              <div className="text-xs font-medium text-sky-400 pt-1">Current: {item.status}</div>
            </div>
            <button
              onClick={() => window.cleanpc.openWindowsSettings(item.settingsUri)}
              className="shrink-0 inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs glass-panel glass-panel-hover cursor-pointer"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              Manage
            </button>
          </GlassCard>
        ))}
      </div>
    </div>
  );
};

export const WindowsChangesView: React.FC = () => {
  const [changes, setChanges] = useState<WindowsChangeEvent[]>([]);
  useEffect(() => {
    window.cleanpc.getWindowsChanges().then(setChanges);
  }, []);

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Windows Changes Tracker"
        subtitle="Transparent local timeline of tracked configuration, startup, and application changes"
      />
      <GlassCard className="p-5">
        {changes.length === 0 ? (
          <div className="py-8 text-center text-sm text-[var(--text-muted)]">
            <History className="w-6 h-6 mx-auto mb-2 text-sky-400" />
            Baseline active. Future tracked startup, task, or system changes will appear here with timestamps.
          </div>
        ) : (
          <div className="space-y-3">
            {changes.map((c) => (
              <div key={c.id} className="p-3 rounded-xl bg-slate-500/5 border border-[var(--border-glass)] text-xs">
                <div className="flex justify-between font-semibold">
                  <span>{c.component}: {c.description}</span>
                  <span className="text-[var(--text-muted)]">{formatDateTime(c.timestamp)}</span>
                </div>
                <div className="text-[var(--text-muted)] mt-1">
                  {c.previousState} → {c.newState}
                </div>
              </div>
            ))}
          </div>
        )}
      </GlassCard>
    </div>
  );
};
