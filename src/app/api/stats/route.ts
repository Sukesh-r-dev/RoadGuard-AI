import { and, count, eq, gte, sql } from "drizzle-orm";
import { db } from "@/db";
import { alerts, counters } from "@/db/schema";
import { store } from "@/lib/server-state";

export const dynamic = "force-dynamic";

async function getCounters() {
  const rows = await db.select().from(counters).where(eq(counters.id, 1));
  return rows[0] ?? { id: 1, pedestrians: 0, vehicles: 0 };
}

/** GET /api/stats?since=ISO  (since = start of "today" in the client's timezone) */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const sinceParam = url.searchParams.get("since");
  let since = new Date();
  since.setHours(0, 0, 0, 0);
  if (sinceParam && !Number.isNaN(Date.parse(sinceParam))) since = new Date(sinceParam);

  const c = await getCounters();
  const [critical] = await db.select({ n: count() }).from(alerts).where(eq(alerts.riskLevel, "CRITICAL"));
  const [today] = await db
    .select({ n: count() })
    .from(alerts)
    .where(and(eq(alerts.riskLevel, "CRITICAL"), gte(alerts.createdAt, since)));

  const hourlyRows = await db
    .select({
      hoursAgo: sql<number>`floor(extract(epoch from (now() - ${alerts.createdAt})) / 3600)::int`,
      level: alerts.riskLevel,
      n: count(),
    })
    .from(alerts)
    .where(gte(alerts.createdAt, sql`now() - interval '24 hours'`))
    .groupBy(sql`1`, alerts.riskLevel);

  const hourly = Array.from({ length: 24 }, (_, i) => ({ hoursAgo: 23 - i, critical: 0, medium: 0 }));
  for (const r of hourlyRows) {
    const slot = hourly.find((h) => h.hoursAgo === r.hoursAgo);
    if (!slot) continue;
    if (r.level === "CRITICAL") slot.critical += r.n;
    else slot.medium += r.n;
  }

  return Response.json({
    totalPedestrians: c.pedestrians,
    totalVehicles: c.vehicles,
    totalCritical: critical.n,
    alertsToday: today.n,
    currentRisk: store.detection.active ? store.detection.riskLevel : "LOW",
    detection: store.detection,
    monitoring: store.monitoring,
    hourly,
  });
}

/** POST { pedestrians, vehicles } — increments the lifetime counters of unique tracked objects. */
export async function POST(req: Request) {
  const b = (await req.json().catch(() => null)) as { pedestrians?: number; vehicles?: number } | null;
  const p = Math.max(0, Math.floor(Number(b?.pedestrians) || 0));
  const v = Math.max(0, Math.floor(Number(b?.vehicles) || 0));
  if (p === 0 && v === 0) return Response.json({ ok: true });
  await db
    .insert(counters)
    .values({ id: 1, pedestrians: p, vehicles: v })
    .onConflictDoUpdate({
      target: counters.id,
      set: { pedestrians: sql`${counters.pedestrians} + ${p}`, vehicles: sql`${counters.vehicles} + ${v}` },
    });
  return Response.json({ ok: true });
}

export async function DELETE() {
  await db.delete(counters);
  return Response.json({ ok: true });
}
