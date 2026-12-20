import { mkdir, readdir, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const UPLOAD_DIR = path.join(process.cwd(), "uploads");
const MAX_BYTES = 500 * 1024 * 1024;
const EXT: Record<string, string> = {
  "video/mp4": ".mp4",
  "video/webm": ".webm",
  "video/quicktime": ".mov",
  "video/x-matroska": ".mkv",
  "video/ogg": ".ogv",
};

/** POST multipart/form-data with field `file` (video). */
export async function POST(req: Request) {
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return Response.json({ error: "Expected multipart/form-data with a `file` field" }, { status: 400 });
  }
  const file = form.get("file");
  if (!(file instanceof File)) return Response.json({ error: "Missing `file` field" }, { status: 400 });
  const ext = EXT[file.type] ?? (path.extname(file.name).toLowerCase().match(/^\.(mp4|webm|mov|mkv|ogv)$/)?.[0] ?? null);
  if (!ext) return Response.json({ error: "Unsupported file type. Use MP4, WebM, MOV or MKV." }, { status: 415 });
  if (file.size > MAX_BYTES) return Response.json({ error: "File too large (max 500 MB)" }, { status: 413 });

  await mkdir(UPLOAD_DIR, { recursive: true });
  const name = `${randomUUID()}${ext}`;
  await writeFile(path.join(UPLOAD_DIR, name), Buffer.from(await file.arrayBuffer()));
  return Response.json({ name, originalName: file.name, size: file.size, url: `/api/videos/${name}` }, { status: 201 });
}

export async function GET() {
  try {
    const files = await readdir(UPLOAD_DIR);
    const items = await Promise.all(
      files.map(async (f) => ({ name: f, size: (await stat(path.join(UPLOAD_DIR, f))).size, url: `/api/videos/${f}` })),
    );
    return Response.json({ items });
  } catch {
    return Response.json({ items: [] });
  }
}
