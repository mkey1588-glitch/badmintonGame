import React, { useCallback, useEffect, useMemo } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  ArrowLeft,
  Eye,
  Flame,
  GraduationCap,
  Hand,
  Hash,
  Layers,
  MousePointer2,
  Play,
  RotateCw,
  ShieldAlert,
  Sparkles,
  Star,
  Timer,
  Trophy,
  Zap,
} from 'lucide-react';
import { soundEngine } from '../audio/soundEngine';
import { useGameStore } from '../state/gameStore';
import type {
  GripQuickDrawPrompt,
  GripSpec,
  GripType,
  HandleBevelSpec,
} from '../types/game';
import { useEngine } from './EngineContext';
import { GRIP_META, SHOT_META } from './uiConstants';

interface GripLabUIProps {
  gripSpecs: Record<GripType, GripSpec>;
  handleBevels: HandleBevelSpec[];
  quickDrawPrompts: GripQuickDrawPrompt[];
}

const GRIP_TAB_ORDER: GripType[] = [
  'forehand',
  'backhand',
  'panhandle',
  'bevel',
  'wrong_frying_pan',
];

const QUICK_DRAW_BUTTONS: Array<{
  grip: GripType;
  primaryKey: string;
  altKey: string;
  label: string;
  shortCue: string;
}> = [
  {
    grip: 'forehand',
    primaryKey: 'Q',
    altKey: '1',
    label: '正手通用握拍',
    shortCue: '虎口对2号斜棱',
  },
  {
    grip: 'backhand',
    primaryKey: 'E',
    altKey: '2',
    label: '反手拇指握拍',
    shortCue: '拇指顶7号宽面',
  },
  {
    grip: 'panhandle',
    primaryKey: 'R',
    altKey: '3',
    label: '网前钳式扑球',
    shortCue: '短握拍面正对网',
  },
  {
    grip: 'bevel',
    primaryKey: 'T',
    altKey: '4',
    label: '斜拍面过渡握',
    shortCue: '拇指滑至8号斜棱',
  },
];

const PRESSURE_LABELS: Record<string, { text: string; cls: string }> = {
  lock: { text: '核心发力锁点', cls: 'bg-rose-500/20 text-rose-200 border-rose-400/45' },
  anchor: { text: '定位支点', cls: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/45' },
  light: { text: '轻搭辅助', cls: 'bg-sky-500/20 text-sky-200 border-sky-400/40' },
  relaxed: { text: '放松留空', cls: 'bg-slate-500/20 text-slate-300 border-slate-400/30' },
};

export const GripLabUI: React.FC<GripLabUIProps> = ({
  gripSpecs,
  handleBevels,
  quickDrawPrompts,
}) => {
  const selectedGrip = useGameStore((s) => s.selectedGripPreview);
  const playerGrip = useGameStore((s) => s.hud.playerGrip);
  const gripExplodedView = useGameStore((s) => s.gripExplodedView);
  const drillProgress = useGameStore((s) => s.drillProgress);
  const completedLessons = useGameStore((s) => s.completedLessons);

  const {
    returnToMenu,
    enterMode,
    selectGripPreview,
    toggleGripExploded,
    bevelLabelsVisible,
    toggleBevelLabels,
    triggerGripPronationDemo,
    pronationDemoActive,
    startGripQuickDraw,
    selectActiveGrip,
  } = useEngine();

  const isQuickDrawSession = drillProgress?.drillId === 'grip_quick_draw';
  const isQuickDrawActive = isQuickDrawSession && !drillProgress.isCompleted;
  const isQuickDrawFinished = isQuickDrawSession && drillProgress.isCompleted;

  const qdRecord =
    completedLessons['grip_quick_draw_challenge'] ??
    completedLessons['grip_switch_drill'];
  const activeSpec = gripSpecs[selectedGrip];
  const isErrorDemo = Boolean(activeSpec?.isErrorDemo);

  const handleChooseGrip = useCallback(
    (grip: GripType) => {
      soundEngine.unlock();
      selectGripPreview(grip);
      selectActiveGrip(grip);
    },
    [selectActiveGrip, selectGripPreview],
  );

  // Support digit keys 1-4 in Grip Lab in addition to BadmintonEngine's Q/E/R/T grip keys
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      const map: Record<string, GripType> = {
        '1': 'forehand',
        '2': 'backhand',
        '3': 'panhandle',
        '4': 'bevel',
      };
      const targetGrip = map[e.key];
      if (!targetGrip) return;
      e.preventDefault();
      handleChooseGrip(targetGrip);
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleChooseGrip]);

  const timeRemaining = drillProgress?.timeRemainingSec ?? 0;
  const countdownRatio = useMemo(() => {
    if (!isQuickDrawActive) return 0;
    const maxWindow = 2.0;
    return Math.max(0, Math.min(1, timeRemaining / maxWindow));
  }, [isQuickDrawActive, timeRemaining]);

  const circleCircumference = 2 * Math.PI * 36;
  const strokeDashoffset = circleCircumference * (1 - countdownRatio);

  if (!activeSpec) return null;

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-4">
      {/* Top Floating Bar — center stays completely unobstructed */}
      <header className="flex flex-wrap items-center justify-between gap-2">
        <div className="pointer-events-auto flex items-center gap-2">
          <button
            type="button"
            onClick={returnToMenu}
            className="glass-panel rounded-xl px-3 py-2 text-xs font-bold text-slate-200 hover:bg-white/10 hover:text-white flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" />
            主菜单
          </button>
          <button
            type="button"
            onClick={() => enterMode('academy')}
            className="glass-panel rounded-xl px-3 py-2 text-xs font-bold text-emerald-200 hover:bg-emerald-500/15 flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <GraduationCap className="h-4 w-4 text-emerald-400" />
            学院课程
          </button>
        </div>

        {/* Center-top compact title pill */}
        <div className="broadcast-pill rounded-full px-4 py-1.5 flex items-center gap-2.5">
          <Hand className="h-4 w-4 text-emerald-400" />
          <span className="text-xs font-black tracking-wide text-white">
            3D 握拍解剖实验室
          </span>
          <span className="hidden sm:inline text-slate-500">|</span>
          <span className="hidden sm:flex items-center gap-1 text-[11px] text-sky-300">
            <MousePointer2 className="h-3 w-3" />
            左键拖动 360° 观察 · 滚轮缩放
          </span>
        </div>

        {/* Interactive 3D Studio Toggles */}
        <div className="pointer-events-auto flex items-center gap-1.5">
          <button
            type="button"
            onClick={toggleBevelLabels}
            className={`glass-panel rounded-xl px-3 py-2 text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
              bevelLabelsVisible
                ? 'border-sky-400/60 bg-sky-500/20 text-sky-200'
                : 'text-slate-300 hover:bg-white/10'
            }`}
          >
            <Hash className="h-3.5 w-3.5" />
            八面棱线编号
          </button>
          <button
            type="button"
            onClick={toggleGripExploded}
            className={`glass-panel rounded-xl px-3 py-2 text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
              gripExplodedView
                ? 'border-emerald-400/65 bg-emerald-500/20 text-emerald-200 glow-emerald'
                : 'text-slate-300 hover:bg-white/10'
            }`}
          >
            <Layers className="h-3.5 w-3.5" />
            透视剖析视图
          </button>
          <button
            type="button"
            onClick={triggerGripPronationDemo}
            className={`rounded-xl border px-3 py-2 text-xs font-black flex items-center gap-1.5 transition-all cursor-pointer ${
              pronationDemoActive
                ? 'border-amber-400 bg-amber-500/30 text-amber-100 glow-amber'
                : 'border-amber-400/50 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25'
            }`}
          >
            <RotateCw className={`h-3.5 w-3.5 ${pronationDemoActive ? 'animate-spin' : ''}`} />
            播放内旋发力示范
          </button>
        </div>
      </header>

      {/* Middle Row: Left Anatomy Panel + Open 65% Center 3D Viewport + Right Quick-Draw Panel */}
      <div className="flex-1 min-h-0 my-3 flex items-stretch justify-between gap-4">
        {/* LEFT PANEL: 5 Grip Selector Tabs + Anatomical Breakdown */}
        <aside className="pointer-events-auto glass-panel rounded-2xl w-[320px] xl:w-[348px] max-w-[42vw] flex flex-col overflow-hidden border border-white/15">
          {/* 5 Grip Tabs */}
          <div className="shrink-0 p-2.5 border-b border-white/10 bg-black/25 grid grid-cols-1 gap-1.5">
            {GRIP_TAB_ORDER.map((gripId) => {
              const spec = gripSpecs[gripId];
              if (!spec) return null;
              const isSelected = selectedGrip === gripId;
              const isErr = Boolean(spec.isErrorDemo);
              const keyHint = GRIP_META[gripId].keyHint;

              return (
                <button
                  key={gripId}
                  type="button"
                  onClick={() => handleChooseGrip(gripId)}
                  className={`flex items-center justify-between rounded-xl border px-3 py-2 text-left transition-all cursor-pointer ${
                    isSelected
                      ? isErr
                        ? 'border-rose-500/80 bg-rose-500/20 text-rose-100 glow-crimson'
                        : 'border-emerald-400/75 bg-emerald-500/20 text-white glow-emerald'
                      : isErr
                        ? 'border-rose-500/30 bg-rose-500/5 text-rose-300/90 hover:bg-rose-500/15'
                        : 'border-white/10 bg-white/[0.03] text-slate-300 hover:bg-white/10'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    {isErr ? (
                      <AlertTriangle className="h-4 w-4 text-rose-400 shrink-0" />
                    ) : (
                      <kbd className="rounded bg-black/45 px-1.5 py-0.5 text-[10px] font-black telemetry-num border border-white/15 text-emerald-300">
                        {keyHint}
                      </kbd>
                    )}
                    <span className="text-xs font-black truncate">{spec.nameZh}</span>
                  </div>
                  <span className="text-[10px] text-slate-400 shrink-0 ml-2">
                    {isErr ? '错误警示' : `Bevel ${spec.thumbBevel}`}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Scrollable Anatomical Details */}
          <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar p-3.5 space-y-3">
            <div>
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-black text-white">{activeSpec.nameZh}</h2>
                <span className="text-[10px] font-bold text-sky-300 telemetry-num">
                  拍面 {activeSpec.racketFaceAngleDeg > 0 ? '+' : ''}
                  {activeSpec.racketFaceAngleDeg}°
                </span>
              </div>
              <p className="text-[11px] text-slate-300 mt-0.5 leading-snug">
                {activeSpec.subtitleZh}
              </p>
            </div>

            {/* Danger Banner for Wrong Frying-Pan Grip */}
            {isErrorDemo && (
              <div className="rounded-xl border border-rose-500/70 bg-rose-500/15 p-3 space-y-1.5 glow-crimson">
                <div className="flex items-center gap-1.5 text-xs font-black text-rose-200">
                  <AlertOctagon className="h-4 w-4 text-rose-400" />
                  解剖学危害警告 · 发力衰减 60%!
                </div>
                <p className="text-[11px] leading-relaxed text-rose-100/95">
                  手掌平压死握锁死了桡尺骨小臂内旋通道，只能靠肩肘硬抡大臂，极易引发网球肘与肩袖劳损！
                </p>
              </div>
            )}

            {/* Key Anatomical Anchors */}
            <div className="rounded-xl bg-black/35 border border-white/10 p-3 space-y-2 text-[11px]">
              <div className="flex items-start justify-between gap-2">
                <span className="text-slate-400 shrink-0">虎口 V 位</span>
                <span className="text-right font-semibold text-emerald-200">
                  {activeSpec.vWebBevel}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 border-t border-white/5 pt-1.5">
                <span className="text-slate-400">拇指受力面</span>
                <span className="font-bold text-amber-300 telemetry-num">
                  Bevel #{activeSpec.thumbBevel}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 border-t border-white/5 pt-1.5">
                <span className="text-slate-400">食指扳机位</span>
                <span className="font-bold text-sky-300 telemetry-num">
                  Bevel #{activeSpec.indexBevel}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 border-t border-white/5 pt-1.5">
                <span className="text-slate-400">掌心空隙</span>
                <span
                  className={`font-bold ${
                    activeSpec.palmGapRequired ? 'text-emerald-300' : 'text-rose-300'
                  }`}
                >
                  {activeSpec.palmGapRequired ? '必须留空 (松握瞬锁)' : '贴实 (仅限短距/或错误)'}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 border-t border-white/5 pt-1.5">
                <span className="text-slate-400">握持位置</span>
                <span className="font-bold text-slate-200">
                  {activeSpec.gripLengthRatio > 0.65
                    ? '高握近锥盖 (缩短力臂抢网)'
                    : '标准拍柄下段 (最大化鞭打力臂)'}
                </span>
              </div>
            </div>

            {/* Key Textbook Cue */}
            <div className="rounded-xl border border-emerald-400/30 bg-emerald-500/10 p-2.5 text-[11px]">
              <div className="font-bold text-emerald-300 mb-0.5 flex items-center gap-1">
                <Sparkles className="h-3.5 w-3.5" />
                核心记忆口诀
              </div>
              <p className="text-slate-200 leading-relaxed">{activeSpec.keyCueZh}</p>
            </div>

            {/* Finger Placement Detail List */}
            <div className="space-y-1.5">
              <div className="text-[10px] font-bold tracking-wider text-slate-400 uppercase">
                手指压点与八面对应
              </div>
              {activeSpec.fingerPlacements.map((fp, i) => {
                const pStyle = PRESSURE_LABELS[fp.pressureLevel] ?? PRESSURE_LABELS.light;
                return (
                  <div
                    key={`${fp.finger}-${i}`}
                    className="rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-2 text-[11px]"
                  >
                    <div className="flex items-center justify-between gap-1.5 mb-0.5">
                      <span className="font-bold text-white">{fp.labelZh}</span>
                      <div className="flex items-center gap-1">
                        <span className="rounded bg-black/50 px-1.5 py-0.2 text-[10px] font-bold telemetry-num text-sky-300 border border-white/10">
                          #{fp.targetBevel}
                        </span>
                        <span
                          className={`rounded border px-1.5 py-0.2 text-[9px] font-bold ${pStyle.cls}`}
                        >
                          {pStyle.text}
                        </span>
                      </div>
                    </div>
                    <p className="text-slate-300/90 leading-snug">{fp.noteZh}</p>
                  </div>
                );
              })}
            </div>

            {/* Common Mistakes */}
            {activeSpec.commonMistakes.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-[10px] font-bold tracking-wider text-rose-300 uppercase flex items-center gap-1">
                  <ShieldAlert className="h-3.5 w-3.5" />
                  易犯错误与纠偏
                </div>
                {activeSpec.commonMistakes.map((m) => (
                  <div
                    key={m.id}
                    className="rounded-lg border border-rose-400/25 bg-rose-500/10 p-2.5 text-[11px] space-y-1"
                  >
                    <div className="font-bold text-rose-200 flex items-center justify-between">
                      <span>{m.titleZh}</span>
                      {m.powerLossPct && (
                        <span className="telemetry-num text-rose-300">
                          -{m.powerLossPct}% 发力
                        </span>
                      )}
                    </div>
                    <p className="text-slate-300 leading-snug">{m.symptomZh}</p>
                    <p className="text-emerald-200/95 leading-snug">纠偏：{m.fixZh}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </aside>

        {/* RIGHT PANEL: Grip Quick-Draw Challenge (切拍快拔实战挑战 — synced to SimulationController!) */}
        <aside className="pointer-events-auto glass-panel rounded-2xl w-[300px] xl:w-[325px] max-w-[38vw] flex flex-col overflow-hidden border border-amber-400/25">
          <div className="shrink-0 p-3.5 border-b border-white/10 bg-gradient-to-r from-amber-500/15 to-transparent flex items-center justify-between">
            <div>
              <div className="flex items-center gap-1.5">
                <Zap className="h-4 w-4 text-amber-400" />
                <h2 className="text-xs font-black tracking-wide text-white">
                  切拍快拔实战挑战
                </h2>
              </div>
              <p className="text-[10px] text-amber-200/80 uppercase tracking-wider mt-0.5">
                GRIP QUICK-DRAW · {quickDrawPrompts.length} 轮连击
              </p>
            </div>
            {qdRecord && (
              <div className="flex items-center gap-0.5">
                {[1, 2, 3].map((n) => (
                  <Star
                    key={n}
                    className={`h-3.5 w-3.5 ${
                      n <= qdRecord.stars
                        ? 'text-amber-400 fill-amber-400'
                        : 'text-slate-600'
                    }`}
                  />
                ))}
              </div>
            )}
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar p-3.5 flex flex-col justify-between gap-3">
            {!isQuickDrawActive && !isQuickDrawFinished && (
              <div className="space-y-3">
                <div className="rounded-xl bg-black/35 border border-white/10 p-3 text-xs leading-relaxed text-slate-200">
                  实战中每拍来球线路都在变化！根据屏幕上闪现的来球信号，在倒计时结束前按下{' '}
                  <kbd className="rounded bg-white/10 px-1.5 py-0.5 font-bold text-emerald-300">Q</kbd>{' '}
                  <kbd className="rounded bg-white/10 px-1.5 py-0.5 font-bold text-sky-300">E</kbd>{' '}
                  <kbd className="rounded bg-white/10 px-1.5 py-0.5 font-bold text-amber-300">R</kbd>{' '}
                  <kbd className="rounded bg-white/10 px-1.5 py-0.5 font-bold text-violet-300">T</kbd>{' '}
                  （或点击按钮）瞬间切对握拍！
                </div>

                <div className="space-y-1.5">
                  {QUICK_DRAW_BUTTONS.map((btn) => (
                    <div
                      key={btn.grip}
                      className="flex items-center justify-between rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-1.5 text-[11px]"
                    >
                      <div className="flex items-center gap-2">
                        <kbd className="rounded bg-black/50 px-1.5 py-0.5 font-black telemetry-num text-emerald-300 border border-white/15">
                          {btn.primaryKey} / {btn.altKey}
                        </kbd>
                        <span className="font-bold text-white">{btn.label}</span>
                      </div>
                      <span className="text-slate-400">{btn.shortCue}</span>
                    </div>
                  ))}
                </div>

                {qdRecord && (
                  <div className="rounded-xl border border-amber-400/30 bg-amber-500/10 px-3 py-2 flex items-center justify-between text-xs">
                    <span className="text-amber-200 flex items-center gap-1.5">
                      <Trophy className="h-3.5 w-3.5 text-amber-400" />
                      历史最佳成绩
                    </span>
                    <span className="font-black telemetry-num text-white">
                      {qdRecord.bestScore} 分 · {qdRecord.stars}★
                    </span>
                  </div>
                )}

                <button
                  type="button"
                  onClick={startGripQuickDraw}
                  className="w-full rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 hover:brightness-110 active:scale-95 py-3 text-xs font-black text-slate-950 flex items-center justify-center gap-2 shadow-lg transition-all cursor-pointer"
                >
                  <Play className="h-4 w-4 fill-slate-950" />
                  开始切拍快拔挑战
                </button>
              </div>
            )}

            {isQuickDrawActive && drillProgress && (
              <div className="space-y-3">
                {/* Round Progress + Combo */}
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-300 telemetry-num">
                    第 {Math.min(drillProgress.currentRep + 1, drillProgress.totalReps)} /{' '}
                    {drillProgress.totalReps} 球
                  </span>
                  <span className="flex items-center gap-1 font-black telemetry-num text-amber-300">
                    <Flame className="h-3.5 w-3.5 text-orange-400" />
                    {drillProgress.streak} 连击
                  </span>
                </div>

                {/* Countdown Ring + Incoming Shuttle Cue */}
                <div className="rounded-2xl border border-amber-400/45 bg-slate-950/85 p-3.5 text-center relative overflow-hidden">
                  <div className="flex items-center justify-center mb-2">
                    <div className="relative h-20 w-20 flex items-center justify-center">
                      <svg className="h-20 w-20 -rotate-90" viewBox="0 0 84 84">
                        <circle
                          cx="42"
                          cy="42"
                          r="36"
                          fill="none"
                          stroke="rgba(148,163,184,0.18)"
                          strokeWidth="6"
                        />
                        <circle
                          cx="42"
                          cy="42"
                          r="36"
                          fill="none"
                          stroke={countdownRatio < 0.35 ? '#f43f5e' : '#fbbf24'}
                          strokeWidth="6"
                          strokeLinecap="round"
                          strokeDasharray={circleCircumference}
                          strokeDashoffset={strokeDashoffset}
                        />
                      </svg>
                      <div className="absolute inset-0 flex flex-col items-center justify-center">
                        <Timer className="h-3.5 w-3.5 text-amber-300 mb-0.5" />
                        <span className="text-base font-black telemetry-num text-white leading-none">
                          {timeRemaining.toFixed(1)}s
                        </span>
                      </div>
                    </div>
                  </div>

                  {drillProgress.expectedShot && (
                    <div className="flex items-center justify-center gap-1.5 mb-1.5">
                      <span className="rounded bg-rose-500/20 border border-rose-400/40 px-2 py-0.5 text-[10px] font-bold text-rose-200">
                        来球：{SHOT_META[drillProgress.expectedShot].nameZh}
                      </span>
                      <span className="rounded bg-emerald-500/20 border border-emerald-400/40 px-2 py-0.5 text-[10px] font-bold text-emerald-200">
                        当前：{GRIP_META[playerGrip].shortZh}
                      </span>
                    </div>
                  )}

                  <div className="text-sm font-black text-white leading-snug">
                    {drillProgress.activePromptZh}
                  </div>
                  {drillProgress.activeSubCueZh && (
                    <p className="mt-1 text-[11px] text-slate-400 leading-snug">
                      {drillProgress.activeSubCueZh}
                    </p>
                  )}
                </div>

                {/* Quick-Snap Grip Choice Buttons */}
                <div className="grid grid-cols-1 gap-1.5">
                  {QUICK_DRAW_BUTTONS.map((btn) => {
                    const isCurrent = playerGrip === btn.grip;
                    return (
                      <button
                        key={btn.grip}
                        type="button"
                        onClick={() => handleChooseGrip(btn.grip)}
                        className={`rounded-xl border px-3 py-2 text-left flex items-center justify-between transition-all cursor-pointer active:scale-[0.98] ${
                          isCurrent
                            ? 'border-emerald-400/75 bg-emerald-500/20 text-white'
                            : 'border-white/15 bg-white/5 hover:border-amber-400/70 hover:bg-amber-500/15'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <kbd className="rounded bg-black/55 border border-white/20 px-1.5 py-0.5 text-[11px] font-black telemetry-num text-amber-300">
                            {btn.primaryKey}
                          </kbd>
                          <span className="text-xs font-black text-white">{btn.label}</span>
                        </div>
                        <span className="text-[10px] text-slate-400">{btn.shortCue}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {isQuickDrawFinished && drillProgress && (
              <div className="space-y-3 text-center">
                <div className="rounded-2xl border border-emerald-400/45 bg-emerald-500/15 p-4">
                  <div className="flex justify-center gap-1 mb-2">
                    {[1, 2, 3].map((n) => (
                      <Star
                        key={n}
                        className={`h-7 w-7 ${
                          n <= drillProgress.earnedStars
                            ? 'text-amber-400 fill-amber-400 drop-shadow-[0_0_8px_rgba(251,191,36,0.7)]'
                            : 'text-slate-700'
                        }`}
                      />
                    ))}
                  </div>
                  <h3 className="text-base font-black text-white">切拍快拔挑战完成!</h3>
                  <div className="mt-3 grid grid-cols-3 gap-2">
                    <div className="rounded-lg bg-black/35 p-2">
                      <div className="text-[10px] text-slate-400">准确率</div>
                      <div className="text-base font-black telemetry-num text-emerald-300">
                        {Math.round(drillProgress.gripAccuracyRate * 100)}%
                      </div>
                    </div>
                    <div className="rounded-lg bg-black/35 p-2">
                      <div className="text-[10px] text-slate-400">最高连击</div>
                      <div className="text-base font-black telemetry-num text-amber-300">
                        {drillProgress.bestStreak}
                      </div>
                    </div>
                    <div className="rounded-lg bg-black/35 p-2">
                      <div className="text-[10px] text-slate-400">综合分</div>
                      <div className="text-base font-black telemetry-num text-sky-300">
                        {Math.round(drillProgress.averageScore)}
                      </div>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={startGripQuickDraw}
                  className="w-full rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:brightness-110 py-2.5 text-xs font-black text-slate-950 transition-all cursor-pointer"
                >
                  再冲一次三星极限
                </button>
                <button
                  type="button"
                  onClick={() => enterMode('academy')}
                  className="w-full rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 py-2 text-xs font-bold text-slate-200 transition-all cursor-pointer"
                >
                  返回学院进入下一课
                </button>
              </div>
            )}
          </div>
        </aside>
      </div>

      {/* Bottom Compact Octagonal Bevel 1-8 Reference Bar */}
      <footer className="flex justify-center">
        <div className="pointer-events-auto glass-panel rounded-xl px-3 py-1.5 flex items-center gap-1.5 overflow-x-auto max-w-full">
          <span className="text-[10px] font-bold text-slate-400 flex items-center gap-1 pr-1.5 border-r border-white/10 shrink-0">
            <Eye className="h-3 w-3 text-emerald-400" />
            八面棱线
          </span>
          {handleBevels.map((b) => {
            const isThumb = activeSpec.thumbBevel === b.bevel;
            const isIndex = activeSpec.indexBevel === b.bevel;
            return (
              <div
                key={b.bevel}
                title={`${b.nameZh}: ${b.roleZh}`}
                className={`rounded-lg border px-2 py-0.5 text-[10px] font-bold shrink-0 flex items-center gap-1 ${
                  isThumb
                    ? 'border-amber-400/75 bg-amber-500/20 text-amber-200'
                    : isIndex
                      ? 'border-emerald-400/75 bg-emerald-500/20 text-emerald-200'
                      : 'border-white/10 bg-black/30 text-slate-400'
                }`}
              >
                <span className="telemetry-num font-black">#{b.bevel}</span>
                <span>{b.isWideFace ? '宽面' : '棱'}</span>
                {isThumb && <span className="text-[9px] text-amber-300">拇</span>}
                {isIndex && <span className="text-[9px] text-emerald-300">食</span>}
              </div>
            );
          })}
        </div>
      </footer>
    </div>
  );
};
