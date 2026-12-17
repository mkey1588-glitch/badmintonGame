/**
 * 4-Tier Intelligent Badminton AI Opponent & Precision Coach Ball Feeder
 *
 * Implements:
 * 1. Authentic 4-tier BWF Match AI (novice -> provincial -> national -> world_tour)
 *    with reaction latency, court positioning, player-recovery exploitation, open-court
 *    targeting, stamina degradation, and realistic unforced error distribution.
 * 2. Tactical Mission AI styles (defensive_clear, net_fighter, baseline_runner,
 *    weak_backhand, heavy_smasher) for Tactics Lab scenarios.
 * 3. Precision Coach Feeder for Grip Lab, Swing Lab, and Footwork Lab drills.
 * 4. Exhibition Rally AI capable of driving either side for live menu background rallies.
 */

import type {
  AIDifficulty,
  AthleteSide,
  AthleteState,
  CourtPoint,
  CourtZone,
  GripType,
  OpponentProfile,
  ShotType,
  TacticalMission,
  Vec3,
} from '../types/game';
import {
  BASE_POSITION,
  COURT,
  getServiceBoxBounds,
  getZoneCoordinate,
} from './courtConstants';
import {
  type InterceptionCandidate,
  type ShuttleSimBody,
  findOptimalInterceptionPoint,
} from './shuttlePhysics';
import {
  type ShotSolution,
  inferExpectedGrip,
  solveShotVelocity,
} from './shotSolver';

export type TacticalOpponentStyle = TacticalMission['opponentStyle'] | 'standard' | 'demo_pro';

export interface AIParams {
  reactionMs: number;
  moveSpeedMps: number;
  errorRate: number;
  smashAggression: number;
  netControl: number;
  backhandWeakness: number;
  staminaDrainRate: number;
}

/** Fallback 4-tier AI parameters (automatically overridden when OpponentProfile is supplied). */
export const DEFAULT_AI_PARAMS: Record<AIDifficulty, AIParams> = {
  novice: {
    reactionMs: 320,
    moveSpeedMps: 3.75,
    errorRate: 0.16,
    smashAggression: 0.18,
    netControl: 0.28,
    backhandWeakness: 0.65,
    staminaDrainRate: 1.25,
  },
  provincial: {
    reactionMs: 220,
    moveSpeedMps: 4.55,
    errorRate: 0.09,
    smashAggression: 0.46,
    netControl: 0.56,
    backhandWeakness: 0.40,
    staminaDrainRate: 1.0,
  },
  national: {
    reactionMs: 145,
    moveSpeedMps: 5.30,
    errorRate: 0.045,
    smashAggression: 0.68,
    netControl: 0.78,
    backhandWeakness: 0.22,
    staminaDrainRate: 0.85,
  },
  world_tour: {
    reactionMs: 88,
    moveSpeedMps: 5.95,
    errorRate: 0.02,
    smashAggression: 0.84,
    netControl: 0.92,
    backhandWeakness: 0.10,
    staminaDrainRate: 0.70,
  },
};

export interface AIShotDecision {
  shotType: ShotType;
  target: CourtPoint;
  solution: ShotSolution;
  grip: GripType;
  jumpSmash: boolean;
  contactPoint: Vec3;
}

export interface AIStepOutput {
  /** Desired floor position for AthleteFootworkController.autoTarget */
  moveTarget: CourtPoint;
  /** Max movement speed for this AI tier */
  maxSpeedMps: number;
  /** Grip the AI prepares for the upcoming ball */
  preferredGrip: GripType;
  /** True roughly 120ms before AI strikes so SimulationController opens player split-step window */
  imminentStrikeCue: boolean;
  /** Non-null on the exact frame the AI executes a strike */
  shotToExecute: AIShotDecision | null;
}

export class AIOpponentController {
  public readonly side: AthleteSide;
  private difficulty: AIDifficulty;
  private params: AIParams;
  private style: TacticalOpponentStyle = 'standard';

  private reactionTimer = 0;
  private hasReactedToCurrentFlight = false;
  private lastTrackedFlightId = -1;
  private cachedInterception: InterceptionCandidate | null = null;
  private cueEmittedForFlight = false;
  private hitCooldown = 0;
  private serveWaitTimer = 0;
  private rallyShotsTaken = 0;

  constructor(
    side: AthleteSide = 'opponent',
    difficulty: AIDifficulty = 'novice',
    profile?: OpponentProfile | null
  ) {
    this.side = side;
    this.difficulty = difficulty;
    this.params = profile ? { ...profile.aiParams } : { ...DEFAULT_AI_PARAMS[difficulty] };
  }

  public configure(
    difficulty: AIDifficulty,
    profile?: OpponentProfile | null,
    style: TacticalOpponentStyle = 'standard'
  ): void {
    this.difficulty = difficulty;
    this.params = profile ? { ...profile.aiParams } : { ...DEFAULT_AI_PARAMS[difficulty] };
    this.style = style;
    this.resetForPoint();
  }

  public setStyle(style: TacticalOpponentStyle): void {
    this.style = style;
  }

  public getMoveSpeed(): number {
    return this.style === 'demo_pro' ? 5.65 : this.params.moveSpeedMps;
  }

  public resetForPoint(): void {
    this.reactionTimer = 0;
    this.hasReactedToCurrentFlight = false;
    this.lastTrackedFlightId = -1;
    this.cachedInterception = null;
    this.cueEmittedForFlight = false;
    this.hitCooldown = 0;
    this.serveWaitTimer = 0.85;
    this.rallyShotsTaken = 0;
  }

  /**
   * Advances AI perception, anticipation, movement targeting, and shot decision.
   */
  public update(
    dt: number,
    flightId: number,
    shuttle: ShuttleSimBody,
    self: AthleteState,
    opponent: AthleteState
  ): AIStepOutput {
    const base = BASE_POSITION[this.side];
    const moveSpeed = this.getMoveSpeed();

    if (this.hitCooldown > 0) {
      this.hitCooldown = Math.max(0, this.hitCooldown - dt);
    }

    const incomingToMe =
      shuttle.isInFlight &&
      !shuttle.hitNetFault &&
      shuttle.lastHitBy !== this.side &&
      (this.side === 'opponent'
        ? shuttle.velocity.z < -0.15 || shuttle.position.z < -0.1
        : shuttle.velocity.z > 0.15 || shuttle.position.z > 0.1);

    if (!incomingToMe) {
      this.hasReactedToCurrentFlight = false;
      this.cachedInterception = null;
      this.cueEmittedForFlight = false;
      // Smoothly recover toward base with subtle shading toward opponent's lateral position
      const shadeX = Math.max(-0.55, Math.min(0.55, opponent.position.x * 0.22));
      return {
        moveTarget: { x: base.x + shadeX, z: base.z },
        maxSpeedMps: moveSpeed * 0.92,
        preferredGrip: 'forehand',
        imminentStrikeCue: false,
        shotToExecute: null,
      };
    }

    // New incoming flight detected -> initialize realistic human reaction delay
    if (flightId !== this.lastTrackedFlightId) {
      this.lastTrackedFlightId = flightId;
      this.hasReactedToCurrentFlight = false;
      this.cueEmittedForFlight = false;
      this.cachedInterception = null;

      const fatigueMult = self.stamina < 45 ? 1.25 : 1.0;
      const baseReactSec =
        this.style === 'demo_pro' ? 0.095 : (this.params.reactionMs / 1000) * fatigueMult;
      const jitter = (Math.random() - 0.5) * 0.04;
      this.reactionTimer = Math.max(0.04, baseReactSec + jitter);
    }

    if (!this.hasReactedToCurrentFlight) {
      this.reactionTimer -= dt;
      if (this.reactionTimer <= 0) {
        this.hasReactedToCurrentFlight = true;
        this.cachedInterception = findOptimalInterceptionPoint(
          shuttle.position,
          shuttle.velocity,
          this.side,
          {
            preferredHeight: 2.22,
            minHeight: 0.45,
            maxHeight: 2.90,
            existingPrediction: shuttle.cachedPrediction,
            elapsedOffsetSec: shuttle.flightTime,
          }
        );
      } else {
        return {
          moveTarget: { x: self.position.x, z: self.position.z },
          maxSpeedMps: moveSpeed,
          preferredGrip: self.grip,
          imminentStrikeCue: false,
          shotToExecute: null,
        };
      }
    }

    const intercept = this.cachedInterception;
    if (!intercept) {
      return {
        moveTarget: { x: base.x, z: base.z },
        maxSpeedMps: moveSpeed,
        preferredGrip: 'forehand',
        imminentStrikeCue: false,
        shotToExecute: null,
      };
    }

    // Stand slightly behind the interception point along Z so overhead swings line up naturally
    const backOffsetZ = this.side === 'opponent' ? -0.22 : 0.22;
    const moveTarget: CourtPoint = {
      x: Math.max(-COURT.ARENA_MAX_X + 0.3, Math.min(COURT.ARENA_MAX_X - 0.3, intercept.position.x)),
      z:
        this.side === 'opponent'
          ? Math.min(-0.62, Math.max(-COURT.ARENA_MAX_Z + 0.4, intercept.position.z + backOffsetZ))
          : Math.max(0.62, Math.min(COURT.ARENA_MAX_Z - 0.4, intercept.position.z + backOffsetZ)),
    };

    const preferredGrip = inferExpectedGrip(
      intercept.position,
      self.position,
      'clear',
      this.side
    );

    // Check if shuttle is now on our side and entering strike window
    const onMyHalf = this.side === 'opponent' ? shuttle.position.z < -0.28 : shuttle.position.z > 0.28;
    const horizDistToShuttle = Math.hypot(
      shuttle.position.x - self.position.x,
      shuttle.position.z - self.position.z
    );
    const timeToIntercept = Math.max(0, intercept.time - shuttle.flightTime);

    // Emit pre-strike split-step cue ~130ms before AI hits (helps player time Space split-step!)
    let imminentStrikeCue = false;
    if (
      !this.cueEmittedForFlight &&
      this.side === 'opponent' &&
      timeToIntercept <= 0.16 &&
      horizDistToShuttle <= 2.35
    ) {
      this.cueEmittedForFlight = true;
      imminentStrikeCue = true;
    }

    // Strike execution check
    const maxReach = this.style === 'demo_pro' ? 1.88 : 1.48 + (moveSpeed - 3.5) * 0.14;
    const verticalPlayable = shuttle.position.y >= 0.34 && shuttle.position.y <= 2.92;
    const timingReady =
      onMyHalf &&
      verticalPlayable &&
      (timeToIntercept <= 0.045 ||
        (shuttle.velocity.y < -0.5 && shuttle.position.y <= Math.max(1.25, intercept.position.y + 0.14)));

    if (this.hitCooldown <= 0 && timingReady && horizDistToShuttle <= maxReach) {
      const decision = this.decideTacticalShot(shuttle, self, opponent, horizDistToShuttle);
      this.hitCooldown = 0.42;
      this.rallyShotsTaken += 1;
      return {
        moveTarget,
        maxSpeedMps: moveSpeed,
        preferredGrip: decision.grip,
        imminentStrikeCue: !this.cueEmittedForFlight && this.side === 'opponent',
        shotToExecute: decision,
      };
    }

    return {
      moveTarget,
      maxSpeedMps: moveSpeed,
      preferredGrip,
      imminentStrikeCue,
      shotToExecute: null,
    };
  }

  /**
   * Steps AI pre-serve hesitation timer and produces a BWF-legal diagonal serve when ready.
   */
  public stepServe(
    dt: number,
    serverScore: number,
    self: AthleteState
  ): AIShotDecision | null {
    this.serveWaitTimer -= dt;
    if (this.serveWaitTimer > 0) return null;

    const receiverSide: AthleteSide = this.side === 'opponent' ? 'player' : 'opponent';
    const box = getServiceBoxBounds(receiverSide, serverScore, false);

    // Higher-tier players mix more deceptive backhand short serves
    const shortServeProb =
      this.style === 'demo_pro'
        ? 0.65
        : this.difficulty === 'novice'
          ? 0.35
          : this.difficulty === 'provincial'
            ? 0.55
            : 0.70;
    const isShort = Math.random() < shortServeProb;
    const shotType: ShotType = isShort ? 'serve_short' : 'serve_high';

    const targetX =
      box.minX + 0.36 + Math.random() * Math.max(0.2, box.maxX - box.minX - 0.72);
    const targetZ = isShort
      ? receiverSide === 'player'
        ? COURT.SHORT_SERVICE_Z + 0.22 + Math.random() * 0.35
        : -(COURT.SHORT_SERVICE_Z + 0.22 + Math.random() * 0.35)
      : receiverSide === 'player'
        ? COURT.HALF_LENGTH - 0.42 - Math.random() * 0.45
        : -(COURT.HALF_LENGTH - 0.42 - Math.random() * 0.45);

    const contactPoint: Vec3 = {
      x: self.position.x + (this.side === 'opponent' ? -0.18 : 0.18),
      y: isShort ? 1.04 : 0.96, // Strictly compliant with BWF 1.15m max serve height
      z: self.position.z + (this.side === 'opponent' ? 0.28 : -0.28),
    };

    const solution = solveShotVelocity(contactPoint, { x: targetX, z: targetZ }, shotType, {
      powerScale: 0.96,
      includeArcSamples: true,
      arcSampleCount: 22,
    });

    this.serveWaitTimer = 0.85;
    return {
      shotType,
      target: { x: targetX, z: targetZ },
      solution,
      grip: isShort ? 'backhand' : 'forehand',
      jumpSmash: false,
      contactPoint,
    };
  }

  /**
   * Core badminton tactical brain: evaluates opponent position, recovery lag,
   * shuttle height, backhand pressure, and tactical style to pick shot + landing spot.
   */
  private decideTacticalShot(
    shuttle: ShuttleSimBody,
    self: AthleteState,
    opponent: AthleteState,
    reachDist: number
  ): AIShotDecision {
    const contactPoint: Vec3 = {
      x: shuttle.position.x,
      y: Math.max(0.42, Math.min(2.90, shuttle.position.y)),
      z: shuttle.position.z,
    };
    const targetSign = this.side === 'opponent' ? 1 : -1;
    const absZ = Math.abs(contactPoint.z);
    const y = contactPoint.y;

    // Opponent's open lateral side (away from where opponent currently stands)
    const openSideX = opponent.position.x >= 0 ? -1 : 1;
    const oppDepth = Math.abs(opponent.position.z);
    const isStretched = reachDist > 1.22;

    // For a right-handed opponent at Z < 0 facing +Z, +X is their backhand side.
    const isBackhandCorner =
      this.side === 'opponent'
        ? contactPoint.x > 0.75 && absZ > 3.6
        : contactPoint.x < -0.75 && absZ > 3.6;

    let shotType: ShotType = 'clear';
    let targetX = openSideX * (1.75 + Math.random() * 0.42);
    let targetZ = targetSign * (5.85 + Math.random() * 0.48);
    let powerScale =
      this.style === 'demo_pro'
        ? 0.96
        : 0.78 +
          (this.difficulty === 'world_tour'
            ? 0.24
            : this.difficulty === 'national'
              ? 0.18
              : this.difficulty === 'provincial'
                ? 0.10
                : 0.02);

    // ---- Specialized Tactical Mission Opponent Styles ----
    if (this.style === 'defensive_clear') {
      if (absZ < 2.2) {
        // Pulled forward by player's drop -> pops a weak midcourt defensive lift (smash setup!)
        shotType = 'lift';
        targetX = (Math.random() - 0.5) * 1.6;
        targetZ = targetSign * (3.65 + Math.random() * 0.65);
        powerScale = 0.85;
      } else {
        // Comfortable backcourt -> sends high clear to backcourt
        shotType = 'clear';
        targetX = (Math.random() - 0.5) * 2.2;
        targetZ = targetSign * (5.65 + Math.random() * 0.55);
      }
    } else if (this.style === 'net_fighter') {
      if (absZ < 2.0 && y < 1.35) {
        // Forced below net tape by player's tight net spin -> forced to lift!
        shotType = 'lift';
        targetX = (Math.random() - 0.5) * 1.9;
        targetZ = targetSign * (4.15 + Math.random() * 0.85);
      } else if (absZ < 2.3) {
        shotType = 'net_spin';
        targetX = openSideX * (1.1 + Math.random() * 0.6);
        targetZ = targetSign * (0.95 + Math.random() * 0.45);
      } else {
        shotType = 'drop';
        targetX = (Math.random() - 0.5) * 2.1;
        targetZ = targetSign * (1.15 + Math.random() * 0.45);
      }
    } else if (this.style === 'baseline_runner') {
      // Keeps steady rally going across four corners unless completely out of position
      if (absZ < 2.1) {
        shotType = 'lift';
        targetX = openSideX * (1.45 + Math.random() * 0.5);
        targetZ = targetSign * (5.45 + Math.random() * 0.65);
      } else if (Math.random() < 0.42) {
        shotType = 'drop';
        targetX = openSideX * (1.35 + Math.random() * 0.55);
        targetZ = targetSign * (1.35 + Math.random() * 0.45);
      } else {
        shotType = 'clear';
        targetX = openSideX * (1.6 + Math.random() * 0.45);
        targetZ = targetSign * (5.75 + Math.random() * 0.5);
      }
    } else if (this.style === 'weak_backhand') {
      if (isBackhandCorner || contactPoint.x > 0.55) {
        // Struggles on backhand side -> gives weak midcourt half-clear ripe for interception/smash!
        shotType = y < 1.4 ? 'lift' : 'drop';
        targetX = (Math.random() - 0.5) * 1.7;
        targetZ = targetSign * (3.25 + Math.random() * 0.75);
        powerScale = 0.82;
      } else {
        shotType = 'clear';
        targetX = openSideX * (1.55 + Math.random() * 0.5);
        targetZ = targetSign * (5.65 + Math.random() * 0.55);
      }
    } else if (this.style === 'heavy_smasher') {
      if (absZ > 2.2 && y >= 1.95) {
        // Launches heavy smashes to train player's defensive counter-attack
        shotType = 'smash';
        targetX = Math.max(-1.8, Math.min(1.8, opponent.position.x + (Math.random() - 0.5) * 1.1));
        targetZ = targetSign * (3.55 + Math.random() * 0.75);
        powerScale = 0.96;
      } else if (absZ < 2.1) {
        shotType = 'lift';
        targetX = (Math.random() - 0.5) * 1.8;
        targetZ = targetSign * (5.2 + Math.random() * 0.6);
      } else {
        shotType = 'drive';
        targetX = openSideX * 1.5;
        targetZ = targetSign * 4.4;
      }
    } else {
      // ---- Standard 4-Tier Match AI & Pro Demo Rally AI ----
      const smashAgg = this.style === 'demo_pro' ? 0.52 : this.params.smashAggression;
      const netCtrl = this.style === 'demo_pro' ? 0.85 : this.params.netControl;

      if (absZ < 2.15) {
        // Forecourt / Net Duel
        if (y >= 1.62 && !isStretched && Math.random() < smashAgg + 0.25) {
          shotType = 'net_kill';
          targetX = openSideX * (1.55 + Math.random() * 0.55);
          targetZ = targetSign * (2.65 + Math.random() * 0.85);
        } else if (y >= 1.05 && Math.random() < netCtrl * 0.68) {
          shotType = 'net_spin';
          targetX =
            Math.random() < 0.65
              ? contactPoint.x * 0.85
              : openSideX * (1.45 + Math.random() * 0.45);
          targetZ = targetSign * (0.72 + Math.random() * 0.42);
        } else {
          shotType = 'lift';
          targetX = openSideX * (1.65 + Math.random() * 0.52);
          targetZ = targetSign * (5.95 + Math.random() * 0.45);
        }
      } else if (absZ < 4.55) {
        // Midcourt
        if (y >= 2.12 && !isStretched && Math.random() < smashAgg + 0.18) {
          shotType = 'smash';
          targetX = openSideX * (1.55 + Math.random() * 0.64);
          targetZ = targetSign * (3.35 + Math.random() * 1.05);
        } else if (y >= 1.32 && Math.random() < 0.55) {
          shotType = 'drive';
          targetX = openSideX * (1.65 + Math.random() * 0.5);
          targetZ = targetSign * (4.45 + Math.random() * 0.85);
        } else if (oppDepth > 4.4 && Math.random() < netCtrl) {
          shotType = 'drop';
          targetX = openSideX * (1.55 + Math.random() * 0.5);
          targetZ = targetSign * (1.25 + Math.random() * 0.45);
        } else {
          shotType = 'lift';
          targetX = openSideX * (1.7 + Math.random() * 0.45);
          targetZ = targetSign * (5.9 + Math.random() * 0.5);
        }
      } else {
        // Backcourt
        const weakBackhandHit = isBackhandCorner && Math.random() < this.params.backhandWeakness;
        if (weakBackhandHit) {
          // Vulnerable shorter clear / float drop under backhand pressure
          shotType = Math.random() < 0.55 ? 'clear' : 'drop';
          targetX = (Math.random() - 0.5) * 2.0;
          targetZ = targetSign * (shotType === 'clear' ? 4.35 : 1.95);
          powerScale *= 0.85;
        } else if (y >= 2.24 && !isStretched && Math.random() < smashAgg * 0.82) {
          shotType = 'smash';
          targetX = openSideX * (1.65 + Math.random() * 0.56);
          targetZ = targetSign * (3.65 + Math.random() * 0.95);
        } else if (oppDepth > 4.25 && Math.random() < 0.48 + netCtrl * 0.25) {
          shotType = 'drop';
          targetX = openSideX * (1.62 + Math.random() * 0.52);
          targetZ = targetSign * (1.22 + Math.random() * 0.52);
        } else if (oppDepth < 2.35) {
          // Player rushed net -> punish with deep punch clear
          shotType = 'clear';
          targetX = openSideX * (1.78 + Math.random() * 0.42);
          targetZ = targetSign * (6.15 + Math.random() * 0.35);
        } else {
          shotType = Math.random() < 0.62 ? 'clear' : 'drop';
          targetX = openSideX * (1.72 + Math.random() * 0.48);
          targetZ =
            shotType === 'clear'
              ? targetSign * (6.0 + Math.random() * 0.42)
              : targetSign * (1.35 + Math.random() * 0.48);
        }
      }
    }

    // Clamp target within singles court margins before error roll
    targetX = Math.max(-2.34, Math.min(2.34, targetX));
    targetZ =
      targetSign > 0
        ? Math.max(0.58, Math.min(6.48, targetZ))
        : Math.min(-0.58, Math.max(-6.48, targetZ));

    // ---- Realistic Unforced Error Roll (disabled in demo_pro & relaxed in scripted tactics) ----
    let netClearanceOffset = 0;
    let targetOffset: CourtPoint = { x: 0, z: 0 };

    if (this.style === 'standard') {
      const fatigueBump = self.stamina < 45 ? 0.04 : 0;
      const stretchBump = isStretched ? 0.05 : 0;
      const effectiveErr = Math.min(0.32, this.params.errorRate + fatigueBump + stretchBump);

      if (Math.random() < effectiveErr) {
        if (Math.random() < 0.42 && (shotType === 'drop' || shotType === 'net_spin' || shotType === 'smash')) {
          // Clip net tape!
          netClearanceOffset = -0.17;
        } else {
          // Marginally wide or long -> sparks authentic Hawk-Eye close calls!
          const overshoot = 0.08 + Math.random() * 0.28;
          if (Math.random() < 0.5) {
            targetX = (targetX >= 0 ? 1 : -1) * (COURT.SINGLES_HALF_WIDTH + overshoot);
          } else {
            targetZ = targetSign * (COURT.HALF_LENGTH + overshoot);
          }
        }
      } else {
        // Subtle natural placement jitter inversely proportional to tier precision
        const spread = this.difficulty === 'novice' ? 0.32 : this.difficulty === 'provincial' ? 0.20 : 0.10;
        targetOffset = {
          x: (Math.random() - 0.5) * spread,
          z: (Math.random() - 0.5) * spread,
        };
      }
    }

    const solution = solveShotVelocity(contactPoint, { x: targetX, z: targetZ }, shotType, {
      powerScale,
      netClearanceOffsetM: netClearanceOffset,
      targetOffset,
      includeArcSamples: true,
      arcSampleCount: 22,
    });

    const grip = inferExpectedGrip(contactPoint, self.position, shotType, this.side);
    const jumpSmash = shotType === 'smash' && y >= 2.25 && !isStretched;

    return {
      shotType,
      target: { x: targetX, z: targetZ },
      solution,
      grip,
      jumpSmash,
      contactPoint,
    };
  }
}

/**
 * Coach Ball Machine / Feeder helper for Swing Lab, Grip Lab, Footwork Lab, and Tactics Lab.
 * Produces clean, repeatable, textbook-accurate incoming feeds with zero erratic variance.
 */
export function buildCoachFeedShot(params: {
  feedFrom?: Vec3;
  targetPoint?: CourtPoint;
  targetZone?: CourtZone;
  shotType?: ShotType;
}): { origin: Vec3; target: CourtPoint; shotType: ShotType; solution: ShotSolution } {
  const shotType: ShotType = params.shotType ?? 'clear';
  const target: CourtPoint = params.targetPoint
    ? { ...params.targetPoint }
    : params.targetZone
      ? (() => {
          const zc = getZoneCoordinate(params.targetZone, 'player');
          return { x: zc.x, z: zc.z };
        })()
      : { x: 0.45, z: 4.5 };

  const origin: Vec3 = params.feedFrom
    ? { ...params.feedFrom }
    : {
        x: Math.max(-1.6, Math.min(1.6, -target.x * 0.35)),
        y: shotType === 'smash' ? 2.45 : shotType === 'net_spin' ? 1.25 : 2.15,
        z: shotType === 'net_spin' || shotType === 'lift' ? -1.45 : -4.4,
      };

  const powerScale =
    shotType === 'smash'
      ? 0.84 // Playable defensive training smash (~245-275 km/h)
      : 0.94;

  const solution = solveShotVelocity(origin, target, shotType, {
    powerScale,
    includeArcSamples: true,
    arcSampleCount: 24,
  });

  return { origin, target, shotType, solution };
}
