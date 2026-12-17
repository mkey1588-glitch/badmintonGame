import React from 'react';
import {
  Camera,
  Crosshair,
  Gamepad2,
  Hand,
  Keyboard,
  MousePointerClick,
  Sliders,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useGameStore } from '../state/gameStore';
import type { AssistLevel } from '../types/game';
import { useEngine } from './EngineContext';
import { ASSIST_LEVEL_META } from './uiConstants';

const KeyCap: React.FC<{ children: React.ReactNode; accent?: string }> = ({
  children,
  accent = 'border-slate-500/50 bg-slate-800/90 text-slate-100',
}) => (
  <kbd
    className={`inline-flex min-w-[26px] items-center justify-center rounded-md border px-1.5 py-0.5 text-[11px] font-bold telemetry-num shadow-inner ${accent}`}
  >
    {children}
  </kbd>
);

export const ControlsModal: React.FC = () => {
  const showControlsHelp = useGameStore((s) => s.showControlsHelp);
  const setShowControlsHelp = useGameStore((s) => s.setShowControlsHelp);
  const assistSettings = useGameStore((s) => s.assistSettings);
  const audioMuted = useGameStore((s) => s.audioMuted);
  const audioVolume = useGameStore((s) => s.audioVolume);
  const toggleAudioMuted = useGameStore((s) => s.toggleAudioMuted);
  const setAudioVolume = useGameStore((s) => s.setAudioVolume);

  const { applyAssistPreset, applyAssistSettings } = useEngine();

  if (!showControlsHelp) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
      onClick={() => setShowControlsHelp(false)}
    >
      <div
        className="glass-panel-strong relative w-full max-w-3xl max-h-[88vh] overflow-y-auto custom-scrollbar rounded-2xl p-6"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 pb-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/20 border border-emerald-400/40 text-emerald-300">
              <Keyboard className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg font-black tracking-wide text-white">
                键位指南与辅助设置
              </h2>
              <p className="text-xs text-slate-400">
                CONTROLS · MOUSE AIMING · ASSIST PRESETS · AUDIO
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setShowControlsHelp(false)}
            className="rounded-lg border border-white/10 bg-white/5 p-2 text-slate-300 hover:bg-white/15 hover:text-white transition-colors"
            aria-label="关闭键位指南"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Keybind Grid */}
        <div className="mt-5 grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Movement & Footwork */}
          <div className="rounded-xl border border-white/10 bg-slate-900/55 p-4">
            <div className="flex items-center gap-2 text-amber-300 text-xs font-bold uppercase tracking-wider mb-3">
              <Gamepad2 className="h-4 w-4" />
              步法移动与启动步
            </div>
            <div className="space-y-2.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-slate-300">全场八向移动</span>
                <div className="flex items-center gap-1">
                  <KeyCap>W</KeyCap>
                  <KeyCap>A</KeyCap>
                  <KeyCap>S</KeyCap>
                  <KeyCap>D</KeyCap>
                  <span className="text-slate-500 mx-0.5">/</span>
                  <KeyCap>方向键</KeyCap>
                </div>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-300">启动步 (Split-Step 爆发加速)</span>
                <KeyCap accent="border-amber-400/60 bg-amber-500/20 text-amber-200">SPACE</KeyCap>
              </div>
              <p className="text-[11px] text-slate-400 leading-relaxed pt-1 border-t border-white/5">
                教学要点：对手挥拍击球瞬间轻点 <span className="text-amber-300 font-semibold">SPACE</span>，触发牵张反射获得 +45% 起动爆发与更高击球稳定度。
              </p>
            </div>
          </div>

          {/* Instant Grip Switching */}
          <div className="rounded-xl border border-white/10 bg-slate-900/55 p-4">
            <div className="flex items-center gap-2 text-emerald-300 text-xs font-bold uppercase tracking-wider mb-3">
              <Hand className="h-4 w-4" />
              瞬时切拍 (握拍转换)
            </div>
            <div className="space-y-2.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-slate-300">正手通用握拍 (虎口对斜棱)</span>
                <KeyCap accent="border-emerald-400/60 bg-emerald-500/20 text-emerald-200">Q</KeyCap>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-300">反手拇指握拍 (拇指顶宽面)</span>
                <KeyCap accent="border-sky-400/60 bg-sky-500/20 text-sky-200">E</KeyCap>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-300">网前钳式扑球 (短握抢网)</span>
                <KeyCap accent="border-amber-400/60 bg-amber-500/20 text-amber-200">R</KeyCap>
              </div>
            </div>
          </div>

          {/* Shot Execution & Mouse Aiming */}
          <div className="rounded-xl border border-white/10 bg-slate-900/55 p-4">
            <div className="flex items-center gap-2 text-sky-300 text-xs font-bold uppercase tracking-wider mb-3">
              <MousePointerClick className="h-4 w-4" />
              击球动作与鼠标瞄准
            </div>
            <div className="space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-slate-300">瞄准对手落点区域</span>
                <span className="inline-flex items-center gap-1 text-sky-300 font-semibold">
                  <Crosshair className="h-3.5 w-3.5" /> 移动鼠标准星
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-300">高远球 / 网前挑球</span>
                <div className="flex items-center gap-1">
                  <KeyCap accent="border-sky-400/50 bg-sky-500/20 text-sky-200">鼠标左键</KeyCap>
                  <KeyCap>J</KeyCap>
                </div>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-300">重杀 / 网前扑杀</span>
                <div className="flex items-center gap-1">
                  <KeyCap accent="border-rose-400/50 bg-rose-500/20 text-rose-200">鼠标右键</KeyCap>
                  <KeyCap>K</KeyCap>
                </div>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-300">吊球 / 网前搓放</span>
                <div className="flex items-center gap-1">
                  <KeyCap accent="border-emerald-400/50 bg-emerald-500/20 text-emerald-200">
                    Shift+左键
                  </KeyCap>
                  <KeyCap>L</KeyCap>
                </div>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-300">数字键直选球路 (高/吊/杀/搓/抽/挑)</span>
                <div className="flex items-center gap-1">
                  <KeyCap>1</KeyCap>
                  <KeyCap>2</KeyCap>
                  <KeyCap>3</KeyCap>
                  <KeyCap>4</KeyCap>
                  <KeyCap>5</KeyCap>
                  <KeyCap>6</KeyCap>
                </div>
              </div>
            </div>
          </div>

          {/* Broadcast & Replay Controls */}
          <div className="rounded-xl border border-white/10 bg-slate-900/55 p-4">
            <div className="flex items-center gap-2 text-violet-300 text-xs font-bold uppercase tracking-wider mb-3">
              <Camera className="h-4 w-4" />
              赛事镜头与教学控制
            </div>
            <div className="space-y-2.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-slate-300">循环切换赛事机位</span>
                <KeyCap>C</KeyCap>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-300">发起鹰眼挑战 (压线球)</span>
                <KeyCap accent="border-cyan-400/60 bg-cyan-500/20 text-cyan-200">H</KeyCap>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-300">慢动作生物力学剖析 (0.4x)</span>
                <KeyCap>V</KeyCap>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-300">暂停 / 关闭弹窗</span>
                <KeyCap>ESC</KeyCap>
              </div>
            </div>
          </div>
        </div>

        {/* Assist & Audio Settings */}
        <div className="mt-5 rounded-xl border border-white/10 bg-slate-900/60 p-4">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
            <div className="flex items-center gap-2 text-emerald-300 text-xs font-bold uppercase tracking-wider">
              <Sliders className="h-4 w-4" />
              教学辅助等级与场馆音效
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={toggleAudioMuted}
                className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-xs text-slate-200 hover:bg-white/10 transition-colors"
              >
                {audioMuted ? <VolumeX className="h-3.5 w-3.5 text-rose-400" /> : <Volume2 className="h-3.5 w-3.5 text-emerald-400" />}
                {audioMuted ? '已静音' : `${Math.round(audioVolume * 100)}%`}
              </button>
              <input
                type="range"
                min={0}
                max={100}
                value={audioMuted ? 0 : Math.round(audioVolume * 100)}
                onChange={(e) => {
                  const v = Number(e.target.value) / 100;
                  if (audioMuted && v > 0) toggleAudioMuted();
                  setAudioVolume(v);
                }}
                className="w-24 accent-emerald-400 cursor-pointer"
                aria-label="主音量调节"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2.5 mb-3">
            {(['beginner', 'standard', 'pro'] as AssistLevel[]).map((lvl) => {
              const active = assistSettings.assistLevel === lvl;
              const meta = ASSIST_LEVEL_META[lvl];
              return (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => applyAssistPreset(lvl)}
                  className={`rounded-xl border p-2.5 text-left transition-all ${
                    active
                      ? `${meta.badgeClass} shadow-lg`
                      : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
                  }`}
                >
                  <div className="text-xs font-bold">{meta.nameZh}</div>
                  <div className="mt-0.5 text-[11px] opacity-80 leading-snug">{meta.descZh}</div>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
            {(
              [
                ['showTrajectoryArc', '轨迹预测弧线'],
                ['showLandingRing', '落点光环提示'],
                ['showTimingIndicator', '甜点时机指示条'],
                ['showKineticChainVectors', '动力链关节点高亮'],
                ['autoGripAssist', '自动握拍辅助'],
                ['autoFootworkInDrills', '训练自动步法'],
              ] as const
            ).map(([key, label]) => (
              <label
                key={key}
                className="flex items-center justify-between rounded-lg border border-white/10 bg-black/25 px-3 py-2 cursor-pointer hover:bg-white/5"
              >
                <span className="text-slate-200">{label}</span>
                <input
                  type="checkbox"
                  checked={assistSettings[key]}
                  onChange={(e) => applyAssistSettings({ [key]: e.target.checked })}
                  className="h-4 w-4 accent-emerald-400 rounded cursor-pointer"
                />
              </label>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
