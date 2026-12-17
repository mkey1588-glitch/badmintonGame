import React, { useEffect } from 'react';
import { AlertTriangle, Award, BookOpen, Info, X } from 'lucide-react';
import { useGameStore } from '../state/gameStore';
import type { CoachTip } from '../types/game';

const SEVERITY_CONFIG: Record<
  CoachTip['severity'],
  {
    icon: React.ComponentType<{ className?: string }>;
    borderClass: string;
    iconBgClass: string;
    titleClass: string;
    accentBarClass: string;
  }
> = {
  praise: {
    icon: Award,
    borderClass: 'border-emerald-400/45',
    iconBgClass: 'bg-emerald-500/20 text-emerald-300',
    titleClass: 'text-emerald-200',
    accentBarClass: 'bg-emerald-400',
  },
  info: {
    icon: BookOpen,
    borderClass: 'border-sky-400/45',
    iconBgClass: 'bg-sky-500/20 text-sky-300',
    titleClass: 'text-sky-200',
    accentBarClass: 'bg-sky-400',
  },
  warning: {
    icon: AlertTriangle,
    borderClass: 'border-amber-400/50',
    iconBgClass: 'bg-amber-500/20 text-amber-300',
    titleClass: 'text-amber-200',
    accentBarClass: 'bg-amber-400',
  },
  correction: {
    icon: Info,
    borderClass: 'border-rose-400/55',
    iconBgClass: 'bg-rose-500/20 text-rose-300',
    titleClass: 'text-rose-200',
    accentBarClass: 'bg-rose-400',
  },
};

const ToastItem: React.FC<{ tip: CoachTip; onDismiss: (id: string) => void }> = ({
  tip,
  onDismiss,
}) => {
  useEffect(() => {
    const timer = window.setTimeout(() => {
      onDismiss(tip.id);
    }, 4800);
    return () => window.clearTimeout(timer);
  }, [tip.id, onDismiss]);

  const cfg = SEVERITY_CONFIG[tip.severity];
  const Icon = cfg.icon;

  return (
    <div
      className={`pointer-events-auto relative overflow-hidden rounded-xl glass-panel border ${cfg.borderClass} px-3.5 py-2.5 animate-toast-in shadow-2xl max-w-[330px]`}
    >
      <div className={`absolute left-0 top-0 bottom-0 w-1 ${cfg.accentBarClass}`} />
      <div className="flex items-start gap-2.5 pl-1">
        <div className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${cfg.iconBgClass}`}>
          <Icon className="h-4 w-4" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <p className={`text-xs font-bold tracking-wide truncate ${cfg.titleClass}`}>
              {tip.titleZh}
            </p>
            <button
              type="button"
              onClick={() => onDismiss(tip.id)}
              className="rounded p-0.5 text-slate-400 hover:bg-white/10 hover:text-white transition-colors"
              aria-label="关闭教练提示"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <p className="mt-0.5 text-xs leading-relaxed text-slate-200/95">{tip.messageZh}</p>
          {tip.correctionZh && (
            <p className="mt-1 rounded bg-white/5 px-2 py-1 text-[11px] leading-snug text-amber-200/95 border border-white/10">
              要点：{tip.correctionZh}
            </p>
          )}
        </div>
      </div>
    </div>
  );
};

export const CoachToast: React.FC = () => {
  const coachToasts = useGameStore((s) => s.coachToasts);
  const dismissCoachTip = useGameStore((s) => s.dismissCoachTip);
  const mode = useGameStore((s) => s.mode);
  const matchScore = useGameStore((s) => s.matchScore);

  if (coachToasts.length === 0) return null;

  // In Grip Lab (right Quick-Draw dock) and Pre-Match Opponent Selector (4-column cards),
  // center toasts near top-center so they never cover right-hand panels or Tier 4 card.
  const useTopCenter = mode === 'grip_lab' || (mode === 'match' && !matchScore);

  return (
    <div
      className={`pointer-events-none fixed top-20 z-40 flex flex-col gap-2 ${
        useTopCenter
          ? 'left-1/2 -translate-x-1/2 items-center'
          : 'right-4 items-end'
      }`}
    >
      {coachToasts.slice(0, 3).map((tip) => (
        <ToastItem key={tip.id} tip={tip} onDismiss={dismissCoachTip} />
      ))}
    </div>
  );
};
