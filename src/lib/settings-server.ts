import { eq } from "drizzle-orm";
import { db } from "@/db";
import { appSettings } from "@/db/schema";
import { DEFAULT_SETTINGS, type Settings } from "./types";

const RANGES: Record<keyof Settings, [number, number]> = {
  confidence: [0.1, 0.95],
  mediumThreshold: [0.05, 0.95],
  criticalThreshold: [0.1, 0.99],
  cooldownSeconds: [0, 300],
  minConsecutiveFrames: [1, 30],
  maxTtc: [0.5, 15],
  proximityFactor: [0.5, 10],
  minVehicleSpeed: [0.01, 2],
  weightProximity: [0, 1],
  weightHeading: [0, 1],
  weightTtc: [0, 1],
  weightPath: [0, 1],
  weightMotion: [0, 1],
  roadsideDisplaySeconds: [2, 120],
  logMedium: [0, 1],
};

export function sanitizeSettings(input: Record<string, unknown>, base: Settings = DEFAULT_SETTINGS): Settings {
  const out: Settings = { ...base };
  for (const key of Object.keys(RANGES) as (keyof Settings)[]) {
    const v = input[key];
    if (v === undefined) continue;
    if (key === "logMedium") {
      out.logMedium = Boolean(v);
      continue;
    }
    const n = Number(v);
    if (!Number.isFinite(n)) continue;
    const [lo, hi] = RANGES[key];
    (out[key] as number) = Math.min(hi, Math.max(lo, n));
  }
  if (out.mediumThreshold >= out.criticalThreshold) out.mediumThreshold = Math.max(0.05, out.criticalThreshold - 0.05);
  out.minConsecutiveFrames = Math.round(out.minConsecutiveFrames);
  return out;
}

export async function getSettings(): Promise<Settings> {
  const rows = await db.select().from(appSettings).where(eq(appSettings.id, 1));
  if (!rows[0]) return { ...DEFAULT_SETTINGS };
  return sanitizeSettings(rows[0].data, DEFAULT_SETTINGS);
}

export async function saveSettings(s: Settings) {
  await db
    .insert(appSettings)
    .values({ id: 1, data: s as unknown as Record<string, number | boolean> })
    .onConflictDoUpdate({ target: appSettings.id, set: { data: s as unknown as Record<string, number | boolean> } });
}
