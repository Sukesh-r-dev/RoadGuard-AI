import type { DetectionState, MonitoringState } from "./types";

/**
 * In-memory server state + pub/sub used by the Server-Sent-Events stream (/api/events).
 * Stored on globalThis so every route handler in the Node process shares it.
 */
type Listener = (event: string, data: unknown) => void;

interface Store {
  listeners: Set<Listener>;
  monitoring: MonitoringState;
  detection: DetectionState;
}

const g = globalThis as typeof globalThis & { __roadguard?: Store };

if (!g.__roadguard) {
  g.__roadguard = {
    listeners: new Set(),
    monitoring: { running: false, source: null, startedAt: null },
    detection: {
      active: false,
      source: null,
      riskLevel: "LOW",
      riskScore: 0,
      pedestrians: 0,
      vehicles: 0,
      fps: 0,
      updatedAt: 0,
    },
  };
}

export const store = g.__roadguard!;

export function publish(event: string, data: unknown) {
  for (const l of store.listeners) {
    try {
      l(event, data);
    } catch {
      /* listener closed */
    }
  }
}

export function subscribe(l: Listener) {
  store.listeners.add(l);
  return () => store.listeners.delete(l);
}
