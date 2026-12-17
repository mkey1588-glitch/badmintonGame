/**
 * 羽神学院 3D (ShuttleMaster 3D) — 智能教练诊断引擎 (Coach Diagnostics Engine)
 * 纯函数运动生物力学与战术诊断模块：接收击球评估、步法指标或回合统计，
 * 实时输出符合《羽毛球运动教程》与 BWF 教练员话术的精准中文纠错指令与表扬反馈。
 */

import type {
  CoachTip,
  CurriculumModuleId,
  GripType,
  ShotEvaluation,
  ShotType,
  TimingGrade,
} from '../types/game';
import { GRIP_SPECS } from './gripCurriculum';
import { SHOT_SPECS } from './swingCurriculum';

export type CoachDiagnosticCode =
  | 'frying_pan_grip'
  | 'grip_mismatch_backhand'
  | 'grip_mismatch_forehand'
  | 'grip_mismatch_panhandle'
  | 'grip_mismatch_bevel'
  | 'serve_height_fault'
  | 'contact_too_low_overhead'
  | 'contact_too_low_net_kill'
  | 'split_step_missed'
  | 'timing_miss'
  | 'timing_too_early'
  | 'timing_too_late'
  | 'pronation_weak'
  | 'landing_off_target'
  | 'excellent_smash'
  | 'excellent_shot'
  | 'solid_shot';

/** 供 shotSolver.ts 调用的击球诊断原始输入 */
export interface ShotDiagnosticInput {
  shotType: ShotType;
  grade: TimingGrade;
  score: number;
  shuttleSpeedKmh: number;
  contactHeightM: number;
  pronationScore: number;
  gripMatch: boolean;
  usedGrip: GripType;
  expectedGrip: GripType;
  timingOffsetMs: number;
  landingAccuracy: number;
  splitStepBonus: boolean;
  /** 可选：玩家击球时距理想击球点的横向/纵向距离（米），用于判断步法到位情况 */
  reachDistanceM?: number;
  /** 可选：击球瞬间平衡度 [0..100] */
  balance?: number;
}

/** 击球诊断输出（可直接填充 ShotEvaluation.feedbackZh / correctionZh） */
export interface ShotDiagnosticResult {
  code: CoachDiagnosticCode;
  severity: CoachTip['severity'];
  category: CurriculumModuleId;
  titleZh: string;
  feedbackZh: string;
  correctionZh: string;
}

/** 步法专项指标诊断输入 */
export interface FootworkDiagnosticInput {
  /** 启动步命中率 [0..1] */
  splitStepHitRate: number;
  /** 平均启动步时间偏差（毫秒，负为过早、正为过晚） */
  avgSplitStepOffsetMs?: number;
  /** 回中率 [0..1]（击球后及时回到中心回位点的比例） */
  baseRecoveryRate: number;
  /** 平均击球时距目标步法点距离（米） */
  avgArrivalErrorM?: number;
  /** 平均击球平衡度 [0..100] */
  avgBalance?: number;
  /** 是否属于上网弓箭步训练 */
  isFrontNetDrill?: boolean;
}

/** 多拍回合 / 比赛 / 训练综合诊断输入 */
export interface RallyDiagnosticInput {
  evaluations: ShotEvaluation[];
  splitStepHitRate?: number;
  baseRecoveryRate?: number;
  rallyLength?: number;
  wonRally?: boolean;
}

const OVERHEAD_SHOTS: ShotType[] = ['clear', 'drop', 'smash'];

/** 中文球种简称映射 */
export const SHOT_LABELS_ZH: Record<ShotType, string> = {
  clear: '高远球',
  drop: '吊球',
  smash: '杀球',
  drive: '平抽挡',
  net_spin: '网前搓放',
  lift: '网前挑球',
  net_kill: '网前扑球',
  serve_short: '反手发小球',
  serve_high: '正手高远发球',
};

/** 中文握拍简称映射 */
export const GRIP_LABELS_ZH: Record<GripType, string> = {
  forehand: '正手通用握拍',
  backhand: '反手拇指握拍',
  panhandle: '网前钳式握拍',
  bevel: '斜拍面过渡握拍',
  wrong_frying_pan: '苍蝇拍错误握拍',
};

/**
 * 核心击球诊断函数：按“危害与根因优先级”逐层检视握拍、发球合规、击球点高度、
 * 启动步、挥拍时机、内旋鞭打与落点精度，返回最精准的一针见血中文执教反馈。
 */
export function diagnoseShot(input: ShotDiagnosticInput): ShotDiagnosticResult {
  const shotName = SHOT_LABELS_ZH[input.shotType];
  const spec = SHOT_SPECS[input.shotType];
  const speedRounded = Math.round(input.shuttleSpeedKmh);
  const heightStr = input.contactHeightM.toFixed(2);

  // 1. 最高优先级：误用“苍蝇拍”错误握拍
  if (input.usedGrip === 'wrong_frying_pan') {
    return {
      code: 'frying_pan_grip',
      severity: 'warning',
      category: 'grip',
      titleZh: '苍蝇拍握拍警报',
      feedbackZh: '苍蝇拍握法锁死了小臂内旋，发力衰减高达 60%！',
      correctionZh:
        '请立即将拍框立直，按 Q 键切回正手通用握拍（虎口对准 2 号斜棱、掌心留空），避免甩大臂伤肩伤肘。',
    };
  }

  // 2. 挥空漏球
  if (input.grade === 'miss') {
    const splitHint = !input.splitStepBonus
      ? '启动偏慢导致步法未到位！请在对手挥拍触球瞬间按 Space 做微跳启动步。'
      : '请提前用并步抢到球后方，盯紧甜区提示环再果断出拍！';
    return {
      code: 'timing_miss',
      severity: 'correction',
      category: !input.splitStepBonus ? 'footwork' : 'swing',
      titleZh: '挥拍落空',
      feedbackZh: `${shotName}挥拍落空，未能精准捕捉击球点。`,
      correctionZh: splitHint,
    };
  }

  // 3. BWF 1.15m 发球高度红线违规检查
  if (
    (input.shotType === 'serve_short' || input.shotType === 'serve_high') &&
    input.contactHeightM > 1.15
  ) {
    return {
      code: 'serve_height_fault',
      severity: 'warning',
      category: 'swing',
      titleZh: '发球高度超 BWF 1.15m 红线',
      feedbackZh: `发球触球点达 ${heightStr}m，已高于 BWF 1.15m 法定上限！`,
      correctionZh:
        '依据 BWF 规则 9.1.6，发球击球瞬间整个羽毛球须低于 1.15 米；请略微降低持球手高度后再平稳出拍。',
    };
  }

  // 4. 握拍未及时切换诊断
  if (!input.gripMatch) {
    if (input.expectedGrip === 'backhand') {
      return {
        code: 'grip_mismatch_backhand',
        severity: 'correction',
        category: 'grip',
        titleZh: '反手握拍未切换',
        feedbackZh: `握拍未及时切换！当前为${GRIP_LABELS_ZH[input.usedGrip]}，反手${shotName}发力受阻。`,
        correctionZh:
          '反手来球需迅速按 E 键将拇指第一指节顶住拍柄 7 号宽面，掌心留空配合小臂外旋闪腕！',
      };
    }
    if (input.expectedGrip === 'panhandle') {
      return {
        code: 'grip_mismatch_panhandle',
        severity: 'correction',
        category: 'grip',
        titleZh: '网前扑球未切钳式短握',
        feedbackZh: '网前高点扑球未切钳式短握，挥拍力臂过长慢了半拍！',
        correctionZh:
          '抢网扑球请迅速按 R 键切至网前钳式短握（前移近锥盖、拍面正对球网），寸劲下压并急停防触网。',
      };
    }
    if (input.expectedGrip === 'bevel') {
      return {
        code: 'grip_mismatch_bevel',
        severity: 'correction',
        category: 'grip',
        titleZh: '反手后场未切斜拍面握拍',
        feedbackZh: '反手深后场来球已过肩线，常规握拍导致拍面偏斜！',
        correctionZh:
          '反手后场被动过渡请切至斜拍面握拍，将拇指微滑半格抵住 8 号斜棱，借外旋甩腕化解危机。',
      };
    }
    return {
      code: 'grip_mismatch_forehand',
      severity: 'correction',
      category: 'grip',
      titleZh: '正手通用握拍未归位',
      feedbackZh: `正手来球仍停留在${GRIP_LABELS_ZH[input.usedGrip]}，小臂内旋受限！`,
      correctionZh:
        '请立刻按 Q 键切回正手通用握拍，虎口对准 2 号斜棱、食指前探成扳机位再完成鞭打发力。',
    };
  }

  // 5. 高远/杀球/吊球击球点高度偏低诊断（教科书核心纠错！）
  const minOverheadHeight =
    input.shotType === 'smash'
      ? 2.15
      : input.shotType === 'clear'
        ? 2.1
        : 2.05;
  if (
    OVERHEAD_SHOTS.includes(input.shotType) &&
    input.contactHeightM < minOverheadHeight
  ) {
    return {
      code: 'contact_too_low_overhead',
      severity: 'correction',
      category: 'swing',
      titleZh: `${shotName}击球点偏低`,
      feedbackZh: `${shotName}击球点仅 ${heightStr}m，明显偏低（理想区间 ${spec.idealContactHeightM[0].toFixed(2)}–${spec.idealContactHeightM[1].toFixed(2)}m）！`,
      correctionZh:
        '击球点偏低！请提前用侧身并步到位，抬高肘部（肘高于肩），在右肩前上方最高点迎球鞭打！',
    };
  }

  // 6. 网前扑球击球点低于网带诊断
  if (input.shotType === 'net_kill' && input.contactHeightM < 1.54) {
    return {
      code: 'contact_too_low_net_kill',
      severity: 'correction',
      category: 'swing',
      titleZh: '扑球起拍偏晚',
      feedbackZh: `球已落至 ${heightStr}m（接近网带 1.524m）才强行扑球，极易下网！`,
      correctionZh:
        '看到对手放网冒高请立刻踩启动步蹬跨上网，在球高于网带 15–35cm 的制高点早扑；若已落低请果断改搓放或挑球。',
    };
  }

  // 7. 击球时机明显过早或过晚
  if (input.grade === 'early' || input.timingOffsetMs < -95) {
    const ms = Math.abs(Math.round(input.timingOffsetMs));
    return {
      code: 'timing_too_early',
      severity: 'correction',
      category: 'swing',
      titleZh: '出拍时机偏早',
      feedbackZh: `${shotName}挥拍提前了约 ${ms}ms，未能等球落入最佳甜区！`,
      correctionZh:
        '架拍后多稳半拍！眼睛盯紧球托进入绿色甜区瞬间再爆发内旋屈指锁腕。',
    };
  }

  if (input.grade === 'late' || input.timingOffsetMs > 95) {
    const ms = Math.round(input.timingOffsetMs);
    const splitExtra = !input.splitStepBonus
      ? '同时请在对手击球瞬间做微跳启动步抢出第一步！'
      : '请提前完成转体倒拍与抬肘，让球落在身体前上方再迎击！';
    return {
      code: 'timing_too_late',
      severity: 'correction',
      category: !input.splitStepBonus ? 'footwork' : 'swing',
      titleZh: '出拍滞后被动',
      feedbackZh: `${shotName}击球滞后约 ${ms}ms，击球点已落后于肩线！`,
      correctionZh: `出拍偏晚！${splitExtra}`,
    };
  }

  // 8. 启动步缺失且步法仓促 / 平衡度低
  if (
    !input.splitStepBonus &&
    ((input.reachDistanceM !== undefined && input.reachDistanceM > 1.05) ||
      (input.balance !== undefined && input.balance < 65) ||
      input.score < 74)
  ) {
    return {
      code: 'split_step_missed',
      severity: 'correction',
      category: 'footwork',
      titleZh: '启动步缺失导致到位仓促',
      feedbackZh: '启动偏慢！救球时重心不稳影响了回球质量。',
      correctionZh:
        '启动偏慢！请在对手挥拍触球瞬间按 Space 做双脚微跳启动步，借助肌肉牵张反射提速 45% 抢占先机！',
    };
  }

  // 9. 小臂内旋与屈指鞭打发力不充分（针对上手球和平抽）
  if (
    (OVERHEAD_SHOTS.includes(input.shotType) || input.shotType === 'drive') &&
    input.pronationScore < 66
  ) {
    return {
      code: 'pronation_weak',
      severity: 'correction',
      category: 'swing',
      titleZh: '内旋鞭打发力不足',
      feedbackZh: `${shotName}内旋效率仅 ${Math.round(input.pronationScore)} 分，初速 ${speedRounded} km/h 偏软。`,
      correctionZh:
        '请按“蹬地→转髋→转肩倒拍→抬肘→小臂内旋+屈指锁腕”发力！触球刹那由松握瞬间攥紧后三指，切忌僵硬甩大臂。',
    };
  }

  // 10. 落点偏离目标靶区
  if (input.landingAccuracy < 60) {
    return {
      code: 'landing_off_target',
      severity: 'info',
      category: 'tactics',
      titleZh: '落点精度可进一步收紧',
      feedbackZh: `${shotName}发力尚可（${speedRounded} km/h），但落点精准度 ${Math.round(input.landingAccuracy)}% 略偏。`,
      correctionZh: `配合 WASD 方向微调落点目标：${spec.keyCueZh}`,
    };
  }

  // 11. 高质量完美重杀表扬
  if (
    (input.shotType === 'smash' || input.shotType === 'net_kill') &&
    (input.grade === 'perfect' || input.score >= 88)
  ) {
    const splitTag = input.splitStepBonus ? '配合完美启动步抢点，' : '';
    return {
      code: 'excellent_smash',
      severity: 'praise',
      category: 'swing',
      titleZh: '雷霆鞭打重杀！',
      feedbackZh: `${splitTag}最高点 ${heightStr}m 爆发内旋鞭打，轰出 ${speedRounded} km/h 陡峭${shotName}！`,
      correctionZh: '动作教科书级！杀完球借剪刀跳惯性立即跟进半步防对手挡网。',
    };
  }

  // 12. 其他球种完美 / 极佳击球表扬
  if (input.grade === 'perfect' || input.score >= 86) {
    const extras: string[] = [];
    if (input.splitStepBonus) extras.push('启动步精准');
    if (input.pronationScore >= 85) extras.push('内旋锁腕干脆');
    if (input.landingAccuracy >= 85) extras.push('落点直钉死角');
    const highlight = extras.length > 0 ? `（${extras.join(' · ')}）` : '';
    return {
      code: 'excellent_shot',
      severity: 'praise',
      category: 'swing',
      titleZh: `教科书级${shotName}！`,
      feedbackZh: `极佳的${shotName}！触球高度 ${heightStr}m，球速 ${speedRounded} km/h${highlight}！`,
      correctionZh: '保持当前松握瞬锁的松弛感，触球后第一时间回中准备下一拍！',
    };
  }

  // 13. 良好达标击球（附带进阶提分微调建议）
  return {
    code: 'solid_shot',
    severity: 'info',
    category: 'swing',
    titleZh: `${shotName}稳定达标`,
    feedbackZh: `${shotName}完成度良好（${Math.round(input.score)} 分，球速 ${speedRounded} km/h，高度 ${heightStr}m）。`,
    correctionZh: input.splitStepBonus
      ? `进一步追求甜区中心出手，${GRIP_SPECS[input.expectedGrip].keyCueZh}`
      : '下一拍尝试在对手触球瞬间提前按 Space 做启动步，击球稳定性与评分将再升一档！',
  };
}

/**
 * 将已生成的 ShotEvaluation 转换为 UI 可直接推送的 CoachTip 对象。
 */
export function diagnoseShotEvaluation(evaluation: ShotEvaluation): CoachTip {
  const diag = diagnoseShot({
    shotType: evaluation.shotType,
    grade: evaluation.grade,
    score: evaluation.score,
    shuttleSpeedKmh: evaluation.shuttleSpeedKmh,
    contactHeightM: evaluation.contactHeightM,
    pronationScore: evaluation.pronationScore,
    gripMatch: evaluation.gripMatch,
    usedGrip: evaluation.usedGrip,
    expectedGrip: evaluation.expectedGrip,
    timingOffsetMs: evaluation.timingOffsetMs,
    landingAccuracy: evaluation.landingAccuracy,
    splitStepBonus: evaluation.splitStepBonus,
  });

  return {
    id: `diag_${diag.code}_${evaluation.timestampMs}`,
    severity: diag.severity,
    category: diag.category,
    titleZh: diag.titleZh,
    messageZh: diag.feedbackZh,
    correctionZh: diag.correctionZh,
    timestampMs: evaluation.timestampMs,
  };
}

/**
 * 步法专项指标诊断：评估启动步命中率、回中纪律、上网弓箭步制动与平衡度。
 */
export function diagnoseFootworkMetrics(
  metrics: FootworkDiagnosticInput,
): CoachTip {
  const now = Date.now();
  const splitPct = Math.round(metrics.splitStepHitRate * 100);
  const recoveryPct = Math.round(metrics.baseRecoveryRate * 100);

  if (metrics.splitStepHitRate < 0.5) {
    return {
      id: `fw_diag_split_${now}`,
      severity: 'correction',
      category: 'footwork',
      titleZh: '启动步触发率偏低',
      messageZh: `当前启动步命中率仅 ${splitPct}%，起步明显慢了半拍！`,
      correctionZh:
        '请在对手挥拍或发球机出球瞬间按 Space 微跳蓄能，让双腿借助牵张反射自动弹向来球方向。',
      timestampMs: now,
    };
  }

  if (
    metrics.avgSplitStepOffsetMs !== undefined &&
    Math.abs(metrics.avgSplitStepOffsetMs) > 140
  ) {
    const isEarly = metrics.avgSplitStepOffsetMs < 0;
    return {
      id: `fw_diag_offset_${now}`,
      severity: 'correction',
      category: 'footwork',
      titleZh: isEarly ? '启动步起跳偏早' : '启动步起跳偏晚',
      messageZh: isEarly
        ? `启动步平均提前了 ${Math.abs(Math.round(metrics.avgSplitStepOffsetMs))}ms，落地过早丧失了弹性回弹！`
        : `启动步平均滞后了 ${Math.round(metrics.avgSplitStepOffsetMs)}ms，球已飞过网才开始起步！`,
      correctionZh:
        '黄金节奏是“对手触球瞬间你双脚刚好微跳落地”，盯紧对手挥拍动作而非等球飞到半空再跳。',
      timestampMs: now,
    };
  }

  if (metrics.baseRecoveryRate < 0.6) {
    return {
      id: `fw_diag_recovery_${now}`,
      severity: 'correction',
      category: 'footwork',
      titleZh: '回中意识不足',
      messageZh: `击球后及时回中率仅 ${recoveryPct}%，容易被对手连续打空当！`,
      correctionZh:
        '记住“打完即回中”铁律：每一拍击球后立即蹬地返回中心点 (0, +3.35) 发光圆环，再衔接下一次启动步！',
      timestampMs: now,
    };
  }

  if (metrics.isFrontNetDrill && metrics.avgBalance !== undefined && metrics.avgBalance < 72) {
    return {
      id: `fw_diag_lunge_${now}`,
      severity: 'warning',
      category: 'footwork',
      titleZh: '上网弓箭步制动偏急',
      messageZh: `上网击球平衡度仅 ${Math.round(metrics.avgBalance)} 分，身体前冲惯性过大！`,
      correctionZh:
        '上网最后一大步务必脚跟先着地滚动制动、脚尖与膝盖同向且膝不超脚尖，稳住重心再柔和出手防伤膝。',
      timestampMs: now,
    };
  }

  if (metrics.splitStepHitRate >= 0.8 && metrics.baseRecoveryRate >= 0.8) {
    return {
      id: `fw_diag_elite_${now}`,
      severity: 'praise',
      category: 'footwork',
      titleZh: '职业级米字步法节奏！',
      messageZh: `启动步命中率 ${splitPct}%、回中率 ${recoveryPct}%，步法轻盈且覆盖极具统治力！`,
      correctionZh: '继续保持“启动微跳 → 精简步数到位 → 击球瞬间蹬回中心”的职业连贯韵律！',
      timestampMs: now,
    };
  }

  return {
    id: `fw_diag_steady_${now}`,
    severity: 'info',
    category: 'footwork',
    titleZh: '步法衔接稳步提升',
    messageZh: `启动步命中率 ${splitPct}%、回中率 ${recoveryPct}%，全场覆盖已初具节奏。`,
    correctionZh: '尝试进一步缩短到位后的停留时间，击球落地瞬间即同步蹬向中心回位点。',
    timestampMs: now,
  };
}

/**
 * 赛后 / 阶段训练综合诊断：扫描最近一组 ShotEvaluation 序列，提炼 1–3 条最具价值的针对性提升报告。
 */
export function diagnoseRallyPerformance(
  summary: RallyDiagnosticInput,
): CoachTip[] {
  const now = Date.now();
  const tips: CoachTip[] = [];
  const evals = summary.evaluations;

  if (evals.length === 0) {
    return [
      {
        id: `rally_empty_${now}`,
        severity: 'info',
        category: 'swing',
        titleZh: '准备开始实战评估',
        messageZh: '完成数拍击球后，智能教练将实时剖析你的握拍、动力链高度、启动步与战术选择。',
        timestampMs: now,
      },
    ];
  }

  // 1. 握拍准确率扫描
  const gripMatches = evals.filter((e) => e.gripMatch).length;
  const gripRate = gripMatches / evals.length;
  const fryingPanCount = evals.filter((e) => e.usedGrip === 'wrong_frying_pan').length;
  if (fryingPanCount > 0) {
    tips.push({
      id: `rally_fp_${now}`,
      severity: 'warning',
      category: 'grip',
      titleZh: '发现苍蝇拍握拍隐患',
      messageZh: `本阶段检测到 ${fryingPanCount} 次苍蝇拍错误握拍，严重制约爆发力并增加肩肘负担。`,
      correctionZh: '建议回到【握拍实验室】重温正手虎口对斜棱，彻底戒除死握宽面习惯。',
      timestampMs: now,
    });
  } else if (gripRate < 0.72) {
    tips.push({
      id: `rally_grip_${now}`,
      severity: 'correction',
      category: 'grip',
      titleZh: '多拍切拍速度有待提速',
      messageZh: `正反手与网前切拍匹配率 ${Math.round(gripRate * 100)}%，转换略显滞后。`,
      correctionZh: '挑战【0.6秒实战切拍反应关卡】，形成“松指捻柄”条件反射（Q 正手 / E 反手 / R 钳式）。',
      timestampMs: now,
    });
  }

  // 2. 上手球制高点扫描
  const overheadEvals = evals.filter((e) => OVERHEAD_SHOTS.includes(e.shotType));
  if (overheadEvals.length >= 2) {
    const avgHeight =
      overheadEvals.reduce((sum, e) => sum + e.contactHeightM, 0) /
      overheadEvals.length;
    if (avgHeight < 2.22) {
      tips.push({
        id: `rally_height_${now}`,
        severity: 'correction',
        category: 'swing',
        titleZh: '后场击球点整体偏低',
        messageZh: `高远/杀/吊平均触球高度仅 ${avgHeight.toFixed(2)}m，降低了进攻下压角与底线深度。`,
        correctionZh: '提前用侧身并步跑在球后方，架拍高肘迎球，目标将平均击球高度提升至 2.45m 以上！',
        timestampMs: now,
      });
    }
  }

  // 3. 启动步与回中扫描
  const derivedSplitRate =
    summary.splitStepHitRate ??
    evals.filter((e) => e.splitStepBonus).length / evals.length;
  if (derivedSplitRate < 0.55) {
    tips.push({
      id: `rally_split_${now}`,
      severity: 'correction',
      category: 'footwork',
      titleZh: '强化启动步抢占先机',
      messageZh: `启动步协同率 ${Math.round(derivedSplitRate * 100)}%，面对快节奏拉吊容易陷入被动。`,
      correctionZh: '牢记对手触球瞬间按 Space 做双脚微跳启动步，大幅提升米字六点起动速度。',
      timestampMs: now,
    });
  }

  // 4. 若整体表现出色，给出高光表扬
  const avgScore = evals.reduce((sum, e) => sum + e.score, 0) / evals.length;
  const maxSpeed = Math.max(...evals.map((e) => e.shuttleSpeedKmh));
  if (tips.length === 0 || avgScore >= 84) {
    tips.unshift({
      id: `rally_praise_${now}`,
      severity: 'praise',
      category: summary.wonRally ? 'tactics' : 'swing',
      titleZh: summary.wonRally ? '精彩制胜回合！' : '技术质量表现优异！',
      messageZh: `本阶段平均技术评分 ${Math.round(avgScore)} 分，切拍准确率 ${Math.round(gripRate * 100)}%，峰值球速 ${Math.round(maxSpeed)} km/h！`,
      correctionZh:
        avgScore >= 90
          ? '你的握拍、动力链与启动步已达高阶水准，欢迎向更高段位 BWF 生涯对手发起冲击！'
          : '保持稳定高点鞭打与回中节奏，继续打磨落点极致精度！',
      timestampMs: now,
    });
  }

  return tips.slice(0, 3);
}

/** 快捷错因文案字典（供 HUD 微提示 / 教案卡片静态引用） */
export function getQuickCoachCueForMistake(code: CoachDiagnosticCode): {
  titleZh: string;
  messageZh: string;
  correctionZh: string;
} {
  switch (code) {
    case 'frying_pan_grip':
      return {
        titleZh: '苍蝇拍握拍警示',
        messageZh: '苍蝇拍握法锁死小臂内旋，发力衰减 60% 且极易伤肩伤肘！',
        correctionZh: '立即把拍框竖直，虎口对准 2 号斜棱，食指前探成扳机位。',
      };
    case 'grip_mismatch_backhand':
      return {
        titleZh: '反手握拍未切换',
        messageZh: '握拍未及时切换！反手来球需迅速将拇指顶住拍柄宽面。',
        correctionZh: '按 E 键切反手拇指握拍，掌心留空借拇指顶推与小臂外旋闪腕。',
      };
    case 'contact_too_low_overhead':
      return {
        titleZh: '击球点偏低',
        messageZh: '击球点偏低！请提前用并步到位，在右肩前上方最高点击球。',
        correctionZh: '先侧身并步退至球后，抬肘高于肩，最高点爆发内旋鞭打。',
      };
    case 'split_step_missed':
      return {
        titleZh: '启动偏慢',
        messageZh: '启动偏慢！请在对手挥拍触球瞬间做微跳启动步。',
        correctionZh: '按 Space 触发双脚微跳启动步，激活牵张反射提速 45% 起动！',
      };
    case 'serve_height_fault':
      return {
        titleZh: '发球高于 1.15m',
        messageZh: '发球触球高度超出 BWF 1.15 米固定上限！',
        correctionZh: '放低持球手与引拍点，确保触球瞬间整体球体低于 1.15 米。',
      };
    default:
      return {
        titleZh: '规范技术要领',
        messageZh: '保持松握瞬锁、高点内旋与击球后第一时间回中。',
        correctionZh: '盯紧绿色击球甜区，把动力链五步连贯释放出来！',
      };
  }
}
