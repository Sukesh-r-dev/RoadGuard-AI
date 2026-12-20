import { eq } from "drizzle-orm";
import { db } from "@/db";
import { alerts } from "@/db/schema";

export const dynamic = "force-dynamic";

/** GET /api/alerts/:id — full alert incl. snapshot (JPEG data URL). `?image=1` returns the raw JPEG. */
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const n = Number(id);
  if (!Number.isInteger(n)) return Response.json({ error: "bad id" }, { status: 400 });
  const rows = await db.select().from(alerts).where(eq(alerts.id, n));
  const row = rows[0];
  if (!row) return Response.json({ error: "not found" }, { status: 404 });

  if (new URL(req.url).searchParams.get("image") === "1") {
    if (!row.snapshot) return Response.json({ error: "no snapshot" }, { status: 404 });
    const b64 = row.snapshot.split(",")[1] ?? "";
    return new Response(Buffer.from(b64, "base64"), {
      headers: { "Content-Type": "image/jpeg", "Cache-Control": "public, max-age=86400" },
    });
  }
  return Response.json({ ...row, createdAt: row.createdAt.toISOString() });
}

export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const n = Number(id);
  if (!Number.isInteger(n)) return Response.json({ error: "bad id" }, { status: 400 });
  await db.delete(alerts).where(eq(alerts.id, n));
  return Response.json({ ok: true });
}
