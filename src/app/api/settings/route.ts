import { getSettings, sanitizeSettings, saveSettings } from "@/lib/settings-server";
import { publish } from "@/lib/server-state";
import { DEFAULT_SETTINGS } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET() {
  return Response.json(await getSettings());
}

export async function PUT(req: Request) {
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || typeof body !== "object") return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  const current = await getSettings();
  const next = sanitizeSettings(body, current);
  await saveSettings(next);
  publish("settings", next);
  return Response.json(next);
}

export async function DELETE() {
  await saveSettings({ ...DEFAULT_SETTINGS });
  publish("settings", DEFAULT_SETTINGS);
  return Response.json(DEFAULT_SETTINGS);
}
