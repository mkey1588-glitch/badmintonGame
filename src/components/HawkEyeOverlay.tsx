import React from 'react';
import { CheckCircle2, Eye, Radio, XCircle } from 'lucide-react';
import { useGameStore } from '../state/gameStore';
import { useEngine } from './EngineContext';

/**
 * Broadcast-grade BWF Hawk-Eye Instant Review Overlay
 * Leaves center 3D camera replay clearly visible while framing with top telemetry
 * and bottom official verdict + 2D cork-vs-line millimeter precision diagram.
 */
export const HawkEyeOverlay: React.FC = () => {
  const hawkEye = useGameStore((s) => s.hawkEye);
  const hawkEyeModalOpen = useGameStore((s) => s.hawkEyeModalOpen);
  const { exitHawkEye } = useEngine();

  if (!hawkEyeModalOpen || !hawkEye) return null;

  const isIn = hawkEye.call === 'IN';
  const absMm = Math.abs(Math.round(hawkEye.marginMm));
  const signedLabel = isIn
    ? hawkEye.marginMm <= 18
      ? `+${absMm} mm 压线界内`
      : `+${absMm} mm 界内`
    : `-${absMm} mm 出界`;

  // Map millimeter margin into 2D micro-diagram coordinates (line width = 40mm, cork radius = 14mm)
  // Center of line outer edge is at x = 90; inside court is left (< 90), outside is right (> 90).
  const clampedMm = Math.max(-45, Math.min(45, hawkEye.marginMm));
  const corkCenterX = 90 - clampedMm * 1.15;

  return (
    <div className="pointer-events-none fixed inset-0 z-40 flex flex-col justify-between p-5">
      {/* Subtle broadcast corner scan vignette */}
      <div className="pointer-events-none fixed inset-0 border-2 border-cyan-400/25" />

      {/* Top Official Hawk-Eye Broadcast Banner */}
      <div className="flex items-center justify-between">
        <div className="broadcast-pill rounded-xl px-4 py-2.5 flex items-center gap-3">
          <div className="relative flex h-8 w-8 items-center justify-center rounded-lg bg-cyan-500/20 border border-cyan-400/50 text-cyan-300">
            <Eye className="h-4 w-4" />
            <span className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-cyan-400 animate-ping" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-black tracking-widest text-cyan-300 uppercase">
                BWF HAWK-EYE LIVE
              </span>
              <span className="rounded bg-cyan-500/20 px-1.5 py-0.5 text-[10px] font-bold text-cyan-200 border border-cyan-400/30">
                鹰眼即时回放
              </span>
            </div>
            <div className="text-xs text-slate-300 mt-0.5">
              判定界线：<span className="font-bold text-white">{hawkEye.lineNameZh}</span> · 赛制：
              {hawkEye.isSingles ? '单打边线 (±2.59m)' : '双打边线 (±3.05m)'}
            </div>
          </div>
        </div>

        <div className="glass-panel rounded-full px-3.5 py-1.5 flex items-center gap-2 text-xs text-cyan-200">
          <Radio className="h-3.5 w-3.5 text-rose-400 animate-pulse" />
          <span className="telemetry-num font-bold tracking-wider">3D LASER REPLAY · 0.1MM PRECISION</span>
        </div>
      </div>

      {/* Bottom Verdict Strip (center remains 100% open to view 3D camera zoom!) */}
      <div className="flex items-end justify-center pb-2">
        <div
          className={`pointer-events-auto glass-panel-strong rounded-2xl border-2 px-6 py-4 flex flex-col md:flex-row items-center gap-6 shadow-2xl animate-grade-pop ${
            isIn ? 'border-emerald-400/75 glow-emerald' : 'border-rose-500/80 glow-crimson'
          }`}
        >
          {/* Giant IN / OUT Call */}
          <div className="flex items-center gap-3.5">
            {isIn ? (
              <CheckCircle2 className="h-12 w-12 text-emerald-400 shrink-0" />
            ) : (
              <XCircle className="h-12 w-12 text-rose-400 shrink-0" />
            )}
            <div>
              <div className="flex items-baseline gap-2.5">
                <span
                  className={`text-4xl font-black tracking-tight telemetry-num ${
                    isIn ? 'text-emerald-300' : 'text-rose-400'
                  }`}
                >
                  {isIn ? 'IN' : 'OUT'}
                </span>
                <span className="text-2xl font-black text-white">
                  {isIn ? '界内' : '界外'}
                </span>
              </div>
              <div className="mt-0.5 flex items-center gap-2 text-xs">
                <span
                  className={`rounded px-2 py-0.5 font-bold telemetry-num ${
                    isIn
                      ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/40'
                      : 'bg-rose-500/20 text-rose-200 border border-rose-400/40'
                  }`}
                >
                  {signedLabel}
                </span>
                <span className="text-slate-400">
                  球托半径 14mm · 实测落点 ({hawkEye.impactPoint.x.toFixed(2)}m,{' '}
                  {hawkEye.impactPoint.z.toFixed(2)}m)
                </span>
              </div>
            </div>
          </div>

          {/* 2D Precision Top-Down Footprint Micro-Diagram */}
          <div className="rounded-xl border border-white/10 bg-[#082219] px-3 py-2">
            <div className="text-[10px] font-bold tracking-wider text-slate-400 uppercase mb-1 text-center">
              球托压线俯视剖面 (40mm 边线)
            </div>
            <svg width="180" height="54" viewBox="0 0 180 54" className="block">
              {/* Court Green (Inside) */}
              <rect x="0" y="0" width="90" height="54" fill="#136a4a" />
              {/* Out-of-bounds apron */}
              <rect x="90" y="0" width="90" height="54" fill="#3a121b" />
              {/* 40mm White Court Line (inside edge to outer edge at x=90) */}
              <rect x="66" y="0" width="24" height="54" fill="#f8fafc" fillOpacity="0.92" />
              {/* Outer edge laser dashed guide */}
              <line
                x1="90"
                y1="0"
                x2="90"
                y2="54"
                stroke="#38bdf8"
                strokeWidth="1.2"
                strokeDasharray="3 2"
              />
              {/* Cork footprint ellipse */}
              <ellipse
                cx={corkCenterX}
                cy="27"
                rx="13"
                ry="11"
                fill={isIn ? 'rgba(16, 185, 129, 0.35)' : 'rgba(244, 63, 94, 0.35)'}
                stroke={isIn ? '#34d399' : '#fb7185'}
                strokeWidth="2.2"
              />
              <circle cx={corkCenterX} cy="27" r="2.5" fill="#ffffff" />
              {/* Labels */}
              <text x="10" y="13" fill="#a7f3d0" fontSize="9" fontWeight="700">
                IN 界内
              </text>
              <text x="132" y="13" fill="#fda4af" fontSize="9" fontWeight="700">
                OUT 界外
              </text>
            </svg>
          </div>

          {/* Continue Button */}
          <button
            type="button"
            onClick={exitHawkEye}
            className="rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 px-5 py-3 text-sm font-black text-slate-950 shadow-lg hover:brightness-110 active:scale-95 transition-all cursor-pointer"
          >
            继续比赛
          </button>
        </div>
      </div>
    </div>
  );
};
