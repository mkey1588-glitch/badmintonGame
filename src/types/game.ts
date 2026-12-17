/**
 * 羽神学院 3D (ShuttleMaster 3D) — Core Shared Type Contract
 *
 * WORLD COORDINATE SYSTEM (Right-handed Y-up, SI units in meters):
 * - Origin (0, 0, 0): Exact center of the badminton court floor directly beneath the net.
 * - X axis (Court Width):
 *     - Doubles sidelines:  [-3.05 .. +3.05] m  (total width 6.10 m)
 *     - Singles sidelines:  [-2.59 .. +2.59] m  (total width 5.18 m)
 *     - +X is the near player's right (forehand side for right-handed player).
 *     - -X is the near player's left  (backhand side for right-handed player).
 * - Y axis (Height / Elevation):
 *     - Floor plane:        Y = 0.000 m
 *     - Net top at center:  Y = 1.524 m (mesh bottom = 0.764 m, mesh height = 0.760 m)
 *     - Net top at posts:   Y = 1.550 m (posts located at X = ±3.05, Z = 0)
 *     - BWF max serve hit:  Y <= 1.150 m
 * - Z axis (Court Length):
 *     - Court bounds:       [-6.70 .. +6.70] m  (total length 13.40 m)
 *     - Far opponent half:  Z ∈ [-6.70, 0)      (opponent baseline at Z = -6.70)
 *     - Near player half:   Z ∈ (0, +6.70]      (player baseline at Z = +6.70)
 *     - Short service lines:        Z = ±1.98 m
 *     - Doubles long service lines: Z = ±5.94 m
 *     - Center service line:        X = 0 for |Z| ∈ [1.98, 6.70]
 *     - Canonical base positions:   Player (0, 0, +3.35), Opponent (0, 0, -3.35)
 */

// ============================================================================
// 1. Core Mode, Technique & Classification Unions
// ============================================================================

export type GameMode =
  | 'menu'
  | 'academy'
  | 'grip_lab'
  | 'swing_lab'
  | 'footwork_lab'
  | 'tactics_lab'
  | 'match';

export type GripType =
  | 'forehand'
  | 'backhand'
  | 'panhandle'
  | 'bevel'
  | 'wrong_frying_pan';

export type ShotType =
  | 'clear'
  | 'drop'
  | 'smash'
  | 'drive'
  | 'net_spin'
  | 'lift'
  | 'net_kill'
  | 'serve_short'
  | 'serve_high';

export type CourtZone =
  | 'front_left'
  | 'front_right'
  | 'mid_left'
  | 'mid_right'
  | 'back_left'
  | 'back_right'
  | 'center';

export type CameraPreset =
  | 'broadcast'
  | 'pro_chase'
  | 'tactical_top'
  | 'action_closeup'
  | 'grip_inspect';

export type TimingGrade =
  | 'perfect'
  | 'great'
  | 'good'
  | 'early'
  | 'late'
  | 'miss';

export type AIDifficulty =
  | 'novice'
  | 'provincial'
  | 'national'
  | 'world_tour';

export type CurriculumModuleId =
  | 'grip'
  | 'swing'
  | 'footwork'
  | 'tactics'
  | 'match';

export type AthleteSide = 'player' | 'opponent';

export type AthleteStance =
  | 'ready'
  | 'split_step'
  | 'moving'
  | 'lunging'
  | 'jumping'
  | 'recovering'
  | 'serving';

export type SwingPhase =
  | 'idle'
  | 'prep'
  | 'backswing'
  | 'acceleration'
  | 'impact'
  | 'follow_through'
  | 'recovery';

export type BiomechanicsJointId =
  | 'feet_push'
  | 'hip_turn'
  | 'shoulder_turn'
  | 'elbow_lead'
  | 'forearm_pronation';

export type AssistLevel = 'beginner' | 'standard' | 'pro';

export type MatchPointTarget = 5 | 11 | 21;

export type ServeSide = 'right_even' | 'left_odd';

export type SoundEventType =
  | 'hit_smash'
  | 'hit_clear'
  | 'hit_drop'
  | 'hit_drive'
  | 'hit_net'
  | 'hit_serve'
  | 'whoosh'
  | 'floor_bounce'
  | 'net_cord'
  | 'sneaker_squeak'
  | 'split_step'
  | 'crowd_cheer'
  | 'crowd_gasp'
  | 'whistle'
  | 'point_win'
  | 'point_lose'
  | 'perfect_chime'
  | 'ui_click'
  | 'countdown_tick';

// ============================================================================
// 2. Geometry & Math Primitives
// ============================================================================

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

/** 2D position on the court floor plane (meters). */
export interface CourtPoint {
  x: number;
  z: number;
}

/** Axis-aligned rectangle on the court floor plane (meters). */
export interface CourtBox {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

// ============================================================================
// 3. Curriculum & Sports Pedagogy Types
// ============================================================================

/** Octagonal badminton handle bevel indices 1..8 (BWF standard). */
export type HandleBevelNumber = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;

export interface HandleBevelSpec {
  bevel: HandleBevelNumber;
  nameZh: string;
  nameEn: string;
  roleZh: string;
  /** Surface normal angle around handle axis in degrees (0 = top narrow bevel 1). */
  angleDeg: number;
  isWideFace: boolean;
  highlightColor?: string;
}

export interface FingerPlacementSpec {
  finger: 'thumb' | 'index' | 'middle' | 'ring' | 'pinky' | 'web_v';
  labelZh: string;
  targetBevel: HandleBevelNumber;
  pressureLevel: 'lock' | 'anchor' | 'light' | 'relaxed';
  noteZh: string;
  /** Position along grip from butt cap (0) to cone (1). */
  positionRatio: number;
}

export interface GripMistakeSpec {
  id: string;
  titleZh: string;
  symptomZh: string;
  biomechHazardZh: string;
  fixZh: string;
  powerLossPct?: number;
}

export interface GripSpec {
  id: GripType;
  nameZh: string;
  nameEn: string;
  subtitleZh: string;
  isErrorDemo?: boolean;
  /** Description of where the thumb-index "V" (虎口) aligns. */
  vWebBevel: string;
  thumbBevel: HandleBevelNumber;
  indexBevel: HandleBevelNumber;
  palmGapRequired: boolean;
  /** 0.0 = bottom of handle (power), 1.0 = high choke-up near cone (net kill). */
  gripLengthRatio: number;
  /** Racket face rotation relative to neutral forearm plane (degrees). */
  racketFaceAngleDeg: number;
  bevels: HandleBevelSpec[];
  fingerPlacements: FingerPlacementSpec[];
  pressureZonesZh: string[];
  useCasesZh: string[];
  recommendedShots: ShotType[];
  keyCueZh: string;
  commonMistakes: GripMistakeSpec[];
}

export interface GripQuickDrawPrompt {
  id: string;
  incomingZone: CourtZone;
  incomingShot: ShotType;
  requiredGrip: GripType;
  windowSec: number;
  promptZh: string;
  tipZh: string;
}

/** Five-stage kinetic chain whip mechanics (蹬地→转髋→转肩→架肘→内旋闪腕). */
export interface BiomechanicsPhase {
  order: 1 | 2 | 3 | 4 | 5;
  id: BiomechanicsJointId;
  nameZh: string;
  nameEn: string;
  /** Normalized phase start within swingProgress [0..1]. */
  normalizedStart: number;
  /** Normalized phase end within swingProgress [0..1]. */
  normalizedEnd: number;
  bodyPartZh: string;
  cueZh: string;
  mechanicsDetailZh: string;
  commonErrorZh: string;
  accentColor: string;
}

export interface ShotSpec {
  shotType: ShotType;
  nameZh: string;
  nameEn: string;
  category: 'overhead' | 'midcourt' | 'net' | 'serve';
  requiredGrip: GripType;
  idealContactHeightM: [number, number];
  /** Ideal horizontal offset in front of torso along -Z (meters). */
  idealContactOffsetZ: number;
  racketFaceAngleDeg: number;
  speedRangeKmh: [number, number];
  targetBox: CourtBox;
  targetZone: CourtZone;
  swingArcDescZh: string;
  keyCueZh: string;
  commonMistakesZh: string[];
  correctionDrillZh: string;
}

export interface DrillTarget {
  id: string;
  labelZh?: string;
  zone: CourtZone;
  position: CourtPoint;
  radiusM: number;
  requiredShot?: ShotType;
  requiredGrip?: GripType;
  feedFrom?: Vec3;
  feedShotType?: ShotType;
  feedDelaySec?: number;
  splitStepCueTimeSec?: number;
  color?: string;
}

export interface FootworkPatternStep {
  stepIndex: number;
  targetZone: CourtZone;
  targetPoint: CourtPoint;
  techniqueZh: string;
  footworkCueZh: string;
  splitStepOffsetSec: number;
  tempoSec: number;
  expectedShot?: ShotType;
}

export interface FootworkDrillSpec {
  id: string;
  lessonId: string;
  nameZh: string;
  descriptionZh: string;
  patternType:
    | 'split_step'
    | 'front_net'
    | 'side_defense'
    | 'rear_forehand'
    | 'rear_backhand'
    | 'six_point_star';
  baseTempoSec: number;
  totalReps: number;
  requireSplitStep: boolean;
  requireBaseRecovery: boolean;
  steps: FootworkPatternStep[];
}

export interface LessonStep {
  id: string;
  titleZh: string;
  instructionZh: string;
  coachCueZh: string;
  cameraPreset?: CameraPreset;
  highlightGrip?: GripType;
  highlightPhase?: BiomechanicsJointId;
  targetShot?: ShotType;
  demoSlowMo?: number;
  interactiveGoalZh?: string;
  requiredReps?: number;
}

export interface PlayerMasteryStats {
  grip: number;
  swing: number;
  footwork: number;
  tactics: number;
  netPlay: number;
  power: number;
}

export interface LessonSpec {
  id: string;
  moduleId: CurriculumModuleId;
  order: number;
  titleZh: string;
  subtitleZh: string;
  difficulty: 1 | 2 | 3 | 4 | 5;
  estimatedMinutes: number;
  mode: GameMode;
  summaryZh: string;
  textbookRefZh: string;
  objectivesZh: string[];
  steps: LessonStep[];
  drillTargets?: DrillTarget[];
  recommendedGrip?: GripType;
  featuredShot?: ShotType;
  footworkDrillId?: string;
  tacticalMissionId?: string;
  starThresholds: {
    oneStar: number;
    twoStar: number;
    threeStar: number;
  };
  masteryRewards: Partial<PlayerMasteryStats>;
}

export interface TacticalStepCondition {
  stepIndex: number;
  titleZh: string;
  instructionZh: string;
  expectedShots: ShotType[];
  targetZones: CourtZone[];
  targetBox?: CourtBox;
  opponentForcedZone?: CourtZone;
  hintZh: string;
}

export interface TacticalArrow {
  id: string;
  from: CourtPoint;
  to: CourtPoint;
  color: string;
  labelZh?: string;
  dashed?: boolean;
  arcHeightM?: number;
}

export interface TacticalZoneOverlay {
  id: string;
  kind: 'target_open' | 'danger_zone' | 'opponent_weakness' | 'pressure_corridor';
  zone: CourtZone;
  box: CourtBox;
  color: string;
  opacity: number;
  labelZh: string;
  active: boolean;
  arrows?: TacticalArrow[];
}

export interface TacticalMission {
  id: string;
  order: number;
  code:
    | 'clear_drop_smash'
    | 'net_dominance'
    | 'four_corner_reverse'
    | 'backhand_pressure'
    | 'defensive_counter';
  titleZh: string;
  subtitleZh: string;
  difficulty: 1 | 2 | 3 | 4 | 5;
  briefingZh: string;
  tacticalPrincipleZh: string;
  steps: TacticalStepCondition[];
  initialFeed: {
    shotType: ShotType;
    targetPoint: CourtPoint;
    opponentStart: CourtPoint;
    playerStart: CourtPoint;
  };
  opponentStyle:
    | 'defensive_clear'
    | 'net_fighter'
    | 'baseline_runner'
    | 'weak_backhand'
    | 'heavy_smasher';
  aiDifficulty: AIDifficulty;
  targetCompletions: number;
  overlays: TacticalZoneOverlay[];
  postInsightZh: string;
  starThresholds: {
    oneStar: number;
    twoStar: number;
    threeStar: number;
  };
}

export interface OpponentProfile {
  id: string;
  difficulty: AIDifficulty;
  tier: 1 | 2 | 3 | 4;
  nameZh: string;
  titleZh: string;
  clubOrRankZh: string;
  avatarColor: string;
  jerseyColor: string;
  accentColor: string;
  playStyleZh: string;
  strengthsZh: string[];
  weaknessZh: string;
  scoutingTipZh: string;
  stats: {
    speed: number;
    power: number;
    precision: number;
    deception: number;
    defense: number;
    stamina: number;
  };
  aiParams: {
    reactionMs: number;
    moveSpeedMps: number;
    errorRate: number;
    smashAggression: number;
    netControl: number;
    backhandWeakness: number;
    staminaDrainRate: number;
  };
}

export interface CoachTip {
  id: string;
  severity: 'info' | 'praise' | 'warning' | 'correction';
  category: CurriculumModuleId;
  titleZh: string;
  messageZh: string;
  correctionZh?: string;
  timestampMs: number;
}

// ============================================================================
// 4. Simulation & Real-Time Frame State Types
// ============================================================================

export interface ShuttleState {
  position: Vec3;
  velocity: Vec3;
  /** Unit vector along which the cork nose points. */
  orientation: Vec3;
  speedKmh: number;
  spinRpm: number;
  inFlight: boolean;
  lastHitBy: AthleteSide | 'machine' | null;
  lastShotType: ShotType | null;
  predictedLanding: CourtPoint | null;
  timeToLandingSec: number;
  /** Sampled future flight arc for rendering ghost trajectories. */
  trajectorySample: Vec3[];
  /** Recent historical positions for velocity ribbon / smash trail. */
  trail: Vec3[];
  netCordTouched: boolean;
  isOutOfBounds: boolean;
}

export interface AthleteState {
  side: AthleteSide;
  position: Vec3;
  velocity: Vec3;
  /** Radians around Y axis (0 faces -Z toward net for player; PI faces +Z for opponent). */
  facingAngle: number;
  stance: AthleteStance;
  grip: GripType;
  /** True when the split-step cue window is active. */
  splitStepWindow: boolean;
  /** True if the athlete successfully triggered split-step for the current rally beat. */
  splitStepTriggered: boolean;
  /** Remaining duration of split-step burst acceleration (seconds). */
  splitStepBoostRemaining: number;
  /** Lunge displacement/lean direction for procedural IK rig. */
  lungeVector: Vec3;
  swingPhase: SwingPhase;
  swingType: ShotType | null;
  /** Normalized swing animation progress [0..1]. */
  swingProgress: number;
  /** Active kinetic-chain segment for 3D glow / slow-mo visualization. */
  activeChainJoint: BiomechanicsJointId | null;
  stamina: number;
  balance: number;
  /** Optional world-space racket impact point for IK arm alignment. */
  reachTarget: Vec3 | null;
  isRecoveringToBase: boolean;
}

export interface ShotEvaluation {
  shotType: ShotType;
  grade: TimingGrade;
  /** Aggregate quality score [0..100]. */
  score: number;
  shuttleSpeedKmh: number;
  contactHeightM: number;
  /** Forearm pronation & finger snap efficiency [0..100]. */
  pronationScore: number;
  gripMatch: boolean;
  usedGrip: GripType;
  expectedGrip: GripType;
  /** Contact timing delta in ms (< 0 early, > 0 late, 0 optimal). */
  timingOffsetMs: number;
  /** Distance-based landing precision [0..100]. */
  landingAccuracy: number;
  splitStepBonus: boolean;
  feedbackZh: string;
  correctionZh: string;
  timestampMs: number;
}

export interface CourtMarker {
  id: string;
  kind:
    | 'footwork_node'
    | 'landing_target'
    | 'base_point'
    | 'split_step_ring'
    | 'shuttle_drop_ring';
  position: CourtPoint;
  radiusM: number;
  color: string;
  labelZh?: string;
  active: boolean;
  pulsePhase?: number;
  completed?: boolean;
  zone?: CourtZone;
}

export interface HawkEyeData {
  id: string;
  call: 'IN' | 'OUT';
  /** Signed margin from outer line edge in millimeters (>0 inside, <0 outside). */
  marginMm: number;
  lineNameZh: string;
  impactPoint: CourtPoint;
  corkRadiusM: number;
  shuttlePath: Vec3[];
  isSingles: boolean;
  timestampMs: number;
}

export interface RallyPointSummary {
  pointNumber: number;
  winner: AthleteSide;
  reasonZh: string;
  winningShot: ShotType | null;
  rallyLength: number;
  peakSpeedKmh: number;
  scoreAfter: [number, number];
}

export interface MatchScoreState {
  playerPoints: number;
  opponentPoints: number;
  playerGames: number;
  opponentGames: number;
  pointsToWin: MatchPointTarget;
  server: AthleteSide;
  serveSide: ServeSide;
  rallyCount: number;
  longestRally: number;
  isServing: boolean;
  isDeuce: boolean;
  isMatchPoint: boolean;
  winner: AthleteSide | null;
  opponentId: string;
  difficulty: AIDifficulty;
  lastPointReasonZh: string;
  playerWinners: number;
  playerUnforcedErrors: number;
  peakSmashKmh: number;
  pointHistory: RallyPointSummary[];
}

export interface DrillProgressState {
  drillId: string;
  lessonId: string;
  titleZh: string;
  phaseLabelZh: string;
  currentRep: number;
  totalReps: number;
  successCount: number;
  streak: number;
  bestStreak: number;
  averageScore: number;
  splitStepHitRate: number;
  gripAccuracyRate: number;
  activePromptZh: string;
  activeSubCueZh?: string;
  expectedGrip?: GripType;
  expectedShot?: ShotType;
  tacticalStepIndex?: number;
  tacticalTotalSteps?: number;
  timeRemainingSec?: number;
  isCompleted: boolean;
  earnedStars: 0 | 1 | 2 | 3;
}

export interface HitTimingHudState {
  visible: boolean;
  /** 0..1 approach to optimal strike window (sweet spot ~0.82..0.94). */
  progress: number;
  inSweetSpot: boolean;
  recommendedShot: ShotType | null;
  recommendedGrip: GripType | null;
  shuttleHeightM: number;
}

export interface SimulationFrameState {
  timestampMs: number;
  elapsedSec: number;
  mode: GameMode;
  paused: boolean;
  slowMoScale: number;
  shuttle: ShuttleState;
  player: AthleteState;
  opponent: AthleteState;
  markers: CourtMarker[];
  tacticalOverlays: TacticalZoneOverlay[];
  matchScore: MatchScoreState | null;
  drillProgress: DrillProgressState | null;
  hitTiming: HitTimingHudState;
  lastEvaluation: ShotEvaluation | null;
  hawkEye: HawkEyeData | null;
  ghostDemoActive: boolean;
  activeBiomechPhase: BiomechanicsJointId | null;
  countdownSec: number | null;
}

export interface InputCommand {
  /** Horizontal movement [-1 left .. +1 right]. */
  moveX: number;
  /** Depth movement [-1 forward toward net .. +1 backward toward baseline]. */
  moveZ: number;
  splitStepPressed: boolean;
  shotTrigger: ShotType | null;
  /** Normalized directional aim bias x ∈ [-1..1], z ∈ [-1..1]. */
  aimDirection: CourtPoint;
  gripSelect: GripType | null;
  serveTrigger?: 'serve_short' | 'serve_high' | null;
}

export interface SoundEvent {
  type: SoundEventType;
  /** Normalized loudness/energy [0..1]. */
  intensity?: number;
  /** Stereo pan [-1 left .. +1 right]. */
  pan?: number;
}

export interface AssistSettings {
  assistLevel: AssistLevel;
  autoFootworkInDrills: boolean;
  showTrajectoryArc: boolean;
  showLandingRing: boolean;
  showTimingIndicator: boolean;
  showKineticChainVectors: boolean;
  autoGripAssist: boolean;
}

export interface LessonProgressRecord {
  lessonId: string;
  completed: boolean;
  stars: 0 | 1 | 2 | 3;
  bestScore: number;
  attempts: number;
  lastPlayedAt: number;
}

// ============================================================================
// 5. Engine Bridge Interface (UI <-> 3D Engine & Simulation)
// ============================================================================

export interface IBadmintonEngine {
  // Lifecycle
  mount(container: HTMLElement): void;
  dispose(): void;
  resize(width: number, height: number): void;

  // Mode & Camera
  setMode(mode: GameMode): void;
  setCameraPreset(preset: CameraPreset): void;
  setPaused(paused: boolean): void;
  setSlowMo(scale: number): void;

  // Grip Lab controls
  setGripPreview(grip: GripType): void;
  setGripExplodedView(exploded: boolean): void;
  rotateGripPreview(deltaYaw: number, deltaPitch: number): void;
  startGripQuickDraw(): void;

  // Swing Lab / Biomechanics controls
  startSwingDemo(shotType: ShotType, slowMoScale?: number): void;
  focusBiomechPhase(phase: BiomechanicsJointId | null): void;

  // Curriculum, Drill & Tactics controls
  startLesson(lessonId: string): void;
  startDrill(lessonId: string): void;
  restartDrill(): void;
  startTacticalMission(missionId: string): void;

  // Match & Hawk-Eye controls
  startMatch(difficulty: AIDifficulty, pointsToWin?: MatchPointTarget): void;
  triggerHawkEyeReplay(data?: HawkEyeData): void;
  exitHawkEyeReplay(): void;

  // Direct Gameplay Actions & Assist Settings
  triggerShot(shotType: ShotType, aimBias?: CourtPoint): void;
  selectGrip(grip: GripType): void;
  triggerSplitStep(): void;
  updateAssistSettings(settings: Partial<AssistSettings>): void;

  // Read latest state synchronously
  getFrameState(): SimulationFrameState;
}
