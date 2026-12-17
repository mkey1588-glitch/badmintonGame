import * as THREE from 'three';
import { COURT } from '../simulation/courtConstants';

/** Total physical footprint of the court mat + surrounding tournament apron plane (meters). */
export const COURT_MAT_SIZE = {
  WIDTH: 12.2, // X in [-6.1, +6.1]
  LENGTH: 19.6, // Z in [-9.8, +9.8]
  GREEN_HALF_W: 4.15, // Green PVC mat width = 8.30m
  GREEN_HALF_L: 8.15, // Green PVC mat length = 16.30m
} as const;

export interface CourtMaterialBundle {
  courtMat: THREE.MeshStandardMaterial;
  outerArenaFloor: THREE.MeshStandardMaterial;
  netMesh: THREE.MeshStandardMaterial;
  netTape: THREE.MeshStandardMaterial;
  carbonFiber: THREE.MeshStandardMaterial;
  brushedMetal: THREE.MeshStandardMaterial;
  darkSteel: THREE.MeshStandardMaterial;
  ledBanner: THREE.MeshStandardMaterial;
  ledBannerTexture: THREE.CanvasTexture;
  fabricBumpTexture: THREE.CanvasTexture;
  pvcBumpTexture: THREE.CanvasTexture;
  update: (dt: number, elapsedSec: number) => void;
  dispose: () => void;
}

/**
 * Generates an authentic BWF World Tour Super 1000 PMREM IBL Environment Map
 * with overhead floodlight banks, emerald court bounce, and dark vaulted stadium walls.
 */
export function createArenaEnvironment(
  renderer: THREE.WebGLRenderer,
): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x060a10);

  // Dark stadium dome interior
  const domeGeo = new THREE.SphereGeometry(28, 32, 20);
  const domeMat = new THREE.MeshBasicMaterial({
    color: 0x091018,
    side: THREE.BackSide,
  });
  envScene.add(new THREE.Mesh(domeGeo, domeMat));

  // Emerald court bounce light panel below
  const floorGeo = new THREE.PlaneGeometry(14, 22);
  const floorMat = new THREE.MeshBasicMaterial({ color: 0x186e49 });
  const floor = new THREE.Mesh(floorGeo, floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -4;
  envScene.add(floor);

  // Subtle crimson arena apron ring bounce
  const apronGeo = new THREE.RingGeometry(8, 20, 32);
  const apronMat = new THREE.MeshBasicMaterial({
    color: 0x3b0d17,
    side: THREE.DoubleSide,
  });
  const apron = new THREE.Mesh(apronGeo, apronMat);
  apron.rotation.x = -Math.PI / 2;
  apron.position.y = -4.1;
  envScene.add(apron);

  // Overhead high-intensity stadium floodlight banks (6 banks in 2 catwalk rows)
  const lightPanelGeo = new THREE.PlaneGeometry(5.5, 2.2);
  const warmWhite = new THREE.MeshBasicMaterial({
    color: new THREE.Color(4.5, 4.4, 4.1),
    side: THREE.DoubleSide,
  });
  const coolWhite = new THREE.MeshBasicMaterial({
    color: new THREE.Color(3.8, 4.3, 4.9),
    side: THREE.DoubleSide,
  });

  const bankCoords: Array<[number, number, number, boolean]> = [
    [-7.5, 13.5, -7, true],
    [-7.5, 13.5, 0, false],
    [-7.5, 13.5, 7, true],
    [7.5, 13.5, -7, false],
    [7.5, 13.5, 0, true],
    [7.5, 13.5, 7, false],
  ];

  for (const [x, y, z, isWarm] of bankCoords) {
    const panel = new THREE.Mesh(lightPanelGeo, isWarm ? warmWhite : coolWhite);
    panel.position.set(x, y, z);
    panel.lookAt(0, 0, 0);
    envScene.add(panel);
  }

  // Soft perimeter LED cyan/gold horizon accents for realistic specular rim sheen
  const stripGeo = new THREE.PlaneGeometry(24, 1.4);
  const emeraldStrip = new THREE.MeshBasicMaterial({
    color: new THREE.Color(0.3, 1.25, 0.88),
    side: THREE.DoubleSide,
  });
  const goldStrip = new THREE.MeshBasicMaterial({
    color: new THREE.Color(1.4, 1.0, 0.3),
    side: THREE.DoubleSide,
  });

  const s1 = new THREE.Mesh(stripGeo, emeraldStrip);
  s1.position.set(0, 1.2, -16);
  envScene.add(s1);

  const s2 = new THREE.Mesh(stripGeo, goldStrip);
  s2.position.set(0, 1.2, 16);
  s2.rotation.y = Math.PI;
  envScene.add(s2);

  const rt = pmrem.fromScene(envScene, 0.04);

  // Clean up temporary PMREM scene resources
  domeGeo.dispose();
  domeMat.dispose();
  floorGeo.dispose();
  floorMat.dispose();
  apronGeo.dispose();
  apronMat.dispose();
  lightPanelGeo.dispose();
  warmWhite.dispose();
  coolWhite.dispose();
  stripGeo.dispose();
  emeraldStrip.dispose();
  goldStrip.dispose();
  pmrem.dispose();

  return rt.texture;
}

/**
 * Generates a studio softbox PMREM Environment Map for the Grip Anatomy Studio
 * so beveled carbon handles, grip tape, and hand skin catch crisp rim lighting.
 */
export function createGripStudioEnvironment(
  renderer: THREE.WebGLRenderer,
): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x0b121b);

  const keyGeo = new THREE.PlaneGeometry(8, 8);
  const keyMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(3.6, 3.4, 3.0),
    side: THREE.DoubleSide,
  });
  const key = new THREE.Mesh(keyGeo, keyMat);
  key.position.set(6, 7, 6);
  key.lookAt(0, 0, 0);
  envScene.add(key);

  const rimGeo = new THREE.PlaneGeometry(7, 10);
  const rimMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(0.9, 2.7, 2.2),
    side: THREE.DoubleSide,
  });
  const rim = new THREE.Mesh(rimGeo, rimMat);
  rim.position.set(-7, 4, -5);
  rim.lookAt(0, 0, 0);
  envScene.add(rim);

  const fillGeo = new THREE.PlaneGeometry(8, 5);
  const fillMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(1.4, 1.8, 2.6),
    side: THREE.DoubleSide,
  });
  const fill = new THREE.Mesh(fillGeo, fillMat);
  fill.position.set(-5, -2, 7);
  fill.lookAt(0, 0, 0);
  envScene.add(fill);

  const rt = pmrem.fromScene(envScene, 0.035);

  keyGeo.dispose();
  keyMat.dispose();
  rimGeo.dispose();
  rimMat.dispose();
  fillGeo.dispose();
  fillMat.dispose();
  pmrem.dispose();

  return rt.texture;
}

/** Creates procedural pebbled PVC grain bump texture (tiled). */
function buildPvcGrainBumpTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const img = ctx.createImageData(size, size);
  const data = img.data;
  // Deterministic PRNG for clean repeatable surface micro-pebble
  let seed = 133791;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      // Combine fine grain + subtle embossed diamond rubber weave
      const wave =
        Math.sin((x + y) * 0.55) * 0.5 + Math.cos((x - y) * 0.55) * 0.5;
      const noise = (rand() - 0.5) * 46;
      const v = Math.max(0, Math.min(255, Math.round(128 + wave * 18 + noise)));
      data[idx] = v;
      data[idx + 1] = v;
      data[idx + 2] = v;
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(18, 28);
  return tex;
}

/** Creates procedural athletic breathable jersey micro-mesh bump texture. */
function buildFabricBumpTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y += 4) {
    for (let x = 0; x < size; x += 4) {
      const offset = (y / 4) % 2 === 0 ? 0 : 2;
      ctx.fillStyle = '#5c5c5c';
      ctx.fillRect((x + offset) % size, y, 2, 2);
      ctx.fillStyle = '#a4a4a4';
      ctx.fillRect((x + offset + 2) % size, y + 1, 1, 2);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 6);
  return tex;
}

/**
 * Draws the official BWF Super 1000 Emerald PVC Court Mat diffuse + matching roughness map.
 * Uses exact world-meter to pixel mapping so every line sits at exact BWF coordinates.
 */
function buildBwfCourtTextures(): {
  diffuse: THREE.CanvasTexture;
  roughness: THREE.CanvasTexture;
} {
  const W = 1536;
  const H = 2560;
  const matW = COURT_MAT_SIZE.WIDTH;
  const matL = COURT_MAT_SIZE.LENGTH;

  // Map world (x, z) to canvas (px, py) matching PlaneGeometry rotated -PI/2 around X:
  // UV u=0 -> x=-matW/2, u=1 -> x=+matW/2
  // UV v=1 (top of canvas py=0) -> z=-matL/2 (far opponent baseline)
  // UV v=0 (bottom of canvas py=H) -> z=+matL/2 (near player baseline)
  const xToPx = (x: number) => ((x + matW * 0.5) / matW) * W;
  const zToPy = (z: number) => ((z + matL * 0.5) / matL) * H;
  const wToPx = (w: number) => (w / matW) * W;
  const lToPy = (l: number) => (l / matL) * H;

  // ---- 1. Diffuse Canvas ----
  const diffCanvas = document.createElement('canvas');
  diffCanvas.width = W;
  diffCanvas.height = H;
  const ctx = diffCanvas.getContext('2d')!;

  // Outer slate obsidian frame
  ctx.fillStyle = '#141920';
  ctx.fillRect(0, 0, W, H);

  // Tournament crimson apron surrounding the green PVC mat
  const apronMarginX = 0.55;
  const apronMarginZ = 0.6;
  const crimsonGrad = ctx.createRadialGradient(
    W * 0.5,
    H * 0.5,
    W * 0.2,
    W * 0.5,
    H * 0.5,
    H * 0.62,
  );
  crimsonGrad.addColorStop(0, '#7c1828');
  crimsonGrad.addColorStop(0.65, '#661321');
  crimsonGrad.addColorStop(1, '#470c17');
  ctx.fillStyle = crimsonGrad;
  ctx.fillRect(
    xToPx(-matW * 0.5 + apronMarginX),
    zToPy(-matL * 0.5 + apronMarginZ),
    wToPx(matW - apronMarginX * 2),
    lToPy(matL - apronMarginZ * 2),
  );

  // Crisp metallic gold/emerald pinstripe border framing the crimson apron
  ctx.strokeStyle = 'rgba(245, 190, 72, 0.38)';
  ctx.lineWidth = 4;
  ctx.strokeRect(
    xToPx(-matW * 0.5 + apronMarginX) + 4,
    zToPy(-matL * 0.5 + apronMarginZ) + 4,
    wToPx(matW - apronMarginX * 2) - 8,
    lToPy(matL - apronMarginZ * 2) - 8,
  );

  // Official BWF Tournament Emerald PVC Court Mat
  const gx0 = xToPx(-COURT_MAT_SIZE.GREEN_HALF_W);
  const gy0 = zToPy(-COURT_MAT_SIZE.GREEN_HALF_L);
  const gw = wToPx(COURT_MAT_SIZE.GREEN_HALF_W * 2);
  const gh = lToPy(COURT_MAT_SIZE.GREEN_HALF_L * 2);

  // Drop shadow bevel around green mat edge
  ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
  ctx.fillRect(gx0 - 6, gy0 - 6, gw + 12, gh + 12);

  // Rich emerald gradient mimicking stadium overhead luminance
  const greenGrad = ctx.createRadialGradient(
    W * 0.5,
    H * 0.5,
    W * 0.06,
    W * 0.5,
    H * 0.5,
    H * 0.48,
  );
  greenGrad.addColorStop(0, '#1a8b5b');
  greenGrad.addColorStop(0.55, '#16794f');
  greenGrad.addColorStop(1, '#116340');
  ctx.fillStyle = greenGrad;
  ctx.fillRect(gx0, gy0, gw, gh);

  // Subtle longitudinal PVC mat roll seams (authentic 4-panel Yonex/Victor pro mat)
  const panelCount = 4;
  for (let i = 0; i < panelCount; i++) {
    const px = gx0 + (gw / panelCount) * i;
    const pw = gw / panelCount;
    ctx.fillStyle =
      i % 2 === 0 ? 'rgba(255, 255, 255, 0.018)' : 'rgba(0, 0, 0, 0.018)';
    ctx.fillRect(px, gy0, pw, gh);
    if (i > 0) {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.08)';
      ctx.fillRect(px - 1, gy0, 2, gh);
    }
  }

  // Subtle surface grain speckles across the green mat so it never looks flat CG
  let grainSeed = 42019;
  const gRand = () => {
    grainSeed = (grainSeed * 16807) % 2147483647;
    return (grainSeed - 1) / 2147483646;
  };
  ctx.fillStyle = 'rgba(255, 255, 255, 0.028)';
  for (let i = 0; i < 4800; i++) {
    const rx = gx0 + gRand() * gw;
    const ry = gy0 + gRand() * gh;
    ctx.fillRect(rx, ry, 2, 2);
  }
  ctx.fillStyle = 'rgba(0, 0, 0, 0.03)';
  for (let i = 0; i < 4200; i++) {
    const rx = gx0 + gRand() * gw;
    const ry = gy0 + gRand() * gh;
    ctx.fillRect(rx, ry, 2, 2);
  }

  // Subtle dark court outer mat edging tape
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.lineWidth = 3;
  ctx.strokeRect(gx0 + 1.5, gy0 + 1.5, gw - 3, gh - 3);

  // ---- Court Branding Stencils in Green Apron (outside playing lines) ----
  ctx.save();
  ctx.fillStyle = 'rgba(240, 252, 246, 0.72)';
  ctx.font = '700 40px "Noto Sans SC", "PingFang SC", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // Near baseline apron stencil (facing broadcast camera)
  ctx.fillText('BWF · 羽神学院 3D', xToPx(0), zToPy(7.42));
  ctx.fillStyle = 'rgba(245, 198, 86, 0.72)';
  ctx.font = '700 22px "Rajdhani", system-ui, sans-serif';
  ctx.fillText('SHUTTLEMASTER ACADEMY · SUPER 1000', xToPx(0), zToPy(7.78));

  // Far baseline apron stencil (upright toward broadcast camera)
  ctx.fillStyle = 'rgba(240, 252, 246, 0.68)';
  ctx.font = '700 38px "Noto Sans SC", "PingFang SC", system-ui, sans-serif';
  ctx.fillText('BWF · 羽神学院 3D', xToPx(0), zToPy(-7.42));
  ctx.fillStyle = 'rgba(245, 198, 86, 0.68)';
  ctx.font = '700 21px "Rajdhani", system-ui, sans-serif';
  ctx.fillText('WORLD TOUR CHAMPIONSHIP COURT', xToPx(0), zToPy(-7.78));

  // Left & Right side apron branding (rotated vertically)
  const drawSideBrand = (worldX: number, rot: number) => {
    ctx.save();
    ctx.translate(xToPx(worldX), zToPy(0));
    ctx.rotate(rot);
    ctx.fillStyle = 'rgba(240, 252, 246, 0.45)';
    ctx.font = '700 30px "Noto Sans SC", "PingFang SC", system-ui, sans-serif';
    ctx.fillText('羽神学院 3D  ·  BWF SUPER 1000', 0, 0);
    ctx.restore();
  };
  drawSideBrand(-3.62, -Math.PI / 2);
  drawSideBrand(3.62, Math.PI / 2);
  ctx.restore();

  // ---- Official BWF 40mm White Court Lines ----
  const lwX = wToPx(COURT.LINE_WIDTH);
  const lwZ = lToPy(COURT.LINE_WIDTH);
  const drawCourtLines = (
    targetCtx: CanvasRenderingContext2D,
    fillColor: string,
  ) => {
    targetCtx.fillStyle = fillColor;

    const dW = COURT.DOUBLES_HALF_WIDTH; // 3.05
    const sW = COURT.SINGLES_HALF_WIDTH; // 2.59
    const hL = COURT.HALF_LENGTH; // 6.70
    const sS = COURT.SHORT_SERVICE_Z; // 1.98
    const dL = COURT.DOUBLES_LONG_SERVICE_Z; // 5.94

    // Helper: filled rectangle in world meters
    const rectWorld = (x0: number, z0: number, x1: number, z1: number) => {
      const px0 = xToPx(Math.min(x0, x1));
      const py0 = zToPy(Math.min(z0, z1));
      const px1 = xToPx(Math.max(x0, x1));
      const py1 = zToPy(Math.max(z0, z1));
      targetCtx.fillRect(px0, py0, Math.max(1, px1 - px0), Math.max(1, py1 - py0));
    };

    const t = COURT.LINE_WIDTH; // 0.04m

    // 1. Doubles sidelines (outer edges at ±3.05)
    rectWorld(-dW, -hL, -dW + t, hL);
    rectWorld(dW - t, -hL, dW, hL);

    // 2. Singles sidelines (outer edges at ±2.59)
    rectWorld(-sW, -hL, -sW + t, hL);
    rectWorld(sW - t, -hL, sW, hL);

    // 3. Baselines / back boundary lines (outer edges at ±6.70)
    rectWorld(-dW, -hL, dW, -hL + t);
    rectWorld(-dW, hL - t, dW, hL);

    // 4. Doubles long service lines (at ±5.94, inner boundary of back tramline)
    rectWorld(-dW, -dL - t * 0.5, dW, -dL + t * 0.5);
    rectWorld(-dW, dL - t * 0.5, dW, dL + t * 0.5);

    // 5. Short service lines (at ±1.98)
    rectWorld(-dW, -sS - t * 0.5, dW, -sS + t * 0.5);
    rectWorld(-dW, sS - t * 0.5, dW, sS + t * 0.5);

    // 6. Center service lines (X = 0 from short service line to baseline on both halves)
    rectWorld(-t * 0.5, -hL, t * 0.5, -sS);
    rectWorld(-t * 0.5, sS, t * 0.5, hL);

    // Subtle net-projection alignment ticks right beneath the net posts
    targetCtx.fillStyle =
      fillColor === '#f5f8f6' ? 'rgba(245, 248, 246, 0.22)' : fillColor;
    targetCtx.fillRect(xToPx(-dW), zToPy(0) - lwZ * 0.3, wToPx(dW * 2), lwZ * 0.6);
  };

  // Faint dark paint edge shadow for ultra-crisp legibility
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.25)';
  ctx.shadowBlur = Math.max(2, lwX * 0.35);
  drawCourtLines(ctx, '#f5f8f6');
  ctx.restore();

  // ---- 2. Roughness Map Canvas (half-res for speed & smooth specular) ----
  const rCanvas = document.createElement('canvas');
  rCanvas.width = 768;
  rCanvas.height = 1280;
  const rCtx = rCanvas.getContext('2d')!;
  rCtx.scale(0.5, 0.5);

  // Outer obsidian floor: fairly matte (~0.72)
  rCtx.fillStyle = 'rgb(184, 184, 184)';
  rCtx.fillRect(0, 0, W, H);

  // Crimson apron: medium-matte (~0.62)
  rCtx.fillStyle = 'rgb(158, 158, 158)';
  rCtx.fillRect(
    xToPx(-matW * 0.5 + apronMarginX),
    zToPy(-matL * 0.5 + apronMarginZ),
    wToPx(matW - apronMarginX * 2),
    lToPy(matL - apronMarginZ * 2),
  );

  // Green PVC court mat: authentic satin sports PVC (~0.46) with micro specular variation
  const pvcRoughGrad = rCtx.createRadialGradient(
    W * 0.5,
    H * 0.5,
    W * 0.05,
    W * 0.5,
    H * 0.5,
    H * 0.48,
  );
  pvcRoughGrad.addColorStop(0, 'rgb(108, 108, 108)'); // Slightly glossier under center court wear/spots
  pvcRoughGrad.addColorStop(1, 'rgb(134, 134, 134)');
  rCtx.fillStyle = pvcRoughGrad;
  rCtx.fillRect(gx0, gy0, gw, gh);

  // Subtle scuff/play-wear satin streaks near base positions
  rCtx.fillStyle = 'rgba(92, 92, 92, 0.35)';
  rCtx.beginPath();
  rCtx.ellipse(xToPx(0), zToPy(3.35), wToPx(1.8), lToPy(2.4), 0, 0, Math.PI * 2);
  rCtx.fill();
  rCtx.beginPath();
  rCtx.ellipse(xToPx(0), zToPy(-3.35), wToPx(1.8), lToPy(2.4), 0, 0, Math.PI * 2);
  rCtx.fill();

  // Painted white lines: slightly smoother paint (~0.36)
  drawCourtLines(rCtx, 'rgb(94, 94, 94)');

  const diffuse = new THREE.CanvasTexture(diffCanvas);
  diffuse.colorSpace = THREE.SRGBColorSpace;
  diffuse.anisotropy = 16;

  const roughness = new THREE.CanvasTexture(rCanvas);
  roughness.anisotropy = 8;

  return { diffuse, roughness };
}

/** Procedural woven nylon net mesh texture (alpha + dark braided cords). */
function buildNetMeshTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, size, size);

  // Draw crisp woven square grid (4x4 cells per tile)
  const cells = 4;
  const step = size / cells;

  // Outer cord stroke
  ctx.strokeStyle = 'rgba(28, 34, 42, 0.92)';
  ctx.lineWidth = 4.2;
  for (let i = 0; i <= cells; i++) {
    const p = i * step;
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, size);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(size, p);
    ctx.stroke();
  }

  // Subtle metallic highlight thread along cords so arena lights catch the net
  ctx.strokeStyle = 'rgba(180, 198, 215, 0.35)';
  ctx.lineWidth = 1.2;
  for (let i = 0; i <= cells; i++) {
    const p = i * step + 1;
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, size);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(size, p);
    ctx.stroke();
  }

  // Knots at intersections
  ctx.fillStyle = 'rgba(20, 24, 30, 0.96)';
  for (let y = 0; y <= cells; y++) {
    for (let x = 0; x <= cells; x++) {
      ctx.beginPath();
      ctx.arc(x * step, y * step, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(64, 8);
  tex.anisotropy = 8;
  return tex;
}

/** Procedural 2x2 twill carbon fiber weave texture for rackets & frames. */
function buildCarbonFiberTextures(): {
  diffuse: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
} {
  const size = 128;
  const diff = document.createElement('canvas');
  diff.width = size;
  diff.height = size;
  const dCtx = diff.getContext('2d')!;

  const bump = document.createElement('canvas');
  bump.width = size;
  bump.height = size;
  const bCtx = bump.getContext('2d')!;

  const cell = 8;
  for (let y = 0; y < size; y += cell) {
    for (let x = 0; x < size; x += cell) {
      const ix = x / cell;
      const iy = y / cell;
      const diag = (ix + iy) % 4;
      const isWarp = diag < 2;

      const grad = isWarp
        ? dCtx.createLinearGradient(x, y, x + cell, y)
        : dCtx.createLinearGradient(x, y, x, y + cell);
      grad.addColorStop(0, '#141920');
      grad.addColorStop(0.5, isWarp ? '#323c4a' : '#242c36');
      grad.addColorStop(1, '#10141a');
      dCtx.fillStyle = grad;
      dCtx.fillRect(x, y, cell, cell);

      bCtx.fillStyle = isWarp ? '#c8c8c8' : '#646464';
      bCtx.fillRect(x + 1, y + 1, cell - 2, cell - 2);
    }
  }

  const diffuseTex = new THREE.CanvasTexture(diff);
  diffuseTex.colorSpace = THREE.SRGBColorSpace;
  diffuseTex.wrapS = THREE.RepeatWrapping;
  diffuseTex.wrapT = THREE.RepeatWrapping;
  diffuseTex.repeat.set(6, 18);

  const bumpTex = new THREE.CanvasTexture(bump);
  bumpTex.wrapS = THREE.RepeatWrapping;
  bumpTex.wrapT = THREE.RepeatWrapping;
  bumpTex.repeat.set(6, 18);

  return { diffuse: diffuseTex, bump: bumpTex };
}

/** Animated LED perimeter tournament advertising board texture. */
function buildLedBannerTexture(): THREE.CanvasTexture {
  const W = 2048;
  const H = 128;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  // Deep obsidian LED substrate
  ctx.fillStyle = '#060c14';
  ctx.fillRect(0, 0, W, H);

  // Top & bottom glowing championship accent bars
  const topGrad = ctx.createLinearGradient(0, 0, W, 0);
  topGrad.addColorStop(0, '#10b981');
  topGrad.addColorStop(0.25, '#f59e0b');
  topGrad.addColorStop(0.5, '#38bdf8');
  topGrad.addColorStop(0.75, '#10b981');
  topGrad.addColorStop(1, '#f59e0b');
  ctx.fillStyle = topGrad;
  ctx.fillRect(0, 4, W, 6);
  ctx.fillRect(0, H - 10, W, 6);

  // Subtle diagonal speed stripes
  ctx.fillStyle = 'rgba(16, 185, 129, 0.08)';
  for (let x = -128; x < W + 128; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 12);
    ctx.lineTo(x + 24, 12);
    ctx.lineTo(x - 10, H - 12);
    ctx.lineTo(x - 34, H - 12);
    ctx.closePath();
    ctx.fill();
  }

  // High-contrast sports broadcast typography segments
  const panels: Array<{ text: string; color: string; sub?: string }> = [
    { text: '羽神学院 3D', color: '#f8fafc', sub: 'SHUTTLEMASTER ACADEMY' },
    { text: 'BWF SUPER 1000', color: '#fbbf24', sub: 'WORLD TOUR FINALS' },
    { text: '精准握拍 · 动力链鞭打', color: '#34d399', sub: 'BIOMECHANICS LAB' },
    { text: '米字步法 · 启动爆发', color: '#38bdf8', sub: 'FOOTWORK & TACTICS' },
  ];

  const segW = W / panels.length;
  panels.forEach((p, idx) => {
    const cx = segW * idx + segW * 0.5;
    // Glowing divider chevron
    ctx.fillStyle = p.color;
    ctx.fillRect(segW * idx + 12, 24, 5, H - 48);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = p.color;
    ctx.font = '800 40px "Noto Sans SC", "PingFang SC", system-ui, sans-serif';
    ctx.fillText(p.text, cx, H * 0.44);

    if (p.sub) {
      ctx.fillStyle = 'rgba(226, 232, 240, 0.72)';
      ctx.font = '700 17px "Rajdhani", system-ui, sans-serif';
      ctx.fillText(p.sub, cx, H * 0.78);
    }
  });

  // Subtle LED pixel-matrix scanlines
  ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
  for (let y = 0; y < H; y += 4) {
    ctx.fillRect(0, y, W, 1);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(2, 1);
  tex.anisotropy = 8;
  return tex;
}

/** Creates the complete procedural PBR material bundle for the Championship Arena. */
export function createCourtMaterials(): CourtMaterialBundle {
  const { diffuse: courtDiffuse, roughness: courtRoughness } =
    buildBwfCourtTextures();
  const pvcBumpTexture = buildPvcGrainBumpTexture();
  const fabricBumpTexture = buildFabricBumpTexture();
  const netTexture = buildNetMeshTexture();
  const carbon = buildCarbonFiberTextures();
  const ledBannerTexture = buildLedBannerTexture();

  const courtMat = new THREE.MeshStandardMaterial({
    map: courtDiffuse,
    roughnessMap: courtRoughness,
    bumpMap: pvcBumpTexture,
    bumpScale: 0.004,
    roughness: 1.0, // Driven by roughnessMap (0.36..0.72)
    metalness: 0.04,
    envMapIntensity: 0.85,
  });

  const outerArenaFloor = new THREE.MeshStandardMaterial({
    color: 0x0e131b,
    roughness: 0.78,
    metalness: 0.14,
    bumpMap: pvcBumpTexture,
    bumpScale: 0.003,
    envMapIntensity: 0.55,
  });

  const netMesh = new THREE.MeshStandardMaterial({
    map: netTexture,
    transparent: true,
    alphaTest: 0.08,
    side: THREE.DoubleSide,
    roughness: 0.65,
    metalness: 0.1,
    depthWrite: false,
  });

  const netTape = new THREE.MeshStandardMaterial({
    color: 0xf4f7fa,
    roughness: 0.52,
    metalness: 0.04,
    emissive: 0x101820,
    emissiveIntensity: 0.15,
  });

  const carbonFiber = new THREE.MeshStandardMaterial({
    map: carbon.diffuse,
    bumpMap: carbon.bump,
    bumpScale: 0.006,
    roughness: 0.34,
    metalness: 0.58,
    envMapIntensity: 1.25,
  });

  const brushedMetal = new THREE.MeshStandardMaterial({
    color: 0xc2ccd8,
    roughness: 0.28,
    metalness: 0.88,
    envMapIntensity: 1.35,
  });

  const darkSteel = new THREE.MeshStandardMaterial({
    color: 0x1a222e,
    roughness: 0.44,
    metalness: 0.78,
    envMapIntensity: 1.05,
  });

  const ledBanner = new THREE.MeshStandardMaterial({
    map: ledBannerTexture,
    emissiveMap: ledBannerTexture,
    emissive: new THREE.Color(0xffffff),
    emissiveIntensity: 0.92,
    roughness: 0.35,
    metalness: 0.15,
  });

  const disposables: Array<{ dispose: () => void }> = [
    courtDiffuse,
    courtRoughness,
    pvcBumpTexture,
    fabricBumpTexture,
    netTexture,
    carbon.diffuse,
    carbon.bump,
    ledBannerTexture,
    courtMat,
    outerArenaFloor,
    netMesh,
    netTape,
    carbonFiber,
    brushedMetal,
    darkSteel,
    ledBanner,
  ];

  return {
    courtMat,
    outerArenaFloor,
    netMesh,
    netTape,
    carbonFiber,
    brushedMetal,
    darkSteel,
    ledBanner,
    ledBannerTexture,
    fabricBumpTexture,
    pvcBumpTexture,
    update(dt: number, elapsedSec: number) {
      // Smooth continuous tournament LED ticker scroll
      ledBannerTexture.offset.x = (ledBannerTexture.offset.x + dt * 0.045) % 1;
      ledBanner.emissiveIntensity = 0.86 + Math.sin(elapsedSec * 2.2) * 0.08;
    },
    dispose() {
      for (const item of disposables) {
        item.dispose();
      }
    },
  };
}
