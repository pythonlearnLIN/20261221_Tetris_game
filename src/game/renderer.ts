import { BOARD_COLS, BOARD_ROWS, PIECE_PALETTES, PIECE_SHAPES } from './constants';
import { ParticlePool } from './particles';
import { getGhostY, getPieceCells } from './rules';
import type { ActivePiece, GameState, TetrominoType } from './types';

export interface RenderEffects {
  clearingRows: number[];
  clearProgress: number; // 0 -> 1
  lockProgress: number;  // 0 -> 1 when grounded
  shakeX: number;
  shakeY: number;
  hardDropTrail: { cells: { x: number; y: number }[]; fromY: number; color: string; life: number } | null;
  dangerPulse: number;
  timeSec: number;
}

interface AttractBlock {
  type: TetrominoType;
  col: number;
  y: number;
  speed: number;
  rotation: 0 | 1 | 2 | 3;
  alpha: number;
}

export class BoardRenderer {
  private readonly attractBlocks: AttractBlock[] = [];

  constructor() {
    const presetPositions = [
      { type: 'I' as TetrominoType, col: 0, y: 1.5, speed: 0.9, rotation: 1 as const, alpha: 0.24 },
      { type: 'T' as TetrominoType, col: 5, y: 3.0, speed: 1.15, rotation: 2 as const, alpha: 0.28 },
      { type: 'O' as TetrominoType, col: 2, y: 7.5, speed: 0.78, rotation: 0 as const, alpha: 0.22 },
      { type: 'L' as TetrominoType, col: 6, y: 10.5, speed: 1.05, rotation: 0 as const, alpha: 0.26 },
      { type: 'S' as TetrominoType, col: 1, y: 13.5, speed: 0.95, rotation: 1 as const, alpha: 0.24 },
      { type: 'Z' as TetrominoType, col: 5, y: 16.0, speed: 1.25, rotation: 0 as const, alpha: 0.28 },
      { type: 'J' as TetrominoType, col: 0, y: 17.5, speed: 0.85, rotation: 2 as const, alpha: 0.22 },
      { type: 'T' as TetrominoType, col: 6, y: -2.0, speed: 1.1, rotation: 0 as const, alpha: 0.25 },
    ];
    for (const preset of presetPositions) {
      this.attractBlocks.push({ ...preset });
    }
  }

  public updateAttract(dt: number): void {
    for (const block of this.attractBlocks) {
      block.y += block.speed * dt;
      if (block.y > BOARD_ROWS + 2) {
        block.y = -4.5;
        block.col = Math.floor(Math.random() * (BOARD_COLS - 3));
        block.rotation = Math.floor(Math.random() * 4) as 0 | 1 | 2 | 3;
      }
    }
  }

  public render(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    state: GameState,
    particles: ParticlePool,
    fx: RenderEffects,
  ): void {
    const cellSize = width / BOARD_COLS;

    ctx.save();
    ctx.clearRect(0, 0, width, height);

    // Apply decaying micro-shake on hard drops & line clears
    ctx.translate(fx.shakeX, fx.shakeY);

    // 1. Matte obsidian well backdrop
    const bgGrad = ctx.createLinearGradient(0, 0, 0, height);
    bgGrad.addColorStop(0, '#0d1015');
    bgGrad.addColorStop(1, '#12161d');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, width, height);

    // 2. Subtle architectural grid lines
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.042)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let c = 1; c < BOARD_COLS; c++) {
      const px = Math.round(c * cellSize) + 0.5;
      ctx.moveTo(px, 0);
      ctx.lineTo(px, height);
    }
    for (let r = 1; r < BOARD_ROWS; r++) {
      const py = Math.round(r * cellSize) + 0.5;
      ctx.moveTo(0, py);
      ctx.lineTo(width, py);
    }
    ctx.stroke();

    // Fine crosshair intersections every 2 cells for architectural precision
    ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
    for (let c = 2; c < BOARD_COLS; c += 2) {
      for (let r = 2; r < BOARD_ROWS; r += 2) {
        ctx.fillRect(Math.round(c * cellSize) - 0.5, Math.round(r * cellSize) - 0.5, 2, 2);
      }
    }

    // Top ceiling danger line when stack climbs high
    const dangerY = 4 * cellSize;
    if (state.phase === 'playing') {
      ctx.strokeStyle = fx.dangerPulse > 0.02
        ? `rgba(248, 113, 113, ${0.28 + fx.dangerPulse * 0.5})`
        : 'rgba(255, 255, 255, 0.09)';
      ctx.lineWidth = fx.dangerPulse > 0.02 ? 1.5 : 1;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(0, Math.round(dangerY) + 0.5);
      ctx.lineTo(width, Math.round(dangerY) + 0.5);
      ctx.stroke();
      ctx.setLineDash([]);

      if (fx.dangerPulse > 0.02) {
        const warnGrad = ctx.createLinearGradient(0, 0, 0, dangerY);
        warnGrad.addColorStop(0, `rgba(248, 113, 113, ${fx.dangerPulse * 0.22})`);
        warnGrad.addColorStop(1, 'rgba(248, 113, 113, 0)');
        ctx.fillStyle = warnGrad;
        ctx.fillRect(0, 0, width, dangerY);
      }
    }

    // 3. Title screen ambient attract mode silhouettes
    if (state.phase === 'title') {
      for (const block of this.attractBlocks) {
        const shape = PIECE_SHAPES[block.type][block.rotation];
        ctx.save();
        ctx.globalAlpha = block.alpha;
        for (const pt of shape) {
          const x = (block.col + pt.x) * cellSize;
          const y = (block.y + pt.y) * cellSize;
          if (y + cellSize < 0 || y > height) continue;
          this.drawEnamelCell(ctx, x, y, cellSize, block.type, 1);
        }
        ctx.restore();
      }
      ctx.restore();
      return;
    }

    // 4. Hard-drop vertical motion streak
    if (fx.hardDropTrail && fx.hardDropTrail.life > 0) {
      const alpha = fx.hardDropTrail.life * 0.34;
      ctx.save();
      for (const cell of fx.hardDropTrail.cells) {
        const topY = Math.max(0, fx.hardDropTrail.fromY * cellSize);
        const bottomY = (cell.y + 1) * cellSize;
        if (bottomY <= topY) continue;
        const grad = ctx.createLinearGradient(0, topY, 0, bottomY);
        grad.addColorStop(0, 'rgba(255,255,255,0)');
        grad.addColorStop(1, fx.hardDropTrail.color);
        ctx.globalAlpha = alpha;
        ctx.fillStyle = grad;
        ctx.fillRect(cell.x * cellSize + 2, topY, cellSize - 4, bottomY - topY);
      }
      ctx.restore();
    }

    // 5. Locked board blocks
    const clearingSet = new Set(fx.clearingRows);
    for (let r = 0; r < BOARD_ROWS; r++) {
      const isClearing = clearingSet.has(r);
      for (let c = 0; c < BOARD_COLS; c++) {
        const cell = state.board[r][c];
        if (!cell) continue;
        const px = c * cellSize;
        const py = r * cellSize;
        if (isClearing) {
          this.drawClearingCell(ctx, px, py, cellSize, cell, fx.clearProgress);
        } else {
          const dim = state.phase === 'gameover' ? 0.52 : 1;
          this.drawEnamelCell(ctx, px, py, cellSize, cell, dim);
        }
      }
    }

    // Full-row bright flash bar during clear sweep
    if (fx.clearingRows.length > 0 && fx.clearProgress < 1) {
      const flashAlpha = Math.sin(fx.clearProgress * Math.PI) * 0.85;
      ctx.save();
      ctx.fillStyle = `rgba(255, 250, 235, ${flashAlpha})`;
      for (const r of fx.clearingRows) {
        const inset = fx.clearProgress * (cellSize * 0.45);
        ctx.fillRect(0, r * cellSize + inset, width, Math.max(0, cellSize - inset * 2));
      }
      ctx.restore();
    }

    // 6. Ghost piece preview + active falling piece
    if (state.active && (state.phase === 'playing' || state.phase === 'paused')) {
      const ghostY = getGhostY(state.board, state.active);
      if (ghostY > state.active.y) {
        this.drawGhostPiece(ctx, state.active, ghostY, cellSize);
      }
      this.drawActivePiece(ctx, state.active, cellSize, fx.lockProgress);
    }

    // 7. Pooled particles (enamel shards & drop dust)
    for (const p of particles.particles) {
      if (!p.active) continue;
      const ratio = Math.max(0, p.life / p.maxLife);
      ctx.save();
      ctx.globalAlpha = ratio;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rotation);
      ctx.fillStyle = p.color;
      const s = p.size * (0.55 + ratio * 0.45);
      ctx.fillRect(-s * 0.5, -s * 0.5, s, s);
      ctx.restore();
    }

    // 8. Floating score & combo popups
    for (const t of particles.texts) {
      if (!t.active) continue;
      const ratio = Math.max(0, t.life / t.maxLife);
      const alpha = ratio < 0.25 ? ratio / 0.25 : 1;
      const scale = 0.92 + Math.sin(Math.min(1, (1 - ratio) * 4) * (Math.PI / 2)) * 0.14;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(t.x, t.y);
      ctx.scale(scale, scale);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      ctx.font = `700 ${Math.max(15, Math.round(cellSize * 0.62))}px "Noto Sans TC", "Bricolage Grotesque", sans-serif`;
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(13, 16, 21, 0.92)';
      ctx.strokeText(t.text, 0, 0);
      ctx.fillStyle = t.color;
      ctx.fillText(t.text, 0, 0);

      if (t.subText) {
        ctx.font = `600 ${Math.max(11, Math.round(cellSize * 0.42))}px "IBM Plex Mono", monospace`;
        ctx.lineWidth = 3;
        ctx.strokeText(t.subText, 0, cellSize * 0.68);
        ctx.fillStyle = '#f3efe7';
        ctx.fillText(t.subText, 0, cellSize * 0.68);
      }
      ctx.restore();
    }

    // 9. Inner recessed vignette border
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.55)';
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, width - 2, height - 2);

    ctx.restore();
  }

  private drawGhostPiece(ctx: CanvasRenderingContext2D, active: ActivePiece, ghostY: number, cellSize: number): void {
    const palette = PIECE_PALETTES[active.type];
    const ghostPiece: ActivePiece = { ...active, y: ghostY };
    const cells = getPieceCells(ghostPiece);

    ctx.save();
    for (const cell of cells) {
      if (cell.y < 0) continue;
      const x = cell.x * cellSize;
      const y = cell.y * cellSize;
      const pad = 2.5;
      const size = cellSize - pad * 2;
      const radius = Math.max(3, cellSize * 0.14);

      this.roundRectPath(ctx, x + pad, y + pad, size, size, radius);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.04)';
      ctx.fill();
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = palette.ghost;
      ctx.setLineDash([4, 3]);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.restore();
  }

  private drawActivePiece(
    ctx: CanvasRenderingContext2D,
    active: ActivePiece,
    cellSize: number,
    lockProgress: number,
  ): void {
    const cells = getPieceCells(active);
    for (const cell of cells) {
      if (cell.y < 0) continue;
      const px = cell.x * cellSize;
      const py = cell.y * cellSize;
      this.drawEnamelCell(ctx, px, py, cellSize, active.type, 1);

      // Subtle warm highlight rim as piece counts down to lock
      if (lockProgress > 0.05) {
        ctx.save();
        const pad = 1.5;
        this.roundRectPath(ctx, px + pad, py + pad, cellSize - pad * 2, cellSize - pad * 2, Math.max(3, cellSize * 0.16));
        ctx.strokeStyle = `rgba(255, 252, 240, ${lockProgress * 0.72})`;
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  private drawClearingCell(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    cellSize: number,
    type: TetrominoType,
    progress: number,
  ): void {
    const scale = Math.max(0.05, 1 - progress * 0.85);
    const cx = x + cellSize * 0.5;
    const cy = y + cellSize * 0.5;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(scale, scale);
    ctx.translate(-cx, -cy);
    ctx.globalAlpha = Math.max(0, 1 - progress * 0.9);
    this.drawEnamelCell(ctx, x, y, cellSize, type, 1);
    ctx.restore();
  }

  private drawEnamelCell(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    cellSize: number,
    type: TetrominoType,
    opacity: number,
  ): void {
    const p = PIECE_PALETTES[type];
    const pad = Math.max(1, cellSize * 0.045);
    const size = cellSize - pad * 2;
    const radius = Math.max(3, cellSize * 0.16);
    const bx = x + pad;
    const by = y + pad;

    ctx.save();
    ctx.globalAlpha = opacity;

    // Outer ceramic edge
    this.roundRectPath(ctx, bx, by, size, size, radius);
    ctx.fillStyle = p.dark;
    ctx.fill();

    // Inner beveled face
    const bevel = Math.max(2, cellSize * 0.1);
    this.roundRectPath(ctx, bx + 1.5, by + 1.5, size - 3, size - bevel * 0.7, Math.max(2, radius - 1.5));
    const faceGrad = ctx.createLinearGradient(bx, by, bx, by + size);
    faceGrad.addColorStop(0, p.light);
    faceGrad.addColorStop(0.28, p.base);
    faceGrad.addColorStop(1, p.dark);
    ctx.fillStyle = faceGrad;
    ctx.fill();

    // Crisp top enamel specular lip
    ctx.fillStyle = 'rgba(255, 255, 255, 0.34)';
    ctx.fillRect(bx + radius * 0.8, by + 2.2, Math.max(2, size - radius * 1.6), Math.max(1.5, cellSize * 0.07));

    // Recessed center square mark (architectural tactile detail)
    const innerPad = cellSize * 0.25;
    const innerSize = cellSize - innerPad * 2;
    if (innerSize > 6) {
      this.roundRectPath(ctx, x + innerPad, y + innerPad, innerSize, innerSize, Math.max(1.5, innerSize * 0.18));
      ctx.fillStyle = 'rgba(255, 255, 255, 0.11)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.14)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    ctx.restore();
  }

  private roundRectPath(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    r: number,
  ): void {
    const rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }
}
