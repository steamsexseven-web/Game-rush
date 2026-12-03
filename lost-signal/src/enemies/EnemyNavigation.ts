import { Cell, type Layout } from '../world/Layout';
/** A* on the level grid (8-dir, no corner cutting) + line-of-sight path smoothing. */
export class GridNav {
  private g: Float32Array; private f: Float32Array; private from: Int32Array; private stamp: Int32Array; private closed: Int32Array; private run = 1;
  constructor(private l: Layout, private passable: (c: Cell) => boolean = (c) => c === Cell.Floor || c === Cell.Door || c === Cell.Vestibule) {
    const n = l.w * l.h; this.g = new Float32Array(n); this.f = new Float32Array(n); this.from = new Int32Array(n); this.stamp = new Int32Array(n); this.closed = new Int32Array(n);
  }
  ok(x: number, y: number): boolean { return x >= 0 && y >= 0 && x < this.l.w && y < this.l.h && this.passable(this.l.cells[y * this.l.w + x] as Cell); }
  find(sx: number, sy: number, tx: number, ty: number, maxIter = 6000): { x: number; y: number }[] | null {
    const { w } = this.l; if (!this.ok(sx, sy) || !this.ok(tx, ty)) return null;
    const run = ++this.run; const open: number[] = [];
    const s = sy * w + sx, t = ty * w + tx;
    const h = (i: number) => { const dx = Math.abs((i % w) - tx), dy = Math.abs(((i / w) | 0) - ty); return Math.max(dx, dy) + 0.414 * Math.min(dx, dy); };
    this.g[s] = 0; this.f[s] = h(s); this.stamp[s] = run; this.from[s] = -1; open.push(s);
    let iter = 0;
    while (open.length && iter++ < maxIter) {
      let bi = 0; for (let i = 1; i < open.length; i++) if (this.f[open[i]] < this.f[open[bi]]) bi = i;
      const c = open[bi]; open[bi] = open[open.length - 1]; open.pop();
      if (c === t) break;
      this.closed[c] = run;
      const cx = c % w, cy = (c / w) | 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue; const nx = cx + dx, ny = cy + dy;
        if (!this.ok(nx, ny)) continue;
        if (dx && dy && (!this.ok(cx + dx, cy) || !this.ok(cx, cy + dy))) continue;
        const n = ny * w + nx; if (this.closed[n] === run) continue;
        const ng = this.g[c] + (dx && dy ? 1.414 : 1);
        if (this.stamp[n] !== run || ng < this.g[n]) {
          if (this.stamp[n] !== run) open.push(n);
          this.stamp[n] = run; this.g[n] = ng; this.f[n] = ng + h(n); this.from[n] = c;
        }
      }
    }
    if (this.stamp[t] !== run) return null;
    const out: { x: number; y: number }[] = []; let c = t;
    while (c >= 0) { out.push({ x: c % w, y: (c / w) | 0 }); c = this.from[c]; }
    out.reverse(); return this.smooth(out);
  }
  /** Grid line walk: true if a body of half-width ~0.3 cells can move straight between the two cells. */
  los(ax: number, ay: number, bx: number, by: number): boolean {
    const steps = Math.ceil(Math.hypot(bx - ax, by - ay) * 3);
    for (let i = 0; i <= steps; i++) {
      const t = steps ? i / steps : 0; const x = ax + (bx - ax) * t, y = ay + (by - ay) * t;
      for (const [ox, oy] of [[0.3, 0.3], [-0.3, 0.3], [0.3, -0.3], [-0.3, -0.3]]) if (!this.ok(Math.round(x + ox), Math.round(y + oy))) return false;
    }
    return true;
  }
  private smooth(p: { x: number; y: number }[]) {
    if (p.length < 3) return p;
    const out = [p[0]]; let a = 0;
    for (let i = 2; i < p.length; i++) if (!this.los(p[a].x, p[a].y, p[i].x, p[i].y)) { out.push(p[i - 1]); a = i - 1; }
    out.push(p[p.length - 1]); return out;
  }
}
