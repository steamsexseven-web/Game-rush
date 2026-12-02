/**
 * Санаторий «Рассвет». 1 cell = 3 m. Legend:
 *  # wall | . corridor | h hall | w ward | c canteen | p procedures | s showers | o office | b basement
 *  D door | L locked door (key card) | G exit gate (needs power)
 * Items/spawns are listed separately so the layout stays readable.
 */
export const CELL = 3;
export const WALL_H = 3.2;
export const RAW_MAP = [
  '##############################',
  '#wwww#wwww#wwww#wwww#ooooooo##',
  '#wwww#wwww#wwww#wwww#ooooooo##',
  '#wwww#wwww#wwww#wwww#ooooooo##',
  '###D####D####D####D######D####',
  '#...........................##',
  '#...........................##',
  '####D#####D#######D#####D#..##',
  '#hhhhhhhh#ccccccc#pppp#ss#..##',
  '#hhhhhhhh#ccccccc#pppp#ss#..##',
  '#hhhhhhhhDccccccc#pppp#ss#..##',
  '#hhhhhhhh#ccccccc#pppp#ss#..##',
  '####G#####################L###',
  '#####################bbbbbbb##',
  '#####################bbbbbbb##',
  '#####################bbbbbbb##',
  '##############################',
];
export type Zone = 'corridor' | 'hall' | 'ward' | 'canteen' | 'procedures' | 'showers' | 'office' | 'basement';
export const ZONE_OF: Record<string, Zone> = { '.': 'corridor', h: 'hall', w: 'ward', c: 'canteen', p: 'procedures', s: 'showers', o: 'office', b: 'basement' };
export const ZONE_NAMES: Record<Zone, string> = { corridor: 'Коридор', hall: 'Холл', ward: 'Палата', canteen: 'Столовая', procedures: 'Процедурная', showers: 'Душевая', office: 'Кабинет главврача', basement: 'Котельная' };

export type ItemKind = 'fuse' | 'keycard' | 'battery' | 'note' | 'panel' | 'locker';
export interface ItemSpawn { kind: ItemKind; x: number; y: number; id: string; note?: number }
/** Hand-placed items (cell coords). */
export const ITEMS: ItemSpawn[] = [
  { kind: 'fuse', x: 13, y: 2, id: 'fuse1' },
  { kind: 'fuse', x: 24, y: 9, id: 'fuse2' },
  { kind: 'fuse', x: 15, y: 11, id: 'fuse3' },
  { kind: 'keycard', x: 26, y: 1, id: 'keycard' },
  { kind: 'panel', x: 27, y: 15, id: 'panel' },
  { kind: 'battery', x: 2, y: 2, id: 'bat1' },
  { kind: 'battery', x: 20, y: 9, id: 'bat2' },
  { kind: 'battery', x: 9, y: 2, id: 'bat3' },
  { kind: 'battery', x: 22, y: 14, id: 'bat4' },
  { kind: 'note', x: 7, y: 9, id: 'n0', note: 0 },
  { kind: 'note', x: 4, y: 1, id: 'n1', note: 1 },
  { kind: 'note', x: 11, y: 3, id: 'n2', note: 2 },
  { kind: 'note', x: 12, y: 8, id: 'n3', note: 3 },
  { kind: 'note', x: 19, y: 10, id: 'n4', note: 4 },
  { kind: 'note', x: 22, y: 2, id: 'n5', note: 5 },
  { kind: 'note', x: 23, y: 11, id: 'n6', note: 6 },
  { kind: 'note', x: 25, y: 13, id: 'n7', note: 7 },
  { kind: 'locker', x: 6, y: 5, id: 'lk1' },
  { kind: 'locker', x: 21, y: 6, id: 'lk2' },
  { kind: 'locker', x: 14, y: 1, id: 'lk3' },
  { kind: 'locker', x: 16, y: 8, id: 'lk4' },
  { kind: 'locker', x: 27, y: 10, id: 'lk5' },
  { kind: 'locker', x: 21, y: 15, id: 'lk6' },
  { kind: 'locker', x: 1, y: 11, id: 'lk7' },
];
export const PLAYER_START = { x: 3, y: 10, yaw: Math.PI }; // facing +z? see Level for axis mapping
export const MONSTER_START = { x: 26, y: 6 };
export const PATROL: [number, number][] = [[26, 6], [14, 5], [2, 6], [3, 2], [13, 2], [24, 2], [26, 10], [20, 9], [12, 10], [5, 9], [26, 14], [22, 14]];

export class GameMap {
  readonly w: number; readonly h: number;
  readonly cells: string[][];
  constructor(raw: string[] = RAW_MAP) {
    this.h = raw.length; this.w = raw[0].length;
    this.cells = raw.map((r) => r.split(''));
  }
  at(x: number, y: number): string { return x < 0 || y < 0 || x >= this.w || y >= this.h ? '#' : this.cells[y][x]; }
  isWall(x: number, y: number) { return this.at(x, y) === '#'; }
  isDoor(x: number, y: number) { const c = this.at(x, y); return c === 'D' || c === 'L' || c === 'G'; }
  zone(x: number, y: number): Zone {
    const c = this.at(x, y);
    if (ZONE_OF[c]) return ZONE_OF[c];
    // doors take the zone of a neighbouring floor cell
    for (const [dx, dy] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) { const z = ZONE_OF[this.at(x + dx, y + dy)]; if (z && z !== 'corridor') return z; }
    return 'corridor';
  }
  /** Door axis: 'x' means the opening is crossed along X (walls above & below). */
  doorAxis(x: number, y: number): 'x' | 'z' { return this.isWall(x, y - 1) && this.isWall(x, y + 1) ? 'x' : 'z'; }
  /** World position of a cell centre. Map x -> world x, map y -> world z. */
  static world(x: number, y: number) { return { x: (x + 0.5) * CELL, z: (y + 0.5) * CELL }; }
  static cellOf(wx: number, wz: number) { return { x: Math.floor(wx / CELL), y: Math.floor(wz / CELL) }; }

  /** A* over the grid. `blocked(x,y)` lets callers treat locked doors as walls. */
  path(sx: number, sy: number, tx: number, ty: number, blocked: (x: number, y: number) => boolean = (x, y) => this.isWall(x, y)): [number, number][] | null {
    if (blocked(tx, ty)) return null;
    const key = (x: number, y: number) => y * this.w + x;
    const open: { x: number; y: number; f: number; g: number }[] = [{ x: sx, y: sy, f: 0, g: 0 }];
    const came = new Map<number, number>(); const gs = new Map<number, number>([[key(sx, sy), 0]]);
    const hfn = (x: number, y: number) => Math.abs(x - tx) + Math.abs(y - ty);
    let guard = 0;
    while (open.length && guard++ < 5000) {
      let bi = 0; for (let i = 1; i < open.length; i++) if (open[i].f < open[bi].f) bi = i;
      const cur = open.splice(bi, 1)[0];
      if (cur.x === tx && cur.y === ty) {
        const out: [number, number][] = [[tx, ty]]; let k = key(tx, ty);
        while (came.has(k)) { k = came.get(k)!; out.push([k % this.w, Math.floor(k / this.w)]); }
        return out.reverse();
      }
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = cur.x + dx, ny = cur.y + dy;
        if (blocked(nx, ny)) continue;
        const ng = cur.g + 1, nk = key(nx, ny);
        if (ng < (gs.get(nk) ?? Infinity)) { gs.set(nk, ng); came.set(nk, key(cur.x, cur.y)); open.push({ x: nx, y: ny, g: ng, f: ng + hfn(nx, ny) }); }
      }
    }
    return null;
  }

  /** Grid line of sight in world units (DDA). `opaque` lets closed doors block sight. */
  lineOfSight(ax: number, az: number, bx: number, bz: number, opaque: (x: number, y: number) => boolean = (x, y) => this.isWall(x, y)): boolean {
    const dist = Math.hypot(bx - ax, bz - az);
    const steps = Math.ceil(dist / (CELL * 0.2));
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const c = GameMap.cellOf(ax + (bx - ax) * t, az + (bz - az) * t);
      if (opaque(c.x, c.y)) return false;
    }
    return true;
  }
  floorCells(): [number, number][] { const out: [number, number][] = []; for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) if (!this.isWall(x, y)) out.push([x, y]); return out; }
}
