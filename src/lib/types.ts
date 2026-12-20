export type RiskLevel = "LOW" | "MEDIUM" | "CRITICAL";
export type SourceType = "webcam" | "video" | "demo";
export type ObjectKind = "pedestrian" | "vehicle";

export interface Settings {
  confidence: number; // min detection confidence
  mediumThreshold: number; // risk score >= -> MEDIUM
  criticalThreshold: number; // risk score >= -> CRITICAL
  cooldownSeconds: number; // per-incident alert cooldown
  minConsecutiveFrames: number; // frames of evidence before CRITICAL alert
  maxTtc: number; // seconds; TTC horizon
  proximityFactor: number; // proximity range in vehicle widths
  minVehicleSpeed: number; // vehicle widths / second to count as "moving"
  weightProximity: number;
  weightHeading: number;
  weightTtc: number;
  weightPath: number;
  weightMotion: number;
  roadsideDisplaySeconds: number;
  logMedium: boolean; // also store MEDIUM events in history (no warning is shown)
}

export const DEFAULT_SETTINGS: Settings = {
  confidence: 0.45,
  mediumThreshold: 0.45,
  criticalThreshold: 0.7,
  cooldownSeconds: 10,
  minConsecutiveFrames: 4,
  maxTtc: 4,
  proximityFactor: 3,
  minVehicleSpeed: 0.15,
  weightProximity: 0.2,
  weightHeading: 0.2,
  weightTtc: 0.3,
  weightPath: 0.2,
  weightMotion: 0.1,
  roadsideDisplaySeconds: 10,
  logMedium: false,
};

export interface Detection {
  kind: ObjectKind;
  label: string; // raw class (person, car, truck ...)
  score: number;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Track {
  id: number;
  kind: ObjectKind;
  label: string;
  score: number;
  x: number;
  y: number;
  w: number;
  h: number;
  vx: number; // px / s
  vy: number;
  age: number; // frames seen
  confirmed: boolean;
}

export interface PairAssessment {
  vehicleId: number;
  pedestrianId: number;
  vehicleLabel: string;
  score: number;
  level: RiskLevel;
  distance: number; // px (bbox gap)
  gapRatio: number; // gap / vehicle width
  ttc: number | null;
  pathIntersect: boolean;
  closestApproach: number | null; // px
  factors: {
    proximity: number;
    heading: number;
    ttc: number;
    path: number;
    motion: number;
  };
  consecutive: number;
}

export interface AlertEvent {
  level: RiskLevel;
  pair: PairAssessment;
  timestamp: number;
}

export interface FrameResult {
  tracks: Track[];
  pairs: PairAssessment[];
  level: RiskLevel;
  topScore: number;
  events: AlertEvent[];
  newPedestrians: number;
  newVehicles: number;
}

export interface AlertRecord {
  id: number;
  createdAt: string;
  riskLevel: RiskLevel;
  riskScore: number;
  vehicleTrackId: number;
  pedestrianTrackId: number;
  vehicleClass: string;
  ttc: number | null;
  distance: number | null;
  source: SourceType;
  details: Record<string, unknown>;
  hasSnapshot: boolean;
}

export interface DetectionState {
  active: boolean;
  source: SourceType | null;
  riskLevel: RiskLevel;
  riskScore: number;
  pedestrians: number;
  vehicles: number;
  fps: number;
  updatedAt: number;
}

export interface MonitoringState {
  running: boolean;
  source: SourceType | null;
  startedAt: number | null;
}
