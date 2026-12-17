/**
 * Unified Real-Time Simulation Controller — 羽神学院 3D (ShuttleMaster 3D)
 *
 * Orchestrates all 7 game modes at deterministic/sub-stepped physics accuracy:
 *   - menu / academy : Live pro-level exhibition rally playing in the background
 *   - grip_lab       : Interactive 3D grip preview + Quick-Draw Grip Switching challenge
 *   - swing_lab      : Slow-mo 5-stage kinetic chain Ghost Demo + Ball-Machine shot drill
 *   - footwork_lab   : 6-point star (米字六点) & Split-Step (启动步) wave drills
 *   - tactics_lab    : 5 playable tactical scenarios with dynamic open-court heat zones
 *   - match          : Full BWF 5/11/21-point singles match with serve box rules & Hawk-Eye
 *
 * Completely decoupled from Three.js & React: emits SimulationFrameState snapshots
 * and discrete event callbacks (sound, evaluation, score, drill, tactical step, Hawk-Eye).
 */

import {
  GRIP_QUICK_DRAW_PROMPTS,
  diagnoseShot,
  getFootworkDrill,
  getFootworkDrillByLessonId,
  getLessonById,
  getOpponentByDifficulty,
  getTacticalMission,
  getTacticalMissionByCode,
} from '../curriculum';
import type {
  AIDifficulty,
  AssistSettings,
  AthleteSide,
  BiomechanicsJointId,
  CoachTip,
  CourtMarker,
  CourtPoint,
  CourtZone,
  DrillProgressState,
  FootworkDrillSpec,
  GameMode,
  GripQuickDrawPrompt,
  GripType,
  HawkEyeData,
  HitTimingHudState,
  InputCommand,
  LessonSpec,
  MatchPointTarget,
  MatchScoreState,
  OpponentProfile,
  RallyPointSummary,
  ShotEvaluation,
  ShotType,
  SimulationFrameState,
  SoundEvent,
  SoundEventType,
  TacticalMission,
  TacticalZoneOverlay,
  Vec3,
} from '../types/game';
import {
  AIOpponentController,
  buildCoachFeedShot,
} from './aiOpponent';
import {
  BASE_POSITION,
  COURT,
  ZONE_LABELS_ZH,
  checkLineCall,
  classifyCourtZone,
  getReceiverStandingPosition,
  getServeSideForScore,
  getServerStandingPosition,
  getServiceBoxBounds,
  getZoneBounds,
  getZoneCoordinate,
  isPointInBox,
} from './courtConstants';
import { AthleteFootworkController } from './footworkController';
import { MatchEngine } from './matchEngine';
import {
  evaluateAndSolvePlayerShot,
  inferExpectedGrip,
  recommendShotForPosition,
  resolveShotTarget,
  solveShotVelocity,
} from './shotSolver';
import {
  type InterceptionCandidate,
  type ShuttleSimBody,
  createShuttleBody,
  findOptimalInterceptionPoint,
  launchShuttle,
  placeShuttleResting,
  stepShuttlePhysics,
  toShuttleFrameState,
} from './shuttlePhysics';

export interface SimulationCallbacks {
  onSoundEvent?: (event: SoundEvent) => void;
  onShotEvaluated?: (evaluation: ShotEvaluation) => void;
  onPointScored?: (summary: RallyPointSummary, score: MatchScoreState) => void;
  onDrillCompleted?: (progress: DrillProgressState) => void;
  onTacticalStep?: (
    stepIndex: number,
    totalSteps: number,
    hintZh: string,
    completed: boolean
  ) => void;
  onHawkEyeReady?: (data: HawkEyeData) => void;
  onCoachTip?: (tip: CoachTip) => void;
}

/** Optional external curriculum providers (bound automatically when src/curriculum/ is wired). */
export interface CurriculumDataProvider {
  getLessonById?: (lessonId: string) => LessonSpec | undefined;
  getFootworkDrillById?: (drillId: string) => FootworkDrillSpec | undefined;
  getTacticalMissionById?: (missionId: string) => TacticalMission | undefined;
  getOpponentByDifficulty?: (difficulty: AIDifficulty) => OpponentProfile | undefined;
  getGripQuickDrawPrompts?: () => GripQuickDrawPrompt[];
  diagnoseShot?: (evaluation: ShotEvaluation) => {
    feedbackZh: string;
    correctionZh: string;
    tip?: Omit<CoachTip, 'id' | 'timestampMs'>;
  };
}

const DEFAULT_ASSIST: AssistSettings = {
  assistLevel: 'standard',
  autoFootworkInDrills: false,
  showTrajectoryArc: true,
  showLandingRing: true,
  showTimingIndicator: true,
  showKineticChainVectors: true,
  autoGripAssist: false,
};

const EMPTY_INPUT: InputCommand = {
  moveX: 0,
  moveZ: 0,
  splitStepPressed: false,
  shotTrigger: null,
  aimDirection: { x: 0, z: 0 },
  gripSelect: null,
  serveTrigger: null,
};

const BUILTIN_QUICK_DRAW_PROMPTS: GripQuickDrawPrompt[] = [
  {
    id: 'qd_1',
    incomingZone: 'back_right',
    incomingShot: 'clear',
    requiredGrip: 'forehand',
    windowSec: 2.2,
    promptZh: '正手后场高球来袭！切换【正手通用握拍】',
    tipZh: '按 Q 键：虎口对准斜棱，掌心留空。',
  },
  {
    id: 'qd_2',
    incomingZone: 'mid_left',
    incomingShot: 'drive',
    requiredGrip: 'backhand',
    windowSec: 2.0,
    promptZh: '反手平抽快球！立刻切换【反手拇指握拍】',
    tipZh: '按 E 键：拇指第一指节顶住宽面发力。',
  },
  {
    id: 'qd_3',
    incomingZone: 'front_right',
    incomingShot: 'drop',
    requiredGrip: 'panhandle',
    windowSec: 1.9,
    promptZh: '对手放出偏高网前球！切换【网前钳式扑球握拍】',
    tipZh: '按 R 键：拍面正对球网，短握快速抢扑。',
  },
  {
    id: 'qd_4',
    incomingZone: 'back_left',
    incomingShot: 'clear',
    requiredGrip: 'backhand',
    windowSec: 2.0,
    promptZh: '深反手底线高远！切换【反手/斜拍面过渡握拍】',
    tipZh: '按 E 键：拇指顶棱借力转身回击。',
  },
  {
    id: 'qd_5',
    incomingZone: 'mid_right',
    incomingShot: 'lift',
    requiredGrip: 'forehand',
    windowSec: 1.7,
    promptZh: '半场机会高球！切回【正手通用握拍】准备重杀',
    tipZh: '按 Q 键：放松握拍，击球瞬间屈指锁腕鞭打。',
  },
  {
    id: 'qd_6',
    incomingZone: 'front_left',
    incomingShot: 'drop',
    requiredGrip: 'backhand',
    windowSec: 1.7,
    promptZh: '反手网前小球！切换【反手拇指握拍】细腻搓放',
    tipZh: '按 E 键：展腕轻搓球托，贴网翻滚。',
  },
  {
    id: 'qd_7',
    incomingZone: 'front_right',
    incomingShot: 'net_spin',
    requiredGrip: 'panhandle',
    windowSec: 1.6,
    promptZh: '抢网扑杀良机！瞬切【钳式握拍】封网',
    tipZh: '按 R 键：高点迎前，短促下压。',
  },
  {
    id: 'qd_8',
    incomingZone: 'back_right',
    incomingShot: 'clear',
    requiredGrip: 'forehand',
    windowSec: 1.6,
    promptZh: '最后一拍正手底线压制！切回【正手通用握拍】',
    tipZh: '按 Q 键：保持完整动力链收官！',
  },
];

const BUILTIN_FOOTWORK_DRILL: FootworkDrillSpec = {
  id: 'footwork_six_point_default',
  lessonId: 'footwork_six_point',
  nameZh: '米字六点步法与启动步综合训练',
  descriptionZh: '围绕中心回位点，完成启动步微跳、六点跑动击球与快速回中。',
  patternType: 'six_point_star',
  baseTempoSec: 2.6,
  totalReps: 8,
  requireSplitStep: true,
  requireBaseRecovery: true,
  steps: [
    {
      stepIndex: 0,
      targetZone: 'front_right',
      targetPoint: { x: 1.92, z: 1.12 },
      techniqueZh: '正手上网弓箭步',
      footworkCueZh: '启动步后垫步蹬跨，右脚脚跟先着地制动，膝盖不超脚尖！',
      splitStepOffsetSec: 0.25,
      tempoSec: 2.6,
      expectedShot: 'net_spin',
    },
    {
      stepIndex: 1,
      targetZone: 'back_right',
      targetPoint: { x: 2.02, z: 5.88 },
      techniqueZh: '后场正手并步后退',
      footworkCueZh: '侧身转体并步后退，右脚蹬地转髋，最高点鞭打高远球！',
      splitStepOffsetSec: 0.25,
      tempoSec: 2.6,
      expectedShot: 'clear',
    },
    {
      stepIndex: 2,
      targetZone: 'front_left',
      targetPoint: { x: -1.92, z: 1.12 },
      techniqueZh: '反手上网交叉步',
      footworkCueZh: '左脚引步、右脚跨出大弓箭步，切反手握拍轻放网前！',
      splitStepOffsetSec: 0.25,
      tempoSec: 2.5,
      expectedShot: 'lift',
    },
    {
      stepIndex: 3,
      targetZone: 'back_left',
      targetPoint: { x: -2.02, z: 5.88 },
      techniqueZh: '头顶区后退过渡步法',
      footworkCueZh: '快速并步退至左后场，抢高点压直线或斜线后立刻回中！',
      splitStepOffsetSec: 0.25,
      tempoSec: 2.5,
      expectedShot: 'clear',
    },
    {
      stepIndex: 4,
      targetZone: 'mid_right',
      targetPoint: { x: 2.18, z: 3.35 },
      techniqueZh: '右侧接杀防守步法',
      footworkCueZh: '重心下沉，小垫步加右侧大跨步迎球平抽反击！',
      splitStepOffsetSec: 0.22,
      tempoSec: 2.3,
      expectedShot: 'drive',
    },
    {
      stepIndex: 5,
      targetZone: 'mid_left',
      targetPoint: { x: -2.18, z: 3.35 },
      techniqueZh: '左侧反手接杀步法',
      footworkCueZh: '启动步后向左跨步护体，拇指顶宽面迅速挡网或抽直线！',
      splitStepOffsetSec: 0.22,
      tempoSec: 2.3,
      expectedShot: 'drive',
    },
  ],
};

function buildDefaultTacticalMission(code: TacticalMission['code'] = 'clear_drop_smash'): TacticalMission {
  const oppBackRight = getZoneBounds('back_right', 'opponent');
  const oppBackLeft = getZoneBounds('back_left', 'opponent');
  const oppFrontLeft = getZoneBounds('front_left', 'opponent');
  const oppFrontRight = getZoneBounds('front_right', 'opponent');
  const oppMidRight = getZoneBounds('mid_right', 'opponent');
  const oppMidLeft = getZoneBounds('mid_left', 'opponent');

  if (code === 'net_dominance') {
    return {
      id: 'tactics_net_dominance',
      order: 2,
      code: 'net_dominance',
      titleZh: '控制网前·抢网下压',
      subtitleZh: '贴网搓球迫使对手挑后场，随即连续下压重杀得分',
      difficulty: 2,
      briefingZh: '先以高质量网前搓球迫使对手低点挑高，再顺势后撤起跳重杀终结。',
      tacticalPrincipleZh: '得网前者得天下：高质量网前小球逼出对手被动高球。',
      steps: [
        {
          stepIndex: 0,
          titleZh: '贴网搓放施压',
          instructionZh: '使用网前搓球(L/吊搓)紧贴球网，迫使对手低点挑球',
          expectedShots: ['net_spin', 'drop'],
          targetZones: ['front_left', 'front_right'],
          hintZh: '轻按 L / Shift+左键 放出贴网小球！',
        },
        {
          stepIndex: 1,
          titleZh: '抢高点下压重杀',
          instructionZh: '抓住对手挑起的半场高球，全力杀球或扑杀得分',
          expectedShots: ['smash', 'net_kill', 'drop'],
          targetZones: ['mid_left', 'mid_right', 'back_left', 'back_right'],
          hintZh: '球已挑高！迅速用 K / 右键 重杀空当！',
        },
      ],
      initialFeed: {
        shotType: 'drop',
        targetPoint: { x: 1.2, z: 1.25 },
        opponentStart: { x: 0, z: -2.6 },
        playerStart: { x: 0.6, z: 2.2 },
      },
      opponentStyle: 'net_fighter',
      aiDifficulty: 'provincial',
      targetCompletions: 2,
      overlays: [
        {
          id: 'ov_net_1',
          kind: 'target_open',
          zone: 'front_right',
          box: oppFrontRight,
          color: '#10b981',
          opacity: 0.36,
          labelZh: '第1拍：贴网搓放区',
          active: true,
        },
        {
          id: 'ov_net_2',
          kind: 'pressure_corridor',
          zone: 'mid_left',
          box: oppMidLeft,
          color: '#f59e0b',
          opacity: 0.34,
          labelZh: '第2拍：下压杀球空当',
          active: false,
        },
      ],
      postInsightZh: '网前搓球高度贴网，迫使对手只能由下向上挑球，从而牢牢掌控主动进攻权！',
      starThresholds: { oneStar: 55, twoStar: 75, threeStar: 90 },
    };
  }

  if (code === 'backhand_pressure') {
    return {
      id: 'tactics_backhand_pressure',
      order: 4,
      code: 'backhand_pressure',
      titleZh: '压制反手底线弱点',
      subtitleZh: '连续高远压制对手反手底角，逼出被动过渡球截杀',
      difficulty: 3,
      briefingZh: '右手持拍对手的反手底角在球场右侧(+X)后场。连续压制该区域，待对手回出短球后重杀空当！',
      tacticalPrincipleZh: '攻其软肋：反复压迫反手底线制造回球不到位，趁机突击对角空当。',
      steps: [
        {
          stepIndex: 0,
          titleZh: '高远球压反手底角',
          instructionZh: '瞄准对手右后场(+X 反手底角)打出深高远球',
          expectedShots: ['clear', 'lift', 'drive'],
          targetZones: ['back_right'],
          targetBox: oppBackRight,
          hintZh: '瞄准对手右后场底角，按 J / 左键 压制其反手！',
        },
        {
          stepIndex: 1,
          titleZh: '抓住被动过渡球重杀',
          instructionZh: '对手反手受迫回球偏浅，立刻重杀其左侧大空当',
          expectedShots: ['smash', 'drop', 'net_kill'],
          targetZones: ['mid_left', 'front_left', 'back_left'],
          hintZh: '对手回球不到位！按 K / 右键 突击左场大空当！',
        },
      ],
      initialFeed: {
        shotType: 'clear',
        targetPoint: { x: 0.8, z: 4.8 },
        opponentStart: { x: -0.3, z: -3.2 },
        playerStart: { x: 0.3, z: 3.6 },
      },
      opponentStyle: 'weak_backhand',
      aiDifficulty: 'provincial',
      targetCompletions: 2,
      overlays: [
        {
          id: 'ov_bh_1',
          kind: 'opponent_weakness',
          zone: 'back_right',
          box: oppBackRight,
          color: '#f43f5e',
          opacity: 0.38,
          labelZh: '对手反手弱点区',
          active: true,
        },
        {
          id: 'ov_bh_2',
          kind: 'target_open',
          zone: 'mid_left',
          box: oppMidLeft,
          color: '#10b981',
          opacity: 0.36,
          labelZh: '绝杀空当区',
          active: false,
        },
      ],
      postInsightZh: '持续压制反手底线能极大消耗对手体力并降低回球质量，是单打最稳定的破局战术！',
      starThresholds: { oneStar: 55, twoStar: 75, threeStar: 90 },
    };
  }

  if (code === 'defensive_counter') {
    return {
      id: 'tactics_defensive_counter',
      order: 5,
      code: 'defensive_counter',
      titleZh: '接杀防守反击',
      subtitleZh: '顶住对手重杀，分边挡网或平抽斜线转守为攻',
      difficulty: 4,
      briefingZh: '面对对手连续重杀，保持重心下沉，利用平抽/挡网化解攻势并反击大对角！',
      tacticalPrincipleZh: '以柔克刚，以快制快：接杀挡网化力或平抽摆脱，打乱对手连贯进攻节奏。',
      steps: [
        {
          stepIndex: 0,
          titleZh: '稳健接杀挡网/平抽',
          instructionZh: '接住对手重杀，以平抽或挡网回至对手前中场',
          expectedShots: ['drive', 'drop', 'net_spin', 'lift'],
          targetZones: ['front_left', 'front_right', 'mid_left', 'mid_right'],
          hintZh: '盯紧杀球落点！用平抽(J)或轻挡网前(L)卸力分边！',
        },
        {
          stepIndex: 1,
          titleZh: '反客为主打穿防线',
          instructionZh: '趁对手重心前移，平抽或挑压对手后场空当完成反击',
          expectedShots: ['clear', 'drive', 'smash', 'lift'],
          targetZones: ['back_left', 'back_right', 'mid_left', 'mid_right'],
          hintZh: '对手已失位！快速平抽或重杀完成防守反击！',
        },
      ],
      initialFeed: {
        shotType: 'smash',
        targetPoint: { x: 0.7, z: 3.6 },
        opponentStart: { x: 0.2, z: -4.2 },
        playerStart: { x: 0, z: 3.55 },
      },
      opponentStyle: 'heavy_smasher',
      aiDifficulty: 'national',
      targetCompletions: 2,
      overlays: [
        {
          id: 'ov_def_1',
          kind: 'target_open',
          zone: 'front_left',
          box: oppFrontLeft,
          color: '#38bdf8',
          opacity: 0.36,
          labelZh: '接杀分边挡网区',
          active: true,
        },
        {
          id: 'ov_def_2',
          kind: 'target_open',
          zone: 'back_right',
          box: oppBackRight,
          color: '#f59e0b',
          opacity: 0.36,
          labelZh: '反击致胜区',
          active: false,
        },
      ],
      postInsightZh: '成功的接杀挡网能让杀球手被迫从后场狂奔上网，瞬间扭转攻防态势！',
      starThresholds: { oneStar: 55, twoStar: 75, threeStar: 90 },
    };
  }

  if (code === 'four_corner_reverse') {
    return {
      id: 'tactics_four_corner_reverse',
      order: 3,
      code: 'four_corner_reverse',
      titleZh: '四角拉锯与打回头',
      subtitleZh: '大对角连续调动对手重心后，反方向突击打回头',
      difficulty: 3,
      briefingZh: '依次调动对手左后场→右网前→左后场，利用大范围跑动迫使对手重心偏移并得分。',
      tacticalPrincipleZh: '空间拉扯：大对角线距离最长，连续调动后再打重复落点最易打穿重心。',
      steps: [
        {
          stepIndex: 0,
          titleZh: '压左后场底角',
          instructionZh: '高远球打向对手左后场',
          expectedShots: ['clear', 'lift'],
          targetZones: ['back_left'],
          targetBox: oppBackLeft,
          hintZh: '瞄准左后场，按 J / 左键 调动对手退防！',
        },
        {
          stepIndex: 1,
          titleZh: '大对角吊右网前',
          instructionZh: '斜线吊球打向对手右前场，拉出最大跑动距离',
          expectedShots: ['drop', 'net_spin'],
          targetZones: ['front_right'],
          targetBox: oppFrontRight,
          hintZh: '瞄准右网前，按 L / Shift+左键 放对角吊球！',
        },
        {
          stepIndex: 2,
          titleZh: '突击打回头终结',
          instructionZh: '趁对手回中瞬间，加速平推或重杀空当得分',
          expectedShots: ['smash', 'clear', 'drive', 'drop'],
          targetZones: ['back_left', 'back_right', 'mid_left', 'mid_right'],
          hintZh: '对手重心失衡！果断按 K / 右键 突击空当！',
        },
      ],
      initialFeed: {
        shotType: 'clear',
        targetPoint: { x: 0.6, z: 4.8 },
        opponentStart: { x: 0, z: -3.35 },
        playerStart: { x: 0, z: 3.55 },
      },
      opponentStyle: 'baseline_runner',
      aiDifficulty: 'provincial',
      targetCompletions: 2,
      overlays: [
        {
          id: 'ov_fc_1',
          kind: 'target_open',
          zone: 'back_left',
          box: oppBackLeft,
          color: '#10b981',
          opacity: 0.36,
          labelZh: '第1拍：左后场',
          active: true,
        },
        {
          id: 'ov_fc_2',
          kind: 'target_open',
          zone: 'front_right',
          box: oppFrontRight,
          color: '#38bdf8',
          opacity: 0.36,
          labelZh: '第2拍：右网前大对角',
          active: false,
        },
        {
          id: 'ov_fc_3',
          kind: 'pressure_corridor',
          zone: 'mid_left',
          box: oppMidLeft,
          color: '#f59e0b',
          opacity: 0.36,
          labelZh: '第3拍：突击空当',
          active: false,
        },
      ],
      postInsightZh: '四角拉吊结合重心欺骗，是世界羽联单打名将控制比赛节奏的王牌战术！',
      starThresholds: { oneStar: 55, twoStar: 75, threeStar: 90 },
    };
  }

  // Default: Mission 1 — Clear-Drop-Smash (拉吊突击)
  return {
    id: 'tactics_clear_drop_smash',
    order: 1,
    code: 'clear_drop_smash',
    titleZh: '经典拉吊突击',
    subtitleZh: '高远球压底线 → 吊网前调动 → 逼出半场球重杀终结',
    difficulty: 2,
    briefingZh: '单打最核心的三拍组合：先拉后场压制，再吊网前拉出空当，最后抓住半场挑球一拍重杀！',
    tacticalPrincipleZh: '前后拉扯创造进攻机会：只有先调动对手重心，重杀才最具杀伤力。',
    steps: [
      {
        stepIndex: 0,
        titleZh: '高远球压底线',
        instructionZh: '打出高质量高远球，将对手压退至底线附近',
        expectedShots: ['clear', 'lift'],
        targetZones: ['back_left', 'back_right'],
        hintZh: '第1拍：按 J / 左键 打出深高远球，压对手底线！',
      },
      {
        stepIndex: 1,
        titleZh: '吊球拉至网前',
        instructionZh: '趁对手身处后场，轻巧吊网前迫使其大步上网低点救球',
        expectedShots: ['drop', 'net_spin'],
        targetZones: ['front_left', 'front_right'],
        hintZh: '第2拍：按 L / Shift+左键 轻吊网前，调动对手重心！',
      },
      {
        stepIndex: 2,
        titleZh: '突击重杀终结',
        instructionZh: '对手受迫挑出半场球，全力起跳重杀空当得分！',
        expectedShots: ['smash', 'net_kill'],
        targetZones: ['mid_left', 'mid_right', 'back_left', 'back_right'],
        hintZh: '第3拍：机会出现！按 K / 右键 暴力重杀终结！',
      },
    ],
    initialFeed: {
      shotType: 'clear',
      targetPoint: { x: 0.75, z: 4.9 },
      opponentStart: { x: 0, z: -3.2 },
      playerStart: { x: 0.2, z: 3.6 },
    },
    opponentStyle: 'defensive_clear',
    aiDifficulty: 'novice',
    targetCompletions: 2,
    overlays: [
      {
        id: 'ov_cds_1',
        kind: 'target_open',
        zone: 'back_right',
        box: oppBackRight,
        color: '#10b981',
        opacity: 0.36,
        labelZh: '第1拍：后场底线区',
        active: true,
        arrows: [
          {
            id: 'arr_cds_1',
            from: { x: 0.75, z: 4.9 },
            to: { x: 1.35, z: -5.9 },
            color: '#10b981',
            arcHeightM: 4.2,
          },
        ],
      },
      {
        id: 'ov_cds_2',
        kind: 'target_open',
        zone: 'front_left',
        box: oppFrontLeft,
        color: '#38bdf8',
        opacity: 0.36,
        labelZh: '第2拍：网前吊球区',
        active: false,
        arrows: [
          {
            id: 'arr_cds_2',
            from: { x: 0.2, z: 4.6 },
            to: { x: -1.4, z: -1.3 },
            color: '#38bdf8',
            arcHeightM: 2.1,
          },
        ],
      },
      {
        id: 'ov_cds_3',
        kind: 'pressure_corridor',
        zone: 'mid_right',
        box: oppMidRight,
        color: '#f59e0b',
        opacity: 0.38,
        labelZh: '第3拍：重杀终结区',
        active: false,
      },
    ],
    postInsightZh: '漂亮的拉吊突击！通过后场高远和前场吊球的落差拉扯，你成功逼出了半场机会球并一击制胜！',
    starThresholds: { oneStar: 55, twoStar: 75, threeStar: 90 },
  };
}

export class SimulationController {
  private mode: GameMode = 'menu';
  private paused = false;
  private slowMoScale = 1.0;
  private elapsedSec = 0;

  private shuttle: ShuttleSimBody;
  private player: AthleteFootworkController;
  private opponent: AthleteFootworkController;
  private aiOpponent: AIOpponentController;
  private aiDemoPlayer: AIOpponentController;
  private matchEngine: MatchEngine;

  private assistSettings: AssistSettings = { ...DEFAULT_ASSIST };
  private callbacks: SimulationCallbacks;
  private curriculumProvider: CurriculumDataProvider;

  private flightId = 0;
  private wasServeFlight = false;
  private pointResetTimer = 0;
  private countdownSec: number | null = null;
  private playerHitCooldown = 0;

  // Queued direct UI/button triggers consumed on next step()
  private pendingShotTrigger: ShotType | null = null;
  private pendingAimBias: CourtPoint | null = null;
  private pendingGripSelect: GripType | null = null;
  private pendingSplitStep = false;

  // Latest HUD & evaluation state
  private lastEvaluation: ShotEvaluation | null = null;
  private latestHawkEye: HawkEyeData | null = null;
  private markers: CourtMarker[] = [];
  private tacticalOverlays: TacticalZoneOverlay[] = [];

  // Active Curriculum / Lab state
  private activeLesson: LessonSpec | null = null;
  private drillProgress: DrillProgressState | null = null;
  private scoreSamples: number[] = [];
  private gripChecksTotal = 0;
  private gripChecksHit = 0;

  // Swing Lab Ghost Demo state
  private ghostDemoActive = false;
  private demoShotType: ShotType = 'clear';
  private demoCycleProgress = 0;
  private demoShuttleLaunched = false;
  private focusPhase: BiomechanicsJointId | null = null;

  // Ball Machine / Drill Feed scheduler
  private feedTimer = 0;
  private preFeedCueSent = false;
  private activeDrillTargetPoint: CourtPoint = { x: 1.5, z: -5.85 };
  private activeFeedExpectedShot: ShotType = 'clear';

  // Grip Quick-Draw state
  private quickDrawActive = false;
  private quickDrawPrompts: GripQuickDrawPrompt[] = BUILTIN_QUICK_DRAW_PROMPTS;
  private quickDrawIndex = 0;
  private quickDrawTimer = 0;
  private quickDrawWindowTotal = 1.5;
  private quickDrawResolvedCurrent = false;

  // Footwork Lab state
  private activeFootworkDrill: FootworkDrillSpec = BUILTIN_FOOTWORK_DRILL;
  private footworkStepIdx = 0;
  private footworkAwaitingBase = false;
  private footworkWaitingTimer = 0;

  // Tactics Lab state
  private activeTacticalMission: TacticalMission | null = null;
  private tacticalStepIndex = 0;
  private tacticalRallyActive = false;
  private tacticalResetTimer = 0;

  // Cached latest frame snapshot
  private lastFrameState: SimulationFrameState;

  constructor(
    callbacks: SimulationCallbacks = {},
    curriculumProvider: CurriculumDataProvider = {}
  ) {
    this.callbacks = callbacks;
    this.curriculumProvider = {
      getLessonById: (id) => getLessonById(id),
      getFootworkDrillById: (id) => getFootworkDrill(id) ?? getFootworkDrillByLessonId(id),
      getTacticalMissionById: (id) =>
        getTacticalMission(id) ??
        getTacticalMissionByCode(id as TacticalMission['code']),
      getOpponentByDifficulty: (diff) => getOpponentByDifficulty(diff),
      getGripQuickDrawPrompts: () => GRIP_QUICK_DRAW_PROMPTS,
      diagnoseShot: (evaluation) => {
        const res = diagnoseShot(evaluation);
        return {
          feedbackZh: res.feedbackZh,
          correctionZh: res.correctionZh,
          tip: {
            severity: res.severity,
            category: res.category,
            titleZh: res.titleZh,
            messageZh: res.feedbackZh,
            correctionZh: res.correctionZh,
          },
        };
      },
      ...curriculumProvider,
    };

    this.shuttle = createShuttleBody();
    this.player = new AthleteFootworkController('player');
    this.opponent = new AthleteFootworkController('opponent');
    this.aiOpponent = new AIOpponentController('opponent', 'world_tour');
    this.aiDemoPlayer = new AIOpponentController('player', 'world_tour');
    this.matchEngine = new MatchEngine('novice', 11);

    this.setupMenuDemoRally();
    this.lastFrameState = this.buildFrameState();
  }

  public setCallbacks(callbacks: SimulationCallbacks): void {
    this.callbacks = { ...this.callbacks, ...callbacks };
  }

  public setCurriculumProvider(provider: CurriculumDataProvider): void {
    this.curriculumProvider = { ...this.curriculumProvider, ...provider };
  }

  public updateAssistSettings(partial: Partial<AssistSettings>): void {
    this.assistSettings = { ...this.assistSettings, ...partial };
  }

  public setPaused(paused: boolean): void {
    this.paused = paused;
  }

  public setSlowMo(scale: number): void {
    this.slowMoScale = Math.max(0.15, Math.min(1.0, scale));
  }

  public triggerShot(shotType: ShotType, aimBias?: CourtPoint): void {
    this.pendingShotTrigger = shotType;
    this.pendingAimBias = aimBias ? { ...aimBias } : null;
  }

  public selectGrip(grip: GripType): void {
    this.pendingGripSelect = grip;
    this.player.setGrip(grip);
  }

  public setGripPreview(grip: GripType): void {
    this.player.setGrip(grip);
  }

  public triggerSplitStep(): void {
    this.pendingSplitStep = true;
  }

  public focusBiomechPhase(phase: BiomechanicsJointId | null): void {
    this.focusPhase = phase;
  }

  public getLastHawkEyeData(): HawkEyeData | null {
    return this.latestHawkEye;
  }

  public getFrameState(): SimulationFrameState {
    return this.lastFrameState;
  }

  // ============================================================================
  // Mode & Session Launchers
  // ============================================================================

  public setMode(mode: GameMode): void {
    this.mode = mode;
    this.paused = false;
    this.slowMoScale = 1.0;
    this.ghostDemoActive = false;
    this.focusPhase = null;
    this.quickDrawActive = false;
    this.markers = [];
    this.tacticalOverlays = [];
    this.countdownSec = null;
    this.latestHawkEye = null;
    this.lastEvaluation = null;

    if (mode === 'menu' || mode === 'academy') {
      this.drillProgress = null;
      this.setupMenuDemoRally();
    } else if (mode === 'grip_lab') {
      this.drillProgress = null;
      this.player.reset({ x: 0, z: 3.35 }, 'forehand');
      this.opponent.reset({ x: 0, z: -3.35 }, 'forehand');
      placeShuttleResting(this.shuttle, { x: 0.15, y: 1.12, z: 3.1 });
    } else if (mode === 'swing_lab') {
      this.startSwingDrill(this.activeLesson?.featuredShot ?? 'clear');
    } else if (mode === 'footwork_lab') {
      this.startFootworkDrill(this.activeFootworkDrill);
    } else if (mode === 'tactics_lab') {
      this.startTacticalMission(this.activeTacticalMission ?? buildDefaultTacticalMission('clear_drop_smash'));
    } else if (mode === 'match') {
      this.drillProgress = null;
      this.startMatch(this.matchEngine.getState().difficulty, this.matchEngine.getState().pointsToWin);
    }

    this.lastFrameState = this.buildFrameState();
  }

  public startGripQuickDraw(prompts?: GripQuickDrawPrompt[]): void {
    this.mode = 'grip_lab';
    this.paused = false;
    this.slowMoScale = 1.0;
    this.ghostDemoActive = false;
    this.quickDrawActive = true;
    this.quickDrawPrompts =
      prompts && prompts.length > 0
        ? prompts
        : this.curriculumProvider.getGripQuickDrawPrompts?.() ?? BUILTIN_QUICK_DRAW_PROMPTS;
    this.quickDrawIndex = 0;
    this.quickDrawResolvedCurrent = false;
    this.scoreSamples = [];
    this.gripChecksTotal = 0;
    this.gripChecksHit = 0;
    this.player.reset({ x: 0, z: 3.35 }, 'forehand');
    this.opponent.reset({ x: 0, z: -3.8 }, 'forehand');

    const first = this.quickDrawPrompts[0];
    this.drillProgress = {
      drillId: 'grip_quick_draw',
      lessonId: 'grip_switch_drill',
      titleZh: '切拍快拔实战挑战',
      phaseLabelZh: '迅速切换对应握拍迎击来球',
      currentRep: 0,
      totalReps: this.quickDrawPrompts.length,
      successCount: 0,
      streak: 0,
      bestStreak: 0,
      averageScore: 0,
      splitStepHitRate: 1,
      gripAccuracyRate: 1,
      activePromptZh: first.promptZh,
      activeSubCueZh: first.tipZh,
      expectedGrip: first.requiredGrip,
      expectedShot: first.incomingShot,
      timeRemainingSec: first.windowSec,
      isCompleted: false,
      earnedStars: 0,
    };

    this.launchQuickDrawPrompt(0);
    this.lastFrameState = this.buildFrameState();
  }

  public startSwingDemo(shotType: ShotType, slowMoScale = 0.45): void {
    this.mode = 'swing_lab';
    this.paused = false;
    this.ghostDemoActive = true;
    this.demoShotType = shotType;
    this.slowMoScale = Math.max(0.15, Math.min(1.0, slowMoScale));
    this.demoCycleProgress = 0;
    this.demoShuttleLaunched = false;
    this.focusPhase = null;

    const startPos =
      shotType === 'net_spin' || shotType === 'net_kill' || shotType === 'lift'
        ? { x: 0.85, z: 1.45 }
        : shotType === 'serve_short' || shotType === 'serve_high'
          ? { x: 0.9, z: 3.1 }
          : { x: 0.65, z: 4.55 };

    this.player.reset(startPos, inferExpectedGrip({ x: startPos.x + 0.2, y: 2.3, z: startPos.z }, { ...startPos, y: 0 }, shotType, 'player'));
    this.opponent.reset({ x: 0, z: -3.6 }, 'forehand');
    placeShuttleResting(this.shuttle, { x: startPos.x + 0.25, y: 2.35, z: startPos.z - 0.25 });

    const target = resolveShotTarget(shotType, { x: 0.45, z: 0 }, 'player');
    this.markers = [
      {
        id: 'demo_target',
        kind: 'landing_target',
        position: target,
        radiusM: 0.65,
        color: '#38bdf8',
        labelZh: '示范目标落点',
        active: true,
      },
    ];
    this.lastFrameState = this.buildFrameState();
  }

  public startLesson(lessonOrId: string | LessonSpec): void {
    const lesson =
      typeof lessonOrId === 'string'
        ? this.curriculumProvider.getLessonById?.(lessonOrId)
        : lessonOrId;

    this.activeLesson = lesson ?? null;

    if (!lesson) {
      // Infer reasonable mode from lessonId naming convention
      const id = typeof lessonOrId === 'string' ? lessonOrId : '';
      if (id.includes('grip')) {
        this.setMode('grip_lab');
      } else if (id.includes('footwork') || id.includes('split')) {
        this.startFootworkDrill(this.activeFootworkDrill);
      } else if (id.includes('tactic')) {
        this.startTacticalMission(id);
      } else {
        this.startSwingDrill('clear');
      }
      return;
    }

    if (lesson.mode === 'grip_lab') {
      this.setMode('grip_lab');
      if (lesson.recommendedGrip) this.setGripPreview(lesson.recommendedGrip);
      if (lesson.id.includes('switch') || lesson.id.includes('quick')) {
        this.startGripQuickDraw();
      }
    } else if (lesson.mode === 'footwork_lab') {
      const drill =
        (lesson.footworkDrillId
          ? this.curriculumProvider.getFootworkDrillById?.(lesson.footworkDrillId)
          : this.curriculumProvider.getFootworkDrillById?.(lesson.id)) ??
        this.activeFootworkDrill;
      this.startFootworkDrill(drill, lesson);
    } else if (lesson.mode === 'tactics_lab') {
      const missionId = lesson.tacticalMissionId ?? 'tactic_clear_drop_smash';
      this.startTacticalMission(missionId);
    } else if (lesson.mode === 'match') {
      const diff: AIDifficulty = lesson.id.includes('world_tour')
        ? 'world_tour'
        : lesson.id.includes('national')
          ? 'national'
          : lesson.id.includes('provincial')
            ? 'provincial'
            : 'novice';
      this.startMatch(diff, 11);
    } else {
      this.startSwingDrill(lesson.featuredShot ?? 'clear', lesson);
    }
  }

  public startDrill(lessonOrId: string | LessonSpec): void {
    this.startLesson(lessonOrId);
  }

  public restartDrill(): void {
    if (this.mode === 'grip_lab' && this.quickDrawActive) {
      this.startGripQuickDraw(this.quickDrawPrompts);
    } else if (this.mode === 'swing_lab') {
      if (this.ghostDemoActive) {
        this.startSwingDemo(this.demoShotType, this.slowMoScale);
      } else {
        this.startSwingDrill(this.activeFeedExpectedShot, this.activeLesson ?? undefined);
      }
    } else if (this.mode === 'footwork_lab') {
      this.startFootworkDrill(this.activeFootworkDrill, this.activeLesson ?? undefined);
    } else if (this.mode === 'tactics_lab' && this.activeTacticalMission) {
      this.startTacticalMission(this.activeTacticalMission);
    } else if (this.mode === 'match') {
      const st = this.matchEngine.getState();
      this.startMatch(st.difficulty, st.pointsToWin);
    }
  }

  public startSwingDrill(shotType: ShotType, lesson?: LessonSpec): void {
    this.mode = 'swing_lab';
    this.paused = false;
    this.slowMoScale = 1.0;
    this.ghostDemoActive = false;
    this.focusPhase = null;
    this.activeFeedExpectedShot = shotType;
    this.activeLesson = lesson ?? this.activeLesson;

    this.scoreSamples = [];
    this.gripChecksTotal = 0;
    this.gripChecksHit = 0;
    this.player.resetMetrics();

    const isFrontShot = shotType === 'net_spin' || shotType === 'net_kill' || shotType === 'lift';
    const isServe = shotType === 'serve_short' || shotType === 'serve_high';
    const playerStart: CourtPoint = isFrontShot
      ? { x: 0.65, z: 1.75 }
      : isServe
        ? { x: 0.92, z: 3.12 }
        : { x: 0.45, z: 4.35 };

    const defaultGrip: GripType =
      shotType === 'serve_short'
        ? 'backhand'
        : shotType === 'net_kill'
          ? 'panhandle'
          : 'forehand';

    this.player.reset(playerStart, lesson?.recommendedGrip ?? defaultGrip);
    this.opponent.reset({ x: -0.4, z: -4.2 }, 'forehand');
    placeShuttleResting(this.shuttle, { x: -0.4, y: 1.8, z: -4.0 });

    const targetFromLesson = lesson?.drillTargets?.[0]?.position;
    this.activeDrillTargetPoint =
      targetFromLesson ?? resolveShotTarget(shotType, { x: 0.35, z: 0 }, 'player');

    const totalReps = Math.max(6, lesson?.drillTargets?.length ?? 8);
    this.drillProgress = {
      drillId: `swing_${shotType}`,
      lessonId: lesson?.id ?? `swing_${shotType}`,
      titleZh: lesson?.titleZh ?? `专项挥拍训练 · ${shotType.toUpperCase()}`,
      phaseLabelZh: '等待发球机送球，抢高点完成完整动力链鞭打',
      currentRep: 0,
      totalReps,
      successCount: 0,
      streak: 0,
      bestStreak: 0,
      averageScore: 0,
      splitStepHitRate: 1,
      gripAccuracyRate: 1,
      activePromptZh: '专注最高点击球，体会“蹬地→转髋→转肩→架肘→内旋闪腕”',
      activeSubCueZh: lesson?.steps?.[0]?.coachCueZh ?? '保持放松握拍，击球瞬间屈指锁腕！',
      expectedGrip: lesson?.recommendedGrip ?? defaultGrip,
      expectedShot: shotType,
      isCompleted: false,
      earnedStars: 0,
    };

    this.feedTimer = isServe ? 0.1 : 0.75;
    this.preFeedCueSent = false;
    this.updateSwingDrillMarkers();
    this.lastFrameState = this.buildFrameState();
  }

  public startFootworkDrill(drill: FootworkDrillSpec, lesson?: LessonSpec): void {
    this.mode = 'footwork_lab';
    this.paused = false;
    this.slowMoScale = 1.0;
    this.ghostDemoActive = false;
    this.activeFootworkDrill = drill;
    this.activeLesson = lesson ?? this.activeLesson;
    this.footworkStepIdx = 0;
    this.footworkAwaitingBase = false;
    this.footworkWaitingTimer = 0;
    this.scoreSamples = [];
    this.gripChecksTotal = 0;
    this.gripChecksHit = 0;

    this.player.reset({ x: 0, z: 3.35 }, 'forehand');
    this.player.resetMetrics();
    this.opponent.reset({ x: 0, z: -4.1 }, 'forehand');
    placeShuttleResting(this.shuttle, { x: 0, y: 1.8, z: -4.0 });

    const firstStep = drill.steps[0];
    this.drillProgress = {
      drillId: drill.id,
      lessonId: lesson?.id ?? drill.lessonId,
      titleZh: drill.nameZh,
      phaseLabelZh: firstStep?.techniqueZh ?? '启动步与米字六点',
      currentRep: 0,
      totalReps: drill.totalReps,
      successCount: 0,
      streak: 0,
      bestStreak: 0,
      averageScore: 0,
      splitStepHitRate: 1,
      gripAccuracyRate: 1,
      activePromptZh: '站在中心点准备：看到脚下启动光环立刻按 SPACE 启动步！',
      activeSubCueZh: firstStep?.footworkCueZh,
      expectedShot: firstStep?.expectedShot ?? 'clear',
      isCompleted: false,
      earnedStars: 0,
    };

    this.feedTimer = 0.9;
    this.preFeedCueSent = false;
    this.updateFootworkMarkers();
    this.lastFrameState = this.buildFrameState();
  }

  public startTacticalMission(missionOrId: string | TacticalMission): void {
    let mission: TacticalMission;
    if (typeof missionOrId === 'string') {
      const fromProvider = this.curriculumProvider.getTacticalMissionById?.(missionOrId);
      if (fromProvider) {
        mission = fromProvider;
      } else if (missionOrId.includes('net')) {
        mission = buildDefaultTacticalMission('net_dominance');
      } else if (missionOrId.includes('four') || missionOrId.includes('corner')) {
        mission = buildDefaultTacticalMission('four_corner_reverse');
      } else if (missionOrId.includes('backhand')) {
        mission = buildDefaultTacticalMission('backhand_pressure');
      } else if (missionOrId.includes('defen') || missionOrId.includes('counter')) {
        mission = buildDefaultTacticalMission('defensive_counter');
      } else {
        mission = buildDefaultTacticalMission('clear_drop_smash');
      }
    } else {
      mission = missionOrId;
    }

    this.mode = 'tactics_lab';
    this.paused = false;
    this.slowMoScale = 1.0;
    this.ghostDemoActive = false;
    this.activeTacticalMission = mission;
    this.tacticalStepIndex = 0;
    this.tacticalRallyActive = false;
    this.tacticalResetTimer = 0.65;
    this.scoreSamples = [];
    this.gripChecksTotal = 0;
    this.gripChecksHit = 0;

    const oppProfile = this.curriculumProvider.getOpponentByDifficulty?.(mission.aiDifficulty);
    this.aiOpponent.configure(mission.aiDifficulty, oppProfile, mission.opponentStyle);
    this.player.reset(mission.initialFeed.playerStart, 'forehand');
    this.player.resetMetrics();
    this.opponent.reset(mission.initialFeed.opponentStart, 'forehand');
    placeShuttleResting(this.shuttle, {
      x: mission.initialFeed.opponentStart.x,
      y: 2.0,
      z: mission.initialFeed.opponentStart.z,
    });

    const firstStep = mission.steps[0];
    this.drillProgress = {
      drillId: mission.id,
      lessonId: mission.id,
      titleZh: mission.titleZh,
      phaseLabelZh: firstStep?.titleZh ?? mission.subtitleZh,
      currentRep: 0,
      totalReps: mission.targetCompletions,
      successCount: 0,
      streak: 0,
      bestStreak: 0,
      averageScore: 0,
      splitStepHitRate: 1,
      gripAccuracyRate: 1,
      activePromptZh: firstStep?.instructionZh ?? mission.briefingZh,
      activeSubCueZh: firstStep?.hintZh,
      expectedShot: firstStep?.expectedShots[0],
      tacticalStepIndex: 0,
      tacticalTotalSteps: mission.steps.length,
      isCompleted: false,
      earnedStars: 0,
    };

    this.syncTacticalOverlays();
    this.lastFrameState = this.buildFrameState();
  }

  public startMatch(
    difficulty: AIDifficulty,
    pointsToWin: MatchPointTarget = 11,
    opponentProfile?: OpponentProfile
  ): void {
    this.mode = 'match';
    this.paused = false;
    this.slowMoScale = 1.0;
    this.ghostDemoActive = false;
    this.drillProgress = null;
    this.markers = [];
    this.tacticalOverlays = [];
    this.latestHawkEye = null;
    this.lastEvaluation = null;
    this.pointResetTimer = 0;

    const profile =
      opponentProfile ?? this.curriculumProvider.getOpponentByDifficulty?.(difficulty);
    this.aiOpponent.configure(difficulty, profile, 'standard');
    this.matchEngine.startNewMatch(
      difficulty,
      pointsToWin,
      profile?.id ?? `tier_${difficulty}`,
      'player'
    );

    this.player.resetMetrics();
    this.positionAthletesForServe();
    this.emitSound({ type: 'whistle', intensity: 0.75 });
    this.lastFrameState = this.buildFrameState();
  }

  // ============================================================================
  // Main Real-Time Simulation Step (Fixed/Clamped dt)
  // ============================================================================

  /** Primary simulation update called every animation frame by BadmintonEngine. */
  public step(rawDt: number, partialInput?: Partial<InputCommand>): SimulationFrameState {
    const dt = Math.min(Math.max(rawDt, 0), 0.05);

    // Consume queued UI/input commands even on slow-mo
    const input: InputCommand = {
      moveX: partialInput?.moveX ?? EMPTY_INPUT.moveX,
      moveZ: partialInput?.moveZ ?? EMPTY_INPUT.moveZ,
      splitStepPressed: Boolean(partialInput?.splitStepPressed || this.pendingSplitStep),
      shotTrigger: partialInput?.shotTrigger ?? this.pendingShotTrigger,
      aimDirection: partialInput?.aimDirection ?? this.pendingAimBias ?? EMPTY_INPUT.aimDirection,
      gripSelect: partialInput?.gripSelect ?? this.pendingGripSelect,
      serveTrigger: partialInput?.serveTrigger ?? null,
    };
    this.pendingShotTrigger = null;
    this.pendingAimBias = null;
    this.pendingGripSelect = null;
    this.pendingSplitStep = false;

    if (this.paused || dt <= 0) {
      this.lastFrameState = this.buildFrameState();
      return this.lastFrameState;
    }

    const simDt = dt * this.slowMoScale;
    this.elapsedSec += simDt;
    if (this.playerHitCooldown > 0) {
      this.playerHitCooldown = Math.max(0, this.playerHitCooldown - simDt);
    }

    if (this.mode === 'menu' || this.mode === 'academy') {
      this.stepMenuDemoMode(simDt);
    } else if (this.mode === 'grip_lab') {
      this.stepGripLabMode(simDt, input);
    } else if (this.mode === 'swing_lab') {
      if (this.ghostDemoActive) {
        this.stepSwingGhostDemo(simDt);
      } else {
        this.stepSwingDrillMode(simDt, input);
      }
    } else if (this.mode === 'footwork_lab') {
      this.stepFootworkLabMode(simDt, input);
    } else if (this.mode === 'tactics_lab') {
      this.stepTacticsLabMode(simDt, input);
    } else if (this.mode === 'match') {
      this.stepMatchMode(simDt, input);
    }

    this.lastFrameState = this.buildFrameState();
    return this.lastFrameState;
  }

  /** Alias for step(dt, input) for callers expecting update(). */
  public update(dt: number, input?: Partial<InputCommand>): SimulationFrameState {
    return this.step(dt, input);
  }

  // ============================================================================
  // Mode 1: Menu & Academy Live Background Exhibition Rally
  // ============================================================================

  private setupMenuDemoRally(): void {
    this.aiOpponent.configure('world_tour', null, 'demo_pro');
    this.aiDemoPlayer.configure('world_tour', null, 'demo_pro');
    this.player.reset({ x: 0.5, z: 3.45 }, 'forehand');
    this.opponent.reset({ x: -0.4, z: -3.45 }, 'forehand');
    this.pointResetTimer = 0;

    // Kick off an immediate high clear from player to opponent so the 3D court is alive on frame 1!
    const origin: Vec3 = { x: 0.65, y: 2.35, z: 3.65 };
    const target: CourtPoint = { x: -1.65, z: -5.85 };
    const sol = solveShotVelocity(origin, target, 'clear', { powerScale: 0.96 });
    this.flightId += 1;
    launchShuttle(this.shuttle, origin, sol.velocity, {
      spinRate: sol.spinRateRadSec,
      hitBy: 'player',
      shotType: 'clear',
    });
    this.player.triggerSwing('clear', origin);
  }

  private stepMenuDemoMode(dt: number): void {
    if (this.pointResetTimer > 0) {
      this.pointResetTimer -= dt;
      this.player.step(dt, { moveX: 0, moveZ: 0, splitStepPressed: false, autoTarget: BASE_POSITION.player, autoBlend: 0.8 });
      this.opponent.step(dt, { moveX: 0, moveZ: 0, splitStepPressed: false, autoTarget: BASE_POSITION.opponent, autoBlend: 0.8 });
      if (this.pointResetTimer <= 0) {
        this.setupMenuDemoRally();
      }
      return;
    }

    const collisions = stepShuttlePhysics(this.shuttle, dt);
    const pAI = this.aiDemoPlayer.update(dt, this.flightId, this.shuttle, this.player.state, this.opponent.state);
    const oAI = this.aiOpponent.update(dt, this.flightId, this.shuttle, this.opponent.state, this.player.state);

    this.player.step(dt, {
      moveX: 0,
      moveZ: 0,
      splitStepPressed: false,
      gripSelect: pAI.preferredGrip,
      autoTarget: pAI.moveTarget,
      autoBlend: 1,
      maxSpeedOverride: pAI.maxSpeedMps,
      shuttlePos: this.shuttle.position,
    });
    this.opponent.step(dt, {
      moveX: 0,
      moveZ: 0,
      splitStepPressed: false,
      gripSelect: oAI.preferredGrip,
      autoTarget: oAI.moveTarget,
      autoBlend: 1,
      maxSpeedOverride: oAI.maxSpeedMps,
      shuttlePos: this.shuttle.position,
    });

    if (pAI.shotToExecute) {
      this.executeAIShot('player', pAI.shotToExecute, false);
    } else if (oAI.shotToExecute) {
      this.executeAIShot('opponent', oAI.shotToExecute, false);
    }

    if (collisions.some((c) => c.type === 'floor_hit')) {
      this.pointResetTimer = 0.85;
    }
  }

  // ============================================================================
  // Mode 2: Grip Lab & Quick-Draw Grip Switching Challenge
  // ============================================================================

  private launchQuickDrawPrompt(index: number): void {
    const prompt = this.quickDrawPrompts[index];
    if (!prompt || !this.drillProgress) return;

    this.quickDrawIndex = index;
    // Scale 0.56s..0.85s pro window kindly in beginner/standard assist modes so players can read cues
    const assistWindowMult =
      this.assistSettings.assistLevel === 'beginner'
        ? 2.8
        : this.assistSettings.assistLevel === 'standard'
          ? 2.0
          : 1.0;
    const effectiveWindow = Number((prompt.windowSec * assistWindowMult).toFixed(2));
    this.quickDrawWindowTotal = effectiveWindow;
    this.quickDrawTimer = effectiveWindow;
    this.quickDrawResolvedCurrent = false;

    // Ensure starting grip differs from required grip (and from backhand when bevel is asked) so player actively switches
    const alreadyMatches =
      this.player.state.grip === prompt.requiredGrip ||
      (prompt.requiredGrip === 'bevel' && this.player.state.grip === 'backhand');
    if (alreadyMatches) {
      this.player.setGrip(prompt.requiredGrip === 'forehand' ? 'backhand' : 'forehand');
    }

    this.drillProgress.activePromptZh = prompt.promptZh;
    this.drillProgress.activeSubCueZh = prompt.tipZh;
    this.drillProgress.expectedGrip = prompt.requiredGrip;
    this.drillProgress.expectedShot = prompt.incomingShot;
    this.drillProgress.timeRemainingSec = effectiveWindow;

    // Feed a real visible shuttle toward the prompt's zone
    const feed = buildCoachFeedShot({
      targetZone: prompt.incomingZone,
      shotType: prompt.incomingShot,
    });
    this.flightId += 1;
    launchShuttle(this.shuttle, feed.origin, feed.solution.velocity, {
      spinRate: feed.solution.spinRateRadSec,
      hitBy: 'machine',
      shotType: feed.shotType,
    });
    this.opponent.triggerSwing(feed.shotType, feed.origin);
    this.emitSound({ type: 'hit_clear', intensity: 0.6 });

    const zCoord = getZoneCoordinate(prompt.incomingZone, 'player');
    this.markers = [
      {
        id: 'qd_zone',
        kind: 'shuttle_drop_ring',
        position: { x: zCoord.x, z: zCoord.z },
        radiusM: 0.72,
        color: '#f59e0b',
        labelZh: ZONE_LABELS_ZH[prompt.incomingZone],
        active: true,
        zone: prompt.incomingZone,
      },
    ];
  }

  private stepGripLabMode(dt: number, input: InputCommand): void {
    if (input.gripSelect) {
      this.player.setGrip(input.gripSelect);
    }

    if (!this.quickDrawActive || !this.drillProgress || this.drillProgress.isCompleted) {
      this.player.step(dt, {
        moveX: 0,
        moveZ: 0,
        splitStepPressed: false,
        gripSelect: input.gripSelect,
      });
      return;
    }

    stepShuttlePhysics(this.shuttle, dt);
    const prompt = this.quickDrawPrompts[this.quickDrawIndex];
    const targetZonePt = getZoneCoordinate(prompt.incomingZone, 'player');

    // Auto-position player cleanly toward the incoming quick-draw zone so they focus purely on grip switches
    this.player.step(dt, {
      moveX: input.moveX,
      moveZ: input.moveZ,
      splitStepPressed: input.splitStepPressed,
      gripSelect: input.gripSelect,
      autoTarget: { x: targetZonePt.x * 0.78, z: targetZonePt.z },
      autoBlend: 0.9,
      shuttlePos: this.shuttle.position,
    });
    this.opponent.step(dt, {
      moveX: 0,
      moveZ: 0,
      splitStepPressed: false,
      autoTarget: { x: 0, z: -4.0 },
      autoBlend: 0.7,
    });

    if (!this.quickDrawResolvedCurrent) {
      this.quickDrawTimer -= dt;
      this.drillProgress.timeRemainingSec = Math.max(0, Number(this.quickDrawTimer.toFixed(2)));

      const matched =
        this.player.state.grip === prompt.requiredGrip ||
        (prompt.requiredGrip === 'bevel' && this.player.state.grip === 'backhand');

      if (matched) {
        this.resolveQuickDrawAttempt(true, prompt);
      } else if (this.quickDrawTimer <= 0) {
        this.resolveQuickDrawAttempt(false, prompt);
      }
    } else {
      this.feedTimer -= dt;
      if (this.feedTimer <= 0) {
        const nextIdx = this.quickDrawIndex + 1;
        if (nextIdx >= this.quickDrawPrompts.length) {
          this.finalizeDrill();
        } else {
          this.launchQuickDrawPrompt(nextIdx);
        }
      }
    }
  }

  private resolveQuickDrawAttempt(success: boolean, prompt: GripQuickDrawPrompt): void {
    if (!this.drillProgress) return;
    this.quickDrawResolvedCurrent = true;
    this.feedTimer = 0.85;

    this.gripChecksTotal += 1;
    if (success) this.gripChecksHit += 1;

    const reactionRatio = Math.max(
      0,
      Math.min(1, this.quickDrawTimer / Math.max(0.4, this.quickDrawWindowTotal))
    );
    const repScore = success ? Math.round(78 + reactionRatio * 22) : 25;
    this.scoreSamples.push(repScore);

    this.drillProgress.currentRep += 1;
    if (success) {
      this.drillProgress.successCount += 1;
      this.drillProgress.streak += 1;
      this.drillProgress.bestStreak = Math.max(this.drillProgress.bestStreak, this.drillProgress.streak);
      this.emitSound({ type: 'perfect_chime', intensity: 0.9 });

      // Return crisp counter shot!
      const origin: Vec3 = {
        x: this.shuttle.position.x,
        y: Math.max(1.25, Math.min(2.4, this.shuttle.position.y)),
        z: Math.max(0.9, this.shuttle.position.z),
      };
      const sol = solveShotVelocity(origin, { x: 0, z: -5.4 }, prompt.incomingShot, { powerScale: 0.95 });
      this.flightId += 1;
      launchShuttle(this.shuttle, origin, sol.velocity, {
        spinRate: sol.spinRateRadSec,
        hitBy: 'player',
        shotType: prompt.incomingShot,
      });
      this.player.triggerSwing(prompt.incomingShot, origin);
    } else {
      this.drillProgress.streak = 0;
      this.emitSound({ type: 'point_lose', intensity: 0.65 });
      this.emitCoachTip({
        severity: 'correction',
        category: 'grip',
        titleZh: '切拍超时！',
        messageZh: prompt.promptZh,
        correctionZh: prompt.tipZh,
      });
    }

    this.drillProgress.averageScore = Math.round(
      this.scoreSamples.reduce((a, b) => a + b, 0) / this.scoreSamples.length
    );
    this.drillProgress.gripAccuracyRate = this.gripChecksHit / Math.max(1, this.gripChecksTotal);

    const evalObj: ShotEvaluation = {
      shotType: prompt.incomingShot,
      grade: success ? (reactionRatio > 0.45 ? 'perfect' : 'great') : 'miss',
      score: repScore,
      shuttleSpeedKmh: success ? 195 : 0,
      contactHeightM: Number(this.shuttle.position.y.toFixed(2)),
      pronationScore: success ? Math.round(82 + reactionRatio * 18) : 20,
      gripMatch: success,
      usedGrip: this.player.state.grip,
      expectedGrip: prompt.requiredGrip,
      timingOffsetMs: success ? Math.round((1 - reactionRatio) * 180) : 600,
      landingAccuracy: success ? 90 : 0,
      splitStepBonus: false,
      feedbackZh: success ? '切拍迅捷准确！握拍到位！' : '切拍稍慢，未能在击球前完成握拍转换！',
      correctionZh: prompt.tipZh,
      timestampMs: Date.now(),
    };
    this.lastEvaluation = evalObj;
    this.callbacks.onShotEvaluated?.(evalObj);
  }

  // ============================================================================
  // Mode 3: Swing Lab — Ghost Coach Slow-Mo Demo & Ball-Machine Shot Drill
  // ============================================================================

  private stepSwingGhostDemo(dt: number): void {
    stepShuttlePhysics(this.shuttle, dt);

    const cycleDuration = 1.45;
    if (this.focusPhase) {
      // Gently oscillate inside the focused biomechanics phase window
      const phaseWindows: Record<BiomechanicsJointId, [number, number]> = {
        feet_push: [0.02, 0.15],
        hip_turn: [0.17, 0.31],
        shoulder_turn: [0.33, 0.47],
        elbow_lead: [0.49, 0.59],
        forearm_pronation: [0.61, 0.80],
      };
      const [lo, hi] = phaseWindows[this.focusPhase];
      const wave = 0.5 + 0.5 * Math.sin(this.elapsedSec * 2.6);
      this.demoCycleProgress = lo + (hi - lo) * wave;
    } else {
      this.demoCycleProgress += dt / cycleDuration;
      if (this.demoCycleProgress >= 1.0) {
        this.demoCycleProgress -= 1.0;
        this.demoShuttleLaunched = false;
      }
    }

    this.player.setDemoSwingState(this.demoShotType, this.demoCycleProgress, this.focusPhase);

    // Launch real high-drag shuttle at exact contact moment (0.62) in looping demo!
    if (!this.focusPhase && !this.demoShuttleLaunched && this.demoCycleProgress >= 0.62) {
      this.demoShuttleLaunched = true;
      const contactY =
        this.demoShotType === 'smash'
          ? 2.68
          : this.demoShotType === 'clear' || this.demoShotType === 'drop'
            ? 2.48
            : this.demoShotType === 'serve_short' || this.demoShotType === 'serve_high'
              ? 1.04
              : this.demoShotType === 'net_kill'
                ? 1.72
                : 1.28;
      const origin: Vec3 = {
        x: this.player.state.position.x + 0.24,
        y: contactY,
        z: this.player.state.position.z - 0.22,
      };
      const target = resolveShotTarget(this.demoShotType, { x: 0.45, z: 0 }, 'player');
      const sol = solveShotVelocity(origin, target, this.demoShotType, { powerScale: 1.0 });
      this.flightId += 1;
      launchShuttle(this.shuttle, origin, sol.velocity, {
        spinRate: sol.spinRateRadSec,
        hitBy: 'player',
        shotType: this.demoShotType,
      });
      this.emitSound({ type: shotTypeToSound(this.demoShotType), intensity: 0.85 });
    }
  }

  private stepSwingDrillMode(dt: number, input: InputCommand): void {
    const collisions = stepShuttlePhysics(this.shuttle, dt);
    this.handleShuttleCollisionSounds(collisions);

    const isServeDrill =
      this.activeFeedExpectedShot === 'serve_short' || this.activeFeedExpectedShot === 'serve_high';

    // Determine assistive auto-positioning spot if enabled
    let autoTarget: CourtPoint | null = null;
    if (this.assistSettings.autoFootworkInDrills && !isServeDrill) {
      if (this.shuttle.isInFlight && this.shuttle.lastHitBy !== 'player') {
        const intercept = this.getPlayerInterception();
        if (intercept) {
          autoTarget = { x: intercept.position.x, z: Math.min(6.3, intercept.position.z + 0.25) };
        }
      } else {
        autoTarget =
          this.activeFeedExpectedShot === 'net_spin' ||
          this.activeFeedExpectedShot === 'net_kill' ||
          this.activeFeedExpectedShot === 'lift'
            ? { x: 0.5, z: 1.85 }
            : { x: 0.35, z: 4.35 };
      }
    }

    this.player.step(dt, {
      moveX: input.moveX,
      moveZ: input.moveZ,
      splitStepPressed: input.splitStepPressed,
      gripSelect: input.gripSelect,
      autoTarget,
      autoBlend: autoTarget ? 0.92 : 0,
      shuttlePos: this.shuttle.position,
      lockInServeStance: isServeDrill && !this.shuttle.isInFlight,
      onSound: (ev) => this.emitSound(ev),
    });

    this.opponent.step(dt, {
      moveX: 0,
      moveZ: 0,
      splitStepPressed: false,
      autoTarget: { x: -0.3, z: -4.2 },
      autoBlend: 0.65,
    });

    if (this.drillProgress?.isCompleted) return;

    // Serve drills wait for player serve trigger directly
    if (isServeDrill) {
      if (!this.shuttle.isInFlight && !this.shuttle.hasLanded) {
        placeShuttleResting(this.shuttle, {
          x: this.player.state.position.x + 0.18,
          y: 1.02,
          z: this.player.state.position.z - 0.28,
        });
        const trig = input.serveTrigger ?? input.shotTrigger;
        if (trig) {
          const serveType: 'serve_short' | 'serve_high' =
            this.activeFeedExpectedShot === 'serve_short' ? 'serve_short' : 'serve_high';
          this.handlePlayerServe(serveType, input.aimDirection, true);
        }
      } else if (collisions.some((c) => c.type === 'floor_hit')) {
        this.recordDrillRepFromLanding(this.shuttle.position);
        this.feedTimer = 1.0;
      } else if (!this.shuttle.isInFlight && this.shuttle.hasLanded) {
        this.feedTimer -= dt;
        if (this.feedTimer <= 0) {
          placeShuttleResting(this.shuttle, {
            x: this.player.state.position.x + 0.18,
            y: 1.02,
            z: this.player.state.position.z - 0.28,
          });
        }
      }
      this.updateSwingDrillMarkers();
      return;
    }

    // Ball-Machine feed cadence
    if (!this.shuttle.isInFlight) {
      this.feedTimer -= dt;
      if (!this.preFeedCueSent && this.feedTimer <= 0.26) {
        this.preFeedCueSent = true;
        this.player.openSplitStepWindow(0.45);
      }
      if (this.feedTimer <= 0) {
        this.launchSwingDrillFeed();
      }
    } else {
      // Player swing attempt during live incoming ball
      if (input.shotTrigger && this.shuttle.lastHitBy !== 'player' && this.playerHitCooldown <= 0) {
        const hitOk = this.tryExecutePlayerRallyShot(input.shotTrigger, input.aimDirection, {
          overrideTarget: this.activeDrillTargetPoint,
        });
        if (hitOk) {
          this.advanceDrillRepFromEvaluation();
        }
      }

      // Check floor hit
      if (collisions.some((c) => c.type === 'floor_hit')) {
        if (this.shuttle.lastHitBy !== 'player') {
          // Missed the fed ball
          this.registerDrillMiss('未能在球落地前击球，注意盯球与启动时机！');
        }
        this.feedTimer = 1.15;
        this.preFeedCueSent = false;
      }
    }

    this.updateSwingDrillMarkers();
  }

  private launchSwingDrillFeed(): void {
    const shot = this.activeFeedExpectedShot;
    const isFront = shot === 'net_spin' || shot === 'net_kill' || shot === 'lift';
    const isMid = shot === 'drive';

    const jitterX = (Math.random() - 0.5) * 1.1;
    const feedTarget: CourtPoint = isFront
      ? { x: 0.75 + jitterX * 0.7, z: 1.28 + Math.random() * 0.45 }
      : isMid
        ? { x: 0.5 + jitterX, z: 3.25 + Math.random() * 0.55 }
        : { x: 0.65 + jitterX, z: 4.55 + Math.random() * 0.65 };

    const feedShotType: ShotType = isFront ? 'drop' : isMid ? 'drive' : 'clear';
    const feed = buildCoachFeedShot({ targetPoint: feedTarget, shotType: feedShotType });

    // Pick next target box on opponent court (alternating left/right corners for realistic aiming!)
    const repIdx = this.drillProgress?.currentRep ?? 0;
    const lessonTarget = this.activeLesson?.drillTargets?.[repIdx % Math.max(1, this.activeLesson.drillTargets.length)];
    this.activeDrillTargetPoint = lessonTarget
      ? { ...lessonTarget.position }
      : resolveShotTarget(shot, { x: repIdx % 2 === 0 ? 0.68 : -0.68, z: 0 }, 'player');

    this.flightId += 1;
    launchShuttle(this.shuttle, feed.origin, feed.solution.velocity, {
      spinRate: feed.solution.spinRateRadSec,
      hitBy: 'machine',
      shotType: feed.shotType,
    });
    this.opponent.triggerSwing(feed.shotType, feed.origin);
    this.emitSound({ type: 'hit_clear', intensity: 0.62 });
    this.preFeedCueSent = false;
  }

  private updateSwingDrillMarkers(): void {
    const markers: CourtMarker[] = [
      {
        id: 'swing_target_zone',
        kind: 'landing_target',
        position: { ...this.activeDrillTargetPoint },
        radiusM: 0.78,
        color: '#10b981',
        labelZh: '目标落点',
        active: true,
        pulsePhase: (this.elapsedSec * 2.4) % 1,
      },
    ];

    if (this.shuttle.isInFlight && this.shuttle.lastHitBy !== 'player' && this.shuttle.cachedPrediction) {
      markers.push({
        id: 'incoming_drop_ring',
        kind: 'shuttle_drop_ring',
        position: {
          x: this.shuttle.cachedPrediction.landingPoint.x,
          z: this.shuttle.cachedPrediction.landingPoint.z,
        },
        radiusM: 0.52,
        color: '#f59e0b',
        active: true,
      });
    }

    if (this.player.state.splitStepWindow) {
      markers.push({
        id: 'split_ring',
        kind: 'split_step_ring',
        position: { x: this.player.state.position.x, z: this.player.state.position.z },
        radiusM: 0.75,
        color: '#38bdf8',
        labelZh: '启动步!',
        active: true,
      });
    }

    this.markers = markers;
  }

  // ============================================================================
  // Mode 4: Footwork Lab — 6-Point Star Holo-Court & Split-Step Waves
  // ============================================================================

  private stepFootworkLabMode(dt: number, input: InputCommand): void {
    const collisions = stepShuttlePhysics(this.shuttle, dt);
    this.handleShuttleCollisionSounds(collisions);

    // Full manual WASD + Space in Footwork Lab (zero auto-footwork override!)
    this.player.step(dt, {
      moveX: input.moveX,
      moveZ: input.moveZ,
      splitStepPressed: input.splitStepPressed,
      gripSelect: input.gripSelect,
      shuttlePos: this.shuttle.position,
      onSound: (ev) => this.emitSound(ev),
    });

    this.opponent.step(dt, {
      moveX: 0,
      moveZ: 0,
      splitStepPressed: false,
      autoTarget: { x: 0, z: -4.1 },
      autoBlend: 0.7,
    });

    if (!this.drillProgress || this.drillProgress.isCompleted) return;

    const steps = this.activeFootworkDrill.steps;
    const activeStep = steps[this.footworkStepIdx % steps.length];

    // Phase A: Base Recovery Wait (if required after a rep)
    if (this.footworkAwaitingBase) {
      const distBase = Math.hypot(
        this.player.state.position.x - BASE_POSITION.player.x,
        this.player.state.position.z - BASE_POSITION.player.z
      );
      this.footworkWaitingTimer += dt;
      this.drillProgress.activePromptZh = '击球完成！迅速回位至中心点 (米字中心)！';

      if (distBase <= 0.85 || this.footworkWaitingTimer >= 2.2) {
        this.footworkAwaitingBase = false;
        this.footworkWaitingTimer = 0;
        this.feedTimer = 0.55;
        this.preFeedCueSent = false;
      }
      this.updateFootworkMarkers();
      return;
    }

    // Phase B: Feed countdown + Split-step window cue
    if (!this.shuttle.isInFlight) {
      this.feedTimer -= dt;
      if (!this.preFeedCueSent && this.feedTimer <= 0.32) {
        this.preFeedCueSent = true;
        this.player.openSplitStepWindow(0.48);
        this.drillProgress.activePromptZh = '⚡ 按 SPACE 启动步！准备向目标点冲刺！';
      }
      if (this.feedTimer <= 0) {
        const feedShot: ShotType =
          activeStep.targetZone.startsWith('front')
            ? 'drop'
            : activeStep.targetZone.startsWith('mid')
              ? 'drive'
              : 'clear';
        const feed = buildCoachFeedShot({
          targetPoint: activeStep.targetPoint,
          shotType: feedShot,
        });
        this.flightId += 1;
        launchShuttle(this.shuttle, feed.origin, feed.solution.velocity, {
          spinRate: feed.solution.spinRateRadSec,
          hitBy: 'machine',
          shotType: feed.shotType,
        });
        this.opponent.triggerSwing(feed.shotType, feed.origin);
        this.emitSound({ type: 'hit_clear', intensity: 0.65 });
        this.drillProgress.phaseLabelZh = activeStep.techniqueZh;
        this.drillProgress.activePromptZh = `快速到位【${ZONE_LABELS_ZH[activeStep.targetZone]}】击球！`;
        this.drillProgress.activeSubCueZh = activeStep.footworkCueZh;
        this.preFeedCueSent = false;
      }
    } else {
      // Player strikes incoming wave ball
      if (input.shotTrigger && this.shuttle.lastHitBy !== 'player' && this.playerHitCooldown <= 0) {
        const hitOk = this.tryExecutePlayerRallyShot(
          input.shotTrigger,
          input.aimDirection
        );
        if (hitOk) {
          this.advanceFootworkRep(true);
        }
      }

      if (collisions.some((c) => c.type === 'floor_hit')) {
        if (this.shuttle.lastHitBy !== 'player') {
          // Check if player at least reached the footwork target node in time (shadow-footwork partial credit)
          const distNode = Math.hypot(
            this.player.state.position.x - activeStep.targetPoint.x,
            this.player.state.position.z - activeStep.targetPoint.z
          );
          if (distNode <= 1.05) {
            this.advanceFootworkRep(true, 76);
          } else {
            this.registerDrillMiss('步法到位偏慢！先按 SPACE 启动步再大步跨出！');
            this.footworkStepIdx += 1;
            this.footworkAwaitingBase = this.activeFootworkDrill.requireBaseRecovery;
            this.footworkWaitingTimer = 0;
            this.feedTimer = 0.9;
          }
        } else {
          this.feedTimer = 0.7;
        }
      }
    }

    this.updateFootworkMarkers();
  }

  private advanceFootworkRep(success: boolean, fallbackScore?: number): void {
    if (!this.drillProgress) return;
    const score = fallbackScore ?? this.lastEvaluation?.score ?? 82;
    this.scoreSamples.push(score);
    this.drillProgress.currentRep += 1;
    if (success && score >= 60) {
      this.drillProgress.successCount += 1;
      this.drillProgress.streak += 1;
      this.drillProgress.bestStreak = Math.max(this.drillProgress.bestStreak, this.drillProgress.streak);
    } else {
      this.drillProgress.streak = 0;
    }

    this.drillProgress.averageScore = Math.round(
      this.scoreSamples.reduce((a, b) => a + b, 0) / this.scoreSamples.length
    );
    this.drillProgress.splitStepHitRate = Number(this.player.getSplitStepHitRate().toFixed(2));
    this.drillProgress.gripAccuracyRate =
      this.gripChecksTotal > 0 ? this.gripChecksHit / this.gripChecksTotal : 1;

    this.footworkStepIdx += 1;
    if (this.drillProgress.currentRep >= this.drillProgress.totalReps) {
      this.finalizeDrill();
    } else {
      this.footworkAwaitingBase = this.activeFootworkDrill.requireBaseRecovery;
      this.footworkWaitingTimer = 0;
      this.feedTimer = 0.85;
    }
  }

  private updateFootworkMarkers(): void {
    const zones: CourtZone[] = [
      'front_left',
      'front_right',
      'mid_left',
      'mid_right',
      'back_left',
      'back_right',
    ];
    const steps = this.activeFootworkDrill.steps;
    const activeStep = steps[this.footworkStepIdx % steps.length];

    const markers: CourtMarker[] = zones.map((zone) => {
      const pt = getZoneCoordinate(zone, 'player');
      const isCurrent = !this.footworkAwaitingBase && activeStep?.targetZone === zone;
      return {
        id: `fw_${zone}`,
        kind: 'footwork_node',
        position: { x: pt.x, z: pt.z },
        radiusM: isCurrent ? 0.68 : 0.44,
        color: isCurrent ? '#f59e0b' : '#10b981',
        labelZh: isCurrent ? ZONE_LABELS_ZH[zone] : undefined,
        active: isCurrent,
        pulsePhase: isCurrent ? (this.elapsedSec * 3.0) % 1 : 0,
        zone,
      };
    });

    // Center Base Recovery Node
    markers.push({
      id: 'fw_base',
      kind: 'base_point',
      position: { x: BASE_POSITION.player.x, z: BASE_POSITION.player.z },
      radiusM: this.footworkAwaitingBase ? 0.72 : 0.48,
      color: this.footworkAwaitingBase ? '#38bdf8' : '#64748b',
      labelZh: this.footworkAwaitingBase ? '快速回中!' : '中心点',
      active: this.footworkAwaitingBase,
      pulsePhase: this.footworkAwaitingBase ? (this.elapsedSec * 3.2) % 1 : 0,
      zone: 'center',
    });

    // Split-step pulsing ring around athlete feet
    if (this.player.state.splitStepWindow || this.player.state.splitStepBoostRemaining > 0.1) {
      markers.push({
        id: 'fw_split_ring',
        kind: 'split_step_ring',
        position: { x: this.player.state.position.x, z: this.player.state.position.z },
        radiusM: 0.78,
        color: this.player.state.splitStepBoostRemaining > 0.1 ? '#10b981' : '#38bdf8',
        labelZh: this.player.state.splitStepBoostRemaining > 0.1 ? '启动爆发!' : '按 SPACE!',
        active: true,
        pulsePhase: (this.elapsedSec * 4.5) % 1,
      });
    }

    this.markers = markers;
  }

  // ============================================================================
  // Mode 5: Tactics Lab — Playable Tactical Scenarios & Live Heat Zones
  // ============================================================================

  private stepTacticsLabMode(dt: number, input: InputCommand): void {
    const mission = this.activeTacticalMission;
    if (!mission || !this.drillProgress || this.drillProgress.isCompleted) return;

    const collisions = stepShuttlePhysics(this.shuttle, dt);
    this.handleShuttleCollisionSounds(collisions);

    // Waiting to start / reset next tactical rally attempt
    if (!this.tacticalRallyActive) {
      this.tacticalResetTimer -= dt;
      this.player.step(dt, {
        moveX: input.moveX,
        moveZ: input.moveZ,
        splitStepPressed: input.splitStepPressed,
        gripSelect: input.gripSelect,
        autoTarget: mission.initialFeed.playerStart,
        autoBlend: 0.75,
        onSound: (ev) => this.emitSound(ev),
      });
      this.opponent.step(dt, {
        moveX: 0,
        moveZ: 0,
        splitStepPressed: false,
        autoTarget: mission.initialFeed.opponentStart,
        autoBlend: 0.9,
      });

      if (this.tacticalResetTimer <= 0) {
        this.launchTacticalInitialFeed(mission);
      }
      return;
    }

    // Active tactical rally!
    const oppAI = this.aiOpponent.update(
      dt,
      this.flightId,
      this.shuttle,
      this.opponent.state,
      this.player.state
    );

    if (oppAI.imminentStrikeCue) {
      this.player.openSplitStepWindow(0.42);
    }

    this.player.step(dt, {
      moveX: input.moveX,
      moveZ: input.moveZ,
      splitStepPressed: input.splitStepPressed,
      gripSelect: input.gripSelect,
      shuttlePos: this.shuttle.position,
      onSound: (ev) => this.emitSound(ev),
    });

    this.opponent.step(dt, {
      moveX: 0,
      moveZ: 0,
      splitStepPressed: false,
      gripSelect: oppAI.preferredGrip,
      autoTarget: oppAI.moveTarget,
      autoBlend: 1,
      maxSpeedOverride: oppAI.maxSpeedMps,
      shuttlePos: this.shuttle.position,
      onSound: (ev) => this.emitSound(ev),
    });

    if (oppAI.shotToExecute) {
      this.executeAIShot('opponent', oppAI.shotToExecute, true);
    }

    // Player shot during tactical rally
    if (input.shotTrigger && this.shuttle.lastHitBy !== 'player' && this.playerHitCooldown <= 0) {
      const activeStep = mission.steps[this.tacticalStepIndex];
      const hitResult = this.tryExecutePlayerRallyShot(input.shotTrigger, input.aimDirection, {
        // Gentle aim assist toward active tactical target box in beginner mode
        overrideTarget:
          this.assistSettings.assistLevel === 'beginner' && activeStep?.targetBox
            ? {
                x: 0.5 * (activeStep.targetBox.minX + activeStep.targetBox.maxX),
                z: 0.5 * (activeStep.targetBox.minZ + activeStep.targetBox.maxZ),
              }
            : undefined,
      });

      if (hitResult && activeStep) {
        this.evaluateTacticalStepProgress(mission, activeStep, input.shotTrigger, hitResult.predictedLanding);
      }
    }

    // Check rally termination
    if (collisions.some((c) => c.type === 'floor_hit')) {
      const hitByPlayer = this.shuttle.lastHitBy === 'player';
      const lineCall = checkLineCall(this.shuttle.position.x, this.shuttle.position.z, {
        expectedSide: hitByPlayer ? 'opponent' : 'player',
      });
      const playerWonRally = (hitByPlayer && lineCall.isIn && !this.shuttle.hitNetFault) ||
        (!hitByPlayer && (!lineCall.isIn || this.shuttle.hitNetFault));

      // If player already reached the final step and won the rally -> tactical execution complete!
      if (playerWonRally && this.tacticalStepIndex >= mission.steps.length - 1) {
        this.completeTacticalSequenceAttempt(mission);
      } else {
        this.tacticalRallyActive = false;
        this.tacticalStepIndex = 0;
        this.tacticalResetTimer = 1.25;
        this.syncTacticalOverlays();
        this.emitSound({ type: playerWonRally ? 'point_win' : 'point_lose', intensity: 0.7 });
        this.emitCoachTip({
          severity: 'warning',
          category: 'tactics',
          titleZh: playerWonRally ? '得分但未完成战术套路！' : '战术中断，再来一回合！',
          messageZh: mission.steps[0]?.instructionZh ?? mission.briefingZh,
          correctionZh: mission.steps[0]?.hintZh,
        });
      }
    }
  }

  private launchTacticalInitialFeed(mission: TacticalMission): void {
    this.tacticalStepIndex = 0;
    this.tacticalRallyActive = true;
    this.aiOpponent.resetForPoint();
    this.player.openSplitStepWindow(0.45);

    const feed = buildCoachFeedShot({
      feedFrom: {
        x: mission.initialFeed.opponentStart.x,
        y: mission.initialFeed.shotType === 'smash' ? 2.55 : 2.15,
        z: mission.initialFeed.opponentStart.z,
      },
      targetPoint: mission.initialFeed.targetPoint,
      shotType: mission.initialFeed.shotType,
    });

    this.flightId += 1;
    launchShuttle(this.shuttle, feed.origin, feed.solution.velocity, {
      spinRate: feed.solution.spinRateRadSec,
      hitBy: 'opponent',
      shotType: feed.shotType,
    });
    this.opponent.triggerSwing(feed.shotType, feed.origin);
    this.emitSound({ type: shotTypeToSound(feed.shotType), intensity: 0.75 });
    this.syncTacticalOverlays();
  }

  private evaluateTacticalStepProgress(
    mission: TacticalMission,
    step: TacticalMission['steps'][number],
    shotType: ShotType,
    predictedLanding: CourtPoint
  ): void {
    if (!this.drillProgress) return;

    const landingZone = classifyCourtZone(predictedLanding.x, predictedLanding.z);
    const shotMatches = step.expectedShots.includes(shotType);
    const zoneMatches =
      (step.targetBox ? isPointInBox(predictedLanding, step.targetBox, 0.55) : false) ||
      step.targetZones.includes(landingZone);

    if (shotMatches && zoneMatches) {
      this.emitSound({ type: 'perfect_chime', intensity: 0.92 });
      const isFinalStep = this.tacticalStepIndex >= mission.steps.length - 1;

      if (isFinalStep) {
        this.completeTacticalSequenceAttempt(mission);
      } else {
        this.tacticalStepIndex += 1;
        const nextStep = mission.steps[this.tacticalStepIndex];
        this.drillProgress.tacticalStepIndex = this.tacticalStepIndex;
        this.drillProgress.phaseLabelZh = nextStep.titleZh;
        this.drillProgress.activePromptZh = nextStep.instructionZh;
        this.drillProgress.activeSubCueZh = nextStep.hintZh;
        this.drillProgress.expectedShot = nextStep.expectedShots[0];
        this.syncTacticalOverlays();
        this.callbacks.onTacticalStep?.(
          this.tacticalStepIndex,
          mission.steps.length,
          nextStep.hintZh,
          false
        );
      }
    } else if (!shotMatches) {
      this.emitCoachTip({
        severity: 'info',
        category: 'tactics',
        titleZh: `当前战术步骤：${step.titleZh}`,
        messageZh: step.instructionZh,
        correctionZh: step.hintZh,
      });
    }
  }

  private completeTacticalSequenceAttempt(mission: TacticalMission): void {
    if (!this.drillProgress) return;
    const repScore = Math.max(78, this.lastEvaluation?.score ?? 88);
    this.scoreSamples.push(repScore);

    this.drillProgress.currentRep += 1;
    this.drillProgress.successCount += 1;
    this.drillProgress.streak += 1;
    this.drillProgress.bestStreak = Math.max(this.drillProgress.bestStreak, this.drillProgress.streak);
    this.drillProgress.averageScore = Math.round(
      this.scoreSamples.reduce((a, b) => a + b, 0) / this.scoreSamples.length
    );

    this.emitSound({ type: 'point_win', intensity: 0.9 });
    this.emitSound({ type: 'crowd_cheer', intensity: 0.72 });
    this.callbacks.onTacticalStep?.(
      mission.steps.length,
      mission.steps.length,
      mission.postInsightZh,
      true
    );

    if (this.drillProgress.currentRep >= mission.targetCompletions) {
      this.tacticalRallyActive = false;
      this.finalizeDrill();
    } else {
      this.tacticalRallyActive = false;
      this.tacticalStepIndex = 0;
      this.tacticalResetTimer = 1.35;
      this.syncTacticalOverlays();
    }
  }

  private syncTacticalOverlays(): void {
    const mission = this.activeTacticalMission;
    if (!mission) {
      this.tacticalOverlays = [];
      return;
    }

    this.tacticalOverlays = mission.overlays.map((ov, idx) => ({
      ...ov,
      box: { ...ov.box },
      active: idx === this.tacticalStepIndex,
      arrows: ov.arrows?.map((a) => ({ ...a, from: { ...a.from }, to: { ...a.to } })),
    }));

    const activeStep = mission.steps[this.tacticalStepIndex];
    if (activeStep && this.drillProgress) {
      this.drillProgress.tacticalStepIndex = this.tacticalStepIndex;
      this.drillProgress.phaseLabelZh = activeStep.titleZh;
      this.drillProgress.activePromptZh = activeStep.instructionZh;
      this.drillProgress.activeSubCueZh = activeStep.hintZh;
      this.drillProgress.expectedShot = activeStep.expectedShots[0];
    }
  }

  // ============================================================================
  // Mode 6: BWF Singles Match Mode (5 / 11 / 21 Points + Hawk-Eye)
  // ============================================================================

  private positionAthletesForServe(): void {
    const st = this.matchEngine.getState();
    const serverScore = this.matchEngine.getServerScore();
    const playerPos =
      st.server === 'player'
        ? getServerStandingPosition('player', serverScore)
        : getReceiverStandingPosition('player', serverScore);
    const oppPos =
      st.server === 'opponent'
        ? getServerStandingPosition('opponent', serverScore)
        : getReceiverStandingPosition('opponent', serverScore);

    this.player.reset({ x: playerPos.x, z: playerPos.z }, st.server === 'player' ? 'backhand' : 'forehand');
    this.opponent.reset({ x: oppPos.x, z: oppPos.z }, st.server === 'opponent' ? 'backhand' : 'forehand');
    this.aiOpponent.resetForPoint();
    this.wasServeFlight = false;

    const holder = st.server === 'player' ? this.player.state.position : this.opponent.state.position;
    placeShuttleResting(this.shuttle, {
      x: holder.x + (st.server === 'player' ? 0.18 : -0.18),
      y: 1.04,
      z: holder.z + (st.server === 'player' ? -0.26 : 0.26),
    });
  }

  private stepMatchMode(dt: number, input: InputCommand): void {
    const score = this.matchEngine.getState();
    if (score.winner) {
      this.player.step(dt, { moveX: 0, moveZ: 0, splitStepPressed: false });
      this.opponent.step(dt, { moveX: 0, moveZ: 0, splitStepPressed: false });
      return;
    }

    // Pause between points before lining up next serve
    if (this.pointResetTimer > 0) {
      this.pointResetTimer -= dt;
      this.player.step(dt, { moveX: input.moveX * 0.4, moveZ: input.moveZ * 0.4, splitStepPressed: false });
      this.opponent.step(dt, { moveX: 0, moveZ: 0, splitStepPressed: false });
      if (this.pointResetTimer <= 0) {
        this.positionAthletesForServe();
      }
      return;
    }

    // Serve Phase
    if (score.isServing) {
      this.player.step(dt, {
        moveX: 0,
        moveZ: 0,
        splitStepPressed: input.splitStepPressed,
        gripSelect: input.gripSelect,
        lockInServeStance: true,
        onSound: (ev) => this.emitSound(ev),
      });
      this.opponent.step(dt, {
        moveX: 0,
        moveZ: 0,
        splitStepPressed: false,
        lockInServeStance: true,
      });

      if (score.server === 'player') {
        placeShuttleResting(this.shuttle, {
          x: this.player.state.position.x + 0.18,
          y: 1.04,
          z: this.player.state.position.z - 0.26,
        });

        // Accept either explicit serveTrigger OR standard shotTrigger (drop/net_spin => short serve; others => high serve)
        const trigger = input.serveTrigger ?? input.shotTrigger;
        if (trigger) {
          const serveType: 'serve_short' | 'serve_high' =
            trigger === 'serve_short' || trigger === 'drop' || trigger === 'net_spin'
              ? 'serve_short'
              : 'serve_high';
          this.handlePlayerServe(serveType, input.aimDirection, false);
        }
      } else {
        // AI Opponent Serve
        placeShuttleResting(this.shuttle, {
          x: this.opponent.state.position.x - 0.18,
          y: 1.04,
          z: this.opponent.state.position.z + 0.26,
        });
        const aiServe = this.aiOpponent.stepServe(dt, this.matchEngine.getServerScore(), this.opponent.state);
        if (aiServe) {
          this.wasServeFlight = true;
          this.player.openSplitStepWindow(0.45);
          this.executeAIShot('opponent', aiServe, true);
          this.matchEngine.onServeLaunched(aiServe.shotType, aiServe.solution.launchSpeedKmh);
        }
      }
      this.updateMatchCourtMarkers();
      return;
    }

    // Live Match Rally
    const collisions = stepShuttlePhysics(this.shuttle, dt);
    this.handleShuttleCollisionSounds(collisions);

    const oppAI = this.aiOpponent.update(
      dt,
      this.flightId,
      this.shuttle,
      this.opponent.state,
      this.player.state
    );

    if (oppAI.imminentStrikeCue) {
      this.player.openSplitStepWindow(0.44);
    }

    this.player.step(dt, {
      moveX: input.moveX,
      moveZ: input.moveZ,
      splitStepPressed: input.splitStepPressed,
      gripSelect: input.gripSelect,
      shuttlePos: this.shuttle.position,
      onSound: (ev) => this.emitSound(ev),
    });

    this.opponent.step(dt, {
      moveX: 0,
      moveZ: 0,
      splitStepPressed: false,
      gripSelect: oppAI.preferredGrip,
      autoTarget: oppAI.moveTarget,
      autoBlend: 1,
      maxSpeedOverride: oppAI.maxSpeedMps,
      shuttlePos: this.shuttle.position,
      onSound: (ev) => this.emitSound(ev),
    });

    if (oppAI.shotToExecute) {
      this.wasServeFlight = false;
      this.executeAIShot('opponent', oppAI.shotToExecute, true);
      this.matchEngine.onRallyStroke(
        'opponent',
        oppAI.shotToExecute.shotType,
        oppAI.shotToExecute.solution.launchSpeedKmh
      );
    }

    // Player stroke attempt
    if (input.shotTrigger && this.shuttle.lastHitBy !== 'player' && this.playerHitCooldown <= 0) {
      const shotRes = this.tryExecutePlayerRallyShot(input.shotTrigger, input.aimDirection);
      if (shotRes) {
        this.wasServeFlight = false;
        this.matchEngine.onRallyStroke('player', input.shotTrigger, shotRes.launchSpeedKmh);
      }
    }

    // Point resolution on floor landing
    if (collisions.some((c) => c.type === 'floor_hit')) {
      const lastHitter: AthleteSide =
        this.shuttle.lastHitBy === 'player' ? 'player' : 'opponent';
      const result = this.matchEngine.resolveFloorLanding(
        { x: this.shuttle.position.x, z: this.shuttle.position.z },
        lastHitter,
        this.shuttle.hitNetFault,
        this.wasServeFlight,
        this.shuttle.trail
      );

      this.latestHawkEye = result.hawkEye;
      if (result.hawkEye && result.isCloseCall) {
        this.callbacks.onHawkEyeReady?.(result.hawkEye);
      }

      if (result.winner === 'player') {
        this.emitSound({ type: 'point_win', intensity: 0.9 });
        if (result.summary.peakSpeedKmh >= 245 || result.summary.rallyLength >= 6) {
          this.emitSound({ type: 'crowd_cheer', intensity: 0.85 });
        }
      } else {
        this.emitSound({ type: 'point_lose', intensity: 0.78 });
        if (this.shuttle.hitNetFault || result.isCloseCall) {
          this.emitSound({ type: 'crowd_gasp', intensity: 0.72 });
        }
      }

      if (result.matchFinished) {
        this.emitSound({ type: 'whistle', intensity: 0.95 });
        this.emitSound({ type: 'crowd_cheer', intensity: 1.0 });
      } else {
        this.pointResetTimer = 1.4;
      }

      this.callbacks.onPointScored?.(result.summary, this.matchEngine.getSnapshot());
    }

    this.updateMatchCourtMarkers();
  }

  private updateMatchCourtMarkers(): void {
    const markers: CourtMarker[] = [];

    if (
      this.assistSettings.showLandingRing &&
      this.shuttle.isInFlight &&
      this.shuttle.lastHitBy !== 'player' &&
      this.shuttle.cachedPrediction
    ) {
      markers.push({
        id: 'match_drop_ring',
        kind: 'shuttle_drop_ring',
        position: {
          x: this.shuttle.cachedPrediction.landingPoint.x,
          z: this.shuttle.cachedPrediction.landingPoint.z,
        },
        radiusM: 0.48,
        color: '#f59e0b',
        active: true,
      });
    }

    if (this.player.state.splitStepWindow) {
      markers.push({
        id: 'match_split_ring',
        kind: 'split_step_ring',
        position: { x: this.player.state.position.x, z: this.player.state.position.z },
        radiusM: 0.72,
        color: '#38bdf8',
        active: true,
      });
    }

    this.markers = markers;
  }

  // ============================================================================
  // Shared Shot Execution, Biomechanical Evaluation & Drill Completion Helpers
  // ============================================================================

  private handlePlayerServe(
    serveType: 'serve_short' | 'serve_high',
    aimBias: CourtPoint,
    isDrill: boolean
  ): void {
    const serverScore = isDrill ? 0 : this.matchEngine.getServerScore();
    const box = getServiceBoxBounds('opponent', serverScore, false);
    const target = resolveShotTarget(serveType, aimBias, 'player', box);

    const origin: Vec3 = {
      x: this.player.state.position.x + 0.18,
      y: serveType === 'serve_short' ? 1.06 : 0.98, // BWF <= 1.15m compliant
      z: this.player.state.position.z - 0.28,
    };

    const { evaluation, solution } = evaluateAndSolvePlayerShot({
      shotType: serveType,
      athlete: this.player.state,
      shuttlePos: origin,
      timingOffsetMs: 0,
      reachDistanceM: 0.35,
      intendedTarget: target,
      assistSettings: this.assistSettings,
      diagnosticsFn: this.curriculumProvider.diagnoseShot
        ? (draft) => {
            const diag = this.curriculumProvider.diagnoseShot!(draft);
            return { feedbackZh: diag.feedbackZh, correctionZh: diag.correctionZh };
          }
        : undefined,
    });

    this.flightId += 1;
    this.wasServeFlight = true;
    launchShuttle(this.shuttle, origin, solution.velocity, {
      spinRate: solution.spinRateRadSec,
      hitBy: 'player',
      shotType: serveType,
    });

    this.player.triggerSwing(serveType, origin);
    this.playerHitCooldown = 0.35;
    this.lastEvaluation = evaluation;
    this.emitSound({ type: 'hit_serve', intensity: 0.8 });
    this.callbacks.onShotEvaluated?.(evaluation);

    if (!isDrill) {
      this.matchEngine.onServeLaunched(serveType, solution.launchSpeedKmh);
    }
  }

  private tryExecutePlayerRallyShot(
    shotType: ShotType,
    aimBias: CourtPoint,
    options?: { overrideTarget?: CourtPoint }
  ): { launchSpeedKmh: number; predictedLanding: CourtPoint } | null {
    const pPos = this.player.state.position;
    const sPos = this.shuttle.position;

    // Auto-grip assist in beginner mode (outside Grip Lab)
    if (
      this.mode !== 'grip_lab' &&
      this.assistSettings.autoGripAssist &&
      this.player.state.grip !== 'wrong_frying_pan'
    ) {
      this.player.setGrip(inferExpectedGrip(sPos, pPos, shotType, 'player'));
    }

    const intercept = this.getPlayerInterception();
    const maxReach =
      this.assistSettings.assistLevel === 'beginner'
        ? 2.75
        : this.assistSettings.assistLevel === 'pro'
          ? 1.98
          : 2.38;

    const horizDistNow = Math.hypot(sPos.x - pPos.x, sPos.z - pPos.z);
    const onPlayerReachSide = sPos.z > -0.18;
    const heightReachable = sPos.y >= 0.18 && sPos.y <= 3.35;

    // Evaluate whether shuttle is close enough in space & time to make racket contact
    const timeToOptimal = intercept ? intercept.time : 0;
    const canHitNow =
      onPlayerReachSide &&
      heightReachable &&
      horizDistNow <= maxReach &&
      Math.abs(timeToOptimal) <= (this.assistSettings.assistLevel === 'beginner' ? 0.42 : 0.32);

    if (!canHitNow) {
      // Crisp air swing (whoosh) — teaches spacing & timing without soft-locking!
      this.player.triggerSwing(shotType, null);
      this.playerHitCooldown = 0.24;
      this.emitSound({ type: 'whoosh', intensity: 0.65 });
      return null;
    }

    // Clamp contact point smoothly to realistic vertical reach
    const contactPoint: Vec3 = {
      x: sPos.x,
      y: Math.max(0.32, Math.min(2.94, sPos.y)),
      z: Math.max(0.28, sPos.z),
    };

    const timingOffsetMs = -timeToOptimal * 1000;
    const target = options?.overrideTarget ?? resolveShotTarget(shotType, aimBias, 'player');

    const { evaluation, solution } = evaluateAndSolvePlayerShot({
      shotType,
      athlete: this.player.state,
      shuttlePos: contactPoint,
      timingOffsetMs,
      reachDistanceM: horizDistNow,
      intendedTarget: target,
      assistSettings: this.assistSettings,
      diagnosticsFn: this.curriculumProvider.diagnoseShot
        ? (draft) => {
            const diag = this.curriculumProvider.diagnoseShot!(draft);
            return { feedbackZh: diag.feedbackZh, correctionZh: diag.correctionZh };
          }
        : undefined,
    });

    // Launch shuttle physically!
    this.flightId += 1;
    launchShuttle(this.shuttle, contactPoint, solution.velocity, {
      spinRate: solution.spinRateRadSec,
      hitBy: 'player',
      shotType,
    });

    const isJumpSmash = shotType === 'smash' && contactPoint.y >= 2.25;
    this.player.triggerSwing(shotType, contactPoint, {
      jumpSmash: isJumpSmash,
      lungeTo: contactPoint,
    });
    this.playerHitCooldown = 0.36;

    // Update grip tracking stats
    this.gripChecksTotal += 1;
    if (evaluation.gripMatch) this.gripChecksHit += 1;

    this.lastEvaluation = evaluation;

    // Sound effects scaled by velocity & timing grade
    const pan = Math.max(-1, Math.min(1, contactPoint.x / 3.05));
    const intensity = Math.max(0.45, Math.min(1.0, solution.launchSpeedKmh / 310));
    this.emitSound({ type: shotTypeToSound(shotType), intensity, pan });

    if (evaluation.grade === 'perfect') {
      this.emitSound({ type: 'perfect_chime', intensity: 0.85, pan });
    }

    // Emit actionable coach toast if something important needs correction
    if (
      evaluation.usedGrip === 'wrong_frying_pan' ||
      !evaluation.gripMatch ||
      evaluation.grade === 'early' ||
      evaluation.grade === 'late' ||
      (shotType === 'smash' && evaluation.contactHeightM < 2.05)
    ) {
      this.emitCoachTip({
        severity: evaluation.usedGrip === 'wrong_frying_pan' ? 'warning' : 'correction',
        category: !evaluation.gripMatch ? 'grip' : 'swing',
        titleZh:
          evaluation.usedGrip === 'wrong_frying_pan'
            ? '⚠️ 苍蝇拍错误握拍'
            : !evaluation.gripMatch
              ? '握拍切换提醒'
              : '击球生物力学诊断',
        messageZh: evaluation.feedbackZh,
        correctionZh: evaluation.correctionZh,
      });
    }

    this.callbacks.onShotEvaluated?.(evaluation);
    return {
      launchSpeedKmh: solution.launchSpeedKmh,
      predictedLanding: solution.predictedLanding,
    };
  }

  private executeAIShot(
    side: AthleteSide,
    decision: {
      shotType: ShotType;
      solution: { velocity: Vec3; spinRateRadSec: number; launchSpeedKmh: number };
      grip: GripType;
      jumpSmash: boolean;
      contactPoint: Vec3;
    },
    emitAudio: boolean
  ): void {
    const controller = side === 'opponent' ? this.opponent : this.player;
    controller.setGrip(decision.grip);
    controller.triggerSwing(decision.shotType, decision.contactPoint, {
      jumpSmash: decision.jumpSmash,
      lungeTo: decision.contactPoint,
    });

    this.flightId += 1;
    launchShuttle(this.shuttle, decision.contactPoint, decision.solution.velocity, {
      spinRate: decision.solution.spinRateRadSec,
      hitBy: side,
      shotType: decision.shotType,
    });

    if (emitAudio) {
      const pan = Math.max(-1, Math.min(1, decision.contactPoint.x / 3.05));
      const intensity = Math.max(0.4, Math.min(1.0, decision.solution.launchSpeedKmh / 320));
      this.emitSound({ type: shotTypeToSound(decision.shotType), intensity, pan });
    }
  }

  private advanceDrillRepFromEvaluation(): void {
    if (!this.drillProgress || !this.lastEvaluation) return;
    const score = this.lastEvaluation.score;
    this.scoreSamples.push(score);

    this.drillProgress.currentRep += 1;
    if (score >= 62) {
      this.drillProgress.successCount += 1;
      this.drillProgress.streak += 1;
      this.drillProgress.bestStreak = Math.max(this.drillProgress.bestStreak, this.drillProgress.streak);
    } else {
      this.drillProgress.streak = 0;
    }

    this.drillProgress.averageScore = Math.round(
      this.scoreSamples.reduce((a, b) => a + b, 0) / this.scoreSamples.length
    );
    this.drillProgress.splitStepHitRate = Number(this.player.getSplitStepHitRate().toFixed(2));
    this.drillProgress.gripAccuracyRate =
      this.gripChecksTotal > 0 ? this.gripChecksHit / this.gripChecksTotal : 1;

    if (this.drillProgress.currentRep >= this.drillProgress.totalReps) {
      this.finalizeDrill();
    }
  }

  private recordDrillRepFromLanding(landing: Vec3): void {
    if (!this.drillProgress) return;
    const dist = Math.hypot(
      landing.x - this.activeDrillTargetPoint.x,
      landing.z - this.activeDrillTargetPoint.z
    );
    const inBox = checkLineCall(landing.x, landing.z, {
      expectedSide: 'opponent',
      isServe: true,
      serverScore: 0,
    }).isIn;
    const score = inBox ? Math.round(Math.max(55, 100 - dist * 28)) : 28;
    this.scoreSamples.push(score);

    this.drillProgress.currentRep += 1;
    if (inBox) {
      this.drillProgress.successCount += 1;
      this.drillProgress.streak += 1;
      this.drillProgress.bestStreak = Math.max(this.drillProgress.bestStreak, this.drillProgress.streak);
      this.emitSound({ type: 'perfect_chime', intensity: 0.85 });
    } else {
      this.drillProgress.streak = 0;
      this.emitSound({ type: 'point_lose', intensity: 0.6 });
    }
    this.drillProgress.averageScore = Math.round(
      this.scoreSamples.reduce((a, b) => a + b, 0) / this.scoreSamples.length
    );

    if (this.drillProgress.currentRep >= this.drillProgress.totalReps) {
      this.finalizeDrill();
    }
  }

  private registerDrillMiss(reasonZh: string): void {
    if (!this.drillProgress) return;
    this.scoreSamples.push(20);
    this.drillProgress.currentRep += 1;
    this.drillProgress.streak = 0;
    this.drillProgress.averageScore = Math.round(
      this.scoreSamples.reduce((a, b) => a + b, 0) / this.scoreSamples.length
    );
    this.emitSound({ type: 'point_lose', intensity: 0.55 });
    this.emitCoachTip({
      severity: 'correction',
      category: this.mode === 'footwork_lab' ? 'footwork' : 'swing',
      titleZh: '漏球提醒',
      messageZh: reasonZh,
    });

    if (this.drillProgress.currentRep >= this.drillProgress.totalReps) {
      this.finalizeDrill();
    }
  }

  private finalizeDrill(): void {
    if (!this.drillProgress) return;
    const avg = this.drillProgress.averageScore;
    const thresholds = this.activeLesson?.starThresholds ??
      this.activeTacticalMission?.starThresholds ?? {
        oneStar: 55,
        twoStar: 75,
        threeStar: 88,
      };

    const stars: 0 | 1 | 2 | 3 =
      avg >= thresholds.threeStar
        ? 3
        : avg >= thresholds.twoStar
          ? 2
          : avg >= thresholds.oneStar
            ? 1
            : 0;

    this.drillProgress.isCompleted = true;
    this.drillProgress.earnedStars = stars;
    this.emitSound({ type: 'crowd_cheer', intensity: 0.85 });
    this.callbacks.onDrillCompleted?.({ ...this.drillProgress });
  }

  private handleShuttleCollisionSounds(
    collisions: Array<{ type: string; position: Vec3; impactSpeed: number }>
  ): void {
    for (const c of collisions) {
      const pan = Math.max(-1, Math.min(1, c.position.x / 3.05));
      if (c.type === 'net_cord_over' || c.type === 'net_hit' || c.type === 'net_post_hit') {
        this.emitSound({ type: 'net_cord', intensity: Math.min(1, 0.55 + c.impactSpeed * 0.04), pan });
      } else if (c.type === 'floor_hit') {
        this.emitSound({ type: 'floor_bounce', intensity: Math.min(1, 0.4 + c.impactSpeed * 0.06), pan });
      }
    }
  }

  private emitSound(event: SoundEvent): void {
    this.callbacks.onSoundEvent?.(event);
  }

  private emitCoachTip(tip: Omit<CoachTip, 'id' | 'timestampMs'>): void {
    this.callbacks.onCoachTip?.({
      ...tip,
      id: `sim_tip_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
      timestampMs: Date.now(),
    });
  }

  private getPlayerInterception(): InterceptionCandidate | null {
    if (!this.shuttle.isInFlight || this.shuttle.lastHitBy === 'player') return null;
    return findOptimalInterceptionPoint(
      this.shuttle.position,
      this.shuttle.velocity,
      'player',
      {
        preferredHeight: 2.2,
        minHeight: 0.45,
        maxHeight: 2.95,
        existingPrediction: this.shuttle.cachedPrediction,
        elapsedOffsetSec: this.shuttle.flightTime,
      }
    );
  }

  private computeHitTimingHud(): HitTimingHudState {
    const isInteractivePlay =
      this.mode === 'swing_lab' ||
      this.mode === 'footwork_lab' ||
      this.mode === 'tactics_lab' ||
      this.mode === 'match';

    if (!isInteractivePlay || this.ghostDemoActive || !this.assistSettings.showTimingIndicator) {
      return {
        visible: false,
        progress: 0,
        inSweetSpot: false,
        recommendedShot: null,
        recommendedGrip: null,
        shuttleHeightM: Number(this.shuttle.position.y.toFixed(2)),
      };
    }

    // Serve prompt when waiting to serve in Match mode
    if (this.mode === 'match' && this.matchEngine.getState().isServing && this.matchEngine.getState().server === 'player') {
      return {
        visible: true,
        progress: 0.88,
        inSweetSpot: true,
        recommendedShot: 'serve_short',
        recommendedGrip: 'backhand',
        shuttleHeightM: Number(this.shuttle.position.y.toFixed(2)),
      };
    }

    const intercept = this.getPlayerInterception();
    if (!intercept || intercept.time > 1.35) {
      return {
        visible: false,
        progress: 0,
        inSweetSpot: false,
        recommendedShot: null,
        recommendedGrip: null,
        shuttleHeightM: Number(this.shuttle.position.y.toFixed(2)),
      };
    }

    // Map remaining time [1.25s -> 0.0s] to progress [0 -> 0.88] (sweet spot 0.80..0.95)
    const rawProg = Math.max(0, Math.min(1, 0.88 - intercept.time * 0.72));
    const sweetTol = this.assistSettings.assistLevel === 'beginner' ? 0.22 : 0.14;
    const inSweetSpot = intercept.time <= sweetTol;
    const recShot = recommendShotForPosition(intercept.position, 'player');
    const recGrip = inferExpectedGrip(intercept.position, this.player.state.position, recShot, 'player');

    return {
      visible: true,
      progress: Number(rawProg.toFixed(3)),
      inSweetSpot,
      recommendedShot: recShot,
      recommendedGrip: recGrip,
      shuttleHeightM: Number(this.shuttle.position.y.toFixed(2)),
    };
  }

  private buildFrameState(): SimulationFrameState {
    return {
      timestampMs: Date.now(),
      elapsedSec: this.elapsedSec,
      mode: this.mode,
      paused: this.paused,
      slowMoScale: this.slowMoScale,
      shuttle: toShuttleFrameState(this.shuttle),
      player: this.player.getSnapshot(),
      opponent: this.opponent.getSnapshot(),
      markers: this.markers.map((m) => ({ ...m, position: { ...m.position } })),
      tacticalOverlays: this.tacticalOverlays.map((ov) => ({
        ...ov,
        box: { ...ov.box },
        arrows: ov.arrows?.map((a) => ({ ...a, from: { ...a.from }, to: { ...a.to } })),
      })),
      matchScore: this.mode === 'match' ? this.matchEngine.getSnapshot() : null,
      drillProgress: this.drillProgress ? { ...this.drillProgress } : null,
      hitTiming: this.computeHitTimingHud(),
      lastEvaluation: this.lastEvaluation ? { ...this.lastEvaluation } : null,
      hawkEye: this.latestHawkEye ? { ...this.latestHawkEye } : null,
      ghostDemoActive: this.ghostDemoActive,
      activeBiomechPhase: this.focusPhase ?? this.player.state.activeChainJoint,
      countdownSec: this.countdownSec,
    };
  }
}

function shotTypeToSound(shotType: ShotType): SoundEventType {
  switch (shotType) {
    case 'smash':
    case 'net_kill':
      return 'hit_smash';
    case 'clear':
    case 'lift':
      return 'hit_clear';
    case 'drop':
      return 'hit_drop';
    case 'drive':
      return 'hit_drive';
    case 'net_spin':
      return 'hit_net';
    case 'serve_short':
    case 'serve_high':
      return 'hit_serve';
  }
}
