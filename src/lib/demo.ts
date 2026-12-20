import type { Detection } from "./types";

/**
 * DEMO MODE — a synthetic, clearly labelled road scene.
 * These are SIMULATED detections (no neural network is involved). They are fed through the
 * same tracker / risk engine / alert pipeline as real camera detections so the whole
 * end-to-end flow can be demonstrated without a camera or a model download.
 */
export const DEMO_W = 960;
export const DEMO_H = 540;
const CYCLE = 14;

interface Obj {
  kind: "pedestrian" | "vehicle";
  label: string;
  cx: number;
  cy: number;
  w: number;
  h: number;
}

function sceneObjects(t: number): Obj[] {
  const c = t % CYCLE;
  const out: Obj[] = [];
  // Hero vehicle: car driving left -> right, lane 1
  const carX = -120 + 190 * c;
  if (carX < DEMO_W + 120) out.push({ kind: "vehicle", label: "car", cx: carX, cy: 300, w: 150, h: 80 });
  // Hero pedestrian: leaves the top sidewalk and walks across the road (no zebra crossing)
  const pedY = 140 + 45 * c;
  if (pedY < 575) out.push({ kind: "pedestrian", label: "person", cx: 600, cy: pedY, w: 30, h: 70 });
  // Background pedestrian walking along the top sidewalk (safe, should stay LOW)
  out.push({ kind: "pedestrian", label: "person", cx: 100 + 45 * c, cy: 125, w: 30, h: 70 });
  // Later in the cycle a bus drives right -> left in the lower lane (no pedestrian nearby)
  if (c >= 10) out.push({ kind: "vehicle", label: "bus", cx: 1100 - 250 * (c - 10), cy: 395, w: 210, h: 90 });
  return out;
}

export function demoDetections(t: number): Detection[] {
  const dets: Detection[] = [];
  sceneObjects(t).forEach((o, i) => {
    const jx = Math.sin(t * 13 + i * 2) * 1.5;
    const jy = Math.cos(t * 11 + i) * 1.5;
    const x = o.cx - o.w / 2 + jx;
    const y = o.cy - o.h / 2 + jy;
    if (x + o.w < 0 || x > DEMO_W || y + o.h < 0 || y > DEMO_H) return;
    dets.push({ kind: o.kind, label: o.label, score: o.kind === "vehicle" ? 0.93 : 0.86, x, y, w: o.w, h: o.h });
  });
  return dets;
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function drawDemoScene(ctx: CanvasRenderingContext2D, t: number) {
  // sidewalks + buildings
  ctx.fillStyle = "#1e293b";
  ctx.fillRect(0, 0, DEMO_W, DEMO_H);
  ctx.fillStyle = "#0f172a";
  for (let i = 0; i < 8; i++) ctx.fillRect(i * 125 + 6, 0, 112, 60 + ((i * 37) % 40));
  ctx.fillStyle = "#334155";
  ctx.fillRect(0, 70, DEMO_W, 160);
  ctx.fillRect(0, 450, DEMO_W, 90);
  // road
  ctx.fillStyle = "#111827";
  ctx.fillRect(0, 230, DEMO_W, 220);
  ctx.strokeStyle = "#e5e7eb";
  ctx.lineWidth = 3;
  ctx.setLineDash([30, 24]);
  ctx.beginPath();
  ctx.moveTo(0, 345);
  ctx.lineTo(DEMO_W, 345);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.strokeStyle = "#94a3b8";
  ctx.beginPath();
  ctx.moveTo(0, 230);
  ctx.lineTo(DEMO_W, 230);
  ctx.moveTo(0, 450);
  ctx.lineTo(DEMO_W, 450);
  ctx.stroke();

  for (const o of sceneObjects(t)) {
    const x = o.cx - o.w / 2;
    const y = o.cy - o.h / 2;
    if (o.kind === "vehicle") {
      const isBus = o.label === "bus";
      ctx.fillStyle = isBus ? "#f59e0b" : "#3b82f6";
      roundRect(ctx, x, y, o.w, o.h, 12);
      ctx.fill();
      ctx.fillStyle = "#cbd5e1";
      if (isBus) {
        for (let i = 0; i < 5; i++) ctx.fillRect(x + 14 + i * 38, y + 12, 28, 22);
      } else {
        ctx.fillRect(x + 30, y + 10, 36, o.h - 20);
        ctx.fillRect(x + 84, y + 10, 30, o.h - 20);
      }
      ctx.fillStyle = "#020617";
      ctx.fillRect(x + 18, y - 4, 22, 8);
      ctx.fillRect(x + o.w - 40, y - 4, 22, 8);
      ctx.fillRect(x + 18, y + o.h - 4, 22, 8);
      ctx.fillRect(x + o.w - 40, y + o.h - 4, 22, 8);
    } else {
      const step = Math.sin(t * 9 + o.cx) * 6;
      ctx.strokeStyle = "#f8fafc";
      ctx.lineWidth = 5;
      ctx.lineCap = "round";
      const top = o.cy - o.h / 2;
      ctx.beginPath();
      ctx.arc(o.cx, top + 9, 8, 0, Math.PI * 2);
      ctx.fillStyle = "#f8fafc";
      ctx.fill();
      ctx.moveTo(o.cx, top + 18);
      ctx.lineTo(o.cx, top + 44);
      ctx.moveTo(o.cx, top + 44);
      ctx.lineTo(o.cx - step, top + 70);
      ctx.moveTo(o.cx, top + 44);
      ctx.lineTo(o.cx + step, top + 70);
      ctx.moveTo(o.cx, top + 24);
      ctx.lineTo(o.cx + step, top + 40);
      ctx.moveTo(o.cx, top + 24);
      ctx.lineTo(o.cx - step, top + 40);
      ctx.stroke();
    }
  }
}
