"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Activity, History, LayoutDashboard, MonitorPlay, Settings, ShieldAlert, TrafficCone } from "lucide-react";

const items = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/live", label: "Live Monitoring", icon: Activity },
  { href: "/history", label: "Alert History", icon: History },
  { href: "/roadside", label: "Roadside Simulator", icon: TrafficCone, external: true },
  { href: "/settings", label: "Settings", icon: Settings },
];

export default function Sidebar() {
  const path = usePathname();
  return (
    <>
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-slate-800 bg-slate-950 md:flex">
        <div className="flex items-center gap-3 px-5 py-5">
          <div className="grid h-10 w-10 place-items-center rounded-xl bg-gradient-to-br from-amber-400 to-red-500 text-slate-950">
            <ShieldAlert size={22} />
          </div>
          <div>
            <div className="text-lg font-bold leading-tight text-white">RoadGuard AI</div>
            <div className="text-[11px] uppercase tracking-widest text-slate-500">Pedestrian safety</div>
          </div>
        </div>
        <nav className="flex-1 space-y-1 px-3 py-2">
          {items.map(({ href, label, icon: Icon, external }) => {
            const active = href === "/" ? path === "/" : path.startsWith(href);
            return (
              <Link
                key={href}
                href={href}
                target={external ? "_blank" : undefined}
                className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition ${
                  active ? "bg-slate-800 text-white" : "text-slate-400 hover:bg-slate-900 hover:text-white"
                }`}
              >
                <Icon size={18} />
                {label}
                {external && <MonitorPlay size={13} className="ml-auto text-slate-600" />}
              </Link>
            );
          })}
        </nav>
        <p className="m-3 rounded-lg border border-slate-800 bg-slate-900/60 p-3 text-[11px] leading-relaxed text-slate-500">
          Risk levels are <b className="text-slate-400">estimates</b> from video analysis. They are not confirmed collisions, and the
          system does not guarantee collision prevention.
        </p>
      </aside>

      {/* Mobile top bar */}
      <header className="sticky top-0 z-30 border-b border-slate-800 bg-slate-950/95 backdrop-blur md:hidden">
        <div className="flex items-center gap-2 px-4 py-3">
          <ShieldAlert size={20} className="text-amber-400" />
          <span className="font-bold text-white">RoadGuard AI</span>
        </div>
        <nav className="flex gap-1 overflow-x-auto px-3 pb-2">
          {items.map(({ href, label, icon: Icon, external }) => {
            const active = href === "/" ? path === "/" : path.startsWith(href);
            return (
              <Link
                key={href}
                href={href}
                target={external ? "_blank" : undefined}
                className={`flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium ${
                  active ? "bg-slate-700 text-white" : "bg-slate-900 text-slate-400"
                }`}
              >
                <Icon size={14} />
                {label}
              </Link>
            );
          })}
        </nav>
      </header>
    </>
  );
}
