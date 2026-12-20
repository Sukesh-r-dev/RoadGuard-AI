"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AlertTriangle, Camera, FlaskConical, Loader2, Square, TrafficCone, Upload } from "lucide-react";
import { Card, PageHeader, RiskBadge, fmtTime } from "@/components/ui";
import { useEvents } from "@/hooks/useEvents";
import { RoadGuardEngine } from "@/lib/engine";
import { DEMO_H, DEMO_W, demoDetections, drawDemoScene } from "@/lib/demo";
import {
  DEFAULT_SETTINGS,
  type AlertEvent,
  type Detection,
  type FrameResult,
  type PairAssessment,
  type RiskLevel,
  type Settings,
  type SourceType,
} from "@/lib/types";

type CocoModel = import("@tensorflow-models/coco-ssd").ObjectDetection;
type Phase = "idle" | "loading" | "running";

const VEHICLE_CLASSES = new Set(["car", "truck", "bus", "motorcycle"]);

let cachedModel: CocoModel | null = null;
async function loadModel(): Promise<CocoModel> {
  if (cachedModel) return cachedModel;
  const tf = await import("@tensorflow/tfjs");
  await tf.ready();
  const coco = await import("@tensorflow-models/coco-ssd");
  cachedModel = await coco.load({ base: "lite_mobilenet_v2" });
  return cachedModel;
}

interface EventLogItem {
  ts: number;
  level: RiskLevel;
  vehicleId: number;
  pedId: number;
  saved: "saved" | "duplicate" | "error";
}

interface UiState {
  level: RiskLevel;
  score: number;
  fps: number;
  pedestrians: number;
  vehicles: number;
  pairs: PairAssessment[];
}

function drawOverlay(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  res: FrameResult,
  opts: { demo: boolean; minFrames: number; banner: { ts: number; pair: PairAssessment } | null },
) {
  const fs = Math.max(12, Math.round(W / 70));
  const role = new Map<string, RiskLevel>();
  const bump = (k: string, l: RiskLevel) => {
    const rank = { LOW: 0, MEDIUM: 1, CRITICAL: 2 };
    if (rank[l] > rank[role.get(k) ?? "LOW"]) role.set(k, l);
  };

  for (const p of res.pairs) {
    const eff: RiskLevel = p.level === "CRITICAL" && p.consecutive >= opts.minFrames ? "CRITICAL" : p.level !== "LOW" ? "MEDIUM" : "LOW";
    if (eff === "LOW") continue;
    bump(`v${p.vehicleId}`, eff);
    bump(`p${p.pedestrianId}`, eff);
    const v = res.tracks.find((t) => t.kind === "vehicle" && t.id === p.vehicleId);
    const pd = res.tracks.find((t) => t.kind === "pedestrian" && t.id === p.pedestrianId);
    if (v && pd) {
      ctx.save();
      ctx.strokeStyle = eff === "CRITICAL" ? "#ef4444" : "#f59e0b";
      ctx.lineWidth = eff === "CRITICAL" ? 3 : 2;
      ctx.setLineDash([10, 8]);
      ctx.beginPath();
      ctx.moveTo(v.x + v.w / 2, v.y + v.h / 2);
      ctx.lineTo(pd.x + pd.w / 2, pd.y + pd.h / 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  ctx.font = `600 ${fs}px ui-sans-serif, system-ui, sans-serif`;
  ctx.textBaseline = "top";
  for (const t of res.tracks) {
    const lvl = role.get(`${t.kind === "vehicle" ? "v" : "p"}${t.id}`) ?? "LOW";
    const base = t.kind === "pedestrian" ? "#22c55e" : "#38bdf8";
    const color = lvl === "CRITICAL" ? "#ef4444" : lvl === "MEDIUM" ? "#f59e0b" : base;
    ctx.save();
    if (lvl === "CRITICAL") {
      ctx.shadowColor = "#ef4444";
      ctx.shadowBlur = 18;
    }
    ctx.strokeStyle = color;
    ctx.lineWidth = lvl === "CRITICAL" ? 4 : 2.5;
    ctx.strokeRect(t.x, t.y, t.w, t.h);
    ctx.restore();
    const name = t.kind === "pedestrian" ? "Pedestrian" : t.label.charAt(0).toUpperCase() + t.label.slice(1);
    const label = `${name} #${t.id} ${(t.score * 100).toFixed(0)}%`;
    const tw = ctx.measureText(label).width + 10;
    const ly = t.y - fs - 6 < 0 ? t.y + 2 : t.y - fs - 6;
    ctx.fillStyle = color;
    ctx.fillRect(t.x, ly, tw, fs + 6);
    ctx.fillStyle = "#020617";
    ctx.fillText(label, t.x + 5, ly + 3);
  }

  if (opts.banner) {
    const h = fs * 3.2;
    ctx.fillStyle = "rgba(185,28,28,0.93)";
    ctx.fillRect(0, 0, W, h);
    ctx.fillStyle = "#fff";
    ctx.font = `800 ${Math.round(fs * 1.35)}px ui-sans-serif, system-ui, sans-serif`;
    ctx.fillText("⚠ CRITICAL PEDESTRIAN–VEHICLE INTERACTION DETECTED", 14, 8);
    ctx.font = `500 ${fs}px ui-sans-serif, system-ui, sans-serif`;
    ctx.fillText(
      `Estimated risk: CRITICAL · Vehicle #${opts.banner.pair.vehicleId} · Pedestrian #${opts.banner.pair.pedestrianId} · ${new Date(opts.banner.ts).toLocaleTimeString()}`,
      14,
      8 + fs * 1.7,
    );
  }

  if (opts.demo) {
    ctx.font = `700 ${fs}px ui-sans-serif, system-ui, sans-serif`;
    const text = "SIMULATED DEMO — not real AI detections";
    const w = ctx.measureText(text).width + 16;
    ctx.fillStyle = "rgba(15,23,42,0.85)";
    ctx.fillRect(W - w - 8, H - fs - 18, w, fs + 10);
    ctx.fillStyle = "#fbbf24";
    ctx.fillText(text, W - w, H - fs - 13);
  }
}

export default function LivePage() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const engineRef = useRef<RoadGuardEngine>(new RoadGuardEngine());
  const runRef = useRef(0);
  const objectUrlRef = useRef<string | null>(null);

  const [phase, setPhase] = useState<Phase>("idle");
  const [source, setSource] = useState<SourceType | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ui, setUi] = useState<UiState>({ level: "LOW", score: 0, fps: 0, pedestrians: 0, vehicles: 0, pairs: [] });
  const [banner, setBanner] = useState<{ ts: number; pair: PairAssessment } | null>(null);
  const [log, setLog] = useState<EventLogItem[]>([]);

  useEvents(
    {
      settings: (s: Settings) => engineRef.current.setSettings(s),
    },
    ["settings"],
  );

  const stopMedia = useCallback(() => {
    const v = videoRef.current;
    if (v) {
      const stream = v.srcObject as MediaStream | null;
      stream?.getTracks().forEach((t) => t.stop());
      v.pause();
      v.srcObject = null;
      v.removeAttribute("src");
      v.load();
    }
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
  }, []);

  const stop = useCallback(
    async (notify = true) => {
      runRef.current += 1;
      stopMedia();
      setPhase("idle");
      setSource(null);
      setBanner(null);
      setUi({ level: "LOW", score: 0, fps: 0, pedestrians: 0, vehicles: 0, pairs: [] });
      if (notify) {
        await fetch("/api/monitoring", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "stop" }),
          keepalive: true,
        }).catch(() => {});
      }
    },
    [stopMedia],
  );

  useEffect(() => {
    return () => {
      runRef.current += 1;
      stopMedia();
      fetch("/api/monitoring", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "stop" }),
        keepalive: true,
      }).catch(() => {});
    };
  }, [stopMedia]);

  const postAlert = useCallback(async (ev: AlertEvent, snapshot: string | null, src: SourceType, settings: Settings): Promise<EventLogItem["saved"]> => {
    const p = ev.pair;
    try {
      const r = await fetch("/api/alerts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          riskLevel: ev.level,
          riskScore: p.score,
          vehicleTrackId: p.vehicleId,
          pedestrianTrackId: p.pedestrianId,
          vehicleClass: p.vehicleLabel,
          ttc: p.ttc,
          distance: p.distance,
          source: src,
          snapshot,
          details: {
            note: "Estimated risk from 2-D video motion. Not a confirmed collision.",
            simulated: src === "demo",
            model: src === "demo" ? "none (simulated detections)" : "COCO-SSD lite_mobilenet_v2 (TensorFlow.js)",
            tracker: "ByteTrack-style two-stage tracker",
            factors: p.factors,
            gapRatio: p.gapRatio,
            closestApproachPx: p.closestApproach,
            pathIntersect: p.pathIntersect,
            consecutiveFrames: p.consecutive,
            thresholds: { medium: settings.mediumThreshold, critical: settings.criticalThreshold, maxTtc: settings.maxTtc, cooldown: settings.cooldownSeconds },
          },
        }),
      });
      const j = await r.json();
      if (!r.ok) return "error";
      return j.duplicate ? "duplicate" : "saved";
    } catch {
      return "error";
    }
  }, []);

  const runLoop = useCallback(
    async (id: number, src: SourceType, model: CocoModel | null, settings: Settings) => {
      const canvas = canvasRef.current!;
      const video = videoRef.current!;
      const ctx = canvas.getContext("2d")!;
      const engine = engineRef.current;
      const t0 = performance.now() / 1000;
      let bannerState = null as { ts: number; pair: PairAssessment; until: number } | null;
      let lastUi = 0;
      let lastPost = 0;
      let lastFlush = performance.now();
      let frames = 0;
      let fpsT = performance.now();
      let fps = 0;
      let pendPed = 0;
      let pendVeh = 0;

      const flush = () => {
        if (pendPed || pendVeh) {
          fetch("/api/stats", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ pedestrians: pendPed, vehicles: pendVeh }),
          }).catch(() => {});
          pendPed = 0;
          pendVeh = 0;
        }
      };

      while (runRef.current === id) {
        const nowMs = performance.now();
        const t = nowMs / 1000;
        let dets: Detection[] = [];
        let W = DEMO_W;
        let H = DEMO_H;

        try {
          if (src === "demo") {
            if (canvas.width !== DEMO_W) {
              canvas.width = DEMO_W;
              canvas.height = DEMO_H;
            }
            drawDemoScene(ctx, t - t0);
            dets = demoDetections(t - t0);
          } else {
            if (video.readyState < 2 || !video.videoWidth) {
              await new Promise((r) => requestAnimationFrame(r));
              continue;
            }
            W = video.videoWidth;
            H = video.videoHeight;
            if (canvas.width !== W || canvas.height !== H) {
              canvas.width = W;
              canvas.height = H;
            }
            ctx.drawImage(video, 0, 0, W, H);
            const preds = await model!.detect(video, 25, Math.max(0.1, engine.settings.confidence * 0.5));
            for (const p of preds) {
              const kind = p.class === "person" ? "pedestrian" : VEHICLE_CLASSES.has(p.class) ? "vehicle" : null;
              if (!kind) continue;
              dets.push({ kind, label: p.class, score: p.score, x: p.bbox[0], y: p.bbox[1], w: p.bbox[2], h: p.bbox[3] });
            }
          }
        } catch (e) {
          setError(`Video processing error: ${e instanceof Error ? e.message : String(e)}`);
          break;
        }
        if (runRef.current !== id) break;

        const res = engine.process(dets, t);
        pendPed += res.newPedestrians;
        pendVeh += res.newVehicles;

        // banner persists while a critical interaction is active (and for a few seconds after an alert)
        const critNow = res.pairs.find((p) => p.level === "CRITICAL" && p.consecutive >= engine.settings.minConsecutiveFrames);
        if (critNow) {
          bannerState = { ts: bannerState?.ts ?? Date.now(), pair: critNow, until: nowMs + 4000 };
        }
        const crit = res.events.find((e) => e.level === "CRITICAL");
        if (crit) bannerState = { ts: crit.timestamp, pair: crit.pair, until: nowMs + 6000 };
        if (bannerState && nowMs > bannerState.until) bannerState = null;

        drawOverlay(ctx, W, H, res, {
          demo: src === "demo",
          minFrames: engine.settings.minConsecutiveFrames,
          banner: bannerState,
        });

        if (res.events.length) {
          const snapshot = canvas.toDataURL("image/jpeg", 0.72);
          for (const ev of res.events) {
            postAlert(ev, snapshot, src, engine.settings).then((saved) => {
              setLog((l) => [{ ts: ev.timestamp, level: ev.level, vehicleId: ev.pair.vehicleId, pedId: ev.pair.pedestrianId, saved }, ...l].slice(0, 8));
            });
          }
        }

        frames += 1;
        if (nowMs - fpsT >= 1000) {
          fps = (frames * 1000) / (nowMs - fpsT);
          frames = 0;
          fpsT = nowMs;
        }
        const peds = res.tracks.filter((x) => x.kind === "pedestrian").length;
        const vehs = res.tracks.filter((x) => x.kind === "vehicle").length;

        if (nowMs - lastUi > 150) {
          lastUi = nowMs;
          setUi({ level: res.level, score: res.topScore, fps, pedestrians: peds, vehicles: vehs, pairs: res.pairs.slice(0, 3) });
          setBanner(bannerState ? { ts: bannerState.ts, pair: bannerState.pair } : null);
        }
        if (nowMs - lastPost > 1000) {
          lastPost = nowMs;
          fetch("/api/detections", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ active: true, source: src, riskLevel: res.level, riskScore: res.topScore, pedestrians: peds, vehicles: vehs, fps }),
          }).catch(() => {});
        }
        if (nowMs - lastFlush > 3000) {
          lastFlush = nowMs;
          flush();
        }

        await new Promise((r) => requestAnimationFrame(r));
      }
      flush();
      void settings;
    },
    [postAlert],
  );

  const start = useCallback(
    async (src: SourceType, file?: File) => {
      setError(null);
      setLog([]);
      await stop(false);
      const id = ++runRef.current;
      setSource(src);
      setPhase("loading");

      try {
        const settings: Settings = await fetch("/api/settings").then((r) => r.json()).catch(() => DEFAULT_SETTINGS);
        engineRef.current.reset();
        engineRef.current.setSettings(settings);
        const video = videoRef.current!;
        let model: CocoModel | null = null;

        if (src === "webcam") {
          if (!navigator.mediaDevices?.getUserMedia) throw new Error("This browser/context does not expose a camera (HTTPS or localhost required).");
          try {
            const stream = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 960 }, height: { ideal: 540 } }, audio: false });
            video.srcObject = stream;
          } catch (e) {
            const name = e instanceof DOMException ? e.name : "";
            throw new Error(
              name === "NotAllowedError"
                ? "Camera permission was denied. Allow camera access in the browser, or use Demo Mode / Upload Video."
                : name === "NotFoundError"
                  ? "No camera was found on this device. Use Demo Mode or Upload Video instead."
                  : "Could not open the camera. Use Demo Mode or Upload Video instead.",
            );
          }
          await video.play();
        } else if (src === "video") {
          if (!file) throw new Error("No video file selected.");
          const url = URL.createObjectURL(file);
          objectUrlRef.current = url;
          video.src = url;
          video.loop = true;
          video.muted = true;
          // best-effort: also store the upload on the server through the REST API
          const fd = new FormData();
          fd.append("file", file);
          fetch("/api/upload", { method: "POST", body: fd }).catch(() => {});
          await video.play().catch(() => {
            throw new Error("This video format cannot be played by the browser. Try an MP4 (H.264) or WebM file.");
          });
        }

        if (src !== "demo") {
          try {
            model = await loadModel();
          } catch {
            throw new Error(
              "The object-detection model could not be loaded (it is downloaded once from the internet). Check your connection, or use Demo Mode.",
            );
          }
        }
        if (runRef.current !== id) return;

        await fetch("/api/monitoring", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "start", source: src }),
        }).catch(() => {});
        setPhase("running");
        runLoop(id, src, model, settings);
      } catch (e) {
        stopMedia();
        if (runRef.current === id) {
          setError(e instanceof Error ? e.message : String(e));
          setPhase("idle");
          setSource(null);
        }
      }
    },
    [runLoop, stop, stopMedia],
  );

  const running = phase === "running";
  const alerting = banner !== null;

  return (
    <>
      <PageHeader title="Live Monitoring" subtitle="Camera feed → detection → tracking → risk assessment → alert">
        <a href="/roadside" target="_blank" className="inline-flex items-center gap-2 rounded-lg border border-slate-700 px-3 py-2 text-sm font-medium text-slate-200 hover:bg-slate-800">
          <TrafficCone size={16} /> Open roadside simulator
        </a>
      </PageHeader>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <button
          disabled={phase !== "idle"}
          onClick={() => start("webcam")}
          className="inline-flex items-center gap-2 rounded-lg bg-sky-500 px-4 py-2.5 text-sm font-semibold text-slate-950 hover:bg-sky-400 disabled:opacity-40"
        >
          <Camera size={16} /> Start webcam
        </button>
        <button
          disabled={phase !== "idle"}
          onClick={() => fileRef.current?.click()}
          className="inline-flex items-center gap-2 rounded-lg bg-slate-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-600 disabled:opacity-40"
        >
          <Upload size={16} /> Upload video
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="video/*"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (f) start("video", f);
          }}
        />
        <button
          disabled={phase !== "idle"}
          onClick={() => start("demo")}
          className="inline-flex items-center gap-2 rounded-lg bg-amber-500 px-4 py-2.5 text-sm font-semibold text-slate-950 hover:bg-amber-400 disabled:opacity-40"
        >
          <FlaskConical size={16} /> Demo mode (simulated)
        </button>
        {phase !== "idle" && (
          <button onClick={() => stop(true)} className="inline-flex items-center gap-2 rounded-lg bg-red-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-red-500">
            <Square size={16} /> Stop
          </button>
        )}
        {phase === "loading" && (
          <span className="inline-flex items-center gap-2 text-sm text-slate-400">
            <Loader2 size={16} className="animate-spin" /> {source === "demo" ? "Starting…" : "Opening source & loading detection model…"}
          </span>
        )}
      </div>

      {error && (
        <div className="mb-4 flex items-start gap-3 rounded-xl border border-red-500/40 bg-red-950/40 p-4 text-sm text-red-200">
          <AlertTriangle size={18} className="mt-0.5 shrink-0" />
          <div>{error}</div>
        </div>
      )}

      {alerting && (
        <div className="mb-4 animate-pulse rounded-2xl border-2 border-red-500 bg-red-600/25 p-4 shadow-[0_0_40px_rgba(239,68,68,0.35)]">
          <div className="flex flex-wrap items-center gap-3">
            <AlertTriangle className="text-red-400" size={28} />
            <div>
              <div className="text-lg font-extrabold tracking-wide text-white md:text-xl">CRITICAL PEDESTRIAN–VEHICLE INTERACTION DETECTED</div>
              <div className="text-sm text-red-200">
                Risk level <b>CRITICAL</b> (estimated) · Vehicle #{banner!.pair.vehicleId} · Pedestrian #{banner!.pair.pedestrianId} · Detected at {fmtTime(banner!.ts)}
                {banner!.pair.ttc != null && <> · est. TTC {banner!.pair.ttc.toFixed(1)} s</>}
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="grid gap-6 xl:grid-cols-3">
        <Card className="overflow-hidden xl:col-span-2">
          <div className="relative bg-black">
            <canvas ref={canvasRef} width={DEMO_W} height={DEMO_H} className="block aspect-video w-full object-contain" />
            {phase === "idle" && (
              <div className="absolute inset-0 grid place-items-center bg-slate-950/80 p-6 text-center">
                <div>
                  <Camera className="mx-auto mb-3 text-slate-600" size={44} />
                  <p className="font-semibold text-white">No active video source</p>
                  <p className="mt-1 max-w-md text-sm text-slate-400">
                    Start your webcam, upload a road video, or run the clearly labelled demo scene (simulated detections, no AI model).
                  </p>
                </div>
              </div>
            )}
            <video ref={videoRef} playsInline muted className="hidden" />
          </div>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-slate-800 px-4 py-3 text-sm">
            <span className="flex items-center gap-2">
              Risk: <RiskBadge level={ui.level} />
            </span>
            <span className="text-slate-400">Score {ui.score.toFixed(2)}</span>
            <span className="text-slate-400">Pedestrians {ui.pedestrians}</span>
            <span className="text-slate-400">Vehicles {ui.vehicles}</span>
            <span className="text-slate-400">{ui.fps.toFixed(0)} fps</span>
            {source === "demo" && running && <span className="rounded bg-amber-500/20 px-2 py-0.5 text-xs font-semibold text-amber-300">SIMULATED DEMO</span>}
            {(source === "webcam" || source === "video") && running && (
              <span className="rounded bg-sky-500/20 px-2 py-0.5 text-xs font-semibold text-sky-300">REAL AI DETECTION · COCO-SSD</span>
            )}
          </div>
        </Card>

        <div className="space-y-6">
          <Card className="p-5">
            <h2 className="mb-3 font-semibold text-white">Top interactions</h2>
            {ui.pairs.length === 0 ? (
              <p className="text-sm text-slate-500">No vehicle–pedestrian pairs are being tracked.</p>
            ) : (
              <ul className="space-y-3">
                {ui.pairs.map((p) => (
                  <li key={`${p.vehicleId}-${p.pedestrianId}`} className="rounded-lg bg-slate-950/60 p-3 text-sm">
                    <div className="flex items-center justify-between">
                      <span className="text-slate-300">
                        V#{p.vehicleId} ↔ P#{p.pedestrianId}
                      </span>
                      <RiskBadge level={p.level} />
                    </div>
                    <div className="mt-2 h-1.5 overflow-hidden rounded bg-slate-800">
                      <div className={`h-full ${p.level === "CRITICAL" ? "bg-red-500" : p.level === "MEDIUM" ? "bg-amber-500" : "bg-emerald-500"}`} style={{ width: `${Math.round(p.score * 100)}%` }} />
                    </div>
                    <div className="mt-2 grid grid-cols-3 gap-1 text-[11px] text-slate-500">
                      <span>score {p.score.toFixed(2)}</span>
                      <span>TTC {p.ttc != null ? `${p.ttc.toFixed(1)}s` : "n/a"}</span>
                      <span>path {p.pathIntersect ? "intersects" : "clear"}</span>
                      <span>prox {p.factors.proximity.toFixed(2)}</span>
                      <span>head {p.factors.heading.toFixed(2)}</span>
                      <span>frames {p.consecutive}</span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card className="p-5">
            <h2 className="mb-3 font-semibold text-white">Session events</h2>
            {log.length === 0 ? (
              <p className="text-sm text-slate-500">No alerts raised in this session.</p>
            ) : (
              <ul className="space-y-2 text-sm">
                {log.map((l, i) => (
                  <li key={i} className="flex flex-wrap items-center gap-2">
                    <RiskBadge level={l.level} />
                    <span className="text-slate-300">
                      V#{l.vehicleId} ↔ P#{l.pedId}
                    </span>
                    <span className="text-xs text-slate-500">{fmtTime(l.ts)}</span>
                    <span className={`ml-auto text-xs ${l.saved === "error" ? "text-red-400" : "text-slate-500"}`}>
                      {l.saved === "saved" ? "saved to history" : l.saved === "duplicate" ? "duplicate ignored" : "save failed"}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <p className="text-xs leading-relaxed text-slate-500">
            Risk is an <b>estimate</b> from consecutive-frame motion analysis (distance, heading, projected path intersection, TTC). It is not a confirmed collision and the system cannot guarantee collision prevention.
          </p>
        </div>
      </div>
    </>
  );
}
