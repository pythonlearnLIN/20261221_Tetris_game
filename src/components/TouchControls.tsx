import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ChevronsDown,
  Repeat2,
  RotateCw,
} from 'lucide-react';

interface TouchControlsProps {
  onLeft: () => void;
  onRight: () => void;
  onDown: () => void;
  onRotateCW: () => void;
  onHardDrop: () => void;
  onHold: () => void;
  canHold: boolean;
}

export function TouchControls({
  onLeft,
  onRight,
  onDown,
  onRotateCW,
  onHardDrop,
  onHold,
  canHold,
}: TouchControlsProps) {
  const baseBtn =
    'flex items-center justify-center rounded-xl bg-[#222730] active:bg-[#313947] active:scale-95 border border-white/10 text-[#f3efe7] h-12 transition-transform duration-100 select-none touch-manipulation cursor-pointer';

  return (
    <div
      className="grid grid-cols-6 gap-2 w-full max-w-[368px] mx-auto px-1 pt-2 pb-1 lg:hidden"
      aria-label="觸控操作按鈕"
    >
      <button
        type="button"
        onClick={(e) => {
          onLeft();
          e.currentTarget.blur();
        }}
        aria-label="向左移動"
        className={baseBtn}
      >
        <ArrowLeft className="w-5 h-5" />
      </button>

      <button
        type="button"
        onClick={(e) => {
          onDown();
          e.currentTarget.blur();
        }}
        aria-label="加速下降"
        className={baseBtn}
      >
        <ArrowDown className="w-5 h-5" />
      </button>

      <button
        type="button"
        onClick={(e) => {
          onRight();
          e.currentTarget.blur();
        }}
        aria-label="向右移動"
        className={baseBtn}
      >
        <ArrowRight className="w-5 h-5" />
      </button>

      <button
        type="button"
        onClick={(e) => {
          onHold();
          e.currentTarget.blur();
        }}
        aria-label="暫存方塊"
        disabled={!canHold}
        className={`${baseBtn} ${!canHold ? 'opacity-40 cursor-not-allowed' : ''}`}
      >
        <Repeat2 className="w-5 h-5" />
      </button>

      <button
        type="button"
        onClick={(e) => {
          onRotateCW();
          e.currentTarget.blur();
        }}
        aria-label="順時針旋轉"
        className={baseBtn}
      >
        <RotateCw className="w-5 h-5" />
      </button>

      <button
        type="button"
        onClick={(e) => {
          onHardDrop();
          e.currentTarget.blur();
        }}
        aria-label="直接落下"
        className="flex items-center justify-center rounded-xl bg-[#f59e0b] active:bg-[#fbbf24] active:scale-95 text-[#14161a] h-12 transition-transform duration-100 select-none touch-manipulation cursor-pointer"
      >
        <ChevronsDown className="w-5 h-5 stroke-[2.5]" />
      </button>
    </div>
  );
}
