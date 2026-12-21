export type TetrominoType = 'I' | 'O' | 'T' | 'S' | 'Z' | 'J' | 'L';

export type RotationIndex = 0 | 1 | 2 | 3;

export type GamePhase = 'title' | 'playing' | 'paused' | 'gameover';

export type CellValue = TetrominoType | null;

export type Board = CellValue[][];

export interface GridPoint {
  x: number;
  y: number;
}

export interface ActivePiece {
  type: TetrominoType;
  x: number;
  y: number;
  rotation: RotationIndex;
  lastMoveWasRotate: boolean;
  lastKickIndex: number;
}

export interface LineClearInfo {
  rows: number[];
  count: number;
  isTSpin: boolean;
  isTSpinMini: boolean;
  isBackToBack: boolean;
  combo: number;
  points: number;
  label: string;
}

export interface GameState {
  phase: GamePhase;
  board: Board;
  active: ActivePiece | null;
  holdType: TetrominoType | null;
  canHold: boolean;
  bag: TetrominoType[];
  queue: TetrominoType[];
  score: number;
  bestScore: number;
  lines: number;
  level: number;
  startLevel: number;
  combo: number;
  backToBack: boolean;
  piecesPlaced: number;
  tetrisCount: number;
  maxCombo: number;
  lastClear: LineClearInfo | null;
  isNewBest: boolean;
}

export interface HudSnapshot {
  phase: GamePhase;
  score: number;
  bestScore: number;
  lines: number;
  level: number;
  startLevel: number;
  combo: number;
  backToBack: boolean;
  holdType: TetrominoType | null;
  canHold: boolean;
  queue: TetrominoType[];
  piecesPlaced: number;
  tetrisCount: number;
  maxCombo: number;
  isNewBest: boolean;
  muted: boolean;
  danger: boolean;
}

export interface PiecePalette {
  base: string;
  light: string;
  dark: string;
  edge: string;
  ghost: string;
  glow: string;
}
