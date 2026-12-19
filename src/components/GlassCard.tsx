import React from 'react';
import type { HealthSeverity, SafetyLevel } from '../types/cleanpc';
import { getHealthBadge, getSafetyBadge } from '../utils/format';

export const GlassCard: React.FC<{
  children: React.ReactNode;
  className?: string;
  hover?: boolean;
}> = ({ children, className = '', hover = false }) => (
  <div
    className={`glass-panel rounded-2xl ${hover ? 'glass-panel-hover' : ''} ${className}`}
  >
    {children}
  </div>
);

export const StatusBadge: React.FC<{ severity: HealthSeverity; text?: string }> = ({
  severity,
  text,
}) => {
  const b = getHealthBadge(severity);
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium border ${b.className}`}
    >
      <span className="w-1.5 h-1.5 rounded-full bg-current" />
      {text || b.label}
    </span>
  );
};

export const SafetyBadge: React.FC<{ level: SafetyLevel }> = ({ level }) => {
  const b = getSafetyBadge(level);
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${b.className}`}
    >
      {b.label}
    </span>
  );
};

export const SectionHeader: React.FC<{
  title: string;
  subtitle: string;
  actions?: React.ReactNode;
}> = ({ title, subtitle, actions }) => (
  <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
    <div>
      <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
      <p className="text-sm text-[var(--text-muted)] mt-0.5">{subtitle}</p>
    </div>
    {actions && <div className="flex items-center gap-2.5">{actions}</div>}
  </div>
);
