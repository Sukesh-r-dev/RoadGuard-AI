import type { PairAssessment, RiskLevel, Settings, Track } from "./types";

const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));

/**
 * Configurable, multi-factor risk assessment for one vehicle/pedestrian pair.
 *
 * The score is NEVER based on distance alone. Five factors are combined with
 * configurable weights:
 *   proximity – how close the bounding boxes are (relative to vehicle width)
 *   heading   – is the vehicle driving TOWARD the pedestrian
 *   ttc       – estimated time to collision (only when motion evidence is reliable)
 *   path      – do the projected paths intersect (closest point of approach)
 *   motion    – is the vehicle actually moving
 *
 * Geometry uses the relative position r and relative velocity v of the pedestrian
 * with respect to the vehicle. Time of closest approach t* = -(r·v)/|v|² and the
 * miss distance d* = |r + v·t*|. A collision course means t* in (0, horizon] and
 * d* below a collision radius derived from the two bounding boxes.
 *
 * NOTE: the result is an ESTIMATED risk from 2-D image-plane motion. It is not a
 * confirmed collision and there is no guarantee of collision prevention.
 */
export function assessPair(veh: Track, ped: Track, s: Settings): PairAssessment {
  const vcx = veh.x + veh.w / 2;
  const vcy = veh.y + veh.h / 2;
  const pcx = ped.x + ped.w / 2;
  const pcy = ped.y + ped.h / 2;

  const gx = Math.max(0, veh.x - (ped.x + ped.w), ped.x - (veh.x + veh.w));
  const gy = Math.max(0, veh.y - (ped.y + ped.h), ped.y - (veh.y + veh.h));
  const gap = Math.hypot(gx, gy);
  const vw = Math.max(veh.w, 1);

  const vSpeed = Math.hypot(veh.vx, veh.vy);
  const vSpeedRel = vSpeed / vw;
  const moving = vSpeedRel >= s.minVehicleSpeed;

  const rx = pcx - vcx;
  const ry = pcy - vcy;
  const rvx = ped.vx - veh.vx;
  const rvy = ped.vy - veh.vy;
  const v2 = rvx * rvx + rvy * rvy;
  const rDist = Math.hypot(rx, ry);

  const R = 0.4 * (Math.max(veh.w, veh.h) + Math.max(ped.w, ped.h)); // collision radius
  const overlapping = gap === 0;

  let tStar: number | null = null;
  let closest: number | null = null;
  if (v2 > 1e-6) {
    const t = -(rx * rvx + ry * rvy) / v2;
    if (t > 0) {
      tStar = t;
      closest = Math.hypot(rx + rvx * t, ry + rvy * t);
    } else {
      closest = rDist; // diverging
    }
  } else {
    closest = rDist;
  }

  const horizon = s.maxTtc * 1.5;
  const converging = tStar !== null && tStar <= horizon;
  const pathIntersect = overlapping || (converging && closest !== null && closest <= R);

  // Factor: proximity
  const proximity = clamp(1 - gap / (s.proximityFactor * vw));

  // Factor: heading of vehicle toward pedestrian
  let heading = 0;
  if (moving && rDist > 1e-6) {
    const cos = (veh.vx * rx + veh.vy * ry) / (vSpeed * rDist);
    heading = clamp((cos - 0.2) / 0.8);
  }

  // Factor: path intersection (softly decays to 0 at 2R miss distance)
  let path = 0;
  if (overlapping) path = 1;
  else if (converging && closest !== null) path = clamp(1 - (closest - R) / R);

  // Factor: TTC — only when the estimate is reliable
  const reliable = v2 > 1 && ped.age >= 5 && veh.age >= 5 && (moving || Math.hypot(ped.vx, ped.vy) > 5);
  let ttc: number | null = null;
  if (reliable && tStar !== null && closest !== null && closest <= R * 1.25) ttc = tStar;
  if (overlapping && reliable) ttc = 0;
  const ttcFactor = ttc !== null ? clamp(1 - ttc / s.maxTtc) : 0;

  // Factor: vehicle motion
  const motion = clamp(vSpeedRel / (s.minVehicleSpeed * 4));

  const wSum = s.weightProximity + s.weightHeading + s.weightTtc + s.weightPath + s.weightMotion || 1;
  const score = clamp(
    (s.weightProximity * proximity +
      s.weightHeading * heading +
      s.weightTtc * ttcFactor +
      s.weightPath * path +
      s.weightMotion * motion) /
      wSum,
  );

  let level: RiskLevel = score >= s.criticalThreshold ? "CRITICAL" : score >= s.mediumThreshold ? "MEDIUM" : "LOW";
  // Gating: a CRITICAL level needs a moving vehicle AND an intersecting / converging path.
  if (level === "CRITICAL" && (!moving || path < 0.5)) level = "MEDIUM";

  return {
    vehicleId: veh.id,
    pedestrianId: ped.id,
    vehicleLabel: veh.label,
    score,
    level,
    distance: gap,
    gapRatio: gap / vw,
    ttc,
    pathIntersect,
    closestApproach: closest,
    factors: { proximity, heading, ttc: ttcFactor, path, motion },
    consecutive: 0,
  };
}
