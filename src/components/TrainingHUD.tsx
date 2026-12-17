import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Camera,
  ChevronDown,
  Flame,
  Gauge,
  Ghost,
  Keyboard,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useGameStore } from '../state/gameStore';
import type {
  BiomechanicsPhase,
  FootworkDrillSpec,
  LessonSpec,
  ShotSpec,
  TacticalMission,
} from '../types/game';
import { useEngine } from './EngineContext';
import { ActionControlBar } from './training/ActionControlBar';
import { FootworkOverlay } from './training/FootworkOverlay';
import { SwingTelemetryPanel } from './training/SwingTelemetryPanel';
import { TacticsOverlay } from './training/TacticsOverlay';
import { CAMERA_PRESET_LABELS, TIMING_GRADE_STYLE } from './uiConstants';

interface TrainingHUDProps {
  lessons: LessonSpec[];
  biomechPhases: BiomechanicsPhase[];
  shotSpecs: ShotSpec[];
  footworkDrills: FootworkDrillSpec[];
  tacticalMissions: TacticalMission[];
}

const MODE_BADGE_MAP: Record<string, { titleZh: string; en: string; cls: string }> = {
  swing_lab: {
    titleZh: '挥拍动力链特训',
    en: 'SWING LAB',
    cls: 'border-sky-400/50 bg-sky-500/20 text-sky-200',
  },
  footwork_lab: {
    titleZh: '米字步法特训',
    en: 'FOOTWORK LAB',
    cls: 'border-amber-400/50 bg-amber-500/20 text-amber-200',
  },
  tactics_lab: {
    titleZh: '实战战术闯关',
    en: 'TACTICS LAB',
    cls: 'border-violet-400/50 bg-violet-500/20 text-violet-200',
  },
};

export const TrainingHUD: React.FC<TrainingHUDProps> = ({
  lessons,
  biomechPhases,
  shotSpecs,
  footworkDrills,
  tacticalMissions,
}) => {
  const mode = useGameStore((s) => s.mode);
  const activeLessonId = useGameStore((s) => s.activeLessonId);
  const activeMissionId = useGameStore((s) => s.activeMissionId);
  const cameraPreset = useGameStore((s) => s.cameraPreset);
  const slowMoScale = useGameStore((s) => s.slowMoScale);
  const paused = useGameStore((s) => s.paused);
  const drillProgress = useGameStore((s) => s.drillProgress);
  const lastShotEvaluation = useGameStore((s) => s.lastShotEvaluation);
  const countdownSec = useGameStore((s) => s.hud.countdownSec);
  const audioMuted = useGameStore((s) => s.audioMuted);
  const toggleAudioMuted = useGameStore((s) => s.toggleAudioMuted);
  const setShowControlsHelp = useGameStore((s) => s.setShowControlsHelp);

  const {
    returnToMenu,
    enterMode,
    launchLesson,
    launchTacticalMission,
    cycleCameraPreset,
    toggleSlowMo,
    togglePaused,
    restartSession,
    ghostCoachVisible,
    toggleGhostCoach,
  } = useEngine();

  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [gradePopupVisible, setGradePopupVisible] = useState(false);

  // Show brief non-blocking floating grade badge whenever a new shot evaluation arrives
  useEffect(() => {
    if (!lastShotEvaluation) return;
    setGradePopupVisible(true);
    const timer = window.setTimeout(() => setGradePopupVisible(false), 1450);
    return () => window.clearTimeout(timer);
  }, [lastShotEvaluation]);

  const modeLessons = useMemo(
    () => lessons.filter((l) => l.mode === mode).sort((a, b) => a.order - b.order),
    [lessons, mode],
  );

  const activeLesson = useMemo(
    () => lessons.find((l) => l.id === activeLessonId) ?? modeLessons[0] ?? null,
    [activeLessonId, lessons, modeLessons],
  );

  const activeMission = useMemo(
    () =>
      tacticalMissions.find((m) => m.id === activeMissionId) ??
      tacticalMissions[0] ??
      null,
    [activeMissionId, tacticalMissions],
  );

  const activeFootworkDrill = useMemo(() => {
    if (activeLesson?.footworkDrillId) {
      return footworkDrills.find((d) => d.id === activeLesson.footworkDrillId) ?? footworkDrills[0] ?? null;
    }
    return footworkDrills[0] ?? null;
  }, [activeLesson, footworkDrills]);

  const modeBadge = MODE_BADGE_MAP[mode] ?? MODE_BADGE_MAP.swing_lab;
  const activeTitle =
    mode === 'tactics_lab'
      ? activeMission?.titleZh ?? drillProgress?.titleZh ?? '战术情景闯关'
      : drillProgress?.titleZh ?? activeLesson?.titleZh ?? modeBadge.titleZh;

  const isSlowMo = slowMoScale < 0.85;
  const gradeStyle = lastShotEvaluation
    ? TIMING_GRADE_STYLE[lastShotEvaluation.grade]
    : null;

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-4">
      {/* TOP BROADCAST TOOLBAR */}
      <header className="flex flex-wrap items-center justify-between gap-2">
        {/* Left: Exit + Mode Badge + Active Lesson & Quick Switcher */}
        <div className="pointer-events-auto flex items-center gap-2 relative">
          <button
            type="button"
            onClick={() => enterMode('academy')}
            className="glass-panel rounded-xl px-3 py-2 text-xs font-bold text-slate-200 hover:bg-white/15 hover:text-white flex items-center gap-1.5 transition-colors cursor-pointer"
            title="返回学院"
          >
            <ArrowLeft className="h-4 w-4" />
            <span className="hidden sm:inline">学院</span>
          </button>

          <div className="glass-panel rounded-xl px-3 py-1.5 flex items-center gap-2.5">
            <span className={`rounded-md border px-2 py-0.5 text-[10px] font-black ${modeBadge.cls}`}>
              {modeBadge.titleZh}
            </span>

            <button
              type="button"
              onClick={() => setSwitcherOpen((o) => !o)}
              className="flex items-center gap-1.5 text-xs font-black text-white hover:text-emerald-300 transition-colors cursor-pointer max-w-[200px] sm:max-w-[260px]"
            >
              <span className="truncate">{activeTitle}</span>
              <ChevronDown
                className={`h-3.5 w-3.5 shrink-0 text-slate-400 transition-transform ${
                  switcherOpen ? 'rotate-180' : ''
                }`}
              />
            </button>
          </div>

          {/* Quick Lesson / Mission Switcher Popover */}
          {switcherOpen && (
            <div className="absolute left-0 top-12 z-40 w-[300px] glass-panel-strong rounded-2xl p-2 border border-white/15 shadow-2xl">
              <div className="px-2.5 py-1 text-[10px] font-bold tracking-wider text-slate-400 uppercase">
                {mode === 'tactics_lab' ? '切换战术任务' : '切换当前模块课程'}
              </div>
              <div className="mt-1 space-y-1 max-h-64 overflow-y-auto custom-scrollbar">
                {mode === 'tactics_lab'
                  ? tacticalMissions.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => {
                          setSwitcherOpen(false);
                          launchTacticalMission(m.id);
                        }}
                        className={`w-full rounded-xl px-3 py-2 text-left text-xs transition-colors cursor-pointer ${
                          activeMission?.id === m.id
                            ? 'bg-violet-500/25 text-white border border-violet-400/50 font-bold'
                            : 'text-slate-300 hover:bg-white/10'
                        }`}
                      >
                        0{m.order}. {m.titleZh}
                      </button>
                    ))
                  : modeLessons.map((lesson) => (
                      <button
                        key={lesson.id}
                        type="button"
                        onClick={() => {
                          setSwitcherOpen(false);
                          launchLesson(lesson.id, lesson.mode);
                        }}
                        className={`w-full rounded-xl px-3 py-2 text-left text-xs transition-colors cursor-pointer ${
                          activeLesson?.id === lesson.id
                            ? 'bg-emerald-500/25 text-white border border-emerald-400/50 font-bold'
                            : 'text-slate-300 hover:bg-white/10'
                        }`}
                      >
                        <div className="font-bold">{lesson.titleZh}</div>
                        <div className="text-[10px] text-slate-400 truncate">
                          {lesson.subtitleZh}
                        </div>
                      </button>
                    ))}
              </div>
            </div>
          )}
        </div>

        {/* Center-Top: Live Drill Progress, Score & Streak Pill */}
        {drillProgress && (
          <div className="broadcast-pill rounded-2xl px-4 py-1.5 flex items-center gap-4">
            <div className="text-center">
              <div className="text-[9px] font-bold tracking-wider text-slate-400 uppercase">
                {mode === 'tactics_lab' ? '战术进度' : '进度'}
              </div>
              {mode === 'tactics_lab' ? (
                <div className="text-sm font-black telemetry-num text-white leading-tight">
                  <span className="text-amber-300">
                    步骤{' '}
                    {Math.min(
                      (drillProgress.tacticalStepIndex ?? 0) + 1,
                      drillProgress.tacticalTotalSteps ?? activeMission?.steps.length ?? 3,
                    )}
                    /{drillProgress.tacticalTotalSteps ?? activeMission?.steps.length ?? 3}
                  </span>
                  <span className="mx-1.5 text-slate-500">·</span>
                  <span>
                    {Math.min(drillProgress.currentRep, drillProgress.totalReps)}/
                    <span className="text-slate-400">{drillProgress.totalReps} 轮</span>
                  </span>
                </div>
              ) : (
                <div className="text-sm font-black telemetry-num text-white leading-tight">
                  {Math.min(drillProgress.currentRep, drillProgress.totalReps)} /{' '}
                  <span className="text-slate-400">{drillProgress.totalReps} 球</span>
                </div>
              )}
            </div>

            <div className="h-6 w-px bg-white/10" />

            <div className="text-center">
              <div className="text-[9px] font-bold tracking-wider text-slate-400 uppercase">
                均分
              </div>
              <div className="text-sm font-black telemetry-num text-emerald-300 leading-tight">
                {Math.round(drillProgress.averageScore)}
              </div>
            </div>

            <div className="h-6 w-px bg-white/10" />

            <div className="flex items-center gap-1">
              <Flame className="h-4 w-4 text-amber-400" />
              <div>
                <div className="text-[9px] font-bold tracking-wider text-slate-400 uppercase">
                  连击
                </div>
                <div className="text-sm font-black telemetry-num text-amber-300 leading-tight">
                  {drillProgress.streak}x
                </div>
              </div>
            </div>

            {drillProgress.activePromptZh && (
              <>
                <div className="hidden lg:block h-6 w-px bg-white/10" />
                <div className="hidden lg:block max-w-[240px] truncate text-xs font-bold text-sky-200">
                  {drillProgress.activePromptZh}
                </div>
              </>
            )}
          </div>
        )}

        {/* Right: Camera, Ghost Coach, Slow-Mo, Restart, Controls, Audio, Pause */}
        <div className="pointer-events-auto flex items-center gap-1.5">
          <button
            type="button"
            onClick={cycleCameraPreset}
            className="glass-panel rounded-xl px-2.5 py-2 text-xs font-bold text-slate-200 hover:border-sky-400/50 hover:text-white flex items-center gap-1.5 transition-all cursor-pointer"
            title="切换机位 (C)"
          >
            <Camera className="h-3.5 w-3.5 text-sky-400" />
            <span className="hidden md:inline">
              {CAMERA_PRESET_LABELS[cameraPreset]?.shortZh ?? '机位'}
            </span>
            <kbd className="rounded bg-black/45 px-1 text-[10px] telemetry-num text-slate-400">
              C
            </kbd>
          </button>

          {mode === 'swing_lab' && (
            <button
              type="button"
              onClick={toggleGhostCoach}
              className={`glass-panel rounded-xl px-2.5 py-2 text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                ghostCoachVisible
                  ? 'border-cyan-400/60 bg-cyan-500/20 text-cyan-200'
                  : 'text-slate-300 hover:bg-white/10'
              }`}
              title="切换 3D 幽灵教练示范"
            >
              <Ghost className="h-3.5 w-3.5" />
              <span className="hidden xl:inline">幽灵教练</span>
            </button>
          )}

          <button
            type="button"
            onClick={toggleSlowMo}
            className={`glass-panel rounded-xl px-2.5 py-2 text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
              isSlowMo
                ? 'border-amber-400/70 bg-amber-500/25 text-amber-200 glow-amber'
                : 'text-slate-300 hover:bg-white/10'
            }`}
            title="切换 0.4x 生物力学慢放 (V)"
          >
            <Gauge className="h-3.5 w-3.5" />
            <span className="telemetry-num">{isSlowMo ? '0.4x' : '1.0x'}</span>
          </button>

          <button
            type="button"
            onClick={restartSession}
            className="glass-panel rounded-xl p-2 text-slate-200 hover:border-emerald-400/50 hover:text-white transition-all cursor-pointer"
            title="重新开始本课"
          >
            <RotateCcw className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => setShowControlsHelp(true)}
            className="glass-panel rounded-xl p-2 text-slate-200 hover:border-sky-400/50 hover:text-white transition-all cursor-pointer"
            title="键位与辅助设置"
          >
            <Keyboard className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={toggleAudioMuted}
            className="glass-panel rounded-xl p-2 text-slate-200 hover:text-white transition-all cursor-pointer"
            title={audioMuted ? '取消静音' : '静音'}
          >
            {audioMuted ? (
              <VolumeX className="h-4 w-4 text-rose-400" />
            ) : (
              <Volume2 className="h-4 w-4 text-emerald-400" />
            )}
          </button>

          <button
            type="button"
            onClick={togglePaused}
            className="glass-panel rounded-xl p-2 text-slate-200 hover:border-amber-400/50 hover:text-white transition-all cursor-pointer"
            title={paused ? '继续' : '暂停 (ESC)'}
          >
            {paused ? <Play className="h-4 w-4 text-emerald-400" /> : <Pause className="h-4 w-4" />}
          </button>

          <button
            type="button"
            onClick={returnToMenu}
            className="hidden sm:inline-flex glass-panel rounded-xl px-2.5 py-2 text-xs font-bold text-slate-300 hover:border-rose-400/50 hover:text-rose-200 transition-all cursor-pointer"
          >
            退出
          </button>
        </div>
      </header>

      {/* NON-BLOCKING FLOATING GRADE POPUP (Upper-Center, above court action!) */}
      {gradePopupVisible && lastShotEvaluation && gradeStyle && (
        <div
          key={lastShotEvaluation.timestampMs}
          className="pointer-events-none fixed left-1/2 top-20 -translate-x-1/2 z-30 flex flex-col items-center animate-grade-pop"
        >
          <div className="flex items-center gap-2">
            {lastShotEvaluation.grade === 'perfect' && (
              <Sparkles className="h-6 w-6 text-amber-300" />
            )}
            <span className={`text-2xl sm:text-3xl font-black tracking-tight telemetry-num ${gradeStyle.textClass}`}>
              {gradeStyle.en} · {gradeStyle.labelZh}
            </span>
          </div>
          <div className="mt-0.5 rounded-full bg-black/65 border border-white/15 px-3 py-0.5 text-xs font-bold telemetry-num text-white">
            {Math.round(lastShotEvaluation.shuttleSpeedKmh)} km/h · 评分 {Math.round(lastShotEvaluation.score)}
          </div>
        </div>
      )}

      {/* NON-BLOCKING COUNTDOWN OVERLAY (3-2-1) */}
      {countdownSec !== null && countdownSec > 0 && (
        <div className="pointer-events-none fixed left-1/2 top-1/3 -translate-x-1/2 -translate-y-1/2 z-30">
          <div className="text-7xl font-black telemetry-num text-amber-300 drop-shadow-[0_0_32px_rgba(251,191,36,0.75)] animate-grade-pop">
            {Math.ceil(countdownSec)}
          </div>
        </div>
      )}

      {/* MODE-SPECIFIC SIDE-DOCKED OVERLAYS (Center court remains wide open!) */}
      {mode === 'swing_lab' && (
        <SwingTelemetryPanel
          biomechPhases={biomechPhases}
          shotSpecs={shotSpecs}
          showShotSelector={true}
        />
      )}

      {mode === 'footwork_lab' && (
        <>
          <FootworkOverlay activeDrill={activeFootworkDrill} />
          <SwingTelemetryPanel
            biomechPhases={biomechPhases}
            shotSpecs={shotSpecs}
            showShotSelector={false}
            showKineticChain={false}
          />
        </>
      )}

      {mode === 'tactics_lab' && (
        <>
          <TacticsOverlay missions={tacticalMissions} activeMission={activeMission} />
          <SwingTelemetryPanel
            biomechPhases={biomechPhases}
            shotSpecs={shotSpecs}
            showShotSelector={false}
            showKineticChain={false}
          />
        </>
      )}

      {/* BOTTOM-CENTER SHOT & GRIP ACTION BAR */}
      <footer className="flex justify-center">
        <ActionControlBar compact={true} />
      </footer>
    </div>
  );
};
