import React from 'react';
import { Footprints, Hand, Sparkles } from 'lucide-react';
import { useGameStore } from '../../state/gameStore';
import type { GripType, ShotType } from '../../types/game';
import { useEngine } from '../EngineContext';
import { GRIP_META } from '../uiConstants';

interface ActionControlBarProps {
  compact?: boolean;
  showServeHint?: boolean;
}

const GRIP_BUTTONS: Array<{ grip: GripType; keyLabel: string; label: string }> = [
  { grip: 'forehand', keyLabel: 'Q', label: '正手' },
  { grip: 'backhand', keyLabel: 'E', label: '反手' },
  { grip: 'panhandle', keyLabel: 'R', label: '钳式' },
];

const SHOT_BUTTONS: Array<{
  shot: ShotType;
  keyLabel: string;
  label: string;
  subLabel: string;
  accentClass: string;
}> = [
  {
    shot: 'clear',
    keyLabel: '左键 / J',
    label: '高远·挑球',
    subLabel: 'CLEAR',
    accentClass: 'border-sky-400/45 hover:bg-sky-500/20 text-sky-200',
  },
  {
    shot: 'smash',
    keyLabel: '右键 / K',
    label: '重杀·扑球',
    subLabel: 'SMASH',
    accentClass: 'border-rose-400/45 hover:bg-rose-500/20 text-rose-200',
  },
  {
    shot: 'drop',
    keyLabel: 'Shift+左 / L',
    label: '吊球·搓网',
    subLabel: 'DROP',
    accentClass: 'border-emerald-400/45 hover:bg-emerald-500/20 text-emerald-200',
  },
  {
    shot: 'drive',
    keyLabel: '5',
    label: '平抽挡',
    subLabel: 'DRIVE',
    accentClass: 'border-amber-400/45 hover:bg-amber-500/20 text-amber-200',
  },
];

export const ActionControlBar: React.FC<ActionControlBarProps> = ({
  compact = false,
  showServeHint = false,
}) => {
  const playerGrip = useGameStore((s) => s.hud.playerGrip);
  const splitStepWindow = useGameStore((s) => s.hud.splitStepWindow);
  const splitStepBoostActive = useGameStore((s) => s.hud.splitStepBoostActive);
  const hitTiming = useGameStore((s) => s.hud.hitTiming);
  const drillExpectedGrip = useGameStore((s) => s.drillProgress?.expectedGrip);
  const drillExpectedShot = useGameStore((s) => s.drillProgress?.expectedShot);

  const { selectActiveGrip, triggerShot, triggerSplitStep } = useEngine();

  const recommendedGrip = hitTiming.recommendedGrip ?? drillExpectedGrip ?? null;
  const recommendedShot = hitTiming.recommendedShot ?? drillExpectedShot ?? null;

  return (
    <div className="pointer-events-none flex flex-col items-center gap-1.5">
      {/* Serve Quick Action Banner when player is serving in match */}
      {showServeHint && (
        <div className="pointer-events-auto broadcast-pill rounded-full px-4 py-1.5 flex items-center gap-3 animate-grade-pop">
          <span className="flex items-center gap-1.5 text-xs font-bold text-amber-300">
            <Sparkles className="h-3.5 w-3.5" />
            轮到你发球 (BWF ≤1.15m)
          </span>
          <button
            type="button"
            onClick={() => triggerShot('serve_short')}
            className="rounded-md border border-emerald-400/50 bg-emerald-500/20 px-2.5 py-0.5 text-[11px] font-bold text-emerald-200 hover:bg-emerald-500/35 transition-colors cursor-pointer"
          >
            Shift+左键/L 反手网前小球
          </button>
          <button
            type="button"
            onClick={() => triggerShot('serve_high')}
            className="rounded-md border border-sky-400/50 bg-sky-500/20 px-2.5 py-0.5 text-[11px] font-bold text-sky-200 hover:bg-sky-500/35 transition-colors cursor-pointer"
          >
            左键/J 正手高远发球
          </button>
        </div>
      )}

      {/* Main Docked Grip + Shot + Split-Step Bar */}
      <div
        className={`pointer-events-auto glass-panel rounded-2xl border border-white/15 flex flex-wrap items-center justify-center gap-2 ${
          compact ? 'px-2.5 py-1.5' : 'px-3.5 py-2'
        }`}
      >
        {/* Grip Quick-Select Group */}
        <div className="flex items-center gap-1.5 pr-2 border-r border-white/10">
          <Hand className="h-3.5 w-3.5 text-slate-400 hidden sm:block" />
          {GRIP_BUTTONS.map((btn) => {
            const isActive = playerGrip === btn.grip;
            const isRecommended = recommendedGrip === btn.grip && !isActive;
            const meta = GRIP_META[btn.grip];
            return (
              <button
                key={btn.grip}
                type="button"
                onClick={() => selectActiveGrip(btn.grip)}
                className={`relative flex items-center gap-1 rounded-lg border px-2 py-1 text-xs font-bold transition-all cursor-pointer ${
                  isActive
                    ? meta.activeClass
                    : isRecommended
                      ? 'border-amber-400/80 bg-amber-500/20 text-amber-200 animate-pulse'
                      : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
                }`}
              >
                <kbd className="rounded bg-black/40 px-1 py-0.2 text-[10px] telemetry-num border border-white/15">
                  {btn.keyLabel}
                </kbd>
                <span>{btn.label}</span>
              </button>
            );
          })}
        </div>

        {/* Shot Controls */}
        <div className="flex items-center gap-1.5">
          {SHOT_BUTTONS.map((btn) => {
            const isRecommended =
              recommendedShot === btn.shot ||
              (btn.shot === 'clear' && recommendedShot === 'lift') ||
              (btn.shot === 'smash' && recommendedShot === 'net_kill') ||
              (btn.shot === 'drop' && recommendedShot === 'net_spin');

            return (
              <button
                key={btn.shot}
                type="button"
                onClick={() => triggerShot(btn.shot)}
                className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs transition-all cursor-pointer active:scale-95 ${
                  isRecommended
                    ? 'border-amber-400/80 bg-amber-500/20 text-amber-100 shadow-[0_0_14px_rgba(245,158,11,0.3)]'
                    : `bg-white/5 ${btn.accentClass}`
                }`}
              >
                <kbd className="rounded bg-black/45 px-1.5 py-0.5 text-[10px] font-bold telemetry-num border border-white/15 text-slate-200">
                  {btn.keyLabel}
                </kbd>
                <span className="font-bold">{btn.label}</span>
              </button>
            );
          })}
        </div>

        {/* Split-Step Trigger Pill */}
        <div className="pl-2 border-l border-white/10">
          <button
            type="button"
            onClick={triggerSplitStep}
            className={`relative flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-bold transition-all cursor-pointer active:scale-95 ${
              splitStepWindow
                ? 'border-amber-400 bg-amber-500/30 text-amber-100 glow-amber animate-pulse'
                : splitStepBoostActive
                  ? 'border-cyan-400 bg-cyan-500/25 text-cyan-100 glow-cyan'
                  : 'border-white/15 bg-white/5 text-slate-300 hover:bg-white/10'
            }`}
          >
            <Footprints className="h-3.5 w-3.5" />
            <kbd className="rounded bg-black/45 px-1 text-[10px] telemetry-num border border-white/15">
              SPACE
            </kbd>
            <span>{splitStepBoostActive ? '爆发中' : '启动步'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
