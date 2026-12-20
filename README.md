
# RoadGuard AI 🚦

### Real-Time Pedestrian–Vehicle Interaction Risk Detection and Roadside Alert Simulator

RoadGuard AI is a software prototype that analyzes road-camera footage to detect pedestrians and vehicles, track their movements, estimate the risk of potentially dangerous interactions, and display warnings on a simulated roadside sign when a critical interaction is identified.

> **Safety Notice:** Risk levels are estimates based on 2D image-plane motion. A critical alert is not a confirmed collision and does not guarantee collision prevention. The roadside sign is a software simulation, not a deployed physical device.

---

## 🎯 Project Overview

Pedestrians may cross roads at locations other than marked crossings. This creates unexpected interactions with moving vehicles.

RoadGuard AI monitors the visible road scene and assesses interactions between detected pedestrians and vehicles to identify potentially dangerous situations.

### Key Features

- Live webcam monitoring.
- Uploaded road-video monitoring.
- Synthetic demo mode.
- Pedestrian and vehicle detection.
- Object tracking across video frames.
- Pedestrian–vehicle interaction risk assessment.
- Critical-event alerts.
- Simulated roadside warning display.
- Alert history and analytics.
- Configurable risk thresholds.

---

## ⚙️ Technology Stack

| Layer | Technology |
|---|---|
| Frontend | Next.js 16, React 19, TypeScript |
| Styling | Tailwind CSS 4 |
| Charts | Recharts |
| Icons | Lucide React |
| Object Detection | TensorFlow.js, COCO-SSD |
| Object Tracking | Custom ByteTrack-style tracker |
| Risk Assessment | TypeScript |
| API | Next.js Route Handlers |
| Real-Time Updates | Server-Sent Events (SSE) |
| Database | PostgreSQL |
| ORM | Drizzle ORM |

**Implementation clarification:** Object detection runs in the browser using COCO-SSD through TensorFlow.js. The application uses Next.js API routes and PostgreSQL. It does not currently use Python/FastAPI, YOLO, OpenCV, SQLite or WebSockets.

---

## 🏗️ System Architecture

```text
Webcam / Uploaded Video / Synthetic Demo
                  |
                  v
       Browser-Side Frame Processing
                  |
                  v
          COCO-SSD Detection
                  |
                  v
       ByteTrack-Style Tracking
                  |
                  v
    Pedestrian–Vehicle Interaction
                  |
                  v
          Risk Assessment
                  |
                  v
       LOW / MEDIUM / CRITICAL
                  |
                  v
      Consecutive-Frame Validation
                  |
                  v
           Critical Alert
                  |
                  v
        Next.js API Handlers
                  |
                  v
             PostgreSQL
                  |
                  v
       Server-Sent Events (SSE)
              /       \
             v         v
         Dashboard   Roadside
          & History   Simulator
```

---

## 🚨 Risk Assessment

RoadGuard AI evaluates interactions between tracked pedestrians and vehicles using factors such as:

- **Proximity:** Distance between detected objects in image coordinates.
- **Vehicle Heading:** Whether a vehicle is moving toward a pedestrian.
- **Time to Closest Approach:** Estimated time until the objects may come closest, when reliable.
- **Projected Path Intersection:** Whether their estimated movement paths may converge.
- **Vehicle Motion:** Whether the vehicle is moving at a meaningful estimated speed.

The weighted factors produce three risk levels:

| Risk Level | Meaning |
|---|---|
| LOW | No significant immediate interaction detected |
| MEDIUM | Potentially concerning interaction |
| CRITICAL | High-risk interaction requiring a warning |

Consecutive-frame evidence and cooldown mechanisms help reduce false and repeated alerts.

---

## 📱 Application Pages

| Route | Description |
|---|---|
| `/` | Dashboard with object counts, risk statistics and recent alerts |
| `/live` | Live monitoring, webcam, uploaded video and demo mode |
| `/history` | Alert history, filtering and event details |
| `/roadside` | Simulated roadside warning display |
| `/settings` | Configurable detection and risk settings |

---

## 🎬 Demo Mode

The application includes a synthetic road scene to demonstrate the complete alert workflow without requiring a webcam.

The simulated scene includes:

- A vehicle.
- A pedestrian crossing the road away from a zebra crossing.
- A separate pedestrian on the sidewalk.
- A bus in another lane.

**Note:** Demo detections are simulated, not actual neural-network predictions. They pass through the tracking, risk assessment, alert and storage pipeline to demonstrate application functionality.

---

## 🚀 Getting Started

### Prerequisites

- Node.js 20 or later.
- npm.
- PostgreSQL 14 or later.
- Chrome, Edge or another modern browser.

### 1. Clone the repository

```bash
git clone https://github.com/YOUR_USERNAME/RoadGuard-AI.git
cd RoadGuard-AI
```

### 2. Install dependencies

```bash
npm install
```

### 3. Create PostgreSQL database

Create a database named `app_db`.

Using PostgreSQL command line:

```bash
psql -U postgres -c "CREATE DATABASE app_db;"
```

Alternatively, create the database through pgAdmin.

### 4. Configure environment variables

Windows CMD:

```cmd
copy .env.example .env
```

PowerShell:

```powershell
Copy-Item .env.example .env
```

Edit `.env` and configure your database connection:

```env
DATABASE_URL=postgresql://postgres:YOUR_PASSWORD@127.0.0.1:5432/app_db
```

Replace `YOUR_PASSWORD` with your PostgreSQL password.

Never upload `.env` or expose database credentials.

### 5. Initialize database tables

```bash
npx drizzle-kit push
```

### 6. Start the application

```bash
npm run dev
```

Open:

http://localhost:3000

### 7. Production build

```bash
npm run build
npm run start
```

---

## 🧪 How to Test the Prototype

1. Start the application.
2. Open the dashboard.
3. Open `/roadside` in another browser tab.
4. Navigate to Live Monitoring.
5. Select Demo Mode to demonstrate the simulated workflow.
6. Alternatively, test webcam or uploaded-video detection.
7. Observe detected objects, tracking IDs and risk levels.
8. Check the roadside simulator for critical warnings.
9. Visit Alert History to inspect recorded events.
10. Explore Settings to adjust risk thresholds and alert behaviour.

---

## 🔌 API Endpoints

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/health` | Checks database connectivity |
| GET / POST | `/api/monitoring` | Monitoring state |
| GET / POST | `/api/detections` | Detection information |
| GET / POST / DELETE | `/api/alerts` | Alert management |
| GET / DELETE | `/api/alerts/:id` | Individual alert management |
| GET / POST / DELETE | `/api/stats` | Statistics and counters |
| GET / PUT / DELETE | `/api/settings` | Application settings |
| GET | `/api/events` | Server-Sent Events stream |
| GET / POST / DELETE | `/api/upload` | Uploaded video management |
| GET | `/api/videos/:name` | Serves uploaded video |

---

## 📂 Project Structure

```text
RoadGuard-AI/
│
├── .env.example
├── .gitignore
├── package.json
├── drizzle.config.json
├── next.config.ts
├── tsconfig.json
│
└── src/
    ├── app/
    │   ├── (app)/
    │   │   ├── page.tsx
    │   │   ├── live/
    │   │   │   └── page.tsx
    │   │   ├── history/
    │   │   │   └── page.tsx
    │   │   ├── settings/
    │   │   │   └── page.tsx
    │   │   └── layout.tsx
    │   │
    │   ├── roadside/
    │   │   └── page.tsx
    │   │
    │   └── api/
    │
    ├── components/
    │
    ├── db/
    │   ├── index.ts
    │   └── schema.ts
    │
    ├── hooks/
    │   └── useEvents.ts
    │
    └── lib/
        ├── demo.ts
        ├── engine.ts
        ├── risk.ts
        ├── server-state.ts
        ├── settings-server.ts
        ├── tracker.ts
        └── types.ts
```

---

## ☁️ AWS Integration Status

AWS cloud integration is not yet implemented in the current prototype.

Potential future integrations:

- **Amazon S3:** Store road-event snapshots and video assets.
- **Amazon EC2:** Host the application.
- **Amazon CloudWatch:** Monitor application logs and performance.

These are planned improvements, not currently implemented services.

---

## 🔮 Future Scope

- Physical roadside LED warning displays.
- Multiple road-camera integration.
- Improved object detection accuracy.
- Camera calibration and better motion estimation.
- Cloud-based event storage and monitoring.
- Edge AI deployment.
- Smart traffic infrastructure integration.

---

## ⚠️ Current Limitations

- Risk assessment uses 2D image-plane motion estimates.
- Small, distant or poorly lit objects may not be detected reliably.
- Detection performance depends on browser and device capabilities.
- Uploaded videos are stored locally.
- Roadside warnings are simulated in software.
- The prototype is not a certified traffic-safety system.

---

## 👥 Team

**Team Name:** TRINITY

**Project Name:** RoadGuard AI

Add team member names and their individual contributions here.

---

## 🏁 Conclusion

RoadGuard AI demonstrates how computer vision, object tracking and risk assessment can be combined to identify potentially dangerous pedestrian–vehicle interactions and provide timely warnings through a simulated roadside alert system.

Our goal is to explore how AI can contribute to safer roads through intelligent monitoring and proactive warning mechanisms.

**Built for safer roads. Powered by AI.**
