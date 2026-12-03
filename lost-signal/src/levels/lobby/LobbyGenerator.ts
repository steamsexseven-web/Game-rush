import { Random } from '../../core/Random';
import { bfs, Cell, type Fixture, type ItemSpawn, type Layout, type Room, type RoomKind } from '../../world/Layout';
import { validateLayout } from '../../world/LevelValidator';

/**
 * LEVEL 01 — THE LOBBY generator.
 * Handcrafted room archetypes are attached to each other through corridors and doorways ("growing building"),
 * then loops are cut so the plan is not a tree, then the exit is placed on a valid wall far from spawn.
 * Nothing is placed as random cubes: every space is an archetype with its own proportions and rules.
 */
const W = 60, H = 60;
interface Archetype { kind: RoomKind; w: [number, number]; h: [number, number]; weight: number; }
const ARCH: Archetype[] = [
  { kind: 'office', w: [6, 9], h: [6, 9], weight: 5 },
  { kind: 'hall', w: [11, 15], h: [11, 15], weight: 2 },
  { kind: 'partition', w: [9, 12], h: [8, 11], weight: 2 },
  { kind: 'atrium', w: [8, 10], h: [8, 10], weight: 1 },
  { kind: 'closet', w: [3, 4], h: [3, 4], weight: 2 },
  { kind: 'dark', w: [6, 8], h: [5, 8], weight: 1 },
];

export function generateLobby(seed: number): Layout {
  for (let attempt = 0; attempt < 60; attempt++) {
    const l = tryGenerate((seed + attempt * 7919) >>> 0);
    l.attempts = attempt + 1;
    if (validateLayout(l).ok) return l;
  }
  throw new Error('Lobby generator failed to produce a valid layout for seed ' + seed);
}

function pickArch(r: Random): Archetype {
  const tot = ARCH.reduce((s, a) => s + a.weight, 0); let v = r.next() * tot;
  for (const a of ARCH) { v -= a.weight; if (v <= 0) return a; }
  return ARCH[0];
}

function tryGenerate(seed: number): Layout {
  const r = new Random(seed);
  const cells = new Uint8Array(W * H);
  const roomOf = new Int16Array(W * H).fill(-1);
  const rooms: Room[] = [];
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
    // interior architecture per archetype
    if (kind === 'hall') { // structural pillars on a 4-cell rhythm (reference: repeated architecture)
      for (let yy = y + 3; yy < y + h - 2; yy += 4) for (let xx = x + 3; xx < x + w - 2; xx += 4) set(xx, yy, Cell.Wall);
    } else if (kind === 'partition') { // half-height feeling: wall stubs with gaps, like old office partitions
      const vertical = r.chance(0.5);
      const span = vertical ? w : h, len = vertical ? h : w;
      for (let k = 3; k < span - 2; k += 3) for (let t = 0; t < len - 3; t++) {
        if (t % 5 === 4) continue; // gaps keep the room traversable
        const px = vertical ? x + k : x + 1 + t, py = vertical ? y + 1 + t : y + k;
        set(px, py, Cell.Wall);
      }
    } else if (kind === 'atrium') { // square hole of wall in the middle: a walk-around ring room
      for (let yy = y + 3; yy < y + h - 3; yy++) for (let xx = x + 3; xx < x + w - 3; xx++) set(xx, yy, Cell.Wall);
    }
    return room;
  };
  const corridor = (x0: number, y0: number, dx: number, dy: number, len: number, width: number) => {
    const id = rooms.length;
    const cx = dx !== 0 ? (dx > 0 ? x0 : x0 - len + 1) : x0, cy = dy !== 0 ? (dy > 0 ? y0 : y0 - len + 1) : y0;
    const cw = dx !== 0 ? len : width, ch = dy !== 0 ? len : width;
    rooms.push({ id, x: cx, y: cy, w: cw, h: ch, kind: 'corridor', dark: false });
    for (let yy = cy; yy < cy + ch; yy++) for (let xx = cx; xx < cx + cw; xx++) set(xx, yy, Cell.Floor, id);
  };

  const sw = r.int(7, 9), sh = r.int(7, 9);
  carveRoom((W >> 1) - (sw >> 1), (H >> 1) - (sh >> 1), sw, sh, 'office');
  const target = r.int(16, 22);
  for (let it = 0; it < 900 && rooms.filter((q) => q.kind !== 'corridor').length < target; it++) {
    const parents = rooms.filter((q) => q.kind !== 'corridor' && q.kind !== 'closet' && q.kind !== 'secret');
    const p = r.pick(parents);
    const side = r.int(0, 3); const dx = [1, -1, 0, 0][side], dy = [0, 0, 1, -1][side];
    const a = pickArch(r);
    const nw = r.int(a.w[0], a.w[1]), nh = r.int(a.h[0], a.h[1]);
    const len = r.chance(0.25) ? 1 : r.int(2, 8);
    const width = a.kind === 'closet' || r.chance(0.2) ? 1 : r.chance(0.7) ? 2 : 3;
    // corridor start on the parent wall, avoiding pillars/edges
    let sx: number, sy: number;
    if (dx !== 0) { sx = dx > 0 ? p.x + p.w : p.x - 1; sy = r.int(p.y + 1, p.y + p.h - 1 - width); }
    else { sy = dy > 0 ? p.y + p.h : p.y - 1; sx = r.int(p.x + 1, p.x + p.w - 1 - width); }
    if (get(sx - dx, sy - dy) !== Cell.Floor) continue;
    // new room placed past the corridor end, offset sideways randomly
    const ex = sx + dx * len, ey = sy + dy * len;
    let rx: number, ry: number;
    if (dx !== 0) { rx = dx > 0 ? ex : ex - nw + 1; ry = sy - r.int(0, Math.max(0, nh - width)); }
    else { ry = dy > 0 ? ey : ey - nh + 1; rx = sx - r.int(0, Math.max(0, nw - width)); }
    const cx = dx !== 0 ? (dx > 0 ? sx : sx - len + 1) : sx, cy = dy !== 0 ? (dy > 0 ? sy : sy - len + 1) : sy;
    const cw = dx !== 0 ? len : width, ch = dy !== 0 ? len : width;
    if (!free(rx, ry, nw, nh, 1)) continue;
    // corridor must only touch the parent at its start (sides stay solid)
    if (!corridorFree(cells, cx, cy, cw, ch, dx, dy)) continue;
    corridor(sx, sy, dx, dy, len, width);
    carveRoom(rx, ry, nw, nh, a.kind);
  }

  // Loops: punch doorways through thin walls between different rooms (prevents a pure tree; gives escape routes).
  const cand: [number, number, boolean][] = [];
  for (let y = 2; y < H - 2; y++) for (let x = 2; x < W - 2; x++) {
    if (cells[y * W + x] !== Cell.Wall) continue;
    const a = roomOf[y * W + x - 1], b = roomOf[y * W + x + 1];
    if (a >= 0 && b >= 0 && a !== b && get(x - 1, y) === Cell.Floor && get(x + 1, y) === Cell.Floor) cand.push([x, y, true]);
    const c = roomOf[(y - 1) * W + x], d = roomOf[(y + 1) * W + x];
    if (c >= 0 && d >= 0 && c !== d && get(x, y - 1) === Cell.Floor && get(x, y + 1) === Cell.Floor) cand.push([x, y, false]);
  }
  r.shuffle(cand);
  const loops = Math.min(cand.length, r.int(4, 8));
  for (let i = 0; i < loops; i++) {
    const [x, y, horiz] = cand[i];
    set(x, y, Cell.Floor);
    if (r.chance(0.5)) { // two-wide opening if the neighbour also qualifies
      const nx = horiz ? x : x + 1, ny = horiz ? y + 1 : y;
      const ok = horiz ? get(nx - 1, ny) === Cell.Floor && get(nx + 1, ny) === Cell.Floor : get(nx, ny - 1) === Cell.Floor && get(nx, ny + 1) === Cell.Floor;
      if (ok && get(nx, ny) === Cell.Wall) set(nx, ny, Cell.Floor);
    }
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
    corridor(sx, sy, dx, dy, len, 1);
    const sr = carveRoom(rx, ry, 3, 3, 'secret');
    items.push({ x: sr.x + 1, y: sr.y + 1, type: 'fragment' });
    break;
  }

  // spawn: centre of the first room, facing its longest axis
  const s0 = rooms[0];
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

  // Lights: ceiling fixtures on a 3-cell rhythm inside rooms; corridors get a line.
  const fixtures: Fixture[] = [];
  let zone = 0;
  for (const rm of rooms) {
    zone++;
    const step = rm.kind === 'hall' ? 4 : 3;
    const offX = Math.max(1, Math.floor((rm.w % step) / 2) + 1), offY = Math.max(1, Math.floor((rm.h % step) / 2) + 1);
    for (let y = rm.y + (rm.h <= 2 ? 0 : offY); y < rm.y + rm.h; y += step) for (let x = rm.x + (rm.w <= 2 ? 0 : offX); x < rm.x + rm.w; x += step) {
      if (cells[y * W + x] !== Cell.Floor) continue;
      let state: Fixture['state'] = 'on';
      if (rm.dark) state = r.chance(0.2) ? 'flicker' : 'off';
      else if (r.chance(0.07)) state = 'flicker'; else if (r.chance(0.05)) state = 'off';
      fixtures.push({ x, y, state, zone });
    }
  }

  // Items: almond water and glass bottles (throwable distraction) on room floors
  const roomCells = (pred: (rm: Room) => boolean) => {
    const out: [number, number][] = [];
    for (const rm of rooms) if (pred(rm)) for (let y = rm.y + 1; y < rm.y + rm.h - 1; y++) for (let x = rm.x + 1; x < rm.x + rm.w - 1; x++)
      if (cells[y * W + x] === Cell.Floor && dist[y * W + x] >= 0) out.push([x, y]);
    return r.shuffle(out);
  };
  const pool = roomCells((rm) => rm.kind !== 'corridor' && rm.kind !== 'secret' && rm.id !== 0);
  const nA = r.int(2, 3), nB = r.int(3, 5);
  for (let i = 0; i < nA + nB && i < pool.length; i++) items.push({ x: pool[i][0], y: pool[i][1], type: i < nA ? 'almond' : 'bottle' });
  // one guaranteed bottle near spawn so the core trick (distract the Listener) can be learned
  const nearSpawn = roomCells((rm) => rm.id === 0)[0];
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

  return { seed, w: W, h: H, cells, rooms, roomOf, fixtures, items, spawn, exit, enemySpawn: enemy, patrol, attempts: 1 };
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
