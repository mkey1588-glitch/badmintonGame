import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { soundEngine } from '../audio/soundEngine';
import type {
  AIDifficulty,
  AssistSettings,
  AthleteStance,
  BiomechanicsJointId,
  CameraPreset,
  CoachTip,
  DrillProgressState,
  GameMode,
  GripType,
  HawkEyeData,
  HitTimingHudState,
  LessonProgressRecord,
  MatchPointTarget,
  MatchScoreState,
  PlayerMasteryStats,
  ShotEvaluation,
  ShotType,
  SimulationFrameState,
} from '../types/game';

const STORAGE_KEY = 'shuttlemaster_3d_academy_v1';

export interface HudTelemetrySnapshot {
  shuttleSpeedKmh: number;
  shuttleHeightM: number;
  playerGrip: GripType;
  playerStamina: number;
  playerBalance: number;
  playerStance: AthleteStance;
  opponentStamina: number;
  splitStepWindow: boolean;
  splitStepBoostActive: boolean;
  activeChainJoint: BiomechanicsJointId | null;
  hitTiming: HitTimingHudState;
  countdownSec: number | null;
  rallyActive: boolean;
}

export const DEFAULT_MASTERY_STATS: PlayerMasteryStats = {
  grip: 10,
  swing: 10,
  footwork: 10,
  tactics: 10,
  netPlay: 10,
  power: 10,
};

export const DEFAULT_ASSIST_SETTINGS: AssistSettings = {
  assistLevel: 'standard',
  autoFootworkInDrills: false,
  showTrajectoryArc: true,
  showLandingRing: true,
  showTimingIndicator: true,
  showKineticChainVectors: true,
  autoGripAssist: false,
};

export const DEFAULT_HUD_SNAPSHOT: HudTelemetrySnapshot = {
  shuttleSpeedKmh: 0,
  shuttleHeightM: 0,
  playerGrip: 'forehand',
  playerStamina: 100,
  playerBalance: 100,
  playerStance: 'ready',
  opponentStamina: 100,
  splitStepWindow: false,
  splitStepBoostActive: false,
  activeChainJoint: null,
  hitTiming: {
    visible: false,
    progress: 0,
    inSweetSpot: false,
    recommendedShot: null,
    recommendedGrip: null,
    shuttleHeightM: 0,
  },
  countdownSec: null,
  rallyActive: false,
};

export interface GameStoreState {
  // Navigation & Active Session
  mode: GameMode;
  activeLessonId: string | null;
  activeLessonStepIndex: number;
  activeMissionId: string | null;
  cameraPreset: CameraPreset;
  paused: boolean;
  slowMoScale: number;

  // Interactive Lab Selections
  selectedDifficulty: AIDifficulty;
  selectedPointsToWin: MatchPointTarget;
  selectedGripPreview: GripType;
  gripExplodedView: boolean;
  selectedSwingShot: ShotType;
  activeBiomechPhase: BiomechanicsJointId | null;
  showControlsHelp: boolean;

  // Live Telemetry & Gameplay Snapshots
  hud: HudTelemetrySnapshot;
  lastShotEvaluation: ShotEvaluation | null;
  recentEvaluations: ShotEvaluation[];
  drillProgress: DrillProgressState | null;
  matchScore: MatchScoreState | null;
  hawkEye: HawkEyeData | null;
  hawkEyeModalOpen: boolean;
  coachToasts: CoachTip[];

  // Persistent Player Profile & Settings
  completedLessons: Record<string, LessonProgressRecord>;
  mastery: PlayerMasteryStats;
  bestSmashKmh: number;
  totalShotsHit: number;
  totalPerfectHits: number;
  matchesPlayed: number;
  matchesWon: number;
  defeatedTiers: AIDifficulty[];
  assistSettings: AssistSettings;
  audioMuted: boolean;
  audioVolume: number;

  // Actions
  setMode: (mode: GameMode) => void;
  setActiveLesson: (lessonId: string | null, stepIndex?: number) => void;
  setActiveLessonStep: (stepIndex: number) => void;
  setActiveMission: (missionId: string | null) => void;
  setCameraPreset: (preset: CameraPreset) => void;
  setPaused: (paused: boolean) => void;
  setSlowMoScale: (scale: number) => void;
  setSelectedDifficulty: (difficulty: AIDifficulty) => void;
  setSelectedPointsToWin: (points: MatchPointTarget) => void;
  setSelectedGripPreview: (grip: GripType) => void;
  setGripExplodedView: (exploded: boolean) => void;
  setSelectedSwingShot: (shot: ShotType) => void;
  setActiveBiomechPhase: (phase: BiomechanicsJointId | null) => void;
  setShowControlsHelp: (show: boolean) => void;

  updateAssistSettings: (partial: Partial<AssistSettings>) => void;
  setAudioMuted: (muted: boolean) => void;
  toggleAudioMuted: () => void;
  setAudioVolume: (volume: number) => void;

  syncFromSimulationFrame: (frame: SimulationFrameState) => void;
  recordShotEvaluation: (evaluation: ShotEvaluation) => void;
  completeLesson: (
    lessonId: string,
    score: number,
    stars: 0 | 1 | 2 | 3,
    masteryRewards?: Partial<PlayerMasteryStats>,
  ) => void;
  recordMatchResult: (
    won: boolean,
    difficulty: AIDifficulty,
    peakSmashKmh: number,
  ) => void;
  setMatchScore: (score: MatchScoreState | null) => void;
  setDrillProgress: (progress: DrillProgressState | null) => void;
  setHawkEye: (data: HawkEyeData | null, openModal?: boolean) => void;
  closeHawkEyeModal: () => void;
  pushCoachTip: (
    tip: Omit<CoachTip, 'id' | 'timestampMs'> & {
      id?: string;
      timestampMs?: number;
    },
  ) => void;
  dismissCoachTip: (id: string) => void;
  clearCoachTips: () => void;
  clearSessionFeedback: () => void;
  resetProgress: () => void;
}

const clampStat = (val: number): number =>
  Math.max(0, Math.min(100, Math.round(val)));

let tipCounter = 0;

export const useGameStore = create<GameStoreState>()(
  persist(
    (set, get) => ({
      // Navigation & Session defaults
      mode: 'menu',
      activeLessonId: null,
      activeLessonStepIndex: 0,
      activeMissionId: null,
      cameraPreset: 'broadcast',
      paused: false,
      slowMoScale: 1.0,

      // Lab selections
      selectedDifficulty: 'novice',
      selectedPointsToWin: 11,
      selectedGripPreview: 'forehand',
      gripExplodedView: false,
      selectedSwingShot: 'clear',
      activeBiomechPhase: null,
      showControlsHelp: false,

      // Live snapshots
      hud: DEFAULT_HUD_SNAPSHOT,
      lastShotEvaluation: null,
      recentEvaluations: [],
      drillProgress: null,
      matchScore: null,
      hawkEye: null,
      hawkEyeModalOpen: false,
      coachToasts: [],

      // Persistent profile & settings
      completedLessons: {},
      mastery: { ...DEFAULT_MASTERY_STATS },
      bestSmashKmh: 0,
      totalShotsHit: 0,
      totalPerfectHits: 0,
      matchesPlayed: 0,
      matchesWon: 0,
      defeatedTiers: [],
      assistSettings: { ...DEFAULT_ASSIST_SETTINGS },
      audioMuted: false,
      audioVolume: 0.78,

      // Actions
      setMode: (mode) =>
        set((state) => {
          const modeChanged = state.mode !== mode;
          return {
            mode,
            paused: false,
            hawkEyeModalOpen: false,
            ...(modeChanged
              ? {
                  lastShotEvaluation: null,
                  recentEvaluations: [],
                  coachToasts: [],
                  hawkEye: null,
                }
              : {}),
          };
        }),

      setActiveLesson: (lessonId, stepIndex = 0) =>
        set({
          activeLessonId: lessonId,
          activeLessonStepIndex: stepIndex,
        }),

      setActiveLessonStep: (stepIndex) =>
        set({ activeLessonStepIndex: Math.max(0, stepIndex) }),

      setActiveMission: (missionId) => set({ activeMissionId: missionId }),

      setCameraPreset: (cameraPreset) => set({ cameraPreset }),

      setPaused: (paused) => set({ paused }),

      setSlowMoScale: (slowMoScale) =>
        set({ slowMoScale: Math.max(0.15, Math.min(1.0, slowMoScale)) }),

      setSelectedDifficulty: (selectedDifficulty) =>
        set({ selectedDifficulty }),

      setSelectedPointsToWin: (selectedPointsToWin) =>
        set({ selectedPointsToWin }),

      setSelectedGripPreview: (selectedGripPreview) =>
        set({ selectedGripPreview }),

      setGripExplodedView: (gripExplodedView) => set({ gripExplodedView }),

      setSelectedSwingShot: (selectedSwingShot) => set({ selectedSwingShot }),

      setActiveBiomechPhase: (activeBiomechPhase) =>
        set({ activeBiomechPhase }),

      setShowControlsHelp: (showControlsHelp) => set({ showControlsHelp }),

      updateAssistSettings: (partial) =>
        set((state) => ({
          assistSettings: {
            ...state.assistSettings,
            ...partial,
          },
        })),

      setAudioMuted: (audioMuted) => {
        soundEngine.setMuted(audioMuted);
        set({ audioMuted });
      },

      toggleAudioMuted: () => {
        const next = !get().audioMuted;
        soundEngine.setMuted(next);
        set({ audioMuted: next });
      },

      setAudioVolume: (volume) => {
        const clamped = Math.max(0, Math.min(1, volume));
        soundEngine.setVolume(clamped);
        set({ audioVolume: clamped });
      },

      syncFromSimulationFrame: (frame) =>
        set((state) => ({
          paused: frame.paused,
          slowMoScale: frame.slowMoScale,
          activeBiomechPhase: frame.activeBiomechPhase ?? state.activeBiomechPhase,
          hud: {
            shuttleSpeedKmh: Math.round(frame.shuttle.speedKmh),
            shuttleHeightM: Number(frame.shuttle.position.y.toFixed(2)),
            playerGrip: frame.player.grip,
            playerStamina: Math.round(frame.player.stamina),
            playerBalance: Math.round(frame.player.balance),
            playerStance: frame.player.stance,
            opponentStamina: Math.round(frame.opponent.stamina),
            splitStepWindow: frame.player.splitStepWindow,
            splitStepBoostActive: frame.player.splitStepBoostRemaining > 0.02,
            activeChainJoint: frame.player.activeChainJoint,
            hitTiming: frame.hitTiming,
            countdownSec: frame.countdownSec,
            rallyActive: frame.shuttle.inFlight,
          },
          matchScore: frame.matchScore,
          drillProgress: frame.drillProgress,
          hawkEye: frame.hawkEye ?? state.hawkEye,
        })),

      recordShotEvaluation: (evaluation) =>
        set((state) => {
          const isSmash =
            evaluation.shotType === 'smash' ||
            evaluation.shotType === 'net_kill';
          const nextBestSmash = isSmash
            ? Math.max(state.bestSmashKmh, Math.round(evaluation.shuttleSpeedKmh))
            : state.bestSmashKmh;

          const nextMastery = { ...state.mastery };
          if (evaluation.grade === 'perfect' || evaluation.grade === 'great') {
            const delta = evaluation.grade === 'perfect' ? 0.6 : 0.3;
            nextMastery.swing = clampStat(nextMastery.swing + delta);
            if (evaluation.gripMatch) {
              nextMastery.grip = clampStat(nextMastery.grip + delta * 0.8);
            }
            if (evaluation.splitStepBonus) {
              nextMastery.footwork = clampStat(nextMastery.footwork + delta);
            }
            if (
              evaluation.shotType === 'net_spin' ||
              evaluation.shotType === 'drop' ||
              evaluation.shotType === 'net_kill'
            ) {
              nextMastery.netPlay = clampStat(nextMastery.netPlay + delta);
            }
            if (isSmash && evaluation.shuttleSpeedKmh >= 240) {
              nextMastery.power = clampStat(nextMastery.power + delta * 1.1);
            }
          }

          return {
            lastShotEvaluation: evaluation,
            recentEvaluations: [evaluation, ...state.recentEvaluations].slice(
              0,
              12,
            ),
            bestSmashKmh: nextBestSmash,
            totalShotsHit: state.totalShotsHit + 1,
            totalPerfectHits:
              state.totalPerfectHits + (evaluation.grade === 'perfect' ? 1 : 0),
            mastery: nextMastery,
          };
        }),

      completeLesson: (lessonId, score, stars, masteryRewards) =>
        set((state) => {
          const prev = state.completedLessons[lessonId];
          const bestStars = Math.max(prev?.stars ?? 0, stars) as 0 | 1 | 2 | 3;
          const record: LessonProgressRecord = {
            lessonId,
            completed: bestStars >= 1 || (prev?.completed ?? false),
            stars: bestStars,
            bestScore: Math.max(prev?.bestScore ?? 0, Math.round(score)),
            attempts: (prev?.attempts ?? 0) + 1,
            lastPlayedAt: Date.now(),
          };

          const nextMastery = { ...state.mastery };
          // Only award full mastery boost on first completion or star upgrade.
          const starDelta = bestStars - (prev?.stars ?? 0);
          if (masteryRewards && starDelta > 0) {
            const scale = prev ? starDelta * 0.45 : 1.0;
            (
              Object.keys(masteryRewards) as Array<keyof PlayerMasteryStats>
            ).forEach((axis) => {
              const reward = masteryRewards[axis];
              if (typeof reward === 'number') {
                nextMastery[axis] = clampStat(
                  nextMastery[axis] + reward * scale,
                );
              }
            });
          }

          return {
            completedLessons: {
              ...state.completedLessons,
              [lessonId]: record,
            },
            mastery: nextMastery,
          };
        }),

      recordMatchResult: (won, difficulty, peakSmashKmh) =>
        set((state) => {
          const defeated =
            won && !state.defeatedTiers.includes(difficulty)
              ? [...state.defeatedTiers, difficulty]
              : state.defeatedTiers;

          const tierBoost =
            difficulty === 'world_tour'
              ? 12
              : difficulty === 'national'
                ? 9
                : difficulty === 'provincial'
                  ? 6
                  : 4;

          const nextMastery: PlayerMasteryStats = won
            ? {
                grip: clampStat(state.mastery.grip + tierBoost * 0.4),
                swing: clampStat(state.mastery.swing + tierBoost * 0.5),
                footwork: clampStat(state.mastery.footwork + tierBoost * 0.7),
                tactics: clampStat(state.mastery.tactics + tierBoost),
                netPlay: clampStat(state.mastery.netPlay + tierBoost * 0.5),
                power: clampStat(state.mastery.power + tierBoost * 0.6),
              }
            : state.mastery;

          return {
            matchesPlayed: state.matchesPlayed + 1,
            matchesWon: state.matchesWon + (won ? 1 : 0),
            defeatedTiers: defeated,
            bestSmashKmh: Math.max(state.bestSmashKmh, Math.round(peakSmashKmh)),
            mastery: nextMastery,
          };
        }),

      setMatchScore: (matchScore) => set({ matchScore }),

      setDrillProgress: (drillProgress) => set({ drillProgress }),

      setHawkEye: (hawkEye, openModal = false) =>
        set({
          hawkEye,
          hawkEyeModalOpen: hawkEye ? openModal : false,
        }),

      closeHawkEyeModal: () => set({ hawkEyeModalOpen: false }),

      pushCoachTip: (tip) =>
        set((state) => {
          const id = tip.id ?? `tip_${Date.now()}_${++tipCounter}`;
          const nextTip: CoachTip = {
            ...tip,
            id,
            timestampMs: tip.timestampMs ?? Date.now(),
          };
          // Prevent spamming identical consecutive messages within 1.8s
          const latest = state.coachToasts[0];
          if (
            latest &&
            latest.messageZh === nextTip.messageZh &&
            nextTip.timestampMs - latest.timestampMs < 1800
          ) {
            return state;
          }
          return {
            coachToasts: [nextTip, ...state.coachToasts].slice(0, 4),
          };
        }),

      dismissCoachTip: (id) =>
        set((state) => ({
          coachToasts: state.coachToasts.filter((t) => t.id !== id),
        })),

      clearCoachTips: () => set({ coachToasts: [] }),

      clearSessionFeedback: () =>
        set({
          lastShotEvaluation: null,
          recentEvaluations: [],
          coachToasts: [],
          hawkEye: null,
          hawkEyeModalOpen: false,
        }),

      resetProgress: () =>
        set({
          completedLessons: {},
          mastery: { ...DEFAULT_MASTERY_STATS },
          bestSmashKmh: 0,
          totalShotsHit: 0,
          totalPerfectHits: 0,
          matchesPlayed: 0,
          matchesWon: 0,
          defeatedTiers: [],
          lastShotEvaluation: null,
          recentEvaluations: [],
          coachToasts: [],
        }),
    }),
    {
      name: STORAGE_KEY,
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({
        completedLessons: state.completedLessons,
        mastery: state.mastery,
        bestSmashKmh: state.bestSmashKmh,
        totalShotsHit: state.totalShotsHit,
        totalPerfectHits: state.totalPerfectHits,
        matchesPlayed: state.matchesPlayed,
        matchesWon: state.matchesWon,
        defeatedTiers: state.defeatedTiers,
        assistSettings: state.assistSettings,
        audioMuted: state.audioMuted,
        audioVolume: state.audioVolume,
        cameraPreset: state.cameraPreset,
      }),
      onRehydrateStorage: () => (state) => {
        if (state) {
          soundEngine.setMuted(state.audioMuted);
          soundEngine.setVolume(state.audioVolume);
        }
      },
    },
  ),
);

/** Computes total stars earned across all lessons. */
export function getTotalEarnedStars(
  completedLessons: Record<string, LessonProgressRecord>,
): number {
  return Object.values(completedLessons).reduce((sum, r) => sum + r.stars, 0);
}

/** Computes average 0..100 mastery score across all 6 badminton skill axes. */
export function getOverallMasteryScore(mastery: PlayerMasteryStats): number {
  const sum =
    mastery.grip +
    mastery.swing +
    mastery.footwork +
    mastery.tactics +
    mastery.netPlay +
    mastery.power;
  return Math.round(sum / 6);
}
