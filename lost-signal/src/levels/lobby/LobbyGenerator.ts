import { Random } from '../../core/Random';
import { bfs, Cell, type Doorway, type Fixture, type ItemSpawn, type Layout, type Room, type RoomKind } from '../../world/Layout';
import { validateLayout } from '../../world/LevelValidator';

/**
 * LEVEL 01 — THE LOBBY generator.
 * Handcrafted room archetypes are attached to each other through corridors and doorways ("growing building"),
 * then loops are cut so the plan is not a tree, then the exit is placed on a valid wall far from spawn.
 * Nothing is placed as random cubes: every space is an archetype with its own proportions and rules.
 */
const W = 64, H = 64, MARGIN = 7; // solid margin around the building: room for the exit vestibule and the secret alcove
interface Archetype { kind: RoomKind; w: [number, number]; h: [number, number]; weight: number; }
const ARCH: Archetype[] = [
  { kind: 'office', w: [6, 9], h: [6, 9], weight: 5 },
  { kind: 'hall', w: [11, 15], h: [11, 15], weight: 2 },
  { kind: 'partition', w: [9, 12], h: [8, 11], weight: 2 },
  { kind: 'atrium', w: [8, 10], h: [8, 10], weight: 1 },
  { kind: 'closet', w: [3, 4], h: [3, 4], weight: 2 },
  { kind: 'dark', w: [6, 8], h: [5, 8], weight: 1 },
];
void ARCH;

export type PlanStyle = 'lobby' | 'habitation';
export function generateLobby(seed: number, style: PlanStyle = 'lobby'): Layout {
  for (let attempt = 0; attempt < 60; attempt++) {
    const l = tryGenerate((seed + attempt * 7919) >>> 0, style);
    l.attempts = attempt + 1;
    if (validateLayout(l).ok) return l;
  }
  throw new Error('Lobby generator failed to produce a valid layout for seed ' + seed);
}

/**
 * Office floor plan: a building footprint crossed by long 2-3 cell corridors (the long views of photo #03),
 * blocks between corridors subdivided into offices / storage / meeting rooms that share thin partition walls,
 * every room reached through framed doorways, big blocks kept as pillared halls or cubicle floors.
 */
function tryGenerate(seed: number, style: PlanStyle = 'lobby'): Layout {
  const HAB = style === 'habitation';
  const r = new Random(seed);
  const cells = new Uint8Array(W * H);
  const roomOf = new Int16Array(W * H).fill(-1);
  const rooms: Room[] = [];
  const doorways: Doorway[] = [];
  const set = (x: number, y: number, v: Cell, room = -1) => { cells[y * W + x] = v; if (room >= 0) roomOf[y * W + x] = room; };
  const get = (x: number, y: number) => (x < 0 || y < 0 || x >= W || y >= H ? -1 : cells[y * W + x]);
  const free = (x: number, y: number, w: number, h: number, m = 1) => {
    if (x - m < 1 || y - m < 1 || x + w + m > W - 1 || y + h + m > H - 1) return false;
    for (let yy = y - m; yy < y + h + m; yy++) for (let xx = x - m; xx < x + w + m; xx++) if (cells[yy * W + xx] !== Cell.Wall) return false;
    return true;
  };
  const carveRoom = (x: number, y: number, w: number, h: number, kind: RoomKind): Room => {
    const room: Room = { id: rooms.length, x, y, w, h, kind, dark: kind === 'dark' || kind === 'secret' };
    rooms.push(room);
    for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) set(xx, yy, Cell.Floor, room.id);
    if (kind === 'hall') { // structural columns on a 3-4 cell rhythm
      const st = HAB ? 4 : w >= 12 ? 4 : 3;
      for (let yy = y + 2; yy < y + h - 2; yy += st) for (let xx = x + 2; xx < x + w - 2; xx += st) set(xx, yy, Cell.Wall);
    } else if (kind === 'partition') { // cubicle field: short wall stubs in rows with aisles
      for (let yy = y + 2; yy < y + h - 2; yy += 3) for (let xx = x + 1; xx < x + w - 1; xx++) if ((xx - x) % 4 !== 0) set(xx, yy, Cell.Wall);
    } else if (kind === 'atrium') {
      for (let yy = y + 3; yy < y + h - 3; yy++) for (let xx = x + 3; xx < x + w - 3; xx++) set(xx, yy, Cell.Wall);
    }
    return room;
  };
  const corridor = (cx: number, cy: number, cw: number, ch: number) => {
    const id = rooms.length;
    rooms.push({ id, x: cx, y: cy, w: cw, h: ch, kind: 'corridor', dark: false });
    for (let yy = cy; yy < cy + ch; yy++) for (let xx = cx; xx < cx + cw; xx++) set(xx, yy, Cell.Floor, id);
    return id;
  };

  // 1) corridor grid with irregular spacing; inner footprint = [MARGIN+1, W-MARGIN-2]
  const lo = MARGIN + 1, hi = W - MARGIN - 2;
  const lines = (): [number, number][] => { // [start, width]
    const out: [number, number][] = []; let p = lo + r.int(5, 9);
    while (p + 3 < hi - 4) { const wd = HAB ? (r.chance(0.5) ? 4 : 3) : r.chance(0.3) ? 3 : 2; out.push([p, wd]); p += wd + 1 + (HAB ? r.int(9, 15) : r.int(5, 11)); }
    return out;
  };
  const vx = lines(), hy = lines();
  const corrIds: number[] = [];
  // partial corridors: some lines stop short, so the plan is not a perfect grid
  for (const [x, wd] of vx) { const y0 = r.chance(0.25) ? hy[0][0] : lo, y1 = r.chance(0.25) ? hy[hy.length - 1][0] + hy[hy.length - 1][1] - 1 : hi; corrIds.push(corridor(x, y0, wd, y1 - y0 + 1)); }
  for (const [y, wd] of hy) { const x0 = r.chance(0.25) ? vx[0][0] : lo, x1 = r.chance(0.25) ? vx[vx.length - 1][0] + vx[vx.length - 1][1] - 1 : hi; corrIds.push(corridor(x0, y, x1 - x0 + 1, wd)); }

  // 2) blocks = maximal wall rectangles between corridors; subdivide with 1-cell partition walls (BSP)
  const xb = [lo - 1, ...vx.flatMap(([x, w]) => [x, x + w - 1]), hi + 1];
  const yb = [lo - 1, ...hy.flatMap(([y, w]) => [y, y + w - 1]), hi + 1];
  const leaves: [number, number, number, number][] = [];
  const split = (x: number, y: number, w: number, h: number, depth: number) => {
    const big = w > 9 || h > 9;
    if (w < 3 || h < 3) return;
    if (!big && (depth > 0 && (r.chance(0.3) || w * h < 24))) { leaves.push([x, y, w, h]); return; }
    const vert = w > h ? true : h > w ? false : r.chance(0.5);
    const len = vert ? w : h; if (len < 7) { leaves.push([x, y, w, h]); return; }
    const c = r.int(3, len - 4); // partition at offset c; both sides >= 3
    if (vert) { split(x, y, c, h, depth + 1); split(x + c + 1, y, w - c - 1, h, depth + 1); }
    else { split(x, y, w, c, depth + 1); split(x, y + c + 1, w, h - c - 1, depth + 1); }
  };
  for (let i = 0; i + 1 < xb.length; i += 2) for (let j = 0; j + 1 < yb.length; j += 2) {
    const x0 = xb[i] + 2, x1 = xb[i + 1] - 2, y0 = yb[j] + 2, y1 = yb[j + 1] - 2; // leave a 1-cell wall to the corridor
    let bx = x0, by = y0, bw = x1 - x0 + 1, bh = y1 - y0 + 1;
    // corridors that stop short leave floor inside a block: shrink to solid area
    const solid = (ax: number, ay: number, aw: number, ah: number) => { for (let yy = ay - 1; yy <= ay + ah; yy++) for (let xx = ax - 1; xx <= ax + aw; xx++) if (get(xx, yy) !== Cell.Wall) return false; return true; };
    if (bw < 3 || bh < 3) continue;
    let ok = solid(bx, by, bw, bh);
    for (let t = 0; t < 8 && !ok; t++) { if (bw > bh) { bw--; if (t % 2) bx++; } else { bh--; if (t % 2) by++; } ok = bw >= 3 && bh >= 3 && solid(bx, by, bw, bh); }
    if (!ok) continue;
    const roll = r.next();
    if (bw >= (HAB ? 7 : 9) && bh >= (HAB ? 7 : 9) && roll < (HAB ? 0.8 : 0.3)) leaves.push([bx, by, bw, bh, ] as [number, number, number, number]), (leaves[leaves.length - 1] as unknown as { k: string }).k = 'hall';
    else if (!HAB && bw >= 9 && bh >= 7 && roll < 0.45) leaves.push([bx, by, bw, bh]), (leaves[leaves.length - 1] as unknown as { k: string }).k = 'partition';
    else split(bx, by, bw, bh, 0);
  }
  for (const lf of leaves) {
    const [x, y, w, h] = lf; const k = (lf as unknown as { k?: string }).k;
    const kind: RoomKind = k === 'hall' ? 'hall' : k === 'partition' ? 'partition' : w * h <= 12 ? 'closet' : w >= 8 && h >= 8 && r.chance(0.2) ? 'atrium' : r.chance(0.1) ? 'dark' : 'office';
    carveRoom(x, y, w, h, kind);
  }

  // 3) doorways: rooms reach corridors (or already-reached neighbours) through framed openings in 1-cell walls
  const reached = new Uint8Array(rooms.length); for (const c of corrIds) reached[c] = 1;
  const isReachedFloor = (x: number, y: number) => { const c = get(x, y); if (c !== Cell.Floor) return false; const rid = roomOf[y * W + x]; return rid >= 0 && reached[rid] === 1; };
  const doorCands = (rm: Room, pred: (x: number, y: number) => boolean) => {
    const out: [number, number, boolean, number, number][] = [];
    for (let x = rm.x + 1; x < rm.x + rm.w - 1; x++) {
      if (get(x, rm.y) === Cell.Floor && get(x, rm.y - 1) === Cell.Wall && pred(x, rm.y - 2) && get(x - 1, rm.y - 1) === Cell.Wall && get(x + 1, rm.y - 1) === Cell.Wall) out.push([x, rm.y - 1, false, x, rm.y - 2]);
      const yb2 = rm.y + rm.h; if (get(x, yb2 - 1) === Cell.Floor && get(x, yb2) === Cell.Wall && pred(x, yb2 + 1) && get(x - 1, yb2) === Cell.Wall && get(x + 1, yb2) === Cell.Wall) out.push([x, yb2, false, x, yb2 + 1]);
    }
    for (let y = rm.y + 1; y < rm.y + rm.h - 1; y++) {
      if (get(rm.x, y) === Cell.Floor && get(rm.x - 1, y) === Cell.Wall && pred(rm.x - 2, y) && get(rm.x - 1, y - 1) === Cell.Wall && get(rm.x - 1, y + 1) === Cell.Wall) out.push([rm.x - 1, y, true, rm.x - 2, y]);
      const xr = rm.x + rm.w; if (get(xr - 1, y) === Cell.Floor && get(xr, y) === Cell.Wall && pred(xr + 1, y) && get(xr, y - 1) === Cell.Wall && get(xr, y + 1) === Cell.Wall) out.push([xr, y, true, xr + 1, y]);
    }
    return out;
  };
  const open = (d: [number, number, boolean, number, number], rid: number) => {
    set(d[0], d[1], Cell.Floor, rid); doorways.push({ x: d[0], y: d[1], vert: d[2] });
  };
  for (let pass = 0; pass < 12; pass++) {
    let changed = false;
    for (const rm of rooms) {
      if (reached[rm.id]) continue;
      const c = doorCands(rm, isReachedFloor); if (!c.length) continue;
      open(r.pick(c), rm.id); reached[rm.id] = 1; changed = true;
      // halls and cubicle floors get a second, wider entrance
      if ((rm.kind === 'hall' || rm.kind === 'partition') && c.length > 3) open(r.pick(c), rm.id);
    }
    if (!changed) break;
  }
  // loops: extra doorways between neighbouring rooms so the Listener can be avoided
  const extra = r.int(6, 11);
  for (let i = 0, t = 0; i < extra && t < 200; t++) {
    const rm = r.pick(rooms); if (rm.kind === 'corridor') continue;
    const c = doorCands(rm, (x, y) => get(x, y) === Cell.Floor && roomOf[y * W + x] !== rm.id);
    if (c.length) { open(r.pick(c), rm.id); i++; }
  }

  // Secret: a dark 3x3 alcove reached by a one-cell squeeze from some room wall.
  const items: ItemSpawn[] = [];
  for (let t = 0; t < 200; t++) {
    const p = r.pick(rooms.filter((q) => q.kind === 'office' || q.kind === 'hall' || q.kind === 'dark'));
    const side = r.int(0, 3); const dx = [1, -1, 0, 0][side], dy = [0, 0, 1, -1][side];
    const sx = dx > 0 ? p.x + p.w : dx < 0 ? p.x - 1 : r.int(p.x + 1, p.x + p.w - 2);
    const sy = dy > 0 ? p.y + p.h : dy < 0 ? p.y - 1 : r.int(p.y + 1, p.y + p.h - 2);
    if (get(sx - dx, sy - dy) !== Cell.Floor) continue;
    const len = 3;
    const rx = dx > 0 ? sx + len : dx < 0 ? sx - len - 2 : sx - 1, ry = dy > 0 ? sy + len : dy < 0 ? sy - len - 2 : sy - 1;
    const cx = dx < 0 ? sx - len + 1 : sx, cy = dy < 0 ? sy - len + 1 : sy;
    if (!free(rx, ry, 3, 3, 1) || !corridorFree(cells, cx, cy, dx ? len : 1, dy ? len : 1, dx, dy)) continue;
    corridor(cx, cy, dx ? len : 1, dy ? len : 1);
    const sr = carveRoom(rx, ry, 3, 3, 'secret');
    items.push({ x: sr.x + 1, y: sr.y + 1, type: 'fragment' });
    break;
  }

  // spawn: centre of the first room, facing its longest axis
  const offices = rooms.filter((q) => q.kind === 'office' && q.w >= 4 && q.h >= 4);
  const s0 = offices.length ? r.pick(offices) : rooms.find((q) => q.kind !== 'corridor' && q.kind !== 'secret') ?? rooms[0];
  const spawnRoom = s0.id;
  const spawn = { x: s0.x + (s0.w >> 1), y: s0.y + (s0.h >> 1), dx: 0, dy: -1 };
  const dist = bfs({ w: W, h: H, cells }, spawn.x, spawn.y);
  let maxD = 0; for (let i = 0; i < dist.length; i++) if (dist[i] > maxD) maxD = dist[i];

  // Exit: valid wall slots on far rooms with 3 solid cells behind them (room for the lit vestibule).
  const exits: { x: number; y: number; dx: number; dy: number; d: number }[] = [];
  for (const rm of rooms) {
    if (rm.kind === 'corridor' || rm.kind === 'secret' || rm.kind === 'closet') continue;
    for (let side = 0; side < 4; side++) {
      const dx = [1, -1, 0, 0][side], dy = [0, 0, 1, -1][side];
      const n = dx !== 0 ? rm.h : rm.w;
      for (let k = 1; k < n - 1; k++) {
        const fx = dx > 0 ? rm.x + rm.w - 1 : dx < 0 ? rm.x : rm.x + k;
        const fy = dy > 0 ? rm.y + rm.h - 1 : dy < 0 ? rm.y : rm.y + k;
        if (get(fx, fy) !== Cell.Floor) continue;
        const d = dist[fy * W + fx]; if (d < maxD * 0.6) continue;
        let ok = true;
        for (let depth = 1; depth <= 4 && ok; depth++) for (let lat = -1; lat <= 1 && ok; lat++) {
          const x = fx + dx * depth + (dy !== 0 ? lat : 0), y = fy + dy * depth + (dx !== 0 ? lat : 0);
          if (x < 2 || y < 2 || x > W - 3 || y > H - 3 || get(x, y) !== Cell.Wall) ok = false;
        }
        // the door needs a flat wall face: neighbours along the wall must also be wall
        if (ok && get(fx + dx + dy, fy + dy + dx) === Cell.Wall && get(fx + dx - dy, fy + dy - dx) === Cell.Wall) exits.push({ x: fx + dx, y: fy + dy, dx, dy, d });
      }
    }
  }
  const exitPick = exits.length ? r.pick(exits) : { x: 1, y: 1, dx: 1, dy: 0, d: 0 };
  const exit = { x: exitPick.x, y: exitPick.y, dx: exitPick.dx, dy: exitPick.dy };
  if (exits.length) {
    set(exit.x, exit.y, Cell.Door);
    for (let depth = 1; depth <= 2; depth++) set(exit.x + exit.dx * depth, exit.y + exit.dy * depth, Cell.Vestibule);
  }

  const exitRoom = exits.length ? roomOf[(exit.y - exit.dy) * W + (exit.x - exit.dx)] : -1;
  // Lights: ceiling fixtures on a 3-cell rhythm inside rooms; corridors get a line.
  const fixtures: Fixture[] = [];
  const used = new Set<number>();
  let zone = 0;
  for (const rm of rooms) {
    zone++;
    if (rm.id === exitRoom) continue; // photo B: no ceiling fixtures; lit only by the door and one wall lamp
    const pickState = (): Fixture['state'] => rm.dark ? (r.chance(0.2) ? 'flicker' : 'off') : r.chance(0.07) ? 'flicker' : r.chance(0.04) ? 'off' : 'on';
    if (rm.kind === 'corridor') { // one line down the middle, long side along the corridor (photo #03)
      const alongX = rm.w > rm.h, wd = alongX ? rm.h : rm.w, len = alongX ? rm.w : rm.h;
      const lane = wd === 2 ? 0 : (wd >> 1), off = wd === 2 ? 1.0 : 0.5;
      for (let t = 1; t < len - 1; t += 3) {
        const x = alongX ? rm.x + t : rm.x + lane, y = alongX ? rm.y + lane : rm.y + t;
        const k = y * W + x; if (used.has(k) || used.has(k + 1) || used.has(k - 1) || used.has(k + W) || used.has(k - W)) continue;
        if (cells[k] !== Cell.Floor) continue; used.add(k);
        fixtures.push({ x, y, state: pickState(), zone, ox: alongX ? 0.5 : off, oy: alongX ? off : 0.5, rot: alongX });
      }
      continue;
    }
    const step = rm.kind === 'hall' ? 4 : 3;
    const offX = Math.max(1, Math.floor((rm.w % step) / 2) + 1), offY = Math.max(1, Math.floor((rm.h % step) / 2) + 1);
    for (let y = rm.y + (rm.h <= 3 ? rm.h >> 1 : offY); y < rm.y + rm.h; y += step) for (let x = rm.x + (rm.w <= 3 ? rm.w >> 1 : offX); x < rm.x + rm.w; x += step) {
      const k = y * W + x; if (cells[k] !== Cell.Floor || used.has(k)) continue; used.add(k);
      fixtures.push({ x, y, state: pickState(), zone });
    }
  }

  // Items: almond water and glass bottles (throwable distraction) on room floors
  const roomCells = (pred: (rm: Room) => boolean) => {
    const out: [number, number][] = [];
    for (const rm of rooms) if (pred(rm)) for (let y = rm.y + 1; y < rm.y + rm.h - 1; y++) for (let x = rm.x + 1; x < rm.x + rm.w - 1; x++)
      if (cells[y * W + x] === Cell.Floor && dist[y * W + x] >= 0) out.push([x, y]);
    return r.shuffle(out);
  };
  const pool = roomCells((rm) => rm.kind !== 'corridor' && rm.kind !== 'secret' && rm.id !== spawnRoom);
  const nA = r.int(2, 3), nB = r.int(3, 5);
  for (let i = 0; i < nA + nB && i < pool.length; i++) items.push({ x: pool[i][0], y: pool[i][1], type: i < nA ? 'almond' : 'bottle' });
  // one guaranteed bottle near spawn so the core trick (distract the Listener) can be learned
  const nearSpawn = roomCells((rm) => rm.id === spawnRoom)[0];
  if (nearSpawn) items.push({ x: nearSpawn[0], y: nearSpawn[1], type: 'bottle' });

  // Enemy: far from spawn, but within reach of the exit so the door event matters
  const de = exits.length ? bfs({ w: W, h: H, cells }, exit.x - exit.dx, exit.y - exit.dy) : dist;
  let enemy = { x: spawn.x, y: spawn.y }, best = -1e9;
  for (let i = 0; i < cells.length; i++) {
    if (cells[i] !== Cell.Floor || dist[i] < 0) continue;
    const s = Math.min(dist[i], 40) - Math.abs(de[i] - 16) * 0.8 + r.next() * 4;
    if (dist[i] >= 18 && s > best) { best = s; enemy = { x: i % W, y: (i / W) | 0 }; }
  }
  const patrol = rooms.filter((rm) => rm.kind !== 'corridor' && rm.kind !== 'secret').map((rm) => {
    for (let t = 0; t < 20; t++) { const x = r.int(rm.x, rm.x + rm.w - 1), y = r.int(rm.y, rm.y + rm.h - 1); if (cells[y * W + x] === Cell.Floor) return { x, y }; }
    return { x: rm.x, y: rm.y };
  }).filter((p) => cells[p.y * W + p.x] === Cell.Floor);

  return { seed, w: W, h: H, cells, rooms, roomOf, fixtures, items, spawn, exit, enemySpawn: enemy, patrol, attempts: 1, exitRoom, doorways };
}

function corridorFree(cells: Uint8Array, x: number, y: number, w: number, h: number, dx: number, dy: number): boolean {
  // the corridor body plus a 1-cell side margin must be solid (start cell sits in the parent's wall)
  for (let yy = y - (dx !== 0 ? 1 : 0); yy < y + h + (dx !== 0 ? 1 : 0); yy++)
    for (let xx = x - (dy !== 0 ? 1 : 0); xx < x + w + (dy !== 0 ? 1 : 0); xx++) {
      if (xx < 1 || yy < 1 || xx >= W - 1 || yy >= H - 1) return false;
      if (cells[yy * W + xx] !== Cell.Wall) return false;
    }
  return true;
}
