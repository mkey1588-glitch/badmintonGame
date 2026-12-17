import * as THREE from 'three';
import { COURT, getNetHeightAtX } from '../simulation/courtConstants';
import { COURT_MAT_SIZE, type CourtMaterialBundle } from './CourtMaterials';

export interface StadiumBuildResult {
  root: THREE.Group;
  courtPlane: THREE.Mesh;
  /** Trigger a physical damped wave across the badminton net mesh. */
  triggerNetRipple: (impactX: number, strength?: number) => void;
  /** Trigger a short spectator cheering wave after big smashes or points. */
  triggerCrowdCheer: (intensity?: number) => void;
  /** Update court-side electronic score pillar display. */
  updateScorePillar: (
    playerPoints: number,
    opponentPoints: number,
    peakSpeedKmh: number,
  ) => void;
  /** Per-frame update for net wave, LED boards, and cheering spectators. */
  update: (dt: number, elapsedSec: number) => void;
  dispose: () => void;
}

interface SpectatorSeat {
  x: number;
  y: number;
  z: number;
  rotY: number;
  phase: number;
  scaleY: number;
}

/**
 * Constructs the full BWF Super 1000 Championship Arena:
 * - Official BWF emerald PVC court mat + crimson/obsidian apron
 * - Vertex-animated catenary nylon net with posts & tension cables
 * - Umpire high chair, service judge chair, line judge chairs, towel boxes, score pillar
 * - Animated LED perimeter boards
 * - 3-tier octagonal stadium bowl with InstancedMesh spectators
 * - Overhead steel catwalk trusses + floodlight banks + volumetric light cones
 * - Broadcast-grade 3-point stadium lighting with razor-sharp tight shadow frustum
 */
export function buildStadium(
  scene: THREE.Scene,
  materials: CourtMaterialBundle,
): StadiumBuildResult {
  const root = new THREE.Group();
  root.name = 'BWFChampionshipStadium';
  scene.add(root);

  // Atmospheric dark stadium haze so upper tiers recede cinematically
  scene.background = new THREE.Color(0x050910);
  scene.fog = new THREE.FogExp2(0x050910, 0.021);

  const geometries: THREE.BufferGeometry[] = [];
  const localMaterials: THREE.Material[] = [];
  const localTextures: THREE.Texture[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    localMaterials.push(m);
    return m;
  };
  const trackTex = <T extends THREE.Texture>(t: T): T => {
    localTextures.push(t);
    return t;
  };

  // ==========================================================================
  // 1. Lighting Rig (Broadcast Key + Rim + Hemisphere + Tight Shadow Frustum)
  // ==========================================================================
  const hemiLight = new THREE.HemisphereLight(0x9bc4f2, 0x13593b, 0.58);
  hemiLight.position.set(0, 18, 0);
  root.add(hemiLight);

  const keyLight = new THREE.DirectionalLight(0xfff9ee, 2.25);
  keyLight.position.set(6.2, 14.8, 7.2);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(2048, 2048);
  keyLight.shadow.camera.near = 4.0;
  keyLight.shadow.camera.far = 32.0;
  keyLight.shadow.camera.left = -7.6;
  keyLight.shadow.camera.right = 7.6;
  keyLight.shadow.camera.top = 9.8;
  keyLight.shadow.camera.bottom = -9.8;
  keyLight.shadow.bias = -0.00035;
  keyLight.shadow.normalBias = 0.024;
  root.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0xcfe5ff, 1.15);
  rimLight.position.set(-7.5, 11.8, -8.2);
  root.add(rimLight);

  const courtOverheadLight = new THREE.PointLight(0xf0f9ff, 15, 22, 1.6);
  courtOverheadLight.position.set(0, 8.6, 0);
  root.add(courtOverheadLight);

  // Subtle colored accents from arena perimeter
  const emeraldBounce = new THREE.PointLight(0x10b981, 4.5, 16, 1.8);
  emeraldBounce.position.set(0, 1.8, 0);
  root.add(emeraldBounce);

  // ==========================================================================
  // 2. Official BWF Court Mat & Outer Arena Floor
  // ==========================================================================
  const courtGeo = trackGeo(
    new THREE.PlaneGeometry(COURT_MAT_SIZE.WIDTH, COURT_MAT_SIZE.LENGTH, 1, 1),
  );
  const courtPlane = new THREE.Mesh(courtGeo, materials.courtMat);
  courtPlane.name = 'BWFCourtMat';
  courtPlane.rotation.x = -Math.PI / 2;
  courtPlane.position.y = 0;
  courtPlane.receiveShadow = true;
  root.add(courtPlane);

  const arenaFloorGeo = trackGeo(new THREE.PlaneGeometry(76, 76));
  const arenaFloor = new THREE.Mesh(arenaFloorGeo, materials.outerArenaFloor);
  arenaFloor.rotation.x = -Math.PI / 2;
  arenaFloor.position.y = -0.012;
  arenaFloor.receiveShadow = true;
  root.add(arenaFloor);

  // ==========================================================================
  // 3. Official BWF Net Assembly (Vertex-Animated Catenary Net + Posts)
  // ==========================================================================
  const netGroup = new THREE.Group();
  netGroup.name = 'BWFNetAssembly';
  root.add(netGroup);

  const netHalfW = COURT.DOUBLES_HALF_WIDTH; // 3.05m
  const netCols = 48;
  const netRows = 12;

  const netMeshGeo = trackGeo(
    new THREE.PlaneGeometry(netHalfW * 2, COURT.NET_MESH_DEPTH, netCols, netRows),
  );

  // Shape initial vertices into exact BWF catenary (1.524m center -> 1.55m posts)
  const posAttr = netMeshGeo.attributes.position as THREE.BufferAttribute;
  const baseNetY = new Float32Array(posAttr.count);
  const baseNetX = new Float32Array(posAttr.count);
  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const localY = posAttr.getY(i); // [-0.38 .. +0.38]
    const topY = getNetHeightAtX(x);
    const centerY = topY - COURT.NET_MESH_DEPTH * 0.5;
    const worldY = centerY + localY;
    posAttr.setY(i, worldY);
    baseNetX[i] = x;
    baseNetY[i] = worldY;
  }
  posAttr.needsUpdate = true;
  netMeshGeo.computeVertexNormals();

  const netMesh = new THREE.Mesh(netMeshGeo, materials.netMesh);
  netMesh.castShadow = true;
  netMesh.receiveShadow = true;
  netGroup.add(netMesh);

  // White folded top tape (subdivided ribbon following catenary + net ripple)
  const tapeGeo = trackGeo(
    new THREE.BoxGeometry(netHalfW * 2, COURT.NET_TAPE_HEIGHT, 0.016, netCols, 1, 1),
  );
  const tapePosAttr = tapeGeo.attributes.position as THREE.BufferAttribute;
  const baseTapeY = new Float32Array(tapePosAttr.count);
  const baseTapeX = new Float32Array(tapePosAttr.count);
  const baseTapeZ = new Float32Array(tapePosAttr.count);
  for (let i = 0; i < tapePosAttr.count; i++) {
    const x = tapePosAttr.getX(i);
    const ly = tapePosAttr.getY(i);
    const lz = tapePosAttr.getZ(i);
    const topY = getNetHeightAtX(x);
    const wy = topY - COURT.NET_TAPE_HEIGHT * 0.4 + ly;
    tapePosAttr.setY(i, wy);
    baseTapeX[i] = x;
    baseTapeY[i] = wy;
    baseTapeZ[i] = lz;
  }
  tapePosAttr.needsUpdate = true;
  tapeGeo.computeVertexNormals();

  const topTapeMesh = new THREE.Mesh(tapeGeo, materials.netTape);
  topTapeMesh.castShadow = true;
  netGroup.add(topTapeMesh);

  // Side white nylon sleeves + steel net posts + weighted BWF base blocks
  const postMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1b2430,
      roughness: 0.32,
      metalness: 0.82,
      envMapIntensity: 1.3,
    }),
  );
  const goldAccentMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xeab308,
      roughness: 0.28,
      metalness: 0.85,
      emissive: 0x3b2600,
      emissiveIntensity: 0.25,
    }),
  );

  const postGeo = trackGeo(
    new THREE.CylinderGeometry(0.022, 0.024, COURT.NET_HEIGHT_POST, 16),
  );
  const collarGeo = trackGeo(new THREE.CylinderGeometry(0.029, 0.029, 0.06, 16));
  const sleeveGeo = trackGeo(
    new THREE.BoxGeometry(0.032, COURT.NET_MESH_DEPTH, 0.02),
  );
  const baseBlockGeo = trackGeo(new THREE.BoxGeometry(0.32, 0.09, 0.28));
  const pulleyGeo = trackGeo(new THREE.TorusGeometry(0.024, 0.006, 8, 16));

  for (const dir of [-1, 1]) {
    const postX = dir * netHalfW;
    const post = new THREE.Mesh(postGeo, postMat);
    post.position.set(postX, COURT.NET_HEIGHT_POST * 0.5, 0);
    post.castShadow = true;
    netGroup.add(post);

    const topCollar = new THREE.Mesh(collarGeo, goldAccentMat);
    topCollar.position.set(postX, COURT.NET_HEIGHT_POST - 0.04, 0);
    netGroup.add(topCollar);

    const pulley = new THREE.Mesh(pulleyGeo, materials.brushedMetal);
    pulley.position.set(postX + dir * 0.022, COURT.NET_HEIGHT_POST - 0.015, 0);
    pulley.rotation.y = Math.PI / 2;
    netGroup.add(pulley);

    // Weighted outer stabilizer block (sits outside doubles sideline)
    const base = new THREE.Mesh(baseBlockGeo, materials.darkSteel);
    base.position.set(postX + dir * 0.16, 0.045, 0);
    base.castShadow = true;
    base.receiveShadow = true;
    netGroup.add(base);

    // Side vertical net sleeve
    const sleeve = new THREE.Mesh(sleeveGeo, materials.netTape);
    sleeve.position.set(
      postX - dir * 0.018,
      COURT.NET_HEIGHT_POST - COURT.NET_MESH_DEPTH * 0.5,
      0,
    );
    netGroup.add(sleeve);
  }

  // ==========================================================================
  // 4. LED Perimeter Advertising Boards
  // ==========================================================================
  const ledGroup = new THREE.Group();
  ledGroup.name = 'LEDPerimeterBoards';
  root.add(ledGroup);

  const boardHeight = 0.72;
  const boardDepth = 0.12;
  const addLedBoard = (
    length: number,
    x: number,
    z: number,
    rotY: number,
  ) => {
    const holder = new THREE.Group();
    holder.position.set(x, boardHeight * 0.5, z);
    holder.rotation.y = rotY;

    const casing = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(length + 0.08, boardHeight + 0.06, boardDepth)),
      materials.darkSteel,
    );
    casing.castShadow = true;
    casing.receiveShadow = true;
    holder.add(casing);

    const face = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(length, boardHeight - 0.04)),
      materials.ledBanner,
    );
    face.position.z = boardDepth * 0.5 + 0.004;
    holder.add(face);

    // Slight broadcast camera tilt (6 deg upward)
    holder.rotation.x = -0.08;
    ledGroup.add(holder);
  };

  // Far end baseline boards (Z = -9.65, facing +Z)
  addLedBoard(11.6, 0, -9.65, 0);
  // Near end boards (behind broadcast camera, visible in reflections / orbit)
  addLedBoard(11.6, 0, 9.65, Math.PI);
  // Left & Right sideline boards (split subtly for umpire chair gap on left)
  addLedBoard(7.6, -5.95, -5.2, Math.PI / 2);
  addLedBoard(7.6, -5.95, 5.2, Math.PI / 2);
  addLedBoard(18.6, 5.95, 0, -Math.PI / 2);

  // ==========================================================================
  // 5. Court-Side Officials Furniture & Electronic Score Pillar
  // ==========================================================================
  const propsGroup = new THREE.Group();
  propsGroup.name = 'CourtProps';
  root.add(propsGroup);

  const seatMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x162230,
      roughness: 0.55,
      metalness: 0.2,
    }),
  );
  const crimsonMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x8b192b,
      roughness: 0.5,
      metalness: 0.15,
    }),
  );

  // 5a. Umpire High Chair (X = -4.55, Z = 0, facing +X toward court center)
  const umpireChair = new THREE.Group();
  umpireChair.position.set(-4.55, 0, 0);
  umpireChair.rotation.y = Math.PI / 2;

  const legGeo = trackGeo(new THREE.CylinderGeometry(0.022, 0.024, 1.95, 10));
  const legOffsets: Array<[number, number]> = [
    [-0.28, -0.32],
    [0.28, -0.32],
    [-0.28, 0.32],
    [0.28, 0.32],
  ];
  for (const [lx, lz] of legOffsets) {
    const leg = new THREE.Mesh(legGeo, materials.brushedMetal);
    leg.position.set(lx, 0.96, lz);
    leg.castShadow = true;
    umpireChair.add(leg);
  }
  // Ladder rungs
  const rungGeo = trackGeo(new THREE.CylinderGeometry(0.014, 0.014, 0.56, 8));
  for (let r = 0; r < 4; r++) {
    const rung = new THREE.Mesh(rungGeo, materials.brushedMetal);
    rung.rotation.z = Math.PI / 2;
    rung.position.set(0, 0.35 + r * 0.36, 0.32);
    umpireChair.add(rung);
  }
  // Seat cushion + backrest + desk bar + glowing tablet
  const uSeat = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.62, 0.08, 0.58)),
    seatMat,
  );
  uSeat.position.set(0, 1.88, -0.02);
  uSeat.castShadow = true;
  umpireChair.add(uSeat);

  const uBack = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.62, 0.52, 0.08)),
    crimsonMat,
  );
  uBack.position.set(0, 2.16, -0.28);
  uBack.castShadow = true;
  umpireChair.add(uBack);

  const tabletMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x0ea5e9,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.75,
      roughness: 0.2,
    }),
  );
  const tablet = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.28, 0.18, 0.02)),
    tabletMat,
  );
  tablet.position.set(0.22, 2.22, 0.25);
  tablet.rotation.x = -0.45;
  umpireChair.add(tablet);
  propsGroup.add(umpireChair);

  // 5b. Service Judge Chair + 1.15m Fixed Height Gauge (X = +4.45, Z = 0)
  const svcChair = new THREE.Group();
  svcChair.position.set(4.45, 0, 0);
  svcChair.rotation.y = -Math.PI / 2;
  const sSeat = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.48, 0.06, 0.46)),
    seatMat,
  );
  sSeat.position.set(0, 0.52, 0);
  sSeat.castShadow = true;
  svcChair.add(sSeat);
  const sBack = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.48, 0.44, 0.06)),
    seatMat,
  );
  sBack.position.set(0, 0.76, -0.22);
  svcChair.add(sBack);
  const sPedestal = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.03, 0.18, 0.52, 12)),
    materials.darkSteel,
  );
  sPedestal.position.set(0, 0.26, 0);
  svcChair.add(sPedestal);

  // BWF 1.15m Service Height Optical Gauge Stand beside service judge
  const gaugePost = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.015, 0.018, 1.35, 10)),
    materials.brushedMetal,
  );
  gaugePost.position.set(-0.42, 0.675, 0.22);
  svcChair.add(gaugePost);
  const gaugeGlass = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.32, 0.22, 0.012)),
    trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0ea5e9,
        emissiveIntensity: 0.4,
        transparent: true,
        opacity: 0.35,
      }),
    ),
  );
  gaugeGlass.position.set(-0.42, COURT.MAX_SERVICE_HEIGHT, 0.22);
  svcChair.add(gaugeGlass);
  propsGroup.add(svcChair);

  // 5c. Line Judge Stools (4 court corners)
  const stoolGeo = trackGeo(new THREE.CylinderGeometry(0.19, 0.21, 0.48, 12));
  const ljPositions: Array<[number, number]> = [
    [-4.6, -6.7],
    [4.6, -6.7],
    [-4.6, 6.7],
    [4.6, 6.7],
  ];
  for (const [lx, lz] of ljPositions) {
    const stool = new THREE.Mesh(stoolGeo, materials.darkSteel);
    stool.position.set(lx, 0.24, lz);
    stool.castShadow = true;
    propsGroup.add(stool);
  }

  // 5d. Court-Side Towel Boxes (Near & Far on both sides)
  const towelBoxGeo = trackGeo(new THREE.BoxGeometry(0.55, 0.42, 0.38));
  const towelMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf1f5f9,
      roughness: 0.85,
    }),
  );
  const towelTopGeo = trackGeo(new THREE.BoxGeometry(0.42, 0.08, 0.28));
  const boxCoords: Array<[number, number]> = [
    [-4.35, 2.25],
    [-4.35, -2.25],
    [4.35, 2.25],
    [4.35, -2.25],
  ];
  for (const [bx, bz] of boxCoords) {
    const box = new THREE.Mesh(towelBoxGeo, materials.darkSteel);
    box.position.set(bx, 0.21, bz);
    box.castShadow = true;
    propsGroup.add(box);

    const towel = new THREE.Mesh(towelTopGeo, towelMat);
    towel.position.set(bx, 0.44, bz);
    propsGroup.add(towel);
  }

  // 5e. Electronic Court-Side Score Pillar (live canvas display!)
  const scoreCanvas = document.createElement('canvas');
  scoreCanvas.width = 256;
  scoreCanvas.height = 512;
  const scoreCtx = scoreCanvas.getContext('2d')!;
  const scoreTex = trackTex(new THREE.CanvasTexture(scoreCanvas));
  scoreTex.colorSpace = THREE.SRGBColorSpace;

  const drawScoreCanvas = (pPts: number, oPts: number, speedKmh: number) => {
    scoreCtx.fillStyle = '#060c14';
    scoreCtx.fillRect(0, 0, 256, 512);

    scoreCtx.fillStyle = '#10b981';
    scoreCtx.fillRect(0, 0, 256, 14);
    scoreCtx.fillStyle = '#f59e0b';
    scoreCtx.fillRect(0, 498, 256, 14);

    scoreCtx.textAlign = 'center';
    scoreCtx.fillStyle = '#94a3b8';
    scoreCtx.font = '700 22px "Rajdhani", system-ui, sans-serif';
    scoreCtx.fillText('BWF SUPER 1000', 128, 52);

    // Player score
    scoreCtx.fillStyle = '#f59e0b';
    scoreCtx.font = '800 96px "Rajdhani", system-ui, sans-serif';
    scoreCtx.fillText(String(pPts).padStart(2, '0'), 128, 170);

    scoreCtx.fillStyle = 'rgba(255,255,255,0.22)';
    scoreCtx.fillRect(40, 212, 176, 3);

    // Opponent score
    scoreCtx.fillStyle = '#f43f5e';
    scoreCtx.font = '800 96px "Rajdhani", system-ui, sans-serif';
    scoreCtx.fillText(String(oPts).padStart(2, '0'), 128, 326);

    // Speed radar readout
    scoreCtx.fillStyle = '#38bdf8';
    scoreCtx.font = '700 26px "Rajdhani", system-ui, sans-serif';
    scoreCtx.fillText('RADAR SPEED', 128, 404);
    scoreCtx.fillStyle = '#f8fafc';
    scoreCtx.font = '800 44px "Rajdhani", system-ui, sans-serif';
    scoreCtx.fillText(`${Math.round(speedKmh)} KM/H`, 128, 456);

    scoreTex.needsUpdate = true;
  };
  drawScoreCanvas(0, 0, 0);

  const scorePillar = new THREE.Group();
  scorePillar.position.set(-4.65, 0, -1.65);
  scorePillar.rotation.y = 0.42;

  const pillarBody = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.62, 1.55, 0.36)),
    materials.darkSteel,
  );
  pillarBody.position.y = 0.775;
  pillarBody.castShadow = true;
  scorePillar.add(pillarBody);

  const pillarScreen = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(0.52, 1.04)),
    trackMat(
      new THREE.MeshStandardMaterial({
        map: scoreTex,
        emissiveMap: scoreTex,
        emissive: 0xffffff,
        emissiveIntensity: 0.95,
        roughness: 0.25,
      }),
    ),
  );
  pillarScreen.position.set(0, 0.92, 0.185);
  scorePillar.add(pillarScreen);
  propsGroup.add(scorePillar);

  // ==========================================================================
  // 6. Multi-Tiered Octagonal Stadium Seating Bowl + InstancedMesh Spectators
  // ==========================================================================
  const bowlGroup = new THREE.Group();
  bowlGroup.name = 'StadiumSeatingBowl';
  root.add(bowlGroup);

  const tierConcreteMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x0d131d,
      roughness: 0.85,
      metalness: 0.12,
    }),
  );
  const tierFasciaMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x162231,
      roughness: 0.45,
      metalness: 0.6,
    }),
  );
  const aisleGlowMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x10b981,
      transparent: true,
      opacity: 0.48,
    }),
  );

  // Build 3 stepped elliptical/octagonal seating rings surrounding the arena
  const tierSpecs = [
    { innerR: 13.5, outerR: 18.8, baseY: 0.8, rows: 5, stepH: 0.58 },
    { innerR: 19.6, outerR: 25.0, baseY: 4.4, rows: 5, stepH: 0.66 },
    { innerR: 25.8, outerR: 31.2, baseY: 8.6, rows: 4, stepH: 0.74 },
  ];

  const spectatorSeats: SpectatorSeat[] = [];
  let seatSeed = 77123;
  const sRand = () => {
    seatSeed = (seatSeed * 16807) % 2147483647;
    return (seatSeed - 1) / 2147483646;
  };

  for (const tier of tierSpecs) {
    // Tier ribbon fascia band
    const fasciaGeo = trackGeo(
      new THREE.CylinderGeometry(
        tier.innerR,
        tier.innerR,
        0.55,
        16,
        1,
        true,
      ),
    );
    const fascia = new THREE.Mesh(fasciaGeo, tierFasciaMat);
    fascia.scale.set(0.86, 1, 1.12);
    fascia.position.y = tier.baseY - 0.1;
    bowlGroup.add(fascia);

    // Glowing emerald LED trim along each upper tier balcony
    const trimGeo = trackGeo(
      new THREE.TorusGeometry(tier.innerR - 0.08, 0.045, 6, 48),
    );
    const trim = new THREE.Mesh(trimGeo, aisleGlowMat);
    trim.rotation.x = Math.PI / 2;
    trim.scale.set(0.86, 1.12, 1);
    trim.position.y = tier.baseY + 0.16;
    bowlGroup.add(trim);

    for (let r = 0; r < tier.rows; r++) {
      const t = r / tier.rows;
      const rad = tier.innerR + t * (tier.outerR - tier.innerR);
      const y = tier.baseY + r * tier.stepH;

      // Stepped concrete riser ledge (16-sided octagonal-oval stadium contour)
      const ledgeGeo = trackGeo(
        new THREE.RingGeometry(rad, rad + 1.05, 16),
      );
      const ledge = new THREE.Mesh(ledgeGeo, tierConcreteMat);
      ledge.rotation.x = -Math.PI / 2;
      ledge.scale.set(0.86, 1.12, 1);
      ledge.position.y = y;
      bowlGroup.add(ledge);

      // Populate dense packed championship spectators (~2.6x density, same 2 InstancedMesh draw calls!)
      const seatsInRow = Math.round(98 + r * 14);
      for (let s = 0; s < seatsInRow; s++) {
        // Leave clean aisle stairs every 16 seats
        if (s % 16 === 0) continue;
        // High Super 1000 championship attendance (~86% occupancy)
        if (sRand() > 0.86) continue;

        const theta = (s / seatsInRow) * Math.PI * 2 + (sRand() - 0.5) * 0.015;
        const sx = Math.cos(theta) * (rad + 0.45) * 0.86;
        const sz = Math.sin(theta) * (rad + 0.45) * 1.12;
        const rotY = Math.atan2(-sx, -sz);

        spectatorSeats.push({
          x: sx,
          y: y + 0.44,
          z: sz,
          rotY,
          phase: sRand() * Math.PI * 2,
          scaleY: 0.88 + sRand() * 0.28,
        });
      }
    }
  }

  // InstancedMesh Spectators (Torso + Head in 2 ultra-fast draw calls!)
  const spectatorCount = spectatorSeats.length;
  const specTorsoGeo = trackGeo(new THREE.CapsuleGeometry(0.18, 0.32, 4, 6));
  const specHeadGeo = trackGeo(new THREE.SphereGeometry(0.13, 6, 6));
  const specTorsoMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.82,
      metalness: 0.06,
    }),
  );
  const specHeadMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd2a88a,
      roughness: 0.78,
    }),
  );

  const spectatorBodies = new THREE.InstancedMesh(
    specTorsoGeo,
    specTorsoMat,
    spectatorCount,
  );
  const spectatorHeads = new THREE.InstancedMesh(
    specHeadGeo,
    specHeadMat,
    spectatorCount,
  );

  // Rich realistic championship crowd palette (crisp enough to read against dark bowl tiers)
  const fanPalette = [
    new THREE.Color(0x28384d),
    new THREE.Color(0x364a63),
    new THREE.Color(0x1b657d),
    new THREE.Color(0x1a6e3e),
    new THREE.Color(0x9b2424),
    new THREE.Color(0x9a4a16),
    new THREE.Color(0x475569),
    new THREE.Color(0x64748b),
    new THREE.Color(0x148a7e),
    new THREE.Color(0xc9690f),
    new THREE.Color(0x94a3b8),
  ];

  const dummy = new THREE.Object3D();
  for (let i = 0; i < spectatorCount; i++) {
    const s = spectatorSeats[i];
    dummy.position.set(s.x, s.y, s.z);
    dummy.rotation.set(0, s.rotY, 0);
    dummy.scale.set(1, s.scaleY, 1);
    dummy.updateMatrix();
    spectatorBodies.setMatrixAt(i, dummy.matrix);

    dummy.position.set(s.x, s.y + 0.38 * s.scaleY, s.z);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    spectatorHeads.setMatrixAt(i, dummy.matrix);

    spectatorBodies.setColorAt(
      i,
      fanPalette[Math.floor(sRand() * fanPalette.length)],
    );
  }
  spectatorBodies.instanceMatrix.needsUpdate = true;
  if (spectatorBodies.instanceColor) {
    spectatorBodies.instanceColor.needsUpdate = true;
  }
  spectatorHeads.instanceMatrix.needsUpdate = true;

  bowlGroup.add(spectatorBodies);
  bowlGroup.add(spectatorHeads);

  // ==========================================================================
  // 7. Overhead Steel Catwalk Trusses, Floodlights & Volumetric Spotlight Cones
  // ==========================================================================
  const rigGroup = new THREE.Group();
  rigGroup.name = 'OverheadLightingRig';
  root.add(rigGroup);

  const trussY = 11.2;
  const beamGeoLong = trackGeo(new THREE.BoxGeometry(0.45, 0.45, 28));
  const beamGeoCross = trackGeo(new THREE.BoxGeometry(16.5, 0.35, 0.35));

  for (const tx of [-7.4, 7.4]) {
    const catwalk = new THREE.Mesh(beamGeoLong, materials.darkSteel);
    catwalk.position.set(tx, trussY, 0);
    rigGroup.add(catwalk);
  }
  for (const tz of [-9.5, 0, 9.5]) {
    const cross = new THREE.Mesh(beamGeoCross, materials.darkSteel);
    cross.position.set(0, trussY + 0.25, tz);
    rigGroup.add(cross);
  }

  // Emissive floodlight housing + soft additive volumetric spotlight cones
  const lampHousingGeo = trackGeo(new THREE.BoxGeometry(1.1, 0.28, 0.72));
  const lampFaceGeo = trackGeo(new THREE.PlaneGeometry(0.96, 0.56));
  const lampEmissiveMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(2.2, 2.35, 2.5), // Triggers subtle UnrealBloom halo!
    }),
  );

  // Custom smooth volumetric cone shader (crisp cinematic beams without washing out dark bowl contrast!)
  const createVolumetricConeMat = (opacity: number) =>
    trackMat(
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        uniforms: {
          uColor: { value: new THREE.Color(0xdcf4ff) },
          uOpacity: { value: opacity },
        },
        vertexShader: /* glsl */ `
          varying vec2 vUv;
          varying vec3 vNormalView;
          varying vec3 vViewDir;
          void main() {
            vUv = uv;
            vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
            vNormalView = normalize(normalMatrix * normal);
            vViewDir = normalize(-mvPos.xyz);
            gl_Position = projectionMatrix * mvPos;
          }
        `,
        fragmentShader: /* glsl */ `
          uniform vec3 uColor;
          uniform float uOpacity;
          varying vec2 vUv;
          varying vec3 vNormalView;
          varying vec3 vViewDir;
          void main() {
            // vUv.y = 1 at apex near floodlight, 0 at floor base
            float verticalFade = smoothstep(0.0, 0.52, vUv.y) * smoothstep(1.0, 0.88, vUv.y);
            float edgeSoftness = pow(abs(dot(vNormalView, vViewDir)), 1.6);
            float alpha = verticalFade * edgeSoftness * uOpacity;
            gl_FragColor = vec4(uColor, alpha);
          }
        `,
      }),
    );

  const volumetricMat = createVolumetricConeMat(0.048);
  // Subtle ~55% lower opacity on far-gallery beams so white shuttlecock & far LED boards pop with deep contrast!
  const farGalleryVolumetricMat = createVolumetricConeMat(0.021);

  const coneLength = 13.6;
  const coneGeo = trackGeo(
    new THREE.ConeGeometry(4.8, coneLength, 24, 1, true),
  );
  // Shift cone so apex is at origin (0,0,0) and extends along -Y
  coneGeo.translate(0, -coneLength * 0.5, 0);

  const floodlightCoords: Array<[number, number, number, number]> = [
    [-7.1, trussY - 0.25, -6.5, -2.5],
    [-7.1, trussY - 0.25, 0.0, 0.0],
    [-7.1, trussY - 0.25, 6.5, 2.5],
    [7.1, trussY - 0.25, -6.5, -2.5],
    [7.1, trussY - 0.25, 0.0, 0.0],
    [7.1, trussY - 0.25, 6.5, 2.5],
  ];

  const aimTarget = new THREE.Vector3();
  const upAxis = new THREE.Vector3(0, -1, 0);
  const dirVec = new THREE.Vector3();

  for (const [fx, fy, fz, targetZ] of floodlightCoords) {
    const pod = new THREE.Group();
    pod.position.set(fx, fy, fz);

    aimTarget.set(fx * 0.16, 0, targetZ);
    dirVec.subVectors(aimTarget, pod.position).normalize();

    const housing = new THREE.Mesh(lampHousingGeo, materials.darkSteel);
    housing.lookAt(aimTarget);
    pod.add(housing);

    const bulb = new THREE.Mesh(lampFaceGeo, lampEmissiveMat);
    bulb.position.copy(dirVec).multiplyScalar(0.18);
    bulb.lookAt(aimTarget);
    pod.add(bulb);

    const cone = new THREE.Mesh(coneGeo, volumetricMat);
    cone.quaternion.setFromUnitVectors(upAxis, dirVec);
    pod.add(cone);

    rigGroup.add(pod);
  }

  // Upper-rim suspended broadcast floodlight banks along far gallery (clearly gleaming in broadcast view!)
  const rimBankGeo = trackGeo(new THREE.BoxGeometry(2.2, 0.34, 0.45));
  const rimBulbGeo = trackGeo(new THREE.PlaneGeometry(2.05, 0.24));
  const rimConeLen = 14.5;
  const rimConeGeo = trackGeo(new THREE.ConeGeometry(4.2, rimConeLen, 20, 1, true));
  rimConeGeo.translate(0, -rimConeLen * 0.5, 0);

  const farRimBanks: Array<[number, number, number, number, number]> = [
    [-7.6, 8.2, -15.4, -2.4, -2.8],
    [-2.6, 8.6, -16.2, -0.8, -1.6],
    [2.6, 8.6, -16.2, 0.8, -1.6],
    [7.6, 8.2, -15.4, 2.4, -2.8],
  ];

  for (const [bx, by, bz, tx, tz] of farRimBanks) {
    const bank = new THREE.Group();
    bank.position.set(bx, by, bz);

    aimTarget.set(tx, 0, tz);
    dirVec.subVectors(aimTarget, bank.position).normalize();

    const casing = new THREE.Mesh(rimBankGeo, materials.darkSteel);
    casing.lookAt(aimTarget);
    bank.add(casing);

    const emitter = new THREE.Mesh(rimBulbGeo, lampEmissiveMat);
    emitter.position.copy(dirVec).multiplyScalar(0.24);
    emitter.lookAt(aimTarget);
    bank.add(emitter);

    const shaft = new THREE.Mesh(rimConeGeo, farGalleryVolumetricMat);
    shaft.quaternion.setFromUnitVectors(upAxis, dirVec);
    bank.add(shaft);

    rigGroup.add(bank);
  }

  // ==========================================================================
  // 8. Dynamic Animation State (Net Wave + Crowd Cheering)
  // ==========================================================================
  let netRippleAmp = 0;
  let netRippleOriginX = 0;
  let netRippleAge = 0;

  let crowdExcitement = 0;
  let crowdAnimAccum = 0;

  const triggerNetRipple = (impactX: number, strength = 1.0) => {
    netRippleOriginX = Math.max(-netHalfW, Math.min(netHalfW, impactX));
    netRippleAmp = Math.min(0.16, 0.095 * Math.max(0.3, strength));
    netRippleAge = 0;
  };

  const triggerCrowdCheer = (intensity = 1.0) => {
    crowdExcitement = Math.max(crowdExcitement, Math.min(1.5, intensity));
  };

  let lastScoreKey = '0:0:0';
  const updateScorePillar = (
    playerPoints: number,
    opponentPoints: number,
    peakSpeedKmh: number,
  ) => {
    const roundedSpeed = Math.round(peakSpeedKmh);
    const key = `${playerPoints}:${opponentPoints}:${roundedSpeed}`;
    if (key === lastScoreKey) return;
    lastScoreKey = key;
    drawScoreCanvas(playerPoints, opponentPoints, roundedSpeed);
  };

  const update = (dt: number, elapsedSec: number) => {
    materials.update(dt, elapsedSec);

    // 1. Update vertex-animated net wave when active
    if (netRippleAmp > 0.0005) {
      netRippleAge += dt;
      const decay = Math.exp(-netRippleAge * 3.4);
      const amp = netRippleAmp * decay;

      for (let i = 0; i < posAttr.count; i++) {
        const x = baseNetX[i];
        const y = baseNetY[i];
        // Pinned smoothly at posts (x = ±3.05) and strongest near upper net cord
        const postPin = Math.cos((x / netHalfW) * (Math.PI * 0.5));
        const dist = Math.abs(x - netRippleOriginX);
        const wave =
          Math.sin(netRippleAge * 24 - dist * 3.8) * Math.exp(-dist * 0.55);
        const heightWeight =
          0.35 + 0.65 * Math.max(0, (y - 0.76) / COURT.NET_MESH_DEPTH);
        posAttr.setZ(i, wave * amp * postPin * heightWeight);
      }
      posAttr.needsUpdate = true;

      for (let i = 0; i < tapePosAttr.count; i++) {
        const x = baseTapeX[i];
        const postPin = Math.cos((x / netHalfW) * (Math.PI * 0.5));
        const dist = Math.abs(x - netRippleOriginX);
        const wave =
          Math.sin(netRippleAge * 24 - dist * 3.8) * Math.exp(-dist * 0.55);
        tapePosAttr.setZ(i, baseTapeZ[i] + wave * amp * postPin);
      }
      tapePosAttr.needsUpdate = true;

      if (amp < 0.0008) {
        netRippleAmp = 0;
        for (let i = 0; i < posAttr.count; i++) posAttr.setZ(i, 0);
        for (let i = 0; i < tapePosAttr.count; i++) {
          tapePosAttr.setZ(i, baseTapeZ[i]);
        }
        posAttr.needsUpdate = true;
        tapePosAttr.needsUpdate = true;
      }
    }

    // 2. Update spectator subtle breathing / big-point cheering wave (~30Hz throttled)
    crowdExcitement = Math.max(0, crowdExcitement - dt * 0.52);
    crowdAnimAccum += dt;
    if (crowdAnimAccum >= 0.033) {
      crowdAnimAccum = 0;
      const cheerAmp = 0.02 + crowdExcitement * 0.16;
      const cheerFreq = 2.4 + crowdExcitement * 7.5;

      for (let i = 0; i < spectatorCount; i++) {
        const s = spectatorSeats[i];
        const bob = Math.max(0, Math.sin(elapsedSec * cheerFreq + s.phase)) * cheerAmp;

        dummy.position.set(s.x, s.y + bob, s.z);
        dummy.rotation.set(0, s.rotY, 0);
        dummy.scale.set(1, s.scaleY, 1);
        dummy.updateMatrix();
        spectatorBodies.setMatrixAt(i, dummy.matrix);

        dummy.position.set(s.x, s.y + 0.38 * s.scaleY + bob * 1.12, s.z);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        spectatorHeads.setMatrixAt(i, dummy.matrix);
      }
      spectatorBodies.instanceMatrix.needsUpdate = true;
      spectatorHeads.instanceMatrix.needsUpdate = true;
    }
  };

  const dispose = () => {
    scene.remove(root);
    for (const g of geometries) g.dispose();
    for (const m of localMaterials) m.dispose();
    for (const t of localTextures) t.dispose();
  };

  return {
    root,
    courtPlane,
    triggerNetRipple,
    triggerCrowdCheer,
    updateScorePillar,
    update,
    dispose,
  };
}
