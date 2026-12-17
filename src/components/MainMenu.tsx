import React from 'react';
import {
  Award,
  BookOpen,
  ChevronRight,
  Crosshair,
  Flame,
  Footprints,
  GraduationCap,
  Hand,
  Keyboard,
  Play,
  Radio,
  Star,
  Trophy,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import {
  getOverallMasteryScore,
  getTotalEarnedStars,
  useGameStore,
} from '../state/gameStore';
import type { GameMode, LessonSpec } from '../types/game';
import { useEngine } from './EngineContext';
import { getMasteryRank } from './uiConstants';

interface MainMenuProps {
  lessons: LessonSpec[];
  firstSwingLessonId?: string;
  firstFootworkLessonId?: string;
  firstTacticalMissionId?: string;
}

interface MenuCardDef {
  id: string;
  mode: GameMode;
  code: string;
  titleZh: string;
  en: string;
  descZh: string;
  badgeZh: string;
  icon: React.ComponentType<{ className?: string }>;
  accentBorder: string;
  accentBg: string;
  accentText: string;
  onSelect: () => void;
}

export const MainMenu: React.FC<MainMenuProps> = ({
  lessons,
  firstSwingLessonId,
  firstFootworkLessonId,
  firstTacticalMissionId,
}) => {
  const completedLessons = useGameStore((s) => s.completedLessons);
  const mastery = useGameStore((s) => s.mastery);
  const bestSmashKmh = useGameStore((s) => s.bestSmashKmh);
  const defeatedTiers = useGameStore((s) => s.defeatedTiers);
  const audioMuted = useGameStore((s) => s.audioMuted);
  const toggleAudioMuted = useGameStore((s) => s.toggleAudioMuted);
  const setShowControlsHelp = useGameStore((s) => s.setShowControlsHelp);
  const selectedDifficulty = useGameStore((s) => s.selectedDifficulty);
  const selectedPointsToWin = useGameStore((s) => s.selectedPointsToWin);

  const { enterMode, launchLesson, launchTacticalMission, launchMatch } = useEngine();

  const totalEarnedStars = getTotalEarnedStars(completedLessons);
  const maxStars = Math.max(lessons.length * 3, 45);
  const overallScore = getOverallMasteryScore(mastery);
  const rank = getMasteryRank(overallScore);

  const completedCount = Object.values(completedLessons).filter((r) => r.completed).length;

  const cards: MenuCardDef[] = [
    {
      id: 'academy',
      mode: 'academy',
      code: '01',
      titleZh: '零基础系统学院',
      en: '5-STAGE CURRICULUM',
      descZh: '五阶段大学教材体系 · 握拍至锦标赛全链路通关',
      badgeZh: lessons.length > 0 ? `已修 ${completedCount}/${lessons.length} 课` : '5大体系',
      icon: GraduationCap,
      accentBorder: 'hover:border-emerald-400/75 border-emerald-400/30',
      accentBg: 'from-emerald-500/20 via-emerald-500/5 to-transparent',
      accentText: 'text-emerald-300',
      onSelect: () => enterMode('academy'),
    },
    {
      id: 'grip_lab',
      mode: 'grip_lab',
      code: '02',
      titleZh: '3D 握拍解剖实验室',
      en: 'GRIP ANATOMY LAB',
      descZh: '360° 八面拍柄与仿生手模型 · 0.6s 切拍快拔挑战',
      badgeZh: '5种握拍剖析',
      icon: Hand,
      accentBorder: 'hover:border-teal-400/75 border-teal-400/30',
      accentBg: 'from-teal-500/20 via-teal-500/5 to-transparent',
      accentText: 'text-teal-300',
      onSelect: () => enterMode('grip_lab'),
    },
    {
      id: 'swing_lab',
      mode: 'swing_lab',
      code: '03',
      titleZh: '挥拍与动力链特训',
      en: 'KINETIC CHAIN LAB',
      descZh: '5段鞭打发力高亮 · 3D 幽灵教练 · 甜点时机测速',
      badgeZh: '7大核心球路',
      icon: Zap,
      accentBorder: 'hover:border-sky-400/75 border-sky-400/30',
      accentBg: 'from-sky-500/20 via-sky-500/5 to-transparent',
      accentText: 'text-sky-300',
      onSelect: () => {
        if (firstSwingLessonId) {
          launchLesson(firstSwingLessonId, 'swing_lab');
        } else {
          enterMode('swing_lab');
        }
      },
    },
    {
      id: 'footwork_lab',
      mode: 'footwork_lab',
      code: '04',
      titleZh: '米字步法与启动步',
      en: '6-POINT HOLO-COURT',
      descZh: '牵张反射启动步脉冲 · 全息六点步法与高效回中',
      badgeZh: '米字六点',
      icon: Footprints,
      accentBorder: 'hover:border-amber-400/75 border-amber-400/30',
      accentBg: 'from-amber-500/20 via-amber-500/5 to-transparent',
      accentText: 'text-amber-300',
      onSelect: () => {
        if (firstFootworkLessonId) {
          launchLesson(firstFootworkLessonId, 'footwork_lab');
        } else {
          enterMode('footwork_lab');
        }
      },
    },
    {
      id: 'tactics_lab',
      mode: 'tactics_lab',
      code: '05',
      titleZh: '经典战术情景闯关',
      en: 'TACTICAL MISSIONS',
      descZh: '拉吊突击 · 控网抢攻 · 四角打回头 5 大实战剧本',
      badgeZh: '5大战术任务',
      icon: Crosshair,
      accentBorder: 'hover:border-violet-400/75 border-violet-400/30',
      accentBg: 'from-violet-500/20 via-violet-500/5 to-transparent',
      accentText: 'text-violet-300',
      onSelect: () => {
        if (firstTacticalMissionId) {
          launchTacticalMission(firstTacticalMissionId);
        } else {
          enterMode('tactics_lab');
        }
      },
    },
    {
      id: 'match',
      mode: 'match',
      code: '06',
      titleZh: 'BWF 锦标赛自由对抗',
      en: 'WORLD TOUR MATCH',
      descZh: '4 级生涯 AI 对手 · 21 分赛制 · 鹰眼即时挑战回放',
      badgeZh: `已胜 ${defeatedTiers.length}/4 段位`,
      icon: Trophy,
      accentBorder: 'hover:border-rose-400/80 border-rose-400/35',
      accentBg: 'from-rose-500/20 via-rose-500/5 to-transparent',
      accentText: 'text-rose-300',
      onSelect: () => enterMode('match'),
    },
  ];

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-4 sm:p-6">
      {/* Subtle bottom gradient scrim so lower cards stay razor-sharp while top/center 3D stadium gleams */}
      <div className="pointer-events-none fixed inset-x-0 bottom-0 h-72 bg-gradient-to-t from-[#050a0e]/92 via-[#050a0e]/50 to-transparent -z-10" />
      <div className="pointer-events-none fixed inset-x-0 top-0 h-32 bg-gradient-to-b from-[#050a0e]/80 to-transparent -z-10" />

      {/* Top Broadcast Header Bar */}
      <header className="flex flex-wrap items-start justify-between gap-3">
        {/* Brand Emblem & Hero Title */}
        <div className="pointer-events-auto flex items-center gap-3.5">
          <div className="relative flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-400 via-teal-500 to-cyan-500 shadow-[0_0_28px_rgba(16,185,129,0.45)] border border-white/25">
            <Award className="h-6 w-6 text-slate-950 stroke-[2.4]" />
            <span className="absolute -bottom-1 -right-1 rounded-md bg-amber-400 px-1 py-0.2 text-[9px] font-black text-slate-950 telemetry-num shadow">
              3D
            </span>
          </div>
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white drop-shadow-[0_2px_12px_rgba(0,0,0,0.85)]">
                羽神学院 <span className="text-emerald-400">3D</span>
              </h1>
              <span className="hidden sm:inline-flex items-center gap-1 rounded-full border border-emerald-400/40 bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-bold tracking-widest text-emerald-200 uppercase">
                <Radio className="h-2.5 w-2.5 text-emerald-400 animate-pulse" />
                SUPER 1000 LIVE
              </span>
            </div>
            <p className="text-[11px] sm:text-xs font-medium tracking-wider text-slate-300/95">
              SHUTTLEMASTER ACADEMY · BWF 专业羽毛球 3D 教学与锦标赛
            </p>
          </div>
        </div>

        {/* Right Player Status & Utility Dock */}
        <div className="pointer-events-auto flex flex-wrap items-center gap-2">
          {/* Mastery Rank & Stars Pill */}
          <div className="glass-panel rounded-xl px-3.5 py-2 flex items-center gap-3">
            <div className="flex flex-col">
              <span className="text-[10px] font-bold tracking-wider text-slate-400 uppercase">
                学院段位
              </span>
              <span
                className={`mt-0.5 inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-black ${rank.badgeClass}`}
              >
                {rank.titleZh}
              </span>
            </div>

            <div className="h-7 w-px bg-white/10" />

            <div className="flex items-center gap-1.5">
              <Star className="h-4 w-4 text-amber-400 fill-amber-400" />
              <div>
                <div className="text-sm font-black telemetry-num text-white leading-none">
                  {totalEarnedStars}
                  <span className="text-xs font-medium text-slate-400">/{maxStars}</span>
                </div>
                <div className="text-[9px] text-slate-400">总荣誉星</div>
              </div>
            </div>

            {bestSmashKmh > 0 && (
              <>
                <div className="hidden md:block h-7 w-px bg-white/10" />
                <div className="hidden md:flex items-center gap-1.5">
                  <Flame className="h-4 w-4 text-rose-400" />
                  <div>
                    <div className="text-sm font-black telemetry-num text-rose-300 leading-none">
                      {bestSmashKmh}
                    </div>
                    <div className="text-[9px] text-slate-400">最高杀球 km/h</div>
                  </div>
                </div>
              </>
            )}
          </div>

          {/* Controls Guide Button */}
          <button
            type="button"
            onClick={() => setShowControlsHelp(true)}
            className="glass-panel rounded-xl px-3 py-2.5 flex items-center gap-1.5 text-xs font-bold text-slate-200 hover:border-sky-400/50 hover:text-white transition-all cursor-pointer"
          >
            <Keyboard className="h-4 w-4 text-sky-400" />
            <span>键位指南</span>
          </button>

          {/* Audio Mute Toggle */}
          <button
            type="button"
            onClick={toggleAudioMuted}
            className="glass-panel rounded-xl p-2.5 text-slate-200 hover:border-emerald-400/50 hover:text-white transition-all cursor-pointer"
            aria-label={audioMuted ? '取消静音' : '静音'}
            title={audioMuted ? '点击开启音效' : '点击静音'}
          >
            {audioMuted ? (
              <VolumeX className="h-4 w-4 text-rose-400" />
            ) : (
              <Volume2 className="h-4 w-4 text-emerald-400" />
            )}
          </button>
        </div>
      </header>

      {/* Bottom Broadcast Dock — leaves center 3D orbiting stadium rally completely clear! */}
      <section className="flex flex-col gap-3">
        {/* Quick CTA Ribbon above cards */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="pointer-events-auto broadcast-pill rounded-full px-3.5 py-1.5 flex items-center gap-2 text-xs text-slate-200">
            <BookOpen className="h-3.5 w-3.5 text-emerald-400" />
            <span>依据大学《羽毛球运动教程》与 BWF 教练体系打造</span>
            <span className="hidden sm:inline text-slate-500">|</span>
            <span className="hidden sm:inline text-emerald-300 font-bold telemetry-num">
              综合掌控度 {overallScore}%
            </span>
          </div>

          <div className="pointer-events-auto flex items-center gap-2">
            <button
              type="button"
              onClick={() => enterMode('academy')}
              className="rounded-xl border border-emerald-400/50 bg-emerald-500/20 px-4 py-2 text-xs font-black text-emerald-100 hover:bg-emerald-500/35 transition-all flex items-center gap-1.5 cursor-pointer glow-emerald"
            >
              <GraduationCap className="h-4 w-4" />
              从零开始系统学习
            </button>
            <button
              type="button"
              onClick={() => launchMatch(selectedDifficulty, selectedPointsToWin)}
              className="rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 px-4 py-2 text-xs font-black text-slate-950 hover:brightness-110 active:scale-95 transition-all flex items-center gap-1.5 cursor-pointer shadow-lg"
            >
              <Play className="h-3.5 w-3.5 fill-slate-950" />
              快速开打单打赛
            </button>
          </div>
        </div>

        {/* 6 Broadcast Entry Cards */}
        <div className="pointer-events-auto grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-2.5">
          {cards.map((card) => {
            const Icon = card.icon;
            return (
              <button
                key={card.id}
                type="button"
                onClick={card.onSelect}
                className={`group relative overflow-hidden rounded-2xl glass-panel border ${card.accentBorder} p-3.5 text-left transition-all duration-200 hover:-translate-y-1 hover:shadow-2xl cursor-pointer flex flex-col justify-between min-h-[126px]`}
              >
                {/* Subtle gradient aura */}
                <div
                  className={`pointer-events-none absolute inset-0 bg-gradient-to-br ${card.accentBg} opacity-75 group-hover:opacity-100 transition-opacity`}
                />
                {/* Shimmer sweep on hover */}
                <div className="pointer-events-none absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity overflow-hidden">
                  <div className="h-full w-1/3 bg-gradient-to-r from-transparent via-white/10 to-transparent animate-shimmer" />
                </div>

                <div className="relative z-10">
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <div
                      className={`flex h-8 w-8 items-center justify-center rounded-xl bg-black/45 border border-white/10 ${card.accentText}`}
                    >
                      <Icon className="h-4 w-4" />
                    </div>
                    <span className="rounded-md bg-black/45 border border-white/10 px-2 py-0.5 text-[10px] font-bold text-slate-200">
                      {card.badgeZh}
                    </span>
                  </div>

                  <div className="flex items-baseline gap-1.5">
                    <span className="text-[10px] font-bold telemetry-num text-slate-400">
                      {card.code}
                    </span>
                    <h2 className="text-sm font-black text-white group-hover:text-emerald-200 transition-colors leading-snug">
                      {card.titleZh}
                    </h2>
                  </div>
                  <p className="mt-1 text-[11px] leading-snug text-slate-300/90 line-clamp-2">
                    {card.descZh}
                  </p>
                </div>

                <div className="relative z-10 mt-2.5 pt-2 border-t border-white/10 flex items-center justify-between">
                  <span className="text-[9px] font-bold tracking-widest text-slate-400 uppercase">
                    {card.en}
                  </span>
                  <span
                    className={`flex items-center gap-0.5 text-[11px] font-bold ${card.accentText} group-hover:translate-x-0.5 transition-transform`}
                  >
                    进入
                    <ChevronRight className="h-3.5 w-3.5" />
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
};
