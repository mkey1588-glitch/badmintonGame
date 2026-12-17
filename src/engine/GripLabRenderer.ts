import * as THREE from 'three';
import type { GripType, HandleBevelNumber } from '../types/game';
import type { CourtMaterialBundle } from './CourtMaterials';

interface HandleBevelVisual {
  bevel: HandleBevelNumber;
  mesh: THREE.Mesh;
  material: THREE.MeshStandardMaterial;
  labelMesh: THREE.Mesh;
  normal: THREE.Vector3;
  basePos: THREE.Vector3;
}

interface FingerJoints {
  base: THREE.Group;
  mid: THREE.Group;
  tip: THREE.Group;
}

interface GripPoseConfig {
  /**
   * Rotation of the handle+racket around its longitudinal Y axis relative to the hand (rad).
   * Right-handed Y-up: +rotY moves (-X) Bevel 7 toward (+Z) front/thumb!
   */
  handleRollRad: number;
  /** Hand vertical slide along handle (lower = power grip, higher = net kill short grip). */
  handHeightOffset: number;
  /** Slight ergonomic hand pitch/roll tilt. */
  handTiltX: number;
  handTiltZ: number;
  /** Palm radial distance from handle (larger = clear palm air gap 掌心留空). */
  palmGapOffset: number;
  /** Thumb articulation: [cmcSlideY, cmcYawY, cmcAbductZ, mcpFlexY, ipFlexY]. */
  thumb: [number, number, number, number, number];
  /** Index finger: [slideY, splayUpX, mcpCurl, pipCurl, dipCurl]. */
  index: [number, number, number, number, number];
  /** Middle, ring, pinky: [mcpCurl, pipCurl, dipCurl]. */
  middle: [number, number, number];
  ring: [number, number, number];
  pinky: [number, number, number];
  /** Highlighted bevels & colors (strictly matching gripCurriculum.ts!). */
  bevelHighlights: Partial<Record<HandleBevelNumber, number>>;
  accentHex: number;
  isError: boolean;
  showPalmGap: boolean;
}

/**
 * Pedagogical 3D hand poses matching BWF & 《羽毛球运动教程》 bevel coordinates:
 * Handle local axis = Y (butt cap at -Y, shaft/hoop at +Y).
 * Cross-section at handleRollRad = 0:
 *   Bevel 1 (0°):   +Z top narrow edge (aligned with vertical racket hoop plane)
 *   Bevel 2 (45°):  +X/+Z upper-right diagonal (Forehand 虎口 V-line)
 *   Bevel 3 (90°):  +X right wide face (parallel to stringbed, index trigger side)
 *   Bevel 4 (135°): +X/-Z lower-right diagonal
 *   Bevel 5 (180°): -Z bottom narrow edge
 *   Bevel 6 (225°): -X/-Z lower-left diagonal
 *   Bevel 7 (270°): -X left wide face (Backhand thumb wide face!)
 *   Bevel 8 (315°): -X/+Z upper-left diagonal (Bevel grip thumb bevel!)
 *
 * Right-handed rotation.y = +theta rotates (x, z) -> (x cos t + z sin t, -x sin t + z cos t):
 *   +theta rotates Bevel 7 (-1, 0) to (-cos t, +sin t) => directly onto the front +Z thumb pad!
 *   -theta rotates Bevel 3 (+1, 0) to (+cos t, +sin t) => directly onto front +Z for panhandle!
 */
const GRIP_POSES: Record<GripType, GripPoseConfig> = {
  forehand: {
    handleRollRad: 0.0,
    handHeightOffset: -0.22,
    handTiltX: 0.1,
    handTiltZ: -0.05,
    palmGapOffset: 0.068,
    // Thumb wraps softly across front-left onto Bevel 8
    thumb: [0.08, 0.15, 0.24, 0.32, 0.35],
    // Index extended higher as "扳机指" (trigger finger) gripping Bevel 3
    index: [0.18, 0.22, 0.78, 0.82, 0.56],
    middle: [0.88, 0.96, 0.64],
    ring: [0.92, 0.98, 0.68],
    pinky: [0.95, 1.0, 0.7],
    bevelHighlights: {
      2: 0x10b981, // Primary emerald: 虎口 V-web bevel 2
      3: 0x34d399, // Index trigger wide face 3
      8: 0x38bdf8, // Thumb rest bevel 8
    },
    accentHex: 0x10b981,
    isError: false,
    showPalmGap: true,
  },
  backhand: {
    // +0.44*PI (+79°) swings Bevel 7 (-X left wide face) straight onto +Z front right under the flat thumb pad!
    handleRollRad: Math.PI * 0.44,
    handHeightOffset: -0.08,
    handTiltX: 0.05,
    handTiltZ: 0.04,
    palmGapOffset: 0.09, // Extra clear hollow air gap in palm for explosive finger squeeze!
    // Straightened thumb pad pressing flat & firmly upward along Bevel 7 wide face!
    thumb: [0.14, 0.12, -0.08, 0.16, -0.08],
    // Index pulls closer to middle finger on opposing Bevel 3
    index: [0.05, 0.05, 0.86, 0.94, 0.64],
    middle: [0.86, 0.96, 0.66],
    ring: [0.9, 0.98, 0.68],
    pinky: [0.94, 1.0, 0.7],
    bevelHighlights: {
      7: 0xf59e0b, // PRIMARY glowing championship amber ONLY on Bevel 7 (左宽面)!
      3: 0x38bdf8, // Secondary cool cyan anchor on opposite Bevel 3
      1: 0x0ea5e9,
    },
    accentHex: 0xf59e0b,
    isError: false,
    showPalmGap: true,
  },
  panhandle: {
    // -0.45*PI rotates racket stringbed square to net & places Bevel 3 front-right under index/palm!
    handleRollRad: -Math.PI * 0.45,
    handHeightOffset: 0.34, // Short choke-up grip near cone for rapid net kills
    handTiltX: 0.06,
    handTiltZ: -0.08,
    palmGapOffset: 0.048,
    thumb: [0.12, 0.18, 0.2, 0.34, 0.32],
    index: [0.2, 0.18, 0.72, 0.78, 0.54],
    middle: [0.9, 1.0, 0.68],
    ring: [0.94, 1.02, 0.7],
    pinky: [0.96, 1.04, 0.72],
    bevelHighlights: {
      3: 0x06b6d4, // Primary cyan: Bevel 3 front wide face
      1: 0x22d3ee, // Thumb side edge Bevel 1
      2: 0x38bdf8,
    },
    accentHex: 0x06b6d4,
    isError: false,
    showPalmGap: true,
  },
  bevel: {
    // +0.18*PI (+32°) rotates Bevel 8 (upper-left diagonal) directly onto the angled thumb pad!
    handleRollRad: Math.PI * 0.18,
    handHeightOffset: -0.15,
    handTiltX: 0.08,
    handTiltZ: 0.01,
    palmGapOffset: 0.078,
    thumb: [0.12, 0.14, 0.06, 0.24, 0.12],
    index: [0.12, 0.12, 0.82, 0.88, 0.6],
    middle: [0.87, 0.96, 0.64],
    ring: [0.9, 0.98, 0.66],
    pinky: [0.94, 1.0, 0.68],
    bevelHighlights: {
      8: 0xa855f7, // Primary violet: Bevel 8 diagonal thumb face
      7: 0x6366f1,
      2: 0x38bdf8,
    },
    accentHex: 0xa855f7,
    isError: false,
    showPalmGap: true,
  },
  wrong_frying_pan: {
    // Flat frying-pan face + clenched death-grip fist with ZERO palm gap & thumb locked across fingers!
    handleRollRad: -Math.PI * 0.48,
    handHeightOffset: -0.2,
    handTiltX: -0.03,
    handTiltZ: -0.1,
    palmGapOffset: -0.02, // Palm mashed flat against handle — zero air gap!
    // Thumb clamps tightly inward & across the front of the curled index/middle knuckles!
    thumb: [0.06, 0.22, 0.36, 0.42, 0.38],
    index: [0.01, 0.0, 1.06, 1.15, 0.82],
    middle: [1.08, 1.18, 0.84],
    ring: [1.1, 1.18, 0.86],
    pinky: [1.12, 1.2, 0.88],
    bevelHighlights: {
      3: 0xef4444,
      7: 0xdc2626,
      1: 0xf97316,
      5: 0xf97316,
    },
    accentHex: 0xef4444,
    isError: true,
    showPalmGap: false,
  },
};

const BEVEL_SHORT_LABELS: Record<HandleBevelNumber, string> = {
  1: '顶窄',
  2: '右上斜',
  3: '右宽面',
  4: '右下斜',
  5: '底窄',
  6: '左下斜',
  7: '左宽面',
  8: '左上斜',
};

const damp = (cur: number, target: number, lambda: number, dt: number): number =>
  THREE.MathUtils.lerp(cur, target, 1 - Math.exp(-lambda * dt));

/** Clean matte athletic overgrip leather strip texture (without baked labels). */
function createBevelLeatherTexture(isWide: boolean): THREE.CanvasTexture {
  const w = isWide ? 192 : 128;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = isWide ? '#2a3646' : '#1e2836';
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.09)';
  ctx.lineWidth = 3;
  for (let y = -w; y < h + w; y += 56) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y + 36);
    ctx.stroke();
  }

  ctx.strokeStyle = 'rgba(226, 232, 240, 0.36)';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, w - 4, h - 4);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/** Transparent overlay texture holding crisp numbered bevel badges (`1`..`8` + Chinese label). */
function createBevelBadgeOverlayTexture(
  bevelNum: HandleBevelNumber,
  isWide: boolean,
): THREE.CanvasTexture {
  const w = isWide ? 192 : 128;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, w, h);

  const drawBadge = (cy: number) => {
    ctx.fillStyle = 'rgba(6, 12, 20, 0.84)';
    ctx.beginPath();
    ctx.roundRect(w * 0.1, cy - 38, w * 0.8, 76, 12);
    ctx.fill();

    ctx.strokeStyle = 'rgba(248, 250, 252, 0.68)';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#f8fafc';
    ctx.font = '800 34px "Rajdhani", system-ui, sans-serif';
    ctx.fillText(String(bevelNum), w * 0.5, cy - 9);

    ctx.fillStyle = '#cbd5e1';
    ctx.font = '700 15px "Noto Sans SC", "PingFang SC", system-ui, sans-serif';
    ctx.fillText(BEVEL_SHORT_LABELS[bevelNum], w * 0.5, cy + 20);
  };

  drawBadge(80);
  drawBadge(h - 80);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/** Circular studio pedestal dial texture with precision 8-bevel degree markings. */
function createPedestalDialTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const c = size / 2;

  const bg = ctx.createRadialGradient(c, c, 20, c, c, c);
  bg.addColorStop(0, '#132030');
  bg.addColorStop(0.65, '#0b131e');
  bg.addColorStop(1, '#060a10');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = 'rgba(56, 189, 248, 0.25)';
  ctx.lineWidth = 2;
  [120, 175, 224].forEach((r) => {
    ctx.beginPath();
    ctx.arc(c, c, r, 0, Math.PI * 2);
    ctx.stroke();
  });

  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    ctx.strokeStyle =
      i % 2 === 0 ? 'rgba(16, 185, 129, 0.45)' : 'rgba(245, 158, 11, 0.35)';
    ctx.lineWidth = i % 2 === 0 ? 2.5 : 1.5;
    ctx.beginPath();
    ctx.moveTo(c + Math.cos(a) * 120, c + Math.sin(a) * 120);
    ctx.lineTo(c + Math.cos(a) * 232, c + Math.sin(a) * 232);
    ctx.stroke();
  }

  ctx.strokeStyle = 'rgba(226, 232, 240, 0.2)';
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 72; i++) {
    const a = (i / 72) * Math.PI * 2;
    const inner = i % 9 === 0 ? 204 : 216;
    ctx.beginPath();
    ctx.moveTo(c + Math.cos(a) * inner, c + Math.sin(a) * inner);
    ctx.lineTo(c + Math.cos(a) * 224, c + Math.sin(a) * 224);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Creates a smooth organic beveled rounded-contour palm mesh (ZERO boxy 90° edges!).
 */
function createOrganicPalmGeometry(): THREE.ExtrudeGeometry {
  // Silhouette in the (Y vertical, Z depth) plane extruded along X thickness with thick smooth bevels!
  const shape = new THREE.Shape();
  // Start at wrist bottom-back (-Z, -Y) -> sweep organically around palm contour
  shape.moveTo(-0.22, -0.44);
  shape.bezierCurveTo(-0.30, -0.22, -0.32, 0.14, -0.24, 0.38); // Back/pinky heel to outer edge
  shape.bezierCurveTo(-0.16, 0.48, 0.12, 0.48, 0.24, 0.38); // Rounded MCP knuckle ridge top
  shape.bezierCurveTo(0.32, 0.26, 0.31, -0.06, 0.26, -0.28); // Front/thenar ridge
  shape.bezierCurveTo(0.21, -0.46, 0.08, -0.52, -0.04, -0.52); // Smooth taper into wrist
  shape.bezierCurveTo(-0.14, -0.52, -0.19, -0.49, -0.22, -0.44);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.12,
    bevelEnabled: true,
    bevelThickness: 0.095,
    bevelSize: 0.065,
    bevelSegments: 6,
    curveSegments: 16,
  });

  // Extrude is along +Z in shape space (shape X->Z, shape Y->Y); rotate so shape X aligns with world Z and depth along world X!
  geo.rotateY(Math.PI / 2);
  geo.center();
  return geo;
}

/**
 * Dedicated 3D Interactive Grip Anatomy Studio ("3D 握拍解剖实验室").
 * Renders an enlarged octagonal beveled handle (Bevels 1–8), seamless organic 3D right hand,
 * lower racket frame & translucent stringbed orientation wings, glowing anatomical callouts,
 * exploded bevel X-ray mode, and live forearm pronation whip demonstration!
 */
export class GripLabRenderer {
  public readonly scene: THREE.Scene;
  public readonly camera: THREE.PerspectiveCamera;

  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly materials: THREE.Material[] = [];
  private readonly textures: THREE.Texture[] = [];

  private readonly turntableRoot: THREE.Group;
  private readonly pronationPivot: THREE.Group;
  private readonly handleGroup: THREE.Group;
  private readonly handGroup: THREE.Group;

  private readonly bevelVisuals: HandleBevelVisual[] = [];
  private readonly handMaterial: THREE.MeshStandardMaterial;
  private readonly nailMaterial: THREE.MeshStandardMaterial;

  // Articulated seamless hand bones
  private readonly thumbCmc: THREE.Group;
  private readonly thumbMcp: THREE.Group;
  private readonly thumbIp: THREE.Group;
  private readonly indexFinger: FingerJoints;
  private readonly middleFinger: FingerJoints;
  private readonly ringFinger: FingerJoints;
  private readonly pinkyFinger: FingerJoints;

  // Pedagogical 3D indicators
  private readonly vWebMarker: THREE.Group;
  private readonly vWebMat: THREE.MeshBasicMaterial;
  private readonly thumbPressureOrb: THREE.Mesh;
  private readonly thumbPressureMat: THREE.MeshBasicMaterial;
  private readonly indexTriggerRing: THREE.Mesh;
  private readonly indexTriggerMat: THREE.MeshBasicMaterial;
  private readonly palmGapOrb: THREE.Mesh;
  private readonly palmGapMat: THREE.MeshBasicMaterial;
  private readonly errorWarningGroup: THREE.Group;
  private readonly errorWarningMat: THREE.MeshBasicMaterial;
  private readonly pronationArcMesh: THREE.Mesh;
  private readonly pronationArcMat: THREE.MeshBasicMaterial;
  private readonly pedestalRingMat: THREE.MeshBasicMaterial;

  // Interactive camera & studio state (framed cleanly so full handle, hand, cone & lower racket hoop stay unobstructed!)
  private activeGrip: GripType = 'forehand';
  private explodedView = false;
  private bevelLabelsVisible = true;
  private explodeFactor = 0;

  private orbitYaw = 0.42;
  private orbitPitch = 0.2;
  private targetYaw = 0.42;
  private targetPitch = 0.2;
  private orbitRadius = 5.9;
  private targetRadius = 5.9;

  // Live forearm pronation whip demo timer
  private pronationDemoTime = -1;
  private readonly pronationDemoDuration = 1.45;

  constructor(
    studioEnvMap: THREE.Texture,
    sharedMaterials: CourtMaterialBundle,
  ) {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x060b12);
    this.scene.environment = studioEnvMap;

    this.camera = new THREE.PerspectiveCamera(38, 16 / 9, 0.1, 40);
    this.camera.position.set(2.4, 1.5, 5.4);
    this.camera.lookAt(0, 0.45, 0);

    const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      this.geometries.push(g);
      return g;
    };
    const trackMat = <T extends THREE.Material>(m: T): T => {
      this.materials.push(m);
      return m;
    };
    const trackTex = <T extends THREE.Texture>(t: T): T => {
      this.textures.push(t);
      return t;
    };

    // ========================================================================
    // 1. Three-Point Studio Lighting (Warm Key + Emerald Rim + Cool Fill)
    // ========================================================================
    const hemi = new THREE.HemisphereLight(0xb8dbfa, 0x102820, 0.78);
    this.scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff7e6, 2.35);
    keyLight.position.set(4.5, 6.2, 5.4);
    this.scene.add(keyLight);

    const emeraldRim = new THREE.DirectionalLight(0x34d399, 1.65);
    emeraldRim.position.set(-5.2, 3.6, -4.5);
    this.scene.add(emeraldRim);

    const coolFill = new THREE.PointLight(0x38bdf8, 8.5, 16, 1.7);
    coolFill.position.set(-3.6, -1.2, 4.2);
    this.scene.add(coolFill);

    // ========================================================================
    // 2. Museum-Grade Studio Pedestal Floor
    // ========================================================================
    const dialTex = trackTex(createPedestalDialTexture());
    const pedestal = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(2.15, 2.32, 0.14, 48)),
      trackMat(
        new THREE.MeshStandardMaterial({
          map: dialTex,
          roughness: 0.36,
          metalness: 0.45,
        }),
      ),
    );
    pedestal.position.set(0, -1.82, 0);
    this.scene.add(pedestal);

    this.pedestalRingMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x10b981,
        transparent: true,
        opacity: 0.85,
      }),
    );
    const pedestalRing = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(2.18, 0.02, 10, 64)),
      this.pedestalRingMat,
    );
    pedestalRing.rotation.x = Math.PI / 2;
    pedestalRing.position.set(0, -1.74, 0);
    this.scene.add(pedestalRing);

    // ========================================================================
    // 3. Central Anatomy Assembly (Turntable -> Pronation Pivot -> Handle + Hand)
    // ========================================================================
    this.turntableRoot = new THREE.Group();
    this.turntableRoot.position.set(0, -0.14, 0);
    this.turntableRoot.rotation.z = -0.18;
    this.turntableRoot.rotation.x = 0.14;
    this.scene.add(this.turntableRoot);

    this.pronationPivot = new THREE.Group();
    this.turntableRoot.add(this.pronationPivot);

    // Glowing forearm pronation motion arc (shown during pronation demo!)
    this.pronationArcMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    this.pronationArcMesh = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.95, 0.026, 10, 48, Math.PI * 0.72)),
      this.pronationArcMat,
    );
    this.pronationArcMesh.rotation.x = Math.PI / 2;
    this.pronationArcMesh.position.y = -0.92;
    this.turntableRoot.add(this.pronationArcMesh);

    // ========================================================================
    // 4. Precision Octagonal Beveled Handle (Bevels 1–8) + Cone + Shaft + Lower Hoop
    // ========================================================================
    this.handleGroup = new THREE.Group();
    this.pronationPivot.add(this.handleGroup);

    const halfX = 0.255;
    const halfZ = 0.315;
    const cutX = 0.125;
    const cutZ = 0.135;
    const handleLen = 2.08;

    const verts: Array<[number, number]> = [
      [-halfX + cutX, halfZ], // 0: start Bevel 1 (+Z top narrow)
      [halfX - cutX, halfZ], // 1: start Bevel 2 (+X/+Z upper-right diagonal)
      [halfX, halfZ - cutZ], // 2: start Bevel 3 (+X right wide face)
      [halfX, -halfZ + cutZ], // 3: start Bevel 4 (+X/-Z lower-right diagonal)
      [halfX - cutX, -halfZ], // 4: start Bevel 5 (-Z bottom narrow)
      [-halfX + cutX, -halfZ], // 5: start Bevel 6 (-X/-Z lower-left diagonal)
      [-halfX, -halfZ + cutZ], // 6: start Bevel 7 (-X left wide face)
      [-halfX, halfZ - cutZ], // 7: start Bevel 8 (-X/+Z upper-left diagonal)
    ];

    const coreShape = new THREE.Shape();
    verts.forEach(([vx, vz], idx) => {
      if (idx === 0) coreShape.moveTo(vx * 0.84, vz * 0.84);
      else coreShape.lineTo(vx * 0.84, vz * 0.84);
    });
    coreShape.closePath();
    const coreGeo = trackGeo(
      new THREE.ExtrudeGeometry(coreShape, {
        depth: handleLen - 0.04,
        bevelEnabled: false,
      }),
    );
    coreGeo.rotateX(Math.PI / 2);
    coreGeo.translate(0, (handleLen - 0.04) * 0.5, 0);
    const coreMesh = new THREE.Mesh(
      coreGeo,
      trackMat(
        new THREE.MeshStandardMaterial({
          color: 0x0c131d,
          roughness: 0.6,
          metalness: 0.4,
        }),
      ),
    );
    this.handleGroup.add(coreMesh);

    for (let i = 0; i < 8; i++) {
      const bevelNum = (i + 1) as HandleBevelNumber;
      const [x0, z0] = verts[i];
      const [x1, z1] = verts[(i + 1) % 8];
      const mx = (x0 + x1) * 0.5;
      const mz = (z0 + z1) * 0.5;
      const faceWidth = Math.hypot(x1 - x0, z1 - z0);
      const isWide = bevelNum === 3 || bevelNum === 7;

      const dx = x1 - x0;
      const dz = z1 - z0;
      const normal = new THREE.Vector3(-dz, 0, dx).normalize();

      const bevelTex = trackTex(createBevelLeatherTexture(isWide));
      const bevelMat = trackMat(
        new THREE.MeshStandardMaterial({
          map: bevelTex,
          color: 0xdbe5f0,
          emissive: new THREE.Color(0x000000),
          emissiveIntensity: 0.0,
          roughness: 0.56,
          metalness: 0.12,
        }),
      );

      const stripGeo = trackGeo(
        new THREE.BoxGeometry(faceWidth * 0.985, handleLen, 0.036),
      );
      const stripMesh = new THREE.Mesh(stripGeo, bevelMat);

      const basePos = new THREE.Vector3(mx, 0, mz).addScaledVector(
        normal,
        -0.014,
      );
      stripMesh.position.copy(basePos);
      stripMesh.rotation.y = Math.atan2(normal.x, normal.z);
      this.handleGroup.add(stripMesh);

      const badgeTex = trackTex(createBevelBadgeOverlayTexture(bevelNum, isWide));
      const labelMesh = new THREE.Mesh(
        trackGeo(new THREE.PlaneGeometry(faceWidth * 0.96, handleLen * 0.98)),
        trackMat(
          new THREE.MeshBasicMaterial({
            map: badgeTex,
            transparent: true,
            opacity: 1.0,
            side: THREE.FrontSide,
            depthWrite: false,
          }),
        ),
      );
      labelMesh.position.z = 0.021;
      stripMesh.add(labelMesh);

      this.bevelVisuals.push({
        bevel: bevelNum,
        mesh: stripMesh,
        material: bevelMat,
        labelMesh,
        normal,
        basePos,
      });
    }

    // Flared Butt Cap (底盖)
    const buttCap = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.32, 0.37, 0.2, 8)),
      trackMat(
        new THREE.MeshStandardMaterial({
          color: 0x0f172a,
          roughness: 0.3,
          metalness: 0.65,
        }),
      ),
    );
    buttCap.position.y = -handleLen * 0.5 - 0.09;
    buttCap.rotation.y = Math.PI / 8;
    buttCap.scale.set(0.84, 1, 1.04);
    this.handleGroup.add(buttCap);

    const buttRing = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.325, 0.33, 0.05, 8)),
      trackMat(
        new THREE.MeshStandardMaterial({
          color: 0xf59e0b,
          roughness: 0.25,
          metalness: 0.85,
        }),
      ),
    );
    buttRing.position.y = -handleLen * 0.5 + 0.02;
    buttRing.rotation.y = Math.PI / 8;
    buttRing.scale.set(0.84, 1, 1.04);
    this.handleGroup.add(buttRing);

    // Tapered Cone (锥盖) + Compact Carbon Shaft + Visible Lower Racket Hoop & Stringbed Orientation Wings!
    const cone = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.105, 0.3, 0.44, 8)),
      sharedMaterials.carbonFiber,
    );
    cone.position.y = handleLen * 0.5 + 0.2;
    cone.rotation.y = Math.PI / 8;
    cone.scale.set(0.85, 1, 1.02);
    this.handleGroup.add(cone);

    const shaft = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.064, 0.074, 0.68, 16)),
      sharedMaterials.carbonFiber,
    );
    shaft.position.y = handleLen * 0.5 + 0.72;
    this.handleGroup.add(shaft);

    const tJointY = handleLen * 0.5 + 1.08;
    const tJoint = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.13, 0.18, 0.22)),
      trackMat(
        new THREE.MeshStandardMaterial({
          color: 0xf59e0b,
          roughness: 0.28,
          metalness: 0.8,
        }),
      ),
    );
    tJoint.position.y = tJointY;
    this.handleGroup.add(tJoint);

    // Lower racket frame V-hoop & translucent cyan stringbed in Y-Z plane (always visible inside camera frame!)
    const frameArcPts = [
      new THREE.Vector3(0, tJointY + 0.62, -0.76),
      new THREE.Vector3(0, tJointY + 0.22, -0.44),
      new THREE.Vector3(0, tJointY + 0.02, 0),
      new THREE.Vector3(0, tJointY + 0.22, 0.44),
      new THREE.Vector3(0, tJointY + 0.62, 0.76),
    ];
    const frameArc = new THREE.CatmullRomCurve3(frameArcPts);
    const frameMesh = new THREE.Mesh(
      trackGeo(new THREE.TubeGeometry(frameArc, 28, 0.052, 10, false)),
      sharedMaterials.carbonFiber,
    );
    this.handleGroup.add(frameMesh);

    const stringHint = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(1.36, 0.52)),
      trackMat(
        new THREE.MeshBasicMaterial({
          color: 0x38bdf8,
          transparent: true,
          opacity: 0.2,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
      ),
    );
    stringHint.rotation.y = Math.PI / 2;
    stringHint.position.y = tJointY + 0.4;
    this.handleGroup.add(stringHint);

    // Subtle crisp stringbed grid lines so racket face angle is 100% unmistakable!
    const gridVerts: number[] = [];
    for (let gz = -0.58; gz <= 0.58; gz += 0.145) {
      gridVerts.push(0, tJointY + 0.18, gz, 0, tJointY + 0.62, gz);
    }
    for (let gy = 0.24; gy <= 0.58; gy += 0.11) {
      gridVerts.push(0, tJointY + gy, -0.66, 0, tJointY + gy, 0.66);
    }
    const gridGeo = trackGeo(new THREE.BufferGeometry());
    gridGeo.setAttribute('position', new THREE.Float32BufferAttribute(gridVerts, 3));
    const stringGrid = new THREE.LineSegments(
      gridGeo,
      trackMat(
        new THREE.LineBasicMaterial({
          color: 0x7dd3fc,
          transparent: true,
          opacity: 0.45,
        }),
      ),
    );
    this.handleGroup.add(stringGrid);

    // ========================================================================
    // 5. Seamless Organic Articulated 3D Right Hand (Zero Box Edges, Zero Joint Gaps!)
    // ========================================================================
    this.handGroup = new THREE.Group();
    this.pronationPivot.add(this.handGroup);

    this.handMaterial = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xdfb290,
        roughness: 0.52,
        metalness: 0.04,
        transparent: true,
        opacity: 1.0,
      }),
    );
    this.nailMaterial = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xf6ddd0,
        roughness: 0.28,
        metalness: 0.05,
        transparent: true,
        opacity: 1.0,
      }),
    );
    const wristbandMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x0f172a,
        roughness: 0.72,
        metalness: 0.1,
      }),
    );
    const wristStripeMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x10b981,
        emissive: 0x059669,
        emissiveIntensity: 0.48,
        roughness: 0.4,
      }),
    );

    const palmRoot = new THREE.Group();
    palmRoot.position.set(0.36, 0, -0.1);
    this.handGroup.add(palmRoot);

    // Smooth organic beveled palm extrusion (replaces boxy BoxGeometry completely!)
    const organicPalmGeo = trackGeo(createOrganicPalmGeometry());
    const palmMesh = new THREE.Mesh(organicPalmGeo, this.handMaterial);
    palmMesh.position.set(0.06, -0.02, -0.02);
    palmRoot.add(palmMesh);

    // Soft sculpted thenar cushion (大鱼际) seamlessly blended into front-lower palm
    const thenarGeo = trackGeo(new THREE.SphereGeometry(0.19, 16, 14));
    thenarGeo.scale(0.72, 1.32, 0.92);
    const thenar = new THREE.Mesh(thenarGeo, this.handMaterial);
    thenar.position.set(-0.02, -0.14, 0.22);
    palmRoot.add(thenar);

    // Seamless wrist-to-forearm loft + athletic wristband
    const wristJoint = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.215, 16, 14)),
      this.handMaterial,
    );
    wristJoint.scale.set(0.84, 0.92, 1.08);
    wristJoint.position.set(0.08, -0.49, -0.06);
    palmRoot.add(wristJoint);

    const wristStub = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.205, 0.235, 0.46, 18)),
      this.handMaterial,
    );
    wristStub.position.set(0.13, -0.71, -0.11);
    wristStub.rotation.z = 0.2;
    wristStub.rotation.x = -0.14;
    palmRoot.add(wristStub);

    const wristband = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.24, 0.258, 0.26, 18)),
      wristbandMat,
    );
    wristband.position.set(0.18, -0.92, -0.15);
    wristband.rotation.z = 0.2;
    wristband.rotation.x = -0.14;
    palmRoot.add(wristband);

    const wristStripe = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.247, 0.252, 0.055, 18)),
      wristStripeMat,
    );
    wristStripe.position.set(0.18, -0.92, -0.15);
    wristStripe.rotation.z = 0.2;
    wristStripe.rotation.x = -0.14;
    palmRoot.add(wristStripe);

    // Helper: builds a seamless 3-phalanx finger with overlapping smooth spherical joints (ZERO gaps at any bend angle!)
    const buildSeamlessFinger = (
      offsetY: number,
      len1: number,
      len2: number,
      len3: number,
      radius: number,
    ): FingerJoints => {
      const base = new THREE.Group();
      base.position.set(0.01, offsetY, 0.24);
      palmRoot.add(base);

      // MCP knuckle sphere (centered at joint pivot!)
      base.add(
        new THREE.Mesh(
          trackGeo(new THREE.SphereGeometry(radius * 1.04, 14, 12)),
          this.handMaterial,
        ),
      );

      // Proximal phalanx cylinder spanning cleanly from 0 to len1
      const cyl1 = trackGeo(
        new THREE.CylinderGeometry(radius * 0.94, radius * 1.0, len1, 14),
      );
      cyl1.rotateX(Math.PI / 2);
      const seg1 = new THREE.Mesh(cyl1, this.handMaterial);
      seg1.position.z = len1 * 0.5;
      base.add(seg1);

      // PIP joint pivot + seamless sphere
      const mid = new THREE.Group();
      mid.position.z = len1;
      base.add(mid);

      mid.add(
        new THREE.Mesh(
          trackGeo(new THREE.SphereGeometry(radius * 0.94, 14, 12)),
          this.handMaterial,
        ),
      );

      const cyl2 = trackGeo(
        new THREE.CylinderGeometry(radius * 0.86, radius * 0.93, len2, 14),
      );
      cyl2.rotateX(Math.PI / 2);
      const seg2 = new THREE.Mesh(cyl2, this.handMaterial);
      seg2.position.z = len2 * 0.5;
      mid.add(seg2);

      // DIP joint pivot + seamless sphere + tapered fingertip dome
      const tip = new THREE.Group();
      tip.position.z = len2;
      mid.add(tip);

      tip.add(
        new THREE.Mesh(
          trackGeo(new THREE.SphereGeometry(radius * 0.86, 14, 12)),
          this.handMaterial,
        ),
      );

      const cyl3 = trackGeo(
        new THREE.CylinderGeometry(radius * 0.72, radius * 0.85, len3, 14),
      );
      cyl3.rotateX(Math.PI / 2);
      const seg3 = new THREE.Mesh(cyl3, this.handMaterial);
      seg3.position.z = len3 * 0.5;
      tip.add(seg3);

      const fingertipDome = new THREE.Mesh(
        trackGeo(new THREE.SphereGeometry(radius * 0.72, 14, 12)),
        this.handMaterial,
      );
      fingertipDome.position.z = len3;
      tip.add(fingertipDome);

      // Flush fingernail curve on dorsal side (+X)
      const nail = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(radius * 0.28, radius * 1.02, len3 * 0.55)),
        this.nailMaterial,
      );
      nail.position.set(radius * 0.74, 0, len3 * 0.68);
      tip.add(nail);

      return { base, mid, tip };
    };

    this.indexFinger = buildSeamlessFinger(0.32, 0.34, 0.24, 0.19, 0.084);
    this.middleFinger = buildSeamlessFinger(0.11, 0.37, 0.26, 0.2, 0.087);
    this.ringFinger = buildSeamlessFinger(-0.11, 0.34, 0.24, 0.19, 0.082);
    this.pinkyFinger = buildSeamlessFinger(-0.31, 0.28, 0.2, 0.17, 0.074);

    // Seamless Articulated Thumb (CMC -> MCP -> IP -> Rounded Pad, extending naturally along +Y & curling toward -X/+Z!)
    const tRad = 0.095;
    this.thumbCmc = new THREE.Group();
    this.thumbCmc.position.set(-0.07, -0.02, 0.27);
    palmRoot.add(this.thumbCmc);

    this.thumbCmc.add(
      new THREE.Mesh(
        trackGeo(new THREE.SphereGeometry(tRad * 1.06, 14, 12)),
        this.handMaterial,
      ),
    );
    const tLen1 = 0.28;
    const tSeg1 = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(tRad * 0.94, tRad * 1.04, tLen1, 14)),
      this.handMaterial,
    );
    tSeg1.position.y = tLen1 * 0.5;
    this.thumbCmc.add(tSeg1);

    this.thumbMcp = new THREE.Group();
    this.thumbMcp.position.y = tLen1;
    this.thumbCmc.add(this.thumbMcp);

    this.thumbMcp.add(
      new THREE.Mesh(
        trackGeo(new THREE.SphereGeometry(tRad * 0.94, 14, 12)),
        this.handMaterial,
      ),
    );
    const tLen2 = 0.25;
    const tSeg2 = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(tRad * 0.86, tRad * 0.93, tLen2, 14)),
      this.handMaterial,
    );
    tSeg2.position.y = tLen2 * 0.5;
    this.thumbMcp.add(tSeg2);

    this.thumbIp = new THREE.Group();
    this.thumbIp.position.y = tLen2;
    this.thumbMcp.add(this.thumbIp);

    this.thumbIp.add(
      new THREE.Mesh(
        trackGeo(new THREE.SphereGeometry(tRad * 0.86, 14, 12)),
        this.handMaterial,
      ),
    );
    const tLen3 = 0.22;
    const tSeg3 = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(tRad * 0.76, tRad * 0.85, tLen3, 14)),
      this.handMaterial,
    );
    tSeg3.position.y = tLen3 * 0.5;
    this.thumbIp.add(tSeg3);

    const tTipDome = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(tRad * 0.76, 14, 12)),
      this.handMaterial,
    );
    tTipDome.position.y = tLen3;
    this.thumbIp.add(tTipDome);

    const tNail = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(tRad * 1.0, tLen3 * 0.55, tRad * 0.26)),
      this.nailMaterial,
    );
    tNail.position.set(0, tLen3 * 0.68, tRad * 0.72);
    this.thumbIp.add(tNail);

    // ========================================================================
    // 6. Glowing 3D Pedagogical Anatomical Callouts
    // ========================================================================
    // 6a. 虎口 V-Web Alignment Chevron
    this.vWebMarker = new THREE.Group();
    this.vWebMarker.position.set(0.24, 0.42, 0.32);
    this.vWebMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x10b981,
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    const vArmGeo = trackGeo(new THREE.CylinderGeometry(0.019, 0.019, 0.32, 8));
    const vLeft = new THREE.Mesh(vArmGeo, this.vWebMat);
    vLeft.position.set(-0.075, 0.09, 0);
    vLeft.rotation.z = 0.48;
    const vRight = new THREE.Mesh(vArmGeo, this.vWebMat);
    vRight.position.set(0.075, 0.09, 0);
    vRight.rotation.z = -0.48;
    this.vWebMarker.add(vLeft, vRight);
    this.handGroup.add(this.vWebMarker);

    // 6b. 拇指压点 Pressure Halo (mounted cleanly on thumb pad inner surface!)
    this.thumbPressureMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xf59e0b,
        transparent: true,
        opacity: 0.88,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    this.thumbPressureOrb = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.105, 0.017, 8, 24)),
      this.thumbPressureMat,
    );
    this.thumbPressureOrb.position.set(0, tLen3 * 0.65, -tRad * 0.95);
    this.thumbIp.add(this.thumbPressureOrb);

    // 6c. 食指扳机位 Trigger Ring
    this.indexTriggerMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x34d399,
        transparent: true,
        opacity: 0.82,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    this.indexTriggerRing = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.112, 0.016, 8, 24)),
      this.indexTriggerMat,
    );
    this.indexTriggerRing.position.set(0, 0, 0.12);
    this.indexFinger.mid.add(this.indexTriggerRing);

    // 6d. 掌心空隙 Air-Gap Energy Bubble
    this.palmGapMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.44,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    this.palmGapOrb = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.135, 16, 16)),
      this.palmGapMat,
    );
    this.palmGapOrb.position.set(0.3, -0.05, -0.04);
    this.handGroup.add(this.palmGapOrb);

    // 6e. Wrong Frying-Pan Grip Red Wrist-Lock Warning Cage
    this.errorWarningGroup = new THREE.Group();
    this.errorWarningGroup.visible = false;
    this.errorWarningMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xef4444,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    );
    for (const wy of [-0.6, 0.05, 0.62]) {
      const warnRing = new THREE.Mesh(
        trackGeo(new THREE.TorusGeometry(0.66, 0.022, 8, 36)),
        this.errorWarningMat,
      );
      warnRing.rotation.x = Math.PI / 2;
      warnRing.position.y = wy;
      this.errorWarningGroup.add(warnRing);
    }
    this.pronationPivot.add(this.errorWarningGroup);

    this.applyGripHighlights(this.activeGrip);
  }

  public setGrip(grip: GripType): void {
    this.activeGrip = grip;
    this.applyGripHighlights(grip);
  }

  public getGrip(): GripType {
    return this.activeGrip;
  }

  public setExplodedView(exploded: boolean): void {
    this.explodedView = exploded;
  }

  public setBevelLabelsVisible(visible: boolean): void {
    this.bevelLabelsVisible = visible;
    for (const bv of this.bevelVisuals) {
      bv.labelMesh.visible = visible;
    }
  }

  /** Interactive 360° drag rotation from mouse/touch input. */
  public rotate(deltaYaw: number, deltaPitch: number): void {
    this.targetYaw += deltaYaw;
    this.targetPitch = THREE.MathUtils.clamp(
      this.targetPitch + deltaPitch,
      -0.85,
      1.05,
    );
  }

  /** Smooth scroll-wheel zoom in Grip Lab studio. */
  public zoom(delta: number): void {
    this.targetRadius = THREE.MathUtils.clamp(
      this.targetRadius + delta,
      3.6,
      8.2,
    );
  }

  /** Plays a live Forearm Pronation/Supination whip demo (or locked stutter for wrong grip!). */
  public triggerPronationDemo(): void {
    this.pronationDemoTime = 0;
  }

  public resize(width: number, height: number): void {
    if (width <= 0 || height <= 0) return;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  private applyGripHighlights(grip: GripType): void {
    const cfg = GRIP_POSES[grip];
    this.pedestalRingMat.color.setHex(cfg.accentHex);
    this.vWebMat.color.setHex(cfg.accentHex);
    this.errorWarningGroup.visible = cfg.isError;
    this.palmGapOrb.visible = cfg.showPalmGap;

    for (const bv of this.bevelVisuals) {
      const hl = cfg.bevelHighlights[bv.bevel];
      if (hl !== undefined) {
        bv.material.emissive.setHex(hl);
        bv.material.emissiveIntensity = cfg.isError ? 0.65 : 0.5;
      } else {
        bv.material.emissive.setHex(0x000000);
        bv.material.emissiveIntensity = 0;
      }
    }
  }

  /** Per-frame smooth spring interpolation of hand, bevel explosion, orbit camera, and pronation demo. */
  public update(dt: number, elapsedSec: number): void {
    const cfg = GRIP_POSES[this.activeGrip];
    const k = 10;

    // 1. Smoothly orbit camera around full handle + hand + lower racket hoop!
    this.orbitYaw = damp(this.orbitYaw, this.targetYaw, 10, dt);
    this.orbitPitch = damp(this.orbitPitch, this.targetPitch, 10, dt);
    this.orbitRadius = damp(this.orbitRadius, this.targetRadius, 10, dt);

    const lookY = 0.46;
    const cosP = Math.cos(this.orbitPitch);
    this.camera.position.set(
      Math.sin(this.orbitYaw) * cosP * this.orbitRadius,
      lookY + Math.sin(this.orbitPitch) * this.orbitRadius,
      Math.cos(this.orbitYaw) * cosP * this.orbitRadius,
    );
    this.camera.lookAt(0, lookY, 0);

    // 2. Subtle floating turntable breathing + Live Forearm Pronation Whip Demo
    this.turntableRoot.position.y = -0.14 + Math.sin(elapsedSec * 1.8) * 0.03;

    let pronationAngle = 0;
    let arcOpacity = 0;
    if (this.pronationDemoTime >= 0) {
      this.pronationDemoTime += dt;
      const t = this.pronationDemoTime / this.pronationDemoDuration;
      if (t >= 1) {
        this.pronationDemoTime = -1;
      } else if (cfg.isError) {
        const attempt = Math.sin(t * Math.PI * 3);
        pronationAngle = attempt * 0.2;
        arcOpacity = 0.85 * Math.sin(t * Math.PI);
        this.pronationArcMat.color.setHex(0xef4444);
      } else {
        const whip =
          t < 0.35
            ? -0.75 * Math.sin((t / 0.35) * (Math.PI * 0.5))
            : t < 0.65
              ? THREE.MathUtils.lerp(
                  -0.75,
                  0.95,
                  THREE.MathUtils.smoothstep((t - 0.35) / 0.3, 0, 1),
                )
              : THREE.MathUtils.lerp(
                  0.95,
                  0,
                  THREE.MathUtils.smoothstep((t - 0.65) / 0.35, 0, 1),
                );
        pronationAngle = whip;
        arcOpacity = 0.82 * Math.sin(t * Math.PI);
        this.pronationArcMat.color.setHex(cfg.accentHex);
      }
    }

    this.pronationPivot.rotation.y = damp(
      this.pronationPivot.rotation.y,
      pronationAngle,
      16,
      dt,
    );
    this.pronationArcMat.opacity = damp(
      this.pronationArcMat.opacity,
      arcOpacity,
      12,
      dt,
    );
    this.pronationArcMesh.rotation.z = elapsedSec * 1.5;

    // 3. Interpolate Handle Roll & Seamless Hand Pose
    this.handleGroup.rotation.y = damp(
      this.handleGroup.rotation.y,
      cfg.handleRollRad,
      k,
      dt,
    );
    this.handGroup.position.y = damp(
      this.handGroup.position.y,
      cfg.handHeightOffset,
      k,
      dt,
    );
    this.handGroup.position.x = damp(
      this.handGroup.position.x,
      cfg.palmGapOffset,
      k,
      dt,
    );
    this.handGroup.rotation.x = damp(this.handGroup.rotation.x, cfg.handTiltX, k, dt);
    this.handGroup.rotation.z = damp(this.handGroup.rotation.z, cfg.handTiltZ, k, dt);

    // Seamless Thumb articulation: curls organically toward handle (-X / -Z)
    const [tSlideY, tCmcYaw, tCmcAbd, tMcpFlex, tIpFlex] = cfg.thumb;
    this.thumbCmc.position.y = damp(this.thumbCmc.position.y, -0.02 + tSlideY, k, dt);
    this.thumbCmc.rotation.y = damp(this.thumbCmc.rotation.y, tCmcYaw, k, dt);
    this.thumbCmc.rotation.z = damp(this.thumbCmc.rotation.z, 0.56 + tCmcAbd, k, dt);
    this.thumbCmc.rotation.x = damp(this.thumbCmc.rotation.x, 0.16, k, dt);
    this.thumbMcp.rotation.z = damp(this.thumbMcp.rotation.z, tMcpFlex, k, dt);
    this.thumbMcp.rotation.x = damp(this.thumbMcp.rotation.x, -tMcpFlex * 0.48, k, dt);
    this.thumbIp.rotation.z = damp(this.thumbIp.rotation.z, tIpFlex * 0.72, k, dt);
    this.thumbIp.rotation.x = damp(this.thumbIp.rotation.x, -tIpFlex * 0.45, k, dt);

    // 4 Seamless Fingers curling smoothly around handle
    const [idxSlide, idxSplay, idx1, idx2, idx3] = cfg.index;
    this.indexFinger.base.position.y = damp(
      this.indexFinger.base.position.y,
      0.32 + idxSlide,
      k,
      dt,
    );
    this.indexFinger.base.rotation.x = damp(
      this.indexFinger.base.rotation.x,
      -idxSplay,
      k,
      dt,
    );
    this.indexFinger.base.rotation.y = damp(this.indexFinger.base.rotation.y, -idx1, k, dt);
    this.indexFinger.mid.rotation.y = damp(this.indexFinger.mid.rotation.y, -idx2, k, dt);
    this.indexFinger.tip.rotation.y = damp(this.indexFinger.tip.rotation.y, -idx3, k, dt);

    const dampFinger = (f: FingerJoints, angles: [number, number, number]) => {
      f.base.rotation.y = damp(f.base.rotation.y, -angles[0], k, dt);
      f.mid.rotation.y = damp(f.mid.rotation.y, -angles[1], k, dt);
      f.tip.rotation.y = damp(f.tip.rotation.y, -angles[2], k, dt);
    };
    dampFinger(this.middleFinger, cfg.middle);
    dampFinger(this.ringFinger, cfg.ring);
    dampFinger(this.pinkyFinger, cfg.pinky);

    // 4. Exploded Bevel X-Ray Mode
    this.explodeFactor = damp(
      this.explodeFactor,
      this.explodedView ? 1 : 0,
      9,
      dt,
    );

    const handAlpha = THREE.MathUtils.lerp(1.0, 0.36, this.explodeFactor);
    this.handMaterial.opacity = handAlpha;
    this.nailMaterial.opacity = handAlpha;
    this.handMaterial.depthWrite = this.explodeFactor < 0.2;

    for (const bv of this.bevelVisuals) {
      bv.mesh.position
        .copy(bv.basePos)
        .addScaledVector(bv.normal, this.explodeFactor * 0.28);

      const hl = cfg.bevelHighlights[bv.bevel];
      if (hl !== undefined) {
        const isPrimaryBackhand =
          this.activeGrip === 'backhand' && bv.bevel === 7;
        const pulse =
          (isPrimaryBackhand ? 0.68 : 0.42) +
          Math.sin(elapsedSec * 5.2 + bv.bevel) * 0.16;
        bv.material.emissiveIntensity =
          (cfg.isError ? 0.72 : pulse) * (this.bevelLabelsVisible ? 1 : 0.45);
      }
    }

    // 5. Animate Pedagogical Callouts
    const calloutPulse = 1 + Math.sin(elapsedSec * 6.5) * 0.12;
    this.vWebMarker.scale.setScalar(calloutPulse);
    this.vWebMarker.visible = this.bevelLabelsVisible;
    this.thumbPressureOrb.scale.setScalar(calloutPulse);
    this.thumbPressureOrb.visible = this.bevelLabelsVisible;
    this.indexTriggerRing.scale.setScalar(calloutPulse);
    this.indexTriggerRing.visible = this.bevelLabelsVisible && !cfg.isError;

    if (cfg.showPalmGap) {
      this.palmGapOrb.visible = true;
      this.palmGapOrb.scale.setScalar(0.92 + Math.sin(elapsedSec * 4.2) * 0.12);
      this.palmGapMat.opacity = this.explodedView ? 0.68 : 0.36;
    }

    if (cfg.isError) {
      this.errorWarningGroup.visible = true;
      this.errorWarningGroup.rotation.y = elapsedSec * 1.4;
      this.errorWarningMat.opacity = 0.55 + Math.sin(elapsedSec * 9.0) * 0.35;
    }
  }

  public dispose(): void {
    for (const g of this.geometries) g.dispose();
    for (const m of this.materials) m.dispose();
    for (const t of this.textures) t.dispose();
  }
}
