import { and, count, desc, eq, gte, lte, sql } from "drizzle-orm";
import { db } from "@/db";
import { alerts } from "@/db/schema";
import { publish } from "@/lib/server-state";
import { getSettings } from "@/lib/settings-server";
import type { AlertRecord, RiskLevel, SourceType } from "@/lib/types";

export const dynamic = "force-dynamic";

const cols = {
  id: alerts.id,
  createdAt: alerts.createdAt,
  riskLevel: alerts.riskLevel,
  riskScore: alerts.riskScore,
  vehicleTrackId: alerts.vehicleTrackId,
  pedestrianTrackId: alerts.pedestrianTrackId,
  vehicleClass: alerts.vehicleClass,
  ttc: alerts.ttc,
  distance: alerts.distance,
  source: alerts.source,
  details: alerts.details,
  hasSnapshot: sql<boolean>`${alerts.snapshot} is not null`,
};

/**
 * GET /api/alerts?from=ISO&to=ISO&level=CRITICAL|MEDIUM&limit=50&offset=0
 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const from = url.searchParams.get("from");
  const to = url.searchParams.get("to");
  const level = url.searchParams.get("level");
  const limit = Math.min(200, Math.max(1, Number(url.searchParams.get("limit")) || 50));
  const offset = Math.max(0, Number(url.searchParams.get("offset")) || 0);

  const conds = [];
  if (from && !Number.isNaN(Date.parse(from))) conds.push(gte(alerts.createdAt, new Date(from)));
  if (to && !Number.isNaN(Date.parse(to))) conds.push(lte(alerts.createdAt, new Date(to)));
  if (level === "CRITICAL" || level === "MEDIUM") conds.push(eq(alerts.riskLevel, level));
  const where = conds.length ? and(...conds) : undefined;

  const items = await db.select(cols).from(alerts).where(where).orderBy(desc(alerts.createdAt)).limit(limit).offset(offset);
  const [total] = await db.select({ n: count() }).from(alerts).where(where);

  return Response.json({
    items: items.map((i) => ({ ...i, createdAt: i.createdAt.toISOString() })),
    total: total.n,
  });
}

/** POST — called by the monitoring client when the risk engine raises an alert event. */
export async function POST(req: Request) {
  const b = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!b) return Response.json({ error: "Invalid JSON body" }, { status: 400 });

  const level = b.riskLevel as RiskLevel;
  if (level !== "CRITICAL" && level !== "MEDIUM") {
    return Response.json({ error: "riskLevel must be MEDIUM or CRITICAL (LOW never creates an alert)" }, { status: 400 });
  }
  const vehicleTrackId = Number(b.vehicleTrackId);
  const pedestrianTrackId = Number(b.pedestrianTrackId);
  if (!Number.isInteger(vehicleTrackId) || !Number.isInteger(pedestrianTrackId)) {
    return Response.json({ error: "vehicleTrackId and pedestrianTrackId required" }, { status: 400 });
  }
  const source = (["webcam", "video", "demo"].includes(String(b.source)) ? b.source : "demo") as SourceType;

  // Server-side duplicate handling (same pair, same source, same level within the cooldown window)
  const settings = await getSettings();
  const windowSec = Math.max(1, settings.cooldownSeconds);
  const dup = await db
    .select({ id: alerts.id })
    .from(alerts)
    .where(
      and(
        eq(alerts.vehicleTrackId, vehicleTrackId),
        eq(alerts.pedestrianTrackId, pedestrianTrackId),
        eq(alerts.riskLevel, level),
        eq(alerts.source, source),
        gte(alerts.createdAt, sql`now() - make_interval(secs => ${windowSec})`),
      ),
    )
    .limit(1);
  if (dup.length) return Response.json({ duplicate: true, id: dup[0].id }, { status: 200 });

  const snapshot = typeof b.snapshot === "string" && b.snapshot.startsWith("data:image/") && b.snapshot.length < 2_000_000 ? b.snapshot : null;

  const [row] = await db
    .insert(alerts)
    .values({
      riskLevel: level,
      riskScore: Number(b.riskScore) || 0,
      vehicleTrackId,
      pedestrianTrackId,
      vehicleClass: String(b.vehicleClass ?? "car").slice(0, 32),
      ttc: b.ttc == null ? null : Number(b.ttc),
      distance: b.distance == null ? null : Number(b.distance),
      source,
      details: (typeof b.details === "object" && b.details ? b.details : {}) as Record<string, unknown>,
      snapshot,
    })
    .returning({ id: alerts.id, createdAt: alerts.createdAt });

  const record: AlertRecord = {
    id: row.id,
    createdAt: row.createdAt.toISOString(),
    riskLevel: level,
    riskScore: Number(b.riskScore) || 0,
    vehicleTrackId,
    pedestrianTrackId,
    vehicleClass: String(b.vehicleClass ?? "car"),
    ttc: b.ttc == null ? null : Number(b.ttc),
    distance: b.distance == null ? null : Number(b.distance),
    source,
    details: (b.details as Record<string, unknown>) ?? {},
    hasSnapshot: snapshot !== null,
  };
  publish("alert", record); // dashboard + roadside simulator receive this instantly
  return Response.json(record, { status: 201 });
}

export async function DELETE() {
  await db.delete(alerts);
  return Response.json({ ok: true });
}
