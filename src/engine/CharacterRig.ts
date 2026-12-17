import * as THREE from 'three';
import type {
  AthleteState,
  BiomechanicsJointId,
  GripType,
  ShotType,
} from '../types/game';
import type { CourtMaterialBundle } from './CourtMaterials';

export interface CharacterRigOptions {
  jerseyColor: string | number;
  accentColor: string | number;
  shortsColor?: string | number;
  skinColor?: string | number;
  racketAccent?: string | number;
  isGhost?: boolean;
}

interface JointHaloRig {
  group: THREE.Group;
  ring: THREE.Mesh;
  core: THREE.Mesh;
  ringMat: THREE.MeshBasicMaterial;
  coreMat: THREE.MeshBasicMaterial;
  baseColor: THREE.Color;
}

const BIOMECH_COLORS: Record<BiomechanicsJointId, number> = {
  feet_push: 0x10b981, // Emerald ground force
  hip_turn: 0xf59e0b, // Championship gold hip torque
  shoulder_turn: 0xf97316, // Fiery amber shoulder whip
  elbow_lead: 0x38bdf8, // Kinetic sky cyan elbow lead
  forearm_pronation: 0xfef08a, // Blazing white-gold pronation snap
};

const damp = (cur: number, target: number, lambda: number, dt: number): number =>
  THREE.MathUtils.lerp(cur, target, 1 - Math.exp(-lambda * dt));

/**
 * Articulated 3D Badminton Athlete Rig + Holographic Ghost Coach.
 * Local forward direction is -Z (facing the net when facingAngle = 0).
 * Right (racket) arm is on +X, left (balance) arm is on -X.
 */
export class CharacterRig {
  public readonly root: THREE.Group;

  private readonly isGhost: boolean;
  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly materials: THREE.Material[] = [];

  // Skeletal hierarchy pivots
  private readonly pelvis: THREE.Group;
  private readonly spine: THREE.Group;
  private readonly headPivot: THREE.Group;
  private readonly rightShoulder: THREE.Group;
  private readonly rightElbow: THREE.Group;
  private readonly rightForearmTwist: THREE.Group;
  private readonly rightWrist: THREE.Group;
  private readonly racketGroup: THREE.Group;
  private readonly racketHeadMarker: THREE.Object3D;

  private readonly leftShoulder: THREE.Group;
  private readonly leftElbow: THREE.Group;

  private readonly rightHip: THREE.Group;
  private readonly rightKnee: THREE.Group;
  private readonly rightAnkle: THREE.Group;

  private readonly leftHip: THREE.Group;
  private readonly leftKnee: THREE.Group;
  private readonly leftAnkle: THREE.Group;

  // Dynamic color materials (updatable per opponent tier)
  private jerseyMat: THREE.MeshStandardMaterial | null = null;
  private accentMat: THREE.MeshStandardMaterial | null = null;
  private ghostMat: THREE.ShaderMaterial | null = null;

  // Kinetic-chain glowing joint indicators
  private readonly halos: Record<BiomechanicsJointId, JointHaloRig>;
  private readonly racketGlowMat: THREE.MeshBasicMaterial;

  // Animation state memory
  private stridePhase = 0;
  private splitHopTimer = 0;
  private prevSplitTriggered = false;
  private ghostOpacity = 1;

  constructor(
    options: CharacterRigOptions,
    sharedMaterials: CourtMaterialBundle,
  ) {
    this.isGhost = Boolean(options.isGhost);
    this.root = new THREE.Group();
    this.root.name = this.isGhost ? 'GhostCoachRig' : 'BadmintonAthleteRig';

    const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      this.geometries.push(g);
      return g;
    };
    const trackMat = <T extends THREE.Material>(m: T): T => {
      this.materials.push(m);
      return m;
    };

    // ---- Material Setup (PBR Athletic Materials OR Translucent Fresnel Ghost) ----
    let primaryMat: THREE.Material;
    let secondaryMat: THREE.Material;
    let shortsMat: THREE.Material;
    let skinMat: THREE.Material;
    let shoeMat: THREE.Material;
    let hairMat: THREE.Material;
    let racketFrameMat: THREE.Material;
    let stringBedMat: THREE.Material;

    if (this.isGhost) {
      this.ghostMat = trackMat(
        new THREE.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          side: THREE.FrontSide,
          blending: THREE.AdditiveBlending,
          uniforms: {
            uColor: { value: new THREE.Color(0x38bdf8) },
            uRimColor: { value: new THREE.Color(0xa5f3fc) },
            uTime: { value: 0 },
            uOpacity: { value: 0.58 },
          },
          vertexShader: /* glsl */ `
            varying vec3 vNormal;
            varying vec3 vViewDir;
            varying float vWorldY;
            void main() {
              vec4 worldPos = modelMatrix * vec4(position, 1.0);
              vWorldY = worldPos.y;
              vec4 mvPos = viewMatrix * worldPos;
              vNormal = normalize(normalMatrix * normal);
              vViewDir = normalize(-mvPos.xyz);
              gl_Position = projectionMatrix * mvPos;
            }
          `,
          fragmentShader: /* glsl */ `
            uniform vec3 uColor;
            uniform vec3 uRimColor;
            uniform float uTime;
            uniform float uOpacity;
            varying vec3 vNormal;
            varying vec3 vViewDir;
            varying float vWorldY;
            void main() {
              float fresnel = pow(1.0 - clamp(abs(dot(vNormal, vViewDir)), 0.0, 1.0), 2.1);
              float scan = 0.85 + 0.15 * sin(vWorldY * 36.0 - uTime * 5.0);
              vec3 col = mix(uColor, uRimColor, fresnel) * scan * 1.45;
              float alpha = (0.14 + fresnel * 0.78) * uOpacity;
              gl_FragColor = vec4(col, alpha);
            }
          `,
        }),
      );
      primaryMat = this.ghostMat;
      secondaryMat = this.ghostMat;
      shortsMat = this.ghostMat;
      skinMat = this.ghostMat;
      shoeMat = this.ghostMat;
      hairMat = this.ghostMat;
      racketFrameMat = this.ghostMat;
      stringBedMat = trackMat(
        new THREE.MeshBasicMaterial({
          color: 0x7dd3fc,
          transparent: true,
          opacity: 0.24,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
      );
    } else {
      this.jerseyMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: new THREE.Color(options.jerseyColor),
          roughness: 0.64,
          metalness: 0.08,
          bumpMap: sharedMaterials.fabricBumpTexture,
          bumpScale: 0.004,
        }),
      );
      this.accentMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: new THREE.Color(options.accentColor),
          roughness: 0.45,
          metalness: 0.22,
          emissive: new THREE.Color(options.accentColor),
          emissiveIntensity: 0.08,
        }),
      );
      primaryMat = this.jerseyMat;
      secondaryMat = this.accentMat;
      shortsMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: new THREE.Color(options.shortsColor ?? 0x111827),
          roughness: 0.72,
          metalness: 0.05,
        }),
      );
      skinMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: new THREE.Color(options.skinColor ?? 0xdca785),
          roughness: 0.62,
          metalness: 0.04,
        }),
      );
      shoeMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: 0xf8fafc,
          roughness: 0.48,
          metalness: 0.12,
        }),
      );
      hairMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: 0x14181f,
          roughness: 0.75,
          metalness: 0.1,
        }),
      );
      racketFrameMat = sharedMaterials.carbonFiber;
      stringBedMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: 0xf1f5f9,
          transparent: true,
          opacity: 0.34,
          roughness: 0.3,
          metalness: 0.1,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
      );
    }

    const cast = !this.isGhost;
    const addMesh = (
      parent: THREE.Object3D,
      geo: THREE.BufferGeometry,
      mat: THREE.Material,
      pos?: [number, number, number],
      rot?: [number, number, number],
    ): THREE.Mesh => {
      const m = new THREE.Mesh(geo, mat);
      if (pos) m.position.set(pos[0], pos[1], pos[2]);
      if (rot) m.rotation.set(rot[0], rot[1], rot[2]);
      m.castShadow = cast;
      m.receiveShadow = cast;
      parent.add(m);
      return m;
    };

    // ========================================================================
    // 1. Pelvis & Torso Hierarchy
    // ========================================================================
    this.pelvis = new THREE.Group();
    this.pelvis.position.set(0, 0.93, 0);
    this.root.add(this.pelvis);

    // Athletic shorts hip block
    addMesh(
      this.pelvis,
      trackGeo(new THREE.CylinderGeometry(0.145, 0.155, 0.17, 14)),
      shortsMat,
      [0, -0.02, 0],
    );
    // Waistband accent
    addMesh(
      this.pelvis,
      trackGeo(new THREE.CylinderGeometry(0.148, 0.148, 0.032, 14)),
      secondaryMat,
      [0, 0.06, 0],
    );

    this.spine = new THREE.Group();
    this.spine.position.set(0, 0.08, 0);
    this.pelvis.add(this.spine);

    // V-taper athletic torso
    addMesh(
      this.spine,
      trackGeo(new THREE.CylinderGeometry(0.185, 0.14, 0.44, 16)),
      primaryMat,
      [0, 0.22, 0],
    );
    // Chest contour & shoulder yoke stripe
    const chestGeo = trackGeo(new THREE.SphereGeometry(0.18, 14, 10));
    chestGeo.scale(1.06, 0.68, 0.72);
    addMesh(this.spine, chestGeo, primaryMat, [0, 0.34, -0.015]);

    // Sleek V-neck collar & diagonal broadcast jersey sash
    addMesh(
      this.spine,
      trackGeo(new THREE.TorusGeometry(0.082, 0.016, 8, 18)),
      secondaryMat,
      [0, 0.435, 0],
      [Math.PI / 2 + 0.12, 0, 0],
    );
    addMesh(
      this.spine,
      trackGeo(new THREE.BoxGeometry(0.32, 0.045, 0.24)),
      secondaryMat,
      [0, 0.29, 0],
      [0, 0, 0.24],
    );

    // ========================================================================
    // 2. Head, Hair & BWF Athletic Headband
    // ========================================================================
    this.headPivot = new THREE.Group();
    this.headPivot.position.set(0, 0.46, 0);
    this.spine.add(this.headPivot);

    // Neck
    addMesh(
      this.headPivot,
      trackGeo(new THREE.CylinderGeometry(0.052, 0.06, 0.09, 10)),
      skinMat,
      [0, 0.035, 0],
    );
    // Sculpted head oval
    const headGeo = trackGeo(new THREE.SphereGeometry(0.11, 14, 14));
    headGeo.scale(0.92, 1.08, 0.98);
    addMesh(this.headPivot, headGeo, skinMat, [0, 0.165, -0.005]);

    // Athletic hair crown
    const hairGeo = trackGeo(
      new THREE.SphereGeometry(0.114, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.56),
    );
    hairGeo.scale(0.94, 1.06, 1.03);
    addMesh(this.headPivot, hairGeo, hairMat, [0, 0.175, 0.012], [-0.22, 0, 0]);

    // Signature sweat headband
    addMesh(
      this.headPivot,
      trackGeo(new THREE.TorusGeometry(0.105, 0.014, 8, 20)),
      secondaryMat,
      [0, 0.205, 0],
      [Math.PI / 2 - 0.14, 0, 0],
    );

    // ========================================================================
    // 3. Right Arm (Racket Arm: Shoulder -> Elbow -> Forearm Pronation -> Wrist -> Racket)
    // ========================================================================
    const sleeveGeo = trackGeo(new THREE.CapsuleGeometry(0.056, 0.08, 6, 10));
    const upperArmGeo = trackGeo(new THREE.CapsuleGeometry(0.044, 0.19, 6, 10));
    const forearmGeo = trackGeo(new THREE.CapsuleGeometry(0.036, 0.18, 6, 10));
    const handGeo = trackGeo(new THREE.BoxGeometry(0.055, 0.085, 0.04));

    this.rightShoulder = new THREE.Group();
    this.rightShoulder.position.set(0.225, 0.39, 0);
    this.spine.add(this.rightShoulder);

    addMesh(this.rightShoulder, sleeveGeo, primaryMat, [0, -0.045, 0]);
    addMesh(this.rightShoulder, upperArmGeo, skinMat, [0, -0.155, 0]);

    this.rightElbow = new THREE.Group();
    this.rightElbow.position.set(0, -0.275, 0);
    this.rightShoulder.add(this.rightElbow);

    // Explicit axial pronation / supination node!
    this.rightForearmTwist = new THREE.Group();
    this.rightElbow.add(this.rightForearmTwist);

    addMesh(this.rightForearmTwist, forearmGeo, skinMat, [0, -0.13, 0]);
    // Athletic wrist sweatband
    addMesh(
      this.rightForearmTwist,
      trackGeo(new THREE.CylinderGeometry(0.039, 0.038, 0.055, 10)),
      secondaryMat,
      [0, -0.225, 0],
    );

    this.rightWrist = new THREE.Group();
    this.rightWrist.position.set(0, -0.26, 0);
    this.rightForearmTwist.add(this.rightWrist);

    addMesh(this.rightWrist, handGeo, skinMat, [0, -0.035, 0]);

    // ---- High-Detail Carbon Badminton Racket ----
    this.racketGroup = new THREE.Group();
    // Racket extends along -Z from gripped hand when wrist is neutral
    this.racketGroup.position.set(0, -0.045, -0.01);
    this.racketGroup.rotation.x = -Math.PI * 0.42;
    this.rightWrist.add(this.racketGroup);

    const racketAccentMat = this.isGhost
      ? primaryMat
      : trackMat(
          new THREE.MeshStandardMaterial({
            color: new THREE.Color(options.racketAccent ?? options.accentColor),
            roughness: 0.32,
            metalness: 0.65,
          }),
        );
    const gripTapeMat = this.isGhost
      ? primaryMat
      : trackMat(
          new THREE.MeshStandardMaterial({
            color: 0xf8fafc,
            roughness: 0.84,
            metalness: 0.04,
          }),
        );

    // Handle (Y from -0.04 to +0.14 along local racket Y)
    addMesh(
      this.racketGroup,
      trackGeo(new THREE.CylinderGeometry(0.013, 0.015, 0.18, 8)),
      gripTapeMat,
      [0, 0.05, 0],
    );
    // Flared butt cap
    addMesh(
      this.racketGroup,
      trackGeo(new THREE.CylinderGeometry(0.015, 0.019, 0.022, 8)),
      racketAccentMat,
      [0, -0.045, 0],
    );
    // Cone
    addMesh(
      this.racketGroup,
      trackGeo(new THREE.CylinderGeometry(0.0055, 0.013, 0.042, 10)),
      racketFrameMat,
      [0, 0.16, 0],
    );
    // Slim high-modulus carbon shaft (0.24m)
    addMesh(
      this.racketGroup,
      trackGeo(new THREE.CylinderGeometry(0.0038, 0.0044, 0.24, 10)),
      racketFrameMat,
      [0, 0.295, 0],
    );
    // T-joint collar
    addMesh(
      this.racketGroup,
      trackGeo(new THREE.BoxGeometry(0.024, 0.022, 0.012)),
      racketAccentMat,
      [0, 0.415, 0],
    );

    // Isometric ovoid racket head (0.205m wide x 0.248m tall) via TubeGeometry
    const headPts: THREE.Vector3[] = [];
    const headSegs = 28;
    const rx = 0.102;
    const ry = 0.124;
    const centerY = 0.538;
    for (let i = 0; i < headSegs; i++) {
      const a = (i / headSegs) * Math.PI * 2;
      // Subtle isometric squaring near top corners
      const cosA = Math.cos(a);
      const sinA = Math.sin(a);
      const isoBoost = sinA > 0 ? 1 + 0.06 * sinA * Math.abs(cosA) : 1;
      headPts.push(
        new THREE.Vector3(
          cosA * rx * isoBoost,
          centerY + sinA * ry,
          0,
        ),
      );
    }
    const headCurve = new THREE.CatmullRomCurve3(headPts, true);
    const hoopGeo = trackGeo(new THREE.TubeGeometry(headCurve, 36, 0.0068, 8, true));
    addMesh(this.racketGroup, hoopGeo, racketFrameMat);

    // Subtle colored top frame trim accents
    const rimGlowGeo = trackGeo(
      new THREE.TubeGeometry(headCurve, 36, 0.0076, 6, true),
    );
    this.racketGlowMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xfef08a,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    const rimGlow = new THREE.Mesh(rimGlowGeo, this.racketGlowMat);
    this.racketGroup.add(rimGlow);

    // Cross-strung translucent stringbed disc
    const stringShape = new THREE.Shape();
    headPts.forEach((pt, idx) => {
      const px = pt.x * 0.94;
      const py = (pt.y - centerY) * 0.94;
      if (idx === 0) stringShape.moveTo(px, py);
      else stringShape.lineTo(px, py);
    });
    stringShape.closePath();
    const stringGeo = trackGeo(new THREE.ShapeGeometry(stringShape, 16));
    const stringMesh = new THREE.Mesh(stringGeo, stringBedMat);
    stringMesh.position.y = centerY;
    this.racketGroup.add(stringMesh);

    this.racketHeadMarker = new THREE.Object3D();
    this.racketHeadMarker.position.set(0, centerY, 0);
    this.racketGroup.add(this.racketHeadMarker);

    // ========================================================================
    // 4. Left Arm (Balance & Aiming Counter-Rotation Arm)
    // ========================================================================
    this.leftShoulder = new THREE.Group();
    this.leftShoulder.position.set(-0.225, 0.39, 0);
    this.spine.add(this.leftShoulder);

    addMesh(this.leftShoulder, sleeveGeo, primaryMat, [0, -0.045, 0]);
    addMesh(this.leftShoulder, upperArmGeo, skinMat, [0, -0.155, 0]);

    this.leftElbow = new THREE.Group();
    this.leftElbow.position.set(0, -0.275, 0);
    this.leftShoulder.add(this.leftElbow);

    addMesh(this.leftElbow, forearmGeo, skinMat, [0, -0.13, 0]);
    addMesh(this.leftElbow, handGeo, skinMat, [0, -0.28, 0]);

    // ========================================================================
    // 5. Legs (Hips -> Thighs -> Knees -> Calves -> Ankles -> Pro Court Shoes)
    // ========================================================================
    const shortsLegGeo = trackGeo(new THREE.CylinderGeometry(0.088, 0.082, 0.2, 12));
    const thighGeo = trackGeo(new THREE.CapsuleGeometry(0.068, 0.25, 6, 12));
    const calfGeo = trackGeo(new THREE.CapsuleGeometry(0.049, 0.27, 6, 12));
    const sockGeo = trackGeo(new THREE.CylinderGeometry(0.047, 0.043, 0.13, 10));
    const shoeUpperGeo = trackGeo(new THREE.BoxGeometry(0.098, 0.072, 0.245));
    const shoeSoleGeo = trackGeo(new THREE.BoxGeometry(0.104, 0.022, 0.255));
    const gumSoleMat = this.isGhost
      ? primaryMat
      : trackMat(
          new THREE.MeshStandardMaterial({
            color: 0xc28b46, // Classic non-marking badminton gum rubber outsole!
            roughness: 0.72,
          }),
        );

    const buildLeg = (sideX: number) => {
      const hip = new THREE.Group();
      hip.position.set(sideX, -0.05, 0);
      this.pelvis.add(hip);

      addMesh(hip, shortsLegGeo, shortsMat, [0, -0.09, 0]);
      addMesh(hip, thighGeo, skinMat, [0, -0.22, 0]);

      const knee = new THREE.Group();
      knee.position.set(0, -0.43, 0);
      hip.add(knee);

      addMesh(knee, calfGeo, skinMat, [0, -0.2, 0]);
      addMesh(knee, sockGeo, shoeMat, [0, -0.35, 0]);

      const ankle = new THREE.Group();
      ankle.position.set(0, -0.42, 0);
      knee.add(ankle);

      // Court shoe pointing along -Z
      addMesh(ankle, shoeUpperGeo, shoeMat, [0, -0.015, -0.042]);
      addMesh(ankle, shoeSoleGeo, gumSoleMat, [0, -0.048, -0.042]);
      // Side accent stripe on shoe
      addMesh(
        ankle,
        trackGeo(new THREE.BoxGeometry(0.103, 0.024, 0.12)),
        secondaryMat,
        [0, -0.012, -0.03],
      );

      return { hip, knee, ankle };
    };

    const rLeg = buildLeg(0.108);
    this.rightHip = rLeg.hip;
    this.rightKnee = rLeg.knee;
    this.rightAnkle = rLeg.ankle;

    const lLeg = buildLeg(-0.108);
    this.leftHip = lLeg.hip;
    this.leftKnee = lLeg.knee;
    this.leftAnkle = lLeg.ankle;

    // ========================================================================
    // 6. Kinetic-Chain Joint Highlight Halos (5 Biomechanical Stages)
    // ========================================================================
    const makeHalo = (
      parent: THREE.Object3D,
      id: BiomechanicsJointId,
      radius: number,
      offset: [number, number, number],
      rot: [number, number, number],
    ): JointHaloRig => {
      const group = new THREE.Group();
      group.position.set(offset[0], offset[1], offset[2]);
      group.rotation.set(rot[0], rot[1], rot[2]);
      group.visible = false;
      parent.add(group);

      const baseColor = new THREE.Color(BIOMECH_COLORS[id]);
      const ringMat = trackMat(
        new THREE.MeshBasicMaterial({
          color: baseColor.clone().multiplyScalar(1.6),
          transparent: true,
          opacity: 0.9,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
        }),
      );
      const coreMat = trackMat(
        new THREE.MeshBasicMaterial({
          color: baseColor.clone().multiplyScalar(1.4),
          transparent: true,
          opacity: 0.55,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );

      const ring = new THREE.Mesh(
        trackGeo(new THREE.TorusGeometry(radius, 0.015, 10, 32)),
        ringMat,
      );
      const core = new THREE.Mesh(
        trackGeo(new THREE.SphereGeometry(radius * 0.34, 12, 12)),
        coreMat,
      );
      group.add(ring);
      group.add(core);

      return { group, ring, core, ringMat, coreMat, baseColor };
    };

    this.halos = {
      feet_push: makeHalo(
        this.rightAnkle,
        'feet_push',
        0.19,
        [0, -0.02, -0.03],
        [Math.PI / 2, 0, 0],
      ),
      hip_turn: makeHalo(
        this.pelvis,
        'hip_turn',
        0.26,
        [0, 0.02, 0],
        [Math.PI / 2, 0, 0],
      ),
      shoulder_turn: makeHalo(
        this.rightShoulder,
        'shoulder_turn',
        0.16,
        [0, 0, 0],
        [0, Math.PI / 2, 0],
      ),
      elbow_lead: makeHalo(
        this.rightElbow,
        'elbow_lead',
        0.13,
        [0, 0, 0],
        [Math.PI / 2, 0, 0],
      ),
      forearm_pronation: makeHalo(
        this.rightWrist,
        'forearm_pronation',
        0.13,
        [0, 0.05, 0],
        [Math.PI / 2, 0, 0],
      ),
    };
  }

  /** Dynamically re-skins jersey/accent colors (e.g., when switching AI opponent tier). */
  public setJerseyColors(
    jerseyHex: string | number,
    accentHex: string | number,
  ): void {
    if (this.jerseyMat) this.jerseyMat.color.set(jerseyHex);
    if (this.accentMat) {
      this.accentMat.color.set(accentHex);
      this.accentMat.emissive.set(accentHex);
    }
  }

  /** Sets overall visibility (useful for toggling Ghost Coach on/off cleanly). */
  public setVisible(visible: boolean): void {
    this.root.visible = visible;
  }

  /** Adjusts ghost hologram opacity (0..1). */
  public setGhostOpacity(opacity: number): void {
    this.ghostOpacity = opacity;
    if (this.ghostMat) {
      this.ghostMat.uniforms.uOpacity.value = opacity;
    }
  }

  /** Returns the world-space center of the racket stringbed for VFX impact spawning. */
  public getRacketHeadWorldPosition(target: THREE.Vector3): THREE.Vector3 {
    this.root.updateMatrixWorld(true);
    return this.racketHeadMarker.getWorldPosition(target);
  }

  /**
   * Drives full procedural biomechanical pose & kinetic-chain joint highlighting
   * from the live simulation AthleteState.
   */
  public updateFromState(
    state: AthleteState,
    dt: number,
    elapsedSec: number,
    options?: {
      highlightJointOverride?: BiomechanicsJointId | null;
      showKineticChain?: boolean;
      worldOffset?: THREE.Vector3;
    },
  ): void {
    if (this.ghostMat) {
      this.ghostMat.uniforms.uTime.value = elapsedSec;
      this.ghostMat.uniforms.uOpacity.value = this.ghostOpacity;
    }

    // ---- 1. Root World Placement ----
    const ox = options?.worldOffset?.x ?? 0;
    const oy = options?.worldOffset?.y ?? 0;
    const oz = options?.worldOffset?.z ?? 0;
    this.root.position.set(
      state.position.x + ox,
      state.position.y + oy,
      state.position.z + oz,
    );
    this.root.rotation.y = state.facingAngle;

    // ---- 2. Detect Split-Step Trigger for Crisp Hop Animation ----
    if (state.splitStepTriggered && !this.prevSplitTriggered) {
      this.splitHopTimer = 0.24;
    }
    this.prevSplitTriggered = state.splitStepTriggered;
    if (this.splitHopTimer > 0) {
      this.splitHopTimer = Math.max(0, this.splitHopTimer - dt);
    }

    // ---- 3. Compute Base Stance, Running Stride & Lunge Targets ----
    const vx = state.velocity.x;
    const vz = state.velocity.z;
    const horizSpeed = Math.hypot(vx, vz);

    // Transform world velocity & lunge into character-local axes (forward = -Z, right = +X)
    const cosF = Math.cos(-state.facingAngle);
    const sinF = Math.sin(-state.facingAngle);
    const localVx = vx * cosF + vz * sinF;
    const localVz = -vx * sinF + vz * cosF;
    const localLungeX = state.lungeVector.x * cosF + state.lungeVector.z * sinF;
    const localLungeZ = -state.lungeVector.x * sinF + state.lungeVector.z * cosF;
    const lungeMag = Math.min(1, Math.hypot(localLungeX, localLungeZ));

    if (horizSpeed > 0.25) {
      this.stridePhase += dt * (6.2 + horizSpeed * 2.1);
    } else {
      // Gently settle stride phase
      this.stridePhase += dt * 1.4;
    }

    // Target pose variables
    let pelvisY = 0.89;
    let pelvisRotY = 0;
    let pelvisTiltX = 0.08;
    let pelvisTiltZ = 0;

    let spineRotY = 0;
    let spineTiltX = 0.12;
    let spineTiltZ = 0;

    // Legs (right & left hip pitch X, knee bend X, hip splay Z)
    let rHipX = 0.26;
    let rHipZ = 0.09;
    let rKneeX = -0.5;
    let lHipX = 0.24;
    let lHipZ = -0.09;
    let lKneeX = -0.48;

    // Athletic Ready Guard Arms (racket held in front of chest, ready to intercept!)
    let rShX = 0.72;
    let rShY = -0.18;
    let rShZ = 0.36;
    let rElbX = 1.18;
    let rPronation = this.getGripPronationOffset(state.grip);
    let rWristX = -0.25;
    let rWristZ = 0.12;

    let lShX = 0.58;
    let lShZ = -0.42;
    let lElbX = 1.05;

    // Idle ready rhythmic bounce
    const readyBob = Math.sin(elapsedSec * 4.4) * 0.015;
    pelvisY += readyBob;

    // Split-step hop-and-load arc
    if (this.splitHopTimer > 0 || state.stance === 'split_step') {
      const t = 1 - this.splitHopTimer / 0.24;
      const hopArc = Math.sin(Math.min(1, t) * Math.PI);
      pelvisY = 0.82 + hopArc * 0.14;
      rHipZ = 0.26;
      lHipZ = -0.26;
      rHipX = 0.42;
      lHipX = 0.42;
      rKneeX = -0.78;
      lKneeX = -0.78;
      spineTiltX = 0.2;
    } else if (horizSpeed > 0.35 && state.stance !== 'lunging') {
      // Directional running / chasse stride
      const runFactor = Math.min(1, horizSpeed / 5.2);
      const s = Math.sin(this.stridePhase);
      const c = Math.cos(this.stridePhase);
      pelvisY = 0.87 + Math.abs(c) * 0.045 * runFactor;
      pelvisTiltX = Math.max(-0.18, Math.min(0.28, -localVz * 0.045));
      pelvisTiltZ = Math.max(-0.22, Math.min(0.22, -localVx * 0.04));

      rHipX = 0.24 + s * 0.62 * runFactor;
      rKneeX = -0.42 - Math.max(0, -s) * 0.85 * runFactor;
      lHipX = 0.24 - s * 0.62 * runFactor;
      lKneeX = -0.42 - Math.max(0, s) * 0.85 * runFactor;

      rHipZ = 0.1 + Math.abs(localVx) * 0.04;
      lHipZ = -0.1 - Math.abs(localVx) * 0.04;
    }

    // Deep Heel-First Braking Lunge (上网蹬跨弓箭步 / 两侧接杀跨步)
    if (state.stance === 'lunging' || lungeMag > 0.12) {
      const lAmt = Math.max(lungeMag, state.stance === 'lunging' ? 0.88 : 0);
      pelvisY = THREE.MathUtils.lerp(pelvisY, 0.64, lAmt);
      spineTiltX = THREE.MathUtils.lerp(spineTiltX, 0.38, lAmt);
      pelvisTiltZ = THREE.MathUtils.lerp(pelvisTiltZ, -localLungeX * 0.22, lAmt);

      // Lead racket leg (right leg) plunges forward with knee bent over foot
      rHipX = THREE.MathUtils.lerp(rHipX, 1.05, lAmt);
      rKneeX = THREE.MathUtils.lerp(rKneeX, -1.18, lAmt);
      rHipZ = THREE.MathUtils.lerp(rHipZ, 0.16 + localLungeX * 0.22, lAmt);

      // Rear leg trails back for low center-of-gravity stability
      lHipX = THREE.MathUtils.lerp(lHipX, -0.58, lAmt);
      lKneeX = THREE.MathUtils.lerp(lKneeX, -0.46, lAmt);
      lHipZ = THREE.MathUtils.lerp(lHipZ, -0.22, lAmt);

      // Left arm extends rearward as aerodynamic counterbalance!
      lShX = THREE.MathUtils.lerp(lShX, -0.78, lAmt);
      lShZ = THREE.MathUtils.lerp(lShZ, -0.55, lAmt);
      lElbX = THREE.MathUtils.lerp(lElbX, 0.25, lAmt);
    }

    // ---- 4. Five-Phase Biomechanical Swing Kinematics ----
    let racketGlow = 0;
    const isSwinging = state.swingPhase !== 'idle' && state.swingType !== null;
    if (isSwinging) {
      const p = THREE.MathUtils.clamp(state.swingProgress, 0, 1);
      const shot = state.swingType as ShotType;

      if (shot === 'clear' || shot === 'smash' || shot === 'drop') {
        // Authentic 5-Stage Overhead Kinetic Chain:
        // [0..0.32] Coil & Racket Drop (侧身架拍倒拍)
        // [0.32..0.58] Hip -> Shoulder -> Elbow Lead (转髋→转肩→抬肘领拍)
        // [0.58..0.72] Peak Contact + Forearm Pronation Whip (最高点内旋闪腕)
        // [0.72..1.00] Deceleration Follow-Through across left hip (随挥缓冲)
        const isSmash = shot === 'smash';
        const isDrop = shot === 'drop';

        if (p < 0.34) {
          const t = THREE.MathUtils.smoothstep(p / 0.34, 0, 1);
          pelvisRotY = -0.68 * t; // Turn sideways!
          spineRotY = -0.48 * t;
          spineTiltX = 0.08 - 0.18 * t; // Slight chest-open arch
          rShX = THREE.MathUtils.lerp(0.72, 2.38, t);
          rShZ = THREE.MathUtils.lerp(0.36, 0.72, t);
          rElbX = THREE.MathUtils.lerp(1.18, 2.15, t); // Racket drops behind back!
          rPronation = -0.95 * t; // External supinated coil before whip!
          rWristX = -0.45 * t;
          // Non-racket left arm points high toward incoming shuttle
          lShX = THREE.MathUtils.lerp(0.58, 2.15, t);
          lShZ = THREE.MathUtils.lerp(-0.42, -0.18, t);
          lElbX = THREE.MathUtils.lerp(1.05, 0.28, t);
        } else if (p < 0.62) {
          const t = (p - 0.34) / 0.28;
          // Staggered kinetic-chain firing curves!
          const hipT = THREE.MathUtils.smoothstep(Math.min(1, t * 1.45), 0, 1);
          const shT = THREE.MathUtils.smoothstep(
            Math.max(0, Math.min(1, (t - 0.14) * 1.35)),
            0,
            1,
          );
          const whipT = THREE.MathUtils.smoothstep(
            Math.max(0, Math.min(1, (t - 0.36) * 1.65)),
            0,
            1,
          );

          pelvisRotY = THREE.MathUtils.lerp(-0.68, 0.38, hipT);
          spineRotY = THREE.MathUtils.lerp(-0.48, 0.44, shT);
          spineTiltX = THREE.MathUtils.lerp(-0.1, isSmash ? 0.28 : 0.12, shT);

          // Elbow leads up high -> snaps into full vertical extension at impact!
          rShX = THREE.MathUtils.lerp(2.38, isSmash ? 2.75 : 2.95, whipT);
          rShZ = THREE.MathUtils.lerp(0.72, 0.14, whipT);
          rElbX = THREE.MathUtils.lerp(2.15, 0.14, whipT);

          // Signature Forearm Internal Pronation Snap (~110 deg!)
          rPronation = THREE.MathUtils.lerp(
            -0.95,
            isDrop ? 0.45 : 1.05,
            whipT,
          );
          rWristX = THREE.MathUtils.lerp(-0.45, isSmash ? 0.62 : 0.36, whipT);

          // Left arm tucks down into ribs to accelerate torso angular velocity!
          lShX = THREE.MathUtils.lerp(2.15, 0.35, shT);
          lShZ = THREE.MathUtils.lerp(-0.18, -0.62, shT);
          lElbX = THREE.MathUtils.lerp(0.28, 1.55, shT);

          // Athletic jump-smash elevation!
          if (isSmash) {
            const jumpArc = Math.sin(t * Math.PI);
            pelvisY += jumpArc * 0.42;
            rKneeX = -0.65 * jumpArc - 0.35;
            lKneeX = -0.75 * jumpArc - 0.35;
          }
          racketGlow = whipT * (isSmash ? 1.0 : 0.6);
        } else {
          const t = THREE.MathUtils.smoothstep((p - 0.62) / 0.38, 0, 1);
          const followAmp = isDrop ? 0.55 : 1.0;
          pelvisRotY = THREE.MathUtils.lerp(0.38, 0.16, t);
          spineRotY = THREE.MathUtils.lerp(0.44, 0.22, t);
          spineTiltX = THREE.MathUtils.lerp(0.24, 0.16, t);

          // Diagonal follow-through across left side of body
          rShX = THREE.MathUtils.lerp(2.8, 0.85, t * followAmp);
          rShY = THREE.MathUtils.lerp(0, -0.75, t * followAmp);
          rShZ = THREE.MathUtils.lerp(0.14, -0.45, t * followAmp);
          rElbX = THREE.MathUtils.lerp(0.14, 1.25, t);
          rPronation = THREE.MathUtils.lerp(1.05, 0.4, t);
          rWristX = THREE.MathUtils.lerp(0.5, 0.05, t);

          lShX = THREE.MathUtils.lerp(0.35, 0.52, t);
          lShZ = THREE.MathUtils.lerp(-0.62, -0.42, t);
          lElbX = THREE.MathUtils.lerp(1.55, 1.05, t);
          racketGlow = Math.max(0, 1 - t * 2.5) * 0.6;
        }
      } else if (shot === 'drive') {
        // Fast chest-level flat drive (forehand or backhand depending on grip)
        const isBackhand = state.grip === 'backhand' || state.grip === 'bevel';
        const swingBell = Math.sin(p * Math.PI);
        if (isBackhand) {
          pelvisRotY = THREE.MathUtils.lerp(0.35, -0.25, p);
          spineRotY = THREE.MathUtils.lerp(0.45, -0.35, p);
          rShX = 1.15;
          rShY = THREE.MathUtils.lerp(-0.95, 0.45, p);
          rShZ = 0.25;
          rElbX = THREE.MathUtils.lerp(1.55, 0.22, swingBell);
          rPronation = THREE.MathUtils.lerp(0.8, -0.85, p); // Thumb supination snap!
        } else {
          pelvisRotY = THREE.MathUtils.lerp(-0.4, 0.35, p);
          spineRotY = THREE.MathUtils.lerp(-0.35, 0.42, p);
          rShX = 1.25;
          rShZ = THREE.MathUtils.lerp(0.95, -0.25, p);
          rElbX = THREE.MathUtils.lerp(1.15, 0.2, swingBell);
          rPronation = THREE.MathUtils.lerp(-0.7, 0.9, p);
        }
        racketGlow = swingBell * 0.55;
      } else if (shot === 'net_spin' || shot === 'lift' || shot === 'net_kill') {
        // Forecourt net touch / hairpin / defensive lift / rapid net kill
        const bell = Math.sin(p * Math.PI);
        pelvisY = Math.min(pelvisY, 0.72);
        spineTiltX = 0.34;
        if (shot === 'net_kill') {
          rShX = THREE.MathUtils.lerp(2.05, 1.35, p);
          rShZ = 0.18;
          rElbX = THREE.MathUtils.lerp(0.95, 0.25, p);
          rWristX = THREE.MathUtils.lerp(-0.45, 0.78, p);
          racketGlow = bell * 0.85;
        } else if (shot === 'net_spin') {
          rShX = 1.48;
          rShZ = 0.12;
          rElbX = 0.28;
          rPronation = THREE.MathUtils.lerp(-0.2, 0.35, p);
          rWristX = THREE.MathUtils.lerp(-0.15, 0.22, p);
          racketGlow = bell * 0.35;
        } else {
          // Defensive low lift: rapid upward wrist whip
          rShX = THREE.MathUtils.lerp(0.55, 1.85, p);
          rShZ = 0.25;
          rElbX = THREE.MathUtils.lerp(0.85, 0.24, bell);
          rPronation = THREE.MathUtils.lerp(-0.45, 0.85, p);
          rWristX = THREE.MathUtils.lerp(-0.45, 0.45, p);
          racketGlow = bell * 0.45;
        }
      } else if (shot === 'serve_short' || shot === 'serve_high') {
        const isShort = shot === 'serve_short';
        if (isShort) {
          // BWF Backhand Short Serve below 1.15m
          pelvisRotY = 0.14;
          spineTiltX = 0.14;
          rShX = 0.78;
          rShY = -0.45;
          rShZ = 0.22;
          rElbX = THREE.MathUtils.lerp(1.38, 0.92, p);
          rPronation = 0.65;
          rWristX = THREE.MathUtils.lerp(-0.25, 0.25, p);
          lShX = 0.92;
          lShZ = 0.18;
          lElbX = 0.75;
        } else {
          // Forehand High Pendulum Serve
          pelvisRotY = THREE.MathUtils.lerp(-0.55, 0.38, p);
          spineRotY = THREE.MathUtils.lerp(-0.35, 0.35, p);
          rShX = THREE.MathUtils.lerp(-0.35, 1.75, p);
          rShZ = 0.32;
          rElbX = THREE.MathUtils.lerp(0.55, 0.42, p);
          rPronation = THREE.MathUtils.lerp(-0.5, 0.85, p);
        }
      }
    }

    // ---- 5. Smooth Spring Damping onto Joint Transforms ----
    const k = isSwinging ? 26 : 16;
    this.pelvis.position.y = damp(this.pelvis.position.y, pelvisY, k, dt);
    this.pelvis.rotation.y = damp(this.pelvis.rotation.y, pelvisRotY, k, dt);
    this.pelvis.rotation.x = damp(this.pelvis.rotation.x, pelvisTiltX, k, dt);
    this.pelvis.rotation.z = damp(this.pelvis.rotation.z, pelvisTiltZ, k, dt);

    this.spine.rotation.y = damp(this.spine.rotation.y, spineRotY, k, dt);
    this.spine.rotation.x = damp(this.spine.rotation.x, spineTiltX, k, dt);
    this.spine.rotation.z = damp(this.spine.rotation.z, spineTiltZ, k, dt);

    // Keep head counter-rotated toward net/shuttle so eyes track the birdie!
    this.headPivot.rotation.y = damp(
      this.headPivot.rotation.y,
      -(pelvisRotY + spineRotY) * 0.75,
      14,
      dt,
    );
    this.headPivot.rotation.x = damp(
      this.headPivot.rotation.x,
      isSwinging &&
        (state.swingType === 'clear' ||
          state.swingType === 'smash' ||
          state.swingType === 'drop')
        ? 0.26
        : -0.08,
      12,
      dt,
    );

    this.rightShoulder.rotation.x = damp(this.rightShoulder.rotation.x, rShX, k, dt);
    this.rightShoulder.rotation.y = damp(this.rightShoulder.rotation.y, rShY, k, dt);
    this.rightShoulder.rotation.z = damp(this.rightShoulder.rotation.z, rShZ, k, dt);
    this.rightElbow.rotation.x = damp(this.rightElbow.rotation.x, rElbX, k, dt);
    this.rightForearmTwist.rotation.y = damp(
      this.rightForearmTwist.rotation.y,
      rPronation,
      k * 1.2,
      dt,
    );
    this.rightWrist.rotation.x = damp(this.rightWrist.rotation.x, rWristX, k, dt);
    this.rightWrist.rotation.z = damp(this.rightWrist.rotation.z, rWristZ, k, dt);

    this.leftShoulder.rotation.x = damp(this.leftShoulder.rotation.x, lShX, k, dt);
    this.leftShoulder.rotation.z = damp(this.leftShoulder.rotation.z, lShZ, k, dt);
    this.leftElbow.rotation.x = damp(this.leftElbow.rotation.x, lElbX, k, dt);

    this.rightHip.rotation.x = damp(this.rightHip.rotation.x, rHipX, k, dt);
    this.rightHip.rotation.z = damp(this.rightHip.rotation.z, rHipZ, k, dt);
    this.rightKnee.rotation.x = damp(this.rightKnee.rotation.x, rKneeX, k, dt);
    this.rightAnkle.rotation.x = damp(
      this.rightAnkle.rotation.x,
      -(rHipX + rKneeX) * 0.55,
      k,
      dt,
    );

    this.leftHip.rotation.x = damp(this.leftHip.rotation.x, lHipX, k, dt);
    this.leftHip.rotation.z = damp(this.leftHip.rotation.z, lHipZ, k, dt);
    this.leftKnee.rotation.x = damp(this.leftKnee.rotation.x, lKneeX, k, dt);
    this.leftAnkle.rotation.x = damp(
      this.leftAnkle.rotation.x,
      -(lHipX + lKneeX) * 0.55,
      k,
      dt,
    );

    // Subtle racket head kinetic glow on high-speed whip
    this.racketGlowMat.opacity = damp(
      this.racketGlowMat.opacity,
      racketGlow * 0.72,
      18,
      dt,
    );

    // ---- 6. Kinetic-Chain 3D Joint Halo Highlighting ----
    const showChain = options?.showKineticChain ?? true;
    const activeJoint =
      options?.highlightJointOverride !== undefined
        ? options.highlightJointOverride
        : state.activeChainJoint;

    (Object.keys(this.halos) as BiomechanicsJointId[]).forEach((jointId) => {
      const h = this.halos[jointId];
      const isActive = showChain && activeJoint === jointId;
      h.group.visible = isActive;
      if (isActive) {
        const pulse = 1.0 + Math.sin(elapsedSec * 12) * 0.16;
        h.ring.scale.setScalar(pulse);
        h.ring.rotation.z = elapsedSec * 4.5;
        h.core.scale.setScalar(0.85 + Math.sin(elapsedSec * 16) * 0.25);
        h.ringMat.opacity = 0.78 + Math.sin(elapsedSec * 12) * 0.2;
      }
    });
  }

  private getGripPronationOffset(grip: GripType): number {
    switch (grip) {
      case 'forehand':
        return 0;
      case 'backhand':
        return 0.58;
      case 'panhandle':
      case 'wrong_frying_pan':
        return -0.78;
      case 'bevel':
        return 0.32;
    }
  }

  public dispose(): void {
    for (const g of this.geometries) g.dispose();
    for (const m of this.materials) m.dispose();
  }
}
