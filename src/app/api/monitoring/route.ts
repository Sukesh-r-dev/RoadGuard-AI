import { publish, store } from "@/lib/server-state";
import type { SourceType } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET() {
  return Response.json(store.monitoring);
}

/** POST { action: "start" | "stop", source?: "webcam" | "video" | "demo" } */
export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as { action?: string; source?: SourceType } | null;
  if (!body?.action) return Response.json({ error: "action required" }, { status: 400 });

  if (body.action === "start") {
    const source = body.source;
    if (source !== "webcam" && source !== "video" && source !== "demo") {
      return Response.json({ error: "source must be webcam, video or demo" }, { status: 400 });
    }
    store.monitoring = { running: true, source, startedAt: Date.now() };
  } else if (body.action === "stop") {
    store.monitoring = { running: false, source: null, startedAt: null };
    store.detection = { ...store.detection, active: false, riskLevel: "LOW", riskScore: 0, pedestrians: 0, vehicles: 0, fps: 0 };
    publish("detections", store.detection);
  } else {
    return Response.json({ error: "unknown action" }, { status: 400 });
  }
  publish("monitoring", store.monitoring);
  return Response.json(store.monitoring);
}
