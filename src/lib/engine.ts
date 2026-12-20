import { ByteTracker } from "./tracker";
import { assessPair } from "./risk";
import type { AlertEvent, Detection, FrameResult, PairAssessment, RiskLevel, Settings, Track } from "./types";
import { DEFAULT_SETTINGS } from "./types";

interface PairState {
  critFrames: number;
  medFrames: number;
  lastCritical: number; // last time pair was critical (refreshes while incident is ongoing)
  lastMedium: number;
  lastSeen: number;
}

/**
 * RoadGuardEngine: detections -> tracking -> pair risk -> evidence accumulation -> alert events.
 *
 *  - Consecutive-frame evidence: an alert needs `minConsecutiveFrames` critical frames
 *    (one noisy frame only decays the counter by 1 instead of resetting it).
 *  - Cooldown / de-duplication: per-incident cooldown that is refreshed while the incident
 *    is ongoing, plus a short global duplicate window to absorb tracker ID switches.
 */
export class RoadGuardEngine {
  settings: Settings = { ...DEFAULT_SETTINGS };
  private tracker = new ByteTracker();
  private states = new Map<string, PairState>();
  private lastGlobalCritical = -Infinity;

  setSettings(s: Settings) {
    this.settings = { ...s };
  }

  reset() {
    this.tracker.reset();
    this.states.clear();
    this.lastGlobalCritical = -Infinity;
  }

  process(detections: Detection[], t: number): FrameResult {
    const s = this.settings;
    const tracks = this.tracker.update(detections, t, s.confidence);
    const vehicles = tracks.filter((x) => x.kind === "vehicle");
    const peds = tracks.filter((x) => x.kind === "pedestrian");

    const pairs: PairAssessment[] = [];
    const events: AlertEvent[] = [];
    const seen = new Set<string>();

    for (const v of vehicles) {
      for (const p of peds) {
        const a = assessPair(v, p, s);
        const key = `${v.id}-${p.id}`;
        seen.add(key);
        let st = this.states.get(key);
        if (!st) {
          st = { critFrames: 0, medFrames: 0, lastCritical: -Infinity, lastMedium: -Infinity, lastSeen: t };
          this.states.set(key, st);
        }
        st.lastSeen = t;

        if (a.level === "CRITICAL") st.critFrames += 1;
        else st.critFrames = Math.max(0, st.critFrames - 1);
        if (a.level !== "LOW") st.medFrames += 1;
        else st.medFrames = Math.max(0, st.medFrames - 1);
        a.consecutive = st.critFrames;

        if (a.level === "CRITICAL" && st.critFrames >= s.minConsecutiveFrames) {
          const ongoing = t - st.lastCritical <= s.cooldownSeconds;
          const dupWindow = t - this.lastGlobalCritical < Math.min(s.cooldownSeconds, 3);
          if (!ongoing && !dupWindow) {
            events.push({ level: "CRITICAL", pair: a, timestamp: Date.now() });
            this.lastGlobalCritical = t;
          }
          st.lastCritical = t; // refresh while the incident continues -> no repeated alerts
        } else if (
          s.logMedium &&
          a.level !== "LOW" &&
          st.medFrames >= s.minConsecutiveFrames * 2 &&
          t - st.lastCritical > s.cooldownSeconds &&
          t - st.lastMedium > s.cooldownSeconds
        ) {
          events.push({ level: "MEDIUM", pair: a, timestamp: Date.now() });
          st.lastMedium = t;
        }
        // keep refreshing the medium cooldown while the incident continues
        if (a.level !== "LOW" && st.lastMedium !== -Infinity) st.lastMedium = t;

        pairs.push(a);
      }
    }

    // forget stale pair states
    for (const [k, st] of this.states) {
      if (!seen.has(k) && t - st.lastSeen > 3) this.states.delete(k);
    }

    pairs.sort((a, b) => b.score - a.score);
    let level: RiskLevel = "LOW";
    for (const p of pairs) {
      if (p.level === "CRITICAL" && p.consecutive >= s.minConsecutiveFrames) {
        level = "CRITICAL";
        break;
      }
      if (p.level !== "LOW") level = "MEDIUM";
    }

    return {
      tracks: tracks as Track[],
      pairs: pairs.slice(0, 8),
      level,
      topScore: pairs[0]?.score ?? 0,
      events,
      newPedestrians: this.tracker.newPedestrians,
      newVehicles: this.tracker.newVehicles,
    };
  }
}
