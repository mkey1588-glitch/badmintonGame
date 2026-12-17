/**
 * 羽神学院 3D (ShuttleMaster 3D) — BWF 生涯进阶与 4 级对手档案 (Match Tiers)
 * 涵盖俱乐部新手 → 省队青训 → 国家一队 → 世界超级 1000 冠军（安赛龙风格）四阶试炼。
 */

import type { AIDifficulty, LessonSpec, OpponentProfile } from '../types/game';

/** 4 级 BWF 生涯对手完整档案与 AI 行为参数 */
export const OPPONENT_PROFILES: Record<AIDifficulty, OpponentProfile> = {
  novice: {
    id: 'opp_lin_xiaoyu',
    difficulty: 'novice',
    tier: 1,
    nameZh: '林小羽',
    titleZh: '俱乐部新星 · 慢节奏高球陪练',
    clubOrRankZh: '市羽协业余三级 · 俱乐部积分 1,280',
    avatarColor: '#10b981',
    jerseyColor: '#059669',
    accentColor: '#34d399',
    playStyleZh: '以中慢节奏高远球对拉为主，偶尔尝试直线轻吊，进攻火力柔和，非常适合检验正手握拍与基础高远球压底线能力。',
    strengthsZh: [
      '中路高远球回球稳定，有耐心打多拍基础相持',
      '发球规矩，节奏平稳清晰，适合新手读球练手',
    ],
    weaknessZh:
      '后场反手底角（远端右角）移动偏慢且回球经常不到半场；面对突然的贴网吊球启动延迟明显，易挑出半场机会球。',
    scoutingTipZh:
      '教练球探报告：无需急于强行发力，先用标准正手通用握拍稳拉 2 拍底线高远球，再轻吊一拍网前即可轻松逼出重杀机会！',
    stats: {
      speed: 48,
      power: 44,
      precision: 52,
      deception: 30,
      defense: 46,
      stamina: 62,
    },
    aiParams: {
      reactionMs: 360,
      moveSpeedMps: 4.15,
      errorRate: 0.16,
      smashAggression: 0.22,
      netControl: 0.42,
      backhandWeakness: 0.72,
      staminaDrainRate: 1.15,
    },
  },

  provincial: {
    id: 'opp_chen_ruifeng',
    difficulty: 'provincial',
    tier: 2,
    nameZh: '陈锐锋',
    titleZh: '省队青训主力 · 拉吊控网派',
    clubOrRankZh: '省级青年队一队 · 全国青年积分 Top 32',
    avatarColor: '#38bdf8',
    jerseyColor: '#0284c7',
    accentColor: '#7dd3fc',
    playStyleZh: '精通经典拉吊结合与网前贴网搓放，擅长利用大对角前后调动消耗对手体能，是对你启动步与米字六点步法的最佳试金石。',
    strengthsZh: [
      '高吊结合落点刁钻，善于逼迫对手前后 6 米折返跑',
      '网前手感细腻，一旦你放网偏高就会迅速抢网扑球',
    ],
    weaknessZh:
      '绝对重杀爆发力中等，面对高质量接杀挡网与平抽容易失去进攻连贯；连续遭受高速反手底角压制时体能与回球质量会明显滑坡。',
    scoutingTipZh:
      '教练球探报告：盯紧他挥拍瞬间做好启动步（Space），切忌每次打完呆在后场！用高质量深挑与反手底角连压打乱他的控网节奏！',
    stats: {
      speed: 72,
      power: 68,
      precision: 76,
      deception: 64,
      defense: 70,
      stamina: 78,
    },
    aiParams: {
      reactionMs: 245,
      moveSpeedMps: 5.15,
      errorRate: 0.095,
      smashAggression: 0.48,
      netControl: 0.72,
      backhandWeakness: 0.45,
      staminaDrainRate: 0.92,
    },
  },

  national: {
    id: 'opp_lu_mingyuan',
    difficulty: 'national',
    tier: 3,
    nameZh: '陆明远',
    titleZh: '国家一队尖兵 · 变速突击派',
    clubOrRankZh: '国家羽毛球一队 · BWF 世界排名 #14',
    avatarColor: '#f59e0b',
    jerseyColor: '#b45309',
    accentColor: '#fbbf24',
    playStyleZh: '中场平抽挡节奏窒息、善用头顶区停顿假动作与突然加速起跳重杀，一旦拿到半场机会绝不手软，全面考验你的接杀防守反击与极限切拍速度！',
    strengthsZh: [
      '极快的中前场连贯突击速度，随时在平高相持中突然变速重杀',
      '头顶假动作滑板劈吊隐蔽性极强，专抓对手提前移动重心',
      '防守反抽犀利，稍有质量欠佳的下压球就会被直接反抽空当',
    ],
    weaknessZh:
      '高强度变速突击体能消耗较大，长多拍四角拉锯后后段失误率略微上升；全力跟进抢网时，后场头顶极深底角会出现瞬时防线空隙。',
    scoutingTipZh:
      '教练球探报告：中场平抽务必举拍胸前秒切反手拇指握拍！面对他的连杀切勿盲目送半场挑球，坚决分边挡网与斜线平抽打断他的连攻节奏！',
    stats: {
      speed: 86,
      power: 88,
      precision: 85,
      deception: 84,
      defense: 82,
      stamina: 85,
    },
    aiParams: {
      reactionMs: 165,
      moveSpeedMps: 6.05,
      errorRate: 0.055,
      smashAggression: 0.74,
      netControl: 0.84,
      backhandWeakness: 0.24,
      staminaDrainRate: 0.78,
    },
  },

  world_tour: {
    id: 'opp_viktor_axelsen_style',
    difficulty: 'world_tour',
    tier: 4,
    nameZh: '维克托（安赛龙风格）',
    titleZh: '世界超级1000冠军 · 全场制霸大魔王',
    clubOrRankZh: 'BWF 世界羽联超级1000冠军 · 世界排名 No.1',
    avatarColor: '#ef4444',
    jerseyColor: '#991b1b',
    accentColor: '#f87171',
    playStyleZh: '1.94 米身高制高点赋予无解陡峭点杀与极限大角度劈吊，叠加铜墙铁壁般大跨步防守与致命滚网搓球——羽神学院 3A 终极殿堂级试炼！',
    strengthsZh: [
      '超凡制高点陡峭重杀（峰值 370+ km/h），精准贴边线砸落令防守窒息',
      '大长腿覆盖面积惊人，几乎没有常规防守死角，反手过渡质量极高',
      '网前滚网小球与后场突击无缝衔接，极少出现无谓失误',
    ],
    weaknessZh:
      '近身追身球（右肩与胸腹夹角）与极限贴网二次回放会迫使其降低重心；只有结合高质量四角拉锯 + 打回头 + 零破绽启动步，才能撕开其冠军防线。',
    scoutingTipZh:
      '终极冠军球探报告：高远球必须彻底压进底线最后 80cm 防止其起跳重杀！善用贴网搓放夺网权，接杀时坚决打大角度斜线分边，等待完美制高点再予致命一击！',
    stats: {
      speed: 95,
      power: 98,
      precision: 96,
      deception: 92,
      defense: 94,
      stamina: 95,
    },
    aiParams: {
      reactionMs: 105,
      moveSpeedMps: 6.75,
      errorRate: 0.028,
      smashAggression: 0.88,
      netControl: 0.94,
      backhandWeakness: 0.12,
      staminaDrainRate: 0.62,
    },
  },
};

/** 按生涯晋级顺序排列的 4 级对手列表 */
export const MATCH_TIERS: OpponentProfile[] = [
  OPPONENT_PROFILES.novice,
  OPPONENT_PROFILES.provincial,
  OPPONENT_PROFILES.national,
  OPPONENT_PROFILES.world_tour,
];

/** 模块五：BWF 生涯锦标赛进阶里程碑课程（供学院路径展示） */
export const MATCH_LESSONS: LessonSpec[] = MATCH_TIERS.map((opp) => ({
  id: `match_tier_${opp.difficulty}`,
  moduleId: 'match',
  order: opp.tier,
  titleZh: `第 ${opp.tier} 阶挑战：${opp.nameZh}`,
  subtitleZh: `${opp.titleZh} · ${opp.clubOrRankZh}`,
  difficulty: (opp.tier + 1) as 2 | 3 | 4 | 5,
  estimatedMinutes: 8,
  mode: 'match',
  summaryZh: `${opp.playStyleZh} ${opp.scoutingTipZh}`,
  textbookRefZh: `BWF Singles Championship Tier ${opp.tier} · 官方单打 21/11 分制与鹰眼判罚规则`,
  objectivesZh: [
    `运用所学握拍、动力链挥拍、启动步与单打战术击败 ${opp.nameZh}`,
    `针对对手弱点：${opp.weaknessZh}`,
    '遵守 BWF 偶数分右区、奇数分左区发球站位与 1.15m 发球规范',
  ],
  steps: [
    {
      id: `match_${opp.difficulty}_scout`,
      titleZh: `赛前球探：剖析 ${opp.nameZh}`,
      instructionZh: `${opp.playStyleZh} 关键突破口：${opp.weaknessZh}`,
      coachCueZh: opp.scoutingTipZh,
      cameraPreset: 'broadcast',
    },
  ],
  starThresholds: { oneStar: 60, twoStar: 80, threeStar: 92 },
  masteryRewards: {
    tactics: opp.tier * 5,
    footwork: opp.tier * 4,
    swing: opp.tier * 4,
    power: opp.tier * 3,
  },
}));

/** 根据难度枚举获取对手档案 */
export function getOpponentByDifficulty(
  difficulty: AIDifficulty,
): OpponentProfile {
  return OPPONENT_PROFILES[difficulty];
}

/** 根据对手 ID 获取对手档案 */
export function getOpponentById(id: string): OpponentProfile | undefined {
  return MATCH_TIERS.find((o) => o.id === id);
}
