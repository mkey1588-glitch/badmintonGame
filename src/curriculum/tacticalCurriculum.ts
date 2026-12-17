/**
 * 羽神学院 3D (ShuttleMaster 3D) — 羽毛球经典战术闯关体系 (Tactical Curriculum)
 * 依据《羽毛球运动教程》单打战术章节与 BWF Level 2–3 Tactical Frameworks 编写。
 *
 * 坐标系约定：
 * - 玩家位于近场 Z ∈ (0, +6.70] 面向 -Z；对手位于远场 Z ∈ [-6.70, 0) 面向 +Z。
 * - 世界 X 轴：-X 为画面左侧（玩家反手 / 右手对手正手），+X 为画面右侧（玩家正手 / 右手对手反手）。
 * - 全部目标靶区与热力图叠层均严格对齐 BWF 单打边线 X ∈ [-2.59, +2.59] 与底线 Z = -6.70。
 */

import type { LessonSpec, TacticalMission } from '../types/game';

/** 5 大经典单打可游玩战术闯关任务 */
export const TACTICAL_MISSIONS: TacticalMission[] = [
  // ==========================================================================
  // 任务 1：拉吊突击 (Clear-Drop-Smash)
  // ==========================================================================
  {
    id: 'tactic_clear_drop_smash',
    order: 1,
    code: 'clear_drop_smash',
    titleZh: '任务一：拉吊突击',
    subtitleZh: '高远压底线 → 贴网吊前场 → 逼出半场球重杀终结',
    difficulty: 2,
    briefingZh:
      '羽毛球单打最经典的基础制胜公式！切忌在对手站稳中心时盲目强杀——先用高质量高远球把对手顶至底线，再突然轻吊网前拉断其重心，一旦逼出不到位的半场挑球，立刻全力重杀一锤定音！',
    tacticalPrincipleZh:
      '前后大纵深拉扯（6.5 米纵深消耗）→ 破坏对手击球高度 → 捕获半场机会球致命突击。',
    steps: [
      {
        stepIndex: 0,
        titleZh: '第一步：高远球压制底线',
        instructionZh:
          '打出高而深的正手高远球，将球压入对手底线最后 1.3 米区，迫使对手大幅后退失去中场站位。',
        expectedShots: ['clear'],
        targetZones: ['back_left', 'back_right'],
        targetBox: { minX: -2.45, maxX: 2.45, minZ: -6.65, maxZ: -5.35 },
        opponentForcedZone: 'back_right',
        hintZh: '按 J 键或左键打高远球，先稳稳压深底线把对手顶退！',
      },
      {
        stepIndex: 1,
        titleZh: '第二步：突袭轻吊网前空当',
        instructionZh:
          '趁对手被顶在底线尚未来得及完全回中，以与高远球一致的架拍动作突然轻吊对手网前！',
        expectedShots: ['drop'],
        targetZones: ['front_left', 'front_right'],
        targetBox: { minX: -2.45, maxX: 2.45, minZ: -2.15, maxZ: -0.4 },
        opponentForcedZone: 'front_left',
        hintZh: '按 L 键或 Shift+左键吊球！拉大前后 5 米纵深，迫使对手低点仓促挑球！',
      },
      {
        stepIndex: 2,
        titleZh: '第三步：抓住半场高球重杀终结',
        instructionZh:
          '对手被迫从网前低点仓促起球，高度充足但深度不足！迅速后退抢占制高点，轰出重杀钉向边线空当得分！',
        expectedShots: ['smash', 'net_kill'],
        targetZones: ['mid_left', 'mid_right', 'back_left', 'back_right'],
        targetBox: { minX: -2.5, maxX: 2.5, minZ: -5.4, maxZ: -2.2 },
        hintZh: '机会来了！按 K 键或右键全力重杀对手边线空当完成终结！',
      },
    ],
    initialFeed: {
      shotType: 'clear',
      targetPoint: { x: 1.45, z: 5.25 },
      opponentStart: { x: 0, z: -3.2 },
      playerStart: { x: 0.35, z: 3.65 },
    },
    opponentStyle: 'defensive_clear',
    aiDifficulty: 'novice',
    targetCompletions: 3,
    overlays: [
      {
        id: 'cds_back_zone',
        kind: 'pressure_corridor',
        zone: 'back_right',
        box: { minX: -2.45, maxX: 2.45, minZ: -6.65, maxZ: -5.35 },
        color: '#f59e0b',
        opacity: 0.38,
        labelZh: '① 底线拉压区（高远）',
        active: true,
        arrows: [
          {
            id: 'cds_arr_1',
            from: { x: 1.45, z: 5.25 },
            to: { x: 1.65, z: -6.05 },
            color: '#f59e0b',
            labelZh: '高远压底',
            arcHeightM: 2.5,
          },
        ],
      },
      {
        id: 'cds_front_zone',
        kind: 'target_open',
        zone: 'front_left',
        box: { minX: -2.45, maxX: 2.45, minZ: -2.15, maxZ: -0.4 },
        color: '#38bdf8',
        opacity: 0.38,
        labelZh: '② 网前调动区（吊球）',
        active: true,
        arrows: [
          {
            id: 'cds_arr_2',
            from: { x: 1.35, z: 5.1 },
            to: { x: -1.55, z: -1.3 },
            color: '#38bdf8',
            labelZh: '一致性吊网',
            dashed: true,
            arcHeightM: 2.2,
          },
        ],
      },
      {
        id: 'cds_smash_zone',
        kind: 'danger_zone',
        zone: 'mid_right',
        box: { minX: 0.75, maxX: 2.5, minZ: -4.75, maxZ: -2.35 },
        color: '#f43f5e',
        opacity: 0.4,
        labelZh: '③ 边线重杀终结区',
        active: true,
        arrows: [
          {
            id: 'cds_arr_3',
            from: { x: 0.4, z: 4.15 },
            to: { x: 2.05, z: -3.55 },
            color: '#f43f5e',
            labelZh: '突击重杀',
            arcHeightM: 2.3,
          },
        ],
      },
    ],
    postInsightZh:
      '战术复盘：拉吊突击的核心不是“杀得有多猛”，而是先用前两拍把对手的站位拉散、把回球质量逼差，让第三拍重杀打在对手最难受的真空地带！',
    starThresholds: { oneStar: 62, twoStar: 80, threeStar: 92 },
  },

  // ==========================================================================
  // 任务 2：控制网前、抢网下压 (Net Dominance)
  // ==========================================================================
  {
    id: 'tactic_net_dominance',
    order: 2,
    code: 'net_dominance',
    titleZh: '任务二：控制网前、抢网下压',
    subtitleZh: '贴网搓球迫使挑高 → 连续下压杀吊 → 封网终结',
    difficulty: 3,
    briefingZh:
      '“得网前者得天下！”在网前对抗中，用一拍极贴网的翻滚搓球锁死对手反搓空间，逼迫对手只能被迫向上挑球，随后你立即抢占中后场高点展开连贯杀吊与抢网扑杀！',
    tacticalPrincipleZh:
      '高质量贴网搓放夺取先手 → 逼迫对手起高球交出进攻权 → 后杀前封连续下压得分。',
    steps: [
      {
        stepIndex: 0,
        titleZh: '第一步：极贴网搓放抢占网前主动',
        instructionZh:
          '稳步弓箭步上网，用柔和展腕搓出紧贴网带急坠的滚网球（落入距网 1.4m 红区），迫使对手不敢斗网只能挑高！',
        expectedShots: ['net_spin'],
        targetZones: ['front_left', 'front_right'],
        targetBox: { minX: -2.4, maxX: 2.4, minZ: -1.5, maxZ: -0.25 },
        opponentForcedZone: 'front_right',
        hintZh: '按 L 键或 Shift+左键搓放贴网小球！越贴网对手越只能被迫挑高！',
      },
      {
        stepIndex: 1,
        titleZh: '第二步：顺势后退抢高点下压（杀/吊）',
        instructionZh:
          '对手被迫挑起防线高球！迅速后退抢占制高点，打出陡峭重杀或急坠劈吊牢牢保持下压主动权！',
        expectedShots: ['smash', 'drop'],
        targetZones: ['mid_left', 'mid_right', 'front_left', 'front_right'],
        targetBox: { minX: -2.5, maxX: 2.5, minZ: -4.6, maxZ: -1.1 },
        hintZh: '不给对手喘息！按 K 键重杀或 L 键劈吊保持连续下压！',
      },
      {
        stepIndex: 2,
        titleZh: '第三步：杀上网跟进封网扑球 / 二连杀',
        instructionZh:
          '下压后立刻跟进前压，抓住对手勉强挡回网前的冒高球果断抢网扑杀（或二连杀）彻底终结回合！',
        expectedShots: ['net_kill', 'smash', 'net_spin'],
        targetZones: ['front_left', 'front_right', 'mid_left', 'mid_right'],
        targetBox: { minX: -2.45, maxX: 2.45, minZ: -4.2, maxZ: -0.6 },
        hintZh: '盯紧网口！对手挡网冒高立刻扑杀，再次挑高就继续重杀！',
      },
    ],
    initialFeed: {
      shotType: 'net_spin',
      targetPoint: { x: 1.45, z: 1.25 },
      opponentStart: { x: 1.1, z: -2.1 },
      playerStart: { x: 0.4, z: 2.55 },
    },
    opponentStyle: 'net_fighter',
    aiDifficulty: 'provincial',
    targetCompletions: 3,
    overlays: [
      {
        id: 'nd_net_trap',
        kind: 'target_open',
        zone: 'front_right',
        box: { minX: -2.35, maxX: 2.35, minZ: -1.45, maxZ: -0.25 },
        color: '#06b6d4',
        opacity: 0.34,
        labelZh: '① 贴网搓放锁死区',
        active: true,
        arrows: [
          {
            id: 'nd_arr_1',
            from: { x: 1.45, z: 1.25 },
            to: { x: 1.55, z: -0.78 },
            color: '#06b6d4',
            labelZh: '滚网搓放',
            arcHeightM: 1.68,
          },
        ],
      },
      {
        id: 'nd_kill_corridor',
        kind: 'danger_zone',
        zone: 'mid_left',
        box: { minX: -2.45, maxX: -0.65, minZ: -4.4, maxZ: -1.8 },
        color: '#ef4444',
        opacity: 0.3,
        labelZh: '② 连续下压 / 封网终结区',
        active: true,
        arrows: [
          {
            id: 'nd_arr_2',
            from: { x: 0.45, z: 3.85 },
            to: { x: -1.75, z: -3.1 },
            color: '#ef4444',
            labelZh: '重杀/扑网',
            arcHeightM: 2.5,
          },
        ],
      },
    ],
    postInsightZh:
      '战术复盘：只要你的网前搓球够贴网，对手就被剥夺了主动权。打完高质量下压球后千万别站着欣赏，跟进半步往往能白捡一记轻松的网前扑杀！',
    starThresholds: { oneStar: 64, twoStar: 80, threeStar: 92 },
  },

  // ==========================================================================
  // 任务 3：四角拉锯与打回头 (Four-Corner & Reverse Direction)
  // ==========================================================================
  {
    id: 'tactic_four_corner_reverse',
    order: 3,
    code: 'four_corner_reverse',
    titleZh: '任务三：四角拉锯与打回头',
    subtitleZh: '三点大对角调动 → 预判回中惯性 → 致命重复落点打回头',
    difficulty: 3,
    briefingZh:
      '面对跑动能力极强的防守型对手，硬杀往往徒耗体能！用大对角四角球逼迫对手长距离狂奔，当对手刚刚救完球、重心拼命往反方向回中启动的一刹那，突然打出一记“回头球”重回原角，直接定死其双脚！',
    tacticalPrincipleZh:
      '大斜线拉满移动距离（>8米）→ 诱导对手提前预判回中 → 利用反向惯性打回头球制胜。',
    steps: [
      {
        stepIndex: 0,
        titleZh: '第一步：深压左后场拉开对角',
        instructionZh:
          '先用一拍高质量高远球压向对手左后场底角（画面左侧 -X），把对手牢牢牵制到球场远端左角。',
        expectedShots: ['clear', 'lift'],
        targetZones: ['back_left'],
        targetBox: { minX: -2.55, maxX: -0.35, minZ: -6.65, maxZ: -5.15 },
        opponentForcedZone: 'back_left',
        hintZh: '瞄准左后场按 J 键或左键压深底角，拉开最大斜线空间！',
      },
      {
        stepIndex: 1,
        titleZh: '第二步：大对角斜吊右网前',
        instructionZh:
          '趁对手身处左后底角，果断打出斜线轻吊瞄准远端右网前（+X 前场），迫使对手狂奔超 7.5 米极限救球！',
        expectedShots: ['drop', 'net_spin'],
        targetZones: ['front_right'],
        targetBox: { minX: 0.4, maxX: 2.55, minZ: -2.2, maxZ: -0.35 },
        opponentForcedZone: 'front_right',
        hintZh: '瞄准右网前按 L 键或 Shift+左键斜吊！把对手彻底拉到极限对角！',
      },
      {
        stepIndex: 2,
        titleZh: '第三步：抓住回中惯性“打回头”',
        instructionZh:
          '对手刚刚救起右网前并拼命向左侧中场回位——趁其重心左移瞬间，突然重复打向右侧底角或再放右网前打“回头球”！',
        expectedShots: ['clear', 'drop', 'drive', 'smash', 'net_spin'],
        targetZones: ['back_right', 'front_right', 'mid_right'],
        targetBox: { minX: 0.55, maxX: 2.55, minZ: -6.65, maxZ: -0.35 },
        hintZh: '趁对手重心向左回中，瞄准右侧空当坚决送回打回头！',
      },
    ],
    initialFeed: {
      shotType: 'clear',
      targetPoint: { x: -1.1, z: 5.1 },
      opponentStart: { x: 0, z: -3.35 },
      playerStart: { x: -0.4, z: 3.6 },
    },
    opponentStyle: 'baseline_runner',
    aiDifficulty: 'provincial',
    targetCompletions: 3,
    overlays: [
      {
        id: 'fcr_c1_back_left',
        kind: 'pressure_corridor',
        zone: 'back_left',
        box: { minX: -2.55, maxX: -0.35, minZ: -6.65, maxZ: -5.15 },
        color: '#a855f7',
        opacity: 0.38,
        labelZh: '① 左后底角牵制',
        active: true,
        arrows: [
          {
            id: 'fcr_arr_1',
            from: { x: -1.1, z: 5.1 },
            to: { x: -1.95, z: -6.05 },
            color: '#a855f7',
            labelZh: '直线压深',
            arcHeightM: 2.5,
          },
        ],
      },
      {
        id: 'fcr_c2_front_right',
        kind: 'target_open',
        zone: 'front_right',
        box: { minX: 0.4, maxX: 2.55, minZ: -2.2, maxZ: -0.35 },
        color: '#38bdf8',
        opacity: 0.38,
        labelZh: '② 对角右网前拉扯',
        active: true,
        arrows: [
          {
            id: 'fcr_arr_2',
            from: { x: -1.0, z: 4.8 },
            to: { x: 1.85, z: -1.25 },
            color: '#38bdf8',
            labelZh: '7.8m 大斜线',
            dashed: true,
            arcHeightM: 2.2,
          },
        ],
      },
      {
        id: 'fcr_c3_reverse_right',
        kind: 'danger_zone',
        zone: 'back_right',
        box: { minX: 0.55, maxX: 2.55, minZ: -6.65, maxZ: -4.65 },
        color: '#f59e0b',
        opacity: 0.4,
        labelZh: '③ 打回头终结走廊',
        active: true,
        arrows: [
          {
            id: 'fcr_arr_3',
            from: { x: 0.5, z: 3.4 },
            to: { x: 1.95, z: -5.85 },
            color: '#f59e0b',
            labelZh: '重复边打回头',
            arcHeightM: 2.4,
          },
        ],
      },
    ],
    postInsightZh:
      '战术复盘：顶级单打高手的“打回头”不是赌运气，而是先用两拍大对角把对手逼进“必须全力回中”的心理预设，再精准打击其重心反方向！',
    starThresholds: { oneStar: 65, twoStar: 82, threeStar: 92 },
  },

  // ==========================================================================
  // 任务 4：压制反手底线弱点 (Backhand Corner Pressure)
  // 几何说明：右手持拍对手面向 +Z，其反手底角位于世界坐标系 +X, Z ∈ [-6.65, -5.20]（玩家视角右后角）。
  // ==========================================================================
  {
    id: 'tactic_backhand_pressure',
    order: 4,
    code: 'backhand_pressure',
    titleZh: '任务四：压制反手底线弱点',
    subtitleZh: '连续平高压制对手反手底角 → 逼出被动过渡 → 抢前截杀',
    difficulty: 4,
    briefingZh:
      '绝大多数右手持拍选手的头号命门都在反手后场底角（你视角远端右侧 +X 底角）！连续两拍快速平高球锁死其反手底线，使其来不及绕头正手只能背网反手被动过渡，随即你提前抢扑空当一击必杀！',
    tacticalPrincipleZh:
      '精准定位右手对手反手底角（远端右角 +X）→ 二连压制剥夺绕头时间 → 预判反手过渡球截杀。',
    steps: [
      {
        stepIndex: 0,
        titleZh: '第一步：首拍压深对手反手底角',
        instructionZh:
          '打出快速平高球/高远球直指远端右后角（右手对手反手底线，+X 区域），率先压缩其站位！',
        expectedShots: ['clear', 'drive', 'lift'],
        targetZones: ['back_right'],
        targetBox: { minX: 0.5, maxX: 2.55, minZ: -6.65, maxZ: -5.15 },
        opponentForcedZone: 'back_right',
        hintZh: '瞄准远端右后底角按 J 键或左键压深（对手反手位）！',
      },
      {
        stepIndex: 1,
        titleZh: '第二步：二次连续施压锁死反手',
        instructionZh:
          '趁对手刚勉强顶回、脚步尚未站稳，立刻再来一拍更快的平高或深抽继续钉死对手反手底角，彻底不给绕头机会！',
        expectedShots: ['clear', 'drive'],
        targetZones: ['back_right'],
        targetBox: { minX: 0.5, maxX: 2.55, minZ: -6.65, maxZ: -4.9 },
        opponentForcedZone: 'back_right',
        hintZh: '坚决重复压制！继续瞄准远端右后底角逼出对手弱球！',
      },
      {
        stepIndex: 2,
        titleZh: '第三步：预判反手过渡球抢前截杀',
        instructionZh:
          '对手被迫背网反手过渡出中前场软球！果断启动前压，对准左侧巨大空当一记重杀或扑杀直接拿分！',
        expectedShots: ['smash', 'net_kill', 'drop', 'drive'],
        targetZones: ['front_left', 'mid_left', 'mid_right'],
        targetBox: { minX: -2.55, maxX: 1.6, minZ: -4.6, maxZ: -0.6 },
        hintZh: '对手空当大开！抢前按 K 键或右键重杀/扑杀左侧空当终结回合！',
      },
    ],
    initialFeed: {
      shotType: 'clear',
      targetPoint: { x: 1.35, z: 4.95 },
      opponentStart: { x: -0.2, z: -3.2 },
      playerStart: { x: 0.65, z: 3.55 },
    },
    opponentStyle: 'weak_backhand',
    aiDifficulty: 'national',
    targetCompletions: 3,
    overlays: [
      {
        id: 'bh_weak_corner',
        kind: 'opponent_weakness',
        zone: 'back_right',
        box: { minX: 0.5, maxX: 2.55, minZ: -6.65, maxZ: -5.15 },
        color: '#f59e0b',
        opacity: 0.4,
        labelZh: '对手反手底角弱点区（连压 2 拍）',
        active: true,
        arrows: [
          {
            id: 'bh_arr_1',
            from: { x: 1.35, z: 4.95 },
            to: { x: 1.98, z: -6.05 },
            color: '#f59e0b',
            labelZh: '快压反手底角',
            arcHeightM: 2.4,
          },
        ],
      },
      {
        id: 'bh_open_kill',
        kind: 'target_open',
        zone: 'mid_left',
        box: { minX: -2.5, maxX: -0.45, minZ: -4.4, maxZ: -1.1 },
        color: '#f43f5e',
        opacity: 0.38,
        labelZh: '截杀左侧大空当',
        active: true,
        arrows: [
          {
            id: 'bh_arr_2',
            from: { x: 0.85, z: 2.95 },
            to: { x: -1.85, z: -2.85 },
            color: '#f43f5e',
            labelZh: '截杀空当',
            dashed: true,
            arcHeightM: 2.2,
          },
        ],
      },
    ],
    postInsightZh:
      '战术复盘：单拍压反手对手还能勉强过渡，但“连续两拍提速压反手”能彻底粉碎对手重心，而对手反手被动球最常回向中前场——提前半步前压就能轻松截杀！',
    starThresholds: { oneStar: 66, twoStar: 82, threeStar: 93 },
  },

  // ==========================================================================
  // 任务 5：接杀防守反击 (Defensive Counter-Attack)
  // ==========================================================================
  {
    id: 'tactic_defensive_counter',
    order: 5,
    code: 'defensive_counter',
    titleZh: '任务五：接杀防守反击',
    subtitleZh: '顶住连续两板重杀 → 分边挡网 / 平抽斜线 → 转守为攻',
    difficulty: 5,
    briefingZh:
      '面对猛攻型炮台对手的连续重杀，一味挑高只会被杀穿！沉下重心踩准启动步，先用高质量分边挡网与斜线平抽连续化解两板重杀、调动杀球手向前扑救，随即瞬间完成攻防转换反杀得分！',
    tacticalPrincipleZh:
      '低重心双边线防守化解连杀 → 分边挡网/抽斜线打断对手连攻节奏 → 抓住对手上网失衡反客为主。',
    steps: [
      {
        stepIndex: 0,
        titleZh: '第一步：顶住第一板重杀，分边挡网卸力',
        instructionZh:
          '对手起跳重杀来袭！第一时间踩准启动步、沉低重心，将第一板重杀冷静分边轻挡回对手网前或抽向边线！',
        expectedShots: ['drop', 'net_spin', 'drive'],
        targetZones: ['front_left', 'front_right', 'mid_left', 'mid_right'],
        targetBox: { minX: -2.5, maxX: 2.5, minZ: -3.6, maxZ: -0.45 },
        hintZh: '按 Space 启动步接杀！用 L 键挡网或平抽化解第一板重炮！',
      },
      {
        stepIndex: 1,
        titleZh: '第二步：顶住第二板续攻，平抽斜线或深挑转防',
        instructionZh:
          '对手二次下压扑杀或追身重杀！保持反手/正手快切，平抽斜线空当（或高挑深底角）彻底撕开对手进攻阵型！',
        expectedShots: ['drive', 'lift', 'clear'],
        targetZones: ['mid_left', 'mid_right', 'back_left', 'back_right'],
        targetBox: { minX: -2.5, maxX: 2.5, minZ: -6.6, maxZ: -2.5 },
        hintZh: '顶住第二板！平抽斜线或按 J 键深挑底线夺回主动权！',
      },
      {
        stepIndex: 2,
        titleZh: '第三步：转守为攻，反杀终结！',
        instructionZh:
          '攻防瞬间逆转！对手因连续重杀体能失衡回球偏高，立即抢占高点打出反攻重杀或快抽空当完成绝地反击！',
        expectedShots: ['smash', 'drive', 'net_kill'],
        targetZones: ['mid_left', 'mid_right', 'back_left', 'back_right', 'front_left', 'front_right'],
        targetBox: { minX: -2.5, maxX: 2.5, minZ: -5.5, maxZ: -1.2 },
        hintZh: '反击时刻！按 K 键或右键重杀/快抽一举翻盘！',
      },
    ],
    initialFeed: {
      shotType: 'smash',
      targetPoint: { x: -1.65, z: 3.75 },
      opponentStart: { x: 0.6, z: -4.45 },
      playerStart: { x: 0, z: 3.65 },
    },
    opponentStyle: 'heavy_smasher',
    aiDifficulty: 'national',
    targetCompletions: 3,
    overlays: [
      {
        id: 'dc_block_front',
        kind: 'target_open',
        zone: 'front_left',
        box: { minX: -2.45, maxX: -0.45, minZ: -2.15, maxZ: -0.4 },
        color: '#06b6d4',
        opacity: 0.3,
        labelZh: '① 接杀分边挡网区',
        active: true,
        arrows: [
          {
            id: 'dc_arr_1',
            from: { x: -1.65, z: 3.75 },
            to: { x: -1.75, z: -1.15 },
            color: '#06b6d4',
            labelZh: '卸力分边挡网',
            arcHeightM: 1.85,
          },
        ],
      },
      {
        id: 'dc_counter_drive',
        kind: 'pressure_corridor',
        zone: 'mid_right',
        box: { minX: 0.55, maxX: 2.5, minZ: -5.3, maxZ: -2.4 },
        color: '#a855f7',
        opacity: 0.32,
        labelZh: '② 斜线平抽反击走廊',
        active: true,
        arrows: [
          {
            id: 'dc_arr_2',
            from: { x: -1.45, z: 3.4 },
            to: { x: 1.95, z: -4.15 },
            color: '#a855f7',
            labelZh: '平抽斜线转攻',
            dashed: true,
            arcHeightM: 1.8,
          },
        ],
      },
    ],
    postInsightZh:
      '战术复盘：顶级防守本身就是最锋利的进攻！接杀时把球回在对手杀球手的对角网前或平抽其移动反方向，往往两拍之内就能把进攻狂人拖入绝境！',
    starThresholds: { oneStar: 68, twoStar: 84, threeStar: 94 },
  },
];

/** 模块四：经典单打战术闯关 课程列表（与 TACTICAL_MISSIONS 一一对应） */
export const TACTICAL_LESSONS: LessonSpec[] = TACTICAL_MISSIONS.map((mission) => ({
  id: `lesson_${mission.id}`,
  moduleId: 'tactics',
  order: mission.order,
  titleZh: mission.titleZh,
  subtitleZh: mission.subtitleZh,
  difficulty: mission.difficulty,
  estimatedMinutes: 6,
  mode: 'tactics_lab',
  summaryZh: mission.briefingZh,
  textbookRefZh: `《羽毛球运动教程》单打战术篇 · ${mission.titleZh} / BWF Tactical Level 2–3`,
  objectivesZh: mission.steps.map((s) => `${s.titleZh}：${s.instructionZh}`),
  tacticalMissionId: mission.id,
  steps: [
    {
      id: `${mission.id}_brief`,
      titleZh: '战术推演：洞察热区与空当',
      instructionZh: `${mission.briefingZh} 核心原则：${mission.tacticalPrincipleZh}`,
      coachCueZh: mission.steps[0].hintZh,
      cameraPreset: 'tactical_top',
    },
    ...mission.steps.map((s, idx) => ({
      id: `${mission.id}_step_${idx + 1}`,
      titleZh: s.titleZh,
      instructionZh: s.instructionZh,
      coachCueZh: s.hintZh,
      cameraPreset: 'broadcast' as const,
      targetShot: s.expectedShots[0],
      interactiveGoalZh: `连续 ${mission.targetCompletions} 次成功执行完整战术连招`,
      requiredReps: mission.targetCompletions,
    })),
  ],
  starThresholds: mission.starThresholds,
  masteryRewards: {
    tactics: 16 + mission.order * 2,
    footwork: 6,
    swing: 6,
  },
}));

/** 按 ID 获取战术任务 */
export function getTacticalMission(missionId: string): TacticalMission | undefined {
  return TACTICAL_MISSIONS.find((m) => m.id === missionId);
}

/** 按战术代码获取战术任务 */
export function getTacticalMissionByCode(
  code: TacticalMission['code'],
): TacticalMission | undefined {
  return TACTICAL_MISSIONS.find((m) => m.code === code);
}
