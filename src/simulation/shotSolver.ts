/**
 * Ballistic High-Drag Shot Velocity Solver & Biomechanical Shot Quality Evaluator
 *
 * Uses exact 2D planar RK4 shooting + nested bisection under quadratic feather
 * shuttlecock drag so every ShotType achieves its authentic trajectory shape,
 * net clearance, speed envelope, and landing accuracy from any court position.
 */

import type {
  AssistSettings,
  AthleteSide,
  AthleteState,
  CourtPoint,
  GripType,
  ShotEvaluation,
  ShotType,
  TimingGrade,
  Vec3,
} from '../types/game';
import { COURT, getNetHeightAtX } from './courtConstants';
import {
  SHUTTLE_PHYSICS,
  predictTrajectory,
  resampleTrajectorySamples,
  rk4StepShuttle,
} from './shuttlePhysics';

export interface ShotSolveOptions {
  /** Overrides desired net tape clearance in meters (can be negative to force net errors) */
  netClearanceOffsetM?: number;
  /** Scales final speed ceiling / punchiness (default 1.0) */
  powerScale?: number;
  /** Random or error-induced landing scatter radius in meters (default 0) */
  targetOffset?: CourtPoint;
  /** Include resampled 3D arc points in output (default true) */
  includeArcSamples?: boolean;
  /** Number of arc points to include if includeArcSamples is true */
  arcSampleCount?: number;
}

export interface ShotSolution {
  velocity: Vec3;
  launchSpeedMps: number;
  launchSpeedKmh: number;
  elevationDeg: number;
  predictedFlightTime: number;
  netClearance: number | null;
  maxHeight: number;
  spinRateRadSec: number;
  spinRpm: number;
  predictedLanding: CourtPoint;
  trajectorySample: Vec3[];
}

interface ShotArchetypeProfile {
  /** Preferred net clearance (m) for net-skimming shots, or null for angle-driven arcs */
  targetNetClearance: number | null;
  /** Preferred launch angle (deg) for high arcs, or fallback angle */
  preferredAngleDeg: number;
  minAngleDeg: number;
  maxAngleDeg: number;
  minSpeedMps: number;
  maxSpeedMps: number;
  /** Initial spin rate (rad/s) for aerodynamic tumble visuals */
  spinRateRadSec: number;
  /** Ideal vertical striking window [minY, maxY] in meters */
  idealHeightRange: [number, number];
}

export const SHOT_PROFILES: Record<ShotType, ShotArchetypeProfile> = {
  clear: {
    targetNetClearance: null,
    preferredAngleDeg: 40,
    minAngleDeg: 26,
    maxAngleDeg: 58,
    minSpeedMps: 20,
    maxSpeedMps: 88,
    spinRateRadSec: 2.5,
    idealHeightRange: [2.15, 2.78],
  },
  drop: {
    targetNetClearance: 0.11,
    preferredAngleDeg: 6,
    minAngleDeg: -14,
    maxAngleDeg: 32,
    minSpeedMps: 7,
    maxSpeedMps: 42,
    spinRateRadSec: 7.5,
    idealHeightRange: [2.10, 2.72],
  },
  smash: {
    targetNetClearance: 0.09,
    preferredAngleDeg: -14,
    minAngleDeg: -36,
    maxAngleDeg: 14,
    minSpeedMps: 62, // 223 km/h minimum crisp smash
    maxSpeedMps: 108, // up to ~388 km/h!
    spinRateRadSec: 3.0,
    idealHeightRange: [2.30, 2.95],
  },
  drive: {
    targetNetClearance: 0.10,
    preferredAngleDeg: 2,
    minAngleDeg: -10,
    maxAngleDeg: 20,
    minSpeedMps: 26,
    maxSpeedMps: 72,
    spinRateRadSec: 3.5,
    idealHeightRange: [1.32, 1.95],
  },
  net_spin: {
    targetNetClearance: 0.09,
    preferredAngleDeg: 58,
    minAngleDeg: 22,
    maxAngleDeg: 78,
    minSpeedMps: 2.8,
    maxSpeedMps: 16,
    spinRateRadSec: 24.0,
    idealHeightRange: [1.05, 1.56],
  },
  lift: {
    targetNetClearance: null,
    preferredAngleDeg: 52,
    minAngleDeg: 36,
    maxAngleDeg: 68,
    minSpeedMps: 18,
    maxSpeedMps: 86,
    spinRateRadSec: 4.0,
    idealHeightRange: [0.65, 1.38],
  },
  net_kill: {
    targetNetClearance: 0.07,
    preferredAngleDeg: -22,
    minAngleDeg: -50,
    maxAngleDeg: 6,
    minSpeedMps: 12,
    maxSpeedMps: 74,
    spinRateRadSec: 4.5,
    idealHeightRange: [1.56, 2.15],
  },
  serve_short: {
    targetNetClearance: 0.10,
    preferredAngleDeg: 24,
    minAngleDeg: 10,
    maxAngleDeg: 46,
    minSpeedMps: 8,
    maxSpeedMps: 28,
    spinRateRadSec: 5.0,
    idealHeightRange: [0.85, COURT.MAX_SERVICE_HEIGHT],
  },
  serve_high: {
    targetNetClearance: null,
    preferredAngleDeg: 57,
    minAngleDeg: 44,
    maxAngleDeg: 68,
    minSpeedMps: 22,
    maxSpeedMps: 88,
    spinRateRadSec: 3.0,
    idealHeightRange: [0.75, COURT.MAX_SERVICE_HEIGHT],
  },
};

interface PlanarEvalResult {
  landR: number;
  yAtNet: number | null;
  maxY: number;
  flightTime: number;
}

/**
 * Ultra-fast 2D planar RK4 flight evaluator in the shot's vertical plane.
 * Used inside the shooting solver (~3us per call).
 */
function simulatePlanarFlight(
  y0: number,
  v0: number,
  thetaRad: number,
  rNet: number | null
): PlanarEvalResult {
  const dt = SHUTTLE_PHYSICS.PREDICT_DT;
  const dragLen = SHUTTLE_PHYSICS.DRAG_LENGTH;
  const g = SHUTTLE_PHYSICS.GRAVITY;

  let r = 0;
  let y = y0;
  let vr = v0 * Math.cos(thetaRad);
  let vy = v0 * Math.sin(thetaRad);
  let maxY = y0;
  let yAtNet: number | null = null;
  let t = 0;

  const maxSteps = 440; // ~3.67s
  for (let i = 0; i < maxSteps; i++) {
    const prevR = r;
    const prevY = y;

    // k1
    const s1 = Math.hypot(vr, vy) / dragLen;
    const k1vr = -s1 * vr;
    const k1vy = -g - s1 * vy;

    // k2
    const hdt = 0.5 * dt;
    const vr2 = vr + k1vr * hdt;
    const vy2 = vy + k1vy * hdt;
    const s2 = Math.hypot(vr2, vy2) / dragLen;
    const k2vr = -s2 * vr2;
    const k2vy = -g - s2 * vy2;

    // k3
    const vr3 = vr + k2vr * hdt;
    const vy3 = vy + k2vy * hdt;
    const s3 = Math.hypot(vr3, vy3) / dragLen;
    const k3vr = -s3 * vr3;
    const k3vy = -g - s3 * vy3;

    // k4
    const vr4 = vr + k3vr * dt;
    const vy4 = vy + k3vy * dt;
    const s4 = Math.hypot(vr4, vy4) / dragLen;
    const k4vr = -s4 * vr4;
    const k4vy = -g - s4 * vy4;

    const dt6 = dt / 6;
    r += dt6 * (vr + 2 * vr2 + 2 * vr3 + vr4);
    y += dt6 * (vy + 2 * vy2 + 2 * vy3 + vy4);
    vr += dt6 * (k1vr + 2 * k2vr + 2 * k3vr + k4vr);
    vy += dt6 * (k1vy + 2 * k2vy + 2 * k3vy + k4vy);
    t += dt;

    if (y > maxY) maxY = y;

    if (rNet !== null && yAtNet === null && prevR < rNet && r >= rNet) {
      const denom = r - prevR;
      const frac = denom > 1e-6 ? (rNet - prevR) / denom : 0.5;
      yAtNet = prevY + (y - prevY) * frac;
    }

    if (y <= COURT.SHUTTLE_CORK_RADIUS) {
      const denom = prevY - y;
      const frac =
        denom > 1e-6 ? Math.max(0, Math.min(1, (prevY - COURT.SHUTTLE_CORK_RADIUS) / denom)) : 1;
      const landR = prevR + (r - prevR) * frac;
      const landT = t - dt * (1 - frac);
      return { landR, yAtNet, maxY, flightTime: landT };
    }
  }

  return { landR: r, yAtNet, maxY, flightTime: t };
}

/**
 * Given fixed elevation angle `thetaRad`, bisects initial launch speed `v0`
 * to match target horizontal range `targetR`.
 */
function bisectSpeedForRange(
  y0: number,
  targetR: number,
  thetaRad: number,
  rNet: number | null,
  minSpeed: number,
  maxSpeed: number
): { v0: number; evalRes: PlanarEvalResult } {
  let lo = minSpeed;
  let hi = maxSpeed;
  let bestV = 0.5 * (lo + hi);
  let bestEval = simulatePlanarFlight(y0, bestV, thetaRad, rNet);

  // Quick range check at boundaries
  const evalHi = simulatePlanarFlight(y0, hi, thetaRad, rNet);
  if (evalHi.landR <= targetR) {
    return { v0: hi, evalRes: evalHi };
  }
  const evalLo = simulatePlanarFlight(y0, lo, thetaRad, rNet);
  if (evalLo.landR >= targetR) {
    return { v0: lo, evalRes: evalLo };
  }

  for (let iter = 0; iter < 11; iter++) {
    const mid = 0.5 * (lo + hi);
    const res = simulatePlanarFlight(y0, mid, thetaRad, rNet);
    bestV = mid;
    bestEval = res;

    if (Math.abs(res.landR - targetR) < 0.025) break;
    if (res.landR < targetR) {
      lo = mid;
    } else {
      hi = mid;
    }
  }

  return { v0: bestV, evalRes: bestEval };
}

/**
 * Solves exact 3D initial launch velocity for a badminton shot under quadratic high-drag physics.
 */
export function solveShotVelocity(
  origin: Vec3,
  rawTarget: CourtPoint,
  shotType: ShotType,
  options?: ShotSolveOptions
): ShotSolution {
  const profile = SHOT_PROFILES[shotType];
  const powerScale = options?.powerScale ?? 1.0;
  const clearanceOffset = options?.netClearanceOffsetM ?? 0;

  const targetX = rawTarget.x + (options?.targetOffset?.x ?? 0);
  const targetZ = rawTarget.z + (options?.targetOffset?.z ?? 0);

  const dx = targetX - origin.x;
  const dz = targetZ - origin.z;
  const targetR = Math.max(0.45, Math.hypot(dx, dz));
  const ux = dx / targetR;
  const uz = dz / targetR;

  const crossesNet = (origin.z > 0 && targetZ < 0) || (origin.z < 0 && targetZ > 0);
  let rNet: number | null = null;
  let netTopY: number = COURT.NET_HEIGHT_CENTER;

  if (crossesNet) {
    const fracNet = Math.abs(origin.z) / (Math.abs(origin.z) + Math.abs(targetZ));
    rNet = targetR * fracNet;
    const crossX = origin.x + dx * fracNet;
    netTopY = getNetHeightAtX(crossX);
  }

  const y0 = Math.max(0.22, origin.y);
  const minSpeed = Math.max(2.5, profile.minSpeedMps * Math.min(1, powerScale));
  const maxSpeed = Math.max(minSpeed + 5, profile.maxSpeedMps * powerScale);

  let chosenAngleDeg = profile.preferredAngleDeg;
  let chosenSpeed = 0.5 * (minSpeed + maxSpeed);

  if (shotType === 'smash' && rNet !== null) {
    // Authentic badminton power smash: speed-driven (240–380 km/h scaled by biomechanics)
    // with exact elevation bisection to skim tightly over the net and hammer inside court!
    const desiredYAtNet = netTopY + (profile.targetNetClearance ?? 0.09) + clearanceOffset;
    const heightBonus = Math.max(0, Math.min(1, (y0 - 2.05) / 0.85));
    const desiredSmashSpeed = Math.min(
      maxSpeed,
      Math.max(minSpeed, (70 + heightBonus * 26) * powerScale)
    );

    // Bisect elevation angle at fixed high smash speed to achieve exact desiredYAtNet
    let loA = profile.minAngleDeg;
    let hiA = y0 < netTopY + 0.35 ? 24 : profile.maxAngleDeg;
    let bestAngle = -12;
    let bestSpeed = desiredSmashSpeed;
    let bestNetErr = Infinity;

    for (let iter = 0; iter < 12; iter++) {
      const midDeg = 0.5 * (loA + hiA);
      const res = simulatePlanarFlight(y0, desiredSmashSpeed, (midDeg * Math.PI) / 180, rNet);
      const yNet = res.yAtNet ?? y0;
      const err = Math.abs(yNet - desiredYAtNet);
      if (err < bestNetErr) {
        bestNetErr = err;
        bestAngle = midDeg;
      }
      if (yNet < desiredYAtNet) {
        loA = midDeg;
      } else {
        hiA = midDeg;
      }
    }

    // Check if the blistering smash would sail long beyond opponent baseline; if so, cap speed cleanly
    const checkFlight = simulatePlanarFlight(y0, bestSpeed, (bestAngle * Math.PI) / 180, rNet);
    const maxSafeR = rNet + Math.min(6.42, Math.max(Math.abs(targetZ) + 0.6, 5.2));
    if (checkFlight.landR > maxSafeR && clearanceOffset >= -0.02) {
      const { v0 } = bisectSpeedForRange(
        y0,
        maxSafeR,
        (bestAngle * Math.PI) / 180,
        rNet,
        Math.min(minSpeed, 42),
        bestSpeed
      );
      bestSpeed = v0;
    }

    chosenAngleDeg = bestAngle;
    chosenSpeed = bestSpeed;
  } else if (profile.targetNetClearance !== null && rNet !== null) {
    // Nested bisection: solve for (theta, v0) hitting exact targetR AND exact yAtNet!
    const desiredYAtNet = netTopY + profile.targetNetClearance + clearanceOffset;
    let loAngle = profile.minAngleDeg;
    let hiAngle = profile.maxAngleDeg;

    if (shotType === 'net_kill' && y0 < netTopY + 0.35) {
      hiAngle = Math.max(hiAngle, 26);
    }

    let bestScore = Infinity;
    let bestTheta = chosenAngleDeg;
    let bestV = chosenSpeed;

    for (let iter = 0; iter < 11; iter++) {
      const midDeg = 0.5 * (loAngle + hiAngle);
      const midRad = (midDeg * Math.PI) / 180;
      const { v0, evalRes } = bisectSpeedForRange(y0, targetR, midRad, rNet, minSpeed, maxSpeed);

      const yNet = evalRes.yAtNet ?? y0;
      const netErr = yNet - desiredYAtNet;
      const rangeErr = Math.abs(evalRes.landR - targetR);
      const score = Math.abs(netErr) * 3.0 + rangeErr;

      if (score < bestScore) {
        bestScore = score;
        bestTheta = midDeg;
        bestV = v0;
      }

      if (Math.abs(netErr) < 0.015 && rangeErr < 0.05) break;

      if (yNet < desiredYAtNet) {
        loAngle = midDeg;
      } else {
        hiAngle = midDeg;
      }
    }

    chosenAngleDeg = bestTheta;
    chosenSpeed = bestV;
  } else {
    // High-arc shots (clear, lift, serve_high): start at preferred angle, raise if needed for clearance/range
    let angleDeg = profile.preferredAngleDeg;
    if (y0 < 1.5 && shotType === 'clear') {
      angleDeg = Math.min(profile.maxAngleDeg, angleDeg + 6);
    }

    let solved = bisectSpeedForRange(
      y0,
      targetR,
      (angleDeg * Math.PI) / 180,
      rNet,
      minSpeed,
      maxSpeed
    );

    // Ensure high arcs never accidentally graze the net unless deliberately biased negative
    const minReqClearance = Math.max(-0.2, 0.75 + clearanceOffset);
    if (rNet !== null && (solved.evalRes.yAtNet ?? 0) < netTopY + minReqClearance) {
      for (let step = 0; step < 5; step++) {
        angleDeg = Math.min(profile.maxAngleDeg, angleDeg + 4);
        solved = bisectSpeedForRange(
          y0,
          targetR,
          (angleDeg * Math.PI) / 180,
          rNet,
          minSpeed,
          maxSpeed
        );
        if ((solved.evalRes.yAtNet ?? 0) >= netTopY + minReqClearance) break;
      }
    }

    chosenAngleDeg = angleDeg;
    chosenSpeed = solved.v0;
  }

  const thetaRad = (chosenAngleDeg * Math.PI) / 180;
  const vHoriz = chosenSpeed * Math.cos(thetaRad);
  const velocity: Vec3 = {
    x: ux * vHoriz,
    y: chosenSpeed * Math.sin(thetaRad),
    z: uz * vHoriz,
  };

  // Validate with exact 3D predictor
  const pred = predictTrajectory(origin, velocity, {
    dt: SHUTTLE_PHYSICS.PREDICT_DT,
    recordSamples: options?.includeArcSamples !== false,
    sampleStride: 2,
  });

  const trajectorySample =
    options?.includeArcSamples !== false
      ? resampleTrajectorySamples(pred.samples, options?.arcSampleCount ?? 22)
      : [];

  return {
    velocity,
    launchSpeedMps: chosenSpeed,
    launchSpeedKmh: Math.round(chosenSpeed * 3.6),
    elevationDeg: chosenAngleDeg,
    predictedFlightTime: pred.timeToLand,
    netClearance: pred.netClearance,
    maxHeight: pred.maxHeight,
    spinRateRadSec: profile.spinRateRadSec,
    spinRpm: Math.round((profile.spinRateRadSec * 60) / (2 * Math.PI)),
    predictedLanding: { x: pred.landingPoint.x, z: pred.landingPoint.z },
    trajectorySample,
  };
}

/**
 * Infers the textbook-correct BWF grip given shuttle position relative to the right-handed athlete,
 * proximity to net, and intended shot type.
 */
export function inferExpectedGrip(
  shuttlePos: Vec3,
  athletePos: Vec3,
  shotType: ShotType,
  side: AthleteSide = 'player'
): GripType {
  if (shotType === 'serve_short') return 'backhand';
  if (shotType === 'serve_high') return 'forehand';

  // Relative lateral offset in athlete's local right-hand frame (+ = forehand, - = backhand)
  const lateralRel = side === 'player' ? shuttlePos.x - athletePos.x : athletePos.x - shuttlePos.x;
  const distToNet = Math.abs(shuttlePos.z);

  if (shotType === 'net_kill') return 'panhandle';
  if (distToNet < 1.85 && shuttlePos.y >= 1.50 && lateralRel >= -0.18) {
    return 'panhandle';
  }

  if (lateralRel < -0.24) {
    // Deep backhand rear-court overhead transition uses bevel grip (or backhand)
    if (distToNet > 4.25 && shuttlePos.y > 1.68) {
      return 'bevel';
    }
    return 'backhand';
  }

  return 'forehand';
}

/** Checks whether the athlete's current grip satisfies the biomechanical requirement. */
export function checkGripMatch(
  usedGrip: GripType,
  expectedGrip: GripType,
  assistSettings: AssistSettings,
  strictMode = false
): boolean {
  // Wrong frying-pan grip is explicitly a biomechanical fault in all modes
  if (usedGrip === 'wrong_frying_pan') return false;

  if (usedGrip === expectedGrip) return true;

  // Bevel & Backhand are adjacent transition grips in deep backhand zones
  if (expectedGrip === 'bevel' && usedGrip === 'backhand') return true;
  if (expectedGrip === 'backhand' && usedGrip === 'bevel' && !strictMode) return true;

  // Forehand is an acceptable fallback for panhandle in non-strict beginner/standard modes
  if (expectedGrip === 'panhandle' && usedGrip === 'forehand' && !strictMode && assistSettings.assistLevel !== 'pro') {
    return true;
  }

  // Beginner auto-grip assist forgives normal grip switches outside strict grip_lab drills
  if (!strictMode && assistSettings.autoGripAssist && assistSettings.assistLevel === 'beginner') {
    return true;
  }

  return false;
}

/**
 * Recommends the most tactically and biomechanically natural shot for the shuttle's current position.
 */
export function recommendShotForPosition(shuttlePos: Vec3, side: AthleteSide = 'player'): ShotType {
  const distToNet = Math.abs(shuttlePos.z);
  const y = shuttlePos.y;

  if (distToNet < 2.15) {
    if (y >= 1.56) return 'net_kill';
    if (y >= 1.12) return 'net_spin';
    return 'lift';
  }
  if (distToNet < 4.35) {
    if (y >= 2.15) return 'smash';
    if (y >= 1.28) return 'drive';
    return 'lift';
  }
  // Backcourt
  if (y >= 2.35 && side === 'player') return 'smash';
  if (y >= 1.85) return 'clear';
  return 'drop';
}

/** Computes an intelligent target on the opponent's court from shot type + directional aim bias. */
export function resolveShotTarget(
  shotType: ShotType,
  aimBias: CourtPoint,
  attackerSide: AthleteSide,
  serveBoxBounds?: { minX: number; maxX: number; minZ: number; maxZ: number }
): CourtPoint {
  const targetSign = attackerSide === 'player' ? -1 : 1;
  const clampedAimX = Math.max(-1, Math.min(1, aimBias.x));
  const clampedAimZ = Math.max(-1, Math.min(1, aimBias.z));

  if ((shotType === 'serve_short' || shotType === 'serve_high') && serveBoxBounds) {
    const midX = 0.5 * (serveBoxBounds.minX + serveBoxBounds.maxX);
    const halfSpanX = 0.5 * (serveBoxBounds.maxX - serveBoxBounds.minX) - 0.28;
    const x = midX + clampedAimX * Math.max(0.15, halfSpanX);

    if (shotType === 'serve_short') {
      const z = targetSign * (COURT.SHORT_SERVICE_Z + 0.24 + (clampedAimZ + 1) * 0.16);
      return { x, z };
    }
    const z = targetSign * (COURT.HALF_LENGTH - 0.42 + clampedAimZ * 0.22);
    return { x, z };
  }

  // Singles safe lateral bounds (±2.25m keeps shots aggressively near lines without auto-outing)
  const lateralMax = 2.24;
  const x = clampedAimX * lateralMax;

  switch (shotType) {
    case 'clear':
    case 'lift':
    case 'serve_high':
      return { x, z: targetSign * (6.12 - clampedAimZ * 0.42) };
    case 'drop':
      return { x: clampedAimX * 2.12, z: targetSign * (1.35 - clampedAimZ * 0.35) };
    case 'smash':
      return { x: clampedAimX * 2.18, z: targetSign * (3.75 - clampedAimZ * 0.95) };
    case 'drive':
      return { x: clampedAimX * 2.15, z: targetSign * (4.55 - clampedAimZ * 0.75) };
    case 'net_spin':
      return { x: clampedAimX * 1.95, z: targetSign * (0.72 - clampedAimZ * 0.25) };
    case 'net_kill':
      return { x: clampedAimX * 2.05, z: targetSign * (2.55 - clampedAimZ * 0.65) };
    case 'serve_short':
      return { x: clampedAimX * 1.15, z: targetSign * 2.24 };
  }
}

export interface EvaluateShotInput {
  shotType: ShotType;
  athlete: AthleteState;
  shuttlePos: Vec3;
  /** Signed timing error in ms (<0 early, >0 late, 0 optimal) */
  timingOffsetMs: number;
  /** Horizontal distance from athlete torso to shuttle at contact (m) */
  reachDistanceM: number;
  /** Intended target point for landing accuracy scoring */
  intendedTarget: CourtPoint;
  assistSettings: AssistSettings;
  /** Force strict grip check (e.g., in Grip Lab) */
  strictGripCheck?: boolean;
  /** Optional explicit expected grip override (e.g., from quick-draw drill) */
  expectedGripOverride?: GripType;
  /** Optional custom diagnostics generator (wired to curriculum/coachDiagnostics.ts) */
  diagnosticsFn?: (evalDraft: ShotEvaluation) => { feedbackZh: string; correctionZh: string };
}

export interface EvaluatedShotResult {
  evaluation: ShotEvaluation;
  solution: ShotSolution;
}

/**
 * Full biomechanical evaluation + error-coupled ballistic velocity solution.
 * Computes TimingGrade, pronationScore, real shuttle speed, landing accuracy,
 * and actionable Chinese coaching feedback, then solves the physical launch velocity
 * reflecting the player's actual execution quality!
 */
export function evaluateAndSolvePlayerShot(input: EvaluateShotInput): EvaluatedShotResult {
  const {
    shotType,
    athlete,
    shuttlePos,
    timingOffsetMs,
    reachDistanceM,
    intendedTarget,
    assistSettings,
    strictGripCheck = false,
    expectedGripOverride,
  } = input;

  const profile = SHOT_PROFILES[shotType];
  const expectedGrip =
    expectedGripOverride ?? inferExpectedGrip(shuttlePos, athlete.position, shotType, athlete.side);
  const usedGrip = athlete.grip;
  const isFryingPan = usedGrip === 'wrong_frying_pan';
  const gripMatch = checkGripMatch(usedGrip, expectedGrip, assistSettings, strictGripCheck);

  // Assist-scaled timing windows (ms)
  const windowMult =
    assistSettings.assistLevel === 'beginner'
      ? 1.45
      : assistSettings.assistLevel === 'pro'
        ? 0.78
        : 1.0;

  const absTiming = Math.abs(timingOffsetMs);
  let grade: TimingGrade;
  if (absTiming <= 72 * windowMult && reachDistanceM <= 1.35) {
    grade = 'perfect';
  } else if (absTiming <= 145 * windowMult && reachDistanceM <= 1.65) {
    grade = 'great';
  } else if (absTiming <= 240 * windowMult && reachDistanceM <= 1.95) {
    grade = 'good';
  } else if (timingOffsetMs < 0) {
    grade = 'early';
  } else {
    grade = 'late';
  }

  // Contact height score [0..100]
  const [idealMinY, idealMaxY] = profile.idealHeightRange;
  let heightScore = 100;
  if (shuttlePos.y < idealMinY) {
    heightScore = Math.max(20, 100 - (idealMinY - shuttlePos.y) * 95);
  } else if (shuttlePos.y > idealMaxY) {
    heightScore = Math.max(45, 100 - (shuttlePos.y - idealMaxY) * 65);
  }

  // Reach & balance score [0..100] (athlete.balance is on 0..100 scale)
  const reachPenalty = Math.max(0, (reachDistanceM - 0.95) * 42);
  const splitStepBonus = athlete.splitStepBoostRemaining > 0;
  const balanceScore = Math.min(
    100,
    Math.max(25, athlete.balance - reachPenalty + (splitStepBonus ? 15 : 0))
  );

  // Timing score [0..100]
  const timingScore = Math.max(15, 100 - (absTiming / (3.1 * windowMult)));

  // Pronation & finger-snap efficiency [0..100]
  let pronationScore = timingScore * 0.42 + heightScore * 0.36 + balanceScore * 0.22;
  if (isFryingPan) {
    // Textbook biomechanical penalty: frying-pan grip locks forearm pronation (~60% power loss)
    pronationScore = Math.min(34, pronationScore * 0.38);
  } else if (!gripMatch) {
    pronationScore *= 0.68;
  } else if (splitStepBonus) {
    pronationScore = Math.min(100, pronationScore + 8);
  }
  pronationScore = Math.round(Math.max(10, Math.min(100, pronationScore)));

  // Execution quality shapes real physical power, net margin, and scatter!
  let powerScale = 0.72 + (pronationScore / 100) * 0.34;
  if (isFryingPan) powerScale *= 0.62;
  if (grade === 'perfect') powerScale = Math.min(1.08, powerScale + 0.06);
  if (grade === 'early' || grade === 'late') powerScale *= 0.84;

  // Compute physical scatter & net clearance perturbation
  let scatterMag = 0.05;
  let netClearanceOffset = 0;

  if (grade === 'perfect') {
    scatterMag = 0.05;
    netClearanceOffset = 0;
  } else if (grade === 'great') {
    scatterMag = 0.16;
  } else if (grade === 'good') {
    scatterMag = 0.34;
  } else if (grade === 'early') {
    scatterMag = 0.62;
    // Early contact pulls shots slightly long or wide
    netClearanceOffset = shotType === 'drop' || shotType === 'net_spin' ? 0.14 : 0.05;
  } else {
    // Late / stretched contact risks clipping net or popping up short
    scatterMag = 0.68;
    if (shotType === 'smash' || shotType === 'drop' || shotType === 'net_spin') {
      netClearanceOffset = shuttlePos.y < idealMinY - 0.35 ? -0.14 : -0.05;
    }
  }

  if (isFryingPan) {
    scatterMag += 0.48;
    netClearanceOffset -= 0.06;
  } else if (!gripMatch) {
    scatterMag += 0.28;
  }

  // Deterministic-feeling natural spread
  const angleNoise = (Math.random() - 0.5) * Math.PI * 2;
  const depthBias =
    grade === 'early'
      ? (athlete.side === 'player' ? -0.22 : 0.22)
      : grade === 'late'
        ? (athlete.side === 'player' ? 0.28 : -0.28)
        : 0;

  const targetOffset: CourtPoint = {
    x: Math.cos(angleNoise) * scatterMag * 0.75,
    z: Math.sin(angleNoise) * scatterMag * 0.65 + depthBias,
  };

  const solution = solveShotVelocity(shuttlePos, intendedTarget, shotType, {
    powerScale,
    netClearanceOffsetM: netClearanceOffset,
    targetOffset,
    includeArcSamples: true,
    arcSampleCount: 22,
  });

  // Landing accuracy score [0..100]
  const landDist = Math.hypot(
    solution.predictedLanding.x - intendedTarget.x,
    solution.predictedLanding.z - intendedTarget.z
  );
  const landingAccuracy = Math.round(Math.max(0, Math.min(100, 100 - landDist * 34)));

  // Aggregate Shot Score [0..100]
  let score =
    timingScore * 0.34 +
    pronationScore * 0.28 +
    landingAccuracy * 0.22 +
    heightScore * 0.16;
  if (gripMatch && !isFryingPan) score += 4;
  if (splitStepBonus) score += 5;
  if (isFryingPan) score = Math.min(48, score * 0.55);
  score = Math.round(Math.max(0, Math.min(100, score)));

  // Default textbook Chinese feedback (can be enriched by curriculum/coachDiagnostics.ts)
  const { feedbackZh, correctionZh } = buildDefaultChineseFeedback({
    shotType,
    grade,
    usedGrip,
    expectedGrip,
    gripMatch,
    contactHeightM: shuttlePos.y,
    idealMinY,
    pronationScore,
    shuttleSpeedKmh: solution.launchSpeedKmh,
    splitStepBonus,
    timingOffsetMs,
  });

  const evaluation: ShotEvaluation = {
    shotType,
    grade,
    score,
    shuttleSpeedKmh: solution.launchSpeedKmh,
    contactHeightM: Number(shuttlePos.y.toFixed(2)),
    pronationScore,
    gripMatch,
    usedGrip,
    expectedGrip,
    timingOffsetMs: Math.round(timingOffsetMs),
    landingAccuracy,
    splitStepBonus,
    feedbackZh,
    correctionZh,
    timestampMs: Date.now(),
  };

  if (input.diagnosticsFn) {
    const custom = input.diagnosticsFn(evaluation);
    evaluation.feedbackZh = custom.feedbackZh;
    evaluation.correctionZh = custom.correctionZh;
  }

  return { evaluation, solution };
}

function buildDefaultChineseFeedback(params: {
  shotType: ShotType;
  grade: TimingGrade;
  usedGrip: GripType;
  expectedGrip: GripType;
  gripMatch: boolean;
  contactHeightM: number;
  idealMinY: number;
  pronationScore: number;
  shuttleSpeedKmh: number;
  splitStepBonus: boolean;
  timingOffsetMs: number;
}): { feedbackZh: string; correctionZh: string } {
  if (params.usedGrip === 'wrong_frying_pan') {
    return {
      feedbackZh: '苍蝇拍握拍锁死了小臂内旋，发力衰减明显！',
      correctionZh: '立刻转为正手V字握拍：虎口对准斜棱、掌心留空，击球瞬间小臂内旋屈指发力。',
    };
  }

  if (!params.gripMatch) {
    const gripLabel: Record<GripType, string> = {
      forehand: '正手通用握拍',
      backhand: '反手拇指顶宽面握拍',
      panhandle: '网前钳式扑球握拍',
      bevel: '斜拍面过渡握拍',
      wrong_frying_pan: '错误握拍',
    };
    return {
      feedbackZh: `握拍未及时切换！来球更适合${gripLabel[params.expectedGrip]}。`,
      correctionZh: `提前利用非持拍手与手指捻动切换至${gripLabel[params.expectedGrip]}，提升发力效率。`,
    };
  }

  if (params.shotType === 'smash' && params.contactHeightM < params.idealMinY - 0.18) {
    return {
      feedbackZh: `杀球击球点偏低（${params.contactHeightM.toFixed(2)}m），下压角度受限！`,
      correctionZh: '提前并步到位，在右肩前上方最高点架肘鞭打，争取在2.4米以上完成压腕击球。',
    };
  }

  if (params.grade === 'early') {
    return {
      feedbackZh: `挥拍偏早（提前 ${Math.abs(Math.round(params.timingOffsetMs))}ms），球未落入甜区！`,
      correctionZh: '保持架拍蓄力半拍，盯紧球托下落轨迹，待球进入肩前上方再爆发内旋闪腕。',
    };
  }

  if (params.grade === 'late') {
    return {
      feedbackZh: `击球点偏晚（滞后 ${Math.round(params.timingOffsetMs)}ms），被动兜球！`,
      correctionZh: '在对手触球瞬间完成启动步微跳，加快并步与交叉步到位速度，抢高点迎前击球。',
    };
  }

  if (params.grade === 'perfect') {
    const speedTag = params.shotType === 'smash' ? `，球速 ${params.shuttleSpeedKmh} km/h` : '';
    const splitTag = params.splitStepBonus ? '（启动步加成生效）' : '';
    return {
      feedbackZh: `完美鞭打发力！内旋评分 ${params.pronationScore}${speedTag}${splitTag}！`,
      correctionZh: '保持蹬地→转髋→转肩→架肘→内旋闪腕的完整动力链节奏，击球后迅速回中。',
    };
  }

  if (params.grade === 'great') {
    return {
      feedbackZh: `击球质量出色！球速 ${params.shuttleSpeedKmh} km/h，落点精准。`,
      correctionZh: params.splitStepBonus
        ? '步伐衔接流畅，继续保持高位迎前击球！'
        : '尝试在对手触球瞬间轻点空格键做启动步，能进一步提升抢点高度。',
    };
  }

  return {
    feedbackZh: `稳定回球（内旋 ${params.pronationScore}），可进一步抢高点。`,
    correctionZh: '击球瞬间掌心留空、屈指锁腕发力，动作完成后第一时间回位中心点。',
  };
}
