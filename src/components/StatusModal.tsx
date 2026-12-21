import type { HudSnapshot } from '../game/types';

interface StatusModalProps {
  hud: HudSnapshot;
  onResume: () => void;
  onRestart: () => void;
  onReturnTitle: () => void;
}

export function StatusModal({ hud, onResume, onRestart, onReturnTitle }: StatusModalProps) {
  if (hud.phase !== 'paused' && hud.phase !== 'gameover') {
    return null;
  }

  const isGameOver = hud.phase === 'gameover';

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center bg-black/58 px-6"
      role="dialog"
      aria-modal="true"
      aria-label={isGameOver ? '遊戲結束' : '遊戲暫停'}
    >
      <div className="w-full max-w-sm rounded-2xl bg-[#1b1f27] border border-white/14 p-7 text-center shadow-[0_28px_80px_rgba(0,0,0,0.72)]">
        <h2 className="font-display text-3xl font-bold tracking-tight text-[#f3efe7]">
          {isGameOver ? '遊戲結束' : '已暫停'}
        </h2>

        {isGameOver && hud.isNewBest && (
          <p className="mt-2 text-sm font-semibold text-[#fbbf24]">
            突破最高紀錄
          </p>
        )}

        {/* 3 crisp tabular-nums metric tiles */}
        <div className="mt-6 grid grid-cols-3 gap-2.5">
          <div className="rounded-xl bg-[#11141a] border border-white/7 py-3 px-2">
            <div className="text-[11px] text-[#8e97a6]">分數</div>
            <div className="mt-1 font-mono text-lg font-bold text-[#f3efe7] tabular-nums">
              {hud.score.toLocaleString()}
            </div>
          </div>
          <div className="rounded-xl bg-[#11141a] border border-white/7 py-3 px-2">
            <div className="text-[11px] text-[#8e97a6]">消行</div>
            <div className="mt-1 font-mono text-lg font-bold text-[#f3efe7] tabular-nums">
              {hud.lines}
            </div>
          </div>
          <div className="rounded-xl bg-[#11141a] border border-white/7 py-3 px-2">
            <div className="text-[11px] text-[#8e97a6]">等級</div>
            <div className="mt-1 font-mono text-lg font-bold text-[#f3efe7] tabular-nums">
              {hud.level}
            </div>
          </div>
        </div>

        {isGameOver && (
          <div className="mt-3 flex items-center justify-center gap-3 text-xs text-[#98a0ad] tabular-nums">
            <span>最高 {hud.bestScore.toLocaleString()}</span>
            <span aria-hidden="true">·</span>
            <span>四消 {hud.tetrisCount} 次</span>
            {hud.maxCombo > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span>最高連擊 {hud.maxCombo}</span>
              </>
            )}
          </div>
        )}

        <div className="mt-6 flex flex-col gap-2.5">
          {isGameOver ? (
            <button
              type="button"
              data-start="true"
              onClick={onRestart}
              className="w-full py-3 px-5 rounded-xl bg-[#f59e0b] hover:bg-[#fbbf24] text-[#14161a] font-bold text-sm whitespace-nowrap transition-colors duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#fbbf24]"
            >
              再玩一次
            </button>
          ) : (
            <button
              type="button"
              onClick={onResume}
              className="w-full py-3 px-5 rounded-xl bg-[#f59e0b] hover:bg-[#fbbf24] text-[#14161a] font-bold text-sm whitespace-nowrap transition-colors duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#fbbf24]"
            >
              繼續遊戲
            </button>
          )}

          {!isGameOver && (
            <button
              type="button"
              onClick={onRestart}
              className="w-full py-2.5 px-5 rounded-xl bg-[#272d38] hover:bg-[#313947] text-[#f3efe7] font-medium text-sm whitespace-nowrap transition-colors duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/60"
            >
              重新開始
            </button>
          )}

          <button
            type="button"
            onClick={onReturnTitle}
            className="w-full py-2.5 px-5 rounded-xl text-[#a6aebc] hover:text-[#f3efe7] font-medium text-sm whitespace-nowrap transition-colors duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/60"
          >
            返回主畫面
          </button>
        </div>
      </div>
    </div>
  );
}
