import React from 'react';
import {
  Activity,
  CheckCircle2,
  Eye,
  Flame,
  Gauge,
  Play,
  Sparkles,
  Target,
  XCircle,
  Zap,
} from 'lucide-react';
import { useGameStore } from '../../state/gameStore';
import type { BiomechanicsPhase, ShotSpec, ShotType } from '../../types/game';
import { useEngine } from '../EngineContext';
import {
  BIOMECH_CHAIN_STAGES,
  GRIP_META,
  SHOT_META,
  TIMING_GRADE_STYLE,
} from '../uiConstants';

interface SwingTelemetryPanelProps {
  biomechPhases?: BiomechanicsPhase[];
  shotSpecs?: ShotSpec[];
  showShotSelector?: boolean;
  showKineticChain?: boolean;
}

const SWING_LAB_SHOTS: ShotType[] = ['clear', 'drop', 'smash', 'drive', 'net_spin', 'lift', 'serve_short'];

export const SwingTelemetryPanel: React.FC<SwingTelemetryPanelProps> = ({
  biomechPhases,
  shotSpecs,
  showShotSelector = true,
  showKineticChain = true,
}) => {
  const hud = useGameStore((s) => s.hud);
  const lastEval = useGameStore((s) => s.lastShotEvaluation);
  const selectedSwingShot = useGameStore((s) => s.selectedSwingShot);
  const activeBiomechPhase = useGameStore((s) => s.activeBiomechPhase);
  const assistSettings = useGameStore((s) => s.assistSettings);

  const { triggerSwingDemo, focusBiomechPhase } = useEngine();

  const liveJoint = hud.activeChainJoint ?? activeBiomechPhase;
  const activePhaseSpec = biomechPhases?.find((p) => p.id === liveJoint) ?? null;
  const currentShotSpec = shotSpecs?.find((s) => s.shotType === selectedSwingShot) ?? null;

  const showTimingBar =
    assistSettings.showTimingIndicator &&
    hud.hitTiming.visible &&
    !hud.splitStepWindow;
  const timingProgressPct = Math.max(0, Math.min(100, Math.round(hud.hitTiming.progress * 100)));

  return (
    <>
      {/* Left Dock: 5-Stage Kinetic Chain Visualizer & Shot Selector */}
      {(showKineticChain || showShotSelector) && (
        <div className="pointer-events-none fixed left-4 top-20 z-20 flex flex-col gap-2.5 w-[290px] max-w-[calc(100vw-2rem)]">
          {/* 5-Stage Kinetic Chain Card */}
          {showKineticChain && (
            <div className="pointer-events-auto glass-panel rounded-2xl p-3.5 border border-sky-400/25">
          <div className="flex items-center justify-between mb-2.5">
            <div className="flex items-center gap-1.5">
              <Zap className="h-4 w-4 text-amber-400" />
              <span className="text-xs font-black tracking-wide text-white">
                五段动力链鞭打序列
              </span>
            </div>
            <span className="text-[10px] font-bold tracking-wider text-sky-300/80 uppercase">
              KINETIC CHAIN
            </span>
          </div>

          <div className="space-y-1.5">
            {BIOMECH_CHAIN_STAGES.map((stage) => {
              const isActive = liveJoint === stage.id;
              const phaseData = biomechPhases?.find((p) => p.id === stage.id);
              return (
                <button
                  key={stage.id}
                  type="button"
                  onClick={() => focusBiomechPhase(isActive ? null : stage.id)}
                  className={`w-full flex items-center justify-between rounded-xl border px-2.5 py-1.5 text-left transition-all cursor-pointer ${
                    isActive
                      ? 'border-amber-400/80 bg-amber-500/20 text-white shadow-[0_0_16px_rgba(245,158,11,0.28)] scale-[1.01]'
                      : 'border-white/10 bg-white/[0.03] text-slate-300 hover:bg-white/10'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-black telemetry-num"
                      style={{
                        backgroundColor: isActive ? stage.accent : 'rgba(15,23,42,0.85)',
                        color: isActive ? '#050a0e' : stage.accent,
                        border: `1px solid ${stage.accent}`,
                      }}
                    >
                      {stage.order}
                    </span>
                    <div className="min-w-0">
                      <div className="text-xs font-bold leading-tight truncate">
                        {phaseData?.nameZh ?? stage.shortZh}
                      </div>
                      <div className="text-[10px] text-slate-400 truncate">
                        {phaseData?.bodyPartZh ?? stage.en}
                      </div>
                    </div>
                  </div>
                  <span
                    className={`h-2 w-2 rounded-full shrink-0 ${
                      isActive ? 'bg-amber-300 animate-ping' : 'bg-slate-600'
                    }`}
                  />
                </button>
              );
            })}
          </div>

              {/* Textbook detail for focused phase */}
              {activePhaseSpec && (
                <div className="mt-2.5 rounded-xl border border-amber-400/30 bg-amber-500/10 p-2.5 text-[11px] leading-relaxed">
                  <div className="font-bold text-amber-200">{activePhaseSpec.cueZh}</div>
                  <div className="mt-1 text-slate-300">{activePhaseSpec.mechanicsDetailZh}</div>
                  <div className="mt-1 text-rose-300/90">
                    避坑：{activePhaseSpec.commonErrorZh}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Shot Demo Switcher (in Swing Lab) */}
          {showShotSelector && (
          <div className="pointer-events-auto glass-panel rounded-2xl p-3 border border-white/12">
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] font-bold text-slate-300">幽灵教练技术示范</span>
              <button
                type="button"
                onClick={() => triggerSwingDemo(selectedSwingShot, 0.42)}
                className="flex items-center gap-1 rounded-md border border-cyan-400/50 bg-cyan-500/15 px-2 py-0.5 text-[11px] font-bold text-cyan-200 hover:bg-cyan-500/30 transition-colors cursor-pointer"
              >
                <Play className="h-3 w-3" />
                慢放示范
              </button>
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              {SWING_LAB_SHOTS.map((shot) => {
                const active = selectedSwingShot === shot;
                return (
                  <button
                    key={shot}
                    type="button"
                    onClick={() => triggerSwingDemo(shot, 0.5)}
                    className={`rounded-lg border px-1.5 py-1 text-[11px] font-bold transition-all cursor-pointer truncate ${
                      active
                        ? 'border-emerald-400/75 bg-emerald-500/20 text-emerald-200'
                        : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    {SHOT_META[shot].nameZh.replace('反手', '').replace('网前', '')}
                  </button>
                );
              })}
            </div>
            {currentShotSpec && (
              <div className="mt-2 rounded-lg bg-black/30 px-2.5 py-2 border border-white/5 text-[11px]">
                <div className="flex items-center justify-between text-emerald-300 font-bold">
                  <span>{currentShotSpec.nameZh}要点</span>
                  <span className="telemetry-num text-sky-300">
                    {currentShotSpec.idealContactHeightM[0].toFixed(1)}–
                    {currentShotSpec.idealContactHeightM[1].toFixed(1)}m
                  </span>
                </div>
                <p className="mt-0.5 text-slate-300 leading-snug">{currentShotSpec.keyCueZh}</p>
              </div>
            )}
          </div>
          )}
        </div>
      )}

      {/* Bottom-Center Sweet-Spot Timing Meter (sits cleanly above ActionControlBar, never blocks court center) */}
      {showTimingBar && (
        <div className="pointer-events-none fixed left-1/2 bottom-24 -translate-x-1/2 z-20 w-[340px] max-w-[86vw]">
          <div className="glass-panel rounded-xl px-3.5 py-2 border border-white/15">
            <div className="flex items-center justify-between text-[11px] mb-1">
              <span className="font-bold text-slate-300 flex items-center gap-1">
                <Target className="h-3.5 w-3.5 text-amber-400" />
                甜点击球时机 (SWEET SPOT)
              </span>
              <span
                className={`font-black telemetry-num ${
                  hud.hitTiming.inSweetSpot ? 'text-amber-300 animate-pulse' : 'text-sky-300'
                }`}
              >
                {hud.hitTiming.inSweetSpot
                  ? '⚡ 立即击球!'
                  : `球高 ${hud.hitTiming.shuttleHeightM.toFixed(2)}m`}
              </span>
            </div>
            <div className="relative h-3 w-full rounded-full bg-slate-900/90 border border-white/10 overflow-hidden">
              {/* Golden sweet-spot window (82%..94%) */}
              <div
                className="absolute top-0 bottom-0 bg-gradient-to-r from-emerald-400/55 via-amber-400/85 to-emerald-400/55"
                style={{ left: '80%', width: '15%' }}
              />
              {/* Progress fill */}
              <div
                className="absolute left-0 top-0 bottom-0 bg-sky-400/30 transition-[width] duration-75"
                style={{ width: `${timingProgressPct}%` }}
              />
              {/* Crisp sliding timing needle */}
              <div
                className={`absolute top-0 bottom-0 w-1.5 rounded-full transition-[left] duration-75 ${
                  hud.hitTiming.inSweetSpot
                    ? 'bg-amber-300 shadow-[0_0_12px_#fbbf24]'
                    : 'bg-white shadow-[0_0_8px_#38bdf8]'
                }`}
                style={{ left: `calc(${timingProgressPct}% - 3px)` }}
              />
            </div>
          </div>
        </div>
      )}

      {/* Bottom-Right Biomechanics Telemetry Card */}
      <div className="pointer-events-none fixed right-4 bottom-20 z-20 w-[290px] max-w-[calc(100vw-2rem)]">
        <div className="pointer-events-auto glass-panel rounded-2xl p-3.5 border border-emerald-400/25">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-1.5">
              <Activity className="h-4 w-4 text-emerald-400" />
              <span className="text-xs font-black text-white">生物力学实时遥测</span>
            </div>
            {lastEval && (
              <span
                className={`rounded-md border px-2 py-0.5 text-[10px] font-black tracking-wider ${
                  TIMING_GRADE_STYLE[lastEval.grade].badgeClass
                }`}
              >
                {TIMING_GRADE_STYLE[lastEval.grade].en}
              </span>
            )}
          </div>

          {lastEval ? (
            <>
              <div className="grid grid-cols-3 gap-2">
                <div className="rounded-xl bg-black/35 border border-white/10 px-2.5 py-2 text-center">
                  <div className="text-[10px] text-slate-400 flex items-center justify-center gap-0.5">
                    <Flame className="h-3 w-3 text-rose-400" />
                    球速
                  </div>
                  <div className="mt-0.5 text-lg font-black telemetry-num text-white leading-none">
                    {Math.round(lastEval.shuttleSpeedKmh)}
                  </div>
                  <div className="text-[9px] text-slate-400 telemetry-num">km/h</div>
                </div>

                <div className="rounded-xl bg-black/35 border border-white/10 px-2.5 py-2 text-center">
                  <div className="text-[10px] text-slate-400 flex items-center justify-center gap-0.5">
                    <Gauge className="h-3 w-3 text-sky-400" />
                    击球点高
                  </div>
                  <div className="mt-0.5 text-lg font-black telemetry-num text-sky-300 leading-none">
                    {lastEval.contactHeightM.toFixed(2)}
                  </div>
                  <div className="text-[9px] text-slate-400 telemetry-num">米 (m)</div>
                </div>

                <div className="rounded-xl bg-black/35 border border-white/10 px-2.5 py-2 text-center">
                  <div className="text-[10px] text-slate-400 flex items-center justify-center gap-0.5">
                    <Sparkles className="h-3 w-3 text-amber-400" />
                    内旋效率
                  </div>
                  <div className="mt-0.5 text-lg font-black telemetry-num text-amber-300 leading-none">
                    {Math.round(lastEval.pronationScore)}%
                  </div>
                  <div className="text-[9px] text-slate-400 telemetry-num">
                    {lastEval.timingOffsetMs >= 0 ? '+' : ''}
                    {Math.round(lastEval.timingOffsetMs)}ms
                  </div>
                </div>
              </div>

              {/* Grip match row */}
              <div className="mt-2 flex items-center justify-between rounded-lg bg-white/5 px-2.5 py-1.5 text-[11px] border border-white/10">
                <span className="text-slate-300 flex items-center gap-1.5">
                  {lastEval.gripMatch ? (
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                  ) : (
                    <XCircle className="h-3.5 w-3.5 text-rose-400" />
                  )}
                  握拍匹配 ({GRIP_META[lastEval.usedGrip].shortZh})
                </span>
                <span
                  className={`font-bold ${
                    lastEval.gripMatch ? 'text-emerald-300' : 'text-rose-300'
                  }`}
                >
                  {lastEval.gripMatch ? '完美契合' : `应切${GRIP_META[lastEval.expectedGrip].shortZh}`}
                </span>
              </div>

              {/* Textbook feedback & correction */}
              <div className="mt-2 rounded-xl bg-slate-900/75 border border-white/10 p-2.5 text-[11px] leading-relaxed">
                <div className="font-bold text-emerald-200">{lastEval.feedbackZh}</div>
                {lastEval.correctionZh && (
                  <div className="mt-1 text-amber-200/90">{lastEval.correctionZh}</div>
                )}
              </div>
            </>
          ) : (
            <div className="rounded-xl bg-black/30 border border-dashed border-white/15 p-3 text-center">
              <Eye className="h-5 w-5 text-sky-400/70 mx-auto mb-1" />
              <div className="text-xs font-bold text-slate-200">等待击球数据采集</div>
              <p className="mt-0.5 text-[11px] text-slate-400">
                当羽毛球进入金色甜点区时点击鼠标左/右键完成挥拍，即可查看实时生物力学诊断。
              </p>
            </div>
          )}
        </div>
      </div>
    </>
  );
};
