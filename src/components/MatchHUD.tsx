import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Camera,
  CheckCircle2,
  Crown,
  Eye,
  Flame,
  Keyboard,
  Pause,
  Play,
  RotateCcw,
  Shield,
  Sliders,
  Sparkles,
  Swords,
  Trophy,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { MATCH_TIERS, getOpponentByDifficulty } from '../curriculum';
import { useGameStore } from '../state/gameStore';
import type { AIDifficulty, AssistLevel } from '../types/game';
import { useEngine } from './EngineContext';
import { ActionControlBar } from './training/ActionControlBar';
import {
  ASSIST_LEVEL_META,
  CAMERA_PRESET_LABELS,
  DIFFICULTY_META,
  POINT_TARGET_OPTIONS,
  SHOT_META,
} from './uiConstants';

export const MatchHUD: React.FC = () => {
  const matchScore = useGameStore((s) => s.matchScore);
  const hud = useGameStore((s) => s.hud);
  const hawkEye = useGameStore((s) => s.hawkEye);
  const hawkEyeModalOpen = useGameStore((s) => s.hawkEyeModalOpen);
  const lastShotEvaluation = useGameStore((s) => s.lastShotEvaluation);
  const selectedDifficulty = useGameStore((s) => s.selectedDifficulty);
  const selectedPointsToWin = useGameStore((s) => s.selectedPointsToWin);
  const assistSettings = useGameStore((s) => s.assistSettings);
  const defeatedTiers = useGameStore((s) => s.defeatedTiers);
  const cameraPreset = useGameStore((s) => s.cameraPreset);
  const paused = useGameStore((s) => s.paused);
  const audioMuted = useGameStore((s) => s.audioMuted);
  const toggleAudioMuted = useGameStore((s) => s.toggleAudioMuted);
  const setSelectedDifficulty = useGameStore((s) => s.setSelectedDifficulty);
  const setSelectedPointsToWin = useGameStore((s) => s.setSelectedPointsToWin);
  const setShowControlsHelp = useGameStore((s) => s.setShowControlsHelp);

  const {
    returnToMenu,
    launchMatch,
    cycleCameraPreset,
    togglePaused,
    restartSession,
    triggerHawkEye,
    applyAssistPreset,
  } = useEngine();

  // Only open setup modal explicitly via button or when no live match is running yet
  const [setupOpen, setSetupOpen] = useState<boolean>(false);
  const [speedTicker, setSpeedTicker] = useState<{
    speed: number;
    shotLabel: string;
    isSmash: boolean;
    key: number;
  } | null>(null);

  useEffect(() => {
    if (!lastShotEvaluation) return;
    if (lastShotEvaluation.shuttleSpeedKmh >= 150) {
      setSpeedTicker({
        speed: Math.round(lastShotEvaluation.shuttleSpeedKmh),
        shotLabel: SHOT_META[lastShotEvaluation.shotType]?.en ?? 'SHOT',
        isSmash:
          lastShotEvaluation.shotType === 'smash' ||
          lastShotEvaluation.shotType === 'net_kill' ||
          lastShotEvaluation.shuttleSpeedKmh >= 240,
        key: lastShotEvaluation.timestampMs,
      });
      const timer = window.setTimeout(() => setSpeedTicker(null), 2200);
      return () => window.clearTimeout(timer);
    }
  }, [lastShotEvaluation]);

  const activeOpponent = getOpponentByDifficulty(
    matchScore?.difficulty ?? selectedDifficulty,
  );
  const previewOpponent = getOpponentByDifficulty(selectedDifficulty);

  const handleStartMatch = () => {
    setSetupOpen(false);
    launchMatch(selectedDifficulty, selectedPointsToWin);
  };

  // Pre-match tournament opponent & rules selector
  if (setupOpen || !matchScore) {
    return (
      <div className="fixed inset-0 z-30 flex flex-col bg-[#050a0e]/82 backdrop-blur-md">
        {/* Header */}
        <header className="shrink-0 border-b border-white/10 bg-[#070d14]/90 px-5 py-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={returnToMenu}
              className="flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs font-bold text-slate-200 hover:bg-white/15 hover:text-white transition-colors cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4" />
              返回主大厅
            </button>
            <div>
              <div className="flex items-center gap-2">
                <Trophy className="h-5 w-5 text-amber-400" />
                <h1 className="text-lg font-black text-white">
                  BWF 世界巡回锦标赛 · 赛前对阵配置
                </h1>
              </div>
              <p className="text-[11px] text-slate-400">
                选择挑战对手段位、单局分制与操控辅助等级，赢下比赛解锁全段位荣誉勋章
              </p>
            </div>
          </div>

          {matchScore && !matchScore.winner && (
            <button
              type="button"
              onClick={() => setSetupOpen(false)}
              className="rounded-xl border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-bold text-slate-200 hover:bg-white/15 transition-colors cursor-pointer"
            >
              返回当前比赛
            </button>
          )}
        </header>

        {/* Setup Body */}
        <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar p-5">
          <div className="mx-auto max-w-6xl space-y-5">
            {/* 4 Opponent Tier Cards */}
            <div>
              <div className="text-xs font-black tracking-wider text-slate-300 uppercase mb-2.5 flex items-center gap-1.5">
                <Swords className="h-4 w-4 text-rose-400" />
                1. 选择挑战对手（4 级生涯梯队）
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
                {MATCH_TIERS.map((opp) => {
                  const isSelected = selectedDifficulty === opp.difficulty;
                  const isDefeated = defeatedTiers.includes(opp.difficulty);
                  const diffMeta = DIFFICULTY_META[opp.difficulty];

                  return (
                    <button
                      key={opp.id}
                      type="button"
                      onClick={() => setSelectedDifficulty(opp.difficulty as AIDifficulty)}
                      className={`relative rounded-2xl border p-4 text-left transition-all cursor-pointer flex flex-col justify-between ${
                        isSelected
                          ? 'glass-panel-strong border-amber-400/80 glow-amber -translate-y-0.5'
                          : 'glass-panel border-white/12 hover:border-white/30'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-2">
                          <span
                            className={`rounded-md border px-2 py-0.5 text-[10px] font-black ${diffMeta.badgeClass}`}
                          >
                            {diffMeta.tierLabel}
                          </span>
                          {isDefeated && (
                            <span className="flex items-center gap-0.5 rounded-md bg-emerald-500/20 border border-emerald-400/40 px-1.5 py-0.5 text-[10px] font-bold text-emerald-300">
                              <Crown className="h-3 w-3" />
                              已击败
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-3 mt-2">
                          <div
                            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-lg font-black text-white shadow-lg border border-white/25"
                            style={{ backgroundColor: opp.avatarColor }}
                          >
                            {opp.nameZh.slice(0, 1)}
                          </div>
                          <div className="min-w-0">
                            <h3 className="text-base font-black text-white truncate">
                              {opp.nameZh}
                            </h3>
                            <p className="text-[11px] text-slate-300 truncate">{opp.titleZh}</p>
                            <p className="text-[10px] text-slate-400 truncate">
                              {opp.clubOrRankZh}
                            </p>
                          </div>
                        </div>

                        <p className="mt-3 text-[11px] leading-relaxed text-slate-300 line-clamp-3">
                          {opp.playStyleZh}
                        </p>

                        {/* 6-Stat Mini Bars */}
                        <div className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1.5 text-[10px]">
                          {(
                            [
                              ['速度', opp.stats.speed],
                              ['杀球', opp.stats.power],
                              ['精准', opp.stats.precision],
                              ['假动作', opp.stats.deception],
                              ['防守', opp.stats.defense],
                              ['体能', opp.stats.stamina],
                            ] as const
                          ).map(([label, val]) => (
                            <div key={label}>
                              <div className="flex justify-between text-slate-400 mb-0.5">
                                <span>{label}</span>
                                <span className="telemetry-num font-bold text-slate-200">{val}</span>
                              </div>
                              <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                                <div
                                  className="h-full rounded-full"
                                  style={{
                                    width: `${val}%`,
                                    backgroundColor: opp.accentColor,
                                  }}
                                />
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>

                      <div className="mt-3 pt-2.5 border-t border-white/10 text-[10px] text-amber-200/90 leading-snug">
                        <span className="font-bold text-amber-300">突破口：</span>
                        <span className="line-clamp-2">{opp.weaknessZh}</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Scouting Tip Banner for Selected Opponent */}
            <div className="rounded-2xl border border-sky-400/30 bg-sky-500/10 px-4 py-3 flex items-start gap-3">
              <Shield className="h-5 w-5 text-sky-400 shrink-0 mt-0.5" />
              <div className="text-xs text-slate-200 leading-relaxed">
                <span className="font-black text-sky-300 mr-1.5">
                  赛前球探情报（对阵 {previewOpponent.nameZh}）：
                </span>
                {previewOpponent.scoutingTipZh}
              </div>
            </div>

            {/* Match Rules + Assist Level Row */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* Match Length */}
              <div className="glass-panel rounded-2xl p-4 border border-white/12">
                <div className="text-xs font-black text-slate-300 mb-2.5 flex items-center gap-1.5">
                  <Sparkles className="h-4 w-4 text-amber-400" />
                  2. 选择单局赛制（含 BWF 发球区与加分规则）
                </div>
                <div className="grid grid-cols-3 gap-2.5">
                  {POINT_TARGET_OPTIONS.map((opt) => {
                    const active = selectedPointsToWin === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setSelectedPointsToWin(opt.value)}
                        className={`rounded-xl border p-3 text-center transition-all cursor-pointer ${
                          active
                            ? 'border-emerald-400/80 bg-emerald-500/20 text-white glow-emerald'
                            : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
                        }`}
                      >
                        <div className="text-sm font-black telemetry-num">{opt.labelZh}</div>
                        <div className="text-[10px] text-slate-400 mt-0.5">{opt.subZh}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Assist Level */}
              <div className="glass-panel rounded-2xl p-4 border border-white/12">
                <div className="text-xs font-black text-slate-300 mb-2.5 flex items-center gap-1.5">
                  <Sliders className="h-4 w-4 text-emerald-400" />
                  3. 选择操控辅助等级
                </div>
                <div className="grid grid-cols-3 gap-2.5">
                  {(['beginner', 'standard', 'pro'] as AssistLevel[]).map((lvl) => {
                    const active = assistSettings.assistLevel === lvl;
                    const meta = ASSIST_LEVEL_META[lvl];
                    return (
                      <button
                        key={lvl}
                        type="button"
                        onClick={() => applyAssistPreset(lvl)}
                        className={`rounded-xl border p-2.5 text-left transition-all cursor-pointer ${
                          active
                            ? `${meta.badgeClass} shadow-lg`
                            : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
                        }`}
                      >
                        <div className="text-xs font-black">{meta.nameZh}</div>
                        <div className="text-[10px] opacity-80 leading-snug mt-0.5">
                          {meta.descZh}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Launch Match CTA */}
            <div className="flex justify-center pt-1 pb-4">
              <button
                type="button"
                onClick={handleStartMatch}
                className="rounded-2xl bg-gradient-to-r from-amber-400 via-orange-400 to-rose-500 hover:brightness-110 active:scale-[0.98] px-10 py-3.5 text-base font-black text-slate-950 shadow-[0_0_32px_rgba(245,158,11,0.45)] flex items-center gap-2.5 transition-all cursor-pointer"
              >
                <Play className="h-5 w-5 fill-slate-950" />
                开球 · 迎战 {previewOpponent.nameZh} ({selectedPointsToWin} 分制)
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Hide live match chrome during Hawk-Eye broadcast takeover so HawkEyeOverlay owns the frame cleanly
  if (hawkEyeModalOpen) return null;

  // LIVE BWF WORLD TOUR MATCH HUD (Edges only — center court 100% clear!)
  const serveCourtLabel =
    matchScore.serveSide === 'right_even' ? '右发球区 · 偶数分' : '左发球区 · 奇数分';
  const isPlayerServingNow = matchScore.isServing && matchScore.server === 'player';

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-4">
      {/* Top Row: Authentic BWF Top-Left Broadcast Scorebug + Top-Right Match Utility Toolbar */}
      <header className="flex flex-wrap items-start justify-between gap-3">
        {/* BWF WORLD TOUR BROADCAST SCOREBUG */}
        <div className="pointer-events-auto flex flex-col gap-1.5">
          <div className="glass-panel-strong rounded-2xl border border-emerald-400/35 overflow-hidden shadow-2xl min-w-[300px] sm:min-w-[335px]">
            {/* Top Strip: Event Title + Target Points + Status Badge */}
            <div className="bg-gradient-to-r from-emerald-600/45 via-teal-900/50 to-slate-950/90 px-3 py-1.5 flex items-center justify-between border-b border-white/10">
              <div className="flex items-center gap-1.5">
                <Trophy className="h-3.5 w-3.5 text-amber-400" />
                <span className="text-[10px] font-black tracking-widest text-white uppercase">
                  BWF SUPER 1000 · {matchScore.pointsToWin} 分制
                </span>
              </div>
              {matchScore.isMatchPoint ? (
                <span className="rounded bg-rose-500 px-1.5 py-0.2 text-[10px] font-black text-white animate-pulse">
                  MATCH POINT 赛点
                </span>
              ) : matchScore.isDeuce ? (
                <span className="rounded bg-amber-400 px-1.5 py-0.2 text-[10px] font-black text-slate-950">
                  DEUCE 加分
                </span>
              ) : (
                <span className="text-[10px] font-bold telemetry-num text-emerald-200">
                  RALLY {matchScore.rallyCount} 拍
                </span>
              )}
            </div>

            {/* Player Row */}
            <div className="px-3 py-2 flex items-center justify-between gap-3 border-b border-white/10 bg-black/25">
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  className={`h-2.5 w-2.5 rounded-full shrink-0 ${
                    matchScore.server === 'player'
                      ? 'bg-amber-400 shadow-[0_0_10px_#fbbf24]'
                      : 'bg-slate-700'
                  }`}
                  title={matchScore.server === 'player' ? '发球方' : ''}
                />
                <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-amber-400 to-orange-500 text-xs font-black text-slate-950">
                  你
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-black text-white">羽神学员 (YOU)</span>
                    {matchScore.server === 'player' && (
                      <span className="text-[9px] font-bold text-amber-300">● 发球</span>
                    )}
                  </div>
                  {/* Player Stamina Micro-Bar */}
                  <div className="mt-1 h-1 w-24 rounded-full bg-slate-800 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-emerald-400 transition-all duration-200"
                      style={{ width: `${hud.playerStamina}%` }}
                    />
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <span className="rounded-lg bg-emerald-500/20 border border-emerald-400/40 px-2.5 py-0.5 text-xl font-black telemetry-num text-white min-w-[40px] text-center">
                  {matchScore.playerPoints}
                </span>
              </div>
            </div>

            {/* Opponent Row */}
            <div className="px-3 py-2 flex items-center justify-between gap-3 bg-black/35">
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  className={`h-2.5 w-2.5 rounded-full shrink-0 ${
                    matchScore.server === 'opponent'
                      ? 'bg-amber-400 shadow-[0_0_10px_#fbbf24]'
                      : 'bg-slate-700'
                  }`}
                />
                <div
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs font-black text-white border border-white/20"
                  style={{ backgroundColor: activeOpponent.avatarColor }}
                >
                  {activeOpponent.nameZh.slice(0, 1)}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-black text-white truncate max-w-[130px]">
                      {activeOpponent.nameZh}
                    </span>
                    <span className="rounded bg-white/10 px-1 py-0.2 text-[9px] font-bold text-slate-300">
                      T{activeOpponent.tier}
                    </span>
                  </div>
                  {/* Opponent Stamina Micro-Bar */}
                  <div className="mt-1 h-1 w-24 rounded-full bg-slate-800 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-rose-400 transition-all duration-200"
                      style={{ width: `${hud.opponentStamina}%` }}
                    />
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <span className="rounded-lg bg-white/10 border border-white/15 px-2.5 py-0.5 text-xl font-black telemetry-num text-slate-100 min-w-[40px] text-center">
                  {matchScore.opponentPoints}
                </span>
              </div>
            </div>

            {/* Service Court Hint Footer */}
            <div className="bg-slate-950/90 px-3 py-1 flex items-center justify-between text-[10px] border-t border-white/10">
              <span className="text-sky-300 font-bold flex items-center gap-1">
                <CheckCircle2 className="h-3 w-3 text-emerald-400" />
                {serveCourtLabel}
              </span>
              {matchScore.lastPointReasonZh && (
                <span className="text-slate-400 truncate max-w-[170px]">
                  {matchScore.lastPointReasonZh}
                </span>
              )}
            </div>
          </div>

          {/* Instant Broadcast Speed Ticker (e.g., 318 km/h SMASH!) */}
          {speedTicker && (
            <div
              key={speedTicker.key}
              className={`inline-flex self-start items-center gap-2 rounded-xl border px-3.5 py-1.5 animate-grade-pop ${
                speedTicker.isSmash
                  ? 'border-rose-400/80 bg-gradient-to-r from-rose-600/85 to-amber-500/80 text-white glow-crimson'
                  : 'border-sky-400/60 bg-slate-900/90 text-sky-200'
              }`}
            >
              <Flame className="h-4 w-4 text-amber-200" />
              <span className="text-lg font-black telemetry-num leading-none">
                {speedTicker.speed} km/h
              </span>
              <span className="text-[11px] font-black tracking-wider uppercase">
                {speedTicker.shotLabel}!
              </span>
            </div>
          )}
        </div>

        {/* Top-Right Match Controls */}
        <div className="pointer-events-auto flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSetupOpen(true)}
            className="glass-panel rounded-xl px-3 py-2 text-xs font-bold text-amber-200 hover:border-amber-400/50 hover:bg-amber-500/15 flex items-center gap-1.5 transition-all cursor-pointer"
          >
            <Swords className="h-3.5 w-3.5 text-amber-400" />
            <span className="hidden sm:inline">更换对手</span>
          </button>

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
          </button>

          <button
            type="button"
            onClick={restartSession}
            className="glass-panel rounded-xl p-2 text-slate-200 hover:border-emerald-400/50 hover:text-white transition-all cursor-pointer"
            title="重开本局"
          >
            <RotateCcw className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => setShowControlsHelp(true)}
            className="glass-panel rounded-xl p-2 text-slate-200 hover:border-sky-400/50 hover:text-white transition-all cursor-pointer"
            title="键位与设置"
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
            title="暂停 (ESC)"
          >
            {paused ? <Play className="h-4 w-4 text-emerald-400" /> : <Pause className="h-4 w-4" />}
          </button>

          <button
            type="button"
            onClick={returnToMenu}
            className="glass-panel rounded-xl px-2.5 py-2 text-xs font-bold text-slate-300 hover:border-rose-400/50 hover:text-rose-200 transition-all cursor-pointer"
          >
            退赛
          </button>
        </div>
      </header>

      {/* Split-Step Pulse Prompt in Match Mode */}
      {hud.splitStepWindow && (
        <div className="pointer-events-none fixed left-1/2 bottom-24 -translate-x-1/2 z-20">
          <div className="broadcast-pill rounded-full border-amber-400/80 px-4 py-1.5 flex items-center gap-2 glow-amber animate-grade-pop">
            <Zap className="h-4 w-4 text-amber-300" />
            <span className="text-xs font-black text-amber-100">按 SPACE 启动步起动加速!</span>
          </div>
        </div>
      )}

      {/* Dynamic Hawk-Eye Challenge Button (flashes whenever a close line call occurs!) */}
      {hawkEye && !hawkEyeModalOpen && (
        <div className="pointer-events-auto fixed right-5 bottom-24 z-30">
          <button
            type="button"
            onClick={() => triggerHawkEye(hawkEye)}
            className="relative flex items-center gap-2.5 rounded-2xl border-2 border-cyan-400 bg-cyan-950/90 px-4 py-3 text-left shadow-2xl glow-cyan hover:brightness-110 active:scale-95 transition-all cursor-pointer"
          >
            <span className="pointer-events-none absolute inset-0 rounded-2xl border-2 border-cyan-300 animate-pulse-ring" />
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-cyan-400/20 text-cyan-300">
              <Eye className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <kbd className="rounded bg-cyan-400 px-1.5 py-0.2 text-[10px] font-black text-slate-950 telemetry-num">
                  H
                </kbd>
                <span className="text-sm font-black text-white">鹰眼挑战</span>
              </div>
              <div className="text-[10px] text-cyan-200/90">
                压线球回放 · {hawkEye.lineNameZh}
              </div>
            </div>
          </button>
        </div>
      )}

      {/* Bottom-Center Action Bar */}
      <footer className="flex justify-center">
        <ActionControlBar compact={true} showServeHint={isPlayerServingNow} />
      </footer>
    </div>
  );
};
