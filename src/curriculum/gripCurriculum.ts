/**
 * 羽神学院 3D (ShuttleMaster 3D) — 握拍教学体系 (Grip Curriculum)
 * 依据《羽毛球运动教程》与 BWF Coach Education Level 1–2 标准编写。
 *
 * 八角拍柄棱面坐标系（面向拍底盖、拍框竖立如握手姿势）：
 * - Bevel 1 (0°):   顶窄棱（与拍框上沿对齐）
 * - Bevel 2 (45°):  右上斜棱（正手通用握拍虎口核心基准棱）
 * - Bevel 3 (90°):  右侧宽面（与拍面平行，食指扳机位支撑面）
 * - Bevel 4 (135°): 右下斜棱
 * - Bevel 5 (180°): 底窄棱（与拍框下沿对齐）
 * - Bevel 6 (225°): 左下斜棱
 * - Bevel 7 (270°): 左侧宽面（反手拇指第一指节正顶发力宽面）
 * - Bevel 8 (315°): 左上斜棱（斜拍面过渡握拍拇指基准棱）
 */

import type {
  GripQuickDrawPrompt,
  GripSpec,
  GripType,
  HandleBevelSpec,
  LessonSpec,
  ShotType,
} from '../types/game';

/** 标准八角形羽毛球拍柄 8 个棱面几何定义 */
export const HANDLE_BEVELS: HandleBevelSpec[] = [
  {
    bevel: 1,
    nameZh: '1号 顶窄棱',
    nameEn: 'Top Narrow Edge',
    roleZh: '拍框竖立时的顶部基准窄棱，用于校准拍面垂直度',
    angleDeg: 0,
    isWideFace: false,
    highlightColor: '#38bdf8',
  },
  {
    bevel: 2,
    nameZh: '2号 右上斜棱',
    nameEn: 'Upper-Right Diagonal Bevel',
    roleZh: '正手通用握拍“虎口 V 字”核心对准棱（Bevel 2–3 交界）',
    angleDeg: 45,
    isWideFace: false,
    highlightColor: '#10b981',
  },
  {
    bevel: 3,
    nameZh: '3号 右侧宽面',
    nameEn: 'Right Wide Face',
    roleZh: '正手食指斜压扳机位与网前钳式扑球主施力宽面',
    angleDeg: 90,
    isWideFace: true,
    highlightColor: '#22c55e',
  },
  {
    bevel: 4,
    nameZh: '4号 右下斜棱',
    nameEn: 'Lower-Right Diagonal Bevel',
    roleZh: '中指、无名指与小指屈指锁腕时的内收支点棱',
    angleDeg: 135,
    isWideFace: false,
    highlightColor: '#64748b',
  },
  {
    bevel: 5,
    nameZh: '5号 底窄棱',
    nameEn: 'Bottom Narrow Edge',
    roleZh: '后三指指根环绕区，松握时须与掌心保持空隙',
    angleDeg: 180,
    isWideFace: false,
    highlightColor: '#64748b',
  },
  {
    bevel: 6,
    nameZh: '6号 左下斜棱',
    nameEn: 'Lower-Left Diagonal Bevel',
    roleZh: '小鱼际与无名指侧方过渡面，保持手腕灵活外展',
    angleDeg: 225,
    isWideFace: false,
    highlightColor: '#64748b',
  },
  {
    bevel: 7,
    nameZh: '7号 左侧宽面',
    nameEn: 'Left Wide Face',
    roleZh: '反手拇指握拍时拇指第一指节正顶发力的核心宽面',
    angleDeg: 270,
    isWideFace: true,
    highlightColor: '#f59e0b',
  },
  {
    bevel: 8,
    nameZh: '8号 左上斜棱',
    nameEn: 'Upper-Left Diagonal Bevel',
    roleZh: '斜拍面过渡握拍拇指顶靠棱与正手拇指轻搭区',
    angleDeg: 315,
    isWideFace: false,
    highlightColor: '#a855f7',
  },
];

/** 为指定握拍生成高亮后的八角棱面配置 */
function buildBevelsWithHighlights(
  highlights: Partial<Record<1 | 2 | 3 | 4 | 5 | 6 | 7 | 8, string>>,
): HandleBevelSpec[] {
  return HANDLE_BEVELS.map((b) => ({
    ...b,
    highlightColor: highlights[b.bevel] ?? '#334155',
  }));
}

/** 5 大握拍技术规范（4 种标准实战握拍 + 1 种典型错误示范） */
export const GRIP_SPECS: Record<GripType, GripSpec> = {
  forehand: {
    id: 'forehand',
    nameZh: '正手通用握拍',
    nameEn: 'Forehand V-Grip (Basic Grip)',
    subtitleZh: '羽毛球一切技术之母：虎口对斜棱、食指扳机位、松握瞬锁',
    vWebBevel: '虎口 V 字对准 2 号右上斜棱（Bevel 2–3 交界棱线），拍框竖直如自然握手',
    thumbBevel: 8,
    indexBevel: 3,
    palmGapRequired: true,
    gripLengthRatio: 0.22,
    racketFaceAngleDeg: 0,
    bevels: buildBevelsWithHighlights({
      2: '#10b981',
      3: '#34d399',
      8: '#38bdf8',
      5: '#475569',
    }),
    fingerPlacements: [
      {
        finger: 'web_v',
        labelZh: '虎口 V 字基准线',
        targetBevel: 2,
        pressureLevel: 'anchor',
        noteZh: '虎口正对 Bevel 2 斜棱（靠 2–3 交界），确保挥拍时小臂拥有最大内旋角度',
        positionRatio: 0.42,
      },
      {
        finger: 'index',
        labelZh: '食指（扳机位）',
        targetBevel: 3,
        pressureLevel: 'anchor',
        noteZh: '食指第二指节略微前伸斜扣在 3 号宽面上，与中指间留出约一指空隙，如扣动扳机',
        positionRatio: 0.56,
      },
      {
        finger: 'thumb',
        labelZh: '拇指（轻搭稳拍）',
        targetBevel: 8,
        pressureLevel: 'light',
        noteZh: '拇指自然斜贴于 8 号斜棱，与中指前端相对形成稳定支点，切忌死死顶住宽面',
        positionRatio: 0.46,
      },
      {
        finger: 'middle',
        labelZh: '中指（主扣发力）',
        targetBevel: 4,
        pressureLevel: 'lock',
        noteZh: '引拍时放松留空，触球瞬间爆发式屈指内收，将拍柄拉向掌心',
        positionRatio: 0.32,
      },
      {
        finger: 'ring',
        labelZh: '无名指（加速鞭打）',
        targetBevel: 5,
        pressureLevel: 'lock',
        noteZh: '与中指同步瞬间握紧，产生拍头末端鞭打加速度',
        positionRatio: 0.2,
      },
      {
        finger: 'pinky',
        labelZh: '小指（底盖兜控）',
        targetBevel: 5,
        pressureLevel: 'lock',
        noteZh: '轻扣拍柄底盖上方，防止重杀滑拍同时控制拍头摆动支点',
        positionRatio: 0.08,
      },
    ],
    pressureZonesZh: [
      '准备与引拍阶段：全手仅用 20%–30% 力度轻握，掌心与拍柄间必须留出可塞进一根手指的空隙',
      '击球瞬间（0.03秒）：后三指（中/无名/小指）骤然屈指锁紧，配合小臂内旋完成“松→紧”鞭打',
      '击球后即刻松回原位，便于下一拍 0.5 秒内无缝切换至反手或网前握拍',
    ],
    useCasesZh: [
      '正手高远球、重杀、劈吊、滑板吊球等全部头顶与正手上手球',
      '正手位平抽挡、正手网前搓放与低点挑球',
      '正手高远发球与中场多拍过渡',
    ],
    recommendedShots: ['clear', 'smash', 'drop', 'drive', 'lift', 'serve_high'],
    keyCueZh: '如握手般轻持拍柄，虎口对准斜棱，食指前探成扳机，掌心留空“松握瞬锁”！',
    commonMistakes: [
      {
        id: 'forehand_death_grip',
        titleZh: '全程“死握拍柄”（掌心贴死）',
        symptomZh: '小臂青筋紧绷，挥拍僵硬如抡木棍，击球声音发闷无爆发力',
        biomechHazardZh: '前臂屈肌过早等长收缩，丧失手指屈指二次加速行程，易引发前臂劳损',
        fixZh: '引拍时刻意张开掌心留空，仅靠拇指与食指指腹轻捏平衡，击球刹那再突然攥紧后三指',
        powerLossPct: 35,
      },
      {
        id: 'forehand_index_straight',
        titleZh: '食指笔直顶在拍杆后侧（一指禅）',
        symptomZh: '手腕被迫后伸锁死，杀球下压角度变平且出球飘忽',
        biomechHazardZh: '食指伸肌过度代偿受力，大幅削弱手腕尺偏与内旋鞭打速度',
        fixZh: '将食指自然弯曲回勾斜扣在 3 号宽面与 2 号棱交界，形成灵活“扳机位”',
        powerLossPct: 28,
      },
    ],
  },

  backhand: {
    id: 'backhand',
    nameZh: '反手拇指顶宽面握拍',
    nameEn: 'Backhand Thumb Grip',
    subtitleZh: '拇指第一指节正顶宽面，四指轻拢留空，靠顶推与外旋爆发闪腕',
    vWebBevel: '拍柄内旋约 90° 使宽面正对大拇指，拇指第一指节肉垫稳顶 7 号宽面',
    thumbBevel: 7,
    indexBevel: 3,
    palmGapRequired: true,
    gripLengthRatio: 0.36,
    racketFaceAngleDeg: -90,
    bevels: buildBevelsWithHighlights({
      7: '#f59e0b',
      3: '#38bdf8',
      1: '#64748b',
      5: '#475569',
    }),
    fingerPlacements: [
      {
        finger: 'thumb',
        labelZh: '拇指（核心顶推支点）',
        targetBevel: 7,
        pressureLevel: 'lock',
        noteZh: '拇指第一指节肉垫平贴并正顶在 7 号宽面上，发力瞬间向前上方爆发顶推',
        positionRatio: 0.54,
      },
      {
        finger: 'index',
        labelZh: '食指（回撤收拢）',
        targetBevel: 3,
        pressureLevel: 'anchor',
        noteZh: '相比正手握拍略微回撤靠近中指，贴靠对面 3 号宽面充当杠杆支点',
        positionRatio: 0.44,
      },
      {
        finger: 'middle',
        labelZh: '中指（反手杠杆拉扣）',
        targetBevel: 3,
        pressureLevel: 'lock',
        noteZh: '与拇指形成前后对偶力矩：拇指前顶同时后三指猛然回扣',
        positionRatio: 0.34,
      },
      {
        finger: 'ring',
        labelZh: '无名指（回扣发力）',
        targetBevel: 4,
        pressureLevel: 'lock',
        noteZh: '发力前松离掌心留出空间，击球瞬间向掌心迅猛收缩',
        positionRatio: 0.22,
      },
      {
        finger: 'pinky',
        labelZh: '小指（力偶尾端）',
        targetBevel: 5,
        pressureLevel: 'lock',
        noteZh: '提供回扣力臂末端拉扯，放大拍头瞬时角速度',
        positionRatio: 0.1,
      },
    ],
    pressureZonesZh: [
      '核心力偶：拇指在 7 号宽面“前顶” + 中/无名/小指在 3–5 号面“后扣”',
      '掌心空隙比正手更明显：只有掌心留空，后三指才有瞬间向内抽拉的发力行程',
      '配合小臂外旋（Forearm Supination）与展腕闪动，无需大幅甩大臂即可打出高速平抽与底线挑球',
    ],
    useCasesZh: [
      '反手发网前小球（BWF 1.15m 规则下最稳定控球握法）',
      '中场反手平抽挡、追身接杀挡网与反手快速抽直线',
      '反手网前搓球、推扑与低点反手挑后场',
    ],
    recommendedShots: ['serve_short', 'drive', 'net_spin', 'lift', 'net_kill'],
    keyCueZh: '食指略回撤、拇指第一指节正顶宽面，掌心留空，触球瞬间“拇指顶+三指扣+小臂外旋”！',
    commonMistakes: [
      {
        id: 'backhand_thumb_on_edge',
        titleZh: '拇指滑落到窄棱上打滑',
        symptomZh: '反手接杀或平抽时拍面翻转失控，球频频下网或飞边线',
        biomechHazardZh: '窄棱接触面积不足导致拇指掌指关节侧向剪切受伤',
        fixZh: '切拍时用食指与中指搓转拍柄 45°–90°，确认拇指指腹完整覆盖宽面再出拍',
        powerLossPct: 40,
      },
      {
        id: 'backhand_arm_swing',
        titleZh: '僵直手臂大抡反手',
        symptomZh: '动作大、启动慢，面对连续平抽根本来不及第二拍还原',
        biomechHazardZh: '肘关节外侧伸肌腱反复牵拉，极易诱发“网球肘”（肱骨外上髁炎）',
        fixZh: '大臂贴近胸前保持稳定，将发力集中在肘以下的小臂外旋与拇指寸劲顶推',
        powerLossPct: 32,
      },
    ],
  },

  panhandle: {
    id: 'panhandle',
    nameZh: '网前钳式 / 扑球握拍',
    nameEn: 'Panhandle / Net Kill Grip',
    subtitleZh: '拍面正对球网、短握缩短力臂，专为高点抢网封扑提速',
    vWebBevel: '手掌平贴 3 号宽面、虎口位于宽面正上方，握位前移至拍柄上段近锥盖',
    thumbBevel: 1,
    indexBevel: 3,
    palmGapRequired: true,
    gripLengthRatio: 0.78,
    racketFaceAngleDeg: 85,
    bevels: buildBevelsWithHighlights({
      3: '#06b6d4',
      1: '#22d3ee',
      2: '#38bdf8',
      7: '#0ea5e9',
    }),
    fingerPlacements: [
      {
        finger: 'web_v',
        labelZh: '虎口钳位（正对宽面）',
        targetBevel: 3,
        pressureLevel: 'anchor',
        noteZh: '手掌平托 3 号宽面使拍面在身体正前方自然正对球网，省去转拍延迟',
        positionRatio: 0.76,
      },
      {
        finger: 'index',
        labelZh: '食指（正面下压支点）',
        targetBevel: 3,
        pressureLevel: 'lock',
        noteZh: '前移至锥盖下方紧贴 3 号宽面，抢到网口高点瞬间干脆下压扑球',
        positionRatio: 0.86,
      },
      {
        finger: 'thumb',
        labelZh: '拇指（侧棱钳控）',
        targetBevel: 1,
        pressureLevel: 'anchor',
        noteZh: '抵住 1 号顶窄棱与 8 号斜棱交界，与食指组成稳固钳口防止扑球触网',
        positionRatio: 0.8,
      },
      {
        finger: 'middle',
        labelZh: '中指（快频小幅发力）',
        targetBevel: 4,
        pressureLevel: 'light',
        noteZh: '与无名指协同短距离弹压，发力行程极短（<15cm）防止挥拍过网犯规',
        positionRatio: 0.66,
      },
      {
        finger: 'ring',
        labelZh: '无名指（稳定拍柄）',
        targetBevel: 5,
        pressureLevel: 'light',
        noteZh: '轻扣拍柄中上段，维持高挥速下的拍面稳定性',
        positionRatio: 0.56,
      },
    ],
    pressureZonesZh: [
      '短握原则：握位前移至距拍柄锥盖 1–2 指处，缩短转动惯量、大幅提升网前举拍与连封频速',
      '寸劲制动：扑球仅靠手腕小幅下压与食指点压，触球即刻急停制动，严禁大挥拍触网违例',
      '仅限网前高点抢扑/平封使用，一旦退至中后场必须瞬间退回正手通用握拍！',
    ],
    useCasesZh: [
      '对方搓球/放网稍高冒出网带时的正手网前高点扑杀',
      '双打或单打抢网连续封网平推',
      '正手近网高点快推斜线空当',
    ],
    recommendedShots: ['net_kill', 'drive'],
    keyCueZh: '前移短握缩短力臂，拍面正对球网高点即扑，触球急停切忌挥拍触网！',
    commonMistakes: [
      {
        id: 'panhandle_over_swing',
        titleZh: '扑球随挥过大导致球拍触网犯规',
        symptomZh: '明明抢到绝佳扑球机会，拍框却砸在网带上直接丢分',
        biomechHazardZh: '急刹不足导致腕关节过度屈曲撞击',
        fixZh: '扑球改为“横向抹扑”或“寸劲下压急停”，拍头触球后向右下方微收避开球网',
        powerLossPct: 15,
      },
      {
        id: 'panhandle_used_rear_court',
        titleZh: '退到后场忘记切回正手通用握拍',
        symptomZh: '后场高远球退化为“苍蝇拍”直推，球飞不到半场且肩膀酸痛',
        biomechHazardZh: '后场使用钳式握拍等同于苍蝇拍错误握法，完全锁死小臂内旋',
        fixZh: '养成“上网短握钳式、后退立即退回底柄正手 V 型握拍”的条件反射',
        powerLossPct: 58,
      },
    ],
  },

  bevel: {
    id: 'bevel',
    nameZh: '斜拍面过渡握拍',
    nameEn: 'Bevel Grip (Transition Grip)',
    subtitleZh: '介于正手与反手之间 45°，破解反手后场被动球与斜线切击',
    vWebBevel: '介于正手与反手之间，拇指斜顶 8 号左上斜棱，兼顾手腕展伸与拍面包裹',
    thumbBevel: 8,
    indexBevel: 3,
    palmGapRequired: true,
    gripLengthRatio: 0.28,
    racketFaceAngleDeg: -45,
    bevels: buildBevelsWithHighlights({
      8: '#a855f7',
      7: '#c084fc',
      2: '#818cf8',
      3: '#6366f1',
    }),
    fingerPlacements: [
      {
        finger: 'thumb',
        labelZh: '拇指（斜棱顶靠）',
        targetBevel: 8,
        pressureLevel: 'lock',
        noteZh: '拇指第一指节斜顶在 8 号左上斜棱（而非平贴 7 号宽面），使球在身体侧后方时拍面依然朝前',
        positionRatio: 0.48,
      },
      {
        finger: 'web_v',
        labelZh: '虎口（偏左过渡位）',
        targetBevel: 1,
        pressureLevel: 'anchor',
        noteZh: '虎口略偏至 1 号顶窄棱与 8 号斜棱之间，形成 45° 灵活过渡角',
        positionRatio: 0.4,
      },
      {
        finger: 'index',
        labelZh: '食指（斜向导控）',
        targetBevel: 3,
        pressureLevel: 'anchor',
        noteZh: '斜贴 3 号宽面与 2 号棱交界，方便在反手过渡吊斜线时精准控制切拍角度',
        positionRatio: 0.5,
      },
      {
        finger: 'middle',
        labelZh: '中指/无名指（爆发外旋扣）',
        targetBevel: 4,
        pressureLevel: 'lock',
        noteZh: '反手后场转身瞬间配合手腕外旋突然回扣，将球甩向对角底线或前场',
        positionRatio: 0.28,
      },
    ],
    pressureZonesZh: [
      '当来球已经越过身体侧面进入反手底角（被动位置）时，纯正顶宽面的反手握拍会导致拍面朝向边线外',
      '将拇指顺势滑移半格至 8 号斜棱，立刻把拍面重新修正为正对前场与对角底线',
      '同样适用于正手劈吊、滑板切击与中场快节奏正反手高速无缝转换',
    ],
    useCasesZh: [
      '反手后场被动高远球、反手过渡吊直线/斜线',
      '头顶区极限被动救球与低点反手抽底线',
      '正手切击滑板吊球与反手网前勾对角',
    ],
    recommendedShots: ['clear', 'drop', 'lift', 'drive'],
    keyCueZh: '球过身体侧后方时拇指微滑半格顶住 8 号斜棱，顺势外旋甩腕，被动化主动！',
    commonMistakes: [
      {
        id: 'bevel_stuck_pure_backhand',
        titleZh: '反手底角被动时仍死顶 7 号宽面',
        symptomZh: '回球被迫偏向右侧边线出界，或者根本发不出力只能软绵绵送到对手网前',
        biomechHazardZh: '腕关节被迫极度尺偏补偿角度，易拉伤三角纤维软骨复合体（TFCC）',
        fixZh: '只要击球点落后于肩线，立即把拇指从宽面滑向 8 号斜棱，释放小臂外旋鞭打空间',
        powerLossPct: 42,
      },
    ],
  },

  wrong_frying_pan: {
    id: 'wrong_frying_pan',
    nameZh: '错误示范：苍蝇拍 / 握锅铲握拍',
    nameEn: 'Wrong Frying-Pan Grip (Error Demo)',
    subtitleZh: '初学者头号禁忌：锁死小臂内旋，发力衰减 60% 且极易伤肩伤肘',
    isErrorDemo: true,
    vWebBevel: '错误：虎口直接压在 3 号宽面正中，全掌紧攥毫无空隙，拍面平如锅铲',
    thumbBevel: 1,
    indexBevel: 5,
    palmGapRequired: false,
    gripLengthRatio: 0.35,
    racketFaceAngleDeg: 90,
    bevels: buildBevelsWithHighlights({
      3: '#ef4444',
      7: '#dc2626',
      1: '#f97316',
      5: '#b91c1c',
    }),
    fingerPlacements: [
      {
        finger: 'web_v',
        labelZh: '错误虎口位置（平压宽面）',
        targetBevel: 3,
        pressureLevel: 'lock',
        noteZh: '危险！虎口平贴宽面导致手腕只剩前后屈伸（屈腕砸球），彻底阻断小臂内旋动力链',
        positionRatio: 0.4,
      },
      {
        finger: 'thumb',
        labelZh: '拇指横扣锁死',
        targetBevel: 1,
        pressureLevel: 'lock',
        noteZh: '像握苍蝇拍或锅铲一样全拳死扣，无法在多拍中切换反手',
        positionRatio: 0.42,
      },
      {
        finger: 'index',
        labelZh: '四指并拢拳握（无扳机空隙）',
        targetBevel: 5,
        pressureLevel: 'lock',
        noteZh: '食指与中指紧贴，丧失手指屈指鞭打行程，掌心完全贴死',
        positionRatio: 0.36,
      },
    ],
    pressureZonesZh: [
      '解剖学危害①：桡骨绕尺骨的内旋通道（Forearm Pronation）在触球方向上失效，失去羽毛球最核心的爆发力源',
      '解剖学危害②：大脑被迫代偿为“甩大臂+硬压手腕”，拍头线速度暴跌，高远球/杀球发力衰减高达 60%',
      '解剖学危害③：肩袖肌群反复超负荷拉扯、肘关节内侧过度牵拉，长期练习极易诱发肩峰撞击综合征与高尔夫球肘',
    ],
    useCasesZh: [
      '反面教材警示：仅在 3D 解剖对比中演示为何不能用苍蝇拍打后场高远球与杀球',
    ],
    recommendedShots: [],
    keyCueZh: '警报！苍蝇拍握法会锁死小臂内旋、发力衰减 60% 并伤肩伤肘——请立刻旋转 90° 恢复正手斜棱握拍！',
    commonMistakes: [
      {
        id: 'frying_pan_root_cause',
        titleZh: '习惯用正对球网的“推拍感”寻找安全感',
        symptomZh: '刚开始觉得容易碰到球，但高远球永远打不到对方底线，反手球更是完全接不到',
        biomechHazardZh: '彻底锁死小臂内旋与屈指鞭打，仅靠肩肘硬抡，发力衰减 60% 以上且伴随高肩肘损伤风险',
        fixZh: '先将拍框垂直地面（侧面切空气），用“与人握手”的方式轻握拍柄，刻意练习空挥小臂内旋转正拍面',
        powerLossPct: 60,
      },
    ],
  },
};

/** 握拍实验室展示顺序列表 */
export const GRIP_LIST: GripSpec[] = [
  GRIP_SPECS.forehand,
  GRIP_SPECS.backhand,
  GRIP_SPECS.panhandle,
  GRIP_SPECS.bevel,
  GRIP_SPECS.wrong_frying_pan,
];

/**
 * 切拍反应挑战关卡 (Grip-Switch Quick Draw Challenges)
 * 模拟真实多拍对抗：正手高球 → 反手平抽 → 网前扑球 → 正手杀球 → 反手后场过渡斜拍…
 * 窗口从 0.85s 渐进收紧至 0.55s–0.60s 专业反应标准。
 */
export const GRIP_QUICK_DRAW_PROMPTS: GripQuickDrawPrompt[] = [
  {
    id: 'qd_01_forehand_clear',
    incomingZone: 'back_right',
    incomingShot: 'clear',
    requiredGrip: 'forehand',
    windowSec: 0.85,
    promptZh: '右后场高球来袭！切正手通用握拍',
    tipZh: '虎口速对 2 号斜棱，松握引拍准备高点内旋鞭打',
  },
  {
    id: 'qd_02_backhand_drive',
    incomingZone: 'mid_left',
    incomingShot: 'drive',
    requiredGrip: 'backhand',
    windowSec: 0.72,
    promptZh: '反手中场平抽直逼胸口！秒切反手拇指握拍',
    tipZh: '手指捻转拍柄，拇指第一指节正顶 7 号宽面闪腕抽回',
  },
  {
    id: 'qd_03_net_kill',
    incomingZone: 'front_right',
    incomingShot: 'net_kill',
    requiredGrip: 'panhandle',
    windowSec: 0.65,
    promptZh: '对手放网偏高冒头！短握钳式抢网扑球',
    tipZh: '前移握位近锥盖，拍面正对球网寸劲下压急停',
  },
  {
    id: 'qd_04_forehand_smash',
    incomingZone: 'back_right',
    incomingShot: 'smash',
    requiredGrip: 'forehand',
    windowSec: 0.62,
    promptZh: '对手被迫挑高半场！瞬间退回正手握拍重杀',
    tipZh: '退出短握回到拍柄下段，虎口归位斜棱，准备满弓鞭打',
  },
  {
    id: 'qd_05_rear_backhand_bevel',
    incomingZone: 'back_left',
    incomingShot: 'drop',
    requiredGrip: 'bevel',
    windowSec: 0.62,
    promptZh: '反手底角深度压迫！切斜拍面握拍过渡',
    tipZh: '来球已过肩线，拇指微滑至 8 号斜棱，借势外旋过渡对角',
  },
  {
    id: 'qd_06_backhand_net_spin',
    incomingZone: 'front_left',
    incomingShot: 'net_spin',
    requiredGrip: 'backhand',
    windowSec: 0.6,
    promptZh: '左网前贴网小球！切反手拇指细腻搓放',
    tipZh: '放松手腕，拇指轻托宽面展腕迎球，搓击球托底部翻滚过网',
  },
  {
    id: 'qd_07_mid_forehand_drive',
    incomingZone: 'mid_right',
    incomingShot: 'drive',
    requiredGrip: 'forehand',
    windowSec: 0.58,
    promptZh: '对手平抽正手腰部！速切正手通用握拍快挡',
    tipZh: '虎口回斜棱、食指扣扳机，小幅度快速前挥抢中场主动',
  },
  {
    id: 'qd_08_final_net_kill',
    incomingZone: 'front_right',
    incomingShot: 'net_kill',
    requiredGrip: 'panhandle',
    windowSec: 0.56,
    promptZh: '绝杀机会球冒网！0.56秒极速钳式封网终结',
    tipZh: '抢在网带上方制高点直接干脆下压，切忌挥拍触网！',
  },
];

/** 模块一：握拍从入门到精通 课程体系 */
export const GRIP_LESSONS: LessonSpec[] = [
  {
    id: 'grip_forehand_v',
    moduleId: 'grip',
    order: 1,
    titleZh: '正手通用握拍（V型握手式）',
    subtitleZh: '虎口对斜棱 · 食指扳机位 · 松握瞬锁',
    difficulty: 1,
    estimatedMinutes: 4,
    mode: 'grip_lab',
    summaryZh:
      '掌握羽毛球最核心的通用握拍。通过 3D 八角拍柄解剖与爆发“松→紧”原理，为后续高远球、杀球与吊球打下无伤发力根基。',
    textbookRefZh: '《羽毛球运动教程》第三章 · 基本握拍法 / BWF Level 1 Basic Grip',
    objectivesZh: [
      '精准定位八角拍柄 2 号斜棱与 3 号宽面交界，完成标准虎口对位',
      '建立“食指前探扳机位 + 掌心留空”的手型肌肉记忆',
      '理解并实践“引拍放松、触球瞬间后三指屈指锁腕”的鞭打发力逻辑',
    ],
    recommendedGrip: 'forehand',
    featuredShot: 'clear',
    steps: [
      {
        id: 'grip_fh_step_1',
        titleZh: '拍框竖立：像握手一样持拍',
        instructionZh:
          '将球拍拍面垂直于地面（拍框窄边朝上），右手自然前伸如与人握手般包裹拍柄下段，使虎口 V 字正对 2 号右上斜棱。',
        coachCueZh: '先看拍框是否竖直——若拍面平躺朝天，你已经掉进“苍蝇拍”陷阱了！',
        cameraPreset: 'grip_inspect',
        highlightGrip: 'forehand',
      },
      {
        id: 'grip_fh_step_2',
        titleZh: '食指扳机位与掌心留空',
        instructionZh:
          '食指第二指节略微前探斜扣在 3 号宽面，与中指间留出一指间距；拇指轻搭 8 号斜棱，掌心与拍柄间保留清晰空隙。',
        coachCueZh: '松握才能加速！只有掌心有空间，击球瞬间后三指才能爆发回拉拍柄。',
        cameraPreset: 'grip_inspect',
        highlightGrip: 'forehand',
      },
      {
        id: 'grip_fh_step_3',
        titleZh: '实战校验：正手高球握拍击打',
        instructionZh:
          '保持正手通用握拍，迎接发球机送出的正手高球，体会触球瞬间后三指骤然握紧的脆响。',
        coachCueZh: '发力前手腕保持松弛，触球刹那“内旋 + 屈指锁腕”一气呵成！',
        cameraPreset: 'pro_chase',
        highlightGrip: 'forehand',
        targetShot: 'clear',
        interactiveGoalZh: '使用正手通用握拍完成 5 次高质量高远球击打',
        requiredReps: 5,
      },
    ],
    drillTargets: [
      {
        id: 'grip_fh_t1',
        labelZh: '正手底线校准区',
        zone: 'back_right',
        position: { x: 1.45, z: -5.85 },
        radiusM: 1.05,
        requiredShot: 'clear',
        requiredGrip: 'forehand',
        feedFrom: { x: 0.4, y: 1.65, z: -4.8 },
        feedShotType: 'clear',
        feedDelaySec: 2.3,
        color: '#f59e0b',
      },
      {
        id: 'grip_fh_t2',
        labelZh: '对角底线延伸区',
        zone: 'back_left',
        position: { x: -1.45, z: -5.85 },
        radiusM: 1.05,
        requiredShot: 'clear',
        requiredGrip: 'forehand',
        feedFrom: { x: -0.3, y: 1.65, z: -4.8 },
        feedShotType: 'clear',
        feedDelaySec: 2.3,
        color: '#f59e0b',
      },
    ],
    starThresholds: { oneStar: 60, twoStar: 78, threeStar: 90 },
    masteryRewards: { grip: 12, swing: 4 },
  },
  {
    id: 'grip_backhand_thumb',
    moduleId: 'grip',
    order: 2,
    titleZh: '反手拇指握拍与斜拍面过渡',
    subtitleZh: '拇指第一指节顶宽面 · 被动斜棱外旋',
    difficulty: 2,
    estimatedMinutes: 5,
    mode: 'grip_lab',
    summaryZh:
      '系统掌握反手拇指顶宽面发力力偶，并学习球过身体侧后方时切换“斜拍面握拍（Bevel Grip）”的进阶技巧。',
    textbookRefZh: '《羽毛球运动教程》第三章 · 反手握拍法 / BWF Level 1–2 Thumb & Bevel Grip',
    objectivesZh: [
      '熟练用手指捻转拍柄，使拇指第一指节正顶 7 号宽面',
      '体会“拇指前顶 + 后三指回扣 + 小臂外旋”的短距寸劲爆发',
      '识别反手后场被动球时机，主动滑移拇指至 8 号斜棱完成过渡',
    ],
    recommendedGrip: 'backhand',
    featuredShot: 'drive',
    steps: [
      {
        id: 'grip_bh_step_1',
        titleZh: '食指回撤，拇指顶稳 7 号宽面',
        instructionZh:
          '由正手握拍顺势捻转拍柄，将食指略向中指回撤，把大拇指第一指节肉垫稳稳平顶在 7 号左侧宽面上，掌心留出更大空隙。',
        coachCueZh: '千万别把大拇指抵在尖窄棱上，只有顶在宽面上才能稳控拍面并顶出力量！',
        cameraPreset: 'grip_inspect',
        highlightGrip: 'backhand',
      },
      {
        id: 'grip_bh_step_2',
        titleZh: '斜拍面过渡：应对反手后场被动球',
        instructionZh:
          '切换观察 Bevel 斜拍面握拍：当球飞越身体侧后方时，将拇指半格滑向 8 号斜棱，让拍面重新对准对手场地。',
        coachCueZh: '身前反手顶宽面，身后反手顶斜棱——这是职业选手反手高远球的秘诀。',
        cameraPreset: 'grip_inspect',
        highlightGrip: 'bevel',
      },
      {
        id: 'grip_bh_step_3',
        titleZh: '反手中场平抽实战校验',
        instructionZh:
          '保持反手拇指握拍，在胸前迎击反手中场平抽球，感受小臂外旋与拇指瞬间顶推的干脆回球。',
        coachCueZh: '大臂别大幅后拉，把拍举在胸前，触球瞬间拇指一顶、三指一扣！',
        cameraPreset: 'pro_chase',
        highlightGrip: 'backhand',
        targetShot: 'drive',
        interactiveGoalZh: '使用反手拇指握拍完成 6 次精准中场平抽',
        requiredReps: 6,
      },
    ],
    drillTargets: [
      {
        id: 'grip_bh_t1',
        labelZh: '中场反手直线抽击区',
        zone: 'mid_left',
        position: { x: -1.65, z: -3.65 },
        radiusM: 0.95,
        requiredShot: 'drive',
        requiredGrip: 'backhand',
        feedFrom: { x: -1.5, y: 1.55, z: -3.2 },
        feedShotType: 'drive',
        feedDelaySec: 2.0,
        color: '#f59e0b',
      },
      {
        id: 'grip_bh_t2',
        labelZh: '中场反手斜线抽击区',
        zone: 'mid_right',
        position: { x: 1.65, z: -3.85 },
        radiusM: 0.95,
        requiredShot: 'drive',
        requiredGrip: 'backhand',
        feedFrom: { x: -1.2, y: 1.55, z: -3.2 },
        feedShotType: 'drive',
        feedDelaySec: 2.0,
        color: '#f59e0b',
      },
    ],
    starThresholds: { oneStar: 62, twoStar: 80, threeStar: 92 },
    masteryRewards: { grip: 14, netPlay: 4 },
  },
  {
    id: 'grip_panhandle_and_pitfalls',
    moduleId: 'grip',
    order: 3,
    titleZh: '网前钳式扑球与“苍蝇拍”纠偏',
    subtitleZh: '短握抢网提速 · 解剖学揭示 60% 发力衰减陷阱',
    difficulty: 2,
    estimatedMinutes: 4,
    mode: 'grip_lab',
    summaryZh:
      '学会网前短握钳式握拍抢扑高点，同时通过 3D 对比彻底根除新手最易犯的“苍蝇拍/握锅铲”错误握拍。',
    textbookRefZh: '《羽毛球运动教程》第三章 · 易犯错误纠偏 / BWF Panhandle Mechanics',
    objectivesZh: [
      '看清“苍蝇拍”握法如何锁死桡尺骨小臂内旋并造成 60% 发力衰减',
      '掌握网前钳式短握（前移近锥盖）缩短力臂、加快封网挥速的要领',
      '建立“仅网前高点用钳式、中后场严禁用苍蝇拍”的清晰边界',
    ],
    recommendedGrip: 'panhandle',
    featuredShot: 'net_kill',
    steps: [
      {
        id: 'grip_pan_step_1',
        titleZh: '解剖警示：苍蝇拍握法为何伤肩又无力？',
        instructionZh:
          '查看“错误示范：苍蝇拍握拍”3D 模型：手掌平压宽面死握，彻底锁死了小臂内旋通道，迫使肩肘硬抡大臂，发力衰减高达 60%！',
        coachCueZh: '如果打完球总是肩膀前侧或手肘发酸，80% 是因为不自觉用了苍蝇拍握法！',
        cameraPreset: 'grip_inspect',
        highlightGrip: 'wrong_frying_pan',
      },
      {
        id: 'grip_pan_step_2',
        titleZh: '正确特化：网前钳式短握扑球',
        instructionZh:
          '切换至网前钳式握拍：手掌前移握在靠近锥盖处缩短力臂，拍面直接正对球网，专为网口冒高球一拍寸劲扑死！',
        coachCueZh: '前移短握不是为了抡大臂，而是为了像弹簧钳一样在 0.1 秒内点压下球！',
        cameraPreset: 'grip_inspect',
        highlightGrip: 'panhandle',
      },
      {
        id: 'grip_pan_step_3',
        titleZh: '网口冒高球扑杀实战',
        instructionZh:
          '采用钳式短握迎接网前偏高球，抢高点干脆扑向空当，注意急停制动切勿触网。',
        coachCueZh: '高点早扑、寸劲下压，落点直指对手中前场空当！',
        cameraPreset: 'action_closeup',
        highlightGrip: 'panhandle',
        targetShot: 'net_kill',
        interactiveGoalZh: '完成 5 次高质量网前钳式扑球',
        requiredReps: 5,
      },
    ],
    drillTargets: [
      {
        id: 'grip_pan_t1',
        labelZh: '中前场扑杀终结区',
        zone: 'mid_left',
        position: { x: -1.45, z: -2.65 },
        radiusM: 0.9,
        requiredShot: 'net_kill',
        requiredGrip: 'panhandle',
        feedFrom: { x: 0.8, y: 1.35, z: -1.4 },
        feedShotType: 'net_spin',
        feedDelaySec: 2.0,
        color: '#06b6d4',
      },
    ],
    starThresholds: { oneStar: 65, twoStar: 80, threeStar: 92 },
    masteryRewards: { grip: 12, netPlay: 8, power: 4 },
  },
  {
    id: 'grip_quick_draw_challenge',
    moduleId: 'grip',
    order: 4,
    titleZh: '0.6秒实战切拍反应挑战',
    subtitleZh: '正手高球 → 反手平抽 → 网前扑球 → 重杀极速切换',
    difficulty: 3,
    estimatedMinutes: 5,
    mode: 'grip_lab',
    summaryZh:
      '真实比赛没有固定握拍！在 0.56–0.85 秒来球窗口内，根据落点与球路瞬间完成正手、反手、钳式与斜拍面四大握拍无缝切换。',
    textbookRefZh: 'BWF Level 2 Multi-Grip Transition Drill (Sub-600ms Switching)',
    objectivesZh: [
      '在 0.6 秒极限窗口内用 Q / E / R 或快捷按钮精准切换对应握拍',
      '做到手型转换流畅不卡顿，切拍准确率达到 85% 以上',
      '形成“看球路先换握拍、再移动到位”的职业预判习惯',
    ],
    recommendedGrip: 'forehand',
    steps: [
      {
        id: 'grip_qd_step_1',
        titleZh: '切拍口诀：先松指、再捻柄、后锁定',
        instructionZh:
          '高水平切拍绝不是靠甩手腕，而是依靠拇指与食指轻捻八角拍柄，0.2 秒内即可在四种握拍间自由切换。',
        coachCueZh: '快捷键 Q=正手、E=反手、R=网前钳式（亦可在右侧切斜拍过渡）——眼睛盯紧来球区域！',
        cameraPreset: 'pro_chase',
        highlightGrip: 'forehand',
      },
      {
        id: 'grip_qd_step_2',
        titleZh: '8 连击极限切拍考核',
        instructionZh:
          '依次应对正手高球、反手平抽、网前扑球、重杀、反手底角过渡等 8 个连续场景，冲刺三星极速切拍徽章！',
        coachCueZh: '稳住呼吸，看到来球区信号第一时间切对握拍！',
        cameraPreset: 'pro_chase',
        interactiveGoalZh: '通过 8 轮 0.6 秒切拍反应挑战',
        requiredReps: GRIP_QUICK_DRAW_PROMPTS.length,
      },
    ],
    starThresholds: { oneStar: 65, twoStar: 82, threeStar: 94 },
    masteryRewards: { grip: 18, tactics: 5 },
  },
];

/** 根据握拍类型获取完整教学规格 */
export function getGripSpec(grip: GripType): GripSpec {
  return GRIP_SPECS[grip];
}

/**
 * 根据击球类型与来球落点（玩家半场世界坐标 X/Z）推导教科书推荐握拍。
 * 玩家右手持拍：+X 为正手侧，-X 为反手侧；Z 越小越靠近球网。
 */
export function getRecommendedGripForContext(
  shotType: ShotType,
  shuttleX: number,
  shuttleZ: number,
): GripType {
  if (shotType === 'serve_short') {
    return 'backhand';
  }
  if (shotType === 'serve_high') {
    return 'forehand';
  }
  if (shotType === 'net_kill') {
    return shuttleX < -0.55 ? 'backhand' : 'panhandle';
  }
  if (shotType === 'net_spin') {
    return shuttleX < -0.15 ? 'backhand' : 'forehand';
  }
  // 反手深后场（过肩被动区）推荐斜拍面过渡握拍
  if (shuttleX < -1.15 && shuttleZ > 4.65 && (shotType === 'drop' || shotType === 'clear' || shotType === 'lift')) {
    return 'bevel';
  }
  // 反手中前场平抽、挑球、低点防守推荐反手拇指顶宽面握拍
  if (shuttleX < -0.35 && (shotType === 'drive' || shotType === 'lift')) {
    return 'backhand';
  }
  // 头顶区绕头正手高远/杀/吊仍归属正手通用握拍
  return 'forehand';
}
