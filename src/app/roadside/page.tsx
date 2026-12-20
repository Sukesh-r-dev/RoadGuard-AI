"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Footprints, Radio, TriangleAlert } from "lucide-react";
import { useEvents } from "@/hooks/useEvents";
import type { AlertRecord, MonitoringState, Settings } from "@/lib/types";

interface Active {
  ts: number;
  until: number;
  level: string;
  vehicleId?: number;
  pedId?: number;
  test?: boolean;
}

/**
 * Roadside Alert Simulator — a SOFTWARE simulation of the variable-message sign that approaching
 * drivers would see. It is not a deployed physical device.
 */
export default function RoadsidePage() {
  const [active, setActive] = useState<Active | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [monitoring, setMonitoring] = useState<MonitoringState | null>(null);
  const displayMs = useRef(10_000);

  useEffect(() => {
    fetch("/api/settings")
      .then((r) => r.json())
      .then((s: Settings) => {
        displayMs.current = s.roadsideDisplaySeconds * 1000;
        return fetch("/api/alerts?level=CRITICAL&limit=1").then((r) => r.json());
      })
      .then((r: { items: AlertRecord[] }) => {
        const a = r.items[0];
        if (a) {
          const ts = new Date(a.createdAt).getTime();
          if (Date.now() - ts < displayMs.current) {
            setActive({ ts, until: ts + displayMs.current, level: a.riskLevel, vehicleId: a.vehicleTrackId, pedId: a.pedestrianTrackId });
          }
        }
      })
      .catch(() => {});
    fetch("/api/monitoring")
      .then((r) => r.json())
      .then(setMonitoring)
      .catch(() => {});
  }, []);

  useEffect(() => {
    const i = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(i);
  }, []);

  const connected = useEvents(
    {
      alert: (a: AlertRecord) => {
        if (a.riskLevel !== "CRITICAL") return; // only CRITICAL events trigger the roadside warning
        const ts = Date.now();
        setActive({ ts, until: ts + displayMs.current, level: a.riskLevel, vehicleId: a.vehicleTrackId, pedId: a.pedestrianTrackId });
      },
      monitoring: (m: MonitoringState) => setMonitoring(m),
      settings: (s: Settings) => {
        displayMs.current = s.roadsideDisplaySeconds * 1000;
      },
      hello: (h: { monitoring: MonitoringState }) => setMonitoring(h.monitoring),
    },
    ["alert", "monitoring", "settings", "hello"],
  );

  const showing = active !== null && now < active.until;
  const remaining = showing ? Math.ceil((active!.until - now) / 1000) : 0;

  const test = () => {
    const ts = Date.now();
    setActive({ ts, until: ts + displayMs.current, level: "CRITICAL", test: true });
  };

  return (
    <div className={`relative flex min-h-screen flex-col overflow-hidden transition-colors duration-300 ${showing ? "bg-[#1a0505]" : "bg-slate-950"}`}>
      {/* top bar */}
      <div className="z-10 flex flex-wrap items-center gap-3 px-5 py-3 text-xs text-slate-400">
        <Link href="/" className="inline-flex items-center gap-1 hover:text-white">
          <ArrowLeft size={14} /> Dashboard
        </Link>
        <span className="rounded bg-slate-800 px-2 py-0.5 font-semibold uppercase tracking-wider text-slate-300">Roadside alert simulator</span>
        <span className="flex items-center gap-1.5">
          <span className={`h-2 w-2 rounded-full ${connected ? "bg-emerald-400" : "bg-slate-600"}`} />
          {connected ? "Linked to RoadGuard stream" : "Connecting…"}
        </span>
        <span className="flex items-center gap-1.5">
          <Radio size={13} className={monitoring?.running ? "text-emerald-400" : "text-slate-600"} />
          {monitoring?.running ? `Monitoring active (${monitoring.source === "demo" ? "simulated demo" : monitoring.source})` : "Monitoring idle"}
        </span>
        <button onClick={test} className="ml-auto rounded border border-slate-700 px-2.5 py-1 hover:bg-slate-800">
          Show test warning
        </button>
      </div>

      {/* scene */}
      <div className="relative flex flex-1 flex-col items-center justify-center px-4 pb-24 pt-4">
        {/* wig-wag beacons */}
        {showing && (
          <>
            <div className="wig-a absolute left-[6%] top-[18%] h-16 w-16 rounded-full bg-amber-400 md:h-24 md:w-24" />
            <div className="wig-b absolute right-[6%] top-[18%] h-16 w-16 rounded-full bg-amber-400 md:h-24 md:w-24" />
          </>
        )}

        {/* sign */}
        <div
          className={`w-full max-w-4xl rounded-3xl border-[10px] p-6 text-center md:p-10 ${
            showing ? "sign-flash border-black bg-amber-400 text-black shadow-[0_0_120px_rgba(251,191,36,0.55)]" : "border-slate-800 bg-slate-900 text-slate-600"
          }`}
        >
          {showing ? (
            <>
              <div className="flex items-center justify-center gap-5">
                <TriangleAlert className="h-14 w-14 md:h-24 md:w-24" strokeWidth={2.4} />
                <Footprints className="h-14 w-14 md:h-24 md:w-24" strokeWidth={2.4} />
                <TriangleAlert className="h-14 w-14 md:h-24 md:w-24" strokeWidth={2.4} />
              </div>
              <h1 className="mt-5 text-4xl font-black uppercase leading-[1.05] tracking-tight md:text-7xl">
                Caution!
                <br />
                Pedestrian ahead
                <br />– slow down
              </h1>
              <div className="mt-6 flex flex-wrap items-center justify-center gap-3 text-sm font-bold md:text-lg">
                <span className="rounded-full bg-red-700 px-4 py-1.5 text-white">RISK LEVEL: {active!.level}</span>
                <span className="rounded-full bg-black px-4 py-1.5 text-amber-300">Event time {new Date(active!.ts).toLocaleTimeString()}</span>
                <span className="rounded-full bg-black/80 px-4 py-1.5 text-white">Clears in {remaining}s</span>
              </div>
              {active!.test && <p className="mt-3 text-xs font-semibold uppercase tracking-widest">Test message – no real event</p>}
            </>
          ) : (
            <div className="py-10 md:py-16">
              <Footprints className="mx-auto h-14 w-14 opacity-50 md:h-20 md:w-20" />
              <h2 className="mt-4 text-2xl font-bold uppercase tracking-widest md:text-4xl">Road clear</h2>
              <p className="mt-2 text-sm md:text-base">No critical pedestrian–vehicle interaction. Sign in standby.</p>
            </div>
          )}
        </div>

        {/* sign post + road */}
        <div className="h-12 w-6 bg-slate-700 md:h-16" />
        <div className="absolute inset-x-0 bottom-0 h-20 bg-slate-900">
          <div className="absolute left-0 right-0 top-1/2 h-1 bg-[repeating-linear-gradient(90deg,#e2e8f0_0_40px,transparent_40px_80px)] opacity-60" />
        </div>
      </div>

      <p className="absolute inset-x-0 bottom-1 z-10 px-4 text-center text-[11px] text-slate-500">
        Software simulation of a roadside warning display — no physical roadside device is deployed. Warnings are estimates, not confirmed collisions.
      </p>
    </div>
  );
}
