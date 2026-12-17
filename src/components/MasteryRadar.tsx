import React, { useId } from 'react';
import type { PlayerMasteryStats } from '../types/game';
import { MASTERY_AXIS_LABELS } from './uiConstants';

interface MasteryRadarProps {
  stats: PlayerMasteryStats;
  size?: number;
  showValues?: boolean;
  className?: string;
}

/**
 * Custom crisp SVG 6-Axis Badminton Mastery Radar Chart
 * Axes: 握拍 / 挥拍 / 步法 / 战术 / 网前 / 力量
 */
export const MasteryRadar: React.FC<MasteryRadarProps> = ({
  stats,
  size = 216,
  showValues = true,
  className = '',
}) => {
  const uid = useId();
  const center = size / 2;
  const maxRadius = size * 0.34;
  const rings = [0.25, 0.5, 0.75, 1.0];

  const getPoint = (index: number, ratio: number): [number, number] => {
    const angle = (Math.PI * 2 * index) / 6 - Math.PI / 2;
    return [
      center + Math.cos(angle) * maxRadius * ratio,
      center + Math.sin(angle) * maxRadius * ratio,
    ];
  };

  const dataPoints = MASTERY_AXIS_LABELS.map((axis, idx) => {
    const val = Math.max(6, Math.min(100, stats[axis.key]));
    const [x, y] = getPoint(idx, val / 100);
    return { ...axis, value: Math.round(stats[axis.key]), x, y };
  });

  const polygonPoints = dataPoints.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');

  return (
    <div className={`relative flex items-center justify-center ${className}`}>
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="overflow-visible select-none"
        aria-label="六维羽毛球技能掌握雷达图"
      >
        <defs>
          <radialGradient id={`radarFill-${uid}`} cx="50%" cy="50%" r="55%">
            <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.45" />
            <stop offset="65%" stopColor="#10b981" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#10b981" stopOpacity="0.12" />
          </radialGradient>
          <linearGradient id={`radarStroke-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#38bdf8" />
            <stop offset="50%" stopColor="#10b981" />
            <stop offset="100%" stopColor="#fbbf24" />
          </linearGradient>
          <filter id={`radarGlow-${uid}`} x="-25%" y="-25%" width="150%" height="150%">
            <feGaussianBlur stdDeviation="3" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* Concentric hexagonal grid rings */}
        {rings.map((ring) => {
          const pts = MASTERY_AXIS_LABELS.map((_, idx) => {
            const [x, y] = getPoint(idx, ring);
            return `${x.toFixed(1)},${y.toFixed(1)}`;
          }).join(' ');
          return (
            <polygon
              key={ring}
              points={pts}
              fill={ring === 1 ? 'rgba(15, 23, 42, 0.35)' : 'none'}
              stroke={ring === 1 ? 'rgba(56, 189, 248, 0.28)' : 'rgba(148, 163, 184, 0.16)'}
              strokeWidth={ring === 1 ? 1.2 : 0.9}
              strokeDasharray={ring === 0.5 ? '3 3' : undefined}
            />
          );
        })}

        {/* Radial spoke lines */}
        {MASTERY_AXIS_LABELS.map((axis, idx) => {
          const [x, y] = getPoint(idx, 1);
          return (
            <line
              key={axis.key}
              x1={center}
              y1={center}
              x2={x}
              y2={y}
              stroke="rgba(148, 163, 184, 0.2)"
              strokeWidth={0.9}
            />
          );
        })}

        {/* Filled mastery polygon */}
        <polygon
          points={polygonPoints}
          fill={`url(#radarFill-${uid})`}
          stroke={`url(#radarStroke-${uid})`}
          strokeWidth={2.2}
          strokeLinejoin="round"
          filter={`url(#radarGlow-${uid})`}
          className="transition-all duration-500 ease-out"
        />

        {/* Axis vertex nodes */}
        {dataPoints.map((pt) => (
          <g key={pt.key}>
            <circle
              cx={pt.x}
              cy={pt.y}
              r={3.5}
              fill="#070c12"
              stroke="#34d399"
              strokeWidth={2}
              className="transition-all duration-500 ease-out"
            />
          </g>
        ))}

        {/* Axis labels & numeric badges */}
        {MASTERY_AXIS_LABELS.map((axis, idx) => {
          const [lx, ly] = getPoint(idx, 1.26);
          const score = Math.round(stats[axis.key]);
          return (
            <g key={axis.key} transform={`translate(${lx.toFixed(1)}, ${ly.toFixed(1)})`}>
              <text
                textAnchor="middle"
                dominantBaseline="central"
                y={showValues ? -6 : 0}
                fill="#e2e8f0"
                fontSize={size < 190 ? 10.5 : 11.5}
                fontWeight={700}
              >
                {axis.labelZh}
              </text>
              {showValues && (
                <text
                  textAnchor="middle"
                  dominantBaseline="central"
                  y={8}
                  fill={score >= 70 ? '#fbbf24' : score >= 40 ? '#34d399' : '#38bdf8'}
                  fontSize={size < 190 ? 10 : 11}
                  fontWeight={700}
                  className="telemetry-num"
                >
                  {score}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
};
