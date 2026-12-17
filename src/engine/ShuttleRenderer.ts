import * as THREE from 'three';
import type { ShuttleState } from '../types/game';

const MAX_TRAIL_POINTS = 36;

/** Soft radial gradient texture for the shuttle ground-contact depth shadow. */
function createGroundShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const c = size / 2;
  const grad = ctx.createRadialGradient(c, c, 2, c, c, c);
  grad.addColorStop(0, 'rgba(2, 8, 6, 0.72)');
  grad.addColorStop(0.55, 'rgba(2, 8, 6, 0.34)');
  grad.addColorStop(1, 'rgba(2, 8, 6, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(canvas);
}

/**
 * High-Craft 3D Feather Shuttlecock Renderer:
 * - Leather-wrapped cork dome + tournament crimson/gold rim band
 * - 16 individually angled tapered translucent feathers + stitch rings
 * - Velocity-aligned orientation + axial spin
 * - Dynamic camera-aligned triangle-strip ribbon trail (cyan -> molten gold/crimson on >240km/h smashes!)
 * - Altitude-scaled ground shadow blob for crisp 3D depth perception
 */
export class ShuttleRenderer {
  public readonly root: THREE.Group;

  private readonly shuttleGroup: THREE.Group;
  private readonly spinGroup: THREE.Group;
  private readonly groundShadow: THREE.Mesh;
  private readonly groundShadowMat: THREE.MeshBasicMaterial;

  // Dynamic ribbon trail mesh
  private readonly trailGeometry: THREE.BufferGeometry;
  private readonly trailPositions: Float32Array;
  private readonly trailColors: Float32Array;
  private readonly trailMesh: THREE.Mesh;
  private readonly trailMat: THREE.MeshBasicMaterial;

  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly materials: THREE.Material[] = [];
  private readonly textures: THREE.Texture[] = [];

  // Reusable math temporaries (zero per-frame allocations!)
  private readonly tmpNose = new THREE.Vector3(0, -1, 0);
  private readonly tmpDir = new THREE.Vector3();
  private readonly tmpQuat = new THREE.Quaternion();
  private readonly tmpCamDir = new THREE.Vector3();
  private readonly tmpTangent = new THREE.Vector3();
  private readonly tmpSide = new THREE.Vector3();
  private readonly tmpPtA = new THREE.Vector3();
  private readonly tmpPtB = new THREE.Vector3();
  private readonly tmpColorStart = new THREE.Color();
  private readonly tmpColorEnd = new THREE.Color();
  private readonly tmpColorMix = new THREE.Color();

  private axialSpinAngle = 0;

  constructor(scene: THREE.Scene) {
    this.root = new THREE.Group();
    this.root.name = 'ShuttleRendererRoot';
    scene.add(this.root);

    const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      this.geometries.push(g);
      return g;
    };
    const trackMat = <T extends THREE.Material>(m: T): T => {
      this.materials.push(m);
      return m;
    };

    // ========================================================================
    // 1. 3D Feather Shuttlecock Geometry
    // Local convention: Cork nose points along -Y, feather skirt flares toward +Y.
    // Scaled ~1.85x physical size for crisp broadcast readability.
    // ========================================================================
    this.shuttleGroup = new THREE.Group();
    this.shuttleGroup.scale.setScalar(1.85);
    this.root.add(this.shuttleGroup);

    this.spinGroup = new THREE.Group();
    this.shuttleGroup.add(this.spinGroup);

    const corkMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xfefefe,
        roughness: 0.36,
        metalness: 0.04,
        emissive: 0x303840,
        emissiveIntensity: 0.35, // Ensures crystal visibility against dark stadium stands!
      }),
    );
    const bandMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xe11d48, // BWF Championship Crimson tape
        roughness: 0.4,
        metalness: 0.2,
      }),
    );
    const goldBandMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xf59e0b,
        roughness: 0.3,
        metalness: 0.7,
      }),
    );
    const featherMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: 0xdbeafe,
        emissiveIntensity: 0.48,
        roughness: 0.55,
        metalness: 0.02,
        transparent: true,
        opacity: 0.9,
        side: THREE.DoubleSide,
      }),
    );
    const stemMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xf1f5f9,
        roughness: 0.5,
      }),
    );

    // Cork hemispherical dome nose at -Y
    const dome = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.014, 14, 10, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5)),
      corkMat,
    );
    dome.position.y = -0.004;
    dome.castShadow = true;
    this.spinGroup.add(dome);

    // Cork collar cylinder
    const collar = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.0138, 0.014, 0.012, 14)),
      corkMat,
    );
    collar.position.y = 0.002;
    this.spinGroup.add(collar);

    // Tournament crimson + gold tape bands
    const redBand = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.0144, 0.0142, 0.0045, 16)),
      bandMat,
    );
    redBand.position.y = 0.0085;
    this.spinGroup.add(redBand);

    const goldBand = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.0145, 0.0144, 0.002, 16)),
      goldBandMat,
    );
    goldBand.position.y = 0.0115;
    this.spinGroup.add(goldBand);

    // 16 individually angled goose feathers forming the aerodynamic skirt cone!
    const featherShape = new THREE.Shape();
    featherShape.moveTo(0, 0);
    featherShape.lineTo(0.0038, 0.018);
    featherShape.quadraticCurveTo(0.0072, 0.045, 0.0052, 0.064);
    featherShape.quadraticCurveTo(0, 0.069, -0.0048, 0.063);
    featherShape.quadraticCurveTo(-0.0062, 0.042, -0.0032, 0.018);
    featherShape.closePath();

    const featherGeo = trackGeo(new THREE.ShapeGeometry(featherShape, 6));
    const stemGeo = trackGeo(new THREE.CylinderGeometry(0.0007, 0.0009, 0.066, 4));

    const featherCount = 16;
    for (let i = 0; i < featherCount; i++) {
      const angle = (i / featherCount) * Math.PI * 2;
      const pivot = new THREE.Group();
      pivot.rotation.y = angle;

      const bladeHolder = new THREE.Group();
      bladeHolder.position.set(0, 0.011, 0.0125);
      // Flare outward at ~22° cone angle + slight overlapping aerodynamic pitch!
      bladeHolder.rotation.x = 0.36;
      bladeHolder.rotation.y = 0.24;

      const vane = new THREE.Mesh(featherGeo, featherMat);
      bladeHolder.add(vane);

      const stem = new THREE.Mesh(stemGeo, stemMat);
      stem.position.y = 0.032;
      bladeHolder.add(stem);

      pivot.add(bladeHolder);
      this.spinGroup.add(pivot);
    }

    // Two woven structural thread rings binding the feathers
    const thread1 = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.0195, 0.0009, 6, 24)),
      stemMat,
    );
    thread1.rotation.x = Math.PI / 2;
    thread1.position.y = 0.028;
    this.spinGroup.add(thread1);

    const thread2 = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.0255, 0.0009, 6, 24)),
      stemMat,
    );
    thread2.rotation.x = Math.PI / 2;
    thread2.position.y = 0.044;
    this.spinGroup.add(thread2);

    // ========================================================================
    // 2. Ground Contact Depth Shadow Blob
    // ========================================================================
    const shadowTex = createGroundShadowTexture();
    this.textures.push(shadowTex);
    this.groundShadowMat = trackMat(
      new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        opacity: 0.65,
        depthWrite: false,
      }),
    );
    this.groundShadow = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(0.36, 0.36)),
      this.groundShadowMat,
    );
    this.groundShadow.rotation.x = -Math.PI / 2;
    this.groundShadow.position.y = 0.007;
    this.root.add(this.groundShadow);

    // ========================================================================
    // 3. Dynamic Velocity Ribbon Trail (Camera-Aligned Triangle Strip)
    // ========================================================================
    const maxVerts = MAX_TRAIL_POINTS * 2;
    this.trailPositions = new Float32Array(maxVerts * 3);
    this.trailColors = new Float32Array(maxVerts * 3);

    this.trailGeometry = trackGeo(new THREE.BufferGeometry());
    this.trailGeometry.setAttribute(
      'position',
      new THREE.BufferAttribute(this.trailPositions, 3),
    );
    this.trailGeometry.setAttribute(
      'color',
      new THREE.BufferAttribute(this.trailColors, 3),
    );

    const indices: number[] = [];
    for (let i = 0; i < MAX_TRAIL_POINTS - 1; i++) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, b, c, b, d, c);
    }
    this.trailGeometry.setIndex(indices);
    this.trailGeometry.setDrawRange(0, 0);

    this.trailMat = trackMat(
      new THREE.MeshBasicMaterial({
        vertexColors: true,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );

    this.trailMesh = new THREE.Mesh(this.trailGeometry, this.trailMat);
    this.trailMesh.frustumCulled = false;
    this.root.add(this.trailMesh);
  }

  /** Updates shuttle world transform, aerodynamic nose alignment, spin, ribbon trail, and depth shadow. */
  public update(
    state: ShuttleState,
    camera: THREE.Camera,
    dt: number,
  ): void {
    // 1. Shuttle position & cork-nose orientation alignment
    this.shuttleGroup.position.set(
      state.position.x,
      Math.max(0.025, state.position.y),
      state.position.z,
    );

    const ox = state.orientation.x;
    const oy = state.orientation.y;
    const oz = state.orientation.z;
    const oLen = Math.hypot(ox, oy, oz);
    if (oLen > 0.001) {
      this.tmpDir.set(ox / oLen, oy / oLen, oz / oLen);
    } else {
      const vLen = Math.hypot(
        state.velocity.x,
        state.velocity.y,
        state.velocity.z,
      );
      if (vLen > 0.05) {
        this.tmpDir.set(
          state.velocity.x / vLen,
          state.velocity.y / vLen,
          state.velocity.z / vLen,
        );
      } else {
        this.tmpDir.set(0, -1, 0);
      }
    }

    this.tmpQuat.setFromUnitVectors(this.tmpNose, this.tmpDir);
    this.shuttleGroup.quaternion.copy(this.tmpQuat);

    // Subtle axial feather spin
    const radPerSec = ((state.spinRpm || 180) * Math.PI * 2) / 60;
    this.axialSpinAngle += radPerSec * dt;
    this.spinGroup.rotation.y = this.axialSpinAngle;

    // 2. Ground Contact Shadow Blob directly beneath shuttle on court mat
    const alt = Math.max(0, state.position.y);
    this.groundShadow.position.set(state.position.x, 0.007, state.position.z);
    const shadowScale = 0.65 + Math.min(2.2, alt * 0.26);
    this.groundShadow.scale.setScalar(shadowScale);
    this.groundShadowMat.opacity = Math.max(0.14, 0.72 - alt * 0.085);

    // 3. Dynamic Velocity Ribbon Trail
    const pts = state.trail;
    const count = Math.min(pts.length, MAX_TRAIL_POINTS);

    if (!state.inFlight || count < 2) {
      this.trailGeometry.setDrawRange(0, 0);
      return;
    }

    const isSmash =
      state.speedKmh >= 225 ||
      state.lastShotType === 'smash' ||
      state.lastShotType === 'net_kill';
    const isClearOrDrive = state.speedKmh >= 120;

    // HDR-scaled ribbon colors so smashes bloom cleanly!
    if (isSmash) {
      this.tmpColorStart.setRGB(2.4, 1.55, 0.25); // Molten championship gold head
      this.tmpColorEnd.setRGB(1.4, 0.14, 0.22); // Blazing crimson tail
    } else if (isClearOrDrive) {
      this.tmpColorStart.setRGB(1.35, 1.8, 2.0); // Crisp crystal cyan-white
      this.tmpColorEnd.setRGB(0.08, 0.65, 0.85);
    } else {
      this.tmpColorStart.setRGB(1.05, 1.15, 1.2); // Delicate pearl white for drops/net
      this.tmpColorEnd.setRGB(0.25, 0.65, 0.55);
    }

    const baseHalfWidth = isSmash ? 0.068 : isClearOrDrive ? 0.044 : 0.028;
    const startIdx = pts.length - count;

    for (let i = 0; i < count; i++) {
      const p = pts[startIdx + i];
      const nextP = pts[startIdx + Math.min(count - 1, i + 1)];
      const prevP = pts[startIdx + Math.max(0, i - 1)];

      this.tmpPtA.set(p.x, p.y, p.z);
      this.tmpPtB.set(nextP.x - prevP.x, nextP.y - prevP.y, nextP.z - prevP.z);
      if (this.tmpPtB.lengthSq() < 1e-6) {
        this.tmpTangent.set(0, 0, -1);
      } else {
        this.tmpTangent.copy(this.tmpPtB).normalize();
      }

      // Billboarding ribbon width perpendicular to camera view vector
      this.tmpCamDir.subVectors(camera.position, this.tmpPtA).normalize();
      this.tmpSide.crossVectors(this.tmpTangent, this.tmpCamDir);
      if (this.tmpSide.lengthSq() < 1e-5) {
        this.tmpSide.set(1, 0, 0);
      } else {
        this.tmpSide.normalize();
      }

      // t = 0 at oldest tail, t = 1 at shuttle head
      const t = i / (count - 1);
      const width = baseHalfWidth * Math.pow(t, 1.15);
      const fade = Math.pow(t, 1.75);

      const vi = i * 2;
      const pIdx0 = vi * 3;
      const pIdx1 = (vi + 1) * 3;

      this.trailPositions[pIdx0] = this.tmpPtA.x + this.tmpSide.x * width;
      this.trailPositions[pIdx0 + 1] = this.tmpPtA.y + this.tmpSide.y * width;
      this.trailPositions[pIdx0 + 2] = this.tmpPtA.z + this.tmpSide.z * width;

      this.trailPositions[pIdx1] = this.tmpPtA.x - this.tmpSide.x * width;
      this.trailPositions[pIdx1 + 1] = this.tmpPtA.y - this.tmpSide.y * width;
      this.trailPositions[pIdx1 + 2] = this.tmpPtA.z - this.tmpSide.z * width;

      this.tmpColorMix.lerpColors(this.tmpColorEnd, this.tmpColorStart, t);
      const r = this.tmpColorMix.r * fade;
      const g = this.tmpColorMix.g * fade;
      const b = this.tmpColorMix.b * fade;

      this.trailColors[pIdx0] = r;
      this.trailColors[pIdx0 + 1] = g;
      this.trailColors[pIdx0 + 2] = b;

      this.trailColors[pIdx1] = r;
      this.trailColors[pIdx1 + 1] = g;
      this.trailColors[pIdx1 + 2] = b;
    }

    const posAttr = this.trailGeometry.attributes.position as THREE.BufferAttribute;
    const colAttr = this.trailGeometry.attributes.color as THREE.BufferAttribute;
    posAttr.needsUpdate = true;
    colAttr.needsUpdate = true;
    this.trailGeometry.setDrawRange(0, (count - 1) * 6);
  }

  public dispose(): void {
    this.root.parent?.remove(this.root);
    for (const g of this.geometries) g.dispose();
    for (const m of this.materials) m.dispose();
    for (const t of this.textures) t.dispose();
  }
}
