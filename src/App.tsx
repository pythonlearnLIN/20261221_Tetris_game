/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useRef, useState } from 'react';
import { Pause, Play, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import { StatusModal } from './components/StatusModal';
import { TetrominoPreview } from './components/TetrominoPreview';
import { TitleOverlay } from './components/TitleOverlay';
import { TouchControls } from './components/TouchControls';
import { TetrisEngine } from './game/engine';
import type { HudSnapshot } from './game/types';

const INITIAL_HUD: HudSnapshot = {
  phase: 'title',
  score: 0,
  bestScore: 0,
  lines: 0,
  level: 1,
  startLevel: 1,
  combo: 0,
  backToBack: false,
  holdType: null,
  canHold: true,
  queue: [],
  piecesPlaced: 0,
  tetrisCount: 0,
  maxCombo: 0,
  isNewBest: false,
  muted: false,
  danger: false,
};

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<TetrisEngine | null>(null);
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);

  useEffect(() => {
    const engine = new TetrisEngine((snapshot) => {
      setHud(snapshot);
    });
    engineRef.current = engine;

    const canvas = canvasRef.current;
    const cleanup = canvas ? engine.mount(canvas) : () => {};

    // Support ?autostart=1 to jump directly into active gameplay
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      engine.startGame(1);
    } else {
      document.body.dataset.state = 'title';
    }

    return () => {
      cleanup();
      engineRef.current = null;
    };
  }, []);

  const handleStart = () => {
    (document.activeElement as HTMLElement | null)?.blur?.();
    engineRef.current?.startGame(hud.startLevel);
  };

  const handleSelectLevel = (level: number) => {
    engineRef.current?.setStartLevel(level);
  };

  const handleTogglePause = (e?: React.MouseEvent<HTMLButtonElement>) => {
    e?.currentTarget.blur();
    engineRef.current?.togglePause();
  };

  const handleRestart = (e?: React.MouseEvent<HTMLButtonElement>) => {
    e?.currentTarget.blur();
    engineRef.current?.startGame(hud.startLevel);
  };

  const handleReturnTitle = (e?: React.MouseEvent<HTMLButtonElement>) => {
    e?.currentTarget.blur();
    engineRef.current?.returnToTitle();
  };

  const handleToggleMute = (e?: React.MouseEvent<HTMLButtonElement>) => {
    e?.currentTarget.blur();
    engineRef.current?.toggleMute();
  };

  const isPlaying = hud.phase === 'playing';
  const showHudContent = hud.phase !== 'title';

  return (
    <main className="studio-backdrop h-dvh w-full overflow-hidden flex flex-col items-center justify-center px-3 py-2 sm:p-5 lg:p-6">
      {/* Mobile / Narrow compact top bar */}
      <div
        className={`lg:hidden flex items-center justify-between w-full max-w-[368px] mb-2 gap-2 ${
          showHudContent ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="panel-inset rounded-xl px-2 py-1.5 flex flex-col items-center justify-center shrink-0 w-[56px] h-[54px]">
            <span className="text-[10px] leading-none text-[#8e97a6] mb-1">暫存</span>
            <TetrominoPreview type={hud.holdType} dimmed={!hud.canHold} size="sm" />
          </div>

          <div className="flex flex-col min-w-0 leading-tight">
            <span className="text-[10px] text-[#8e97a6]">分數</span>
            <span className="font-mono text-lg font-bold text-[#f3efe7] tabular-nums truncate">
              {hud.score.toLocaleString()}
            </span>
            <span className="text-[11px] text-[#98a0ad] tabular-nums whitespace-nowrap">
              等級 {hud.level} · {hud.lines} 行
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <div className="panel-inset rounded-xl px-2 py-1.5 flex flex-col items-center justify-center shrink-0 w-[56px] h-[54px]">
            <span className="text-[10px] leading-none text-[#8e97a6] mb-1">下一個</span>
            <TetrominoPreview type={hud.queue[0] ?? null} size="sm" />
          </div>

          <button
            type="button"
            tabIndex={-1}
            onClick={handleToggleMute}
            aria-label={hud.muted ? '開啟音效' : '靜音'}
            className="w-10 h-10 flex items-center justify-center rounded-lg bg-[#20252d] border border-white/10 text-[#d8dce3] active:bg-[#2c333e] cursor-pointer"
          >
            {hud.muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={handleTogglePause}
            aria-label={hud.phase === 'paused' ? '繼續遊戲' : '暫停遊戲'}
            className="w-10 h-10 flex items-center justify-center rounded-lg bg-[#20252d] border border-white/10 text-[#d8dce3] active:bg-[#2c333e] cursor-pointer"
          >
            {hud.phase === 'paused' ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Main 3-column architectural desktop game stage */}
      <div className="flex items-stretch justify-center gap-5 xl:gap-7 w-full max-w-[920px] flex-1 lg:flex-none min-h-0">
        {/* Left Dock: Hold + Key Legend (Desktop) */}
        <aside
          className={`hidden lg:flex flex-col justify-between w-[184px] shrink-0 transition-opacity duration-200 ${
            showHudContent ? 'opacity-100' : 'opacity-0 pointer-events-none'
          }`}
          aria-label="暫存與操作說明"
        >
          <div className="flex flex-col gap-5">
            <div className="font-display text-xl font-bold tracking-tight text-[#f3efe7]">
              俄羅斯方塊
            </div>

            <div className="panel-inset rounded-xl p-4 flex flex-col">
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-medium text-[#98a0ad]">保留方塊</span>
                <span className="keycap">C</span>
              </div>
              <div className="h-[88px] rounded-lg bg-[#101318] border border-white/6 flex items-center justify-center">
                <TetrominoPreview type={hud.holdType} dimmed={!hud.canHold} />
              </div>
            </div>
          </div>

          {/* Crisp Keyboard Legend */}
          <div className="panel-inset rounded-xl p-4 space-y-2.5 text-xs text-[#98a0ad]">
            <div className="flex items-center justify-between">
              <span>左右移動</span>
              <span className="flex items-center gap-1">
                <span className="keycap">←</span>
                <span className="keycap">→</span>
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span>順時針轉</span>
              <span className="keycap">↑</span>
            </div>
            <div className="flex items-center justify-between">
              <span>逆時針轉</span>
              <span className="keycap">Z</span>
            </div>
            <div className="flex items-center justify-between">
              <span>加速下降</span>
              <span className="keycap">↓</span>
            </div>
            <div className="flex items-center justify-between">
              <span>直接落下</span>
              <span className="keycap">Space</span>
            </div>
            <div className="flex items-center justify-between">
              <span>暫停遊戲</span>
              <span className="keycap">P</span>
            </div>
          </div>
        </aside>

        {/* Center Well: Live 10x20 High-DPI Canvas */}
        <section
          className="well-frame rounded-2xl p-2 sm:p-2.5 flex items-center justify-center h-full max-h-[calc(100dvh-165px)] lg:max-h-[min(88dvh,780px)] lg:h-[min(88dvh,780px)] aspect-[1/2] shrink-0"
          aria-label="遊戲棋盤"
        >
          <canvas
            ref={canvasRef}
            data-testid="tetris-board"
            className="block w-full h-full rounded-[10px]"
            aria-label="俄羅斯方塊遊戲區域"
          />
        </section>

        {/* Right Dock: Readouts + Next Queue + Utility Buttons (Desktop) */}
        <aside
          className={`hidden lg:flex flex-col justify-between w-[184px] shrink-0 transition-opacity duration-200 ${
            showHudContent ? 'opacity-100' : 'opacity-0 pointer-events-none'
          }`}
          aria-label="分數與下一個方塊"
        >
          <div className="flex flex-col gap-4">
            {/* Compact square utility controls */}
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                tabIndex={-1}
                onClick={handleToggleMute}
                aria-label={hud.muted ? '開啟音效' : '靜音'}
                title="音效 [M]"
                className="w-9 h-9 flex items-center justify-center rounded-lg bg-[#20252d] hover:bg-[#2a313c] border border-white/10 text-[#d8dce3] transition-colors cursor-pointer"
              >
                {hud.muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>
              <button
                type="button"
                tabIndex={-1}
                onClick={handleTogglePause}
                aria-label={hud.phase === 'paused' ? '繼續遊戲' : '暫停遊戲'}
                title="暫停 [P]"
                className="w-9 h-9 flex items-center justify-center rounded-lg bg-[#20252d] hover:bg-[#2a313c] border border-white/10 text-[#d8dce3] transition-colors cursor-pointer"
              >
                {hud.phase === 'paused' ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
              </button>
              <button
                type="button"
                tabIndex={-1}
                onClick={handleRestart}
                aria-label="重新開始"
                title="重新開始 [R]"
                className="w-9 h-9 flex items-center justify-center rounded-lg bg-[#20252d] hover:bg-[#2a313c] border border-white/10 text-[#d8dce3] transition-colors cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            </div>

            {/* Score & Telemetry Stack */}
            <div className="panel-inset rounded-xl p-4 space-y-4">
              <div>
                <div className="text-xs text-[#98a0ad]">分數</div>
                <div
                  data-testid="hud-score"
                  className="mt-0.5 font-mono text-3xl font-bold tracking-tight text-[#f3efe7] tabular-nums leading-none"
                >
                  {hud.score.toLocaleString()}
                </div>
              </div>

              <div className="h-px bg-white/8" />

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <div className="text-[11px] text-[#8e97a6]">等級</div>
                  <div
                    data-testid="hud-level"
                    className="mt-0.5 font-mono text-xl font-bold text-[#f3efe7] tabular-nums leading-none"
                  >
                    {hud.level}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-[#8e97a6]">已消行數</div>
                  <div
                    data-testid="hud-lines"
                    className="mt-0.5 font-mono text-xl font-bold text-[#f3efe7] tabular-nums leading-none"
                  >
                    {hud.lines}
                  </div>
                </div>
              </div>

              <div className="h-px bg-white/8" />

              <div className="flex items-baseline justify-between text-xs">
                <span className="text-[#8e97a6]">最高紀錄</span>
                <span className="font-mono font-semibold text-[#d9d5cc] tabular-nums">
                  {hud.bestScore.toLocaleString()}
                </span>
              </div>
              {hud.combo > 0 && (
                <div className="flex items-baseline justify-between text-xs">
                  <span className="text-[#fbbf24]">連擊</span>
                  <span className="font-mono font-bold text-[#fbbf24] tabular-nums">
                    {hud.combo}x
                  </span>
                </div>
              )}
            </div>

            {/* Next Queue */}
            <div className="panel-inset rounded-xl p-4">
              <div className="text-xs font-medium text-[#98a0ad] mb-3">下一個</div>
              <div className="flex flex-col items-center justify-center gap-3 rounded-lg bg-[#101318] border border-white/6 py-3.5 px-2 min-h-[212px]">
                {hud.queue.slice(0, 3).map((type, idx) => (
                  <div
                    key={`${idx}-${type}`}
                    className={`flex items-center justify-center h-12 ${
                      idx === 0 ? 'scale-100 opacity-100' : idx === 1 ? 'scale-90 opacity-80' : 'scale-85 opacity-65'
                    }`}
                  >
                    <TetrominoPreview type={type} />
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="text-[11px] text-[#6d7584] text-right tabular-nums h-4">
            {isPlaying ? `已放置 ${hud.piecesPlaced} 個` : ''}
          </div>
        </aside>
      </div>

      {/* Mobile Touch Controls */}
      {showHudContent && (
        <TouchControls
          onLeft={() => engineRef.current?.moveHorizontal(-1)}
          onRight={() => engineRef.current?.moveHorizontal(1)}
          onDown={() => engineRef.current?.softDropStep()}
          onRotateCW={() => engineRef.current?.rotate(1)}
          onHardDrop={() => engineRef.current?.hardDrop()}
          onHold={() => engineRef.current?.holdPiece()}
          canHold={hud.canHold}
        />
      )}

      {/* Title Screen Overlay */}
      {hud.phase === 'title' && (
        <TitleOverlay
          startLevel={hud.startLevel}
          bestScore={hud.bestScore}
          onSelectLevel={handleSelectLevel}
          onStart={handleStart}
        />
      )}

      {/* Pause / Game Over Modal */}
      <StatusModal
        hud={hud}
        onResume={() => handleTogglePause()}
        onRestart={() => handleRestart()}
        onReturnTitle={() => handleReturnTitle()}
      />
    </main>
  );
}
