import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  BookOpen,
  ChevronRight,
  Flame,
  GraduationCap,
  Home,
  RotateCcw,
  Sparkles,
  Star,
  Target,
  Trophy,
} from 'lucide-react';
import {
  MATCH_TIERS,
  diagnoseRallyPerformance,
  getLessonById,
  getNextLesson,
  getOpponentByDifficulty,
} from '../curriculum';
import { useGameStore } from '../state/gameStore';
import type { AIDifficulty } from '../types/game';
import { useEngine } from './EngineContext';
import { MasteryRadar } from './MasteryRadar';

/**
 * Post-Lesson / Post-Drill / Post-Match Championship Report Modal
 * Displays animated 1–3★ stars or Victory/Defeat banner, key telemetry stats,
 * 6-Axis Mastery Radar, pinpoint Chinese Coach Diagnosis, and Next Lesson CTA.
 */
export const SessionReportModal: React.FC = () => {
  const mode = useGameStore((s) => s.mode);
  const drillProgress = useGameStore((s) => s.drillProgress);
  const matchScore = useGameStore((s) => s.matchScore);
  const mastery = useGameStore((s) => s.mastery);
  const recentEvaluations = useGameStore((s) => s.recentEvaluations);
  const activeLessonId = useGameStore((s) => s.activeLessonId);
  const bestSmashKmh = useGameStore((s) => s.bestSmashKmh);
  const selectedPointsToWin = useGameStore((s) => s.selectedPointsToWin);

  const {
    restartSession,
    launchLesson,
    launchTacticalMission,
    launchMatch,
    enterMode,
    returnToMenu,
  } = useEngine();

  const [dismissedKey, setDismissedKey] = useState<string | null>(null);

  const isMatchFinished = mode === 'match' && Boolean(matchScore?.winner);
  const isDrillFinished =
    (mode === 'swing_lab' || mode === 'footwork_lab' || mode === 'tactics_lab') &&
    Boolean(drillProgress?.isCompleted);

  const reportKey = isMatchFinished
    ? `match_${matchScore?.opponentId}_${matchScore?.playerPoints}_${matchScore?.opponentPoints}`
    : isDrillFinished
      ? `drill_${drillProgress?.drillId}_${drillProgress?.currentRep}_${drillProgress?.averageScore}`
      : null;

  // Reset dismissal whenever a brand-new report key appears or session becomes active again
  useEffect(() => {
    if (!reportKey) {
      setDismissedKey(null);
    }
  }, [reportKey]);

  const coachDiagnostics = useMemo(() => {
    return diagnoseRallyPerformance({
      evaluations: recentEvaluations,
      splitStepHitRate: drillProgress?.splitStepHitRate,
      wonRally: isMatchFinished ? matchScore?.winner === 'player' : undefined,
    });
  }, [recentEvaluations, drillProgress?.splitStepHitRate, isMatchFinished, matchScore?.winner]);

  if (!reportKey || dismissedKey === reportKey) return null;

  const isVictory = isMatchFinished ? matchScore?.winner === 'player' : (drillProgress?.earnedStars ?? 0) >= 1;
  const currentLesson =
    getLessonById(drillProgress?.lessonId ?? activeLessonId ?? '') ?? null;
  const nextLesson = currentLesson ? getNextLesson(currentLesson.id) ?? null : null;

  const currentOpponent = isMatchFinished && matchScore
    ? getOpponentByDifficulty(matchScore.difficulty)
    : null;
  const nextOpponentTier = currentOpponent
    ? MATCH_TIERS.find((t) => t.tier === currentOpponent.tier + 1) ?? null
    : null;

  const perfectRatePct =
    recentEvaluations.length > 0
      ? Math.round(
          (recentEvaluations.filter((e) => e.grade === 'perfect' || e.grade === 'great').length /
            recentEvaluations.length) *
            100,
        )
      : 0;
  const peakSpeed =
    isMatchFinished && matchScore
      ? Math.round(matchScore.peakSmashKmh)
      : recentEvaluations.length > 0
        ? Math.round(Math.max(...recentEvaluations.map((e) => e.shuttleSpeedKmh)))
        : bestSmashKmh;

  const handleNextStep = () => {
    setDismissedKey(reportKey);
    if (isMatchFinished && nextOpponentTier) {
      launchMatch(nextOpponentTier.difficulty as AIDifficulty, selectedPointsToWin);
      return;
    }
    if (nextLesson) {
      if (nextLesson.tacticalMissionId) {
        launchTacticalMission(nextLesson.tacticalMissionId);
      } else if (nextLesson.mode === 'match') {
        enterMode('match');
      } else {
        launchLesson(nextLesson.id, nextLesson.mode);
      }
    } else {
      enterMode('academy');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-md p-4">
      <div className="glass-panel-strong relative w-full max-w-3xl max-h-[90vh] overflow-y-auto custom-scrollbar rounded-3xl border border-emerald-400/35 p-6 shadow-2xl animate-grade-pop">
        {/* Top Championship Banner */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 border-b border-white/10 pb-5">
          <div className="flex items-center gap-4 text-center sm:text-left">
            <div
              className={`flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border-2 ${
                isVictory
                  ? 'border-amber-400/80 bg-amber-500/20 text-amber-300 glow-amber'
                  : 'border-rose-400/60 bg-rose-500/15 text-rose-300'
              }`}
            >
              {isMatchFinished ? (
                <Trophy className="h-8 w-8" />
              ) : (
                <Award className="h-8 w-8" />
              )}
            </div>

            <div>
              <div className="text-[11px] font-black tracking-widest uppercase text-emerald-300">
                {isMatchFinished ? 'BWF MATCH REPORT · 赛后技术统计' : 'ACADEMY REPORT · 课程结算报告'}
              </div>
              <h2 className="mt-0.5 text-2xl font-black text-white">
                {isMatchFinished
                  ? matchScore?.winner === 'player'
                    ? `胜利！击败 ${currentOpponent?.nameZh ?? '对手'}`
                    : `惜败 ${currentOpponent?.nameZh ?? '对手'} · 再接再厉`
                  : drillProgress?.titleZh ?? '训练完成'}
              </h2>
              {isMatchFinished && matchScore && (
                <p className="mt-0.5 text-sm font-black telemetry-num text-amber-300">
                  最终比分 {matchScore.playerPoints} : {matchScore.opponentPoints} · 最长多拍{' '}
                  {matchScore.longestRally} 拍
                </p>
              )}
            </div>
          </div>

          {/* Animated 1-3★ Stars for Drills/Lessons */}
          {!isMatchFinished && drillProgress && (
            <div className="flex flex-col items-center">
              <div className="flex items-center gap-1.5">
                {[1, 2, 3].map((n) => {
                  const earned = n <= drillProgress.earnedStars;
                  return (
                    <Star
                      key={n}
                      className={`h-9 w-9 transition-all ${
                        earned
                          ? 'text-amber-400 fill-amber-400 drop-shadow-[0_0_12px_rgba(251,191,36,0.8)] scale-105'
                          : 'text-slate-700'
                      }`}
                    />
                  );
                })}
              </div>
              <span className="mt-1 text-xs font-black telemetry-num text-amber-200">
                综合评分 {Math.round(drillProgress.averageScore)} 分
              </span>
            </div>
          )}
        </div>

        {/* Body: Left Stats & Diagnosis + Right 6-Axis Mastery Radar */}
        <div className="mt-5 grid grid-cols-1 md:grid-cols-12 gap-5">
          {/* Left 7 Cols: Key Telemetry Metrics + AI Coach Diagnosis */}
          <div className="md:col-span-7 space-y-4">
            {/* Stat Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {isMatchFinished && matchScore ? (
                <>
                  <div className="rounded-xl bg-black/35 border border-white/10 p-3 text-center">
                    <div className="text-[10px] text-slate-400">制胜分</div>
                    <div className="mt-1 text-xl font-black telemetry-num text-emerald-300">
                      {matchScore.playerWinners}
                    </div>
                  </div>
                  <div className="rounded-xl bg-black/35 border border-white/10 p-3 text-center">
                    <div className="text-[10px] text-slate-400">非受迫失误</div>
                    <div className="mt-1 text-xl font-black telemetry-num text-rose-300">
                      {matchScore.playerUnforcedErrors}
                    </div>
                  </div>
                  <div className="rounded-xl bg-black/35 border border-white/10 p-3 text-center">
                    <div className="text-[10px] text-slate-400 flex items-center justify-center gap-0.5">
                      <Flame className="h-3 w-3 text-rose-400" />
                      峰值球速
                    </div>
                    <div className="mt-1 text-xl font-black telemetry-num text-amber-300">
                      {peakSpeed}
                    </div>
                    <div className="text-[9px] text-slate-400">km/h</div>
                  </div>
                  <div className="rounded-xl bg-black/35 border border-white/10 p-3 text-center">
                    <div className="text-[10px] text-slate-400">完美击球率</div>
                    <div className="mt-1 text-xl font-black telemetry-num text-sky-300">
                      {perfectRatePct}%
                    </div>
                  </div>
                </>
              ) : (
                <>
                  <div className="rounded-xl bg-black/35 border border-white/10 p-3 text-center">
                    <div className="text-[10px] text-slate-400">达成次数</div>
                    <div className="mt-1 text-xl font-black telemetry-num text-emerald-300">
                      {drillProgress?.successCount ?? 0}/{drillProgress?.totalReps ?? 0}
                    </div>
                  </div>
                  <div className="rounded-xl bg-black/35 border border-white/10 p-3 text-center">
                    <div className="text-[10px] text-slate-400">最高杀球/球速</div>
                    <div className="mt-1 text-xl font-black telemetry-num text-amber-300">
                      {peakSpeed || '--'}
                    </div>
                    <div className="text-[9px] text-slate-400">km/h</div>
                  </div>
                  <div className="rounded-xl bg-black/35 border border-white/10 p-3 text-center">
                    <div className="text-[10px] text-slate-400">启动步协同</div>
                    <div className="mt-1 text-xl font-black telemetry-num text-sky-300">
                      {Math.round((drillProgress?.splitStepHitRate ?? 0) * 100)}%
                    </div>
                  </div>
                  <div className="rounded-xl bg-black/35 border border-white/10 p-3 text-center">
                    <div className="text-[10px] text-slate-400">握拍准确率</div>
                    <div className="mt-1 text-xl font-black telemetry-num text-violet-300">
                      {Math.round((drillProgress?.gripAccuracyRate ?? 0) * 100)}%
                    </div>
                  </div>
                </>
              )}
            </div>

            {/* Pinpoint Chinese Coach Diagnosis */}
            <div className="rounded-2xl border border-sky-400/25 bg-slate-900/75 p-4 space-y-2.5">
              <div className="flex items-center gap-1.5 text-xs font-black text-sky-300">
                <BookOpen className="h-4 w-4" />
                AI 教练深度复盘诊断
              </div>
              {coachDiagnostics.map((tip) => (
                <div
                  key={tip.id}
                  className="rounded-xl border border-white/10 bg-black/30 p-3 text-xs space-y-1"
                >
                  <div className="font-bold text-white flex items-center gap-1.5">
                    <Sparkles className="h-3.5 w-3.5 text-amber-400 shrink-0" />
                    {tip.titleZh}
                  </div>
                  <p className="text-slate-300 leading-relaxed">{tip.messageZh}</p>
                  {tip.correctionZh && (
                    <p className="text-emerald-300/95 leading-relaxed">
                      建议：{tip.correctionZh}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Right 5 Cols: 6-Axis Mastery Radar & Next Recommendation */}
          <div className="md:col-span-5 flex flex-col justify-between gap-3">
            <div className="rounded-2xl border border-emerald-400/20 bg-black/35 p-3.5 flex flex-col items-center">
              <div className="text-[11px] font-black tracking-wider text-emerald-300 uppercase mb-1">
                六维技能成长雷达
              </div>
              <MasteryRadar stats={mastery} size={196} />
            </div>

            {(nextLesson || (isMatchFinished && nextOpponentTier)) && (
              <div className="rounded-xl border border-amber-400/35 bg-amber-500/10 p-3 text-xs">
                <div className="flex items-center gap-1 text-[10px] font-black text-amber-300 uppercase">
                  <Target className="h-3.5 w-3.5" />
                  推荐进阶目标
                </div>
                <div className="mt-1 font-bold text-white">
                  {isMatchFinished && nextOpponentTier
                    ? `挑战第 ${nextOpponentTier.tier} 阶：${nextOpponentTier.nameZh}`
                    : nextLesson?.titleZh}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Footer Action Buttons */}
        <div className="mt-6 pt-4 border-t border-white/10 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setDismissedKey(reportKey);
                returnToMenu();
              }}
              className="rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 px-3.5 py-2.5 text-xs font-bold text-slate-200 flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Home className="h-4 w-4" />
              主大厅
            </button>
            <button
              type="button"
              onClick={() => {
                setDismissedKey(reportKey);
                enterMode('academy');
              }}
              className="rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 px-3.5 py-2.5 text-xs font-bold text-slate-200 flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <GraduationCap className="h-4 w-4 text-emerald-400" />
              返回学院
            </button>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                setDismissedKey(reportKey);
                restartSession();
              }}
              className="rounded-xl border border-sky-400/50 bg-sky-500/15 hover:bg-sky-500/25 px-4 py-2.5 text-xs font-black text-sky-200 flex items-center gap-1.5 transition-all cursor-pointer"
            >
              <RotateCcw className="h-4 w-4" />
              {isMatchFinished ? '再战一局' : '再练一次'}
            </button>

            <button
              type="button"
              onClick={handleNextStep}
              className="rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:brightness-110 active:scale-95 px-5 py-2.5 text-xs font-black text-slate-950 flex items-center gap-1.5 shadow-lg transition-all cursor-pointer"
            >
              {isMatchFinished && nextOpponentTier
                ? `挑战 ${nextOpponentTier.nameZh}`
                : nextLesson
                  ? '进入下一课'
                  : '查看学院总览'}
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
