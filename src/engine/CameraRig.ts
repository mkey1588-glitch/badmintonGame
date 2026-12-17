import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import type {
  CameraPreset,
  HawkEyeData,
  SimulationFrameState,
} from '../types/game';

/**
 * Broadcast Camera Rig & Post-Processing Pipeline:
 * - Smooth spring-damped transitions across 5 camera presets + Menu Hero Orbit + Hawk-Eye Macro Zoom
 * - Subtle impact micro-shake on heavy smashes
 * - Tuned EffectComposer (RenderPass -> high-threshold UnrealBloomPass -> OutputPass)
 *   seamlessly switching between Arena Scene and Grip Lab Studio Scene.
 */
export class CameraRig {
  public readonly camera: THREE.PerspectiveCamera;
  public readonly composer: EffectComposer;

  private readonly renderPass: RenderPass;
  private readonly bloomPass: UnrealBloomPass;
  private readonly outputPass: OutputPass;

  private preset: CameraPreset = 'broadcast';
  private hawkEyeElapsed = 0;

  private readonly currentPos = new THREE.Vector3(0, 6.8, 11.8);
  private readonly currentLook = new THREE.Vector3(0, 1.0, -0.8);
  private readonly targetPos = new THREE.Vector3(0, 6.8, 11.8);
  private readonly targetLook = new THREE.Vector3(0, 1.0, -0.8);
  private readonly shakeOffset = new THREE.Vector3();

  private shakeIntensity = 0;
  private currentFov = 44;
  private targetFov = 44;

  constructor(
    renderer: THREE.WebGLRenderer,
    arenaScene: THREE.Scene,
    width: number,
    height: number,
  ) {
    const safeW = Math.max(1, width);
    const safeH = Math.max(1, height);

    this.camera = new THREE.PerspectiveCamera(44, safeW / safeH, 0.1, 140);
    this.camera.position.copy(this.currentPos);
    this.camera.lookAt(this.currentLook);

    this.composer = new EffectComposer(renderer);
    this.composer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.composer.setSize(safeW, safeH);

    this.renderPass = new RenderPass(arenaScene, this.camera);
    this.composer.addPass(this.renderPass);

    // High-threshold selective bloom: ONLY bright emissives, smash trails, floodlights & halos glow!
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(safeW, safeH),
      0.34, // strength
      0.42, // radius
      0.88, // threshold
    );
    this.composer.addPass(this.bloomPass);

    this.outputPass = new OutputPass();
    this.composer.addPass(this.outputPass);
  }

  public setPreset(preset: CameraPreset): void {
    this.preset = preset;
  }

  public getPreset(): CameraPreset {
    return this.preset;
  }

  /** Cycles cleanly through playable court broadcast camera presets (C key). */
  public cyclePreset(): CameraPreset {
    const order: CameraPreset[] = [
      'broadcast',
      'pro_chase',
      'tactical_top',
      'action_closeup',
    ];
    const idx = order.indexOf(this.preset);
    const next = order[(idx + 1) % order.length];
    this.preset = next;
    return next;
  }

  /** Adds crisp damped micro-shake (e.g., on >240 km/h smashes). */
  public addShake(amount: number): void {
    this.shakeIntensity = Math.min(0.28, this.shakeIntensity + amount);
  }

  public resetHawkEyeTimer(): void {
    this.hawkEyeElapsed = 0;
  }

  public resize(width: number, height: number): void {
    if (width <= 0 || height <= 0) return;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.composer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.composer.setSize(width, height);
    this.bloomPass.resolution.set(width, height);
  }

  /** Updates arena camera framing with smooth spring damping. */
  public update(
    frame: SimulationFrameState,
    hawkEyeActive: HawkEyeData | null,
    dt: number,
    elapsedSec: number,
  ): void {
    const px = frame.player.position.x;
    const pz = frame.player.position.z;
    const sx = frame.shuttle.position.x;
    const sy = frame.shuttle.position.y;
    const sz = frame.shuttle.position.z;

    let lambdaPos = 6.2;
    let lambdaLook = 8.0;

    if (hawkEyeActive) {
      // Dramatic BWF Hawk-Eye Macro Ground Line Inspection Camera!
      this.hawkEyeElapsed += dt;
      const ix = hawkEyeActive.impactPoint.x;
      const iz = hawkEyeActive.impactPoint.z;
      const orbitA = 0.55 + Math.sin(this.hawkEyeElapsed * 0.55) * 0.45;
      const dist = THREE.MathUtils.lerp(
        2.35,
        1.12,
        Math.min(1, this.hawkEyeElapsed * 0.85),
      );

      this.targetPos.set(
        ix + Math.sin(orbitA) * dist,
        0.58 + (dist - 1.12) * 0.25,
        iz + Math.cos(orbitA) * dist * (iz >= 0 ? 1 : -1),
      );
      this.targetLook.set(ix, 0.05, iz);
      this.targetFov = 32;
      lambdaPos = 5.0;
      lambdaLook = 7.5;
    } else if (frame.mode === 'menu' || frame.mode === 'academy') {
      // Sweeping BWF World Tour Championship Hero Orbit over live demo rally!
      const angle = elapsedSec * 0.14;
      this.targetPos.set(
        Math.sin(angle) * 11.4,
        5.1 + Math.sin(elapsedSec * 0.25) * 0.85,
        Math.cos(angle) * 12.6,
      );
      this.targetLook.set(0, 1.25, 0);
      this.targetFov = 42;
      lambdaPos = 3.2;
      lambdaLook = 4.0;
    } else {
      switch (this.preset) {
        case 'pro_chase': {
          // Immersive behind-the-shoulder pro action view
          const followX = THREE.MathUtils.clamp(px * 0.62 + sx * 0.15, -2.5, 2.5);
          const followZ = Math.max(8.2, pz + 4.9);
          this.targetPos.set(followX, 3.35, followZ);
          this.targetLook.set(
            THREE.MathUtils.clamp(sx * 0.35 + px * 0.25, -2.2, 2.2),
            1.1 + Math.min(1.1, sy * 0.14),
            Math.min(-1.2, sz * 0.35 - 1.4),
          );
          this.targetFov = 48;
          lambdaPos = 7.2;
          lambdaLook = 9.0;
          break;
        }
        case 'tactical_top': {
          // Elevated coach birds-eye view for 6-Point Footwork & Tactical Vision!
          this.targetPos.set(px * 0.18, 12.4, 7.6);
          this.targetLook.set(0, 0.2, 0.5);
          this.targetFov = 44;
          lambdaPos = 5.5;
          lambdaLook = 6.5;
          break;
        }
        case 'action_closeup': {
          // Biomechanical side-3/4 coaching camera framing athlete + Ghost Coach!
          this.targetPos.set(px + 3.45, 2.05, pz + 2.55);
          this.targetLook.set(px + 0.15, 1.32, pz - 0.55);
          this.targetFov = 40;
          lambdaPos = 6.5;
          lambdaLook = 8.0;
          break;
        }
        case 'broadcast':
        case 'grip_inspect':
        default: {
          // Iconic BWF Super 1000 TV Elevated Broadcast Camera
          const panX = THREE.MathUtils.clamp(px * 0.24 + sx * 0.12, -1.35, 1.35);
          const zoomBias =
            frame.mode === 'footwork_lab' ? 0.85 : frame.mode === 'swing_lab' ? -0.4 : 0;
          this.targetPos.set(panX, 6.75 + zoomBias * 0.5, 11.65 + zoomBias);
          this.targetLook.set(
            THREE.MathUtils.clamp(sx * 0.18 + px * 0.16, -1.2, 1.2),
            0.95 + Math.min(0.65, sy * 0.08),
            frame.mode === 'footwork_lab' ? 1.55 : -0.65,
          );
          this.targetFov = 43;
          lambdaPos = 5.8;
          lambdaLook = 7.2;
          break;
        }
      }
    }

    const alphaPos = 1 - Math.exp(-lambdaPos * dt);
    const alphaLook = 1 - Math.exp(-lambdaLook * dt);
    this.currentPos.lerp(this.targetPos, alphaPos);
    this.currentLook.lerp(this.targetLook, alphaLook);

    if (Math.abs(this.currentFov - this.targetFov) > 0.02) {
      this.currentFov = THREE.MathUtils.lerp(this.currentFov, this.targetFov, alphaPos);
      this.camera.fov = this.currentFov;
      this.camera.updateProjectionMatrix();
    }

    // Damped impact camera micro-shake
    if (this.shakeIntensity > 0.001) {
      this.shakeOffset.set(
        (Math.random() - 0.5) * 2 * this.shakeIntensity,
        (Math.random() - 0.5) * 2 * this.shakeIntensity,
        (Math.random() - 0.5) * this.shakeIntensity,
      );
      this.shakeIntensity *= Math.exp(-13 * dt);
    } else {
      this.shakeIntensity = 0;
      this.shakeOffset.set(0, 0, 0);
    }

    this.camera.position.copy(this.currentPos).add(this.shakeOffset);
    this.camera.lookAt(this.currentLook);
  }

  /** Renders either the main Arena scene or the Grip Lab studio scene through Bloom + ACES. */
  public render(activeScene: THREE.Scene, activeCamera: THREE.Camera): void {
    this.renderPass.scene = activeScene;
    this.renderPass.camera = activeCamera;
    this.composer.render();
  }

  public dispose(): void {
    this.bloomPass.dispose();
    this.outputPass.dispose();
    this.composer.dispose();
  }
}
