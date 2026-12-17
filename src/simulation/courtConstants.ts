/**
 * BWF Official Court Constants & Geometry Helpers
 * Coordinate system: Right-handed Y-up in meters (see src/types/game.ts).
 *   Origin (0, 0, 0) = Court center directly beneath the center of the net.
 *   X axis: Court width [-3.05 .. +3.05] (Singles: ±2.59).
 *           From the near player's perspective (Z > 0 facing -Z),
 *           +X is RIGHT (forehand for right-handed) and -X is LEFT (backhand).
 *   Y axis: Height above court floor (Y = 0). Net top = 1.524m center, 1.55m posts.
 *   Z axis: Court length [-6.70 .. +6.70].
 *           Z > 0 = Near player half; Z < 0 = Far opponent half; Z = 0 = Net plane.
 */

import type {
  AthleteSide,
  CourtBox,
  CourtPoint,
  CourtZone,
  ServeSide,
  Vec3,
} from '../types/game';

/** Official BWF Badminton Court Dimensions (meters) */
export const COURT = {
  /** Total court length (Z from -6.70 to +6.70) */
  LENGTH: 13.40,
  HALF_LENGTH: 6.70,

  /** Doubles court width (X from -3.05 to +3.05) */
  DOUBLES_WIDTH: 6.10,
  DOUBLES_HALF_WIDTH: 3.05,

  /** Singles court width (X from -2.59 to +2.59) */
  SINGLES_WIDTH: 5.18,
  SINGLES_HALF_WIDTH: 2.59,

  /** Side alley / tramline width */
  SIDE_TRAMLINE_WIDTH: 0.46,

  /** Short service line distance from net plane (Z = ±1.98) */
  SHORT_SERVICE_Z: 1.98,

  /** Doubles long service line distance from net plane (Z = ±5.94) */
  DOUBLES_LONG_SERVICE_Z: 5.94,

  /** Back tramline depth (6.70 - 5.94 = 0.76) */
  BACK_TRAMLINE_DEPTH: 0.76,

  /** Official BWF line thickness (40mm; lines belong to the area they bound) */
  LINE_WIDTH: 0.04,

  /** Net top height at court center (X = 0) */
  NET_HEIGHT_CENTER: 1.524,

  /** Net top height at posts (X = ±3.05) */
  NET_HEIGHT_POST: 1.55,

  /** Net mesh vertical depth (0.76m; bottom of net sits at 0.764m center) */
  NET_MESH_DEPTH: 0.76,

  /** White top tape band height (37.5mm folded on each side) */
  NET_TAPE_HEIGHT: 0.0375,

  /** Net post radius for collision */
  NET_POST_RADIUS: 0.025,

  /** BWF Law 9.1.6 fixed maximum service contact height (1.15m) */
  MAX_SERVICE_HEIGHT: 1.15,

  /** Shuttlecock cork base radius (28mm diameter => 0.014m radius) for Hawk-Eye accuracy */
  SHUTTLE_CORK_RADIUS: 0.014,

  /** Shuttlecock total length (~85mm) */
  SHUTTLE_LENGTH: 0.085,

  /** Ceiling / stadium clearance height */
  STADIUM_CEILING_Y: 12.0,

  /** Arena apron bounds for athlete clamping */
  ARENA_MAX_X: 5.2,
  ARENA_MAX_Z: 9.2,
} as const;

/** Canonical Base Recovery Positions (中心回位点) */
export const BASE_POSITION: Record<AthleteSide, Vec3> = {
  player: { x: 0, y: 0, z: 3.35 },
  opponent: { x: 0, y: 0, z: -3.35 },
};

/**
 * 6-Point Star (米字六点) Canonical Coordinates for the near player half (Z > 0).
 */
export const PLAYER_SIX_POINT_COORDS: Record<CourtZone, Vec3> = {
  center: { x: 0, y: 0, z: 3.35 },
  front_left: { x: -1.92, y: 0, z: 1.12 },
  front_right: { x: 1.92, y: 0, z: 1.12 },
  mid_left: { x: -2.18, y: 0, z: 3.35 },
  mid_right: { x: 2.18, y: 0, z: 3.35 },
  back_left: { x: -2.02, y: 0, z: 5.88 },
  back_right: { x: 2.02, y: 0, z: 5.88 },
};

/**
 * 6-Point Star Canonical Coordinates for the far opponent half (Z < 0).
 * Left (-X) and Right (+X) follow world X coordinates so targeting is consistent across the court.
 */
export const OPPONENT_SIX_POINT_COORDS: Record<CourtZone, Vec3> = {
  center: { x: 0, y: 0, z: -3.35 },
  front_left: { x: -1.92, y: 0, z: -1.12 },
  front_right: { x: 1.92, y: 0, z: -1.12 },
  mid_left: { x: -2.18, y: 0, z: -3.35 },
  mid_right: { x: 2.18, y: 0, z: -3.35 },
  back_left: { x: -2.02, y: 0, z: -5.88 },
  back_right: { x: 2.02, y: 0, z: -5.88 },
};

/** Chinese display labels for court zones. */
export const ZONE_LABELS_ZH: Record<CourtZone, string> = {
  center: '中心回位点',
  front_left: '左网前（反手前场）',
  front_right: '右网前（正手前场）',
  mid_left: '左中场（反手接杀区）',
  mid_right: '右中场（正手接杀区）',
  back_left: '左后场（头顶/反手底角）',
  back_right: '右后场（正手底角）',
};

/** Exact net top height at lateral coordinate x (subtle catenary sag from posts to center). */
export function getNetHeightAtX(x: number): number {
  const ratio = Math.min(1, Math.abs(x) / COURT.DOUBLES_HALF_WIDTH);
  return COURT.NET_HEIGHT_CENTER + (COURT.NET_HEIGHT_POST - COURT.NET_HEIGHT_CENTER) * ratio * ratio;
}

/** Exact net mesh bottom height at lateral coordinate x. */
export function getNetBottomAtX(x: number): number {
  return getNetHeightAtX(x) - COURT.NET_MESH_DEPTH;
}

/** Returns canonical coordinate for a named zone on either side of the court. */
export function getZoneCoordinate(zone: CourtZone, side: AthleteSide): Vec3 {
  const src = side === 'player' ? PLAYER_SIX_POINT_COORDS[zone] : OPPONENT_SIX_POINT_COORDS[zone];
  return { x: src.x, y: src.y, z: src.z };
}

/** Returns a bounding box for a given zone on either half of the singles court. */
export function getZoneBounds(zone: CourtZone, side: AthleteSide): CourtBox {
  const w = COURT.SINGLES_HALF_WIDTH;
  const nearZ = (a: number, b: number): [number, number] =>
    side === 'player' ? [a, b] : [-b, -a];

  switch (zone) {
    case 'front_left': {
      const [minZ, maxZ] = nearZ(0.2, 2.25);
      return { minX: -w, maxX: 0, minZ, maxZ };
    }
    case 'front_right': {
      const [minZ, maxZ] = nearZ(0.2, 2.25);
      return { minX: 0, maxX: w, minZ, maxZ };
    }
    case 'mid_left': {
      const [minZ, maxZ] = nearZ(2.25, 4.55);
      return { minX: -w, maxX: 0, minZ, maxZ };
    }
    case 'mid_right': {
      const [minZ, maxZ] = nearZ(2.25, 4.55);
      return { minX: 0, maxX: w, minZ, maxZ };
    }
    case 'back_left': {
      const [minZ, maxZ] = nearZ(4.55, COURT.HALF_LENGTH);
      return { minX: -w, maxX: 0, minZ, maxZ };
    }
    case 'back_right': {
      const [minZ, maxZ] = nearZ(4.55, COURT.HALF_LENGTH);
      return { minX: 0, maxX: w, minZ, maxZ };
    }
    case 'center':
    default: {
      const [minZ, maxZ] = nearZ(2.35, 4.35);
      return { minX: -1.0, maxX: 1.0, minZ, maxZ };
    }
  }
}

/** Classifies an (x, z) floor point into one of the 7 zones (6-point star + center). */
export function classifyCourtZone(x: number, z: number): CourtZone {
  const absZ = Math.abs(z);
  if (absZ >= 2.35 && absZ <= 4.35 && Math.abs(x) <= 0.85) {
    return 'center';
  }
  const isLeft = x < 0;
  if (absZ < 2.28) {
    return isLeft ? 'front_left' : 'front_right';
  }
  if (absZ > 4.5) {
    return isLeft ? 'back_left' : 'back_right';
  }
  return isLeft ? 'mid_left' : 'mid_right';
}

/** Checks if a floor point lies inside a CourtBox (with optional tolerance margin in meters). */
export function isPointInBox(point: CourtPoint, box: CourtBox, marginM = 0): boolean {
  return (
    point.x >= box.minX - marginM &&
    point.x <= box.maxX + marginM &&
    point.z >= box.minZ - marginM &&
    point.z <= box.maxZ + marginM
  );
}

/** Returns BWF serve side based on server's current score (even => right, odd => left). */
export function getServeSideForScore(serverScore: number): ServeSide {
  return serverScore % 2 === 0 ? 'right_even' : 'left_odd';
}

/**
 * Returns the valid BWF singles/doubles service receiver box bounds.
 * Official BWF Law 11 (Singles):
 * - Even server score -> server's RIGHT court to receiver's RIGHT court.
 * - Odd server score  -> server's LEFT court to receiver's LEFT court.
 */
export function getServiceBoxBounds(
  receiverSide: AthleteSide,
  serverScore: number,
  isDoubles = false
): CourtBox {
  const halfW = isDoubles ? COURT.DOUBLES_HALF_WIDTH : COURT.SINGLES_HALF_WIDTH;
  const maxDepth = isDoubles ? COURT.DOUBLES_LONG_SERVICE_Z : COURT.HALF_LENGTH;
  const isEven = serverScore % 2 === 0;

  if (receiverSide === 'opponent') {
    // Player serves from right (+X) on even -> opponent right (-X)
    return {
      minX: isEven ? -halfW : 0,
      maxX: isEven ? 0 : halfW,
      minZ: -maxDepth,
      maxZ: -COURT.SHORT_SERVICE_Z,
    };
  }
  // Opponent serves from right (-X) on even -> player right (+X)
  return {
    minX: isEven ? 0 : -halfW,
    maxX: isEven ? halfW : 0,
    minZ: COURT.SHORT_SERVICE_Z,
    maxZ: maxDepth,
  };
}

/** Returns canonical server standing position according to BWF even-right / odd-left rule. */
export function getServerStandingPosition(serverSide: AthleteSide, serverScore: number): Vec3 {
  const isEven = serverScore % 2 === 0;
  if (serverSide === 'player') {
    return { x: isEven ? 0.92 : -0.92, y: 0, z: 3.12 };
  }
  return { x: isEven ? -0.92 : 0.92, y: 0, z: -3.12 };
}

/** Returns canonical receiver standing position diagonally opposite the server. */
export function getReceiverStandingPosition(receiverSide: AthleteSide, serverScore: number): Vec3 {
  const isEven = serverScore % 2 === 0;
  if (receiverSide === 'player') {
    return { x: isEven ? 1.12 : -1.12, y: 0, z: 3.65 };
  }
  return { x: isEven ? -1.12 : 1.12, y: 0, z: -3.65 };
}

export type NearestLineName =
  | 'left_sideline'
  | 'right_sideline'
  | 'back_baseline'
  | 'short_service_line'
  | 'center_line'
  | 'net';

export const LINE_NAMES_ZH: Record<NearestLineName, string> = {
  left_sideline: '左侧单打边线',
  right_sideline: '右侧单打边线',
  back_baseline: '后场底线',
  short_service_line: '前发球线',
  center_line: '中线',
  net: '球网',
};

export interface LineCallResult {
  /** True if any part of the shuttle cork base touches or falls within the valid area */
  isIn: boolean;
  /** Signed margin in meters: positive = inside boundary, negative = outside boundary */
  marginMeters: number;
  /** Margin in millimeters rounded for Hawk-Eye display */
  marginMm: number;
  /** Which boundary line was closest to the landing point */
  nearestLine: NearestLineName;
  /** Localized Chinese line name for Hawk-Eye UI */
  lineNameZh: string;
  /** True if landing was within 20cm of a boundary — eligible for Hawk-Eye close-call */
  isCloseCall: boolean;
  /** Which court half the shuttle landed on */
  landedSide: AthleteSide;
  /** Exact court line coordinate on the relevant axis */
  linePosition: number;
}

export interface LineCallOptions {
  /** Expected target side (the receiver's court half) */
  expectedSide: AthleteSide;
  /** Whether this landing is checked against the diagonal service box */
  isServe?: boolean;
  /** Server's score (needed when isServe = true) */
  serverScore?: number;
  /** Doubles boundaries instead of singles (default false = singles) */
  isDoubles?: boolean;
}

/**
 * Exact BWF Line Call Helper with shuttle cork radius (0.014m) for Hawk-Eye accuracy.
 * Per BWF Law 1.3 & 13, any cork contact with the outer edge of the line is IN.
 */
export function checkLineCall(x: number, z: number, options: LineCallOptions): LineCallResult {
  const corkR = COURT.SHUTTLE_CORK_RADIUS;
  const landedSide: AthleteSide = z >= 0 ? 'player' : 'opponent';

  if (landedSide !== options.expectedSide) {
    const netMargin = -Math.abs(z);
    return {
      isIn: false,
      marginMeters: netMargin,
      marginMm: Math.round(netMargin * 1000),
      nearestLine: 'net',
      lineNameZh: LINE_NAMES_ZH.net,
      isCloseCall: false,
      landedSide,
      linePosition: 0,
    };
  }

  let bounds: CourtBox;
  let hasCenterLine = false;
  let hasShortServiceLine = false;

  if (options.isServe) {
    bounds = getServiceBoxBounds(
      options.expectedSide,
      options.serverScore ?? 0,
      options.isDoubles ?? false
    );
    hasCenterLine = true;
    hasShortServiceLine = true;
  } else {
    const halfW = options.isDoubles ? COURT.DOUBLES_HALF_WIDTH : COURT.SINGLES_HALF_WIDTH;
    bounds =
      options.expectedSide === 'opponent'
        ? { minX: -halfW, maxX: halfW, minZ: -COURT.HALF_LENGTH, maxZ: 0 }
        : { minX: -halfW, maxX: halfW, minZ: 0, maxZ: COURT.HALF_LENGTH };
  }

  const dMinX = x - bounds.minX + corkR;
  const dMaxX = bounds.maxX - x + corkR;
  const dMinZ = z - bounds.minZ + corkR;
  const dMaxZ = bounds.maxZ - z + corkR;

  const candidates: Array<{ dist: number; line: NearestLineName; pos: number }> = [
    {
      dist: dMinX,
      line: hasCenterLine && bounds.minX === 0 ? 'center_line' : 'left_sideline',
      pos: bounds.minX,
    },
    {
      dist: dMaxX,
      line: hasCenterLine && bounds.maxX === 0 ? 'center_line' : 'right_sideline',
      pos: bounds.maxX,
    },
    {
      dist: dMinZ,
      line:
        options.expectedSide === 'opponent'
          ? 'back_baseline'
          : hasShortServiceLine
            ? 'short_service_line'
            : 'net',
      pos: bounds.minZ,
    },
    {
      dist: dMaxZ,
      line:
        options.expectedSide === 'player'
          ? 'back_baseline'
          : hasShortServiceLine
            ? 'short_service_line'
            : 'net',
      pos: bounds.maxZ,
    },
  ];

  candidates.sort((a, b) => a.dist - b.dist);
  const tightest = candidates[0];
  const isIn = tightest.dist >= 0;
  const isCloseCall = tightest.line !== 'net' && Math.abs(tightest.dist) <= 0.22;

  return {
    isIn,
    marginMeters: tightest.dist,
    marginMm: Math.round(tightest.dist * 1000),
    nearestLine: tightest.line,
    lineNameZh: LINE_NAMES_ZH[tightest.line],
    isCloseCall,
    landedSide,
    linePosition: tightest.pos,
  };
}

/** Clamps an athlete position to their legal half of the court + arena apron (cannot cross net). */
export function clampAthletePosition(x: number, z: number, side: AthleteSide): Vec3 {
  const clampedX = Math.max(-COURT.ARENA_MAX_X, Math.min(COURT.ARENA_MAX_X, x));
  const netBuffer = 0.42;
  const clampedZ =
    side === 'player'
      ? Math.max(netBuffer, Math.min(COURT.ARENA_MAX_Z, z))
      : Math.max(-COURT.ARENA_MAX_Z, Math.min(-netBuffer, z));
  return { x: clampedX, y: 0, z: clampedZ };
}
