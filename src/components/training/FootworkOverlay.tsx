import React from 'react';
import { Compass, Footprints, RotateCcw, Zap } from 'lucide-react';
import { useGameStore } from '../../state/gameStore';
import type { CourtZone, FootworkDrillSpec } from '../../types/game';
import { useEngine } from '../EngineContext';
import { ZONE_LABELS } from '../uiConstants';

interface FootworkOverlayProps {
  activeDrill?: FootworkDrillSpec | null;
}

const SIX_POINT_GRID: Array<{ zone: CourtZone; label: string; col: number; row: number }> = [
  { zone: 'front_left', label: '前左', col: 0, row: 0 },
  { zone: 'front_right', label: '前右', col: 1, row: 0 },
  { zone: 'mid_left', label: '中左', col: 0, row: 1 },
  { zone: 'mid_right', label: '中右', col: 1, row: 1 },
  { zone: 'back_left', label: '后左', col: 0, row: 2 },
  { zone: 'back_right', label: '后右', col: 1, row: 2 },
];

const STANCE_LABELS: Record<string, string> = {
  ready: '中心准备姿态',
  split_step: '⚡ 启动步落地蓄能',
  moving: '并步 / 交叉步移动',
  lunging: '弓箭步脚跟制动',
  jumping: '腾空起跳击球',
  recovering: '迅速回中 (Base)',
  serving: '发球准备',
};

export const FootworkOverlay: React.FC<FootworkOverlayProps> = ({ activeDrill }) => {
  const hud = useGameStore((s) => s.hud);
  const drillProgress = useGameStore((s) => s.drillProgress);
  const { triggerSplitStep } = useEngine();

  // Infer current target zone from drill step or prompt
  const currentStep =
    activeDrill && drillProgress
      ? activeDrill.steps[drillProgress.currentRep % Math.max(1, activeDrill.steps.length)]
      : null;
  const activeZone: CourtZone = currentStep?.targetZone ?? 'center';
  const splitRatePct = Math.round((drillProgress?.splitStepHitRate ?? 0) * 100);
  const recoveryPct = Math.round(hud.playerBalance);

  return (
    <>
      {/* Left Dock: 6-Point Holo-Court Mini Radar + Footwork Textbook Cue */}
      <div className="pointer-events-none fixed left-4 top-20 z-20 w-[285px] max-w-[calc(100vw-2rem)]">
        <div className="pointer-events-auto glass-panel rounded-2xl p-3.5 border border-amber-400/25">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-1.5">
              <Compass className="h-4 w-4 text-amber-400" />
              <span className="text-xs font-black text-white">米字六点全息步法</span>
            </div>
            <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-200 border border-amber-400/30">
              {ZONE_LABELS[activeZone].shortZh}
            </span>
          </div>

          {/* Mini 6-Point Star Diagram */}
          <div className="relative rounded-xl bg-[#0a2a1e]/90 border border-emerald-400/30 p-3 mb-2.5">
            {/* Net indicator line at top */}
            <div className="mb-2 flex items-center justify-center">
              <span className="h-0.5 w-full bg-white/40 rounded-full" />
              <span className="px-2 text-[9px] font-bold tracking-widest text-emerald-200/80 whitespace-nowrap">
                球网 NET
              </span>
              <span className="h-0.5 w-full bg-white/40 rounded-full" />
            </div>

            <div className="relative grid grid-cols-2 gap-2">
              {SIX_POINT_GRID.map((node) => {
                const isTarget = activeZone === node.zone;
                return (
                  <div
                    key={node.zone}
                    className={`rounded-lg border px-2 py-2 text-center text-[11px] font-bold transition-all ${
                      isTarget
                        ? 'border-amber-400 bg-amber-400/25 text-amber-100 shadow-[0_0_16px_rgba(245,158,11,0.4)] scale-[1.03]'
                        : 'border-emerald-300/20 bg-black/25 text-emerald-100/70'
                    }`}
                  >
                    {node.label}
                  </div>
                );
              })}

              {/* Center Base Dot */}
              <div
                className={`pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 flex h-7 w-7 items-center justify-center rounded-full border text-[9px] font-black ${
                  activeZone === 'center'
                    ? 'border-cyan-300 bg-cyan-500/40 text-white shadow-[0_0_14px_#38bdf8]'
                    : 'border-emerald-300/50 bg-[#071813]/95 text-emerald-300'
                }`}
              >
                中
              </div>
            </div>
          </div>

          {/* Metrics Row */}
          <div className="grid grid-cols-2 gap-2 mb-2.5">
            <div className="rounded-xl bg-black/35 border border-white/10 px-2.5 py-1.5">
              <div className="text-[10px] text-slate-400">启动步成功率</div>
              <div className="text-base font-black telemetry-num text-amber-300">
                {splitRatePct}%
              </div>
            </div>
            <div className="rounded-xl bg-black/35 border border-white/10 px-2.5 py-1.5">
              <div className="text-[10px] text-slate-400">回中平衡效率</div>
              <div className="text-base font-black telemetry-num text-emerald-300">
                {recoveryPct}%
              </div>
            </div>
          </div>

          {/* Stance & Textbook Footwork Cue */}
          <div className="rounded-xl border border-white/10 bg-slate-900/75 p-2.5 text-[11px]">
            <div className="flex items-center justify-between text-sky-300 font-bold mb-1">
              <span className="flex items-center gap-1">
                <RotateCcw className="h-3 w-3" />
                当前步法状态
              </span>
              <span>{STANCE_LABELS[hud.playerStance] ?? hud.playerStance}</span>
            </div>
            <p className="text-slate-200/95 leading-relaxed">
              {currentStep?.footworkCueZh ??
                drillProgress?.activeSubCueZh ??
                '弓箭步上网脚跟先着地制动，膝盖对准脚尖防伤膝；击球后迅速蹬转回中心防守点。'}
            </p>
          </div>
        </div>
      </div>

      {/* Prominent Bottom-Center Split-Step Pulse Prompt & Active Boost Bar */}
      <div className="pointer-events-none fixed left-1/2 bottom-24 -translate-x-1/2 z-20 flex flex-col items-center gap-2">
        {hud.splitStepWindow && (
          <button
            type="button"
            onClick={triggerSplitStep}
            className="pointer-events-auto relative flex items-center gap-2.5 rounded-2xl border-2 border-amber-400 bg-amber-500/25 px-5 py-2.5 backdrop-blur-md glow-amber animate-grade-pop cursor-pointer"
          >
            <span className="pointer-events-none absolute inset-0 rounded-2xl border-2 border-amber-300 animate-pulse-ring" />
            <Footprints className="h-5 w-5 text-amber-300" />
            <div className="text-left">
              <div className="text-sm font-black tracking-wide text-amber-100">
                ⚡ 按 SPACE 启动步!
              </div>
              <div className="text-[10px] text-amber-200/90">
                双脚微跳与肩同宽 · 激活牵张反射 +45% 爆发加速
              </div>
            </div>
          </button>
        )}

        {hud.splitStepBoostActive && !hud.splitStepWindow && (
          <div className="broadcast-pill rounded-full border-cyan-400/60 px-4 py-1.5 flex items-center gap-2 glow-cyan">
            <Zap className="h-4 w-4 text-cyan-300 animate-pulse" />
            <span className="text-xs font-black text-cyan-200">
              启动步爆发加速激活 (+45% 起动 · +15% 稳定)
            </span>
          </div>
        )}
      </div>
    </>
  );
};
