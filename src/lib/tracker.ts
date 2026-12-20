import type { Detection, ObjectKind, Track } from "./types";

/**
 * ByteTrack-style multi-object tracker (lightweight TypeScript implementation).
 *
 *  - Stage 1: associate ALL existing tracks with HIGH-confidence detections.
 *  - Stage 2: associate still-unmatched tracks with LOW-confidence detections
 *             (this is the core idea of ByteTrack: recover occluded / blurred objects).
 *  - Unmatched high-confidence detections start new tracks.
 *  - Tracks must be seen `minHits` times before they are "confirmed".
 *  - Velocity is estimated by least-squares over a short sliding window of centroids.
 */

interface Internal {
  id: number;
  kind: ObjectKind;
  label: string;
  score: number;
  x: number;
  y: number;
  w: number;
  h: number;
  vx: number;
  vy: number;
  hist: { t: number; cx: number; cy: number }[];
  hits: number;
  lastSeen: number;
  confirmed: boolean;
  matched: boolean;
}

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

function iou(a: Box, b: Box): number {
  const x1 = Math.max(a.x, b.x);
  const y1 = Math.max(a.y, b.y);
  const x2 = Math.min(a.x + a.w, b.x + b.w);
  const y2 = Math.min(a.y + a.h, b.y + b.h);
  const inter = Math.max(0, x2 - x1) * Math.max(0, y2 - y1);
  const union = a.w * a.h + b.w * b.h - inter;
  return union <= 0 ? 0 : inter / union;
}

export class ByteTracker {
  private tracks: Internal[] = [];
  private nextId = 1;
  newPedestrians = 0;
  newVehicles = 0;

  constructor(
    private opts: { minHits: number; maxLostSeconds: number; velocityWindow: number } = {
      minHits: 3,
      maxLostSeconds: 1.0,
      velocityWindow: 0.8,
    },
  ) {}

  reset() {
    this.tracks = [];
    this.nextId = 1;
  }

  update(detections: Detection[], t: number, highThreshold: number): Track[] {
    this.newPedestrians = 0;
    this.newVehicles = 0;
    const high = detections.filter((d) => d.score >= highThreshold);
    const low = detections.filter((d) => d.score < highThreshold && d.score >= Math.max(0.1, highThreshold * 0.5));

    for (const tr of this.tracks) tr.matched = false;

    // Predicted boxes (constant velocity)
    const predicted = new Map<Internal, Box>();
    for (const tr of this.tracks) {
      const dt = Math.max(0, t - tr.lastSeen);
      predicted.set(tr, { x: tr.x + tr.vx * dt, y: tr.y + tr.vy * dt, w: tr.w, h: tr.h });
    }

    const usedHigh = new Set<number>();
    const usedLow = new Set<number>();

    const associate = (trs: Internal[], dets: Detection[], used: Set<number>, minIou: number) => {
      const cands: { ti: number; di: number; cost: number }[] = [];
      trs.forEach((tr, ti) => {
        const p = predicted.get(tr)!;
        dets.forEach((d, di) => {
          if (d.kind !== tr.kind) return;
          const o = iou(p, d);
          // fall back to centroid proximity for fast small objects (pedestrians)
          const dx = p.x + p.w / 2 - (d.x + d.w / 2);
          const dy = p.y + p.h / 2 - (d.y + d.h / 2);
          const near = Math.hypot(dx, dy) < 0.5 * Math.max(p.w, p.h, d.w, d.h);
          if (o >= minIou || near) cands.push({ ti, di, cost: 1 - o + (near ? 0 : 0.5) + Math.hypot(dx, dy) / 10000 });
        });
      });
      cands.sort((a, b) => a.cost - b.cost);
      const usedT = new Set<number>();
      for (const c of cands) {
        if (usedT.has(c.ti) || used.has(c.di)) continue;
        usedT.add(c.ti);
        used.add(c.di);
        this.apply(trs[c.ti], dets[c.di], t);
      }
    };

    associate(this.tracks, high, usedHigh, 0.15);
    const remaining = this.tracks.filter((tr) => !tr.matched);
    associate(remaining, low, usedLow, 0.3);

    // New tracks from unmatched high-confidence detections
    high.forEach((d, i) => {
      if (usedHigh.has(i)) return;
      this.tracks.push({
        id: this.nextId++,
        kind: d.kind,
        label: d.label,
        score: d.score,
        x: d.x,
        y: d.y,
        w: d.w,
        h: d.h,
        vx: 0,
        vy: 0,
        hist: [{ t, cx: d.x + d.w / 2, cy: d.y + d.h / 2 }],
        hits: 1,
        lastSeen: t,
        confirmed: false,
        matched: true,
      });
    });

    // Remove stale tracks
    this.tracks = this.tracks.filter((tr) => t - tr.lastSeen <= this.opts.maxLostSeconds);

    return this.tracks
      .filter((tr) => tr.matched && tr.confirmed)
      .map((tr) => ({
        id: tr.id,
        kind: tr.kind,
        label: tr.label,
        score: tr.score,
        x: tr.x,
        y: tr.y,
        w: tr.w,
        h: tr.h,
        vx: tr.vx,
        vy: tr.vy,
        age: tr.hits,
        confirmed: true,
      }));
  }

  private apply(tr: Internal, d: Detection, t: number) {
    // light smoothing of the box to reduce detector jitter
    const a = 0.7;
    tr.x = tr.x * (1 - a) + d.x * a;
    tr.y = tr.y * (1 - a) + d.y * a;
    tr.w = tr.w * (1 - a) + d.w * a;
    tr.h = tr.h * (1 - a) + d.h * a;
    tr.score = d.score;
    tr.label = d.label;
    tr.hits += 1;
    tr.lastSeen = t;
    tr.matched = true;
    tr.hist.push({ t, cx: tr.x + tr.w / 2, cy: tr.y + tr.h / 2 });
    while (tr.hist.length > 2 && t - tr.hist[0].t > this.opts.velocityWindow) tr.hist.shift();
    const v = this.velocity(tr.hist);
    tr.vx = v.vx;
    tr.vy = v.vy;
    if (!tr.confirmed && tr.hits >= this.opts.minHits) {
      tr.confirmed = true;
      if (tr.kind === "pedestrian") this.newPedestrians += 1;
      else this.newVehicles += 1;
    }
  }

  private velocity(h: { t: number; cx: number; cy: number }[]) {
    if (h.length < 3) return { vx: 0, vy: 0 };
    const n = h.length;
    const t0 = h[0].t;
    let st = 0,
      sx = 0,
      sy = 0,
      stt = 0,
      stx = 0,
      sty = 0;
    for (const p of h) {
      const tt = p.t - t0;
      st += tt;
      sx += p.cx;
      sy += p.cy;
      stt += tt * tt;
      stx += tt * p.cx;
      sty += tt * p.cy;
    }
    const den = n * stt - st * st;
    if (Math.abs(den) < 1e-9) return { vx: 0, vy: 0 };
    return { vx: (n * stx - st * sx) / den, vy: (n * sty - st * sy) / den };
  }
}
