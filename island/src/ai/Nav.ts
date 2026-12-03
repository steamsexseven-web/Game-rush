// Grid navigation (4 m cells) with A*. Structures are "breakable" high-cost cells so raiders prefer gaps/gates but will smash walls.
import { HeightField, HALF, WORLD_SIZE } from '../world/IslandData';
export const NAV_CELL = 4; const N = WORLD_SIZE / NAV_CELL;
export class NavGrid {
  cost = new Float32Array(N * N);
  constructor(hf: HeightField) {
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const x = -HALF + (i + 0.5) * NAV_CELL, z = -HALF + (j + 0.5) * NAV_CELL; const h = hf.at(x, z), s = hf.slope(x, z);
      this.cost[j * N + i] = h < -0.8 ? Infinity : s > 1.3 ? Infinity : 1 + s * 3 + (h < 0.3 ? 3 : 0);
    }
  }
  cellOf(x: number, z: number) { return [Math.floor((x + HALF) / NAV_CELL), Math.floor((z + HALF) / NAV_CELL)] as const; }
  center(i: number, j: number) { return [-HALF + (i + 0.5) * NAV_CELL, -HALF + (j + 0.5) * NAV_CELL] as const; }
  /** A* returning world waypoints. extraCost(x,z) lets callers add dynamic costs (structures). */
  find(sx: number, sz: number, tx: number, tz: number, extraCost?: (x: number, z: number) => number, maxIter = 12000): [number, number][] | null {
    const [si, sj] = this.cellOf(sx, sz), [ti, tj] = this.cellOf(tx, tz); const start = sj * N + si, goal = tj * N + ti;
    const g = new Map<number, number>(), came = new Map<number, number>(); const open: [number, number][] = []; // [f, idx] binary heap
    const push = (f: number, k: number) => { open.push([f, k]); let c = open.length - 1; while (c > 0) { const p = (c - 1) >> 1; if (open[p][0] <= open[c][0]) break; [open[p], open[c]] = [open[c], open[p]]; c = p; } };
    const pop = () => { const top = open[0]; const last = open.pop()!; if (open.length) { open[0] = last; let c = 0; for (;;) { const l = c * 2 + 1, r = l + 1; let m = c; if (l < open.length && open[l][0] < open[m][0]) m = l; if (r < open.length && open[r][0] < open[m][0]) m = r; if (m === c) break; [open[m], open[c]] = [open[c], open[m]]; c = m; } } return top; };
    const hfn = (k: number) => { const i = k % N, j = (k / N) | 0; return Math.hypot(i - ti, j - tj) * 1.05; };
    g.set(start, 0); push(hfn(start), start); let it = 0; let best = start, bestH = hfn(start);
    while (open.length && it++ < maxIter) {
      const [, k] = pop(); if (k === goal) { best = k; break; }
      const i = k % N, j = (k / N) | 0; const gk = g.get(k)!;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue; const ni = i + di, nj = j + dj; if (ni < 0 || nj < 0 || ni >= N || nj >= N) continue;
        const nk = nj * N + ni; let c = this.cost[nk]; if (!isFinite(c)) continue;
        if (extraCost) { const [x, z] = this.center(ni, nj); c += extraCost(x, z); }
        const ng = gk + c * (di && dj ? 1.414 : 1); if (ng < (g.get(nk) ?? Infinity)) { g.set(nk, ng); came.set(nk, k); const h = hfn(nk); push(ng + h, nk); if (h < bestH) { bestH = h; best = nk; } }
      }
    }
    const path: [number, number][] = []; let k: number | undefined = best; while (k !== undefined && k !== start) { path.push(this.center(k % N, (k / N) | 0) as [number, number]); k = came.get(k); }
    path.reverse(); if (path.length) path[path.length - 1] = best === goal ? [tx, tz] : path[path.length - 1]; return path.length ? path : null;
  }
}
