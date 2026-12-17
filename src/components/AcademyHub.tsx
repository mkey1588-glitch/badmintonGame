import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  Clock,
  Flame,
  GraduationCap,
  Play,
  Sparkles,
  Star,
  Target,
  Trophy,
} from 'lucide-react';
import {
  getOverallMasteryScore,
  getTotalEarnedStars,
  useGameStore,
} from '../state/gameStore';
import type {
  CurriculumModuleId,
  GripSpec,
  LessonSpec,
  ShotSpec,
} from '../types/game';
import { useEngine } from './EngineContext';
import { MasteryRadar } from './MasteryRadar';
import { CURRICULUM_PILLARS, getMasteryRank } from './uiConstants';

interface AcademyHubProps {
  lessons: LessonSpec[];
  gripSpecs: GripSpec[];
  shotSpecs: ShotSpec[];
}

export const AcademyHub: React.FC<AcademyHubProps> = ({
  lessons,
  gripSpecs,
  shotSpecs,
}) => {
  const [selectedPillar, setSelectedPillar] = useState<CurriculumModuleId>('grip');

  const completedLessons = useGameStore((s) => s.completedLessons);
  const mastery = useGameStore((s) => s.mastery);
  const bestSmashKmh = useGameStore((s) => s.bestSmashKmh);
  const totalShotsHit = useGameStore((s) => s.totalShotsHit);
  const totalPerfectHits = useGameStore((s) => s.totalPerfectHits);
  const matchesWon = useGameStore((s) => s.matchesWon);

  const { returnToMenu, launchLesson, launchTacticalMission, enterMode } = useEngine();

  const totalStars = getTotalEarnedStars(completedLessons);
  const maxStars = Math.max(lessons.length * 3, 1);
  const overallScore = getOverallMasteryScore(mastery);
  const rank = getMasteryRank(overallScore);

  const lessonsByPillar = useMemo(() => {
    const grouped: Record<CurriculumModuleId, LessonSpec[]> = {
      grip: [],
      swing: [],
      footwork: [],
      tactics: [],
      match: [],
    };
    lessons.forEach((l) => {
      if (grouped[l.moduleId]) {
        grouped[l.moduleId].push(l);
      }
    });
    (Object.keys(grouped) as CurriculumModuleId[]).forEach((k) => {
      grouped[k].sort((a, b) => a.order - b.order);
    });
    return grouped;
  }, [lessons]);

  const activeLessons = lessonsByPillar[selectedPillar] ?? [];

  // Recommend first uncompleted or <3-star lesson
  const recommendedLesson = useMemo(() => {
    const ordered = [...lessons].sort((a, b) => {
      const pIdxA = CURRICULUM_PILLARS.findIndex((p) => p.id === a.moduleId);
      const pIdxB = CURRICULUM_PILLARS.findIndex((p) => p.id === b.moduleId);
      if (pIdxA !== pIdxB) return pIdxA - pIdxB;
      return a.order - b.order;
    });
    return (
      ordered.find((l) => !completedLessons[l.id]?.completed) ??
      ordered.find((l) => (completedLessons[l.id]?.stars ?? 0) < 3) ??
      ordered[0] ??
      null
    );
  }, [lessons, completedLessons]);

  const handleStartLesson = (lesson: LessonSpec) => {
    if (lesson.tacticalMissionId) {
      launchTacticalMission(lesson.tacticalMissionId);
      return;
    }
    if (lesson.mode === 'match') {
      const diffMatch = lesson.id.replace('match_tier_', '');
      if (
        diffMatch === 'novice' ||
        diffMatch === 'provincial' ||
        diffMatch === 'national' ||
        diffMatch === 'world_tour'
      ) {
        useGameStore.getState().setSelectedDifficulty(diffMatch);
      }
      enterMode('match');
      return;
    }
    launchLesson(lesson.id, lesson.mode);
  };

  const getMistakeHintForLesson = (lesson: LessonSpec): string => {
    const isGripLesson = lesson.moduleId === 'grip' || lesson.mode === 'grip_lab';
    if (isGripLesson && lesson.recommendedGrip) {
      const gSpec = gripSpecs.find((g) => g.id === lesson.recommendedGrip);
      if (gSpec && gSpec.commonMistakes.length > 0) {
        return `${gSpec.commonMistakes[0].titleZh}：${gSpec.commonMistakes[0].symptomZh}`;
      }
    }
    if (lesson.featuredShot) {
      const spec = shotSpecs.find((s) => s.shotType === lesson.featuredShot);
      if (spec && spec.commonMistakesZh.length > 0) {
        return spec.commonMistakesZh[0];
      }
    }
    if (lesson.recommendedGrip) {
      const gSpec = gripSpecs.find((g) => g.id === lesson.recommendedGrip);
      if (gSpec && gSpec.commonMistakes.length > 0) {
        return `${gSpec.commonMistakes[0].titleZh}：${gSpec.commonMistakes[0].symptomZh}`;
      }
    }
    return '切忌直臂甩大臂或站死等球，保持放松握拍与启动步节奏。';
  };

  const perfectRate =
    totalShotsHit > 0 ? Math.round((totalPerfectHits / totalShotsHit) * 100) : 0;

  return (
    <div className="fixed inset-0 z-30 flex flex-col bg-[#050a0e]/82 backdrop-blur-md">
      {/* Top Academy Navigation Bar */}
      <header className="shrink-0 border-b border-white/10 bg-[#070d14]/90 px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={returnToMenu}
            className="flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs font-bold text-slate-200 hover:bg-white/15 hover:text-white transition-colors cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" />
            返回主大厅
          </button>
          <div>
            <div className="flex items-center gap-2">
              <GraduationCap className="h-5 w-5 text-emerald-400" />
              <h1 className="text-lg font-black text-white tracking-wide">
                羽神系统教学学院 · 五阶成长路线
              </h1>
            </div>
            <p className="text-[11px] text-slate-400">
              从零基础八面握拍到 BWF 超级 1000 实战战术，每课均配有 3D 实时评估与教练纠错
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="hidden sm:flex items-center gap-2 rounded-xl border border-amber-400/30 bg-amber-500/10 px-3 py-1.5">
            <Star className="h-4 w-4 text-amber-400 fill-amber-400" />
            <span className="text-sm font-black telemetry-num text-amber-200">
              {totalStars} / {maxStars} ★
            </span>
          </div>
          <div className="rounded-xl border border-emerald-400/35 bg-emerald-500/15 px-3 py-1.5 text-xs font-black text-emerald-200">
            综合掌握度 <span className="telemetry-num text-sm ml-1">{overallScore}%</span>
          </div>
        </div>
      </header>

      {/* Main Split Workspace */}
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
        {/* Left Sidebar: Mastery Radar & Next Recommended Lesson */}
        <aside className="shrink-0 w-full lg:w-[310px] border-b lg:border-b-0 lg:border-r border-white/10 bg-[#070c12]/80 p-4 overflow-y-auto custom-scrollbar flex flex-col gap-4">
          {/* Player Profile + 6-Axis Radar */}
          <div className="glass-panel rounded-2xl p-4 border border-emerald-400/20">
            <div className="flex items-center justify-between mb-1">
              <span className="text-[10px] font-bold tracking-widest text-slate-400 uppercase">
                ATHLETE PROFILE
              </span>
              <span className={`rounded-md border px-2 py-0.5 text-[10px] font-black ${rank.badgeClass}`}>
                {rank.titleZh}
              </span>
            </div>

            <div className="flex justify-center my-1">
              <MasteryRadar stats={mastery} size={208} />
            </div>

            {/* Lifetime Quick Metrics */}
            <div className="grid grid-cols-3 gap-2 pt-2 border-t border-white/10 text-center">
              <div className="rounded-lg bg-black/30 p-1.5">
                <div className="text-[10px] text-slate-400 flex items-center justify-center gap-0.5">
                  <Flame className="h-3 w-3 text-rose-400" />
                  极速
                </div>
                <div className="text-sm font-black telemetry-num text-white">
                  {bestSmashKmh || '--'}
                </div>
              </div>
              <div className="rounded-lg bg-black/30 p-1.5">
                <div className="text-[10px] text-slate-400 flex items-center justify-center gap-0.5">
                  <Sparkles className="h-3 w-3 text-amber-400" />
                  完美率
                </div>
                <div className="text-sm font-black telemetry-num text-amber-300">
                  {perfectRate}%
                </div>
              </div>
              <div className="rounded-lg bg-black/30 p-1.5">
                <div className="text-[10px] text-slate-400 flex items-center justify-center gap-0.5">
                  <Trophy className="h-3 w-3 text-emerald-400" />
                  胜场
                </div>
                <div className="text-sm font-black telemetry-num text-emerald-300">
                  {matchesWon}
                </div>
              </div>
            </div>
          </div>

          {/* Recommended Next Lesson Card */}
          {recommendedLesson && (
            <div className="rounded-2xl border border-emerald-400/45 bg-gradient-to-br from-emerald-500/20 via-teal-900/25 to-slate-950/90 p-4 glow-emerald">
              <div className="flex items-center gap-1.5 text-[10px] font-black tracking-widest text-emerald-300 uppercase mb-1">
                <Target className="h-3.5 w-3.5" />
                教练推荐下一步
              </div>
              <h3 className="text-sm font-black text-white">{recommendedLesson.titleZh}</h3>
              <p className="mt-1 text-xs text-slate-300 leading-relaxed line-clamp-2">
                {recommendedLesson.summaryZh}
              </p>
              <button
                type="button"
                onClick={() => handleStartLesson(recommendedLesson)}
                className="mt-3 w-full rounded-xl bg-emerald-400 hover:bg-emerald-300 px-3.5 py-2 text-xs font-black text-slate-950 flex items-center justify-center gap-1.5 transition-all active:scale-95 cursor-pointer"
              >
                <Play className="h-3.5 w-3.5 fill-slate-950" />
                立即开始 3D 实战
              </button>
            </div>
          )}
        </aside>

        {/* Right Area: 5-Pillar Stage Tabs + Lesson Cards Grid */}
        <main className="flex-1 min-w-0 flex flex-col overflow-hidden p-4 sm:p-6">
          {/* 5-Pillar Stepper Tabs */}
          <div className="shrink-0 grid grid-cols-2 sm:grid-cols-5 gap-2 mb-5">
            {CURRICULUM_PILLARS.map((pillar) => {
              const pLessons = lessonsByPillar[pillar.id] ?? [];
              const pEarned = pLessons.reduce(
                (acc, l) => acc + (completedLessons[l.id]?.stars ?? 0),
                0,
              );
              const pMax = pLessons.length * 3;
              const isSelected = selectedPillar === pillar.id;

              return (
                <button
                  key={pillar.id}
                  type="button"
                  onClick={() => setSelectedPillar(pillar.id)}
                  className={`relative rounded-xl border p-3 text-left transition-all cursor-pointer ${
                    isSelected
                      ? 'border-emerald-400/75 bg-emerald-500/15 shadow-lg'
                      : 'border-white/10 bg-white/[0.03] hover:bg-white/[0.08]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1 mb-1">
                    <span
                      className="text-[10px] font-black telemetry-num px-1.5 py-0.5 rounded bg-black/45 border border-white/10"
                      style={{ color: pillar.accentHex }}
                    >
                      阶段 {pillar.stepNo}
                    </span>
                    <span className="text-[10px] font-bold telemetry-num text-amber-300">
                      ★ {pEarned}/{pMax}
                    </span>
                  </div>
                  <div className="text-xs sm:text-sm font-black text-white truncate">
                    {pillar.titleZh}
                  </div>
                  <div className="text-[10px] text-slate-400 truncate mt-0.5">
                    {pillar.subtitleZh}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Scrollable Lesson Cards */}
          <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar pr-1">
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 pb-6">
              {activeLessons.map((lesson) => {
                const record = completedLessons[lesson.id];
                const stars = record?.stars ?? 0;
                const mistakeHint = getMistakeHintForLesson(lesson);

                return (
                  <article
                    key={lesson.id}
                    className="glass-panel rounded-2xl border border-white/12 hover:border-emerald-400/50 p-5 flex flex-col justify-between transition-all"
                  >
                    <div>
                      {/* Card Header: Order, Difficulty, Stars */}
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2 text-[11px] mb-1">
                            <span className="rounded-md bg-emerald-500/15 border border-emerald-400/35 px-2 py-0.5 font-bold text-emerald-300 telemetry-num">
                              LESSON {lesson.order}
                            </span>
                            <span className="flex items-center gap-1 text-slate-400">
                              <Clock className="h-3 w-3" />
                              约 {lesson.estimatedMinutes} 分钟
                            </span>
                            <span className="text-amber-300/90">
                              难度 {'●'.repeat(lesson.difficulty)}
                              <span className="text-slate-600">
                                {'●'.repeat(5 - lesson.difficulty)}
                              </span>
                            </span>
                          </div>
                          <h2 className="text-base font-black text-white">{lesson.titleZh}</h2>
                          <p className="text-xs text-sky-300/90 mt-0.5">{lesson.subtitleZh}</p>
                        </div>

                        {/* 0-3★ Star Rating Display */}
                        <div className="shrink-0 flex flex-col items-end">
                          <div className="flex items-center gap-0.5">
                            {[1, 2, 3].map((n) => (
                              <Star
                                key={n}
                                className={`h-4 w-4 ${
                                  n <= stars
                                    ? 'text-amber-400 fill-amber-400 drop-shadow-[0_0_6px_rgba(251,191,36,0.65)]'
                                    : 'text-slate-600'
                                }`}
                              />
                            ))}
                          </div>
                          {record && record.bestScore > 0 && (
                            <span className="mt-1 text-[10px] font-bold telemetry-num text-emerald-300">
                              最高 {record.bestScore} 分
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Textbook Knowledge Summary */}
                      <div className="mt-3 rounded-xl bg-black/35 border border-white/10 p-3">
                        <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-300 mb-1">
                          <BookOpen className="h-3.5 w-3.5 text-sky-400" />
                          <span>教材精要 · {lesson.textbookRefZh}</span>
                        </div>
                        <p className="text-xs leading-relaxed text-slate-200/95">
                          {lesson.summaryZh}
                        </p>
                      </div>

                      {/* Biomechanical Focus Objectives */}
                      <div className="mt-3 space-y-1">
                        {lesson.objectivesZh.slice(0, 3).map((obj, idx) => (
                          <div key={idx} className="flex items-start gap-2 text-xs text-slate-300">
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0 mt-0.5" />
                            <span>{obj}</span>
                          </div>
                        ))}
                      </div>

                      {/* Common Beginner Mistake Warning */}
                      <div className="mt-3 rounded-xl border border-amber-400/25 bg-amber-500/10 px-3 py-2 flex items-start gap-2 text-[11px] text-amber-100/95">
                        <AlertTriangle className="h-3.5 w-3.5 text-amber-400 shrink-0 mt-0.5" />
                        <span>
                          <strong className="text-amber-300">新手易错警示：</strong>
                          {mistakeHint}
                        </span>
                      </div>
                    </div>

                    {/* Footer Action */}
                    <div className="mt-4 pt-3 border-t border-white/10 flex items-center justify-between gap-3">
                      <div className="text-[11px] text-slate-400">
                        三星达标线：
                        <span className="font-bold telemetry-num text-amber-300 ml-1">
                          {lesson.starThresholds.threeStar} 分
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleStartLesson(lesson)}
                        className="rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:brightness-110 active:scale-95 px-4 py-2 text-xs font-black text-slate-950 flex items-center gap-1.5 shadow-lg transition-all cursor-pointer"
                      >
                        <Play className="h-3.5 w-3.5 fill-slate-950" />
                        {record?.completed ? '重新挑战 3D 实战' : '开始 3D 实战'}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        </main>
      </div>
    </div>
  );
};
