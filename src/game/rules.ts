import {
  BOARD_COLS,
  BOARD_ROWS,
  GRAVITY_INTERVALS_MS,
  PIECE_SHAPES,
  PREVIEW_QUEUE_SIZE,
  SRS_KICKS_I,
  SRS_KICKS_JLSTZ,
  TETROMINO_TYPES,
} from './constants';
import type {
  ActivePiece,
  Board,
  GamePhase,
  GameState,
  GridPoint,
  LineClearInfo,
  RotationIndex,
  TetrominoType,
} from './types';

export type RngFn = () => number;

export function createEmptyBoard(): Board {
  return Array.from({ length: BOARD_ROWS }, () => Array<TetrominoType | null>(BOARD_COLS).fill(null));
}

export function cloneBoard(board: Board): Board {
  return board.map((row) => row.slice());
}

/**
 * Generates a shuffled 7-bag using Fisher-Yates so every 7 pieces contain all types once.
 */
export function createBag(rng: RngFn = Math.random): TetrominoType[] {
  const bag: TetrominoType[] = [...TETROMINO_TYPES];
  for (let i = bag.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = bag[i];
    bag[i] = bag[j];
    bag[j] = tmp;
  }
  return bag;
}

export function refillQueue(
  queue: TetrominoType[],
  bag: TetrominoType[],
  rng: RngFn = Math.random,
): { queue: TetrominoType[]; bag: TetrominoType[] } {
  const nextQueue = [...queue];
  let nextBag = [...bag];
  while (nextQueue.length < PREVIEW_QUEUE_SIZE + 1) {
    if (nextBag.length === 0) {
      nextBag = createBag(rng);
    }
    const popped = nextBag.shift();
    if (popped) {
      nextQueue.push(popped);
    }
  }
  return { queue: nextQueue, bag: nextBag };
}

export function createSpawnPiece(type: TetrominoType): ActivePiece {
  return {
    type,
    x: 3,
    y: type === 'I' ? -1 : 0,
    rotation: 0,
    lastMoveWasRotate: false,
    lastKickIndex: 0,
  };
}

export function getPieceCells(piece: ActivePiece): GridPoint[] {
  const local = PIECE_SHAPES[piece.type][piece.rotation];
  return local.map((pt) => ({ x: piece.x + pt.x, y: piece.y + pt.y }));
}

export function canPlacePiece(board: Board, piece: ActivePiece): boolean {
  const cells = getPieceCells(piece);
  for (const cell of cells) {
    if (cell.x < 0 || cell.x >= BOARD_COLS || cell.y >= BOARD_ROWS) {
      return false;
    }
    if (cell.y >= 0 && board[cell.y][cell.x] !== null) {
      return false;
    }
  }
  return true;
}

export function isGrounded(board: Board, piece: ActivePiece): boolean {
  return !canPlacePiece(board, { ...piece, y: piece.y + 1 });
}

export function getGhostY(board: Board, piece: ActivePiece): number {
  let y = piece.y;
  while (canPlacePiece(board, { ...piece, y: y + 1 })) {
    y += 1;
  }
  return y;
}

export function tryMove(board: Board, piece: ActivePiece, dx: number, dy: number): ActivePiece | null {
  const candidate: ActivePiece = {
    ...piece,
    x: piece.x + dx,
    y: piece.y + dy,
    lastMoveWasRotate: false,
    lastKickIndex: 0,
  };
  return canPlacePiece(board, candidate) ? candidate : null;
}

export function tryRotate(board: Board, piece: ActivePiece, dir: 1 | -1): ActivePiece | null {
  if (piece.type === 'O') {
    return { ...piece, lastMoveWasRotate: true, lastKickIndex: 0 };
  }
  const from = piece.rotation;
  const to = ((from + dir + 4) % 4) as RotationIndex;
  const key = `${from}>${to}`;
  const table = piece.type === 'I' ? SRS_KICKS_I[key] : SRS_KICKS_JLSTZ[key];

  for (let i = 0; i < table.length; i++) {
    const offset = table[i];
    const candidate: ActivePiece = {
      type: piece.type,
      x: piece.x + offset.x,
      y: piece.y + offset.y,
      rotation: to,
      lastMoveWasRotate: true,
      lastKickIndex: i,
    };
    if (canPlacePiece(board, candidate)) {
      return candidate;
    }
  }
  return null;
}

/**
 * Checks whether the locked T piece qualifies as a T-Spin (3+ occupied corners).
 */
export function detectTSpin(board: Board, piece: ActivePiece): { isTSpin: boolean; isMini: boolean } {
  if (piece.type !== 'T' || !piece.lastMoveWasRotate) {
    return { isTSpin: false, isMini: false };
  }

  const cx = piece.x + 1;
  const cy = piece.y + 1;
  const corners: [GridPoint, GridPoint, GridPoint, GridPoint] = [
    { x: cx - 1, y: cy - 1 }, // top-left
    { x: cx + 1, y: cy - 1 }, // top-right
    { x: cx + 1, y: cy + 1 }, // bottom-right
    { x: cx - 1, y: cy + 1 }, // bottom-left
  ];

  const isOccupied = (pt: GridPoint): boolean => {
    if (pt.x < 0 || pt.x >= BOARD_COLS || pt.y >= BOARD_ROWS) {
      return true;
    }
    if (pt.y < 0) {
      return false;
    }
    return board[pt.y][pt.x] !== null;
  };

  const occupied = corners.map(isOccupied);
  const occupiedCount = occupied.filter(Boolean).length;
  if (occupiedCount < 3) {
    return { isTSpin: false, isMini: false };
  }

  const frontCornerIndices: Record<RotationIndex, [number, number]> = {
    0: [0, 1],
    1: [1, 2],
    2: [2, 3],
    3: [3, 0],
  };
  const [f1, f2] = frontCornerIndices[piece.rotation];
  const bothFrontOccupied = occupied[f1] && occupied[f2];
  const isMini = !bothFrontOccupied && piece.lastKickIndex < 4;

  return { isTSpin: true, isMini };
}

export function lockPieceToBoard(board: Board, piece: ActivePiece): { board: Board; overflowed: boolean } {
  const next = cloneBoard(board);
  let overflowed = false;
  for (const cell of getPieceCells(piece)) {
    if (cell.y < 0) {
      overflowed = true;
      continue;
    }
    if (cell.y >= 0 && cell.y < BOARD_ROWS && cell.x >= 0 && cell.x < BOARD_COLS) {
      next[cell.y][cell.x] = piece.type;
    }
  }
  return { board: next, overflowed };
}

export function findFullRows(board: Board): number[] {
  const rows: number[] = [];
  for (let y = 0; y < BOARD_ROWS; y++) {
    if (board[y].every((cell) => cell !== null)) {
      rows.push(y);
    }
  }
  return rows;
}

export function removeRows(board: Board, rowsToRemove: number[]): Board {
  if (rowsToRemove.length === 0) {
    return cloneBoard(board);
  }
  const removeSet = new Set(rowsToRemove);
  const remaining = board.filter((_, idx) => !removeSet.has(idx)).map((row) => row.slice());
  while (remaining.length < BOARD_ROWS) {
    remaining.unshift(Array<TetrominoType | null>(BOARD_COLS).fill(null));
  }
  return remaining;
}

export function calculateLevel(startLevel: number, totalLines: number): number {
  return Math.max(startLevel, startLevel + Math.floor(totalLines / 10));
}

export function getGravityInterval(level: number): number {
  const idx = Math.max(0, Math.min(GRAVITY_INTERVALS_MS.length - 1, level - 1));
  return GRAVITY_INTERVALS_MS[idx];
}

export function calculateClearPoints(params: {
  linesCleared: number;
  level: number;
  isTSpin: boolean;
  isTSpinMini: boolean;
  prevBackToBack: boolean;
  prevCombo: number;
}): {
  points: number;
  nextCombo: number;
  nextBackToBack: boolean;
  isBackToBackBonus: boolean;
  label: string;
} {
  const { linesCleared, level, isTSpin, isTSpinMini, prevBackToBack, prevCombo } = params;

  if (linesCleared === 0) {
    const miniPoints = isTSpin ? (isTSpinMini ? 100 * level : 400 * level) : 0;
    return {
      points: miniPoints,
      nextCombo: -1,
      nextBackToBack: prevBackToBack,
      isBackToBackBonus: false,
      label: isTSpin ? (isTSpinMini ? 'T-SPIN 迷你' : 'T-SPIN') : '',
    };
  }

  let base = 0;
  let label = '';

  if (isTSpin) {
    if (isTSpinMini && linesCleared === 1) {
      base = 200;
      label = 'T-SPIN 單消';
    } else if (linesCleared === 1) {
      base = 800;
      label = 'T-SPIN 單消';
    } else if (linesCleared === 2) {
      base = 1200;
      label = 'T-SPIN 雙消';
    } else {
      base = 1600;
      label = 'T-SPIN 三消';
    }
  } else {
    if (linesCleared === 1) {
      base = 100;
      label = '單行消除';
    } else if (linesCleared === 2) {
      base = 300;
      label = '雙行消除';
    } else if (linesCleared === 3) {
      base = 500;
      label = '三行消除';
    } else {
      base = 800;
      label = '四行消除！';
    }
  }

  const isDifficult = linesCleared === 4 || isTSpin;
  const isBackToBackBonus = isDifficult && prevBackToBack;
  const difficultyMultiplier = isBackToBackBonus ? 1.5 : 1;
  const nextBackToBack = isDifficult;

  const nextCombo = prevCombo + 1;
  const comboBonus = nextCombo > 0 ? 50 * nextCombo * level : 0;
  const points = Math.round(base * level * difficultyMultiplier) + comboBonus;

  if (isBackToBackBonus) {
    label = `連續 ${label}`;
  }

  return {
    points,
    nextCombo,
    nextBackToBack,
    isBackToBackBonus,
    label,
  };
}

export function isStackInDanger(board: Board): boolean {
  for (let y = 0; y < 4; y++) {
    if (board[y].some((cell) => cell !== null)) {
      return true;
    }
  }
  return false;
}

export function createInitialState(
  options: {
    startLevel?: number;
    bestScore?: number;
    phase?: GamePhase;
    rng?: RngFn;
  } = {},
): GameState {
  const startLevel = Math.max(1, options.startLevel ?? 1);
  const bestScore = options.bestScore ?? 0;
  const phase = options.phase ?? 'title';
  const rng = options.rng ?? Math.random;

  const filled = refillQueue([], [], rng);
  const activeType = filled.queue[0];
  const remainingQueue = filled.queue.slice(1);
  const refilled = refillQueue(remainingQueue, filled.bag, rng);

  return {
    phase,
    board: createEmptyBoard(),
    active: phase === 'playing' ? createSpawnPiece(activeType) : null,
    holdType: null,
    canHold: true,
    bag: refilled.bag,
    queue: phase === 'playing' ? refilled.queue : [activeType, ...refilled.queue].slice(0, PREVIEW_QUEUE_SIZE + 1),
    score: 0,
    bestScore,
    lines: 0,
    level: startLevel,
    startLevel,
    combo: -1,
    backToBack: false,
    piecesPlaced: 0,
    tetrisCount: 0,
    maxCombo: 0,
    lastClear: null,
    isNewBest: false,
  };
}

export function spawnNextFromQueue(state: GameState, rng: RngFn = Math.random): GameState {
  const ensured = refillQueue(state.queue, state.bag, rng);
  const nextType = ensured.queue[0];
  const remainingQueue = ensured.queue.slice(1);
  const afterRefill = refillQueue(remainingQueue, ensured.bag, rng);
  const nextPiece = createSpawnPiece(nextType);

  if (!canPlacePiece(state.board, nextPiece)) {
    return {
      ...state,
      phase: 'gameover',
      active: null,
      queue: afterRefill.queue,
      bag: afterRefill.bag,
      isNewBest: state.isNewBest || state.score > state.bestScore,
      bestScore: Math.max(state.bestScore, state.score),
    };
  }

  return {
    ...state,
    active: nextPiece,
    queue: afterRefill.queue,
    bag: afterRefill.bag,
    canHold: true,
  };
}

export function holdCurrentPiece(state: GameState, rng: RngFn = Math.random): GameState {
  if (state.phase !== 'playing' || !state.active || !state.canHold) {
    return state;
  }

  const currentType = state.active.type;
  if (state.holdType === null) {
    const next = spawnNextFromQueue(
      {
        ...state,
        holdType: currentType,
      },
      rng,
    );
    return {
      ...next,
      canHold: false,
    };
  }

  const swappedPiece = createSpawnPiece(state.holdType);
  if (!canPlacePiece(state.board, swappedPiece)) {
    return {
      ...state,
      phase: 'gameover',
      active: null,
      holdType: currentType,
      canHold: false,
    };
  }

  return {
    ...state,
    active: swappedPiece,
    holdType: currentType,
    canHold: false,
  };
}

export interface LockResolution {
  state: GameState;
  fullRows: number[];
  clearInfo: LineClearInfo | null;
  lockedCells: GridPoint[];
}

export function resolvePieceLock(state: GameState, bonusDropPoints = 0): LockResolution {
  if (!state.active) {
    return { state, fullRows: [], clearInfo: null, lockedCells: [] };
  }

  const lockedCells = getPieceCells(state.active);
  const tSpin = detectTSpin(state.board, state.active);
  const { board: boardAfterLock, overflowed } = lockPieceToBoard(state.board, state.active);

  const fullRows = findFullRows(boardAfterLock);
  const scoring = calculateClearPoints({
    linesCleared: fullRows.length,
    level: state.level,
    isTSpin: tSpin.isTSpin,
    isTSpinMini: tSpin.isMini,
    prevBackToBack: state.backToBack,
    prevCombo: state.combo,
  });

  const nextScore = state.score + bonusDropPoints + scoring.points;
  const nextBest = Math.max(state.bestScore, nextScore);
  const isNewBest = nextScore > state.bestScore && nextScore > 0 ? true : state.isNewBest;
  const nextLines = state.lines + fullRows.length;
  const nextLevel = calculateLevel(state.startLevel, nextLines);
  const nextMaxCombo = scoring.nextCombo > 0 ? Math.max(state.maxCombo, scoring.nextCombo) : state.maxCombo;

  const clearInfo: LineClearInfo | null =
    fullRows.length > 0 || tSpin.isTSpin
      ? {
          rows: fullRows,
          count: fullRows.length,
          isTSpin: tSpin.isTSpin,
          isTSpinMini: tSpin.isMini,
          isBackToBack: scoring.isBackToBackBonus,
          combo: scoring.nextCombo,
          points: scoring.points,
          label: scoring.label,
        }
      : null;

  if (overflowed && fullRows.length === 0) {
    return {
      state: {
        ...state,
        board: boardAfterLock,
        active: null,
        phase: 'gameover',
        score: nextScore,
        bestScore: nextBest,
        isNewBest,
        lines: nextLines,
        level: nextLevel,
        piecesPlaced: state.piecesPlaced + 1,
        lastClear: clearInfo,
      },
      fullRows: [],
      clearInfo,
      lockedCells,
    };
  }

  return {
    state: {
      ...state,
      board: boardAfterLock,
      active: null,
      score: nextScore,
      bestScore: nextBest,
      isNewBest,
      lines: nextLines,
      level: nextLevel,
      combo: scoring.nextCombo,
      backToBack: scoring.nextBackToBack,
      piecesPlaced: state.piecesPlaced + 1,
      tetrisCount: state.tetrisCount + (fullRows.length === 4 ? 1 : 0),
      maxCombo: nextMaxCombo,
      lastClear: clearInfo,
    },
    fullRows,
    clearInfo,
    lockedCells,
  };
}

export function applySoftDrop(state: GameState): { state: GameState; moved: boolean } {
  if (state.phase !== 'playing' || !state.active) {
    return { state, moved: false };
  }
  const moved = tryMove(state.board, state.active, 0, 1);
  if (!moved) {
    return { state, moved: false };
  }
  const nextScore = state.score + 1;
  return {
    state: {
      ...state,
      active: moved,
      score: nextScore,
      bestScore: Math.max(state.bestScore, nextScore),
      isNewBest: nextScore > state.bestScore ? true : state.isNewBest,
    },
    moved: true,
  };
}

export function prepareHardDrop(state: GameState): {
  state: GameState;
  distance: number;
  droppedPiece: ActivePiece | null;
} {
  if (state.phase !== 'playing' || !state.active) {
    return { state, distance: 0, droppedPiece: null };
  }
  const ghostY = getGhostY(state.board, state.active);
  const distance = Math.max(0, ghostY - state.active.y);
  const droppedPiece: ActivePiece = {
    ...state.active,
    y: ghostY,
    lastMoveWasRotate: distance > 0 ? false : state.active.lastMoveWasRotate,
  };
  return {
    state: {
      ...state,
      active: droppedPiece,
    },
    distance,
    droppedPiece,
  };
}
