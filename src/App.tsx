import React, { useEffect, useMemo } from 'react';
import {
  GraduationCap,
  Home,
  Keyboard,
  Pause,
  Play,
  RotateCcw,
} from 'lucide-react';
import { soundEngine } from './audio/soundEngine';
import { AcademyHub } from './components/AcademyHub';
import { CoachToast } from './components/CoachToast';
import { ControlsModal } from './components/ControlsModal';
import { EngineProvider, useEngine } from './components/EngineContext';
import { GameViewport } from './components/GameViewport';
import { GripLabUI } from './components/GripLabUI';
import { HawkEyeOverlay } from './components/HawkEyeOverlay';
import { MainMenu } from './components/MainMenu';
import { MatchHUD } from './components/MatchHUD';
import { SessionReportModal } from './components/SessionReportModal';
import { TrainingHUD } from './components/TrainingHUD';
import {
  ALL_LESSONS,
  FOOTWORK_DRILLS,
  FOOTWORK_LESSONS,
  GRIP_LIST,
  GRIP_QUICK_DRAW_PROMPTS,
  GRIP_SPECS,
  HANDLE_BEVELS,
  KINETIC_CHAIN_PHASES,
  SHOT_SPECS,
  SWING_LESSONS,
  TACTICAL_MISSIONS,
} from './curriculum';
import { useGameStore } from './state/gameStore';

const PauseOverlay: React.FC = () => {
  const mode = useGameStore((s) => s.mode);
  const paused = useGameStore((s) => s.paused);
  const hawkEyeModalOpen = useGameStore((s) => s.hawkEyeModalOpen);
  const matchScore = useGameStore((s) => s.matchScore);
  const drillProgress = useGameStore((s) => s.drillProgress);
  const setShowControlsHelp = useGameStore((s) => s.setShowControlsHelp);
  const { setPaused, restartSession, enterMode, returnToMenu } = useEngine();

  if (
    !paused ||
    hawkEyeModalOpen ||
    mode === 'menu' ||
    mode === 'academy' ||
    mode === 'grip_lab' ||
    (mode === 'match' && (!matchScore || Boolean(matchScore.winner))) ||
    Boolean(drillProgress?.isCompleted)
  ) {
    return null;
  }

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/65 backdrop-blur-sm p-4">
      <div className="glass-panel-strong w-full max-w-sm rounded-3xl border border-emerald-400/35 p-6 text-center shadow-2xl animate-grade-pop">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-500/20 border border-amber-400/50 text-amber-300 mb-3">
          <Pause className="h-6 w-6" />
        </div>
        <h2 className="text-xl font-black text-white">已暂停</h2>
        <p className="mt-1 text-xs text-slate-400">
          按 ESC 或点击下方按钮继续你的 3D 球场实战
        </p>

        <div className="mt-5 space-y-2.5">
          <button
            type="button"
            onClick={() => setPaused(false)}
            className="w-full rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:brightness-110 py-2.5 text-sm font-black text-slate-950 flex items-center justify-center gap-2 transition-all cursor-pointer"
          >
            <Play className="h-4 w-4 fill-slate-950" />
            继续训练 / 比赛
          </button>

          <button
            type="button"
            onClick={restartSession}
            className="w-full rounded-xl border border-sky-400/45 bg-sky-500/15 hover:bg-sky-500/25 py-2.5 text-xs font-bold text-sky-200 flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <RotateCcw className="h-4 w-4" />
            重新开始本局
          </button>

          <button
            type="button"
            onClick={() => setShowControlsHelp(true)}
            className="w-full rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 py-2.5 text-xs font-bold text-slate-200 flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <Keyboard className="h-4 w-4 text-sky-400" />
            键位指南与辅助设置
          </button>

          <div className="grid grid-cols-2 gap-2 pt-1">
            <button
              type="button"
              onClick={() => enterMode('academy')}
              className="rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 py-2 text-xs font-bold text-emerald-200 flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <GraduationCap className="h-4 w-4" />
              返回学院
            </button>
            <button
              type="button"
              onClick={returnToMenu}
              className="rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 py-2 text-xs font-bold text-slate-300 flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <Home className="h-4 w-4" />
              主大厅
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

const AppShell: React.FC = () => {
  const mode = useGameStore((s) => s.mode);
  const { toggleSlowMo } = useEngine();

  const shotSpecsList = useMemo(() => Object.values(SHOT_SPECS), []);

  // Unlock Web Audio seamlessly on first user gesture anywhere in the app
  useEffect(() => {
    const unlock = () => {
      soundEngine.unlock();
    };
    window.addEventListener('pointerdown', unlock, { passive: true, once: true });
    window.addEventListener('keydown', unlock, { passive: true, once: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, []);

  // Global UI shortcuts (ESC closes ControlsModal; BadmintonEngine handles ESC for Hawk-Eye/Pause)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      const store = useGameStore.getState();

      if (e.key === 'Escape') {
        if (store.showControlsHelp) {
          e.stopPropagation();
          store.setShowControlsHelp(false);
        }
        return;
      }

      if (e.key === '?' || e.key === 'F1') {
        e.preventDefault();
        store.setShowControlsHelp(!store.showControlsHelp);
        return;
      }

      if (e.key.toLowerCase() === 'v') {
        if (
          store.mode === 'swing_lab' ||
          store.mode === 'footwork_lab' ||
          store.mode === 'tactics_lab'
        ) {
          toggleSlowMo();
        }
        return;
      }

      if (e.key.toLowerCase() === 'm' && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        store.toggleAudioMuted();
      }
    };

    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [toggleSlowMo]);

  const isTrainingMode =
    mode === 'swing_lab' || mode === 'footwork_lab' || mode === 'tactics_lab';

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#050a0e] text-slate-100 select-none">
      {/* Live 3D BWF Stadium & Grip Lab Canvas (always mounted underneath) */}
      <GameViewport />

      {/* Mode-specific AAA Sports-Broadcast UI Layers */}
      {mode === 'menu' && (
        <MainMenu
          lessons={ALL_LESSONS}
          firstSwingLessonId={SWING_LESSONS[0]?.id}
          firstFootworkLessonId={FOOTWORK_LESSONS[0]?.id}
          firstTacticalMissionId={TACTICAL_MISSIONS[0]?.id}
        />
      )}

      {mode === 'academy' && (
        <AcademyHub
          lessons={ALL_LESSONS}
          gripSpecs={GRIP_LIST}
          shotSpecs={shotSpecsList}
        />
      )}

      {mode === 'grip_lab' && (
        <GripLabUI
          gripSpecs={GRIP_SPECS}
          handleBevels={HANDLE_BEVELS}
          quickDrawPrompts={GRIP_QUICK_DRAW_PROMPTS}
        />
      )}

      {isTrainingMode && (
        <TrainingHUD
          lessons={ALL_LESSONS}
          biomechPhases={KINETIC_CHAIN_PHASES}
          shotSpecs={shotSpecsList}
          footworkDrills={FOOTWORK_DRILLS}
          tacticalMissions={TACTICAL_MISSIONS}
        />
      )}

      {mode === 'match' && <MatchHUD />}

      {/* Global Overlays */}
      <CoachToast />
      <HawkEyeOverlay />
      <SessionReportModal />
      <PauseOverlay />
      <ControlsModal />
    </div>
  );
};

export default function App() {
  return (
    <EngineProvider>
      <AppShell />
    </EngineProvider>
  );
}
