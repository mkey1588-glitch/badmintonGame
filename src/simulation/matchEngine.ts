/**
 * BWF Official Singles Match Rules Engine & Hawk-Eye Line Call Builder
 *
 * Enforces authentic BWF Rally-Point Scoring (5 / 11 / 21 points),
 * deuce win-by-2 with official setting cap, even-right / odd-left service box rules,
 * rally statistics, and millimeter-accurate Hawk-Eye data capture.
 */

import type {
  AIDifficulty,
  AthleteSide,
  CourtPoint,
  HawkEyeData,
  MatchPointTarget,
  MatchScoreState,
  RallyPointSummary,
  ShotType,
  Vec3,
} from '../types/game';
import {
  COURT,
  type LineCallResult,
  checkLineCall,
  getServeSideForScore,
} from './courtConstants';

const SHOT_NAME_ZH: Record<ShotType, string> = {
  clear: '高远球',
  drop: '吊球',
  smash: '重杀',
  drive: '平抽',
  net_spin: '网前搓球',
  lift: '挑球',
  net_kill: '网前扑杀',
  serve_short: '网前发球',
  serve_high: '高远发球',
};

export interface PointResolutionResult {
  winner: AthleteSide;
  reasonZh: string;
  summary: RallyPointSummary;
  hawkEye: HawkEyeData | null;
  matchFinished: boolean;
  isCloseCall: boolean;
}

export class MatchEngine {
  private state: MatchScoreState;
  private rallyPeakSpeedKmh = 0;
  private lastShotType: ShotType | null = null;
  private hawkEyeCounter = 0;

  constructor(
    difficulty: AIDifficulty = 'novice',
    pointsToWin: MatchPointTarget = 11,
    opponentId = 'tier_1_novice'
  ) {
    this.state = this.createInitialState(difficulty, pointsToWin, opponentId);
  }

  private createInitialState(
    difficulty: AIDifficulty,
    pointsToWin: MatchPointTarget,
    opponentId: string
  ): MatchScoreState {
    return {
      playerPoints: 0,
      opponentPoints: 0,
      playerGames: 0,
      opponentGames: 0,
      pointsToWin,
      server: 'player',
      serveSide: 'right_even',
      rallyCount: 0,
      longestRally: 0,
      isServing: true,
      isDeuce: false,
      isMatchPoint: false,
      winner: null,
      opponentId,
      difficulty,
      lastPointReasonZh: '比赛开始！偶数分从右侧发球区发球。',
      playerWinners: 0,
      playerUnforcedErrors: 0,
      peakSmashKmh: 0,
      pointHistory: [],
    };
  }

  public startNewMatch(
    difficulty: AIDifficulty,
    pointsToWin: MatchPointTarget,
    opponentId: string,
    initialServer: AthleteSide = 'player'
  ): MatchScoreState {
    this.state = this.createInitialState(difficulty, pointsToWin, opponentId);
    this.state.server = initialServer;
    this.state.serveSide = 'right_even';
    this.state.isServing = true;
    this.rallyPeakSpeedKmh = 0;
    this.lastShotType = null;
    return this.getSnapshot();
  }

  public getState(): MatchScoreState {
    return this.state;
  }

  public getSnapshot(): MatchScoreState {
    return {
      ...this.state,
      pointHistory: this.state.pointHistory.map((p) => ({
        ...p,
        scoreAfter: [...p.scoreAfter] as [number, number],
      })),
    };
  }

  public getServerScore(): number {
    return this.state.server === 'player'
      ? this.state.playerPoints
      : this.state.opponentPoints;
  }

  /** Called when a serve is struck so the rally becomes live. */
  public onServeLaunched(shotType: ShotType, speedKmh: number): void {
    this.state.isServing = false;
    this.state.rallyCount = 1;
    this.lastShotType = shotType;
    this.rallyPeakSpeedKmh = speedKmh;
  }

  /** Called on every legal rally stroke after the serve. */
  public onRallyStroke(hitter: AthleteSide, shotType: ShotType, speedKmh: number): void {
    this.state.rallyCount += 1;
    if (this.state.rallyCount > this.state.longestRally) {
      this.state.longestRally = this.state.rallyCount;
    }
    this.lastShotType = shotType;
    if (speedKmh > this.rallyPeakSpeedKmh) {
      this.rallyPeakSpeedKmh = speedKmh;
    }
    if (hitter === 'player' && (shotType === 'smash' || shotType === 'net_kill')) {
      this.state.peakSmashKmh = Math.max(this.state.peakSmashKmh, Math.round(speedKmh));
    }
  }

  /**
   * Resolves a floor landing event using exact BWF singles + serve box line rules.
   */
  public resolveFloorLanding(
    landing: CourtPoint,
    lastHitBy: AthleteSide,
    hitNetFault: boolean,
    wasServeShot: boolean,
    shuttleTrail: Vec3[]
  ): PointResolutionResult {
    const expectedSide: AthleteSide = lastHitBy === 'player' ? 'opponent' : 'player';
    const lineCall = checkLineCall(landing.x, landing.z, {
      expectedSide,
      isServe: wasServeShot,
      serverScore: this.getServerScore(),
      isDoubles: false,
    });

    let winner: AthleteSide;
    let reasonZh: string;
    let isWinnerShot = false;
    let isPlayerError = false;

    if (hitNetFault) {
      winner = expectedSide;
      reasonZh = lastHitBy === 'player' ? '下网失误' : '对手回球挂网';
      isPlayerError = lastHitBy === 'player';
    } else if (!lineCall.isIn) {
      winner = expectedSide;
      const outCm = (Math.abs(lineCall.marginMm) / 10).toFixed(1);
      if (wasServeShot) {
        if (lineCall.nearestLine === 'short_service_line') {
          reasonZh = lastHitBy === 'player' ? '发球未过前发球线' : '对手发球短球失误';
        } else if (lineCall.nearestLine === 'center_line') {
          reasonZh = lastHitBy === 'player' ? '发球偏离对角发球区' : '对手发球偏区失误';
        } else {
          reasonZh =
            lastHitBy === 'player'
              ? `发球出界（${lineCall.lineNameZh}外 ${outCm} cm）`
              : `对手发球出界（${outCm} cm）`;
        }
      } else if (lineCall.nearestLine === 'net') {
        reasonZh = lastHitBy === 'player' ? '回球未过网' : '对手回球未过网';
      } else {
        reasonZh =
          lastHitBy === 'player'
            ? `${lineCall.lineNameZh}出界（${outCm} cm）`
            : `对手${lineCall.lineNameZh}出界（${outCm} cm）`;
      }
      isPlayerError = lastHitBy === 'player';
    } else {
      // Legal IN landing! Hitter wins the rally.
      winner = lastHitBy;
      const shotLabel = this.lastShotType ? SHOT_NAME_ZH[this.lastShotType] : '进攻';
      if (lastHitBy === 'player') {
        isWinnerShot = true;
        reasonZh =
          this.lastShotType === 'smash' && this.rallyPeakSpeedKmh >= 240
            ? `暴力${shotLabel}制胜（${Math.round(this.rallyPeakSpeedKmh)} km/h）！`
            : lineCall.isCloseCall
              ? `极限压线${shotLabel}得分！`
              : `${shotLabel}直接得分！`;
      } else {
        reasonZh = `对手${shotLabel}落地得分`;
      }
    }

    const hawkEye =
      !hitNetFault && lineCall.nearestLine !== 'net'
        ? this.buildHawkEyeData(landing, lineCall, shuttleTrail)
        : null;

    return this.commitPoint(winner, reasonZh, isWinnerShot, isPlayerError, hawkEye, lineCall.isCloseCall);
  }

  /** Resolves an immediate non-landing fault (e.g., missed serve or net fault). */
  public resolveFault(
    faultingSide: AthleteSide,
    reasonZh: string
  ): PointResolutionResult {
    const winner: AthleteSide = faultingSide === 'player' ? 'opponent' : 'player';
    return this.commitPoint(winner, reasonZh, false, faultingSide === 'player', null, false);
  }

  private commitPoint(
    winner: AthleteSide,
    reasonZh: string,
    isPlayerWinnerShot: boolean,
    isPlayerUnforcedError: boolean,
    hawkEye: HawkEyeData | null,
    isCloseCall: boolean
  ): PointResolutionResult {
    if (winner === 'player') {
      this.state.playerPoints += 1;
      if (isPlayerWinnerShot) this.state.playerWinners += 1;
    } else {
      this.state.opponentPoints += 1;
      if (isPlayerUnforcedError) this.state.playerUnforcedErrors += 1;
    }

    const p = this.state.playerPoints;
    const o = this.state.opponentPoints;
    const target = this.state.pointsToWin;
    const maxCap = target === 21 ? 30 : target === 11 ? 15 : 9;

    const playerWon = (p >= target && p - o >= 2) || p >= maxCap;
    const oppWon = (o >= target && o - p >= 2) || o >= maxCap;

    if (playerWon) {
      this.state.winner = 'player';
      this.state.playerGames += 1;
    } else if (oppWon) {
      this.state.winner = 'opponent';
      this.state.opponentGames += 1;
    }

    // Update deuce & match point flags
    this.state.isDeuce = !this.state.winner && p >= target - 1 && o >= target - 1 && p === o;
    const playerOneAway = p >= target - 1 && (p >= maxCap - 1 || p - o >= 1);
    const oppOneAway = o >= target - 1 && (o >= maxCap - 1 || o - p >= 1);
    this.state.isMatchPoint = !this.state.winner && (playerOneAway || oppOneAway);

    // Next server = winner of this rally; service box based on server's new score
    this.state.server = winner;
    const nextServerScore = winner === 'player' ? p : o;
    this.state.serveSide = getServeSideForScore(nextServerScore);
    this.state.isServing = !this.state.winner;
    this.state.lastPointReasonZh = reasonZh;

    const summary: RallyPointSummary = {
      pointNumber: this.state.pointHistory.length + 1,
      winner,
      reasonZh,
      winningShot: this.lastShotType,
      rallyLength: Math.max(1, this.state.rallyCount),
      peakSpeedKmh: Math.round(this.rallyPeakSpeedKmh),
      scoreAfter: [p, o],
    };
    this.state.pointHistory.push(summary);

    // Reset per-rally counters for upcoming rally
    this.state.rallyCount = 0;
    this.rallyPeakSpeedKmh = 0;
    this.lastShotType = null;

    return {
      winner,
      reasonZh,
      summary,
      hawkEye,
      matchFinished: this.state.winner !== null,
      isCloseCall,
    };
  }

  public buildHawkEyeData(
    landing: CourtPoint,
    lineCall: LineCallResult,
    shuttleTrail: Vec3[]
  ): HawkEyeData {
    this.hawkEyeCounter += 1;
    const trimmedPath = shuttleTrail.slice(-24).map((pt) => ({ ...pt }));
    if (trimmedPath.length === 0) {
      trimmedPath.push({ x: landing.x, y: 1.5, z: landing.z * 0.5 });
    }
    trimmedPath.push({ x: landing.x, y: COURT.SHUTTLE_CORK_RADIUS, z: landing.z });

    return {
      id: `hawkeye_${Date.now()}_${this.hawkEyeCounter}`,
      call: lineCall.isIn ? 'IN' : 'OUT',
      marginMm: lineCall.marginMm,
      lineNameZh: lineCall.lineNameZh,
      impactPoint: { x: landing.x, z: landing.z },
      corkRadiusM: COURT.SHUTTLE_CORK_RADIUS,
      shuttlePath: trimmedPath,
      isSingles: true,
      timestampMs: Date.now(),
    };
  }
}
