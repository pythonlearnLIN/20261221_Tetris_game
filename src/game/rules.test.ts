import test from 'node:test';
import assert from 'node:assert/strict';
import { BOARD_COLS, BOARD_ROWS, TETROMINO_TYPES } from './constants';
import {
  applySoftDrop,
  calculateClearPoints,
  calculateLevel,
  canPlacePiece,
  createBag,
  createEmptyBoard,
  createInitialState,
  createSpawnPiece,
  detectTSpin,
  findFullRows,
  getGhostY,
  getGravityInterval,
  getPieceCells,
  holdCurrentPiece,
  prepareHardDrop,
  removeRows,
  resolvePieceLock,
  spawnNextFromQueue,
  tryMove,
  tryRotate,
} from './rules';

function seededRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

test('createBag returns all 7 unique tetrominoes', () => {
  const bag = createBag(seededRng(42));
  assert.equal(bag.length, 7);
  assert.deepEqual([...bag].sort(), [...TETROMINO_TYPES].sort());
});

test('board dimensions and spawn placement are valid', () => {
  const board = createEmptyBoard();
  assert.equal(board.length, BOARD_ROWS);
  assert.equal(board[0].length, BOARD_COLS);
  for (const type of TETROMINO_TYPES) {
    const piece = createSpawnPiece(type);
    assert.equal(canPlacePiece(board, piece), true, `Expected ${type} to spawn validly`);
  }
});

test('tryMove blocks horizontal wall and floor collisions', () => {
  const board = createEmptyBoard();
  const oPiece = createSpawnPiece('O');
  // Move left until hitting the wall
  let cur = oPiece;
  for (let i = 0; i < 10; i++) {
    const next = tryMove(board, cur, -1, 0);
    if (!next) break;
    cur = next;
  }
  const minX = Math.min(...getPieceCells(cur).map((c) => c.x));
  assert.equal(minX, 0);
  assert.equal(tryMove(board, cur, -1, 0), null);

  // Ghost Y lands flush at bottom row
  const ghostY = getGhostY(board, cur);
  const landed = { ...cur, y: ghostY };
  const maxY = Math.max(...getPieceCells(landed).map((c) => c.y));
  assert.equal(maxY, BOARD_ROWS - 1);
  assert.equal(tryMove(board, landed, 0, 1), null);
});

test('SRS rotation kicks away from left wall for I and T pieces', () => {
  const board = createEmptyBoard();
  const iVert = { ...createSpawnPiece('I'), rotation: 1 as const, x: -2, y: 5 };
  assert.equal(canPlacePiece(board, iVert), true);
  const rotated = tryRotate(board, iVert, 1);
  assert.ok(rotated !== null, 'I piece should wall-kick off left edge');
  assert.equal(rotated.rotation, 2);
  assert.equal(canPlacePiece(board, rotated), true);

  const tVert = { ...createSpawnPiece('T'), rotation: 1 as const, x: -1, y: 5 };
  assert.equal(canPlacePiece(board, tVert), true);
  const tRot = tryRotate(board, tVert, 1);
  assert.ok(tRot !== null, 'T piece should wall-kick off left edge');
  assert.equal(tRot.rotation, 2);
});

test('findFullRows and removeRows clear completed lines and preserve order', () => {
  const board = createEmptyBoard();
  for (let x = 0; x < BOARD_COLS; x++) {
    board[BOARD_ROWS - 1][x] = 'I';
    board[BOARD_ROWS - 3][x] = 'T';
  }
  board[BOARD_ROWS - 2][4] = 'L';

  const full = findFullRows(board);
  assert.deepEqual(full, [BOARD_ROWS - 3, BOARD_ROWS - 1]);

  const cleared = removeRows(board, full);
  assert.equal(cleared.length, BOARD_ROWS);
  assert.equal(cleared[BOARD_ROWS - 1][4], 'L');
  assert.equal(cleared[BOARD_ROWS - 1][0], null);
  assert.equal(cleared[0].every((c) => c === null), true);
});

test('scoring supports Tetris, back-to-back, combos, and level scaling', () => {
  const tetrisL1 = calculateClearPoints({
    linesCleared: 4,
    level: 1,
    isTSpin: false,
    isTSpinMini: false,
    prevBackToBack: false,
    prevCombo: -1,
  });
  assert.equal(tetrisL1.points, 800);
  assert.equal(tetrisL1.nextBackToBack, true);
  assert.equal(tetrisL1.nextCombo, 0);

  const b2bTetrisL2 = calculateClearPoints({
    linesCleared: 4,
    level: 2,
    isTSpin: false,
    isTSpinMini: false,
    prevBackToBack: true,
    prevCombo: 0,
  });
  // 800 * 2 * 1.5 + 50 * 1 * 2 = 2500
  assert.equal(b2bTetrisL2.points, 2500);
  assert.equal(b2bTetrisL2.isBackToBackBonus, true);
  assert.equal(b2bTetrisL2.nextCombo, 1);
});

test('detectTSpin identifies T-Spin when 3+ corners are occupied after rotation', () => {
  const board = createEmptyBoard();
  // Surround T piece center at (cx=4, cy=18)
  board[17][3] = 'J'; // top-left
  board[17][5] = 'L'; // top-right
  board[19][3] = 'S'; // bottom-left
  const tPiece = {
    type: 'T' as const,
    x: 3,
    y: 17,
    rotation: 2 as const,
    lastMoveWasRotate: true,
    lastKickIndex: 0,
  };
  const result = detectTSpin(board, tPiece);
  assert.equal(result.isTSpin, true);
});

test('holdCurrentPiece swaps once per turn and prevents double hold', () => {
  let state = createInitialState({ phase: 'playing', rng: seededRng(7) });
  const firstType = state.active!.type;
  const secondType = state.queue[0];

  state = holdCurrentPiece(state, seededRng(8));
  assert.equal(state.holdType, firstType);
  assert.equal(state.active!.type, secondType);
  assert.equal(state.canHold, false);

  // Second hold before lock should be ignored
  const before = state;
  const after = holdCurrentPiece(state, seededRng(9));
  assert.equal(after, before);
});

test('hard drop awards 2 points per row dropped and locks cleanly', () => {
  const state = createInitialState({ phase: 'playing', rng: seededRng(99) });
  const startY = state.active!.y;
  const { state: droppedState, distance } = prepareHardDrop(state);
  assert.ok(distance > 10);
  assert.equal(droppedState.active!.y, startY + distance);

  const resolution = resolvePieceLock(droppedState, distance * 2);
  assert.equal(resolution.state.score, distance * 2);
  assert.equal(resolution.state.piecesPlaced, 1);
  assert.equal(resolution.state.active, null);
});

test('soft drop awards 1 point per row moved', () => {
  const state = createInitialState({ phase: 'playing', rng: seededRng(11) });
  const { state: next, moved } = applySoftDrop(state);
  assert.equal(moved, true);
  assert.equal(next.score, 1);
  assert.equal(next.active!.y, state.active!.y + 1);
});

test('level progression and gravity interval accelerate monotonically', () => {
  assert.equal(calculateLevel(1, 0), 1);
  assert.equal(calculateLevel(1, 9), 1);
  assert.equal(calculateLevel(1, 10), 2);
  assert.equal(calculateLevel(5, 25), 7);
  assert.ok(getGravityInterval(1) > getGravityInterval(5));
  assert.ok(getGravityInterval(5) > getGravityInterval(10));
});

test('spawnNextFromQueue triggers gameover when spawn area is blocked', () => {
  const state = createInitialState({ phase: 'playing', bestScore: 100, rng: seededRng(123) });
  state.score = 210;
  state.bestScore = 210;
  state.isNewBest = true;
  state.board[1][4] = 'Z';
  state.board[1][5] = 'Z';
  state.board[0][4] = 'Z';
  state.board[0][5] = 'Z';
  const next = spawnNextFromQueue({ ...state, active: null }, seededRng(123));
  assert.equal(next.phase, 'gameover');
  assert.equal(next.active, null);
  assert.equal(next.isNewBest, true);
  assert.equal(next.bestScore, 210);
});
