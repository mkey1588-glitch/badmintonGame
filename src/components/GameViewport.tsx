import React, { useEffect, useRef, useState } from 'react';
import { BadmintonEngine } from '../engine';
import { useEngine } from './EngineContext';

/**
 * Full-bleed 3D WebGL Canvas Host for ShuttleMaster 3D (羽神学院 3D).
 * Mounts BadmintonEngine once, tracks container resizing via ResizeObserver,
 * registers the engine instance into EngineContext, and cleanly disposes WebGL resources on unmount.
 */
export const GameViewport: React.FC = () => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const { registerEngine, engineReady } = useEngine();
  const [mountError, setMountError] = useState<string | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let engine: BadmintonEngine | null = null;
    try {
      engine = new BadmintonEngine();
      engine.mount(container);
      registerEngine(engine);
      setMountError(null);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '3D 渲染引擎初始化失败';
      setMountError(msg);
      return;
    }

    const resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry || !engine) return;
      const width = Math.max(1, Math.floor(entry.contentRect.width));
      const height = Math.max(1, Math.floor(entry.contentRect.height));
      engine.resize(width, height);
    });
    resizeObserver.observe(container);

    return () => {
      resizeObserver.disconnect();
      registerEngine(null);
      if (engine) {
        engine.dispose();
      }
    };
  }, [registerEngine]);

  return (
    <div className="fixed inset-0 z-0 overflow-hidden bg-[#050a0e]">
      <div
        ref={containerRef}
        className="h-full w-full pointer-events-auto"
        aria-label="羽神学院 3D 羽毛球场馆实时画布"
      />

      {/* Subtle initial WebGL boot loader */}
      {!engineReady && !mountError && (
        <div className="pointer-events-none fixed inset-0 z-10 flex flex-col items-center justify-center bg-[#050a0e]/95">
          <div className="h-10 w-10 rounded-full border-2 border-emerald-400/30 border-t-emerald-400 animate-spin mb-3" />
          <p className="text-sm font-black tracking-widest text-emerald-300">
            正在加载 BWF 3D 超级 1000 场馆...
          </p>
        </div>
      )}

      {/* Graceful WebGL fallback error notice */}
      {mountError && (
        <div className="fixed inset-0 z-10 flex items-center justify-center bg-[#050a0e] p-6">
          <div className="glass-panel-strong max-w-md rounded-2xl border border-rose-500/50 p-6 text-center">
            <h2 className="text-base font-black text-rose-300">3D WebGL 引擎未能启动</h2>
            <p className="mt-2 text-xs text-slate-300 leading-relaxed">{mountError}</p>
            <p className="mt-2 text-[11px] text-slate-400">
              请确认浏览器已开启硬件加速 / WebGL2 支持后刷新页面重试。
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
