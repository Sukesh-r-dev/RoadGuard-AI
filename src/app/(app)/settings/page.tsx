"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, RotateCcw, Save } from "lucide-react";
import { Card, PageHeader } from "@/components/ui";
import { DEFAULT_SETTINGS, type Settings } from "@/lib/types";

type NumKey = Exclude<keyof Settings, "logMedium">;

interface Field {
  key: NumKey;
  label: string;
  help: string;
  min: number;
  max: number;
  step: number;
  unit?: string;
}

const groups: { title: string; fields: Field[] }[] = [
  {
    title: "Detection",
    fields: [{ key: "confidence", label: "Detection confidence", help: "Minimum confidence for a detection to start a track.", min: 0.1, max: 0.95, step: 0.05 }],
  },
  {
    title: "Risk thresholds",
    fields: [
      { key: "mediumThreshold", label: "MEDIUM threshold", help: "Risk score at which an interaction is flagged as potential risk.", min: 0.05, max: 0.95, step: 0.05 },
      { key: "criticalThreshold", label: "CRITICAL threshold", help: "Risk score at which an immediate warning is triggered.", min: 0.1, max: 0.99, step: 0.01 },
      { key: "maxTtc", label: "TTC horizon", help: "Collisions further away than this are not considered imminent.", min: 0.5, max: 15, step: 0.5, unit: "s" },
      { key: "proximityFactor", label: "Proximity range", help: "Range (in vehicle widths) over which closeness increases risk.", min: 0.5, max: 10, step: 0.5, unit: "× width" },
      { key: "minVehicleSpeed", label: "Moving-vehicle speed", help: "Vehicle widths per second above which a vehicle counts as moving.", min: 0.01, max: 1, step: 0.01, unit: "w/s" },
    ],
  },
  {
    title: "Alert behaviour",
    fields: [
      { key: "cooldownSeconds", label: "Alert cooldown", help: "No repeated alert for the same ongoing incident within this time.", min: 0, max: 120, step: 1, unit: "s" },
      { key: "minConsecutiveFrames", label: "Consecutive-frame evidence", help: "Critical frames required before an alert fires (reduces false positives).", min: 1, max: 20, step: 1, unit: "frames" },
      { key: "roadsideDisplaySeconds", label: "Roadside display time", help: "How long the roadside screen keeps showing the warning.", min: 2, max: 60, step: 1, unit: "s" },
    ],
  },
  {
    title: "Risk-factor weights (advanced)",
    fields: [
      { key: "weightProximity", label: "Proximity", help: "Weight of vehicle–pedestrian closeness.", min: 0, max: 1, step: 0.05 },
      { key: "weightHeading", label: "Heading", help: "Weight of vehicle driving toward the pedestrian.", min: 0, max: 1, step: 0.05 },
      { key: "weightTtc", label: "Time to collision", help: "Weight of the estimated TTC.", min: 0, max: 1, step: 0.05 },
      { key: "weightPath", label: "Path intersection", help: "Weight of projected-path intersection.", min: 0, max: 1, step: 0.05 },
      { key: "weightMotion", label: "Vehicle motion", help: "Weight of the vehicle actually moving.", min: 0, max: 1, step: 0.05 },
    ],
  },
];

export default function SettingsPage() {
  const [s, setS] = useState<Settings | null>(null);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    fetch("/api/settings")
      .then((r) => r.json())
      .then(setS);
  }, []);

  const save = async () => {
    if (!s) return;
    setBusy(true);
    const r = await fetch("/api/settings", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(s) });
    setS(await r.json());
    setBusy(false);
    setSaved(true);
    setTimeout(() => setSaved(false), 2500);
  };

  const reset = async () => {
    setBusy(true);
    const r = await fetch("/api/settings", { method: "DELETE" });
    setS(await r.json().catch(() => DEFAULT_SETTINGS));
    setBusy(false);
  };

  if (!s) return <p className="text-slate-500">Loading settings…</p>;

  return (
    <>
      <PageHeader title="Settings" subtitle="Detection confidence, risk thresholds and alert cooldown. Changes apply to running monitoring immediately.">
        <div className="flex items-center gap-2">
          <button onClick={reset} disabled={busy} className="inline-flex items-center gap-2 rounded-lg border border-slate-700 px-3 py-2 text-sm text-slate-300 hover:bg-slate-800">
            <RotateCcw size={15} /> Defaults
          </button>
          <button onClick={save} disabled={busy} className="inline-flex items-center gap-2 rounded-lg bg-amber-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-amber-400">
            {saved ? <CheckCircle2 size={16} /> : <Save size={16} />} {saved ? "Saved" : "Save changes"}
          </button>
        </div>
      </PageHeader>

      <div className="grid gap-6 lg:grid-cols-2">
        {groups.map((g) => (
          <Card key={g.title} className="p-5">
            <h2 className="mb-4 font-semibold text-white">{g.title}</h2>
            <div className="space-y-5">
              {g.fields.map((f) => (
                <div key={f.key}>
                  <div className="flex items-center justify-between text-sm">
                    <label htmlFor={f.key} className="font-medium text-slate-200">
                      {f.label}
                    </label>
                    <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-xs text-amber-300">
                      {Number(s[f.key]).toFixed(f.step < 1 ? 2 : 0)} {f.unit ?? ""}
                    </span>
                  </div>
                  <input
                    id={f.key}
                    type="range"
                    min={f.min}
                    max={f.max}
                    step={f.step}
                    value={s[f.key]}
                    onChange={(e) => setS({ ...s, [f.key]: Number(e.target.value) })}
                    className="mt-2 w-full accent-amber-500"
                  />
                  <p className="text-xs text-slate-500">{f.help}</p>
                </div>
              ))}
              {g.title === "Alert behaviour" && (
                <label className="flex items-start gap-3 text-sm">
                  <input type="checkbox" checked={s.logMedium} onChange={(e) => setS({ ...s, logMedium: e.target.checked })} className="mt-1 h-4 w-4 accent-amber-500" />
                  <span>
                    <span className="font-medium text-slate-200">Also log MEDIUM events to history</span>
                    <span className="block text-xs text-slate-500">MEDIUM events are stored for review only; they never trigger the roadside warning.</span>
                  </span>
                </label>
              )}
            </div>
          </Card>
        ))}
      </div>
      <p className="mt-4 text-xs text-slate-500">
        Risk = weighted sum of proximity, heading, TTC, path intersection and vehicle motion — distance alone never creates an alert. A CRITICAL level additionally requires a moving
        vehicle and an intersecting path.
      </p>
    </>
  );
}
