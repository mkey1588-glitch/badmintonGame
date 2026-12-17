import * as THREE from 'three';
import { soundEngine } from '../audio/soundEngine';
import {
  getLessonById,
  getOpponentByDifficulty,
  getTacticalMission,
} from '../curriculum';
import {
  COURT,
  SimulationController,
} from '../simulation';
import { useGameStore } from '../state/gameStore';
import type {
  AIDifficulty,
  AssistSettings,
  AthleteState,
  BiomechanicsJointId,
  CameraPreset,
  CourtPoint,
  GameMode,
  GripType,
  HawkEyeData,
  IBadmintonEngine,
  InputCommand,
  MatchPointTarget,
  ShotType,
  SimulationFrameState,
} from '../types/game';
import { CameraRig } from './CameraRig';
import { CharacterRig } from './CharacterRig';
import {
  type CourtMaterialBundle,
  createArenaEnvironment,
  createCourtMaterials,
  createGripStudioEnvironment,
} from './CourtMaterials';
import { GripLabRenderer } from './GripLabRenderer';
import { ShuttleRenderer } from './ShuttleRenderer';
import { type StadiumBuildResult, buildStadium } from './StadiumBuilder';
import { VFXManager } from './VFXManager';

/**
 * 羽神学院 3D (ShuttleMaster 3D) — Main 3D Engine & Simulation Bridge.
 *
 * Implements `IBadmintonEngine`, owns the 60fps requestAnimationFrame loop,
 * WebGLRenderer + EffectComposer (Bloom + ACESFilmic), Championship Stadium,
 * biomechanical Player/Opponent/Ghost Coach rigs, Grip Anatomy Studio,
 * Shuttlecock + VFX Manager, keyboard/mouse controls, Web Audio triggers,
 * and throttled 20Hz Zustand store synchronization.
 */
export class BadmintonEngine implements IBadmintonEngine {
  private container: HTMLElement | null = null;
  private renderer: THREE.WebGLRenderer | null = null;
  private resizeObserver: ResizeObserver | null = null;

  // Main Arena Scene & Subsystems
  private arenaScene: THREE.Scene | null = null;
  private arenaEnvMap: THREE.Texture | null = null;
  private gripEnvMap: THREE.Texture | null = null;
  private materials: CourtMaterialBundle | null = null;
  private stadium: StadiumBuildResult | null = null;
  private playerRig: CharacterRig | null = null;
  private opponentRig: CharacterRig | null = null;
  private ghostCoachRig: CharacterRig | null = null;
  private shuttleRenderer: ShuttleRenderer | null = null;
  private vfx: VFXManager | null = null;
  private cameraRig: CameraRig | null = null;

  // Dedicated 3D Grip Anatomy Studio
  private gripLab: GripLabRenderer | null = null;

  // Core Physics & Gameplay Simulation
  private readonly sim: SimulationController;

  // Loop & Timing State
  private rafId: number | null = null;
  private lastPerfTime = 0;
  private visualElapsedSec = 0;
  private lastStoreSyncMs = 0;
  private lastWidth = 0;
  private lastHeight = 0;
  private disposed = false;
  private mounted = false;

  // Engine UI/Visual Toggles
  private ghostCoachVisible = true;
  private ghostReferencePhase = 0;
  private activeHawkEye: HawkEyeData | null = null;
  private assistSettings: AssistSettings;

  // Input State (Keyboard + Mouse Raycast + Grip Drag)
  private readonly keysDown = new Set<string>();
  private queuedSplitStep = false;
  private queuedShot: ShotType | null = null;
  private queuedServe: 'serve_short' | 'serve_high' | null = null;
  private queuedGrip: GripType | null = null;
  private pointerAimWorld: CourtPoint | null = null;
  private pointerAimBias: CourtPoint = { x: 0, z: 0 };

  // Grip Lab 360° Drag State
  private isDraggingGrip = false;
  private lastDragX = 0;
  private lastDragY = 0;

  // Reusable Raycast Scratch Objects
  private readonly raycaster = new THREE.Raycaster();
  private readonly pointerNdc = new THREE.Vector2();
  private readonly floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private readonly rayHit = new THREE.Vector3();
  private readonly tmpRacketPos = new THREE.Vector3();
  private readonly ghostOffset = new THREE.Vector3(-0.92, 0, 0.14);
  private readonly zeroOffset = new THREE.Vector3(0, 0, 0);

  constructor() {
    const initialStore = useGameStore.getState();
    this.assistSettings = { ...initialStore.assistSettings };

    this.sim = new SimulationController({
      onSoundEvent: (event) => {
        soundEngine.play(event);
        const f = this.sim.getFrameState();

        if (event.type === 'net_cord') {
          this.stadium?.triggerNetRipple(
            f.shuttle.position.x,
            event.intensity ?? 0.9,
          );
        } else if (event.type === 'hit_smash') {
          this.cameraRig?.addShake(0.08 * (event.intensity ?? 0.9));
        } else if (event.type === 'split_step') {
          this.vfx?.spawnSplitStepBurst(f.player.position);
        } else if (event.type === 'crowd_cheer') {
          this.stadium?.triggerCrowdCheer(event.intensity ?? 1.0);
        }
      },

      onShotEvaluated: (evaluation) => {
        useGameStore.getState().recordShotEvaluation(evaluation);

        // Spawn impact VFX right at the player's racket stringbed!
        const impactPos = this.playerRig
          ? this.playerRig.getRacketHeadWorldPosition(this.tmpRacketPos)
          : new THREE.Vector3(
              this.sim.getFrameState().shuttle.position.x,
              Math.max(1.2, this.sim.getFrameState().shuttle.position.y),
              this.sim.getFrameState().shuttle.position.z,
            );

        this.vfx?.spawnImpactVFX(
          { x: impactPos.x, y: impactPos.y, z: impactPos.z },
          evaluation.grade,
          evaluation.shotType,
        );

        if (
          evaluation.shotType === 'smash' &&
          evaluation.shuttleSpeedKmh >= 260
        ) {
          this.cameraRig?.addShake(evaluation.grade === 'perfect' ? 0.13 : 0.08);
          this.stadium?.triggerCrowdCheer(0.75);
        }
        this.syncStoreImmediate();
      },

      onPointScored: (summary, score) => {
        const store = useGameStore.getState();
        store.setMatchScore(score);
        this.stadium?.updateScorePillar(
          score.playerPoints,
          score.opponentPoints,
          score.peakSmashKmh,
        );
        this.stadium?.triggerCrowdCheer(
          summary.winner === 'player' ? 1.25 : 0.55,
        );

        if (score.winner !== null) {
          store.recordMatchResult(
            score.winner === 'player',
            score.difficulty,
            score.peakSmashKmh,
          );
        }
        this.syncStoreImmediate();
      },

      onDrillCompleted: (progress) => {
        const store = useGameStore.getState();
        store.setDrillProgress(progress);
        const lesson = getLessonById(progress.lessonId);
        store.completeLesson(
          progress.lessonId,
          progress.averageScore,
          progress.earnedStars,
          lesson?.masteryRewards,
        );
        if (progress.earnedStars >= 1) {
          this.stadium?.triggerCrowdCheer(1.1);
        }
        this.syncStoreImmediate();
      },

      onTacticalStep: (_stepIdx, _totalSteps, _hintZh, completed) => {
        if (completed) {
          this.stadium?.triggerCrowdCheer(1.15);
        }
        this.syncStoreImmediate();
      },

      onHawkEyeReady: (data) => {
        useGameStore.getState().setHawkEye(data, false);
        this.syncStoreImmediate();
      },

      onCoachTip: (tip) => {
        useGameStore.getState().pushCoachTip(tip);
      },
    });

    this.sim.updateAssistSettings(this.assistSettings);
  }

  // ==========================================================================
  // Lifecycle: mount / resize / dispose
  // ==========================================================================

  public mount(container: HTMLElement): void {
    if (this.mounted) {
      this.dispose();
    }
    this.disposed = false;
    this.mounted = true;
    this.container = container;

    const width = Math.max(1, container.clientWidth || window.innerWidth);
    const height = Math.max(1, container.clientHeight || window.innerHeight);

    this.lastWidth = width;
    this.lastHeight = height;

    // 1. WebGLRenderer (ACESFilmic + PCFSoftShadowMap + High-DPI capped at 2x)
    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
      alpha: false,
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height, false);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.outputColorSpace = THREE.SRGBColorSpace;

    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.touchAction = 'none';
    container.innerHTML = '';
    container.appendChild(renderer.domElement);
    this.renderer = renderer;

    // 2. Procedural PBR Materials & PMREM Studio/Arena Environments
    this.materials = createCourtMaterials();
    this.arenaEnvMap = createArenaEnvironment(renderer);
    this.gripEnvMap = createGripStudioEnvironment(renderer);

    // 3. Main BWF Championship Arena Scene
    const arenaScene = new THREE.Scene();
    arenaScene.environment = this.arenaEnvMap;
    this.arenaScene = arenaScene;

    this.stadium = buildStadium(arenaScene, this.materials);

    // Player Rig (Vibrant Championship Gold & Obsidian BWF Jersey)
    this.playerRig = new CharacterRig(
      {
        jerseyColor: '#111827',
        accentColor: '#f59e0b',
        shortsColor: '#0f172a',
        racketAccent: '#f59e0b',
      },
      this.materials,
    );
    arenaScene.add(this.playerRig.root);

    // Opponent Rig (Default Crimson/Silver — auto-recolored per AI tier!)
    this.opponentRig = new CharacterRig(
      {
        jerseyColor: '#9f1239',
        accentColor: '#e2e8f0',
        shortsColor: '#18181b',
        racketAccent: '#38bdf8',
      },
      this.materials,
    );
    arenaScene.add(this.opponentRig.root);

    // Translucent Glowing Cyan 3D Ghost Coach (for Swing Lab demonstrations!)
    this.ghostCoachRig = new CharacterRig(
      {
        jerseyColor: '#38bdf8',
        accentColor: '#a5f3fc',
        isGhost: true,
      },
      this.materials,
    );
    this.ghostCoachRig.setVisible(false);
    arenaScene.add(this.ghostCoachRig.root);

    // Shuttlecock + VFX + Broadcast Camera & Bloom Post-Processing
    this.shuttleRenderer = new ShuttleRenderer(arenaScene);
    this.vfx = new VFXManager(arenaScene);
    this.cameraRig = new CameraRig(renderer, arenaScene, width, height);

    // 4. Dedicated 3D Grip Anatomy Studio Scene
    this.gripLab = new GripLabRenderer(this.gripEnvMap, this.materials);
    this.gripLab.resize(width, height);

    // Sync initial store settings
    const storeState = useGameStore.getState();
    this.cameraRig.setPreset(storeState.cameraPreset);
    this.gripLab.setGrip(storeState.selectedGripPreview);
    this.gripLab.setExplodedView(storeState.gripExplodedView);

    // 5. Bind Responsive ResizeObserver & Input Listeners
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver((entries) => {
        for (const entry of entries) {
          const w = Math.floor(entry.contentRect.width);
          const h = Math.floor(entry.contentRect.height);
          if (w > 0 && h > 0) {
            this.resize(w, h);
          }
        }
      });
      this.resizeObserver.observe(container);
    }

    this.attachListeners();

    // 6. Launch 60fps Animation Loop
    this.lastPerfTime = performance.now();
    this.rafId = requestAnimationFrame(this.loop);
  }

  public resize(width: number, height: number): void {
    if (!this.renderer || width <= 0 || height <= 0) return;
    if (width === this.lastWidth && height === this.lastHeight) return;
    this.lastWidth = width;
    this.lastHeight = height;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(width, height, false);
    this.cameraRig?.resize(width, height);
    this.gripLab?.resize(width, height);
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.mounted = false;

    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }

    this.detachListeners();
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;

    this.playerRig?.dispose();
    this.opponentRig?.dispose();
    this.ghostCoachRig?.dispose();
    this.shuttleRenderer?.dispose();
    this.vfx?.dispose();
    this.stadium?.dispose();
    this.gripLab?.dispose();
    this.cameraRig?.dispose();
    this.materials?.dispose();
    this.arenaEnvMap?.dispose();
    this.gripEnvMap?.dispose();

    if (this.renderer) {
      this.renderer.dispose();
      if (this.renderer.domElement.parentElement === this.container) {
        this.container?.removeChild(this.renderer.domElement);
      }
      this.renderer = null;
    }

    this.playerRig = null;
    this.opponentRig = null;
    this.ghostCoachRig = null;
    this.shuttleRenderer = null;
    this.vfx = null;
    this.stadium = null;
    this.gripLab = null;
    this.cameraRig = null;
    this.materials = null;
    this.arenaEnvMap = null;
    this.gripEnvMap = null;
    this.arenaScene = null;
    this.container = null;
  }

  // ==========================================================================
  // Mode & Camera Controls
  // ==========================================================================

  public setMode(mode: GameMode): void {
    this.activeHawkEye = null;
    this.sim.setMode(mode);
    useGameStore.getState().setMode(mode);

    if (mode === 'footwork_lab') {
      this.cameraRig?.setPreset('broadcast');
    } else if (mode === 'tactics_lab') {
      this.cameraRig?.setPreset('broadcast');
    } else if (mode === 'grip_lab') {
      const preview = useGameStore.getState().selectedGripPreview;
      this.gripLab?.setGrip(preview);
    }

    this.syncStoreImmediate();
  }

  public setCameraPreset(preset: CameraPreset): void {
    this.cameraRig?.setPreset(preset);
    useGameStore.getState().setCameraPreset(preset);
  }

  public setPaused(paused: boolean): void {
    this.sim.setPaused(paused);
    useGameStore.getState().setPaused(paused);
  }

  public setSlowMo(scale: number): void {
    this.sim.setSlowMo(scale);
    useGameStore.getState().setSlowMoScale(scale);
  }

  // ==========================================================================
  // Grip Lab Studio Controls
  // ==========================================================================

  public setGripPreview(grip: GripType): void {
    this.sim.setGripPreview(grip);
    this.gripLab?.setGrip(grip);
    useGameStore.getState().setSelectedGripPreview(grip);
  }

  public setGripExplodedView(exploded: boolean): void {
    this.gripLab?.setExplodedView(exploded);
    useGameStore.getState().setGripExplodedView(exploded);
  }

  /** Toggles bevel number/callout highlight intensity in Grip Lab. */
  public setGripBevelLabelsVisible(visible: boolean): void {
    this.gripLab?.setBevelLabelsVisible(visible);
  }

  /** Plays the live forearm pronation whip animation inside Grip Lab! */
  public triggerGripPronationDemo(): void {
    this.gripLab?.triggerPronationDemo();
  }

  public rotateGripPreview(deltaYaw: number, deltaPitch: number): void {
    this.gripLab?.rotate(deltaYaw, deltaPitch);
  }

  public startGripQuickDraw(): void {
    this.activeHawkEye = null;
    this.sim.startGripQuickDraw();
    useGameStore.getState().setMode('grip_lab');
    this.syncStoreImmediate();
  }

  // ==========================================================================
  // Swing Lab / Biomechanics Controls
  // ==========================================================================

  public startSwingDemo(shotType: ShotType, slowMoScale = 0.42): void {
    this.activeHawkEye = null;
    this.sim.startSwingDemo(shotType, slowMoScale);
    this.ghostCoachVisible = true;
    const store = useGameStore.getState();
    store.setMode('swing_lab');
    store.setSelectedSwingShot(shotType);
    store.setSlowMoScale(slowMoScale);
    this.syncStoreImmediate();
  }

  public focusBiomechPhase(phase: BiomechanicsJointId | null): void {
    this.sim.focusBiomechPhase(phase);
    useGameStore.getState().setActiveBiomechPhase(phase);
  }

  /** Toggles visibility of the translucent glowing 3D Ghost Coach in Swing Lab. */
  public setGhostCoachVisible(visible: boolean): void {
    this.ghostCoachVisible = visible;
    if (!visible) {
      this.ghostCoachRig?.setVisible(false);
      // If user turns off Ghost Coach while inside a pure slow-mo demo, return cleanly to interactive swing drill!
      if (this.sim.getFrameState().ghostDemoActive) {
        this.sim.setSlowMo(1.0);
        useGameStore.getState().setSlowMoScale(1.0);
        this.sim.startSwingDrill(useGameStore.getState().selectedSwingShot);
        this.syncStoreImmediate();
      }
    }
  }

  /** Cleanly restarts whichever active session (match / tactics / quick-draw / drill) is running. */
  public restartActiveSession(): void {
    this.activeHawkEye = null;
    this.sim.setPaused(false);
    const store = useGameStore.getState();
    store.setPaused(false);
    store.closeHawkEyeModal();

    if (store.mode === 'match') {
      this.startMatch(store.selectedDifficulty, store.selectedPointsToWin);
    } else if (store.mode === 'tactics_lab' && store.activeMissionId) {
      this.startTacticalMission(store.activeMissionId);
    } else if (store.mode === 'grip_lab') {
      this.startGripQuickDraw();
    } else {
      this.restartDrill();
    }
  }

  /** Toggles visibility of Tactical Vision court heat-zones & curved 3D arrows. */
  public setTacticalVisionVisible(visible: boolean): void {
    this.vfx?.setTacticalVisionVisible(visible);
  }

  // ==========================================================================
  // Curriculum, Drill & Tactics Launchers
  // ==========================================================================

  public startLesson(lessonId: string): void {
    this.activeHawkEye = null;
    const lesson = getLessonById(lessonId);
    this.sim.startLesson(lessonId);

    const store = useGameStore.getState();
    store.setActiveLesson(lessonId, 0);
    if (lesson) {
      store.setMode(lesson.mode);
      if (lesson.featuredShot) {
        store.setSelectedSwingShot(lesson.featuredShot);
      }
      if (lesson.recommendedGrip) {
        this.gripLab?.setGrip(lesson.recommendedGrip);
        store.setSelectedGripPreview(lesson.recommendedGrip);
      }
      if (lesson.tacticalMissionId) {
        store.setActiveMission(lesson.tacticalMissionId);
        const mission = getTacticalMission(lesson.tacticalMissionId);
        if (mission) this.applyOpponentTierStyle(mission.aiDifficulty);
      }
    }
    this.syncStoreImmediate();
  }

  public startDrill(lessonId: string): void {
    this.startLesson(lessonId);
  }

  public restartDrill(): void {
    this.activeHawkEye = null;
    this.sim.restartDrill();
    this.syncStoreImmediate();
  }

  public startTacticalMission(missionId: string): void {
    this.activeHawkEye = null;
    this.sim.startTacticalMission(missionId);
    const mission = getTacticalMission(missionId);
    if (mission) {
      this.applyOpponentTierStyle(mission.aiDifficulty);
    }
    const store = useGameStore.getState();
    store.setActiveMission(missionId);
    store.setMode('tactics_lab');
    this.syncStoreImmediate();
  }

  // ==========================================================================
  // Match & Hawk-Eye Controls
  // ==========================================================================

  public startMatch(
    difficulty: AIDifficulty,
    pointsToWin: MatchPointTarget = 11,
  ): void {
    this.activeHawkEye = null;
    this.applyOpponentTierStyle(difficulty);
    this.sim.startMatch(difficulty, pointsToWin);
    this.stadium?.updateScorePillar(0, 0, 0);

    const store = useGameStore.getState();
    store.setSelectedDifficulty(difficulty);
    store.setSelectedPointsToWin(pointsToWin);
    store.setMode('match');
    this.syncStoreImmediate();
  }

  public triggerHawkEyeReplay(data?: HawkEyeData): void {
    const resolved =
      data ??
      this.sim.getLastHawkEyeData() ??
      useGameStore.getState().hawkEye;
    if (!resolved) return;

    this.activeHawkEye = resolved;
    this.sim.setPaused(true);
    this.cameraRig?.resetHawkEyeTimer();
    useGameStore.getState().setHawkEye(resolved, true);
    soundEngine.play({
      type: resolved.call === 'IN' ? 'perfect_chime' : 'crowd_gasp',
      intensity: 0.85,
    });
  }

  public exitHawkEyeReplay(): void {
    if (!this.activeHawkEye) return;
    this.activeHawkEye = null;
    this.sim.setPaused(false);
    useGameStore.getState().closeHawkEyeModal();
    useGameStore.getState().setPaused(false);
  }

  // ==========================================================================
  // Direct Gameplay Actions & Settings
  // ==========================================================================

  public triggerShot(shotType: ShotType, aimBias?: CourtPoint): void {
    soundEngine.unlock();
    this.sim.triggerShot(shotType, aimBias ?? this.pointerAimBias);
  }

  public selectGrip(grip: GripType): void {
    soundEngine.unlock();
    this.sim.selectGrip(grip);
    if (this.sim.getFrameState().mode === 'grip_lab') {
      this.gripLab?.setGrip(grip);
      useGameStore.getState().setSelectedGripPreview(grip);
    }
  }

  public triggerSplitStep(): void {
    soundEngine.unlock();
    this.sim.triggerSplitStep();
  }

  public updateAssistSettings(settings: Partial<AssistSettings>): void {
    this.assistSettings = { ...this.assistSettings, ...settings };
    this.sim.updateAssistSettings(this.assistSettings);
    useGameStore.getState().updateAssistSettings(settings);
  }

  public getFrameState(): SimulationFrameState {
    return this.sim.getFrameState();
  }

  // ==========================================================================
  // Core 60fps Main Animation & Render Loop
  // ==========================================================================

  private readonly loop = (nowMs: number): void => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.loop);

    const rawDt = Math.min(0.05, Math.max(0.001, (nowMs - this.lastPerfTime) / 1000));
    this.lastPerfTime = nowMs;
    this.visualElapsedSec += rawDt;

    // 1. Gather Keyboard + Mouse Inputs & Step Physics Simulation
    const input = this.consumeInputCommand();
    const frame = this.sim.step(rawDt, input);

    // 2. Render Either Grip Anatomy Studio OR Main BWF Championship Arena
    if (frame.mode === 'grip_lab' && this.gripLab && this.cameraRig) {
      this.gripLab.update(rawDt, this.visualElapsedSec);
      this.cameraRig.render(this.gripLab.scene, this.gripLab.camera);
    } else if (this.arenaScene && this.cameraRig) {
      const simVisualDt = frame.paused ? 0 : rawDt * frame.slowMoScale;

      // Update Stadium (LED banners, net ripples, cheering spectators)
      this.stadium?.update(rawDt, this.visualElapsedSec);

      // Update Player & Opponent Biomechanical Rigs
      const showChain =
        this.assistSettings.showKineticChainVectors &&
        (frame.mode === 'swing_lab' || frame.ghostDemoActive);
      const highlightOverride =
        frame.activeBiomechPhase !== null
          ? frame.activeBiomechPhase
          : undefined;

      this.playerRig?.updateFromState(frame.player, Math.max(0.004, simVisualDt || rawDt), this.visualElapsedSec, {
        highlightJointOverride: highlightOverride,
        showKineticChain: showChain,
        worldOffset: this.zeroOffset,
      });

      this.opponentRig?.updateFromState(frame.opponent, Math.max(0.004, simVisualDt || rawDt), this.visualElapsedSec, {
        showKineticChain: false,
        worldOffset: this.zeroOffset,
      });

      // Update Holographic 3D Ghost Coach in Swing Lab!
      this.updateGhostCoach(frame, rawDt);

      // Update Camera Rig first so shuttle ribbon faces fresh camera position!
      this.cameraRig.update(
        frame,
        this.activeHawkEye,
        rawDt,
        this.visualElapsedSec,
      );

      // Update Shuttlecock + Velocity Ribbon + Ground Contact Shadow
      this.shuttleRenderer?.update(frame.shuttle, this.cameraRig.camera, simVisualDt);

      // Update VFX (Landing bullseye, Aim reticle, 6-Point Holo-Court, Tactical Vision, Hawk-Eye)
      this.vfx?.update(
        frame,
        this.assistSettings,
        this.pointerAimWorld,
        this.activeHawkEye,
        rawDt,
        this.visualElapsedSec,
      );

      // Render Arena via EffectComposer (RenderPass -> UnrealBloomPass -> OutputPass)
      this.cameraRig.render(this.arenaScene, this.cameraRig.camera);
    }

    // 3. Throttled ~20Hz Zustand HUD Telemetry Sync
    if (nowMs - this.lastStoreSyncMs >= 50) {
      this.lastStoreSyncMs = nowMs;
      useGameStore.getState().syncFromSimulationFrame(frame);
    }
  };

  /**
   * Drives the translucent glowing cyan 3D Ghost Coach during Swing Lab:
   * - In Demo mode: overlays textbook form cleanly beside the player with full kinetic-chain halos
   * - In Interactive Swing Drill mode: stands calmly beside the player looping a slow-mo textbook swing reference!
   */
  private updateGhostCoach(frame: SimulationFrameState, rawDt: number): void {
    if (!this.ghostCoachRig) return;

    const shouldShow =
      this.ghostCoachVisible &&
      (frame.ghostDemoActive || frame.mode === 'swing_lab') &&
      !this.activeHawkEye;

    this.ghostCoachRig.setVisible(shouldShow);
    if (!shouldShow) return;

    if (frame.ghostDemoActive) {
      this.ghostCoachRig.setGhostOpacity(0.68);
      this.ghostCoachRig.updateFromState(
        frame.player,
        rawDt * frame.slowMoScale,
        this.visualElapsedSec,
        {
          highlightJointOverride: frame.activeBiomechPhase ?? frame.player.activeChainJoint,
          showKineticChain: true,
          worldOffset: this.ghostOffset,
        },
      );
      return;
    }

    // Interactive Swing Lab side-by-side holographic coach looping textbook shot
    this.ghostReferencePhase = (this.ghostReferencePhase + rawDt * 0.42) % 1;
    const p = this.ghostReferencePhase;
    const activeShot = useGameStore.getState().selectedSwingShot;
    const chainJoint: BiomechanicsJointId =
      p < 0.18
        ? 'feet_push'
        : p < 0.34
          ? 'hip_turn'
          : p < 0.5
            ? 'shoulder_turn'
            : p < 0.66
              ? 'elbow_lead'
              : 'forearm_pronation';

    const synthState: AthleteState = {
      side: 'player',
      position: {
        x: Math.max(-2.1, frame.player.position.x - 1.15),
        y: 0,
        z: frame.player.position.z + 0.15,
      },
      velocity: { x: 0, y: 0, z: 0 },
      facingAngle: 0,
      stance: 'ready',
      grip: activeShot === 'serve_short' ? 'backhand' : 'forehand',
      splitStepWindow: false,
      splitStepTriggered: false,
      splitStepBoostRemaining: 0,
      lungeVector: { x: 0, y: 0, z: 0 },
      swingPhase:
        p < 0.2
          ? 'prep'
          : p < 0.38
            ? 'backswing'
            : p < 0.58
              ? 'acceleration'
              : p < 0.72
                ? 'impact'
                : 'follow_through',
      swingType: activeShot,
      swingProgress: p,
      activeChainJoint: chainJoint,
      stamina: 100,
      balance: 100,
      reachTarget: null,
      isRecoveringToBase: false,
    };

    this.ghostCoachRig.setGhostOpacity(0.45);
    this.ghostCoachRig.updateFromState(
      synthState,
      rawDt,
      this.visualElapsedSec,
      {
        highlightJointOverride:
          frame.activeBiomechPhase ?? chainJoint,
        showKineticChain: this.assistSettings.showKineticChainVectors,
      },
    );
  }

  private applyOpponentTierStyle(difficulty: AIDifficulty): void {
    const profile = getOpponentByDifficulty(difficulty);
    if (profile && this.opponentRig) {
      this.opponentRig.setJerseyColors(
        profile.jerseyColor,
        profile.accentColor,
      );
    }
  }

  private syncStoreImmediate(): void {
    this.lastStoreSyncMs = performance.now();
    useGameStore.getState().syncFromSimulationFrame(this.sim.getFrameState());
  }

  // ==========================================================================
  // Keyboard, Mouse Raycast Aiming & Grip Lab Drag Input Wiring
  // ==========================================================================

  private consumeInputCommand(): Partial<InputCommand> {
    let moveX = 0;
    let moveZ = 0;

    if (this.keysDown.has('KeyA') || this.keysDown.has('ArrowLeft')) moveX -= 1;
    if (this.keysDown.has('KeyD') || this.keysDown.has('ArrowRight')) moveX += 1;
    if (this.keysDown.has('KeyW') || this.keysDown.has('ArrowUp')) moveZ -= 1;
    if (this.keysDown.has('KeyS') || this.keysDown.has('ArrowDown')) moveZ += 1;

    const len = Math.hypot(moveX, moveZ);
    if (len > 1) {
      moveX /= len;
      moveZ /= len;
    }

    const cmd: Partial<InputCommand> = {
      moveX,
      moveZ,
      splitStepPressed: this.queuedSplitStep,
      shotTrigger: this.queuedShot,
      serveTrigger: this.queuedServe,
      gripSelect: this.queuedGrip,
      aimDirection: { ...this.pointerAimBias },
    };

    this.queuedSplitStep = false;
    this.queuedShot = null;
    this.queuedServe = null;
    this.queuedGrip = null;

    return cmd;
  }

  /** Context-aware shot resolver for primary/secondary/finesse bindings (J/K/L & Mouse clicks). */
  private resolveContextShot(
    intent: 'primary' | 'power' | 'finesse',
  ): { shot: ShotType; serve: 'serve_short' | 'serve_high' | null } {
    const frame = this.sim.getFrameState();
    const isPlayerServing =
      frame.mode === 'match' &&
      frame.matchScore !== null &&
      frame.matchScore.isServing &&
      frame.matchScore.server === 'player';

    if (isPlayerServing) {
      if (intent === 'finesse') {
        return { shot: 'serve_short', serve: 'serve_short' };
      }
      return { shot: 'serve_high', serve: 'serve_high' };
    }

    const nearNet = frame.player.position.z < 2.35;
    const shuttleHigh = frame.shuttle.position.y > 1.75;
    const shuttleMid =
      frame.shuttle.position.y >= 1.15 && frame.shuttle.position.y <= 1.85;

    if (intent === 'power') {
      if (nearNet) return { shot: 'net_kill', serve: null };
      if (shuttleMid && frame.player.position.z < 4.2) {
        return { shot: 'drive', serve: null };
      }
      return { shot: 'smash', serve: null };
    }

    if (intent === 'finesse') {
      if (nearNet) return { shot: 'net_spin', serve: null };
      return { shot: 'drop', serve: null };
    }

    // Primary intent (J / Left Click): High clear from rear/mid, or defensive lift near net!
    if (nearNet && !shuttleHigh) return { shot: 'lift', serve: null };
    return { shot: 'clear', serve: null };
  }

  private attachListeners(): void {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onWindowBlur);

    const dom = this.renderer?.domElement;
    if (!dom) return;
    dom.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    dom.addEventListener('wheel', this.onWheel, { passive: false });
    dom.addEventListener('contextmenu', this.onContextMenu);
  }

  private detachListeners(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onWindowBlur);

    const dom = this.renderer?.domElement;
    if (dom) {
      dom.removeEventListener('pointerdown', this.onPointerDown);
      dom.removeEventListener('wheel', this.onWheel);
      dom.removeEventListener('contextmenu', this.onContextMenu);
    }
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
  }

  private readonly onWindowBlur = (): void => {
    this.keysDown.clear();
    this.isDraggingGrip = false;
  };

  private readonly onContextMenu = (e: MouseEvent): void => {
    e.preventDefault();
  };

  private readonly onKeyDown = (e: KeyboardEvent): void => {
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

    soundEngine.unlock();
    this.keysDown.add(e.code);

    if (
      e.code === 'Space' ||
      e.code === 'ArrowUp' ||
      e.code === 'ArrowDown' ||
      e.code === 'ArrowLeft' ||
      e.code === 'ArrowRight'
    ) {
      e.preventDefault();
    }

    if (e.repeat) return;

    const frame = this.sim.getFrameState();

    // Split-step (Space)
    if (e.code === 'Space') {
      this.queuedSplitStep = true;
      return;
    }

    // Grip Switch Keys (Q / E / R / T)
    if (e.code === 'KeyQ') {
      this.queuedGrip = 'forehand';
      if (frame.mode === 'grip_lab') this.setGripPreview('forehand');
      return;
    }
    if (e.code === 'KeyE') {
      this.queuedGrip = 'backhand';
      if (frame.mode === 'grip_lab') this.setGripPreview('backhand');
      return;
    }
    if (e.code === 'KeyR') {
      this.queuedGrip = 'panhandle';
      if (frame.mode === 'grip_lab') this.setGripPreview('panhandle');
      return;
    }
    if (e.code === 'KeyT') {
      this.queuedGrip = 'bevel';
      if (frame.mode === 'grip_lab') this.setGripPreview('bevel');
      return;
    }

    // Context-aware shot bindings (J / K / L)
    if (e.code === 'KeyJ') {
      const res = this.resolveContextShot('primary');
      this.queuedShot = res.shot;
      this.queuedServe = res.serve;
      return;
    }
    if (e.code === 'KeyK') {
      const res = this.resolveContextShot('power');
      this.queuedShot = res.shot;
      this.queuedServe = res.serve;
      return;
    }
    if (e.code === 'KeyL') {
      const res = this.resolveContextShot('finesse');
      this.queuedShot = res.shot;
      this.queuedServe = res.serve;
      return;
    }

    // Direct textbook shot keys (1–6)
    if (e.code === 'Digit1') {
      this.queuedShot = 'clear';
      return;
    }
    if (e.code === 'Digit2') {
      this.queuedShot = 'drop';
      return;
    }
    if (e.code === 'Digit3') {
      this.queuedShot = 'smash';
      return;
    }
    if (e.code === 'Digit4') {
      this.queuedShot = 'net_spin';
      return;
    }
    if (e.code === 'Digit5') {
      this.queuedShot = 'drive';
      return;
    }
    if (e.code === 'Digit6') {
      this.queuedShot = 'lift';
      return;
    }

    // Cycle Broadcast Camera (C)
    if (e.code === 'KeyC' && frame.mode !== 'grip_lab') {
      const next = this.cameraRig?.cyclePreset();
      if (next) {
        useGameStore.getState().setCameraPreset(next);
        soundEngine.play({ type: 'ui_click' });
      }
      return;
    }

    // Hawk-Eye Replay Trigger / Exit (H)
    if (e.code === 'KeyH') {
      if (this.activeHawkEye) {
        this.exitHawkEyeReplay();
      } else {
        this.triggerHawkEyeReplay();
      }
      return;
    }

    // Escape closes Hawk-Eye or toggles Pause during active modes
    if (e.code === 'Escape') {
      if (this.activeHawkEye) {
        this.exitHawkEyeReplay();
      } else if (
        frame.mode !== 'menu' &&
        frame.mode !== 'academy' &&
        frame.mode !== 'grip_lab'
      ) {
        this.setPaused(!frame.paused);
      }
    }
  };

  private readonly onKeyUp = (e: KeyboardEvent): void => {
    this.keysDown.delete(e.code);
  };

  private readonly onPointerDown = (e: PointerEvent): void => {
    soundEngine.unlock();
    const frame = this.sim.getFrameState();

    // Grip Lab: initiate 360° interactive drag orbit
    if (frame.mode === 'grip_lab') {
      this.isDraggingGrip = true;
      this.lastDragX = e.clientX;
      this.lastDragY = e.clientY;
      return;
    }

    // Ignore clicks on menu / academy background canvas
    if (frame.mode === 'menu' || frame.mode === 'academy' || this.activeHawkEye) {
      return;
    }

    this.updateMouseAim(e.clientX, e.clientY);

    // Left Click = Clear/Lift (Shift + Left Click = Drop/Net Spin), Right Click = Smash/Net Kill/Drive!
    if (e.button === 0) {
      const res = this.resolveContextShot(e.shiftKey ? 'finesse' : 'primary');
      this.queuedShot = res.shot;
      this.queuedServe = res.serve;
    } else if (e.button === 2) {
      const res = this.resolveContextShot('power');
      this.queuedShot = res.shot;
      this.queuedServe = res.serve;
    }
  };

  private readonly onPointerMove = (e: PointerEvent): void => {
    const frame = this.sim.getFrameState();

    if (frame.mode === 'grip_lab') {
      if (this.isDraggingGrip && this.gripLab) {
        const dx = e.clientX - this.lastDragX;
        const dy = e.clientY - this.lastDragY;
        this.lastDragX = e.clientX;
        this.lastDragY = e.clientY;
        this.gripLab.rotate(dx * 0.011, dy * 0.009);
      }
      return;
    }

    if (frame.mode !== 'menu' && frame.mode !== 'academy') {
      this.updateMouseAim(e.clientX, e.clientY);
    }
  };

  private readonly onPointerUp = (): void => {
    this.isDraggingGrip = false;
  };

  private readonly onWheel = (e: WheelEvent): void => {
    if (this.sim.getFrameState().mode === 'grip_lab' && this.gripLab) {
      e.preventDefault();
      this.gripLab.zoom(e.deltaY * 0.0028);
    }
  };

  /** Projects screen cursor onto opponent court floor (Y=0) for tactile 3D crosshair & shot aiming! */
  private updateMouseAim(clientX: number, clientY: number): void {
    const dom = this.renderer?.domElement;
    const cam = this.cameraRig?.camera;
    if (!dom || !cam) return;

    const rect = dom.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    this.pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;

    this.raycaster.setFromCamera(this.pointerNdc, cam);
    if (this.raycaster.ray.intersectPlane(this.floorPlane, this.rayHit)) {
      const clampedX = THREE.MathUtils.clamp(
        this.rayHit.x,
        -COURT.SINGLES_HALF_WIDTH + 0.12,
        COURT.SINGLES_HALF_WIDTH - 0.12,
      );
      const clampedZ = THREE.MathUtils.clamp(
        this.rayHit.z,
        -COURT.HALF_LENGTH + 0.18,
        -0.45,
      );

      this.pointerAimWorld = { x: clampedX, z: clampedZ };
      // Match shotSolver.resolveShotTarget convention: aimZ=-1 deep (-6.5m), aimZ=+1 short (-0.5m)
      this.pointerAimBias = {
        x: THREE.MathUtils.clamp(clampedX / 2.24, -1, 1),
        z: THREE.MathUtils.clamp((clampedZ + 3.5) / 3.05, -1, 1),
      };
    }
  }
}
