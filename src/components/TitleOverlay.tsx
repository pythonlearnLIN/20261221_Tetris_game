import { START_LEVEL_OPTIONS } from '../game/constants';

interface TitleOverlayProps {
  startLevel: number;
  bestScore: number;
  onSelectLevel: (level: number) => void;
  onStart: () => void;
}

export function TitleOverlay({ startLevel, bestScore, onSelectLevel, onStart }: TitleOverlayProps) {
  return (
    <div
      className="fixed inset-0 z-20 flex flex-col items-center justify-between px-6 py-8 sm:py-10 pointer-events-none"
      role="dialog"
      aria-label="遊戲主畫面"
    >
      <div className="h-4" aria-hidden="true" />

      <div className="pointer-events-auto flex flex-col items-center text-center max-w-md w-full rounded-2xl bg-[#181c23]/92 border border-white/12 px-8 py-9 shadow-[0_28px_80px_rgba(0,0,0,0.68)]">
        {/* Custom inline SVG interlocking tetromino emblem */}
        <svg
          viewBox="0 0 128 60"
          className="w-28 h-14 mb-4 drop-shadow-[0_6px_14px_rgba(0,0,0,0.45)]"
          aria-hidden="true"
        >
          {/* L piece (amber) */}
          <rect x="8" y="28" width="22" height="22" rx="4" fill="#fb923c" stroke="#9a3412" strokeWidth="1.5" />
          <rect x="8" y="6" width="22" height="22" rx="4" fill="#fb923c" stroke="#9a3412" strokeWidth="1.5" />
          <rect x="30" y="28" width="22" height="22" rx="4" fill="#fb923c" stroke="#9a3412" strokeWidth="1.5" />
          {/* T piece (plum) */}
          <rect x="53" y="28" width="22" height="22" rx="4" fill="#a78bfa" stroke="#5b21b6" strokeWidth="1.5" />
          <rect x="53" y="6" width="22" height="22" rx="4" fill="#a78bfa" stroke="#5b21b6" strokeWidth="1.5" />
          <rect x="75" y="28" width="22" height="22" rx="4" fill="#a78bfa" stroke="#5b21b6" strokeWidth="1.5" />
          {/* O highlight tile (marigold) */}
          <rect x="98" y="6" width="22" height="22" rx="4" fill="#38bdf8" stroke="#075985" strokeWidth="1.5" />
          <rect x="98" y="28" width="22" height="22" rx="4" fill="#facc15" stroke="#92400e" strokeWidth="1.5" />
          {/* Top specular sheen bars */}
          <rect x="12" y="9" width="14" height="2.2" rx="1" fill="rgba(255,255,255,0.45)" />
          <rect x="57" y="9" width="14" height="2.2" rx="1" fill="rgba(255,255,255,0.45)" />
          <rect x="102" y="9" width="14" height="2.2" rx="1" fill="rgba(255,255,255,0.45)" />
        </svg>

        <h1 className="font-display text-4xl sm:text-[42px] font-bold tracking-tight text-[#f3efe7] leading-tight">
          俄羅斯方塊
        </h1>

        {bestScore > 0 && (
          <p className="mt-2.5 text-sm text-[#a6aebc] tabular-nums">
            最高紀錄 <span className="font-mono font-semibold text-[#f3efe7] ml-1">{bestScore.toLocaleString()}</span>
          </p>
        )}

        {/* Starting Level Selector */}
        <div className="mt-7 w-full">
          <div className="text-xs text-[#98a0ad] mb-2.5">起始等級</div>
          <div
            className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-[#0e1116] border border-white/8"
            role="radiogroup"
            aria-label="起始等級"
          >
            {START_LEVEL_OPTIONS.map((lvl) => {
              const active = startLevel === lvl;
              return (
                <button
                  key={lvl}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => onSelectLevel(lvl)}
                  className={`py-2 px-3 rounded-lg text-sm font-medium whitespace-nowrap transition-colors duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f59e0b] ${
                    active
                      ? 'bg-[#2a303b] text-[#f3efe7] shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]'
                      : 'text-[#8e97a6] hover:text-[#f3efe7]'
                  }`}
                >
                  等級 {lvl}
                </button>
              );
            })}
          </div>
        </div>

        <button
          type="button"
          data-start="true"
          onClick={onStart}
          className="mt-6 w-full py-3.5 px-6 rounded-xl bg-[#f59e0b] hover:bg-[#fbbf24] active:scale-[0.99] text-[#14161a] font-bold text-base tracking-wide whitespace-nowrap transition-all duration-150 shadow-[0_6px_20px_rgba(245,158,11,0.28)] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#fbbf24]"
        >
          開始遊戲
        </button>
      </div>

      {/* Single flat, borderless inline control hint */}
      <p className="text-xs text-[#98a0ad] text-center tracking-wide">
        ← → 移動 · ↑ 旋轉 · ↓ 加速 · 空白鍵 直落 · C 暫存 · P 暫停
      </p>
    </div>
  );
}
