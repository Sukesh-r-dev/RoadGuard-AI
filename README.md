# RoadGuard AI – Real-Time Vehicle–Pedestrian Interaction Alert System

RoadGuard AI watches a camera feed, detects vehicles and pedestrians, tracks them across frames, estimates whether a
vehicle and a pedestrian are on a **dangerous interaction course**, and instantly shows a warning on the dashboard and on a
**simulated roadside alert screen**.

> **Safety notice.** Risk levels are *estimates* computed from 2-D video motion. A CRITICAL alert is **not** a confirmed
> collision, and RoadGuard AI does **not** guarantee collision prevention. The roadside screen is a **software simulation** –
> no physical roadside device is deployed.

---

## ⚠️ Stack note (what was actually built)

The prompt asked for React+Vite / FastAPI / SQLite. This workspace is a fixed **Next.js (App Router) + PostgreSQL (Drizzle)**
runtime, so the prototype was built on that stack instead, keeping every feature:

| Requested | Implemented here |
|---|---|
| React + Vite + TypeScript | Next.js 16 (React 19, TypeScript) |
| Tailwind, Recharts, Lucide | Tailwind CSS 4, Recharts, lucide-react |
| FastAPI REST API | Next.js Route Handlers (`src/app/api/*`) |
| WebSockets | **Server-Sent Events** (`/api/events`) – one-way server→browser push, which is all the stream needs |
| YOLO + OpenCV (Python) | **COCO-SSD (MobileNet-lite, TensorFlow.js)** running in the browser on webcam / uploaded video frames |
| ByteTrack | ByteTrack-style two-stage tracker (`src/lib/tracker.ts`) |
| SQLite | PostgreSQL via Drizzle ORM |

Inference in the browser keeps latency low (no frame upload) and makes the demo self-contained. A Python/YOLO backend could
be swapped in by posting detections to the same pipeline (see *Extending*).

---

## Architecture

```
 Webcam / uploaded video / DEMO scene
              │  frames (canvas)
              ▼
   Object detection  ── COCO-SSD (person, car, truck, bus, motorcycle)      [src/app/(app)/live/page.tsx]
              │  detections
              ▼
   Tracking  ── ByteTrack-style (high/low confidence 2-stage matching, IoU+centroid,
              │   velocity from sliding-window least squares)               [src/lib/tracker.ts]
              ▼
   Interaction + risk analysis  ── per vehicle×pedestrian pair             [src/lib/risk.ts]
              │   proximity · heading · TTC · path intersection · vehicle motion
              ▼
   Evidence + de-duplication  ── consecutive-frame counter, cooldown,
              │   ongoing-incident refresh, global duplicate window          [src/lib/engine.ts]
              ▼  alert event (+ JPEG snapshot)
   POST /api/alerts ──► PostgreSQL (alerts table) ──► SSE /api/events
                                                         │
                         ┌───────────────────────────────┴───────────────┐
                         ▼                                               ▼
                 Dashboard / Live page                       Roadside Alert Simulator (/roadside)
```

### Risk assessment (configurable – never distance alone)
For each vehicle/pedestrian pair, using the pedestrian's position **r** and velocity **v** relative to the vehicle:

* time of closest approach `t* = −(r·v)/|v|²`, miss distance `d* = |r + v·t*|`
* **proximity** – bbox gap relative to vehicle width
* **heading** – cosine between vehicle velocity and the direction to the pedestrian
* **TTC** – `t*` when the paths converge (`d*` ≤ collision radius) and motion evidence is reliable (≥5 frames of history)
* **path** – do projected paths intersect (soft falloff to 2× collision radius)
* **motion** – is the vehicle really moving

`score = Σ weight·factor / Σ weight` → `LOW` (< medium) · `MEDIUM` (≥ medium) · `CRITICAL` (≥ critical).
CRITICAL additionally **requires a moving vehicle and an intersecting path**. An alert fires only after
`minConsecutiveFrames` critical frames (one noisy frame only decays the counter), and an incident is alerted **once**: the
cooldown is refreshed while the incident is ongoing, there is a short global duplicate window to absorb tracker-ID switches,
and the server rejects duplicate (pair, level, source) rows inside the cooldown. All thresholds, weights and the cooldown are
editable on the **Settings** page and stored in the database.

### Demo mode
If no camera or model is available, **Demo mode** renders a synthetic road scene (a car and a pedestrian on intersecting
paths, plus a safe sidewalk pedestrian and a bus). It is permanently labelled **"SIMULATED DEMO — not real AI
detections"** on the video, the dashboard and in stored events (`source = demo`). The simulated detections go through the
*same* tracker, risk engine, alert and database pipeline as real ones.

---

## Pages

| Route | Purpose |
|---|---|
| `/` | Dashboard: pedestrians / vehicles / critical interactions / alerts today / current risk, 24 h chart, recent alerts |
| `/live` | Webcam, video upload or demo mode; boxes, labels, track IDs; live alert banner; risk breakdown |
| `/history` | Alert history with date + risk-level filters, snapshots, full detection details |
| `/roadside` | Roadside simulator: "CAUTION! PEDESTRIAN AHEAD – SLOW DOWN" |
| `/settings` | Confidence, risk thresholds, cooldown, consecutive frames, weights |

---

## Installation

Requirements: **Node.js 20+**, **PostgreSQL 14+**, a modern browser (Chrome/Edge recommended).

### Windows (PowerShell)

```powershell
# 1. Install dependencies
cd roadguard-ai
npm install

# 2. Configure the database (create an empty database first, e.g. with pgAdmin or:)
#    & "C:\Program Files\PostgreSQL\16\bin\psql.exe" -U postgres -c "CREATE DATABASE app_db;"
copy .env.example .env
notepad .env            # set DATABASE_URL

# 3. Create the tables
npx drizzle-kit push

# 4. Build and run
npm run build
npm run start           # http://localhost:3000
#   (development mode:  npm run dev)
```

> `drizzle.config.json` contains the connection string used by `drizzle-kit push`; keep it in sync with `.env`.

### macOS / Linux
Same commands (`cp .env.example .env` instead of `copy`).

---

## Model setup

No manual model download is needed. The first time you use **webcam** or **video upload**, the browser downloads
the COCO-SSD `lite_mobilenet_v2` weights (~4 MB) from Google's public model storage and caches them. An internet connection
is required once. Offline? Use **Demo mode**, or self-host the weights and pass `modelUrl` to `cocoSsd.load()` in
`src/app/(app)/live/page.tsx`.

Detected classes: `person` → pedestrian; `car`, `truck`, `bus`, `motorcycle` → vehicle.
Higher accuracy: replace `lite_mobilenet_v2` with `mobilenet_v2` in `loadModel()` (slower), or feed detections from a
YOLO server (see *Extending*).

Webcam access requires `http://localhost` or HTTPS.

---

## Demo instructions (hackathon script – 2 minutes)

1. `npm run start`, open **http://localhost:3000** (Dashboard).
2. Click **Roadside screen** (opens `/roadside` in a new window). Place it next to the dashboard window.
3. Go to **Live Monitoring** → click **Demo mode (simulated)**.
   * A blue car drives left→right while a pedestrian walks across the road (no zebra crossing).
   * Boxes turn **amber** (MEDIUM, "watch closely"), then **red** when the evidence is confirmed (~1.8 s in).
   * The banner **"CRITICAL PEDESTRIAN–VEHICLE INTERACTION DETECTED"** appears with risk level and time.
   * The **roadside window flashes "CAUTION! PEDESTRIAN AHEAD – SLOW DOWN"** at the same moment.
   * The sidewalk pedestrian and the bus stay LOW – no alert; the repeat-alert cooldown keeps one incident = one alert.
4. Open **Alert History** → the event is stored with its snapshot, TTC, factor breakdown. Filter by date/level.
5. **Real AI**: stop, then **Start webcam** (or **Upload video** with road footage). Walk across the view / drive a toy car
   past a person. Tune sensitivity live on **Settings**.

Tip: for the real-detector demo, a dashcam or CCTV clip of a street from a fixed or slowly moving camera works best.
(No sample road video is bundled; use any MP4/WebM clip.)

---

## API documentation

All endpoints are JSON unless noted. Base URL `http://localhost:3000`.

| Method & path | Description |
|---|---|
| `POST /api/monitoring` | `{ "action": "start", "source": "webcam"\|"video"\|"demo" }` or `{ "action": "stop" }` – starts/stops monitoring (broadcast to all screens) |
| `GET /api/monitoring` | Current monitoring state |
| `POST /api/upload` | `multipart/form-data`, field `file` (MP4/WebM/MOV/MKV, ≤500 MB) → `{ name, url }` |
| `GET /api/upload` | List uploaded videos |
| `GET /api/videos/:name` | Stream an uploaded video (HTTP Range supported) |
| `GET /api/detections` | Current detection results: risk level/score, pedestrians, vehicles, fps |
| `POST /api/detections` | Monitoring client pushes its latest summary (~1 Hz) |
| `GET /api/alerts?from=&to=&level=&limit=&offset=` | Alert history (`from`/`to` ISO timestamps, `level` = CRITICAL\|MEDIUM) → `{ items, total }` |
| `POST /api/alerts` | Store an alert (`riskLevel` MEDIUM\|CRITICAL, track IDs, `ttc`, `distance`, `source`, `details`, `snapshot` JPEG data-URL). Duplicates within the cooldown return `{duplicate:true}`. Broadcasts an `alert` event |
| `GET /api/alerts/:id` | Full alert incl. snapshot (`?image=1` → raw JPEG) |
| `DELETE /api/alerts` / `DELETE /api/alerts/:id` | Remove history |
| `GET /api/stats?since=ISO` | Dashboard statistics + 24 h hourly series |
| `POST /api/stats` | `{ pedestrians, vehicles }` increment unique-object counters |
| `GET /api/settings` · `PUT /api/settings` · `DELETE /api/settings` | Read / update (partial) / reset detection settings |
| `GET /api/events` | **SSE stream**: events `hello`, `alert`, `detections`, `monitoring`, `settings` |
| `GET /api/health` | Health check |

Settings keys: `confidence`, `mediumThreshold`, `criticalThreshold`, `cooldownSeconds`, `minConsecutiveFrames`, `maxTtc`,
`proximityFactor`, `minVehicleSpeed`, `weightProximity|Heading|Ttc|Path|Motion`, `roadsideDisplaySeconds`, `logMedium`.

Example:

```powershell
curl http://localhost:3000/api/stats
curl -X PUT http://localhost:3000/api/settings -H "Content-Type: application/json" -d "{\"cooldownSeconds\":15}"
curl -N http://localhost:3000/api/events
```

---

## Project structure

```
src/
  app/
    (app)/            dashboard, live, history, settings (sidebar layout)
    roadside/         roadside alert simulator (full-screen)
    api/              REST + SSE route handlers
  components/         Sidebar, shared UI
  hooks/useEvents.ts  SSE client hook
  lib/
    tracker.ts        ByteTrack-style tracker
    risk.ts           pair risk assessment
    engine.ts         tracking + evidence + cooldown → alert events
    demo.ts           labelled simulated road scene
    server-state.ts   in-memory pub/sub for SSE
    settings-server.ts settings validation & persistence
  db/                 Drizzle schema (alerts, app_settings, counters)
```

## Extending: using a Python / YOLO detector
`RoadGuardEngine.process(detections, t)` takes plain boxes `{kind, label, score, x, y, w, h}`. Any detector (e.g. Ultralytics
YOLO in a FastAPI service streaming results over a WebSocket) can feed this function in place of COCO-SSD, or you can port
`tracker.ts`/`risk.ts` to Python – the algorithm is documented above.

## Limitations
* Risk uses 2-D image-plane motion (no camera calibration / depth), so perspective effects can cause errors.
* COCO-SSD-lite is fast but less accurate than larger YOLO models, especially at night or for small/distant objects.
* Browser-side inference speed depends on the device GPU (WebGL).
* Not a certified safety system; do not rely on it for real-world safety decisions.
