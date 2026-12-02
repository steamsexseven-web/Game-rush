import { JUMP_VELOCITY, GRAVITY, SLIDE_TIME, LANE_CHANGE_TIME, REACTION_TIME, makeRng, type Rng } from '../core/constants';

/**
 * Cell codes per lane:
 *  '.' empty | 'J' jump obstacle | 'S' slide obstacle | 'B' blocker (change lane)
 *  'R' ramp + parked bus/truck (run up and over) | 'M' oncoming vehicle (blocker that meets you here)
 *  'P' parked vehicle (blocker, walkable roof)
 */
export type Cell = '.' | 'J' | 'S' | 'B' | 'R' | 'M' | 'P';
export interface Row { d: number; lanes: [Cell, Cell, Cell]; tag?: string }

const PASSABLE: Record<Cell, boolean> = { '.': true, J: true, S: true, R: true, B: false, M: false, P: false };
const AIRTIME = (2 * JUMP_VELOCITY) / GRAVITY;

/** How many lane switches the player can make between two rows `gap` metres apart at `speed`. */
export function laneShifts(gap: number, speed: number): number {
  const t = gap / speed - 0.18; // time budget after clearing the previous row
  if (t < LANE_CHANGE_TIME) return 0;
  return Math.min(2, Math.floor(t / (LANE_CHANGE_TIME + 0.12)));
}

/** Minimum spacing so a human can react to a row after passing the previous one. */
export const minGap = (speed: number) => Math.max(9, speed * REACTION_TIME + 3);

function actionTime(c: Cell): number { return c === 'J' ? AIRTIME : c === 'S' ? SLIDE_TIME : c === 'R' ? 0.9 : 0; }

/**
 * Fairness validator. `from` = set of lanes the player can legally be in before `row`.
 * Returns the reachable lane set after the row, or null if ANY lane in `from` has no way through
 * (a dead end is never generated, so the player is never trapped).
 */
export function stepReachable(from: Set<number>, prev: Row | null, row: Row, speed: number): Set<number> | null {
  if (!row.lanes.some((c) => PASSABLE[c])) return null;
  const gap = prev ? row.d - prev.d : 999;
  if (prev && gap < minGap(speed) * 0.85) return null;
  const shifts = laneShifts(gap, speed);
  const next = new Set<number>();
  for (const l of from) {
    let ok = false;
    for (let l2 = 0; l2 < 3; l2++) {
      if (!PASSABLE[row.lanes[l2]] || Math.abs(l2 - l) > shifts) continue;
      // can't start a new jump/slide in the same lane before the previous action finishes
      if (prev && l2 === l && actionTime(prev.lanes[l]) > 0 && actionTime(row.lanes[l2]) > 0 && gap / speed < actionTime(prev.lanes[l]) + 0.25) continue;
      // switching through a lane that is blocked at the moment of the previous row is impossible
      if (prev && Math.abs(l2 - l) === 2 && !PASSABLE[prev.lanes[1]] && gap / speed < 0.6) continue;
      next.add(l2); ok = true;
    }
    if (!ok) return null;
  }
  return next.size ? next : null;
}

export function validate(rows: Row[], speed: number, start: Set<number> = new Set([0, 1, 2])): boolean {
  let cur: Set<number> | null = start; let prev: Row | null = null;
  for (const r of rows) { cur = stepReachable(cur!, prev, r, speed); if (!cur) return false; prev = r; }
  return true;
}

type Pattern = (rng: Rng, diff: number) => Omit<Row, 'd'>[] & { gaps?: number[] };
const L = (a: Cell, b: Cell, c: Cell, tag?: string): Omit<Row, 'd'> => ({ lanes: [a, b, c], tag });

/** Hand-authored set pieces (readable, fair, varied). */
const SET_PIECES: { name: string; min: number; rows: Omit<Row, 'd'>[]; gap: number }[] = [
  { name: 'gate', min: 0, gap: 1, rows: [L('B', '.', 'B'), L('.', 'J', '.')] },
  { name: 'slalom', min: 0.1, gap: 1, rows: [L('B', '.', '.'), L('.', '.', 'B'), L('B', '.', '.')] },
  { name: 'busRamp', min: 0.15, gap: 1.6, rows: [L('R', '.', 'P'), L('.', 'J', '.')] },
  { name: 'duck', min: 0.2, gap: 1, rows: [L('S', 'S', 'B'), L('J', 'B', 'J')] },
  { name: 'traffic', min: 0.3, gap: 1.2, rows: [L('M', '.', 'P'), L('.', 'M', '.')] },
  { name: 'mixed', min: 0.4, gap: 1, rows: [L('J', 'S', 'B'), L('B', 'J', 'S'), L('S', 'B', 'J')] },
  { name: 'convoy', min: 0.5, gap: 1.7, rows: [L('P', 'R', 'P'), L('.', 'P', '.')] },
  { name: 'rush', min: 0.6, gap: 0.9, rows: [L('M', 'J', 'M'), L('S', 'B', 'S')] },
];

export class TrackGenerator {
  private rng: Rng;
  private reach = new Set([0, 1, 2]);
  private last: Row | null = null;
  cursor: number;
  rejected = 0;
  constructor(seed: number, startDistance = 60) { this.rng = makeRng(seed); this.cursor = startDistance; }

  /** Generates rows up to `until` metres (distance along the track), validating each one. */
  generate(until: number, distanceNow: number, speed: number): Row[] {
    const out: Row[] = [];
    while (this.cursor < until) {
      const diff = Math.min(1, distanceNow / 4000 + this.cursor / 9000);
      const gapBase = minGap(speed) * (1.35 - diff * 0.35);
      let rows: Row[] | null = null;
      for (let attempt = 0; attempt < 8 && !rows; attempt++) {
        const cand = this.candidate(diff, gapBase);
        if (this.tryCommit(cand, speed)) rows = cand; else this.rejected++;
      }
      if (!rows) { // safe fallback: a breather row
        const r: Row = { d: this.cursor + gapBase, lanes: ['.', '.', '.'], tag: 'breather' };
        this.tryCommit([r], speed); rows = [r];
      }
      out.push(...rows);
      this.cursor = rows[rows.length - 1].d + gapBase * this.rng.range(0.9, 1.4);
    }
    return out;
  }

  private tryCommit(rows: Row[], speed: number): boolean {
    let cur: Set<number> | null = this.reach; let prev = this.last;
    for (const r of rows) { cur = stepReachable(cur!, prev, r, speed); if (!cur) return false; prev = r; }
    this.reach = cur!; this.last = prev; return true;
  }

  private candidate(diff: number, gap: number): Row[] {
    const r = this.rng;
    if (r.chance(0.3 + diff * 0.2)) {
      const opts = SET_PIECES.filter((p) => p.min <= diff);
      const p = r.pick(opts);
      const mirror = r.chance(0.5);
      return p.rows.map((row, i) => ({ d: this.cursor + i * gap * p.gap, tag: p.name, lanes: (mirror ? [...row.lanes].reverse() : [...row.lanes]) as [Cell, Cell, Cell] }));
    }
    const count = diff < 0.15 ? 1 : r.chance(0.35 + diff * 0.4) ? 2 : 1;
    const lanes: Cell[] = ['.', '.', '.'];
    const pool: Cell[] = diff < 0.1 ? ['J', 'B', 'S'] : ['J', 'J', 'S', 'B', 'B', 'P', 'M', 'R'];
    for (let i = 0; i < count; i++) lanes[r.int(0, 2)] = r.pick(pool);
    return [{ d: this.cursor, lanes: lanes as [Cell, Cell, Cell] }];
  }
}
