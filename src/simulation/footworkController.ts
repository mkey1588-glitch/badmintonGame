/**
 * Footwork Controller — Split-Step (启动步), Chasse, Lunge Kinematics & 5-Stage Kinetic Chain
 *
 * Manages realistic badminton court movement, momentum braking, split-step stretch-shortening
 * burst boosts, lunge IK vectors, base-recovery tracking, stamina/balance dynamics,
 * and procedural swing animation phase progression for both player and opponent athletes.
 */

import type {
  AthleteSide,
  AthleteStance,
  AthleteState,
  BiomechanicsJointId,
  CourtPoint,
  GripType,
  ShotType,
  SoundEvent,
  SwingPhase,
  Vec3,
} from '../types/game';
import { BASE_POSITION, clampAthletePosition } from './courtConstants';

export const FOOTWORK_CONSTANTS = {
  BASE_MAX_SPEED: 5.55,
  BASE_ACCEL: 22.0,
  BASE_BRAKE_DECEL: 28.0,
  SPLIT_STEP_HOP_DURATION: 0.22,
  SPLIT_STEP_BOOST_DURATION: 1.10,
  SPLIT_STEP_ACCEL_MULT: 1.45,
  SPLIT_STEP_SPEED_MULT: 1.18,
  BASE_RECOVERY_RADIUS: 0.72,
  LUNGE_ACTIVATION_DIST: 1.65,
  SQUEAK_COOLDOWN_SEC: 0.42,
} as const;

export interface FootworkMetrics {
  splitStepAttempts: number;
  splitStepSuccesses: number;
  baseRecoveries: number;
  totalMovesTracked: number;
  cumulativePathDistanceM: number;
  optimalPathDistanceM: number;
}

export interface FootworkStepOptions {
  /** Manual directional input [-1..1] */
  moveX: number;
  moveZ: number;
  /** True on rising edge / press of Space split-step */
  splitStepPressed: boolean;
  /** Optional grip switch requested */
  gripSelect?: GripType | null;
  /** Optional world-space assist/AI target point on court floor */
  autoTarget?: CourtPoint | null;
  /** Blend strength for assistive auto-positioning (0 = manual only, 1 = full auto) */
  autoBlend?: number;
  /** Max movement speed override (e.g. from AI tier aiParams.moveSpeedMps) */
  maxSpeedOverride?: number;
  /** Optional live shuttle position for lunge reach & facing orientation */
  shuttlePos?: Vec3 | null;
  /** True when athlete is frozen in pre-serve stance */
  lockInServeStance?: boolean;
  /** Sound callback for sneaker squeaks & split-step thuds */
  onSound?: (event: SoundEvent) => void;
}

export class AthleteFootworkController {
  public readonly side: AthleteSide;
  public state: AthleteState;
  public metrics: FootworkMetrics;

  private splitStepHopTimer = 0;
  private splitStepWindowTimer = 0;
  private swingDuration = 0.46;
  private swingElapsed = 0;
  private squeakCooldown = 0;
  private hasRecoveredToBase = true;
  private lungeHoldTimer = 0;

  constructor(side: AthleteSide) {
    this.side = side;
    this.state = this.createInitialState(side);
    this.metrics = this.createEmptyMetrics();
  }

  private createInitialState(side: AthleteSide): AthleteState {
    const base = BASE_POSITION[side];
    return {
      side,
      position: { x: base.x, y: 0, z: base.z },
      velocity: { x: 0, y: 0, z: 0 },
      facingAngle: side === 'player' ? 0 : Math.PI,
      stance: 'ready',
      grip: 'forehand',
      splitStepWindow: false,
      splitStepTriggered: false,
      splitStepBoostRemaining: 0,
      lungeVector: { x: 0, y: 0, z: 0 },
      swingPhase: 'idle',
      swingType: null,
      swingProgress: 0,
      activeChainJoint: null,
      stamina: 100,
      balance: 100,
      reachTarget: null,
      isRecoveringToBase: false,
    };
  }

  private createEmptyMetrics(): FootworkMetrics {
    return {
      splitStepAttempts: 0,
      splitStepSuccesses: 0,
      baseRecoveries: 0,
      totalMovesTracked: 0,
      cumulativePathDistanceM: 0,
      optimalPathDistanceM: 0,
    };
  }

  /** Hard-resets athlete to base position or a specific starting point. */
  public reset(pos?: CourtPoint, grip: GripType = 'forehand'): void {
    const base = pos ? { x: pos.x, y: 0, z: pos.z } : BASE_POSITION[this.side];
    this.state = this.createInitialState(this.side);
    this.state.position = { ...base };
    this.state.grip = grip;
    this.splitStepHopTimer = 0;
    this.splitStepWindowTimer = 0;
    this.swingElapsed = 0;
    this.squeakCooldown = 0;
    this.hasRecoveredToBase = true;
    this.lungeHoldTimer = 0;
  }

  public resetMetrics(): void {
    this.metrics = this.createEmptyMetrics();
  }

  public getSplitStepHitRate(): number {
    if (this.metrics.splitStepAttempts <= 0) return 1;
    return Math.min(1, this.metrics.splitStepSuccesses / this.metrics.splitStepAttempts);
  }

  public setGrip(grip: GripType): void {
    this.state.grip = grip;
  }

  /**
   * Opens the authentic Split-Step reaction window (typically 100ms before opponent strike
   * through 280ms after strike, or right before a ball machine / 6-point wave feed).
   */
  public openSplitStepWindow(durationSec = 0.44): void {
    this.state.splitStepWindow = true;
    this.state.splitStepTriggered = false;
    this.splitStepWindowTimer = durationSec;
    this.metrics.splitStepAttempts += 1;
  }

  /** Triggers the Split-Step hop-and-load mechanic (Space bar). */
  public triggerSplitStep(onSound?: (event: SoundEvent) => void): boolean {
    if (this.splitStepHopTimer > 0.05) return false;

    this.splitStepHopTimer = FOOTWORK_CONSTANTS.SPLIT_STEP_HOP_DURATION;
    this.state.stance = 'split_step';

    const inWindow = this.state.splitStepWindow && !this.state.splitStepTriggered;
    if (inWindow) {
      this.state.splitStepTriggered = true;
      this.state.splitStepWindow = false;
      this.splitStepWindowTimer = 0;
      this.state.splitStepBoostRemaining = FOOTWORK_CONSTANTS.SPLIT_STEP_BOOST_DURATION;
      this.state.balance = Math.min(100, this.state.balance + 15);
      this.metrics.splitStepSuccesses += 1;
      onSound?.({
        type: 'split_step',
        intensity: 0.9,
        pan: Math.max(-1, Math.min(1, this.state.position.x / 3.05)),
      });
      return true;
    }

    // Proactive manual split-step outside window still provides crisp micro-load responsiveness
    this.state.splitStepBoostRemaining = Math.max(this.state.splitStepBoostRemaining, 0.45);
    this.state.balance = Math.min(100, this.state.balance + 6);
    onSound?.({
      type: 'split_step',
      intensity: 0.55,
      pan: Math.max(-1, Math.min(1, this.state.position.x / 3.05)),
    });
    return false;
  }

  /** Initiates a procedural 5-stage kinetic chain swing animation. */
  public triggerSwing(
    shotType: ShotType,
    reachTarget: Vec3 | null,
    options?: { durationSec?: number; jumpSmash?: boolean; lungeTo?: Vec3 | null }
  ): void {
    const defaultDuration =
      shotType === 'smash' || shotType === 'net_kill'
        ? 0.40
        : shotType === 'drive' || shotType === 'net_spin'
          ? 0.36
          : 0.48;

    this.state.swingType = shotType;
    this.state.swingPhase = 'prep';
    this.state.swingProgress = 0.01;
    this.state.activeChainJoint = 'feet_push';
    this.state.reachTarget = reachTarget ? { ...reachTarget } : null;
    this.swingDuration = options?.durationSec ?? defaultDuration;
    this.swingElapsed = 0;
    this.hasRecoveredToBase = false;

    if (options?.jumpSmash) {
      this.state.stance = 'jumping';
    }

    // Compute lunge displacement if stretching into a front/wide contact
    const targetForLunge = options?.lungeTo ?? reachTarget;
    if (targetForLunge) {
      const dx = targetForLunge.x - this.state.position.x;
      const dz = targetForLunge.z - this.state.position.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 0.52) {
        const clamped = Math.min(1.0, (dist - 0.3) / 1.15);
        this.state.lungeVector = {
          x: (dx / dist) * clamped,
          y: Math.max(-0.45, Math.min(0.25, (targetForLunge.y - 1.35) * 0.3)),
          z: (dz / dist) * clamped,
        };
        this.lungeHoldTimer = 0.28;
        if (!options?.jumpSmash) {
          this.state.stance = 'lunging';
        }
      }
    }

    // Stamina cost scaled by shot intensity
    const staminaCost =
      shotType === 'smash' ? 2.4 : shotType === 'clear' || shotType === 'lift' ? 1.5 : 0.9;
    this.state.stamina = Math.max(15, this.state.stamina - staminaCost);
  }

  /**
   * Explicitly sets swing progress for Swing Lab slow-motion Ghost Coach demonstration.
   */
  public setDemoSwingState(
    shotType: ShotType,
    progress01: number,
    focusPhase: BiomechanicsJointId | null = null
  ): void {
    const p = Math.max(0, Math.min(1, progress01));
    this.state.swingType = shotType;
    this.state.swingProgress = p;
    const mapped = mapProgressToKineticPhase(p);
    this.state.swingPhase = mapped.swingPhase;
    this.state.activeChainJoint = focusPhase ?? mapped.joint;
    this.state.stance = shotType === 'smash' && p > 0.32 && p < 0.72 ? 'jumping' : 'ready';
    this.state.position.y =
      this.state.stance === 'jumping' ? Math.sin(((p - 0.32) / 0.4) * Math.PI) * 0.42 : 0;
  }

  /**
   * Advances movement, split-step timers, lunge IK, stamina/balance, and swing progression by `dt`.
   */
  public step(dt: number, opts: FootworkStepOptions): void {
    if (dt <= 0) return;

    if (opts.gripSelect) {
      this.state.grip = opts.gripSelect;
    }

    if (this.squeakCooldown > 0) {
      this.squeakCooldown = Math.max(0, this.squeakCooldown - dt);
    }

    // 1. Update split-step window & boost timers
    if (this.splitStepWindowTimer > 0) {
      this.splitStepWindowTimer -= dt;
      if (this.splitStepWindowTimer <= 0) {
        this.splitStepWindowTimer = 0;
        this.state.splitStepWindow = false;
      }
    }

    if (this.state.splitStepBoostRemaining > 0) {
      this.state.splitStepBoostRemaining = Math.max(0, this.state.splitStepBoostRemaining - dt);
    }

    if (opts.splitStepPressed && !opts.lockInServeStance) {
      this.triggerSplitStep(opts.onSound);
    }

    if (this.splitStepHopTimer > 0) {
      this.splitStepHopTimer = Math.max(0, this.splitStepHopTimer - dt);
    }

    // 2. Determine desired locomotion direction (manual input ALWAYS takes priority over auto assist)
    const manualMag = Math.hypot(opts.moveX, opts.moveZ);
    let desiredDirX = 0;
    let desiredDirZ = 0;
    let desiredThrottle = 0;

    if (!opts.lockInServeStance) {
      if (manualMag > 0.08) {
        const clampedMag = Math.min(1, manualMag);
        desiredDirX = (opts.moveX / manualMag) * clampedMag;
        desiredDirZ = (opts.moveZ / manualMag) * clampedMag;
        desiredThrottle = clampedMag;
      } else if (opts.autoTarget && (opts.autoBlend ?? 0) > 0.01) {
        const dx = opts.autoTarget.x - this.state.position.x;
        const dz = opts.autoTarget.z - this.state.position.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 0.14) {
          const arrivalScale = Math.min(1, dist / 0.75);
          desiredDirX = (dx / dist) * arrivalScale * (opts.autoBlend ?? 1);
          desiredDirZ = (dz / dist) * arrivalScale * (opts.autoBlend ?? 1);
          desiredThrottle = Math.hypot(desiredDirX, desiredDirZ);
        }
      }
    }

    // 3. Apply realistic acceleration / braking + split-step burst physics
    const staminaFactor = 0.80 + (this.state.stamina / 100) * 0.20;
    const boostActive = this.state.splitStepBoostRemaining > 0;
    const baseMaxSpeed = opts.maxSpeedOverride ?? FOOTWORK_CONSTANTS.BASE_MAX_SPEED;
    const maxSpeed =
      baseMaxSpeed *
      staminaFactor *
      (boostActive ? FOOTWORK_CONSTANTS.SPLIT_STEP_SPEED_MULT : 1.0);
    const accelRate =
      FOOTWORK_CONSTANTS.BASE_ACCEL *
      (boostActive ? FOOTWORK_CONSTANTS.SPLIT_STEP_ACCEL_MULT : 1.0);

    const targetVx = desiredDirX * maxSpeed;
    const targetVz = desiredDirZ * maxSpeed;

    const curSpeed = Math.hypot(this.state.velocity.x, this.state.velocity.z);
    const isBrakingOrReversing =
      curSpeed > 1.8 &&
      (desiredThrottle < 0.1 ||
        this.state.velocity.x * desiredDirX + this.state.velocity.z * desiredDirZ < -0.25);

    // Emit crisp PVC court sneaker squeak on hard direction change or corner brake
    if (isBrakingOrReversing && curSpeed > 2.65 && this.squeakCooldown <= 0) {
      this.squeakCooldown = FOOTWORK_CONSTANTS.SQUEAK_COOLDOWN_SEC;
      opts.onSound?.({
        type: 'sneaker_squeak',
        intensity: Math.min(1, curSpeed / 5.5),
        pan: Math.max(-1, Math.min(1, this.state.position.x / 3.05)),
      });
    }

    // During the brief 0.22s split-step hop-load, slightly damp lateral drift to load ankles
    const effectiveRate =
      this.splitStepHopTimer > 0
        ? FOOTWORK_CONSTANTS.BASE_BRAKE_DECEL * 0.85
        : isBrakingOrReversing
          ? FOOTWORK_CONSTANTS.BASE_BRAKE_DECEL
          : accelRate;

    const dvx = targetVx - this.state.velocity.x;
    const dvz = targetVz - this.state.velocity.z;
    const dvMag = Math.hypot(dvx, dvz);
    const maxDelta = effectiveRate * dt;

    if (dvMag <= maxDelta) {
      this.state.velocity.x = targetVx;
      this.state.velocity.z = targetVz;
    } else if (dvMag > 1e-6) {
      this.state.velocity.x += (dvx / dvMag) * maxDelta;
      this.state.velocity.z += (dvz / dvMag) * maxDelta;
    }

    // Integrate floor position & clamp to legal half-court + apron
    const prevX = this.state.position.x;
    const prevZ = this.state.position.z;
    const nextPos = clampAthletePosition(
      prevX + this.state.velocity.x * dt,
      prevZ + this.state.velocity.z * dt,
      this.side
    );
    const stepDist = Math.hypot(nextPos.x - prevX, nextPos.z - prevZ);
    this.metrics.cumulativePathDistanceM += stepDist;

    this.state.position.x = nextPos.x;
    this.state.position.z = nextPos.z;

    // 4. Vertical motion (split-step micro-hop or jump-smash arc)
    if (this.state.stance === 'jumping' && this.state.swingPhase !== 'idle') {
      const p = this.state.swingProgress;
      const jumpWindow = p > 0.18 && p < 0.78 ? Math.sin(((p - 0.18) / 0.6) * Math.PI) : 0;
      this.state.position.y = Math.max(0, jumpWindow * 0.44);
    } else if (this.splitStepHopTimer > 0) {
      const hopU = 1 - this.splitStepHopTimer / FOOTWORK_CONSTANTS.SPLIT_STEP_HOP_DURATION;
      this.state.position.y = Math.sin(hopU * Math.PI) * 0.11;
    } else {
      this.state.position.y = 0;
    }

    // 5. Base recovery & balance / stamina dynamics
    const base = BASE_POSITION[this.side];
    const distToBase = Math.hypot(
      this.state.position.x - base.x,
      this.state.position.z - base.z
    );
    const movingTowardBase =
      (base.x - this.state.position.x) * this.state.velocity.x +
        (base.z - this.state.position.z) * this.state.velocity.z >
      0.35;

    this.state.isRecoveringToBase =
      !this.hasRecoveredToBase && distToBase > FOOTWORK_CONSTANTS.BASE_RECOVERY_RADIUS && movingTowardBase;

    if (!this.hasRecoveredToBase && distToBase <= FOOTWORK_CONSTANTS.BASE_RECOVERY_RADIUS) {
      this.hasRecoveredToBase = true;
      this.metrics.baseRecoveries += 1;
    }

    const newSpeed = Math.hypot(this.state.velocity.x, this.state.velocity.z);
    if (newSpeed > 3.2) {
      this.state.stamina = Math.max(12, this.state.stamina - (newSpeed - 2.6) * 0.85 * dt);
      this.state.balance = Math.max(45, this.state.balance - 14 * dt);
    } else {
      this.state.stamina = Math.min(100, this.state.stamina + 4.2 * dt);
      const balanceRecover = boostActive ? 68 : 42;
      this.state.balance = Math.min(100, this.state.balance + balanceRecover * dt);
    }

    // 6. Update lunge IK vector decay / proactive stretch
    if (this.lungeHoldTimer > 0) {
      this.lungeHoldTimer = Math.max(0, this.lungeHoldTimer - dt);
    } else {
      const decay = Math.exp(-8.5 * dt);
      this.state.lungeVector.x *= decay;
      this.state.lungeVector.y *= decay;
      this.state.lungeVector.z *= decay;
      if (Math.hypot(this.state.lungeVector.x, this.state.lungeVector.z) < 0.02) {
        this.state.lungeVector.x = 0;
        this.state.lungeVector.y = 0;
        this.state.lungeVector.z = 0;
      }
    }

    // 7. Update kinetic-chain swing progression
    if (this.state.swingPhase !== 'idle') {
      this.swingElapsed += dt;
      const p = Math.min(1, this.swingElapsed / Math.max(0.12, this.swingDuration));
      this.state.swingProgress = p;
      const mapped = mapProgressToKineticPhase(p);
      this.state.swingPhase = mapped.swingPhase;
      this.state.activeChainJoint = mapped.joint;

      if (p >= 1) {
        this.state.swingPhase = 'idle';
        this.state.swingType = null;
        this.state.swingProgress = 0;
        this.state.activeChainJoint = null;
        this.state.reachTarget = null;
        this.state.position.y = 0;
      }
    }

    // 8. Determine stance
    if (opts.lockInServeStance) {
      this.state.stance = 'serving';
    } else if (this.state.stance === 'jumping' && this.state.swingPhase !== 'idle') {
      this.state.stance = 'jumping';
    } else if (this.splitStepHopTimer > 0) {
      this.state.stance = 'split_step';
    } else if (this.lungeHoldTimer > 0) {
      this.state.stance = 'lunging';
    } else if (this.state.isRecoveringToBase && newSpeed > 0.6) {
      this.state.stance = 'recovering';
    } else if (newSpeed > 0.45) {
      this.state.stance = 'moving';
    } else {
      this.state.stance = 'ready';
    }

    // 9. Smooth facing angle (always oriented predominantly toward net, slightly angled into motion/coil)
    const baseFacing = this.side === 'player' ? 0 : Math.PI;
    let targetFacing = baseFacing;
    if (opts.shuttlePos && this.state.swingPhase !== 'idle') {
      const sideBias = (opts.shuttlePos.x - this.state.position.x) * (this.side === 'player' ? -0.18 : 0.18);
      targetFacing = baseFacing + Math.max(-0.48, Math.min(0.48, sideBias));
    } else if (newSpeed > 0.6) {
      const lateralTilt = (this.state.velocity.x / Math.max(1, maxSpeed)) * (this.side === 'player' ? -0.28 : 0.28);
      targetFacing = baseFacing + lateralTilt;
    }

    const angleDiff = wrapAngle(targetFacing - this.state.facingAngle);
    this.state.facingAngle = wrapAngle(this.state.facingAngle + angleDiff * (1 - Math.exp(-12 * dt)));
  }

  /** Returns a clean cloned snapshot for SimulationFrameState. */
  public getSnapshot(): AthleteState {
    return {
      ...this.state,
      position: { ...this.state.position },
      velocity: { ...this.state.velocity },
      lungeVector: { ...this.state.lungeVector },
      reachTarget: this.state.reachTarget ? { ...this.state.reachTarget } : null,
    };
  }
}

/**
 * Maps normalized swingProgress [0..1] onto the 5-stage badminton kinetic chain:
 *   1. feet_push (蹬地转脚)       0.00 .. 0.16
 *   2. hip_turn (转髋领带)        0.16 .. 0.32
 *   3. shoulder_turn (转肩倒拍)   0.32 .. 0.48
 *   4. elbow_lead (架肘领拍)      0.48 .. 0.60
 *   5. forearm_pronation (内旋闪腕) 0.60 .. 0.84
 */
export function mapProgressToKineticPhase(progress01: number): {
  swingPhase: SwingPhase;
  joint: BiomechanicsJointId | null;
} {
  if (progress01 < 0.16) {
    return { swingPhase: 'prep', joint: 'feet_push' };
  }
  if (progress01 < 0.32) {
    return { swingPhase: 'backswing', joint: 'hip_turn' };
  }
  if (progress01 < 0.48) {
    return { swingPhase: 'acceleration', joint: 'shoulder_turn' };
  }
  if (progress01 < 0.60) {
    return { swingPhase: 'acceleration', joint: 'elbow_lead' };
  }
  if (progress01 < 0.72) {
    return { swingPhase: 'impact', joint: 'forearm_pronation' };
  }
  if (progress01 < 0.88) {
    return { swingPhase: 'follow_through', joint: 'forearm_pronation' };
  }
  return { swingPhase: 'recovery', joint: null };
}

function wrapAngle(rad: number): number {
  let a = rad;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}
