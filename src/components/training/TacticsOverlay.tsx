import React, { useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  Circle,
  Eye,
  EyeOff,
  PlayCircle,
  ShieldAlert,
  Target,
} from 'lucide-react';
import { useGameStore } from '../../state/gameStore';
import type { TacticalMission } from '../../types/game';
import { useEngine } from '../EngineContext';

interface TacticsOverlayProps {
  missions: TacticalMission[];
  activeMission: TacticalMission | null;
}

export const TacticsOverlay: React.FC<TacticsOverlayProps> = ({
  missions,
  activeMission,
}) => {
  const drillProgress = useGameStore((s) => s.drillProgress);
  const opponentStamina = useGameStore((s) => s.hud.opponentStamina);
  const { launchTacticalMission, tacticalVisionVisible, toggleTacticalVision } = useEngine();
  const [missionMenuOpen, setMissionMenuOpen] = useState(false);

  const currentStepIdx = drillProgress?.tacticalStepIndex ?? 0;
  // Opponent vulnerability rises as stamina drops or mission steps progress
  const vulnerabilityPct = Math.min(
    100,
    Math.max(12, Math.round((100 - opponentStamina) * 0.75 + currentStepIdx * 24)),
  );

  return (
    <div className="pointer-events-none fixed left-4 top-20 z-20 w-[315px] max-w-[calc(100vw-2rem)] flex flex-col gap-2.5">
      {/* Main Tactical Briefing & Step Checklist */}
      <div className="pointer-events-auto glass-panel rounded-2xl p-3.5 border border-violet-400/30">
        {/* Header + Mission Switcher */}
        <div className="flex items-start justify-between gap-2 mb-2">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <Target className="h-4 w-4 text-violet-400 shrink-0" />
              <span className="text-[10px] font-black tracking-widest text-violet-300 uppercase">
                TACTICAL MISSION {activeMission ? `#0${activeMission.order}` : ''}
              </span>
            </div>
            <h3 className="mt-0.5 text-sm font-black text-white truncate">
              {activeMission?.titleZh ?? drillProgress?.titleZh ?? '经典战术情景闯关'}
            </h3>
          </div>

          <button
            type="button"
            onClick={() => setMissionMenuOpen((o) => !o)}
            className="flex items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-2 py-1 text-[11px] font-bold text-slate-200 hover:bg-white/10 transition-colors cursor-pointer shrink-0"
          >
            切换战术
            <ChevronDown
              className={`h-3.5 w-3.5 transition-transform ${missionMenuOpen ? 'rotate-180' : ''}`}
            />
          </button>
        </div>

        {/* Mission Switcher Dropdown */}
        {missionMenuOpen && missions.length > 0 && (
          <div className="mb-2.5 space-y-1 rounded-xl border border-white/15 bg-slate-950/95 p-1.5">
            {missions.map((m) => {
              const selected = activeMission?.id === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    setMissionMenuOpen(false);
                    launchTacticalMission(m.id);
                  }}
                  className={`w-full rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors cursor-pointer ${
                    selected
                      ? 'bg-violet-500/25 text-violet-100 border border-violet-400/50 font-bold'
                      : 'text-slate-300 hover:bg-white/10'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span>
                      0{m.order}. {m.titleZh}
                    </span>
                    <span className="text-[10px] text-amber-300">
                      {'★'.repeat(m.difficulty)}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        )}

        {/* Concise Principle */}
        {activeMission && (
          <p className="text-[11px] leading-relaxed text-slate-300 mb-2.5">
            {activeMission.tacticalPrincipleZh}
          </p>
        )}

        {/* Live Step Checklist */}
        {activeMission && (
          <div className="space-y-1.5">
            {activeMission.steps.map((step, idx) => {
              const done = idx < currentStepIdx;
              const current = idx === currentStepIdx;
              return (
                <div
                  key={step.stepIndex}
                  className={`rounded-xl border px-2.5 py-2 transition-all ${
                    done
                      ? 'border-emerald-400/45 bg-emerald-500/15 text-emerald-100'
                      : current
                        ? 'border-amber-400/80 bg-amber-500/20 text-white shadow-[0_0_16px_rgba(245,158,11,0.22)]'
                        : 'border-white/10 bg-black/25 text-slate-400'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    {done ? (
                      <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
                    ) : current ? (
                      <PlayCircle className="h-4 w-4 text-amber-300 shrink-0 animate-pulse" />
                    ) : (
                      <Circle className="h-4 w-4 text-slate-600 shrink-0" />
                    )}
                    <span className="text-xs font-bold">
                      {idx + 1}. {step.titleZh}
                    </span>
                  </div>
                  {current && (
                    <p className="mt-1 pl-6 text-[11px] leading-snug text-amber-100/95">
                      {step.hintZh}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* Opponent Vulnerability & Tactical Vision Toggle */}
        <div className="mt-3 pt-2.5 border-t border-white/10 space-y-2">
          <div>
            <div className="flex items-center justify-between text-[11px] mb-1">
              <span className="flex items-center gap-1 text-slate-300 font-semibold">
                <ShieldAlert className="h-3.5 w-3.5 text-rose-400" />
                对手重心破绽指数
              </span>
              <span className="telemetry-num font-black text-rose-300">{vulnerabilityPct}%</span>
            </div>
            <div className="h-2 w-full rounded-full bg-slate-900 overflow-hidden border border-white/10">
              <div
                className="h-full rounded-full bg-gradient-to-r from-amber-400 via-rose-500 to-rose-400 transition-all duration-300"
                style={{ width: `${vulnerabilityPct}%` }}
              />
            </div>
          </div>

          <button
            type="button"
            onClick={toggleTacticalVision}
            className={`w-full flex items-center justify-center gap-1.5 rounded-xl border py-1.5 text-xs font-bold transition-all cursor-pointer ${
              tacticalVisionVisible
                ? 'border-emerald-400/55 bg-emerald-500/20 text-emerald-200'
                : 'border-white/15 bg-white/5 text-slate-300 hover:bg-white/10'
            }`}
          >
            {tacticalVisionVisible ? (
              <>
                <Eye className="h-3.5 w-3.5" />
                战术热区视界：开启
              </>
            ) : (
              <>
                <EyeOff className="h-3.5 w-3.5" />
                战术热区视界：隐藏
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
