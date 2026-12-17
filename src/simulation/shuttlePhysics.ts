/**
 * Authentic High-Drag Feather Shuttlecock Aerodynamics & RK4 Integrator
 *
 * Real feather shuttlecocks obey quadratic aerodynamic drag:
 *   a(v) = (0, -g, 0) - (|v| / L_drag) * v
 * with g = 9.81 m/s^2 and characteristic aerodynamic drag length L_drag = 4.65 m,
 * producing terminal velocity v_t = sqrt(g * L_drag) ~= 6.754 m/s and the iconic
 * asymmetric "Tartaglia" flight curve (steep vertical drop after a fast launch).
 */

import type { AthleteSide, CourtPoint, ShotType, ShuttleState, Vec3 } from '../types/game';
import { COURT, checkLineCall, getNetBottomAtX, getNetHeightAtX } from './courtConstants';

export const SHUTTLE_PHYSICS = {
  /** Standard gravitational acceleration (m/s^2) */
  GRAVITY: 9.81,
  /** Aerodynamic drag length L = 2m / (rho * Cd * A) for BWF tournament feather shuttles */
  DRAG_LENGTH: 4.65,
  /** Terminal velocity sqrt(g * L_drag) ~= 6.754 m/s */
  TERMINAL_VELOCITY: Math.sqrt(9.81 * 4.65),
  /** Fixed RK4 integration substep upper bound (240 Hz) */
  MAX_SUBSTEP_DT: 1 / 240,
  /** Faster step size used inside real-time trajectory prediction / shooting solver */
  PREDICT_DT: 1 / 120,
  /** Maximum trail points retained for motion ribbon rendering */
  MAX_TRAIL_POINTS: 48,
} as const;

export type ShuttleCollisionEventType =
  | 'net_cord_over'
  | 'net_hit'
  | 'net_post_hit'
  | 'floor_hit'
  | 'ceiling_hit';

export interface ShuttleCollisionEvent {
  type: ShuttleCollisionEventType;
  position: Vec3;
  impactSpeed: number;
  netClearance?: number;
}

export interface ShuttleSimBody {
  position: Vec3;
  velocity: Vec3;
  /** Unit vector pointing from feather skirt toward cork nose */
  orientation: Vec3;
  /** Aerodynamic spin / tumble rate in rad/s (high on net spins / net cord grazes) */
  spinRate: number;
  /** Accumulated flight time since last strike (s) */
  flightTime: number;
  /** True while airborne and live */
  isInFlight: boolean;
  /** True after hitting floor or settling */
  hasLanded: boolean;
  /** True if shuttle clipped the top net tape and tumbled over */
  touchedNetCord: boolean;
  /** True if shuttle hit the net and failed to cross */
  hitNetFault: boolean;
  /** Who hit the shuttle most recently */
  lastHitBy: AthleteSide | 'machine' | null;
  /** Last shot type executed on this shuttle */
  lastShotType: ShotType | null;
  /** Cached future trajectory prediction for rendering & interception */
  cachedPrediction: TrajectoryPrediction | null;
  /** Recent 3D trail points for ribbon rendering (oldest -> newest) */
  trail: Vec3[];
  /** Accumulated trail sampling timer */
  trailSampleAccum: number;
}

export interface TrajectorySample {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  t: number;
}

export interface TrajectoryPrediction {
  landingPoint: Vec3;
  timeToLand: number;
  maxHeight: number;
  netClearance: number | null;
  netCrossingTime: number | null;
  willHitNet: boolean;
  willTumbleNet: boolean;
  samples: TrajectorySample[];
}

export interface InterceptionCandidate {
  position: Vec3;
  velocity: Vec3;
  time: number;
  /** 0..1 desirability score (favors peak overhead height & comfortable court reach) */
  quality: number;
}

/** Creates a resting shuttle physics body. */
export function createShuttleBody(
  position: Vec3 = { x: 0, y: 1.15, z: 3.15 }
): ShuttleSimBody {
  return {
    position: { ...position },
    velocity: { x: 0, y: 0, z: 0 },
    orientation: { x: 0, y: -1, z: 0 },
    spinRate: 0,
    flightTime: 0,
    isInFlight: false,
    hasLanded: false,
    touchedNetCord: false,
    hitNetFault: false,
    lastHitBy: null,
    lastShotType: null,
    cachedPrediction: null,
    trail: [],
    trailSampleAccum: 0,
  };
}

/** Computes instantaneous aerodynamic acceleration under quadratic shuttle drag + gravity. */
export function computeShuttleAcceleration(
  vx: number,
  vy: number,
  vz: number,
  dragLength: number = SHUTTLE_PHYSICS.DRAG_LENGTH
): Vec3 {
  const speed = Math.sqrt(vx * vx + vy * vy + vz * vz);
  const dragFactor = speed / dragLength;
  return {
    x: -dragFactor * vx,
    y: -SHUTTLE_PHYSICS.GRAVITY - dragFactor * vy,
    z: -dragFactor * vz,
  };
}

/**
 * Single RK4 integration step for shuttlecock kinematics.
 */
export function rk4StepShuttle(
  px: number,
  py: number,
  pz: number,
  vx: number,
  vy: number,
  vz: number,
  dt: number,
  dragLength: number = SHUTTLE_PHYSICS.DRAG_LENGTH
): {
  px: number;
  py: number;
  pz: number;
  vx: number;
  vy: number;
  vz: number;
} {
  // k1
  const s1 = Math.sqrt(vx * vx + vy * vy + vz * vz) / dragLength;
  const k1vx = -s1 * vx;
  const k1vy = -SHUTTLE_PHYSICS.GRAVITY - s1 * vy;
  const k1vz = -s1 * vz;

  // k2
  const halfDt = 0.5 * dt;
  const v2x = vx + k1vx * halfDt;
  const v2y = vy + k1vy * halfDt;
  const v2z = vz + k1vz * halfDt;
  const s2 = Math.sqrt(v2x * v2x + v2y * v2y + v2z * v2z) / dragLength;
  const k2vx = -s2 * v2x;
  const k2vy = -SHUTTLE_PHYSICS.GRAVITY - s2 * v2y;
  const k2vz = -s2 * v2z;

  // k3
  const v3x = vx + k2vx * halfDt;
  const v3y = vy + k2vy * halfDt;
  const v3z = vz + k2vz * halfDt;
  const s3 = Math.sqrt(v3x * v3x + v3y * v3y + v3z * v3z) / dragLength;
  const k3vx = -s3 * v3x;
  const k3vy = -SHUTTLE_PHYSICS.GRAVITY - s3 * v3y;
  const k3vz = -s3 * v3z;

  // k4
  const v4x = vx + k3vx * dt;
  const v4y = vy + k3vy * dt;
  const v4z = vz + k3vz * dt;
  const s4 = Math.sqrt(v4x * v4x + v4y * v4y + v4z * v4z) / dragLength;
  const k4vx = -s4 * v4x;
  const k4vy = -SHUTTLE_PHYSICS.GRAVITY - s4 * v4y;
  const k4vz = -s4 * v4z;

  const dt6 = dt / 6;
  return {
    px: px + dt6 * (vx + 2 * v2x + 2 * v3x + v4x),
    py: py + dt6 * (vy + 2 * v2y + 2 * v3y + v4y),
    pz: pz + dt6 * (vz + 2 * v2z + 2 * v3z + v4z),
    vx: vx + dt6 * (k1vx + 2 * k2vx + 2 * k3vx + k4vx),
    vy: vy + dt6 * (k1vy + 2 * k2vy + 2 * k3vy + k4vy),
    vz: vz + dt6 * (k1vz + 2 * k2vz + 2 * k3vz + k4vz),
  };
}

/** Launches the shuttle with given initial state, updating its cached trajectory prediction. */
export function launchShuttle(
  body: ShuttleSimBody,
  position: Vec3,
  velocity: Vec3,
  options?: {
    spinRate?: number;
    hitBy?: AthleteSide | 'machine' | null;
    shotType?: ShotType | null;
  }
): TrajectoryPrediction {
  body.position.x = position.x;
  body.position.y = position.y;
  body.position.z = position.z;

  body.velocity.x = velocity.x;
  body.velocity.y = velocity.y;
  body.velocity.z = velocity.z;

  const speed = Math.hypot(velocity.x, velocity.y, velocity.z);
  if (speed > 0.05) {
    body.orientation.x = velocity.x / speed;
    body.orientation.y = velocity.y / speed;
    body.orientation.z = velocity.z / speed;
  }

  body.spinRate = options?.spinRate ?? 0;
  body.lastHitBy = options?.hitBy ?? null;
  body.lastShotType = options?.shotType ?? null;
  body.flightTime = 0;
  body.isInFlight = true;
  body.hasLanded = false;
  body.touchedNetCord = false;
  body.hitNetFault = false;
  body.trail = [{ ...position }];
  body.trailSampleAccum = 0;

  const pred = predictTrajectory(body.position, body.velocity, {
    dt: SHUTTLE_PHYSICS.PREDICT_DT,
    recordSamples: true,
    sampleStride: 2,
  });
  body.cachedPrediction = pred;
  return pred;
}

/** Places the shuttle in a held/resting state (e.g. ready to serve or idle in menu). */
export function placeShuttleResting(body: ShuttleSimBody, position: Vec3): void {
  body.position.x = position.x;
  body.position.y = position.y;
  body.position.z = position.z;
  body.velocity.x = 0;
  body.velocity.y = 0;
  body.velocity.z = 0;
  body.orientation.x = 0;
  body.orientation.y = -1;
  body.orientation.z = 0;
  body.spinRate = 0;
  body.flightTime = 0;
  body.isInFlight = false;
  body.hasLanded = false;
  body.touchedNetCord = false;
  body.hitNetFault = false;
  body.cachedPrediction = null;
  body.trail = [];
  body.trailSampleAccum = 0;
}

/**
 * Evaluates net plane crossing between prev and next positions.
 */
function resolveNetCrossing(
  prevX: number,
  prevY: number,
  prevZ: number,
  nextX: number,
  nextY: number,
  nextZ: number,
  vx: number,
  vy: number,
  vz: number
): {
  kind: 'clear' | 'net_cord_over' | 'net_hit' | 'net_post_hit';
  crossX: number;
  crossY: number;
  clearance: number;
  newPos?: Vec3;
  newVel?: Vec3;
} | null {
  const crossed = (prevZ > 0 && nextZ <= 0) || (prevZ < 0 && nextZ >= 0);
  if (!crossed) return null;

  const denom = Math.abs(prevZ) + Math.abs(nextZ);
  const t = denom > 1e-9 ? Math.abs(prevZ) / denom : 0.5;
  const crossX = prevX + (nextX - prevX) * t;
  const crossY = prevY + (nextY - prevY) * t;

  const netTop = getNetHeightAtX(crossX);
  const netBot = getNetBottomAtX(crossX);
  const clearance = crossY - netTop;

  if (Math.abs(crossX) > COURT.DOUBLES_HALF_WIDTH + COURT.NET_POST_RADIUS + COURT.SHUTTLE_CORK_RADIUS) {
    return { kind: 'clear', crossX, crossY, clearance };
  }

  // Net post impact check
  const distToPost = Math.abs(Math.abs(crossX) - COURT.DOUBLES_HALF_WIDTH);
  if (distToPost <= COURT.NET_POST_RADIUS + COURT.SHUTTLE_CORK_RADIUS && crossY <= netTop + 0.035) {
    const sideSign = prevZ >= 0 ? 1 : -1;
    const postOutwardX = crossX >= 0 ? 1 : -1;
    return {
      kind: 'net_post_hit',
      crossX,
      crossY,
      clearance,
      newPos: { x: crossX + postOutwardX * 0.04, y: crossY, z: sideSign * 0.04 },
      newVel: {
        x: postOutwardX * Math.max(1.5, Math.abs(vx) * 0.35),
        y: Math.max(0.4, vy * 0.25),
        z: -vz * 0.28,
      },
    };
  }

  // Cleanly above net tape
  if (crossY > netTop + 0.015) {
    return { kind: 'clear', crossX, crossY, clearance };
  }

  // Below net mesh entirely
  if (crossY < netBot) {
    return { kind: 'clear', crossX, crossY, clearance };
  }

  // Top tape / net cord graze zone
  if (crossY >= netTop - 0.048) {
    const absVz = Math.abs(vz);
    const canTumbleOver =
      (crossY >= netTop - 0.015 && absVz >= 2.6) ||
      (crossY >= netTop - 0.028 && absVz >= 7.5 && vy >= -4.5);

    if (canTumbleOver) {
      const forwardSign = vz >= 0 ? 1 : -1;
      return {
        kind: 'net_cord_over',
        crossX,
        crossY,
        clearance,
        newPos: {
          x: crossX,
          y: netTop + 0.024,
          z: forwardSign * 0.032,
        },
        newVel: {
          x: vx * 0.48,
          y: Math.max(0.8, Math.min(2.2, vy * 0.32 + 1.15)),
          z: vz * 0.34,
        },
      };
    }

    // Clipped tape and bounced back on striker's half
    const strikerSign = prevZ >= 0 ? 1 : -1;
    return {
      kind: 'net_hit',
      crossX,
      crossY,
      clearance,
      newPos: {
        x: crossX,
        y: Math.min(crossY, netTop),
        z: strikerSign * 0.035,
      },
      newVel: {
        x: vx * 0.3,
        y: Math.max(-0.4, Math.min(0.65, vy * 0.18 + 0.35)),
        z: -vz * 0.2,
      },
    };
  }

  // Absorbed by net mesh
  const strikerSign = prevZ >= 0 ? 1 : -1;
  return {
    kind: 'net_hit',
    crossX,
    crossY,
    clearance,
    newPos: {
      x: crossX,
      y: crossY,
      z: strikerSign * 0.038,
    },
    newVel: {
      x: vx * 0.2,
      y: Math.min(0.25, vy * 0.1),
      z: -vz * 0.12,
    },
  };
}

/**
 * Advances live shuttle simulation by `dt` seconds using RK4 sub-stepping (dt <= 1/240s).
 * Returns discrete collision events that occurred during the step.
 */
export function stepShuttlePhysics(
  body: ShuttleSimBody,
  dt: number
): ShuttleCollisionEvent[] {
  const events: ShuttleCollisionEvent[] = [];
  if (!body.isInFlight || dt <= 0) return events;

  const clampedDt = Math.min(dt, 0.05);
  const numSteps = Math.max(1, Math.ceil(clampedDt / SHUTTLE_PHYSICS.MAX_SUBSTEP_DT));
  const subDt = clampedDt / numSteps;

  for (let i = 0; i < numSteps; i++) {
    if (!body.isInFlight) break;

    const prevX = body.position.x;
    const prevY = body.position.y;
    const prevZ = body.position.z;

    const next = rk4StepShuttle(
      prevX,
      prevY,
      prevZ,
      body.velocity.x,
      body.velocity.y,
      body.velocity.z,
      subDt
    );

    body.flightTime += subDt;

    // 1. Ceiling boundary
    if (next.py >= COURT.STADIUM_CEILING_Y) {
      next.py = COURT.STADIUM_CEILING_Y - 0.05;
      next.vy = -Math.abs(next.vy) * 0.2;
      events.push({
        type: 'ceiling_hit',
        position: { x: next.px, y: next.py, z: next.pz },
        impactSpeed: Math.hypot(next.vx, next.vy, next.vz),
      });
    }

    // 2. Net plane intersection
    const netResult = resolveNetCrossing(
      prevX,
      prevY,
      prevZ,
      next.px,
      next.py,
      next.pz,
      next.vx,
      next.vy,
      next.vz
    );

    if (netResult && netResult.kind !== 'clear' && netResult.newPos && netResult.newVel) {
      const impactSpeed = Math.hypot(next.vx, next.vy, next.vz);
      body.position.x = netResult.newPos.x;
      body.position.y = netResult.newPos.y;
      body.position.z = netResult.newPos.z;
      body.velocity.x = netResult.newVel.x;
      body.velocity.y = netResult.newVel.y;
      body.velocity.z = netResult.newVel.z;

      if (netResult.kind === 'net_cord_over') {
        body.touchedNetCord = true;
        body.spinRate = Math.max(body.spinRate, 24);
      } else {
        body.hitNetFault = true;
        body.spinRate = Math.max(body.spinRate, 16);
      }

      // Recompute cached prediction post-deflection
      body.cachedPrediction = predictTrajectory(body.position, body.velocity, {
        dt: SHUTTLE_PHYSICS.PREDICT_DT,
        recordSamples: true,
        sampleStride: 2,
      });

      events.push({
        type: netResult.kind,
        position: { x: netResult.crossX, y: netResult.crossY, z: 0 },
        impactSpeed,
        netClearance: netResult.clearance,
      });
    } else {
      body.position.x = next.px;
      body.position.y = next.py;
      body.position.z = next.pz;
      body.velocity.x = next.vx;
      body.velocity.y = next.vy;
      body.velocity.z = next.vz;
    }

    // 3. Floor contact
    if (body.position.y <= COURT.SHUTTLE_CORK_RADIUS) {
      const denom = prevY - body.position.y;
      const frac =
        denom > 1e-6 ? Math.max(0, Math.min(1, (prevY - COURT.SHUTTLE_CORK_RADIUS) / denom)) : 1;
      const landX = prevX + (body.position.x - prevX) * frac;
      const landZ = prevZ + (body.position.z - prevZ) * frac;
      const impactSpeed = Math.hypot(body.velocity.x, body.velocity.y, body.velocity.z);

      body.position.x = landX;
      body.position.y = COURT.SHUTTLE_CORK_RADIUS;
      body.position.z = landZ;
      body.velocity.x = 0;
      body.velocity.y = 0;
      body.velocity.z = 0;
      body.isInFlight = false;
      body.hasLanded = true;
      body.spinRate = 0;

      body.orientation.x = 0.25;
      body.orientation.y = -0.94;
      body.orientation.z = 0.22;

      events.push({
        type: 'floor_hit',
        position: { x: landX, y: COURT.SHUTTLE_CORK_RADIUS, z: landZ },
        impactSpeed,
      });
      break;
    }

    // 4. Aerodynamic cork stabilization torque (nose aligns smoothly with velocity)
    const speed = Math.hypot(body.velocity.x, body.velocity.y, body.velocity.z);
    if (speed > 0.25) {
      const tx = body.velocity.x / speed;
      const ty = body.velocity.y / speed;
      const tz = body.velocity.z / speed;

      const alignRate = Math.min(34, 6.5 + speed * 1.45) / (1 + body.spinRate * 0.08);
      const alpha = 1 - Math.exp(-alignRate * subDt);
      let ox = body.orientation.x + (tx - body.orientation.x) * alpha;
      let oy = body.orientation.y + (ty - body.orientation.y) * alpha;
      let oz = body.orientation.z + (tz - body.orientation.z) * alpha;

      if (body.spinRate > 1.5) {
        const wobble =
          Math.sin(body.flightTime * body.spinRate) * Math.min(0.45, body.spinRate * 0.018);
        oy += wobble * subDt * 18;
      }

      const norm = Math.hypot(ox, oy, oz) || 1;
      body.orientation.x = ox / norm;
      body.orientation.y = oy / norm;
      body.orientation.z = oz / norm;
    }

    if (body.spinRate > 0.01) {
      body.spinRate *= Math.exp(-2.8 * subDt);
    } else {
      body.spinRate = 0;
    }
  }

  // Ribbon trail sampling (~80 Hz)
  body.trailSampleAccum += clampedDt;
  if (body.trailSampleAccum >= 0.012 || !body.isInFlight) {
    body.trailSampleAccum = 0;
    body.trail.push({
      x: body.position.x,
      y: body.position.y,
      z: body.position.z,
    });
    if (body.trail.length > SHUTTLE_PHYSICS.MAX_TRAIL_POINTS) {
      body.trail.shift();
    }
  }

  return events;
}

/**
 * Predicts full high-drag trajectory from initial state until floor impact.
 */
export function predictTrajectory(
  startPos: Vec3,
  startVel: Vec3,
  options?: {
    dt?: number;
    maxTime?: number;
    recordSamples?: boolean;
    sampleStride?: number;
    ignoreNet?: boolean;
  }
): TrajectoryPrediction {
  const dt = options?.dt ?? SHUTTLE_PHYSICS.PREDICT_DT;
  const maxTime = options?.maxTime ?? 3.8;
  const recordSamples = options?.recordSamples ?? true;
  const sampleStride = options?.sampleStride ?? 2;
  const ignoreNet = options?.ignoreNet ?? false;

  let px = startPos.x;
  let py = startPos.y;
  let pz = startPos.z;
  let vx = startVel.x;
  let vy = startVel.y;
  let vz = startVel.z;

  let t = 0;
  let maxHeight = py;
  let netClearance: number | null = null;
  let netCrossingTime: number | null = null;
  let willHitNet = false;
  let willTumbleNet = false;
  const samples: TrajectorySample[] = [];

  if (recordSamples) {
    samples.push({ x: px, y: py, z: pz, vx, vy, vz, t: 0 });
  }

  const maxSteps = Math.ceil(maxTime / dt);
  for (let step = 1; step <= maxSteps; step++) {
    const prevX = px;
    const prevY = py;
    const prevZ = pz;

    const next = rk4StepShuttle(px, py, pz, vx, vy, vz, dt);
    t += dt;

    if (next.py > maxHeight) maxHeight = next.py;

    const crossed = (prevZ > 0 && next.pz <= 0) || (prevZ < 0 && next.pz >= 0);
    if (crossed && netClearance === null) {
      const denom = Math.abs(prevZ) + Math.abs(next.pz);
      const frac = denom > 1e-9 ? Math.abs(prevZ) / denom : 0.5;
      const crossX = prevX + (next.px - prevX) * frac;
      const crossY = prevY + (next.py - prevY) * frac;
      netClearance = crossY - getNetHeightAtX(crossX);
      netCrossingTime = t - dt * (1 - frac);

      if (!ignoreNet) {
        const netRes = resolveNetCrossing(
          prevX,
          prevY,
          prevZ,
          next.px,
          next.py,
          next.pz,
          next.vx,
          next.vy,
          next.vz
        );
        if (netRes && netRes.kind !== 'clear' && netRes.newPos && netRes.newVel) {
          if (netRes.kind === 'net_cord_over') {
            willTumbleNet = true;
          } else {
            willHitNet = true;
          }
          next.px = netRes.newPos.x;
          next.py = netRes.newPos.y;
          next.pz = netRes.newPos.z;
          next.vx = netRes.newVel.x;
          next.vy = netRes.newVel.y;
          next.vz = netRes.newVel.z;
        }
      }
    }

    if (next.py <= COURT.SHUTTLE_CORK_RADIUS) {
      const denom = prevY - next.py;
      const frac =
        denom > 1e-6 ? Math.max(0, Math.min(1, (prevY - COURT.SHUTTLE_CORK_RADIUS) / denom)) : 1;
      const landX = prevX + (next.px - prevX) * frac;
      const landZ = prevZ + (next.pz - prevZ) * frac;
      const landT = t - dt * (1 - frac);

      if (recordSamples) {
        samples.push({
          x: landX,
          y: COURT.SHUTTLE_CORK_RADIUS,
          z: landZ,
          vx: next.vx,
          vy: next.vy,
          vz: next.vz,
          t: landT,
        });
      }

      return {
        landingPoint: { x: landX, y: COURT.SHUTTLE_CORK_RADIUS, z: landZ },
        timeToLand: landT,
        maxHeight,
        netClearance,
        netCrossingTime,
        willHitNet,
        willTumbleNet,
        samples,
      };
    }

    px = next.px;
    py = next.py;
    pz = next.pz;
    vx = next.vx;
    vy = next.vy;
    vz = next.vz;

    if (recordSamples && step % sampleStride === 0) {
      samples.push({ x: px, y: py, z: pz, vx, vy, vz, t });
    }
  }

  return {
    landingPoint: { x: px, y: Math.max(COURT.SHUTTLE_CORK_RADIUS, py), z: pz },
    timeToLand: t,
    maxHeight,
    netClearance,
    netCrossingTime,
    willHitNet,
    willTumbleNet,
    samples,
  };
}

/** Fast helper returning just predicted floor landing point and time-to-land. */
export function predictLandingPoint(
  startPos: Vec3,
  startVel: Vec3
): { point: CourtPoint; timeToLand: number; willHitNet: boolean; netClearance: number | null } {
  const pred = predictTrajectory(startPos, startVel, {
    dt: SHUTTLE_PHYSICS.PREDICT_DT,
    recordSamples: false,
  });
  return {
    point: { x: pred.landingPoint.x, z: pred.landingPoint.z },
    timeToLand: pred.timeToLand,
    willHitNet: pred.willHitNet,
    netClearance: pred.netClearance,
  };
}

/**
 * Samples evenly spaced 3D points along the shuttle's predicted trajectory arc.
 */
export function sampleTrajectoryArc(
  startPos: Vec3,
  startVel: Vec3,
  numPoints = 28
): Vec3[] {
  const pred = predictTrajectory(startPos, startVel, {
    dt: SHUTTLE_PHYSICS.PREDICT_DT,
    recordSamples: true,
    sampleStride: 1,
  });
  return resampleTrajectorySamples(pred.samples, numPoints);
}

/** Resamples an already-computed list of TrajectorySamples into N evenly spaced Vec3 points. */
export function resampleTrajectorySamples(
  raw: TrajectorySample[],
  numPoints = 28
): Vec3[] {
  if (raw.length <= 2) {
    return raw.map((s) => ({ x: s.x, y: s.y, z: s.z }));
  }

  const count = Math.max(2, numPoints);
  const out: Vec3[] = [];
  for (let i = 0; i < count; i++) {
    const u = (i / (count - 1)) * (raw.length - 1);
    const idx = Math.floor(u);
    const frac = u - idx;
    const a = raw[idx];
    const b = raw[Math.min(raw.length - 1, idx + 1)];
    out.push({
      x: a.x + (b.x - a.x) * frac,
      y: a.y + (b.y - a.y) * frac,
      z: a.z + (b.z - a.z) * frac,
    });
  }
  return out;
}

/**
 * Finds the best future interception point along an incoming shuttle trajectory on `side`.
 * Can reuse an existing TrajectoryPrediction to avoid re-simulating every frame.
 */
export function findOptimalInterceptionPoint(
  startPos: Vec3,
  startVel: Vec3,
  side: AthleteSide,
  options?: {
    preferredHeight?: number;
    minHeight?: number;
    maxHeight?: number;
    existingPrediction?: TrajectoryPrediction | null;
    elapsedOffsetSec?: number;
  }
): InterceptionCandidate | null {
  const preferredHeight = options?.preferredHeight ?? 2.18;
  const minHeight = options?.minHeight ?? 0.55;
  const maxHeight = options?.maxHeight ?? 2.92;
  const elapsedOffset = options?.elapsedOffsetSec ?? 0;

  const pred =
    options?.existingPrediction ??
    predictTrajectory(startPos, startVel, {
      dt: SHUTTLE_PHYSICS.PREDICT_DT,
      recordSamples: true,
      sampleStride: 1,
    });

  if (pred.willHitNet) return null;

  let best: InterceptionCandidate | null = null;
  let bestScore = -Infinity;

  for (const s of pred.samples) {
    const remTime = s.t - elapsedOffset;
    if (remTime < -0.02) continue;

    const onSide = side === 'player' ? s.z > 0.34 : s.z < -0.34;
    if (!onSide) continue;
    if (s.y < minHeight || s.y > maxHeight) continue;
    if (Math.abs(s.x) > COURT.ARENA_MAX_X || Math.abs(s.z) > COURT.ARENA_MAX_Z) continue;

    const heightDiff = Math.abs(s.y - preferredHeight);
    const descentBonus = s.vy <= 0.8 ? 0.38 : -0.35;
    const netEarlyBonus = Math.abs(s.z) < 2.25 ? (s.y - 1.0) * 0.42 : 0;
    const score = 1.0 - heightDiff * 0.62 + descentBonus + netEarlyBonus;

    if (score > bestScore) {
      bestScore = score;
      best = {
        position: { x: s.x, y: s.y, z: s.z },
        velocity: { x: s.vx, y: s.vy, z: s.vz },
        time: Math.max(0, remTime),
        quality: Math.max(0, Math.min(1, score)),
      };
    }
  }

  // Fallback: last playable sample on receiver side above ankle height
  if (!best) {
    for (let i = pred.samples.length - 1; i >= 0; i--) {
      const s = pred.samples[i];
      const remTime = s.t - elapsedOffset;
      const onSide = side === 'player' ? s.z > 0.25 : s.z < -0.25;
      if (remTime >= -0.02 && onSide && s.y >= 0.28) {
        best = {
          position: { x: s.x, y: s.y, z: s.z },
          velocity: { x: s.vx, y: s.vy, z: s.vz },
          time: Math.max(0, remTime),
          quality: 0.32,
        };
        break;
      }
    }
  }

  return best;
}

/** Converts live ShuttleSimBody into the immutable SimulationFrameState.shuttle snapshot. */
export function toShuttleFrameState(body: ShuttleSimBody): ShuttleState {
  const speedMps = Math.hypot(body.velocity.x, body.velocity.y, body.velocity.z);
  const pred = body.isInFlight ? body.cachedPrediction : null;
  const remainingTime = pred ? Math.max(0, pred.timeToLand - body.flightTime) : 0;
  const predictedLanding: CourtPoint | null = pred
    ? { x: pred.landingPoint.x, z: pred.landingPoint.z }
    : body.hasLanded
      ? { x: body.position.x, z: body.position.z }
      : null;

  let isOutOfBounds = false;
  if (body.hasLanded && body.lastHitBy) {
    const expectedSide: AthleteSide = body.lastHitBy === 'player' ? 'opponent' : 'player';
    const call = checkLineCall(body.position.x, body.position.z, { expectedSide });
    isOutOfBounds = !call.isIn;
  }

  // Slice only future samples from cachedPrediction for rendering the arc ahead of the shuttle
  const trajectorySample: Vec3[] = [];
  if (pred && body.isInFlight) {
    const futureSamples = pred.samples.filter((s) => s.t >= body.flightTime - 0.015);
    if (futureSamples.length >= 2) {
      trajectorySample.push(...resampleTrajectorySamples(futureSamples, 22));
    }
  }

  return {
    position: { ...body.position },
    velocity: { ...body.velocity },
    orientation: { ...body.orientation },
    speedKmh: Math.round(speedMps * 3.6),
    spinRpm: Math.round((body.spinRate * 60) / (2 * Math.PI)),
    inFlight: body.isInFlight,
    lastHitBy: body.lastHitBy,
    lastShotType: body.lastShotType,
    predictedLanding,
    timeToLandingSec: remainingTime,
    trajectorySample,
    trail: body.trail.map((p) => ({ ...p })),
    netCordTouched: body.touchedNetCord,
    isOutOfBounds,
  };
}
