/**
 * 羽神学院 3D (ShuttleMaster 3D) — 教学大纲与智能教练总入口 (Curriculum Barrel)
 * 聚合握拍、动力链挥拍、启动步与米字步法、经典单打战术、BWF 生涯 4 级对手与智能教练诊断引擎。
 */

import type { CurriculumModuleId, GameMode, LessonSpec } from '../types/game';
import { GRIP_LESSONS } from './gripCurriculum';
import { SWING_LESSONS } from './swingCurriculum';
import { FOOTWORK_LESSONS } from './footworkCurriculum';
import { TACTICAL_LESSONS } from './tacticalCurriculum';
import { MATCH_LESSONS } from './matchTiers';

export * from './gripCurriculum';
export * from './swingCurriculum';
export * from './footworkCurriculum';
export * from './tacticalCurriculum';
export * from './matchTiers';
export * from './coachDiagnostics';

export interface CurriculumModuleMeta {
  id: CurriculumModuleId;
  order: 1 | 2 | 3 | 4 | 5;
  titleZh: string;
  subtitleZh: string;
  descriptionZh: string;
  targetMode: GameMode;
  accentColor: string;
  badgeZh: string;
  lessons: LessonSpec[];
}

/** 五大从零到大师进阶学院模块 */
export const CURRICULUM_MODULES: CurriculumModuleMeta[] = [
  {
    id: 'grip',
    order: 1,
    titleZh: '握拍实验室',
    subtitleZh: '从八角拍柄到 0.6 秒极限切拍',
    descriptionZh:
      '精讲正手 V 型握拍、反手拇指顶宽面、网前钳式扑球、斜拍面过渡与“苍蝇拍”解剖避坑，搭配 0.6 秒实战切拍反应挑战。',
    targetMode: 'grip_lab',
    accentColor: '#10b981',
    badgeZh: '筑基篇',
    lessons: GRIP_LESSONS,
  },
  {
    id: 'swing',
    order: 2,
    titleZh: '动力链与挥拍技术',
    subtitleZh: '五段鞭打发力 · 七大核心球种全精通',
    descriptionZh:
      '0.25x 慢动作透视“蹬地→转髋→转肩倒拍→抬肘→内旋锁腕”动力链，逐项攻克高远、吊球、重杀、搓网、挑球、平抽与 BWF 1.15m 发球。',
    targetMode: 'swing_lab',
    accentColor: '#38bdf8',
    badgeZh: '核心篇',
    lessons: SWING_LESSONS,
  },
  {
    id: 'footwork',
    order: 3,
    titleZh: '启动步与米字步法',
    subtitleZh: '牵张反射微跳 · 全场六点职业覆盖',
    descriptionZh:
      '从启动步黄金时机到上网脚跟制动防伤膝、两侧接杀侧跨、后场马来步/剪刀跳与 12 拍锦标赛米字大考，练就丝滑全场覆盖。',
    targetMode: 'footwork_lab',
    accentColor: '#a855f7',
    badgeZh: '身法篇',
    lessons: FOOTWORK_LESSONS,
  },
  {
    id: 'tactics',
    order: 4,
    titleZh: '经典单打战术闯关',
    subtitleZh: '五大职业战术连招 · 热区实时推演',
    descriptionZh:
      '在 3D 战术热区与路线指引下实战演练拉吊突击、控网下压、四角打回头、压制反手底角弱点与接杀防守反击五大单打制胜体系。',
    targetMode: 'tactics_lab',
    accentColor: '#f59e0b',
    badgeZh: '兵法篇',
    lessons: TACTICAL_LESSONS,
  },
  {
    id: 'match',
    order: 5,
    titleZh: 'BWF 生涯锦标赛',
    subtitleZh: '俱乐部新星 → 世界超级1000冠军试炼',
    descriptionZh:
      '严格遵循 BWF 单打发球区、21/11/5 分制与毫米级鹰眼挑战，依次击败四阶职业对手，加冕羽神学院殿堂级冠军！',
    targetMode: 'match',
    accentColor: '#ef4444',
    badgeZh: '封神篇',
    lessons: MATCH_LESSONS,
  },
];

/** 按从零到大师进阶顺序排列的全学院课程总表 */
export const ALL_LESSONS: LessonSpec[] = [
  ...GRIP_LESSONS,
  ...SWING_LESSONS,
  ...FOOTWORK_LESSONS,
  ...TACTICAL_LESSONS,
  ...MATCH_LESSONS,
];

/** 按课程 ID 精确查询课程规格 */
export function getLessonById(lessonId: string): LessonSpec | undefined {
  return ALL_LESSONS.find((l) => l.id === lessonId);
}

/** 按模块 ID 获取该模块全部课程 */
export function getLessonsByModule(moduleId: CurriculumModuleId): LessonSpec[] {
  return ALL_LESSONS.filter((l) => l.moduleId === moduleId);
}

/** 获取指定模块元数据 */
export function getCurriculumModule(
  moduleId: CurriculumModuleId,
): CurriculumModuleMeta {
  const found = CURRICULUM_MODULES.find((m) => m.id === moduleId);
  return found ?? CURRICULUM_MODULES[0];
}

/** 获取当前课程的下一节推荐课程 */
export function getNextLesson(currentLessonId: string): LessonSpec | undefined {
  const idx = ALL_LESSONS.findIndex((l) => l.id === currentLessonId);
  if (idx < 0 || idx >= ALL_LESSONS.length - 1) {
    return undefined;
  }
  return ALL_LESSONS[idx + 1];
}

/** 获取全学院课程与满星统计元数据 */
export function getCurriculumSummary(): {
  totalModules: number;
  totalLessons: number;
  maxPossibleStars: number;
} {
  return {
    totalModules: CURRICULUM_MODULES.length,
    totalLessons: ALL_LESSONS.length,
    maxPossibleStars: ALL_LESSONS.length * 3,
  };
}
