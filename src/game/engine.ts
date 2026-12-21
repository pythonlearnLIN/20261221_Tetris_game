import { SoundEngine } from './audio';
import {
  BOARD_COLS,
  CLEAR_FLASH_MS,
  HITSTOP_MS_BASE,
  LOCK_DELAY_MS,
  MAX_LOCK_RESETS,
  PIECE_PALETTES,
  PIECE_SHAPES,
  PREVIEW_QUEUE_SIZE,
} from './constants';
import { ParticlePool } from './particles';
import { BoardRenderer } from './renderer';
import {
  applySoftDrop,
  createInitialState,
  getGravityInterval,
  holdCurrentPiece,
  isGrounded,
  isStackInDanger,
  prepareHardDrop,
  removeRows,
  resolvePieceLock,
  spawnNextFromQueue,
  tryMove,
  tryRotate,
} from './rules';
import { loadBestScore, loadMuted, saveBestScore, saveMuted } from './storage';
import type { GameState, HudSnapshot } from './types';

const DAS_MS = 145;
const ARR_MS = 42;
const SOFT_DROP_INTERVAL_MS = 45;

export class TetrisEngine {
  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;
  private logicalWidth = 300;
  private logicalHeight = 600;
  private rafId: number | null = null;
  private lastTimestamp = 0;

  private state: GameState;
  private readonly renderer = new BoardRenderer();
  private readonly particles = new ParticlePool();
  private readonly sound: SoundEngine;
  private readonly onHudChange: (snapshot: HudSnapshot) => void;

  // Timing & feel state
  private gravityAccMs = 0;
  private lockAccMs = 0;
  private lockResets = 0;
  private hitstopMs = 0;
  private clearTimerMs = 0;
  private clearingRows: number[] = [];
  private trauma = 0;
  private timeSec = 0;
  private hardDropTrail: { cells: { x: number; y: number }[]; fromY: number; color: string; life: number } | null = null;

  // Input state
  private moveDir: -1 | 0 | 1 = 0;
  private dasTimerMs = 0;
  private arrTimerMs = 0;
  private softDropping = false;
  private softDropAccMs = 0;
  private readonly keysHeld = new Set<string>();
  private resizeObserver: ResizeObserver | null = null;

  constructor(onHudChange: (snapshot: HudSnapshot) => void) {
    this.onHudChange = onHudChange;
    this.sound = new SoundEngine(loadMuted());
    this.state = createInitialState({
      startLevel: 1,
      bestScore: loadBestScore(),
      phase: 'title',
    });
  }

  public mount(canvas: HTMLCanvasElement): () => void {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.syncCanvasSize();

    this.resizeObserver = new ResizeObserver(() => this.syncCanvasSize());
    this.resizeObserver.observe(canvas);

    window.addEventListener('keydown', this.handleKeyDown, { passive: false });
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.clearHeldInputs);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);

    this.emitHud();
    this.lastTimestamp = performance.now();
    this.rafId = requestAnimationFrame(this.loop);

    return () => {
      if (this.rafId !== null) {
        cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
      this.resizeObserver?.disconnect();
      this.resizeObserver = null;
      window.removeEventListener('keydown', this.handleKeyDown);
      window.removeEventListener('keyup', this.handleKeyUp);
      window.removeEventListener('blur', this.clearHeldInputs);
      document.removeEventListener('visibilitychange', this.handleVisibilityChange);
      this.canvas = null;
      this.ctx = null;
    };
  }

  public getSnapshot(): HudSnapshot {
    return {
      phase: this.state.phase,
      score: this.state.score,
      bestScore: this.state.bestScore,
      lines: this.state.lines,
      level: this.state.level,
      startLevel: this.state.startLevel,
      combo: Math.max(0, this.state.combo),
      backToBack: this.state.backToBack,
      holdType: this.state.holdType,
      canHold: this.state.canHold,
      queue: this.state.queue.slice(0, PREVIEW_QUEUE_SIZE),
      piecesPlaced: this.state.piecesPlaced,
      tetrisCount: this.state.tetrisCount,
      maxCombo: this.state.maxCombo,
      isNewBest: this.state.isNewBest,
      muted: this.sound.isMuted(),
      danger: isStackInDanger(this.state.board),
    };
  }

  public setStartLevel(level: number): void {
    this.state = {
      ...this.state,
      startLevel: level,
      level: this.state.phase === 'title' ? level : this.state.level,
    };
    this.emitHud();
  }

  public startGame(startLevel?: number): void {
    this.sound.unlock();
    const chosenLevel = startLevel ?? this.state.startLevel;
    this.clearHeldInputs();
    this.particles.clear();
    this.clearingRows = [];
    this.clearTimerMs = 0;
    this.gravityAccMs = 0;
    this.lockAccMs = 0;
    this.lockResets = 0;
    this.hitstopMs = 0;
    this.trauma = 0;
    this.hardDropTrail = null;

    this.state = createInitialState({
      startLevel: chosenLevel,
      bestScore: loadBestScore(),
      phase: 'playing',
    });
    this.syncBodyState();
    this.emitHud();
  }

  public togglePause(): void {
    if (this.state.phase === 'playing') {
      this.clearHeldInputs();
      this.state = { ...this.state, phase: 'paused' };
      this.syncBodyState();
      this.emitHud();
    } else if (this.state.phase === 'paused') {
      this.sound.unlock();
      this.clearHeldInputs();
      this.lastTimestamp = performance.now();
      this.state = { ...this.state, phase: 'playing' };
      this.syncBodyState();
      this.emitHud();
    }
  }

  public returnToTitle(): void {
    this.clearHeldInputs();
    this.particles.clear();
    this.clearingRows = [];
    this.clearTimerMs = 0;
    this.hardDropTrail = null;
    this.state = createInitialState({
      startLevel: this.state.startLevel,
      bestScore: loadBestScore(),
      phase: 'title',
    });
    this.syncBodyState();
    this.emitHud();
  }

  public toggleMute(): void {
    this.sound.unlock();
    const muted = this.sound.toggleMute();
    saveMuted(muted);
    this.emitHud();
  }

  // Public action methods for both keyboard & touch controls
  public moveHorizontal(dir: -1 | 1): void {
    if (this.state.phase !== 'playing' || !this.state.active || this.clearingRows.length > 0) return;
    this.sound.unlock();
    const moved = tryMove(this.state.board, this.state.active, dir, 0);
    if (moved) {
      this.state = { ...this.state, active: moved };
      this.onSuccessfulAdjustment();
      this.sound.playMove();
    }
  }

  public rotate(dir: 1 | -1): void {
    if (this.state.phase !== 'playing' || !this.state.active || this.clearingRows.length > 0) return;
    this.sound.unlock();
    const rotated = tryRotate(this.state.board, this.state.active, dir);
    if (rotated) {
      this.state = { ...this.state, active: rotated };
      this.onSuccessfulAdjustment();
      this.sound.playRotate();
    }
  }

  public softDropStep(): void {
    if (this.state.phase !== 'playing' || !this.state.active || this.clearingRows.length > 0) return;
    this.sound.unlock();
    const { state: next, moved } = applySoftDrop(this.state);
    if (moved) {
      this.state = next;
      this.gravityAccMs = 0;
      this.saveBestIfNeeded();
      this.emitHud();
    }
  }

  public hardDrop(): void {
    if (this.state.phase !== 'playing' || !this.state.active || this.clearingRows.length > 0) return;
    this.sound.unlock();
    const startY = this.state.active.y;
    const { state: droppedState, distance, droppedPiece } = prepareHardDrop(this.state);
    if (!droppedPiece) return;

    this.state = droppedState;
    const cellSize = this.logicalWidth / BOARD_COLS;
    const color = PIECE_PALETTES[droppedPiece.type].base;

    if (distance > 0) {
      // Build accurate bottom trail per occupied column of dropped piece
      const colMaxY = new Map<number, number>();
      const shape = PIECE_SHAPES[droppedPiece.type][droppedPiece.rotation];
      for (const s of shape) {
        const cx = droppedPiece.x + s.x;
        const cy = droppedPiece.y + s.y;
        const prev = colMaxY.get(cx);
        if (prev === undefined || cy > prev) {
          colMaxY.set(cx, cy);
        }
      }
      this.hardDropTrail = {
        cells: Array.from(colMaxY.entries()).map(([x, y]) => ({ x, y })),
        fromY: startY,
        color,
        life: 1,
      };

      for (const [cx, cy] of colMaxY.entries()) {
        this.particles.spawnDust((cx + 0.5) * cellSize, (cy + 1) * cellSize, '#f3efe7', 3);
      }
    }

    this.trauma = Math.min(1, this.trauma + 0.28);
    this.sound.playHardDrop();
    this.lockActivePiece(distance * 2);
  }

  public holdPiece(): void {
    if (this.state.phase !== 'playing' || !this.state.active || this.clearingRows.length > 0) return;
    this.sound.unlock();
    const next = holdCurrentPiece(this.state);
    if (next !== this.state) {
      this.state = next;
      this.gravityAccMs = 0;
      this.lockAccMs = 0;
      this.lockResets = 0;
      this.sound.playHold();
      this.syncBodyState();
      this.emitHud();
    }
  }

  private onSuccessfulAdjustment(): void {
    if (this.state.active && isGrounded(this.state.board, this.state.active) && this.lockResets < MAX_LOCK_RESETS) {
      this.lockAccMs = 0;
      this.lockResets += 1;
    }
  }

  private lockActivePiece(bonusDropPoints: number): void {
    const prevLevel = this.state.level;
    const resolution = resolvePieceLock(this.state, bonusDropPoints);
    this.state = resolution.state;
    this.gravityAccMs = 0;
    this.lockAccMs = 0;
    this.lockResets = 0;

    this.saveBestIfNeeded();

    const cellSize = this.logicalWidth / BOARD_COLS;

    if (resolution.clearInfo && resolution.clearInfo.count > 0) {
      const { rows, count, points, label, combo } = resolution.clearInfo;
      this.clearingRows = rows;
      this.clearTimerMs = CLEAR_FLASH_MS;
      this.hitstopMs = HITSTOP_MS_BASE + count * 12;
      this.trauma = Math.min(1, this.trauma + (count >= 4 ? 0.65 : 0.35 + count * 0.08));

      // Spawn enamel shard bursts across cleared rows
      for (const r of rows) {
        for (let c = 0; c < BOARD_COLS; c++) {
          const cellType = this.state.board[r][c];
          if (!cellType) continue;
          const color = PIECE_PALETTES[cellType].base;
          this.particles.spawnBurst((c + 0.5) * cellSize, (r + 0.5) * cellSize, color, count >= 4 ? 5 : 3, count >= 4 ? 1.25 : 1);
        }
      }

      const avgRow = rows.reduce((sum, r) => sum + r, 0) / rows.length;
      const calloutSub = combo > 0 ? `+${points} · ${combo} 連擊` : `+${points}`;
      this.particles.spawnText(
        label,
        calloutSub,
        this.logicalWidth * 0.5,
        (avgRow + 0.5) * cellSize,
        count >= 4 ? '#facc15' : '#f3efe7',
      );

      this.sound.playLineClear(count, combo);
      if (this.state.level > prevLevel) {
        this.sound.playLevelUp();
      }
      this.emitHud();
      return;
    }

    if (resolution.clearInfo && resolution.clearInfo.isTSpin) {
      this.particles.spawnText(
        resolution.clearInfo.label,
        `+${resolution.clearInfo.points}`,
        this.logicalWidth * 0.5,
        this.logicalHeight * 0.45,
        '#a78bfa',
      );
    }

    if (bonusDropPoints === 0) {
      this.sound.playSoftLock();
    }

    if (this.state.phase === 'gameover') {
      this.sound.playGameOver();
      this.syncBodyState();
      this.emitHud();
      return;
    }

    this.state = spawnNextFromQueue(this.state);
    if (this.state.phase === 'gameover') {
      this.saveBestIfNeeded();
      this.sound.playGameOver();
    }
    this.syncBodyState();
    this.emitHud();
  }

  private saveBestIfNeeded(): void {
    if (this.state.bestScore > loadBestScore()) {
      saveBestScore(this.state.bestScore);
    }
  }

  private syncBodyState(): void {
    if (typeof document !== 'undefined') {
      document.body.dataset.state = this.state.phase;
    }
  }

  private emitHud(): void {
    this.onHudChange(this.getSnapshot());
  }

  private syncCanvasSize(): void {
    if (!this.canvas || !this.ctx) return;
    const rect = this.canvas.getBoundingClientRect();
    const cssW = Math.max(180, Math.round(rect.width));
    const cssH = Math.max(360, Math.round(rect.height));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    this.logicalWidth = cssW;
    this.logicalHeight = cssH;
    this.canvas.width = Math.round(cssW * dpr);
    this.canvas.height = Math.round(cssH * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  private loop = (timestamp: number): void => {
    const rawDt = (timestamp - this.lastTimestamp) / 1000;
    this.lastTimestamp = timestamp;
    const dt = Math.min(Math.max(rawDt, 0), 0.05);
    const dtMs = dt * 1000;
    this.timeSec += dt;

    // Decay visual effects even during hitstop
    this.trauma = Math.max(0, this.trauma - dt * 2.4);
    if (this.hardDropTrail) {
      this.hardDropTrail.life -= dt * 4.5;
      if (this.hardDropTrail.life <= 0) {
        this.hardDropTrail = null;
      }
    }
    this.particles.update(dt);

    if (this.state.phase === 'title') {
      this.renderer.updateAttract(dt);
    } else if (this.state.phase === 'playing') {
      if (this.hitstopMs > 0) {
        this.hitstopMs = Math.max(0, this.hitstopMs - dtMs);
      } else {
        this.stepSimulation(dtMs);
      }
    }

    if (this.ctx) {
      const shakeMag = this.trauma * this.trauma * 7.5;
      const shakeX = shakeMag > 0.1 ? (Math.random() - 0.5) * 2 * shakeMag : 0;
      const shakeY = shakeMag > 0.1 ? (Math.random() - 0.5) * 2 * shakeMag : 0;

      const clearProgress =
        this.clearingRows.length > 0
          ? Math.min(1, 1 - this.clearTimerMs / CLEAR_FLASH_MS)
          : 0;
      const lockProgress =
        this.state.active && isGrounded(this.state.board, this.state.active)
          ? Math.min(1, this.lockAccMs / LOCK_DELAY_MS)
          : 0;
      const danger = isStackInDanger(this.state.board);
      const dangerPulse = danger ? 0.5 + 0.5 * Math.sin(this.timeSec * 6.5) : 0;

      this.renderer.render(
        this.ctx,
        this.logicalWidth,
        this.logicalHeight,
        this.state,
        this.particles,
        {
          clearingRows: this.clearingRows,
          clearProgress,
          lockProgress,
          shakeX,
          shakeY,
          hardDropTrail: this.hardDropTrail,
          dangerPulse,
          timeSec: this.timeSec,
        },
      );
    }

    this.rafId = requestAnimationFrame(this.loop);
  };

  private stepSimulation(dtMs: number): void {
    // Handle line-clear flash animation before collapsing board
    if (this.clearingRows.length > 0) {
      this.clearTimerMs -= dtMs;
      if (this.clearTimerMs <= 0) {
        const nextBoard = removeRows(this.state.board, this.clearingRows);
        this.clearingRows = [];
        this.clearTimerMs = 0;
        this.state = spawnNextFromQueue({ ...this.state, board: nextBoard });
        if (this.state.phase === 'gameover') {
          this.saveBestIfNeeded();
          this.sound.playGameOver();
        }
        this.syncBodyState();
        this.emitHud();
      }
      return;
    }

    if (!this.state.active) return;

    // Horizontal DAS / ARR auto-repeat
    if (this.moveDir !== 0) {
      this.dasTimerMs += dtMs;
      if (this.dasTimerMs >= DAS_MS) {
        this.arrTimerMs += dtMs;
        while (this.arrTimerMs >= ARR_MS) {
          this.arrTimerMs -= ARR_MS;
          if (!this.state.active) break;
          const moved = tryMove(this.state.board, this.state.active, this.moveDir, 0);
          if (moved) {
            this.state = { ...this.state, active: moved };
            this.onSuccessfulAdjustment();
          } else {
            break;
          }
        }
      }
    }

    // Soft drop repeat
    if (this.softDropping) {
      this.softDropAccMs += dtMs;
      while (this.softDropAccMs >= SOFT_DROP_INTERVAL_MS) {
        this.softDropAccMs -= SOFT_DROP_INTERVAL_MS;
        const { state: next, moved } = applySoftDrop(this.state);
        if (moved) {
          this.state = next;
          this.gravityAccMs = 0;
          this.saveBestIfNeeded();
          this.emitHud();
        } else {
          break;
        }
      }
    }

    // Gravity tick
    const gravityMs = getGravityInterval(this.state.level);
    this.gravityAccMs += dtMs;
    while (this.gravityAccMs >= gravityMs) {
      this.gravityAccMs -= gravityMs;
      if (!this.state.active) break;
      const moved = tryMove(this.state.board, this.state.active, 0, 1);
      if (moved) {
        this.state = { ...this.state, active: moved };
        this.lockAccMs = 0;
      } else {
        break;
      }
    }

    // Lock delay countdown when resting on stack or floor
    if (this.state.active && isGrounded(this.state.board, this.state.active)) {
      this.lockAccMs += dtMs;
      if (this.lockAccMs >= LOCK_DELAY_MS) {
        this.lockActivePiece(0);
      }
    } else {
      this.lockAccMs = 0;
    }
  }

  private handleKeyDown = (e: KeyboardEvent): void => {
    const code = e.code;

    // Prevent browser scrolling on game keys
    if (
      code === 'ArrowLeft' ||
      code === 'ArrowRight' ||
      code === 'ArrowDown' ||
      code === 'ArrowUp' ||
      code === 'Space'
    ) {
      e.preventDefault();
    }

    // Global mute shortcut
    if (code === 'KeyM' && !e.repeat) {
      this.toggleMute();
      return;
    }

    // Title screen start shortcut
    if (this.state.phase === 'title') {
      if ((code === 'Enter' || code === 'Space') && !e.repeat) {
        this.startGame();
      }
      return;
    }

    // Game Over quick retry
    if (this.state.phase === 'gameover') {
      if ((code === 'Enter' || code === 'Space') && !e.repeat) {
        this.startGame(this.state.startLevel);
      }
      return;
    }

    // Pause toggle
    if ((code === 'KeyP' || code === 'Escape') && !e.repeat) {
      this.togglePause();
      return;
    }

    if (code === 'KeyR' && !e.repeat && (this.state.phase === 'playing' || this.state.phase === 'paused')) {
      this.startGame(this.state.startLevel);
      return;
    }

    if (this.state.phase !== 'playing') return;

    this.keysHeld.add(code);

    if (e.repeat) return;

    switch (code) {
      case 'ArrowLeft':
      case 'KeyA':
        this.moveDir = -1;
        this.dasTimerMs = 0;
        this.arrTimerMs = 0;
        this.moveHorizontal(-1);
        break;
      case 'ArrowRight':
      case 'KeyD':
        this.moveDir = 1;
        this.dasTimerMs = 0;
        this.arrTimerMs = 0;
        this.moveHorizontal(1);
        break;
      case 'ArrowDown':
      case 'KeyS':
        this.softDropping = true;
        this.softDropAccMs = 0;
        this.softDropStep();
        break;
      case 'ArrowUp':
      case 'KeyX':
      case 'KeyW':
        this.rotate(1);
        break;
      case 'KeyZ':
      case 'ControlLeft':
      case 'ControlRight':
        this.rotate(-1);
        break;
      case 'Space':
        this.hardDrop();
        break;
      case 'KeyC':
      case 'ShiftLeft':
      case 'ShiftRight':
        this.holdPiece();
        break;
      default:
        break;
    }
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    const code = e.code;
    this.keysHeld.delete(code);

    if (code === 'ArrowLeft' || code === 'KeyA') {
      if (this.keysHeld.has('ArrowRight') || this.keysHeld.has('KeyD')) {
        this.moveDir = 1;
        this.dasTimerMs = 0;
        this.arrTimerMs = 0;
      } else if (this.moveDir === -1) {
        this.moveDir = 0;
      }
    } else if (code === 'ArrowRight' || code === 'KeyD') {
      if (this.keysHeld.has('ArrowLeft') || this.keysHeld.has('KeyA')) {
        this.moveDir = -1;
        this.dasTimerMs = 0;
        this.arrTimerMs = 0;
      } else if (this.moveDir === 1) {
        this.moveDir = 0;
      }
    } else if (code === 'ArrowDown' || code === 'KeyS') {
      this.softDropping = this.keysHeld.has('ArrowDown') || this.keysHeld.has('KeyS');
    }
  };

  private clearHeldInputs = (): void => {
    this.keysHeld.clear();
    this.moveDir = 0;
    this.dasTimerMs = 0;
    this.arrTimerMs = 0;
    this.softDropping = false;
    this.softDropAccMs = 0;
  };

  private handleVisibilityChange = (): void => {
    if (document.hidden) {
      this.clearHeldInputs();
    }
  };
}
