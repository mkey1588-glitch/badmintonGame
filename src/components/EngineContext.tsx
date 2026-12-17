import React, { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import { getLessonById } from '../curriculum';
import { soundEngine } from '../audio/soundEngine';
import { useGameStore } from '../state/gameStore';
import type {
  AIDifficulty,
  AssistLevel,
  AssistSettings,
  BiomechanicsJointId,
  CameraPreset,
  CourtPoint,
  GameMode,
  GripType,
  HawkEyeData,
  IBadmintonEngine,
  MatchPointTarget,
  ShotType,
} from '../types/game';
import { CAMERA_PRESET_ORDER } from './uiConstants';

/**
 * Optional extended hooks that BadmintonEngine may expose beyond the core
 * IBadmintonEngine interface (called safely via optional chaining).
 */
export interface ExtendedBadmintonEngine extends IBadmintonEngine {
  triggerGripPronationDemo?: () => void;
  setGhostCoachVisible?: (visible: boolean) => void;
  setGripBevelLabelsVisible?: (visible: boolean) => void;
  setTacticalVisionVisible?: (visible: boolean) => void;
  restartActiveSession?: () => void;
}

export interface EngineContextValue {
  engine: ExtendedBadmintonEngine | null;
  engineReady: boolean;
  ghostCoachVisible: boolean;
  tacticalVisionVisible: boolean;
  bevelLabelsVisible: boolean;
  pronationDemoActive: boolean;
  registerEngine: (instance: ExtendedBadmintonEngine | null) => void;

  // Unified synchronized UI + Engine commands
  enterMode: (mode: GameMode) => void;
  returnToMenu: () => void;
  launchLesson: (lessonId: string, mode: GameMode) => void;
  launchDrill: (lessonId: string) => void;
  launchTacticalMission: (missionId: string) => void;
  launchMatch: (difficulty: AIDifficulty, pointsToWin: MatchPointTarget) => void;
  restartSession: () => void;

  // Camera & Time controls
  setCameraPreset: (preset: CameraPreset) => void;
  cycleCameraPreset: () => void;
  togglePaused: () => void;
  setPaused: (paused: boolean) => void;
  toggleSlowMo: () => void;
  setSlowMo: (scale: number) => void;

  // Grip Lab controls
  selectGripPreview: (grip: GripType) => void;
  toggleGripExploded: () => void;
  toggleBevelLabels: () => void;
  triggerGripPronationDemo: () => void;
  startGripQuickDraw: () => void;

  // Swing / Footwork / Tactics controls
  triggerSwingDemo: (shotType: ShotType, slowMoScale?: number) => void;
  focusBiomechPhase: (phase: BiomechanicsJointId | null) => void;
  toggleGhostCoach: () => void;
  toggleTacticalVision: () => void;

  // Hawk-Eye & Direct gameplay controls
  triggerHawkEye: (data?: HawkEyeData) => void;
  exitHawkEye: () => void;
  triggerShot: (shotType: ShotType, aimBias?: CourtPoint) => void;
  selectActiveGrip: (grip: GripType) => void;
  triggerSplitStep: () => void;
  applyAssistSettings: (partial: Partial<AssistSettings>) => void;
  applyAssistPreset: (level: AssistLevel) => void;
}

const EngineContext = createContext<EngineContextValue | null>(null);

export const EngineProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const engineRef = useRef<ExtendedBadmintonEngine | null>(null);
  const [engineReady, setEngineReady] = useState(false);
  const [ghostCoachVisible, setGhostCoachVisible] = useState(true);
  const [tacticalVisionVisible, setTacticalVisionVisible] = useState(true);
  const [bevelLabelsVisible, setBevelLabelsVisible] = useState(true);
  const [pronationDemoActive, setPronationDemoActive] = useState(false);
  const pronationTimerRef = useRef<number | null>(null);

  const registerEngine = useCallback((instance: ExtendedBadmintonEngine | null) => {
    engineRef.current = instance;
    setEngineReady(instance !== null);
    if (instance) {
      const state = useGameStore.getState();
      instance.updateAssistSettings(state.assistSettings);
    }
  }, []);

  const unlockAndClick = useCallback(() => {
    soundEngine.unlock();
    soundEngine.playUiClick();
  }, []);

  /** Clears stale shot telemetry, coach toasts, and Hawk-Eye state on mode/session transitions. */
  const clearStaleSessionFeedback = useCallback(() => {
    useGameStore.getState().clearSessionFeedback();
  }, []);

  const enterMode = useCallback(
    (mode: GameMode) => {
      unlockAndClick();
      clearStaleSessionFeedback();
      const store = useGameStore.getState();
      store.setMode(mode);
      store.setPaused(false);
      store.setSlowMoScale(1.0);
      store.closeHawkEyeModal();

      const eng = engineRef.current;
      if (mode === 'match') {
        // Keep the live orbiting stadium exhibition playing behind the Pre-Match Setup screen
        // until the player clicks "开球" (launchMatch). Set eng mode BEFORE store mode
        // because BadmintonEngine.setMode updates store.mode synchronously.
        if (eng) {
          eng.setPaused(false);
          eng.setSlowMo(1.0);
          eng.setMode('menu');
        }
        store.setMode('match');
        store.setMatchScore(null);
        clearStaleSessionFeedback();
        return;
      }

      if (eng) {
        eng.setPaused(false);
        eng.setSlowMo(1.0);
        eng.setMode(mode);
        if (mode === 'grip_lab') {
          eng.setGripPreview(store.selectedGripPreview);
          eng.setGripExplodedView(store.gripExplodedView);
          eng.setCameraPreset('grip_inspect');
          store.setCameraPreset('grip_inspect');
        } else if (store.cameraPreset === 'grip_inspect') {
          eng.setCameraPreset('broadcast');
          store.setCameraPreset('broadcast');
        }
        store.syncFromSimulationFrame(eng.getFrameState());
      }
    },
    [clearStaleSessionFeedback, unlockAndClick],
  );

  const returnToMenu = useCallback(() => {
    unlockAndClick();
    clearStaleSessionFeedback();
    const store = useGameStore.getState();
    store.setMode('menu');
    store.setPaused(false);
    store.setSlowMoScale(1.0);
    store.closeHawkEyeModal();
    store.setDrillProgress(null);

    const eng = engineRef.current;
    if (eng) {
      eng.setPaused(false);
      eng.setSlowMo(1.0);
      eng.exitHawkEyeReplay();
      eng.setMode('menu');
    }
    clearStaleSessionFeedback();
  }, [clearStaleSessionFeedback, unlockAndClick]);

  const launchLesson = useCallback(
    (lessonId: string, mode: GameMode) => {
      unlockAndClick();
      clearStaleSessionFeedback();
      const store = useGameStore.getState();
      const lesson = getLessonById(lessonId);
      if (lesson?.recommendedGrip) {
        store.setSelectedGripPreview(lesson.recommendedGrip);
      }
      if (lesson?.featuredShot) {
        store.setSelectedSwingShot(lesson.featuredShot);
      }
      store.setActiveLesson(lessonId, 0);
      store.setMode(mode);
      store.setPaused(false);
      store.setSlowMoScale(1.0);
      store.closeHawkEyeModal();

      const eng = engineRef.current;
      if (eng) {
        eng.setPaused(false);
        eng.setSlowMo(1.0);
        eng.setMode(mode);
        eng.startLesson(lessonId);
        if (mode === 'grip_lab' && lesson?.recommendedGrip) {
          eng.setGripPreview(lesson.recommendedGrip);
        }
        store.syncFromSimulationFrame(eng.getFrameState());
      }
    },
    [clearStaleSessionFeedback, unlockAndClick],
  );

  const launchDrill = useCallback(
    (lessonId: string) => {
      unlockAndClick();
      clearStaleSessionFeedback();
      const store = useGameStore.getState();
      store.setActiveLesson(lessonId, 0);
      store.setPaused(false);
      const eng = engineRef.current;
      if (eng) {
        eng.setPaused(false);
        eng.startDrill(lessonId);
        store.syncFromSimulationFrame(eng.getFrameState());
      }
    },
    [clearStaleSessionFeedback, unlockAndClick],
  );

  const launchTacticalMission = useCallback(
    (missionId: string) => {
      unlockAndClick();
      clearStaleSessionFeedback();
      const store = useGameStore.getState();
      store.setActiveMission(missionId);
      store.setMode('tactics_lab');
      store.setPaused(false);
      store.setSlowMoScale(1.0);
      store.closeHawkEyeModal();

      const eng = engineRef.current;
      if (eng) {
        eng.setPaused(false);
        eng.setSlowMo(1.0);
        eng.setMode('tactics_lab');
        eng.startTacticalMission(missionId);
        store.syncFromSimulationFrame(eng.getFrameState());
      }
    },
    [clearStaleSessionFeedback, unlockAndClick],
  );

  const launchMatch = useCallback(
    (difficulty: AIDifficulty, pointsToWin: MatchPointTarget) => {
      unlockAndClick();
      clearStaleSessionFeedback();
      const store = useGameStore.getState();
      store.setSelectedDifficulty(difficulty);
      store.setSelectedPointsToWin(pointsToWin);
      store.setMode('match');
      store.setPaused(false);
      store.setSlowMoScale(1.0);
      store.setHawkEye(null, false);

      const eng = engineRef.current;
      if (eng) {
        eng.setPaused(false);
        eng.setSlowMo(1.0);
        eng.setMode('match');
        eng.startMatch(difficulty, pointsToWin);
        store.syncFromSimulationFrame(eng.getFrameState());
      }
    },
    [clearStaleSessionFeedback, unlockAndClick],
  );

  const restartSession = useCallback(() => {
    unlockAndClick();
    clearStaleSessionFeedback();
    const store = useGameStore.getState();
    store.setPaused(false);
    store.closeHawkEyeModal();
    const eng = engineRef.current;
    if (!eng) return;

    eng.setPaused(false);
    if (eng.restartActiveSession) {
      eng.restartActiveSession();
      store.syncFromSimulationFrame(eng.getFrameState());
      return;
    }

    if (store.mode === 'match') {
      eng.startMatch(store.selectedDifficulty, store.selectedPointsToWin);
    } else if (store.mode === 'tactics_lab' && store.activeMissionId) {
      eng.startTacticalMission(store.activeMissionId);
    } else if (store.mode === 'grip_lab') {
      eng.startGripQuickDraw();
    } else {
      eng.restartDrill();
    }
    store.syncFromSimulationFrame(eng.getFrameState());
  }, [clearStaleSessionFeedback, unlockAndClick]);

  const setCameraPreset = useCallback(
    (preset: CameraPreset) => {
      unlockAndClick();
      useGameStore.getState().setCameraPreset(preset);
      engineRef.current?.setCameraPreset(preset);
    },
    [unlockAndClick],
  );

  const cycleCameraPreset = useCallback(() => {
    const current = useGameStore.getState().cameraPreset;
    const idx = CAMERA_PRESET_ORDER.indexOf(current);
    const next = CAMERA_PRESET_ORDER[(idx + 1) % CAMERA_PRESET_ORDER.length];
    setCameraPreset(next);
  }, [setCameraPreset]);

  const setPaused = useCallback((paused: boolean) => {
    soundEngine.unlock();
    soundEngine.playUiClick();
    useGameStore.getState().setPaused(paused);
    engineRef.current?.setPaused(paused);
  }, []);

  const togglePaused = useCallback(() => {
    setPaused(!useGameStore.getState().paused);
  }, [setPaused]);

  const setSlowMo = useCallback((scale: number) => {
    soundEngine.unlock();
    soundEngine.playUiClick();
    useGameStore.getState().setSlowMoScale(scale);
    engineRef.current?.setSlowMo(scale);
  }, []);

  const toggleSlowMo = useCallback(() => {
    const curr = useGameStore.getState().slowMoScale;
    setSlowMo(curr < 0.8 ? 1.0 : 0.4);
  }, [setSlowMo]);

  const selectGripPreview = useCallback(
    (grip: GripType) => {
      unlockAndClick();
      useGameStore.getState().setSelectedGripPreview(grip);
      engineRef.current?.setGripPreview(grip);
    },
    [unlockAndClick],
  );

  const toggleGripExploded = useCallback(() => {
    unlockAndClick();
    const next = !useGameStore.getState().gripExplodedView;
    useGameStore.getState().setGripExplodedView(next);
    engineRef.current?.setGripExplodedView(next);
  }, [unlockAndClick]);

  const toggleBevelLabels = useCallback(() => {
    unlockAndClick();
    setBevelLabelsVisible((prev) => {
      const next = !prev;
      engineRef.current?.setGripBevelLabelsVisible?.(next);
      return next;
    });
  }, [unlockAndClick]);

  const triggerGripPronationDemo = useCallback(() => {
    soundEngine.unlock();
    soundEngine.playWhoosh(0.85, 0);
    setPronationDemoActive(true);
    if (pronationTimerRef.current !== null) {
      window.clearTimeout(pronationTimerRef.current);
    }

    const eng = engineRef.current;
    if (eng?.triggerGripPronationDemo) {
      eng.triggerGripPronationDemo();
    } else if (eng) {
      // Smooth procedural forearm pronation sweep fallback using rotateGripPreview
      let step = 0;
      const totalSteps = 26;
      const tick = () => {
        step += 1;
        const delta = step <= 13 ? 0.14 : -0.14;
        eng.rotateGripPreview(delta, step <= 13 ? 0.02 : -0.02);
        if (step < totalSteps) {
          requestAnimationFrame(tick);
        }
      };
      requestAnimationFrame(tick);
    }

    pronationTimerRef.current = window.setTimeout(() => {
      setPronationDemoActive(false);
    }, 1100);
  }, []);

  const startGripQuickDraw = useCallback(() => {
    unlockAndClick();
    const eng = engineRef.current;
    if (eng) {
      eng.startGripQuickDraw();
      useGameStore.getState().syncFromSimulationFrame(eng.getFrameState());
    }
  }, [unlockAndClick]);

  const triggerSwingDemo = useCallback(
    (shotType: ShotType, slowMoScale = 0.45) => {
      unlockAndClick();
      useGameStore.getState().setSelectedSwingShot(shotType);
      useGameStore.getState().setSlowMoScale(slowMoScale);
      setGhostCoachVisible(true);
      engineRef.current?.setGhostCoachVisible?.(true);
      engineRef.current?.startSwingDemo(shotType, slowMoScale);
    },
    [unlockAndClick],
  );

  const focusBiomechPhase = useCallback(
    (phase: BiomechanicsJointId | null) => {
      unlockAndClick();
      useGameStore.getState().setActiveBiomechPhase(phase);
      engineRef.current?.focusBiomechPhase(phase);
    },
    [unlockAndClick],
  );

  const toggleGhostCoach = useCallback(() => {
    unlockAndClick();
    setGhostCoachVisible((prev) => {
      const next = !prev;
      engineRef.current?.setGhostCoachVisible?.(next);
      if (next) {
        const shot = useGameStore.getState().selectedSwingShot;
        engineRef.current?.startSwingDemo(shot, useGameStore.getState().slowMoScale);
      }
      return next;
    });
  }, [unlockAndClick]);

  const toggleTacticalVision = useCallback(() => {
    unlockAndClick();
    setTacticalVisionVisible((prev) => {
      const next = !prev;
      engineRef.current?.setTacticalVisionVisible?.(next);
      return next;
    });
  }, [unlockAndClick]);

  const triggerHawkEye = useCallback((data?: HawkEyeData) => {
    soundEngine.unlock();
    soundEngine.playCrowdGasp(0.75);
    const target = data ?? useGameStore.getState().hawkEye;
    if (target) {
      useGameStore.getState().setHawkEye(target, true);
      engineRef.current?.triggerHawkEyeReplay(target);
    }
  }, []);

  const exitHawkEye = useCallback(() => {
    unlockAndClick();
    useGameStore.getState().closeHawkEyeModal();
    engineRef.current?.exitHawkEyeReplay();
  }, [unlockAndClick]);

  const triggerShot = useCallback((shotType: ShotType, aimBias?: CourtPoint) => {
    soundEngine.unlock();
    engineRef.current?.triggerShot(shotType, aimBias);
  }, []);

  const selectActiveGrip = useCallback((grip: GripType) => {
    soundEngine.unlock();
    soundEngine.playUiClick();
    engineRef.current?.selectGrip(grip);
  }, []);

  const triggerSplitStep = useCallback(() => {
    soundEngine.unlock();
    engineRef.current?.triggerSplitStep();
  }, []);

  const applyAssistSettings = useCallback((partial: Partial<AssistSettings>) => {
    soundEngine.unlock();
    soundEngine.playUiClick();
    useGameStore.getState().updateAssistSettings(partial);
    engineRef.current?.updateAssistSettings(partial);
  }, []);

  const applyAssistPreset = useCallback(
    (level: AssistLevel) => {
      const presetMap: Record<AssistLevel, Partial<AssistSettings>> = {
        beginner: {
          assistLevel: 'beginner',
          autoFootworkInDrills: true,
          autoGripAssist: true,
          showTrajectoryArc: true,
          showLandingRing: true,
          showTimingIndicator: true,
          showKineticChainVectors: true,
        },
        standard: {
          assistLevel: 'standard',
          autoFootworkInDrills: false,
          autoGripAssist: false,
          showTrajectoryArc: true,
          showLandingRing: true,
          showTimingIndicator: true,
          showKineticChainVectors: true,
        },
        pro: {
          assistLevel: 'pro',
          autoFootworkInDrills: false,
          autoGripAssist: false,
          showTrajectoryArc: false,
          showLandingRing: false,
          showTimingIndicator: false,
          showKineticChainVectors: false,
        },
      };
      applyAssistSettings(presetMap[level]);
    },
    [applyAssistSettings],
  );

  const value = useMemo<EngineContextValue>(
    () => ({
      engine: engineRef.current,
      engineReady,
      ghostCoachVisible,
      tacticalVisionVisible,
      bevelLabelsVisible,
      pronationDemoActive,
      registerEngine,
      enterMode,
      returnToMenu,
      launchLesson,
      launchDrill,
      launchTacticalMission,
      launchMatch,
      restartSession,
      setCameraPreset,
      cycleCameraPreset,
      togglePaused,
      setPaused,
      toggleSlowMo,
      setSlowMo,
      selectGripPreview,
      toggleGripExploded,
      toggleBevelLabels,
      triggerGripPronationDemo,
      startGripQuickDraw,
      triggerSwingDemo,
      focusBiomechPhase,
      toggleGhostCoach,
      toggleTacticalVision,
      triggerHawkEye,
      exitHawkEye,
      triggerShot,
      selectActiveGrip,
      triggerSplitStep,
      applyAssistSettings,
      applyAssistPreset,
    }),
    [
      engineReady,
      ghostCoachVisible,
      tacticalVisionVisible,
      bevelLabelsVisible,
      pronationDemoActive,
      registerEngine,
      enterMode,
      returnToMenu,
      launchLesson,
      launchDrill,
      launchTacticalMission,
      launchMatch,
      restartSession,
      setCameraPreset,
      cycleCameraPreset,
      togglePaused,
      setPaused,
      toggleSlowMo,
      setSlowMo,
      selectGripPreview,
      toggleGripExploded,
      toggleBevelLabels,
      triggerGripPronationDemo,
      startGripQuickDraw,
      triggerSwingDemo,
      focusBiomechPhase,
      toggleGhostCoach,
      toggleTacticalVision,
      triggerHawkEye,
      exitHawkEye,
      triggerShot,
      selectActiveGrip,
      triggerSplitStep,
      applyAssistSettings,
      applyAssistPreset,
    ],
  );

  return <EngineContext.Provider value={value}>{children}</EngineContext.Provider>;
};

export function useEngine(): EngineContextValue {
  const ctx = useContext(EngineContext);
  if (!ctx) {
    throw new Error('useEngine must be used inside EngineProvider');
  }
  return ctx;
}
