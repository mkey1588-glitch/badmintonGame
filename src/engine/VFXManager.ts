import * as THREE from 'three';
import { PLAYER_SIX_POINT_COORDS } from '../simulation/courtConstants';
import type {
  AssistSettings,
  CourtMarker,
  CourtPoint,
  CourtZone,
  HawkEyeData,
  ShotType,
  SimulationFrameState,
  TacticalZoneOverlay,
  TimingGrade,
  Vec3,
} from '../types/game';

interface PooledShockwave {
  ring: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  age: number;
  duration: number;
  maxScale: number;
  active: boolean;
}

interface SparkParticle {
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  age: number;
  life: number;
  color: THREE.Color;
  active: boolean;
}

interface MarkerVisual {
  group: THREE.Group;
  outerRing: THREE.Mesh;
  outerMat: THREE.MeshBasicMaterial;
  innerDisc: THREE.Mesh;
  innerMat: THREE.MeshBasicMaterial;
  beacon: THREE.Mesh;
  beaconMat: THREE.MeshBasicMaterial;
}

interface TacticalZoneVisual {
  group: THREE.Group;
  fillMesh: THREE.Mesh;
  fillMat: THREE.MeshBasicMaterial;
  borderTop: THREE.Mesh;
  borderBottom: THREE.Mesh;
  borderLeft: THREE.Mesh;
  borderRight: THREE.Mesh;
  borderMat: THREE.MeshBasicMaterial;
}

interface TacticalArrowVisual {
  group: THREE.Group;
  ribbonMesh: THREE.Mesh;
  ribbonPositions: Float32Array;
  ribbonMat: THREE.MeshBasicMaterial;
  head: THREE.Mesh;
  headMat: THREE.MeshBasicMaterial;
  pulseOrb: THREE.Mesh;
  pulseMat: THREE.MeshBasicMaterial;
}

const ARROW_SEGMENTS = 28;

/** Procedural high-contrast holographic tactical grid + diagonal chevron + corner bracket texture. */
function createTacticalZoneTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Soft translucent luminous fill
  ctx.fillStyle = 'rgba(255, 255, 255, 0.24)';
  ctx.fillRect(0, 0, size, size);

  // Diagonal tactical warning / open-court hatch stripes
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.34)';
  ctx.lineWidth = 6;
  for (let i = -size; i < size * 2; i += 32) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i - size, size);
    ctx.stroke();
  }

  // Fine tactical inner grid
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
  ctx.lineWidth = 2;
  for (let p = 64; p < size; p += 64) {
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(size, p);
    ctx.stroke();
  }

  // Bold luminous corner L-brackets
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.95)';
  ctx.lineWidth = 10;
  const bLen = 46;
  const pad = 10;
  const corners: Array<[number, number, number, number]> = [
    [pad, pad, 1, 1],
    [size - pad, pad, -1, 1],
    [pad, size - pad, 1, -1],
    [size - pad, size - pad, -1, -1],
  ];
  for (const [cx, cy, dx, dy] of corners) {
    ctx.beginPath();
    ctx.moveTo(cx + dx * bLen, cy);
    ctx.lineTo(cx, cy);
    ctx.lineTo(cx, cy + dy * bLen);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/** Ensures tactical colors pop with unmistakable contrast against the emerald PVC court mat. */
function resolveHighContrastTacticalColor(rawColor: string, kind: TacticalZoneOverlay['kind']): THREE.Color {
  const c = new THREE.Color(rawColor || '#f59e0b');
  const hsl = { h: 0, s: 0, l: 0 };
  c.getHSL(hsl);
  // If raw color sits in green hue range [0.25..0.46] (blends with #16794f emerald mat), shift to crisp broadcast gold/cyan!
  if (hsl.h >= 0.25 && hsl.h <= 0.46) {
    if (kind === 'target_open') return new THREE.Color(0xfbbf24); // Championship luminous gold
    return new THREE.Color(0x38bdf8); // Electric sky cyan
  }
  return c;
}

const MAX_SHOCKWAVES = 10;
const MAX_SPARKS = 96;
const MAX_MARKERS = 16;
const MAX_TACTICAL_ZONES = 8;
const MAX_TACTICAL_ARROWS = 8;
const MAX_ARC_POINTS = 72;

const SIX_STAR_TARGETS: CourtZone[] = [
  'front_left',
  'front_right',
  'mid_left',
  'mid_right',
  'back_left',
  'back_right',
];

/**
 * Manages all 3D real-time sports-broadcast & pedagogical overlays:
 * - Predicted landing bullseye ring & sweet-spot pulse
 * - Mouse tactical aiming crosshair reticle on opponent court
 * - 6-Point Star Footwork Holo-Court pathways & animated chevrons
 * - Tactical Vision heat zones & curved 3D tactical arrows
 * - Glowing 3D trajectory guide arc
 * - Pooled impact shockwaves & sweet-spot sparks
 * - Hawk-Eye 3D landing imprint, laser cylinder & trajectory arc
 */
export class VFXManager {
  public readonly root: THREE.Group;

  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly materials: THREE.Material[] = [];
  private readonly textures: THREE.Texture[] = [];

  // 1. Predicted landing bullseye ring
  private readonly landingGroup: THREE.Group;
  private readonly landingOuter: THREE.Mesh;
  private readonly landingOuterMat: THREE.MeshBasicMaterial;
  private readonly landingInner: THREE.Mesh;
  private readonly landingInnerMat: THREE.MeshBasicMaterial;

  // 2. Mouse aiming reticle
  private readonly aimGroup: THREE.Group;
  private readonly aimRing: THREE.Mesh;
  private readonly aimMat: THREE.MeshBasicMaterial;

  // 3. 6-Point Star Holo-Court (Footwork Lab)
  private readonly starCourtGroup: THREE.Group;
  private readonly starLineMat: THREE.LineBasicMaterial;
  private readonly chevronMeshes: THREE.Mesh[] = [];
  private readonly chevronMat: THREE.MeshBasicMaterial;

  // 4. Pooled dynamic CourtMarkers
  private readonly markerPool: MarkerVisual[] = [];

  // 5. Tactical Vision heat zones + curved 3D arrows
  private readonly tacticalRoot: THREE.Group;
  private readonly tacticalZonePool: TacticalZoneVisual[] = [];
  private readonly tacticalArrowPool: TacticalArrowVisual[] = [];
  private tacticalVisionVisible = true;

  // 6. Trajectory guide arc
  private readonly trajectoryLine: THREE.Line;
  private readonly trajectoryPositions: Float32Array;
  private readonly trajectoryMat: THREE.LineBasicMaterial;

  // 7. Pooled shockwaves & spark particles
  private readonly shockwaves: PooledShockwave[] = [];
  private readonly sparks: SparkParticle[] = [];
  private readonly sparkGeo: THREE.BufferGeometry;
  private readonly sparkPosArray: Float32Array;
  private readonly sparkColArray: Float32Array;
  private readonly sparkPoints: THREE.Points;

  // 8. Hawk-Eye 3D laser cylinder, cork imprint & path tube
  private readonly hawkEyeGroup: THREE.Group;
  private readonly hawkEyeDisc: THREE.Mesh;
  private readonly hawkEyeDiscMat: THREE.MeshBasicMaterial;
  private readonly hawkEyeHalo: THREE.Mesh;
  private readonly hawkEyeHaloMat: THREE.MeshBasicMaterial;
  private readonly hawkEyeLaser: THREE.Mesh;
  private readonly hawkEyeLaserMat: THREE.MeshBasicMaterial;
  private readonly hawkEyePathLine: THREE.Line;
  private readonly hawkEyePathPositions: Float32Array;
  private readonly hawkEyePathMat: THREE.LineBasicMaterial;

  // Reusable scratch vectors
  private readonly tmpVecA = new THREE.Vector3();
  private readonly tmpVecB = new THREE.Vector3();

  constructor(scene: THREE.Scene) {
    this.root = new THREE.Group();
    this.root.name = 'BadmintonVFXManager';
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
    // 1. Predicted Landing Bullseye Ring
    // ========================================================================
    this.landingGroup = new THREE.Group();
    this.landingGroup.position.y = 0.015;
    this.landingGroup.visible = false;
    this.root.add(this.landingGroup);

    this.landingOuterMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    this.landingOuter = new THREE.Mesh(
      trackGeo(new THREE.RingGeometry(0.32, 0.38, 36)),
      this.landingOuterMat,
    );
    this.landingOuter.rotation.x = -Math.PI / 2;
    this.landingGroup.add(this.landingOuter);

    this.landingInnerMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xfef08a,
        transparent: true,
        opacity: 0.72,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    this.landingInner = new THREE.Mesh(
      trackGeo(new THREE.RingGeometry(0.14, 0.19, 32)),
      this.landingInnerMat,
    );
    this.landingInner.rotation.x = -Math.PI / 2;
    this.landingGroup.add(this.landingInner);

    // ========================================================================
    // 2. Mouse Tactical Aiming Reticle
    // ========================================================================
    this.aimGroup = new THREE.Group();
    this.aimGroup.position.y = 0.018;
    this.aimGroup.visible = false;
    this.root.add(this.aimGroup);

    this.aimMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x10b981,
        transparent: true,
        opacity: 0.88,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    this.aimRing = new THREE.Mesh(
      trackGeo(new THREE.RingGeometry(0.24, 0.285, 32)),
      this.aimMat,
    );
    this.aimRing.rotation.x = -Math.PI / 2;
    this.aimGroup.add(this.aimRing);

    // 4 crisp tactical crosshair ticks
    const tickGeo = trackGeo(new THREE.PlaneGeometry(0.03, 0.14));
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      const tick = new THREE.Mesh(tickGeo, this.aimMat);
      tick.rotation.x = -Math.PI / 2;
      tick.rotation.z = -a;
      tick.position.set(Math.sin(a) * 0.34, 0.001, Math.cos(a) * 0.34);
      this.aimGroup.add(tick);
    }
    const aimDot = new THREE.Mesh(
      trackGeo(new THREE.CircleGeometry(0.055, 16)),
      this.aimMat,
    );
    aimDot.rotation.x = -Math.PI / 2;
    this.aimGroup.add(aimDot);

    // ========================================================================
    // 3. 6-Point Star Footwork Holo-Court (米字六点全息步法网)
    // ========================================================================
    this.starCourtGroup = new THREE.Group();
    this.starCourtGroup.position.y = 0.012;
    this.starCourtGroup.visible = false;
    this.root.add(this.starCourtGroup);

    const starPts: number[] = [];
    const base = PLAYER_SIX_POINT_COORDS.center;
    for (const zName of SIX_STAR_TARGETS) {
      const p = PLAYER_SIX_POINT_COORDS[zName];
      starPts.push(base.x, 0, base.z, p.x, 0, p.z);
    }
    const starGeo = trackGeo(new THREE.BufferGeometry());
    starGeo.setAttribute(
      'position',
      new THREE.Float32BufferAttribute(starPts, 3),
    );
    this.starLineMat = trackMat(
      new THREE.LineBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.45,
        blending: THREE.AdditiveBlending,
      }),
    );
    this.starCourtGroup.add(new THREE.LineSegments(starGeo, this.starLineMat));

    // Animated floor chevrons streaming along the active footwork lane
    const chevronShape = new THREE.Shape();
    chevronShape.moveTo(0, 0.14);
    chevronShape.lineTo(0.16, -0.06);
    chevronShape.lineTo(0.09, -0.1);
    chevronShape.lineTo(0, 0.02);
    chevronShape.lineTo(-0.09, -0.1);
    chevronShape.lineTo(-0.16, -0.06);
    chevronShape.closePath();
    const chevronGeo = trackGeo(new THREE.ShapeGeometry(chevronShape));
    chevronGeo.rotateX(-Math.PI / 2);

    this.chevronMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x34d399,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    for (let i = 0; i < 4; i++) {
      const ch = new THREE.Mesh(chevronGeo, this.chevronMat);
      ch.visible = false;
      this.starCourtGroup.add(ch);
      this.chevronMeshes.push(ch);
    }

    // ========================================================================
    // 4. Pooled Court Markers (Footwork nodes, Landing targets, Base point)
    // ========================================================================
    const markerRingGeo = trackGeo(new THREE.RingGeometry(0.82, 1.0, 32));
    const markerDiscGeo = trackGeo(new THREE.CircleGeometry(0.78, 32));
    const beaconGeo = trackGeo(new THREE.CylinderGeometry(0.62, 0.85, 1.35, 24, 1, true));

    for (let i = 0; i < MAX_MARKERS; i++) {
      const group = new THREE.Group();
      group.position.y = 0.016;
      group.visible = false;
      this.root.add(group);

      const outerMat = trackMat(
        new THREE.MeshBasicMaterial({
          color: 0x10b981,
          transparent: true,
          opacity: 0.88,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
      );
      const outerRing = new THREE.Mesh(markerRingGeo, outerMat);
      outerRing.rotation.x = -Math.PI / 2;
      group.add(outerRing);

      const innerMat = trackMat(
        new THREE.MeshBasicMaterial({
          color: 0x10b981,
          transparent: true,
          opacity: 0.22,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
      );
      const innerDisc = new THREE.Mesh(markerDiscGeo, innerMat);
      innerDisc.rotation.x = -Math.PI / 2;
      group.add(innerDisc);

      const beaconMat = trackMat(
        new THREE.MeshBasicMaterial({
          color: 0xf59e0b,
          transparent: true,
          opacity: 0.22,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
      );
      const beacon = new THREE.Mesh(beaconGeo, beaconMat);
      beacon.position.y = 0.68;
      beacon.visible = false;
      group.add(beacon);

      this.markerPool.push({
        group,
        outerRing,
        outerMat,
        innerDisc,
        innerMat,
        beacon,
        beaconMat,
      });
    }

    // ========================================================================
    // 5. Tactical Vision Layer (High-Contrast Grid Zones + 3D Volumetric Curved Arrows)
    // ========================================================================
    this.tacticalRoot = new THREE.Group();
    this.tacticalRoot.position.y = 0.022;
    this.root.add(this.tacticalRoot);

    const tacticalZoneTex = createTacticalZoneTexture();
    this.textures.push(tacticalZoneTex);

    const unitPlaneGeo = trackGeo(new THREE.PlaneGeometry(1, 1));
    unitPlaneGeo.rotateX(-Math.PI / 2);

    const unitBarGeo = trackGeo(new THREE.BoxGeometry(1, 0.018, 1));

    for (let i = 0; i < MAX_TACTICAL_ZONES; i++) {
      const group = new THREE.Group();
      group.visible = false;
      this.tacticalRoot.add(group);

      const fillMat = trackMat(
        new THREE.MeshBasicMaterial({
          map: tacticalZoneTex,
          color: 0xfbbf24,
          transparent: true,
          opacity: 0.62,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
      );
      const fillMesh = new THREE.Mesh(unitPlaneGeo, fillMat);
      group.add(fillMesh);

      const borderMat = trackMat(
        new THREE.MeshBasicMaterial({
          color: 0xfef08a,
          transparent: true,
          opacity: 0.92,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      const borderTop = new THREE.Mesh(unitBarGeo, borderMat);
      const borderBottom = new THREE.Mesh(unitBarGeo, borderMat);
      const borderLeft = new THREE.Mesh(unitBarGeo, borderMat);
      const borderRight = new THREE.Mesh(unitBarGeo, borderMat);
      group.add(borderTop, borderBottom, borderLeft, borderRight);

      this.tacticalZonePool.push({
        group,
        fillMesh,
        fillMat,
        borderTop,
        borderBottom,
        borderLeft,
        borderRight,
        borderMat,
      });
    }

    const arrowHeadGeo = trackGeo(new THREE.ConeGeometry(0.17, 0.38, 14));
    arrowHeadGeo.rotateX(Math.PI / 2);
    const pulseOrbGeo = trackGeo(new THREE.SphereGeometry(0.095, 12, 12));

    const arrowIndices: number[] = [];
    for (let s = 0; s < ARROW_SEGMENTS - 1; s++) {
      const a = s * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      arrowIndices.push(a, b, c, b, d, c);
    }

    for (let i = 0; i < MAX_TACTICAL_ARROWS; i++) {
      const group = new THREE.Group();
      group.visible = false;
      this.tacticalRoot.add(group);

      const ribbonPositions = new Float32Array(ARROW_SEGMENTS * 2 * 3);
      const ribbonGeo = trackGeo(new THREE.BufferGeometry());
      ribbonGeo.setAttribute(
        'position',
        new THREE.BufferAttribute(ribbonPositions, 3),
      );
      ribbonGeo.setIndex(arrowIndices);

      const ribbonMat = trackMat(
        new THREE.MeshBasicMaterial({
          color: 0xfbbf24,
          transparent: true,
          opacity: 0.88,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
      );
      const ribbonMesh = new THREE.Mesh(ribbonGeo, ribbonMat);
      ribbonMesh.frustumCulled = false;
      group.add(ribbonMesh);

      const headMat = trackMat(
        new THREE.MeshBasicMaterial({
          color: 0xfef08a,
          transparent: true,
          opacity: 0.96,
          blending: THREE.AdditiveBlending,
        }),
      );
      const head = new THREE.Mesh(arrowHeadGeo, headMat);
      group.add(head);

      const pulseMat = trackMat(
        new THREE.MeshBasicMaterial({
          color: 0xffffff,
          transparent: true,
          opacity: 0.95,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      const pulseOrb = new THREE.Mesh(pulseOrbGeo, pulseMat);
      group.add(pulseOrb);

      this.tacticalArrowPool.push({
        group,
        ribbonMesh,
        ribbonPositions,
        ribbonMat,
        head,
        headMat,
        pulseOrb,
        pulseMat,
      });
    }

    // ========================================================================
    // 6. Glowing 3D Trajectory Guide Arc
    // ========================================================================
    this.trajectoryPositions = new Float32Array(MAX_ARC_POINTS * 3);
    const trajGeo = trackGeo(new THREE.BufferGeometry());
    trajGeo.setAttribute(
      'position',
      new THREE.BufferAttribute(this.trajectoryPositions, 3),
    );
    trajGeo.setDrawRange(0, 0);
    this.trajectoryMat = trackMat(
      new THREE.LineBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.56,
        blending: THREE.AdditiveBlending,
      }),
    );
    this.trajectoryLine = new THREE.Line(trajGeo, this.trajectoryMat);
    this.trajectoryLine.frustumCulled = false;
    this.root.add(this.trajectoryLine);

    // ========================================================================
    // 7. Pooled Impact Shockwaves & Sweet-Spot Sparks
    // ========================================================================
    const swGeo = trackGeo(new THREE.RingGeometry(0.14, 0.22, 32));
    for (let i = 0; i < MAX_SHOCKWAVES; i++) {
      const mat = trackMat(
        new THREE.MeshBasicMaterial({
          color: 0xfef08a,
          transparent: true,
          opacity: 0,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
      );
      const ring = new THREE.Mesh(swGeo, mat);
      ring.visible = false;
      this.root.add(ring);
      this.shockwaves.push({
        ring,
        mat,
        age: 0,
        duration: 0.35,
        maxScale: 2.5,
        active: false,
      });
    }

    this.sparkPosArray = new Float32Array(MAX_SPARKS * 3);
    this.sparkColArray = new Float32Array(MAX_SPARKS * 3);
    this.sparkGeo = trackGeo(new THREE.BufferGeometry());
    this.sparkGeo.setAttribute(
      'position',
      new THREE.BufferAttribute(this.sparkPosArray, 3),
    );
    this.sparkGeo.setAttribute(
      'color',
      new THREE.BufferAttribute(this.sparkColArray, 3),
    );

    const sparkMat = trackMat(
      new THREE.PointsMaterial({
        size: 0.14,
        vertexColors: true,
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    this.sparkPoints = new THREE.Points(this.sparkGeo, sparkMat);
    this.sparkPoints.frustumCulled = false;
    this.root.add(this.sparkPoints);

    for (let i = 0; i < MAX_SPARKS; i++) {
      this.sparks.push({
        pos: new THREE.Vector3(0, -10, 0),
        vel: new THREE.Vector3(),
        age: 0,
        life: 0.5,
        color: new THREE.Color(1, 1, 1),
        active: false,
      });
      this.sparkPosArray[i * 3 + 1] = -10;
    }

    // ========================================================================
    // 8. Hawk-Eye 3D Landing Imprint, Laser Cylinder & Trajectory Path
    // ========================================================================
    this.hawkEyeGroup = new THREE.Group();
    this.hawkEyeGroup.visible = false;
    this.root.add(this.hawkEyeGroup);

    this.hawkEyeDiscMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x10b981,
        transparent: true,
        opacity: 0.95,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    this.hawkEyeDisc = new THREE.Mesh(
      trackGeo(new THREE.CircleGeometry(0.018, 28)),
      this.hawkEyeDiscMat,
    );
    this.hawkEyeDisc.rotation.x = -Math.PI / 2;
    this.hawkEyeDisc.position.y = 0.012;
    this.hawkEyeGroup.add(this.hawkEyeDisc);

    this.hawkEyeHaloMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x34d399,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    this.hawkEyeHalo = new THREE.Mesh(
      trackGeo(new THREE.RingGeometry(0.06, 0.088, 36)),
      this.hawkEyeHaloMat,
    );
    this.hawkEyeHalo.rotation.x = -Math.PI / 2;
    this.hawkEyeHalo.position.y = 0.014;
    this.hawkEyeGroup.add(this.hawkEyeHalo);

    this.hawkEyeLaserMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x10b981,
        transparent: true,
        opacity: 0.22,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    this.hawkEyeLaser = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.032, 0.032, 2.2, 20, 1, true)),
      this.hawkEyeLaserMat,
    );
    this.hawkEyeLaser.position.y = 1.1;
    this.hawkEyeGroup.add(this.hawkEyeLaser);

    this.hawkEyePathPositions = new Float32Array(MAX_ARC_POINTS * 3);
    const hePathGeo = trackGeo(new THREE.BufferGeometry());
    hePathGeo.setAttribute(
      'position',
      new THREE.BufferAttribute(this.hawkEyePathPositions, 3),
    );
    hePathGeo.setDrawRange(0, 0);
    this.hawkEyePathMat = trackMat(
      new THREE.LineBasicMaterial({
        color: 0x34d399,
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
      }),
    );
    this.hawkEyePathLine = new THREE.Line(hePathGeo, this.hawkEyePathMat);
    this.hawkEyePathLine.frustumCulled = false;
    this.hawkEyeGroup.add(this.hawkEyePathLine);
  }

  public setTacticalVisionVisible(visible: boolean): void {
    this.tacticalVisionVisible = visible;
    this.tacticalRoot.visible = visible;
  }

  /** Spawns a crisp 3D shockwave ring & burst sparks scaled by TimingGrade / ShotType! */
  public spawnImpactVFX(
    worldPos: Vec3,
    grade: TimingGrade,
    shotType?: ShotType | null,
  ): void {
    const isSmash = shotType === 'smash' || shotType === 'net_kill';
    const colorHex =
      grade === 'perfect'
        ? 0xfef08a
        : isSmash
          ? 0xf43f5e
          : grade === 'great'
            ? 0x34d399
            : grade === 'good'
              ? 0x38bdf8
              : 0xf97316;

    // 1. Expanding shockwave ring facing along Z (court length)
    this.acquireShockwave(
      worldPos,
      colorHex,
      isSmash || grade === 'perfect' ? 3.8 : 2.3,
      0.34,
      false,
    );
    if (isSmash && grade === 'perfect') {
      // Double blazing shockwave for a PERFECT SMASH!
      this.acquireShockwave(worldPos, 0xf43f5e, 5.2, 0.46, false);
    }

    // 2. Burst sparks
    const sparkCount =
      grade === 'perfect' ? 28 : isSmash ? 24 : grade === 'great' ? 16 : 10;
    const baseColor = new THREE.Color(colorHex).multiplyScalar(1.65);

    let spawned = 0;
    for (let i = 0; i < MAX_SPARKS && spawned < sparkCount; i++) {
      const sp = this.sparks[i];
      if (sp.active) continue;
      sp.active = true;
      sp.age = 0;
      sp.life = 0.28 + Math.random() * 0.28;
      sp.pos.set(worldPos.x, worldPos.y, worldPos.z);

      const theta = Math.random() * Math.PI * 2;
      const phi = (Math.random() - 0.35) * Math.PI;
      const spd = (isSmash ? 4.5 : 2.6) + Math.random() * 3.4;
      sp.vel.set(
        Math.cos(theta) * Math.cos(phi) * spd,
        Math.sin(phi) * spd + 1.2,
        Math.sin(theta) * Math.cos(phi) * spd,
      );
      sp.color.copy(baseColor);
      spawned++;
    }
  }

  /** Spawns a crisp floor-level burst ring at the athlete's feet on Split-Step! */
  public spawnSplitStepBurst(worldPos: Vec3): void {
    this.acquireShockwave(
      { x: worldPos.x, y: 0.025, z: worldPos.z },
      0x34d399,
      3.4,
      0.38,
      true,
    );
  }

  private acquireShockwave(
    pos: Vec3,
    colorHex: number,
    maxScale: number,
    duration: number,
    flatOnFloor: boolean,
  ): void {
    for (const sw of this.shockwaves) {
      if (sw.active) continue;
      sw.active = true;
      sw.age = 0;
      sw.duration = duration;
      sw.maxScale = maxScale;
      sw.ring.visible = true;
      sw.ring.position.set(pos.x, pos.y, pos.z);
      sw.ring.rotation.set(flatOnFloor ? -Math.PI / 2 : 0, 0, 0);
      sw.ring.scale.setScalar(0.35);
      sw.mat.color.setHex(colorHex).multiplyScalar(1.45);
      sw.mat.opacity = 0.95;
      return;
    }
  }

  /**
   * Synchronizes all 3D overlays with the current simulation frame, aim reticle,
   * assist settings, and optional active Hawk-Eye replay!
   */
  public update(
    frame: SimulationFrameState,
    assist: AssistSettings,
    aimPoint: CourtPoint | null,
    hawkEyeActive: HawkEyeData | null,
    dt: number,
    elapsedSec: number,
  ): void {
    // ---- 1. Predicted Landing Bullseye Ring ----
    const pred = frame.shuttle.predictedLanding;
    const showLanding =
      assist.showLandingRing &&
      frame.shuttle.inFlight &&
      pred !== null &&
      frame.mode !== 'menu' &&
      !hawkEyeActive;

    this.landingGroup.visible = showLanding;
    if (showLanding && pred) {
      this.landingGroup.position.set(pred.x, 0.015, pred.z);
      const tte = Math.max(0, frame.shuttle.timeToLandingSec);
      const urgency = THREE.MathUtils.clamp(1 - tte / 1.35, 0, 1);
      const inSweet = frame.hitTiming.inSweetSpot;

      this.landingOuter.rotation.z = elapsedSec * (inSweet ? 4.5 : 1.8);
      const outerScale = 1.0 + Math.sin(elapsedSec * 8) * 0.06;
      this.landingOuter.scale.setScalar(outerScale);
      this.landingOuterMat.color.setHex(
        inSweet ? 0xf59e0b : pred.z > 0 ? 0x38bdf8 : 0x10b981,
      );

      // Inner shrinking ring converges cleanly as shuttle approaches floor/strike!
      const innerScale = THREE.MathUtils.lerp(2.1, 0.45, urgency);
      this.landingInner.scale.setScalar(innerScale);
      this.landingInnerMat.color.setHex(inSweet ? 0xfef08a : 0x7dd3fc);
      this.landingInnerMat.opacity = 0.45 + urgency * 0.5;
    }

    // ---- 2. Tactical Mouse Aim Reticle on Opponent Court ----
    const showAim =
      aimPoint !== null &&
      !hawkEyeActive &&
      frame.mode !== 'menu' &&
      frame.mode !== 'academy' &&
      frame.mode !== 'grip_lab';
    this.aimGroup.visible = showAim;
    if (showAim && aimPoint) {
      this.aimGroup.position.set(aimPoint.x, 0.018, aimPoint.z);
      this.aimRing.rotation.z = -elapsedSec * 1.4;
      const p = 1 + Math.sin(elapsedSec * 5.2) * 0.05;
      this.aimGroup.scale.setScalar(p);
    }

    // ---- 3. 6-Point Star Footwork Holo-Court ----
    const isFootwork = frame.mode === 'footwork_lab' && !hawkEyeActive;
    this.starCourtGroup.visible = isFootwork;
    if (isFootwork) {
      this.starLineMat.opacity = 0.34 + Math.sin(elapsedSec * 3.0) * 0.1;
      const activeNode = frame.markers.find(
        (m) =>
          m.active &&
          (m.kind === 'footwork_node' || m.kind === 'base_point'),
      );
      if (activeNode) {
        const from =
          activeNode.kind === 'base_point'
            ? { x: frame.player.position.x, z: frame.player.position.z }
            : PLAYER_SIX_POINT_COORDS.center;
        const to = activeNode.position;
        const dx = to.x - from.x;
        const dz = to.z - from.z;
        const dist = Math.hypot(dx, dz);
        const angle = Math.atan2(dx, dz);

        this.chevronMeshes.forEach((ch, idx) => {
          if (dist < 0.45) {
            ch.visible = false;
            return;
          }
          ch.visible = true;
          const phase = ((elapsedSec * 0.85 + idx / this.chevronMeshes.length) % 1);
          ch.position.set(from.x + dx * phase, 0.005, from.z + dz * phase);
          ch.rotation.y = angle;
          const s = Math.sin(phase * Math.PI);
          ch.scale.setScalar(0.6 + s * 0.55);
        });
      } else {
        this.chevronMeshes.forEach((ch) => (ch.visible = false));
      }
    }

    // ---- 4. Dynamic Court Markers ----
    this.syncMarkers(hawkEyeActive ? [] : frame.markers, elapsedSec);

    // ---- 5. Tactical Vision Overlays (Heat Zones & 3D Curved Arrows) ----
    this.tacticalRoot.visible =
      this.tacticalVisionVisible &&
      !hawkEyeActive &&
      frame.tacticalOverlays.length > 0;
    if (this.tacticalRoot.visible) {
      this.syncTacticalOverlays(frame.tacticalOverlays, elapsedSec);
    }

    // ---- 6. Glowing 3D Trajectory Guide Arc ----
    const sample = frame.shuttle.trajectorySample;
    const showArc =
      assist.showTrajectoryArc &&
      frame.shuttle.inFlight &&
      sample.length >= 2 &&
      !hawkEyeActive &&
      frame.mode !== 'menu';

    this.trajectoryLine.visible = showArc;
    if (showArc) {
      const count = Math.min(sample.length, MAX_ARC_POINTS);
      for (let i = 0; i < count; i++) {
        const p = sample[i];
        this.trajectoryPositions[i * 3] = p.x;
        this.trajectoryPositions[i * 3 + 1] = Math.max(0.02, p.y);
        this.trajectoryPositions[i * 3 + 2] = p.z;
      }
      const attr = this.trajectoryLine.geometry.attributes
        .position as THREE.BufferAttribute;
      attr.needsUpdate = true;
      this.trajectoryLine.geometry.setDrawRange(0, count);
      this.trajectoryMat.color.setHex(
        frame.shuttle.lastShotType === 'smash' ? 0xf59e0b : 0x38bdf8,
      );
    }

    // ---- 7. Hawk-Eye 3D Landing Imprint & Laser Cylinder ----
    this.hawkEyeGroup.visible = hawkEyeActive !== null;
    if (hawkEyeActive) {
      const isIn = hawkEyeActive.call === 'IN';
      const heColor = isIn ? 0x10b981 : 0xf43f5e;
      const ix = hawkEyeActive.impactPoint.x;
      const iz = hawkEyeActive.impactPoint.z;

      this.hawkEyeDisc.position.set(ix, 0.012, iz);
      const rScale = Math.max(1, hawkEyeActive.corkRadiusM / 0.018);
      this.hawkEyeDisc.scale.setScalar(rScale);
      this.hawkEyeDiscMat.color.setHex(heColor);

      this.hawkEyeHalo.position.set(ix, 0.015, iz);
      this.hawkEyeHalo.scale.setScalar(1 + Math.sin(elapsedSec * 7) * 0.14);
      this.hawkEyeHaloMat.color.setHex(heColor).multiplyScalar(1.4);

      this.hawkEyeLaser.position.set(ix, 1.1, iz);
      this.hawkEyeLaserMat.color.setHex(heColor);
      this.hawkEyeLaserMat.opacity = 0.18 + Math.sin(elapsedSec * 6) * 0.07;

      const hePath = hawkEyeActive.shuttlePath;
      const count = Math.min(hePath.length, MAX_ARC_POINTS);
      if (count >= 2) {
        const startIdx = hePath.length - count;
        for (let i = 0; i < count; i++) {
          const p = hePath[startIdx + i];
          this.hawkEyePathPositions[i * 3] = p.x;
          this.hawkEyePathPositions[i * 3 + 1] = Math.max(0.015, p.y);
          this.hawkEyePathPositions[i * 3 + 2] = p.z;
        }
        const attr = this.hawkEyePathLine.geometry.attributes
          .position as THREE.BufferAttribute;
        attr.needsUpdate = true;
        this.hawkEyePathLine.geometry.setDrawRange(0, count);
        this.hawkEyePathMat.color.setHex(heColor).multiplyScalar(1.3);
        this.hawkEyePathLine.visible = true;
      } else {
        this.hawkEyePathLine.visible = false;
      }
    }

    // ---- 8. Step Pooled Impact Shockwaves & Sweet-Spot Sparks ----
    for (const sw of this.shockwaves) {
      if (!sw.active) continue;
      sw.age += dt;
      const t = sw.age / sw.duration;
      if (t >= 1) {
        sw.active = false;
        sw.ring.visible = false;
      } else {
        const ease = 1 - Math.pow(1 - t, 3);
        sw.ring.scale.setScalar(THREE.MathUtils.lerp(0.35, sw.maxScale, ease));
        sw.mat.opacity = (1 - t) * 0.92;
      }
    }

    let anySparkUpdated = false;
    for (let i = 0; i < MAX_SPARKS; i++) {
      const sp = this.sparks[i];
      if (!sp.active) continue;
      anySparkUpdated = true;
      sp.age += dt;
      if (sp.age >= sp.life) {
        sp.active = false;
        this.sparkPosArray[i * 3 + 1] = -10;
        continue;
      }
      sp.vel.y -= 9.8 * dt;
      sp.vel.multiplyScalar(Math.exp(-3.5 * dt));
      sp.pos.addScaledVector(sp.vel, dt);

      const fade = 1 - sp.age / sp.life;
      this.sparkPosArray[i * 3] = sp.pos.x;
      this.sparkPosArray[i * 3 + 1] = Math.max(0.02, sp.pos.y);
      this.sparkPosArray[i * 3 + 2] = sp.pos.z;

      this.sparkColArray[i * 3] = sp.color.r * fade;
      this.sparkColArray[i * 3 + 1] = sp.color.g * fade;
      this.sparkColArray[i * 3 + 2] = sp.color.b * fade;
    }
    if (anySparkUpdated) {
      (this.sparkGeo.attributes.position as THREE.BufferAttribute).needsUpdate =
        true;
      (this.sparkGeo.attributes.color as THREE.BufferAttribute).needsUpdate =
        true;
    }
  }

  private syncMarkers(markers: CourtMarker[], elapsedSec: number): void {
    const count = Math.min(markers.length, MAX_MARKERS);
    for (let i = 0; i < MAX_MARKERS; i++) {
      const slot = this.markerPool[i];
      if (i >= count) {
        slot.group.visible = false;
        continue;
      }
      const m = markers[i];
      slot.group.visible = true;
      slot.group.position.set(m.position.x, 0.016, m.position.z);

      const pulse = m.active
        ? 1 + Math.sin(elapsedSec * 7.5 + (m.pulsePhase ?? 0)) * 0.1
        : 1;
      const r = Math.max(0.18, m.radiusM);
      slot.outerRing.scale.setScalar(r * pulse);
      slot.innerDisc.scale.setScalar(r * (m.active ? 0.96 : 0.85));

      const color = m.completed ? '#10b981' : m.color || '#38bdf8';
      slot.outerMat.color.set(color);
      slot.outerMat.opacity = m.active ? 0.95 : m.completed ? 0.55 : 0.42;
      slot.innerMat.color.set(color);
      slot.innerMat.opacity = m.active ? 0.28 : 0.11;

      const showBeacon =
        m.active &&
        (m.kind === 'footwork_node' || m.kind === 'landing_target');
      slot.beacon.visible = showBeacon;
      if (showBeacon) {
        slot.beacon.scale.set(r * 0.72, 1 + Math.sin(elapsedSec * 5) * 0.12, r * 0.72);
        slot.beaconMat.color.set(color);
        slot.beaconMat.opacity = 0.2 + Math.sin(elapsedSec * 6) * 0.08;
      }
    }
  }

  private syncTacticalOverlays(
    overlays: TacticalZoneOverlay[],
    elapsedSec: number,
  ): void {
    const zoneCount = Math.min(overlays.length, MAX_TACTICAL_ZONES);
    let arrowIdx = 0;
    const borderThick = 0.062;

    for (let i = 0; i < MAX_TACTICAL_ZONES; i++) {
      const slot = this.tacticalZonePool[i];
      if (i >= zoneCount || !overlays[i].active) {
        slot.group.visible = false;
        continue;
      }

      const ov = overlays[i];
      const w = Math.max(0.25, ov.box.maxX - ov.box.minX);
      const l = Math.max(0.25, ov.box.maxZ - ov.box.minZ);
      const cx = (ov.box.minX + ov.box.maxX) * 0.5;
      const cz = (ov.box.minZ + ov.box.maxZ) * 0.5;

      slot.group.visible = true;
      slot.group.position.set(cx, 0, cz);
      slot.fillMesh.scale.set(w, 1, l);

      // Position bold 3D perimeter border ribbons cleanly around the zone rectangle
      slot.borderTop.position.set(0, 0.008, -l * 0.5);
      slot.borderTop.scale.set(w + borderThick, 1, borderThick);
      slot.borderBottom.position.set(0, 0.008, l * 0.5);
      slot.borderBottom.scale.set(w + borderThick, 1, borderThick);
      slot.borderLeft.position.set(-w * 0.5, 0.008, 0);
      slot.borderLeft.scale.set(borderThick, 1, l);
      slot.borderRight.position.set(w * 0.5, 0.008, 0);
      slot.borderRight.scale.set(borderThick, 1, l);

      const zoneColor = resolveHighContrastTacticalColor(ov.color, ov.kind);
      const pulse = 0.84 + Math.sin(elapsedSec * 4.5 + i) * 0.16;
      slot.fillMat.color.copy(zoneColor);
      slot.fillMat.opacity = Math.min(0.76, Math.max(0.46, (ov.opacity || 0.42) * 1.45) * pulse);
      slot.borderMat.color.copy(zoneColor).multiplyScalar(1.38);
      slot.borderMat.opacity = 0.82 + Math.sin(elapsedSec * 4.5 + i) * 0.16;

      if (ov.arrows) {
        for (const arrow of ov.arrows) {
          if (arrowIdx >= MAX_TACTICAL_ARROWS) break;
          const aSlot = this.tacticalArrowPool[arrowIdx++];
          aSlot.group.visible = true;

          // Clamp visual arc height <= 2.45m so tactical arrows stay gracefully inside the broadcast frame!
          const arcH = Math.min(2.45, Math.max(0.85, arrow.arcHeightM ?? 1.55));
          const arrowColor = resolveHighContrastTacticalColor(arrow.color, ov.kind);

          // Horizontal lateral normal perpendicular to arrow travel direction
          const dirX = arrow.to.x - arrow.from.x;
          const dirZ = arrow.to.z - arrow.from.z;
          const horizLen = Math.max(0.01, Math.hypot(dirX, dirZ));
          const perpX = -dirZ / horizLen;
          const perpZ = dirX / horizLen;

          const posArr = aSlot.ribbonPositions;
          for (let s = 0; s < ARROW_SEGMENTS; s++) {
            const t = s / (ARROW_SEGMENTS - 1);
            const px = THREE.MathUtils.lerp(arrow.from.x, arrow.to.x, t);
            const pz = THREE.MathUtils.lerp(arrow.from.z, arrow.to.z, t);
            const py = 0.18 + Math.sin(t * Math.PI) * arcH;
            // Taper smoothly from tail to thick luminous ribbon body
            const halfW = 0.032 + Math.sin(t * Math.PI) * 0.038 + t * 0.022;

            const i0 = s * 6;
            posArr[i0] = px + perpX * halfW;
            posArr[i0 + 1] = py;
            posArr[i0 + 2] = pz + perpZ * halfW;

            posArr[i0 + 3] = px - perpX * halfW;
            posArr[i0 + 4] = py;
            posArr[i0 + 5] = pz - perpZ * halfW;
          }
          (aSlot.ribbonMesh.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;

          // Bold 3D arrowhead cone aligned tangent to end of curve
          const tPrev = 0.9;
          this.tmpVecA.set(
            THREE.MathUtils.lerp(arrow.from.x, arrow.to.x, tPrev),
            0.18 + Math.sin(tPrev * Math.PI) * arcH,
            THREE.MathUtils.lerp(arrow.from.z, arrow.to.z, tPrev),
          );
          this.tmpVecB.set(arrow.to.x, 0.22, arrow.to.z);
          aSlot.head.position.copy(this.tmpVecB);
          aSlot.head.lookAt(
            this.tmpVecB.x + (this.tmpVecB.x - this.tmpVecA.x),
            this.tmpVecB.y + (this.tmpVecB.y - this.tmpVecA.y),
            this.tmpVecB.z + (this.tmpVecB.z - this.tmpVecA.z),
          );

          // Animated luminous energy bead gliding cleanly along the tactical arrow arc!
          const beadT = (elapsedSec * 0.72 + arrowIdx * 0.28) % 1;
          aSlot.pulseOrb.position.set(
            THREE.MathUtils.lerp(arrow.from.x, arrow.to.x, beadT),
            0.18 + Math.sin(beadT * Math.PI) * arcH,
            THREE.MathUtils.lerp(arrow.from.z, arrow.to.z, beadT),
          );
          aSlot.pulseOrb.scale.setScalar(0.75 + Math.sin(beadT * Math.PI) * 0.55);

          aSlot.ribbonMat.color.copy(arrowColor).multiplyScalar(1.3);
          aSlot.headMat.color.copy(arrowColor).multiplyScalar(1.55);
          aSlot.pulseMat.color.copy(arrowColor).multiplyScalar(2.0);
        }
      }
    }

    for (let j = arrowIdx; j < MAX_TACTICAL_ARROWS; j++) {
      this.tacticalArrowPool[j].group.visible = false;
    }
  }

  public dispose(): void {
    this.root.parent?.remove(this.root);
    for (const g of this.geometries) g.dispose();
    for (const m of this.materials) m.dispose();
    for (const t of this.textures) t.dispose();
  }
}
