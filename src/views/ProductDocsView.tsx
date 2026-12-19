import React from 'react';
import { BookOpen, Lock, ShieldCheck } from 'lucide-react';
import { GlassCard, SectionHeader } from '../components/GlassCard';

export const ProductDocsView: React.FC<{ version: string }> = ({ version }) => {
  return (
    <div className="space-y-6">
      <SectionHeader
        title="CleanPC App – BharatUtility by ARRJS"
        subtitle="Clean Smarter. Run Better. • Product Overview, Architecture & Safety Documentation"
      />

      <GlassCard className="p-6 space-y-4">
        <div className="flex items-center gap-4">
          <img
            src="./assets/logo/cleanpc-icon.png"
            alt="CleanPC"
            className="w-12 h-12 object-contain shrink-0"
          />
          <div>
            <h2 className="text-xl font-bold">CleanPC App v{version}</h2>
            <p className="text-xs text-[var(--text-muted)]">
              Standalone Windows Desktop Utility • BharatUtility by ARRJS
            </p>
          </div>
          <img
            src="./assets/logo/logo.svg"
            alt="ARRJS"
            className="h-7 object-contain ml-auto opacity-85"
          />
        </div>
        <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
          CleanPC App is a safety-first Windows 11/10/8/7 desktop PC cleaner, storage analyzer,
          duplicate file finder, and system health companion. All scanning, hashing, diagnostics,
          and cleanup operations run 100% locally on your Windows PC without cloud uploads, ads, or telemetry.
        </p>
      </GlassCard>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <GlassCard className="p-5 space-y-3">
          <h3 className="font-semibold flex items-center gap-2 text-emerald-400">
            <ShieldCheck className="w-5 h-5" />
            Safety Guarantees
          </h3>
          <ul className="text-xs text-[var(--text-secondary)] space-y-2 list-disc pl-4">
            <li>Never modifies or deletes System32, SysWOW64, WinSxS, or Windows Defender files.</li>
            <li>Never performs arbitrary registry cleaning or silent software uninstalls.</li>
            <li>Never deletes user Documents, Pictures, Videos, Music, or Desktop automatically.</li>
            <li>Always retains at least one user-selected copy in Duplicate File Finder.</li>
            <li>Uses Windows Recycle Bin wherever practical and requires explicit confirmation.</li>
          </ul>
        </GlassCard>

        <GlassCard className="p-5 space-y-3">
          <h3 className="font-semibold flex items-center gap-2 text-sky-400">
            <Lock className="w-5 h-5" />
            Local-First Privacy
          </h3>
          <ul className="text-xs text-[var(--text-secondary)] space-y-2 list-disc pl-4">
            <li>Works completely offline with zero user account requirement.</li>
            <li>Zero file uploads, zero filename telemetry, zero advertisements.</li>
            <li>Settings and cleanup history are stored locally in your Windows AppData folder.</li>
            <li>Supports exporting local HTML &amp; JSON System Health Reports.</li>
          </ul>
        </GlassCard>
      </div>

      <GlassCard className="p-5 space-y-2">
        <h3 className="font-semibold flex items-center gap-2">
          <BookOpen className="w-4 h-4 text-cyan-400" />
          Windows Packaging &amp; Updates
        </h3>
        <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
          CleanPC App is packaged for Windows x64 via NSIS Installer and Portable executable.
          Windows Update checks use the official local Windows Update Agent COM interface and open
          the official Windows Settings app for installing OS updates safely.
        </p>
      </GlassCard>
    </div>
  );
};
