import type {
  AIDifficulty,
  AssistLevel,
  BiomechanicsJointId,
  CameraPreset,
  CourtZone,
  CurriculumModuleId,
  GripType,
  MatchPointTarget,
  PlayerMasteryStats,
  ShotType,
  TimingGrade,
} from '../types/game';

export const CAMERA_PRESET_ORDER: CameraPreset[] = [
  'broadcast',
  'pro_chase',
  'tactical_top',
  'action_closeup',
];

export const CAMERA_PRESET_LABELS: Record<CameraPreset, { zh: string; shortZh: string; en: string }> = {
  broadcast: { zh: 'BWF 赛事转播', shortZh: '转播视角', en: 'BROADCAST' },
  pro_chase: { zh: '职业后场追随', shortZh: '追随视角', en: 'PRO CHASE' },
  tactical_top: { zh: '战术高空鸟瞰', shortZh: '战术鸟瞰', en: 'TACTICAL TOP' },
  action_closeup: { zh: '生物力学近景', shortZh: '动作特写', en: 'BIOMECH' },
  grip_inspect: { zh: '握拍360°特写', shortZh: '握拍剖析', en: 'GRIP LAB' },
};

export const GRIP_META: Record<
  GripType,
  {
    nameZh: string;
    shortZh: string;
    keyHint: string;
    badgeColor: string;
    activeClass: string;
  }
> = {
  forehand: {
    nameZh: '正手通用握拍',
    shortZh: '正手',
    keyHint: 'Q',
    badgeColor: '#10b981',
    activeClass: 'border-emerald-400/70 bg-emerald-500/20 text-emerald-200 glow-emerald',
  },
  backhand: {
    nameZh: '反手拇指握拍',
    shortZh: '反手',
    keyHint: 'E',
    badgeColor: '#38bdf8',
    activeClass: 'border-sky-400/70 bg-sky-500/20 text-sky-200 glow-cyan',
  },
  panhandle: {
    nameZh: '网前钳式扑球',
    shortZh: '钳式',
    keyHint: 'R',
    badgeColor: '#f59e0b',
    activeClass: 'border-amber-400/70 bg-amber-500/20 text-amber-200 glow-amber',
  },
  bevel: {
    nameZh: '斜拍面过渡握',
    shortZh: '斜拍',
    keyHint: 'T',
    badgeColor: '#a78bfa',
    activeClass: 'border-violet-400/70 bg-violet-500/20 text-violet-200',
  },
  wrong_frying_pan: {
    nameZh: '苍蝇拍错误示范',
    shortZh: '错误握拍',
    keyHint: '!',
    badgeColor: '#f43f5e',
    activeClass: 'border-rose-500/80 bg-rose-500/20 text-rose-200 glow-crimson',
  },
};

export const SHOT_META: Record<
  ShotType,
  {
    nameZh: string;
    en: string;
    keyHint: string;
    color: string;
    shortDescZh: string;
  }
> = {
  clear: {
    nameZh: '高远球',
    en: 'CLEAR',
    keyHint: '左键 / J',
    color: '#38bdf8',
    shortDescZh: '高点满拍鞭打压底线',
  },
  drop: {
    nameZh: '吊球',
    en: 'DROP',
    keyHint: 'Shift+左键 / L',
    color: '#10b981',
    shortDescZh: '一致性动作轻切坠网前',
  },
  smash: {
    nameZh: '重杀',
    en: 'SMASH',
    keyHint: '右键 / K',
    color: '#f43f5e',
    shortDescZh: '最高点陡峭压腕爆杀',
  },
  drive: {
    nameZh: '平抽挡',
    en: 'DRIVE',
    keyHint: '5',
    color: '#f59e0b',
    shortDescZh: '胸前短发力抢中场节奏',
  },
  net_spin: {
    nameZh: '网前搓放',
    en: 'NET SPIN',
    keyHint: 'Shift+左键 / L',
    color: '#2dd4bf',
    shortDescZh: '展腕轻搓贴网翻滚',
  },
  lift: {
    nameZh: '网前挑球',
    en: 'LIFT',
    keyHint: '左键 / J',
    color: '#60a5fa',
    shortDescZh: '弓箭步低点闪腕挑后场',
  },
  net_kill: {
    nameZh: '网前扑杀',
    en: 'NET KILL',
    keyHint: '右键 / K',
    color: '#fb7185',
    shortDescZh: '短握抢高点果断下压',
  },
  serve_short: {
    nameZh: '反手网前发球',
    en: 'SHORT SERVE',
    keyHint: 'Shift+左键 / L',
    color: '#34d399',
    shortDescZh: '≤1.15m 贴网前发球线',
  },
  serve_high: {
    nameZh: '正手高远发球',
    en: 'HIGH SERVE',
    keyHint: '左键 / J',
    color: '#38bdf8',
    shortDescZh: '高弧线压单打后底线',
  },
};

export const ZONE_LABELS: Record<CourtZone, { zh: string; shortZh: string }> = {
  front_left: { zh: '前场左侧(反手网前)', shortZh: '前左网' },
  front_right: { zh: '前场右侧(正手网前)', shortZh: '前右网' },
  mid_left: { zh: '中场左侧(反手接杀)', shortZh: '中左区' },
  mid_right: { zh: '中场右侧(正手接杀)', shortZh: '中右区' },
  back_left: { zh: '后场左侧(头顶/反手)', shortZh: '后左底' },
  back_right: { zh: '后场右侧(正手底线)', shortZh: '后右底' },
  center: { zh: '中心防守回中点', shortZh: '回中点' },
};

export const TIMING_GRADE_STYLE: Record<
  TimingGrade,
  {
    labelZh: string;
    en: string;
    textClass: string;
    badgeClass: string;
    accentHex: string;
  }
> = {
  perfect: {
    labelZh: '完美鞭打!',
    en: 'PERFECT',
    textClass: 'text-amber-300 drop-shadow-[0_0_16px_rgba(251,191,36,0.75)]',
    badgeClass: 'border-amber-400/70 bg-amber-500/20 text-amber-200',
    accentHex: '#fbbf24',
  },
  great: {
    labelZh: '极佳击球',
    en: 'GREAT',
    textClass: 'text-emerald-300 drop-shadow-[0_0_14px_rgba(16,185,129,0.7)]',
    badgeClass: 'border-emerald-400/70 bg-emerald-500/20 text-emerald-200',
    accentHex: '#10b981',
  },
  good: {
    labelZh: '稳定回球',
    en: 'GOOD',
    textClass: 'text-sky-300',
    badgeClass: 'border-sky-400/60 bg-sky-500/20 text-sky-200',
    accentHex: '#38bdf8',
  },
  early: {
    labelZh: '挥拍过早',
    en: 'EARLY',
    textClass: 'text-orange-300',
    badgeClass: 'border-orange-400/60 bg-orange-500/20 text-orange-200',
    accentHex: '#fb923c',
  },
  late: {
    labelZh: '击球偏晚',
    en: 'LATE',
    textClass: 'text-rose-300',
    badgeClass: 'border-rose-400/60 bg-rose-500/20 text-rose-200',
    accentHex: '#fb7185',
  },
  miss: {
    labelZh: '漏球失误',
    en: 'MISS',
    textClass: 'text-rose-400',
    badgeClass: 'border-rose-500/70 bg-rose-500/25 text-rose-200',
    accentHex: '#f43f5e',
  },
};

export const BIOMECH_CHAIN_STAGES: Array<{
  order: 1 | 2 | 3 | 4 | 5;
  id: BiomechanicsJointId;
  shortZh: string;
  fullZh: string;
  en: string;
  accent: string;
}> = [
  { order: 1, id: 'feet_push', shortZh: '蹬地', fullZh: '① 蹬地转脚', en: 'PUSH', accent: '#10b981' },
  { order: 2, id: 'hip_turn', shortZh: '转髋', fullZh: '② 转髋领带', en: 'HIP', accent: '#2dd4bf' },
  { order: 3, id: 'shoulder_turn', shortZh: '转肩', fullZh: '③ 转肩倒拍', en: 'SHOULDER', accent: '#38bdf8' },
  { order: 4, id: 'elbow_lead', shortZh: '架肘', fullZh: '④ 抬肘领拍', en: 'ELBOW', accent: '#f59e0b' },
  { order: 5, id: 'forearm_pronation', shortZh: '内旋闪腕', fullZh: '⑤ 内旋闪腕', en: 'PRONATE', accent: '#f43f5e' },
];

export const CURRICULUM_PILLARS: Array<{
  id: CurriculumModuleId;
  stepNo: string;
  titleZh: string;
  subtitleZh: string;
  en: string;
  accentHex: string;
  badgeClass: string;
}> = [
  {
    id: 'grip',
    stepNo: '01',
    titleZh: '握拍基础',
    subtitleZh: '八面拍柄解剖 · 虎口与切拍转换',
    en: 'GRIP ANATOMY',
    accentHex: '#10b981',
    badgeClass: 'text-emerald-300 border-emerald-400/40 bg-emerald-500/15',
  },
  {
    id: 'swing',
    stepNo: '02',
    titleZh: '生物力学挥拍',
    subtitleZh: '五段动力链鞭打 · 七大核心击球',
    en: 'BIOMECHANICS',
    accentHex: '#38bdf8',
    badgeClass: 'text-sky-300 border-sky-400/40 bg-sky-500/15',
  },
  {
    id: 'footwork',
    stepNo: '03',
    titleZh: '启动与米字步法',
    subtitleZh: '启动步牵张反射 · 六点高效回中',
    en: 'FOOTWORK',
    accentHex: '#f59e0b',
    badgeClass: 'text-amber-300 border-amber-400/40 bg-amber-500/15',
  },
  {
    id: 'tactics',
    stepNo: '04',
    titleZh: '实战战术思维',
    subtitleZh: '拉吊突击 · 控网抢攻 · 四角打回头',
    en: 'TACTICS',
    accentHex: '#a78bfa',
    badgeClass: 'text-violet-300 border-violet-400/40 bg-violet-500/15',
  },
  {
    id: 'match',
    stepNo: '05',
    titleZh: 'BWF 锦标赛实战',
    subtitleZh: '四级生涯对手 · 鹰眼挑战 · 21分赛制',
    en: 'WORLD TOUR',
    accentHex: '#f43f5e',
    badgeClass: 'text-rose-300 border-rose-400/40 bg-rose-500/15',
  },
];

export const ASSIST_LEVEL_META: Record<
  AssistLevel,
  { nameZh: string; descZh: string; badgeClass: string }
> = {
  beginner: {
    nameZh: '新手辅助',
    descZh: '自动握拍 + 宽松时机 + 轨迹落点全提示',
    badgeClass: 'border-emerald-400/50 bg-emerald-500/15 text-emerald-200',
  },
  standard: {
    nameZh: '标准进阶',
    descZh: '保留战术落点与时机条，完整检验握拍与步法',
    badgeClass: 'border-sky-400/50 bg-sky-500/15 text-sky-200',
  },
  pro: {
    nameZh: '专业手控',
    descZh: '全手动切拍与走位，精准甜点判定，最高杀球奖励',
    badgeClass: 'border-amber-400/50 bg-amber-500/15 text-amber-200',
  },
};

export const DIFFICULTY_META: Record<
  AIDifficulty,
  { tierLabel: string; badgeClass: string; accent: string }
> = {
  novice: {
    tierLabel: 'TIER 1 · 俱乐部新手',
    badgeClass: 'border-emerald-400/50 bg-emerald-500/15 text-emerald-200',
    accent: '#10b981',
  },
  provincial: {
    tierLabel: 'TIER 2 · 省队青训',
    badgeClass: 'border-sky-400/50 bg-sky-500/15 text-sky-200',
    accent: '#38bdf8',
  },
  national: {
    tierLabel: 'TIER 3 · 国家一队',
    badgeClass: 'border-amber-400/50 bg-amber-500/15 text-amber-200',
    accent: '#f59e0b',
  },
  world_tour: {
    tierLabel: 'TIER 4 · 超级1000冠军',
    badgeClass: 'border-rose-400/60 bg-rose-500/20 text-rose-200',
    accent: '#f43f5e',
  },
};

export const POINT_TARGET_OPTIONS: Array<{ value: MatchPointTarget; labelZh: string; subZh: string }> = [
  { value: 5, labelZh: '5 分快局', subZh: '约 2 分钟热身' },
  { value: 11, labelZh: '11 分进阶', subZh: '节奏紧凑对抗' },
  { value: 21, labelZh: '21 分标准赛', subZh: 'BWF 正式赛制' },
];

export function getMasteryRank(overallScore: number): {
  titleZh: string;
  en: string;
  badgeClass: string;
  nextThreshold: number;
} {
  if (overallScore >= 85) {
    return {
      titleZh: '羽神·超级1000大师',
      en: 'SUPER 1000 MASTER',
      badgeClass: 'border-amber-400/70 bg-amber-500/20 text-amber-200 glow-amber',
      nextThreshold: 100,
    };
  }
  if (overallScore >= 65) {
    return {
      titleZh: '国家健将级',
      en: 'NATIONAL ELITE',
      badgeClass: 'border-rose-400/60 bg-rose-500/15 text-rose-200',
      nextThreshold: 85,
    };
  }
  if (overallScore >= 42) {
    return {
      titleZh: '省队主力级',
      en: 'PROVINCIAL PRO',
      badgeClass: 'border-sky-400/60 bg-sky-500/15 text-sky-200',
      nextThreshold: 65,
    };
  }
  if (overallScore >= 22) {
    return {
      titleZh: '俱乐部进阶',
      en: 'CLUB CONTENDER',
      badgeClass: 'border-emerald-400/60 bg-emerald-500/15 text-emerald-200',
      nextThreshold: 42,
    };
  }
  return {
    titleZh: '学院新秀',
    en: 'ACADEMY ROOKIE',
    badgeClass: 'border-slate-400/40 bg-slate-500/15 text-slate-200',
    nextThreshold: 22,
  };
}

export const MASTERY_AXIS_LABELS: Array<{
  key: keyof PlayerMasteryStats;
  labelZh: string;
  en: string;
}> = [
  { key: 'grip', labelZh: '握拍', en: 'GRIP' },
  { key: 'swing', labelZh: '挥拍', en: 'SWING' },
  { key: 'footwork', labelZh: '步法', en: 'FOOT' },
  { key: 'tactics', labelZh: '战术', en: 'TACTIC' },
  { key: 'netPlay', labelZh: '网前', en: 'NET' },
  { key: 'power', labelZh: '力量', en: 'POWER' },
];
