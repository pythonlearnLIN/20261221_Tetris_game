import { useId } from 'react';
import { PIECE_PALETTES, PIECE_SHAPES } from '../game/constants';
import type { TetrominoType } from '../game/types';

interface TetrominoPreviewProps {
  type: TetrominoType | null;
  dimmed?: boolean;
  size?: 'sm' | 'md';
}

export function TetrominoPreview({ type, dimmed = false, size = 'md' }: TetrominoPreviewProps) {
  const uniqueId = useId();

  if (!type) {
    return (
      <div
        className={`flex items-center justify-center text-xs text-[#646d7b] ${
          size === 'sm' ? 'h-7 w-10' : 'h-12 w-24'
        }`}
        aria-hidden="true"
      >
        —
      </div>
    );
  }

  const cells = PIECE_SHAPES[type][0];
  const palette = PIECE_PALETTES[type];

  const minX = Math.min(...cells.map((c) => c.x));
  const maxX = Math.max(...cells.map((c) => c.x));
  const minY = Math.min(...cells.map((c) => c.y));
  const maxY = Math.max(...cells.map((c) => c.y));

  const cols = maxX - minX + 1;
  const rows = maxY - minY + 1;
  const cell = 20;
  const pad = 4;
  const vbW = cols * cell + pad * 2;
  const vbH = rows * cell + pad * 2;

  const gradId = `enamel-${uniqueId}-${type}`;

  return (
    <div
      className={`flex items-center justify-center ${
        size === 'sm' ? 'h-7 w-10' : 'h-12 w-24'
      }`}
    >
      <svg
        viewBox={`0 0 ${vbW} ${vbH}`}
        className={`transition-opacity duration-150 ${
          size === 'sm' ? 'max-h-7 max-w-10' : 'max-h-12 max-w-[92px]'
        } w-auto h-auto ${dimmed ? 'opacity-35' : 'opacity-100'}`}
        role="img"
        aria-label={`${type} 方塊`}
      >
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={palette.light} />
            <stop offset="30%" stopColor={palette.base} />
            <stop offset="100%" stopColor={palette.dark} />
          </linearGradient>
        </defs>
        {cells.map((pt, idx) => {
          const x = pad + (pt.x - minX) * cell + 1;
          const y = pad + (pt.y - minY) * cell + 1;
          const s = cell - 2;
          return (
            <g key={idx}>
              <rect x={x} y={y} width={s} height={s} rx={3.5} fill={palette.dark} />
              <rect x={x + 1.2} y={y + 1.2} width={s - 2.4} height={s - 2.8} rx={2.5} fill={`url(#${gradId})`} />
              <rect x={x + 3} y={y + 2.2} width={s - 6} height={1.8} rx={0.9} fill="rgba(255,255,255,0.38)" />
            </g>
          );
        })}
      </svg>
    </div>
  );
}
