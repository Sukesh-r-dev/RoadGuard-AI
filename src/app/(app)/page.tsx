"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { AlertTriangle, Car, CircleDot, Clock, Footprints, Gauge, Radio, TrafficCone } from "lucide-react";
import { Card, PageHeader, RiskBadge, fmtDateTime } from "@/components/ui";
import { useEvents } from "@/hooks/useEvents";
import type { AlertRecord, DetectionState, MonitoringState, RiskLevel } from "@/lib/types";

interface Stats {
  totalPedestrians: number;
  totalVehicles: number;
  totalCritical: number;
  alertsToday: number;
  currentRisk: RiskLevel;
  detection: DetectionState;
  monitoring: MonitoringState;
  hourly: { hoursAgo: number; critical: number; medium: number }[];
}

const riskColor: Record<RiskLevel, string> = {
  LOW: "text-emerald-400",
  MEDIUM: "text-amber-400",
  CRITICAL: "text-red-400",
};

export default function DashboardPage() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [recent, setRecent] = useState<AlertRecord[]>([]);
  const [live, setLive] = useState<DetectionState | null>(null);

  const load = useCallback(async () => {
    const midnight = new Date();
    midnight.setHours(0, 0, 0, 0);
    const [s, a] = await Promise.all([
      fetch(`/api/stats?since=${encodeURIComponent(midnight.toISOString())}`).then((r) => r.json()),
      fetch("/api/alerts?limit=6").then((r) => r.json()),
    ]);
    setStats(s);
    setLive(s.detection);
    setRecent(a.items);
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
    const i = setInterval(load, 8000);
    return () => clearInterval(i);
  }, [load]);

  const connected = useEvents(
    {
      detections: (d: DetectionState) => setLive(d),
      alert: () => load(),
      monitoring: () => load(),
    },
    ["detections", "alert", "monitoring"],
  );

  const risk: RiskLevel = live?.active ? live.riskLevel : "LOW";
  const chart = (stats?.hourly ?? []).map((h) => {
    const d = new Date(Date.now() - h.hoursAgo * 3600_000);
    return { hour: `${d.getHours()}:00`, Critical: h.critical, Medium: h.medium };
  });

  const cards = [
    { label: "Pedestrians detected", value: stats?.totalPedestrians ?? 0, icon: Footprints, tone: "text-emerald-400" },
    { label: "Vehicles detected", value: stats?.totalVehicles ?? 0, icon: Car, tone: "text-sky-400" },
    { label: "Critical interactions", value: stats?.totalCritical ?? 0, icon: AlertTriangle, tone: "text-red-400" },
    { label: "Alerts today", value: stats?.alertsToday ?? 0, icon: Clock, tone: "text-amber-400" },
  ];

  return (
    <>
      <PageHeader title="Dashboard" subtitle="Overview of pedestrian–vehicle interaction monitoring">
        <div className="flex items-center gap-2 text-xs text-slate-400">
          <span className={`h-2 w-2 rounded-full ${connected ? "bg-emerald-400" : "bg-slate-600"}`} />
          {connected ? "Real-time stream connected" : "Connecting…"}
        </div>
      </PageHeader>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        {cards.map(({ label, value, icon: Icon, tone }) => (
          <Card key={label} className="p-5">
            <div className="flex items-center justify-between text-slate-400">
              <span className="text-sm">{label}</span>
              <Icon size={18} className={tone} />
            </div>
            <div className="mt-3 text-3xl font-bold text-white">{value.toLocaleString()}</div>
          </Card>
        ))}
        <Card className={`p-5 ${risk === "CRITICAL" ? "animate-pulse border-red-500/60 bg-red-950/40" : ""}`}>
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-sm">Current risk level</span>
            <Gauge size={18} className={riskColor[risk]} />
          </div>
          <div className={`mt-3 text-3xl font-bold ${riskColor[risk]}`}>{risk}</div>
          <div className="mt-1 text-xs text-slate-500">
            {live?.active
              ? `${live.source === "demo" ? "Simulated demo" : live.source} · ${live.fps.toFixed(0)} fps`
              : "Monitoring is not running"}
          </div>
        </Card>
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        <Card className="p-5 xl:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-semibold text-white">Alerts – last 24 hours</h2>
            <span className="text-xs text-slate-500">per hour</span>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chart}>
                <CartesianGrid stroke="#1e293b" vertical={false} />
                <XAxis dataKey="hour" stroke="#64748b" fontSize={11} interval={2} />
                <YAxis stroke="#64748b" fontSize={11} allowDecimals={false} />
                <Tooltip contentStyle={{ background: "#0f172a", border: "1px solid #334155", borderRadius: 8 }} />
                <Bar dataKey="Critical" stackId="a" fill="#ef4444" radius={[3, 3, 0, 0]} />
                <Bar dataKey="Medium" stackId="a" fill="#f59e0b" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="p-5">
          <h2 className="mb-4 font-semibold text-white">Quick demo</h2>
          <ol className="space-y-3 text-sm text-slate-300">
            <li className="flex gap-3">
              <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-slate-800 text-xs font-bold">1</span>
              Open the roadside simulator in a second window.
            </li>
            <li className="flex gap-3">
              <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-slate-800 text-xs font-bold">2</span>
              Start Live Monitoring (webcam, video upload, or the labelled demo scene).
            </li>
            <li className="flex gap-3">
              <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-slate-800 text-xs font-bold">3</span>
              Watch the critical alert appear on both screens and in the history.
            </li>
          </ol>
          <div className="mt-5 flex flex-wrap gap-2">
            <Link href="/live" className="inline-flex items-center gap-2 rounded-lg bg-amber-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-amber-400">
              <Radio size={16} /> Live Monitoring
            </Link>
            <Link href="/roadside" target="_blank" className="inline-flex items-center gap-2 rounded-lg border border-slate-700 px-4 py-2 text-sm font-semibold text-slate-200 hover:bg-slate-800">
              <TrafficCone size={16} /> Roadside screen
            </Link>
          </div>
        </Card>
      </div>

      <Card className="mt-6 p-5">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-semibold text-white">Recent alerts</h2>
          <Link href="/history" className="text-sm text-amber-400 hover:underline">
            View all
          </Link>
        </div>
        {recent.length === 0 ? (
          <p className="py-8 text-center text-sm text-slate-500">No alerts recorded yet. Start monitoring to generate events.</p>
        ) : (
          <ul className="divide-y divide-slate-800">
            {recent.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center gap-3 py-3 text-sm">
                <CircleDot size={14} className={a.riskLevel === "CRITICAL" ? "text-red-400" : "text-amber-400"} />
                <RiskBadge level={a.riskLevel} />
                <span className="text-slate-300">
                  Vehicle #{a.vehicleTrackId} ({a.vehicleClass}) ↔ Pedestrian #{a.pedestrianTrackId}
                </span>
                {a.source === "demo" && <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] uppercase text-slate-400">simulated demo</span>}
                <span className="ml-auto text-xs text-slate-500">{fmtDateTime(a.createdAt)}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <p className="mt-4 text-xs text-slate-500">
        Counts are unique tracked objects. Risk values are estimates from 2-D video motion and are not confirmed collisions.
      </p>
    </>
  );
}
