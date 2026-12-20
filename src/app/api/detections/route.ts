import { publish, store } from "@/lib/server-state";
import type { RiskLevel } from "@/lib/types";

export const dynamic = "force-dynamic";

/** Latest detection summary (pushed ~1x/second by the active monitoring client). */
export async function GET() {
  return Response.json(store.detection);
}

export async function POST(req: Request) {
  const b = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!b) return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  const level = (["LOW", "MEDIUM", "CRITICAL"].includes(String(b.riskLevel)) ? b.riskLevel : "LOW") as RiskLevel;
  store.detection = {
    active: Boolean(b.active ?? true),
    source: (b.source as DetectionSource) ?? store.monitoring.source,
    riskLevel: level,
    riskScore: Number(b.riskScore) || 0,
    pedestrians: Number(b.pedestrians) || 0,
    vehicles: Number(b.vehicles) || 0,
    fps: Number(b.fps) || 0,
    updatedAt: Date.now(),
  };
  publish("detections", store.detection);
  return Response.json({ ok: true });
}

type DetectionSource = "webcam" | "video" | "demo" | null;
