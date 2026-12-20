import type { ReactNode } from "react";
import type { RiskLevel } from "@/lib/types";

const levelStyle: Record<RiskLevel, string> = {
  LOW: "bg-emerald-500/15 text-emerald-300 ring-emerald-500/30",
  MEDIUM: "bg-amber-500/15 text-amber-300 ring-amber-500/30",
  CRITICAL: "bg-red-500/20 text-red-300 ring-red-500/40",
};

export function RiskBadge({ level, className = "" }: { level: RiskLevel | string; className?: string }) {
  const l = (level in levelStyle ? level : "LOW") as RiskLevel;
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-bold tracking-wide ring-1 ${levelStyle[l]} ${className}`}>
      {l}
    </span>
  );
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-2xl border border-slate-800 bg-slate-900/70 ${className}`}>{children}</div>;
}

export function PageHeader({ title, subtitle, children }: { title: string; subtitle?: string; children?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-bold text-white">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-slate-400">{subtitle}</p>}
      </div>
      {children}
    </div>
  );
}

export function fmtDateTime(iso: string | number) {
  return new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "medium" });
}

export function fmtTime(iso: string | number) {
  return new Date(iso).toLocaleTimeString();
}
