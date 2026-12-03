import { CELL } from '../core/GameConfig';
/** Cell types of the logical level grid. The 3D scene, collision and AI navigation are all derived from this one source. */
export const enum Cell { Wall = 0, Floor = 1, Vestibule = 2, Door = 3 }
export type RoomKind = 'office' | 'hall' | 'partition' | 'closet' | 'dark' | 'corridor' | 'atrium' | 'secret';
export interface Room { id: number; x: number; y: number; w: number; h: number; kind: RoomKind; dark: boolean; }
/** ox/oy: position inside the cell (0..1, default 0.5; 1.0 = on the boundary, used to centre lamps in 2-wide corridors). rot: long side along X. */
export interface Fixture { x: number; y: number; state: 'on' | 'flicker' | 'off'; zone: number; ox?: number; oy?: number; rot?: boolean; }
/** A framed doorway cut through a 1-cell wall. vert = the wall runs along Z (you walk through it along X). */
export interface Doorway { x: number; y: number; vert: boolean; }
export const fxw = (f: Fixture) => (f.x + (f.ox ?? 0.5)) * CELL;
export const fzw = (f: Fixture) => (f.y + (f.oy ?? 0.5)) * CELL;
export interface ItemSpawn { x: number; y: number; type: 'almond' | 'bottle' | 'fragment'; }
export interface Exit { x: number; y: number; dx: number; dy: number; }
export interface Layout {
  seed: number; w: number; h: number; cells: Uint8Array; rooms: Room[]; roomOf: Int16Array;
  fixtures: Fixture[]; items: ItemSpawn[]; spawn: { x: number; y: number; dx: number; dy: number };
  exit: Exit; enemySpawn: { x: number; y: number }; patrol: { x: number; y: number }[]; attempts: number;
  /** room that holds the exit door: rendered in the photo-B style (damask, dark ceiling) */
  exitRoom: number;
  /** framed doorways (lintel + white casing) */
  doorways: Doorway[];
}
export function idx(l: { w: number }, x: number, y: number) { return y * l.w + x; }
export function cellAt(l: Layout, x: number, y: number): Cell {
  if (x < 0 || y < 0 || x >= l.w || y >= l.h) return Cell.Wall;
  return l.cells[y * l.w + x] as Cell;
}
export function walkable(c: Cell) { return c !== Cell.Wall; }

/** Breadth-first distances (4-neighbour) from a cell over walkable cells. -1 = unreachable. */
export function bfs(l: Pick<Layout, 'w' | 'h' | 'cells'>, sx: number, sy: number): Int32Array {
  const d = new Int32Array(l.w * l.h).fill(-1);
  const q = new Int32Array(l.w * l.h); let qh = 0, qt = 0;
  const s = sy * l.w + sx; if (l.cells[s] === Cell.Wall) return d;
  d[s] = 0; q[qt++] = s;
  while (qh < qt) {
    const c = q[qh++]; const x = c % l.w, y = (c / l.w) | 0;
    const n = [c - 1, c + 1, c - l.w, c + l.w];
    const ok = [x > 0, x < l.w - 1, y > 0, y < l.h - 1];
    for (let i = 0; i < 4; i++) if (ok[i] && d[n[i]] < 0 && l.cells[n[i]] !== Cell.Wall) { d[n[i]] = d[c] + 1; q[qt++] = n[i]; }
  }
  return d;
}
