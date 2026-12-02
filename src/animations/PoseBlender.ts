/**
 * Lightweight animation layer for jointed procedural rigs.
 * Each clip is a function (time) => Pose. The blender cross-fades between clips with
 * configurable durations and priorities so state changes are never abrupt.
 */
export type Pose = Record<string, [number, number, number]>; // joint -> euler xyz
export type Clip = { fn: (t: number) => Pose; loop: boolean; duration: number; priority: number; speed?: number };

export class PoseBlender {
  private current: { name: string; t: number } ;
  private previous: { name: string; t: number } | null = null;
  private fade = 1; private fadeDur = 0.25;
  timeScale = 1;
  constructor(private clips: Record<string, Clip>, start: string) { this.current = { name: start, t: 0 }; }
  get state() { return this.current.name; }
  get time() { return this.current.t; }
  get finished() { const c = this.clips[this.current.name]; return !c.loop && this.current.t >= c.duration; }
  play(name: string, fade = 0.22, force = false) {
    if (!this.clips[name]) return;
    if (name === this.current.name && !force) return;
    const cur = this.clips[this.current.name];
    // a higher-priority one-shot that is still playing cannot be interrupted by a lower priority clip
    if (!force && !cur.loop && this.current.t < cur.duration && this.clips[name].priority < cur.priority) return;
    this.previous = this.current; this.current = { name, t: 0 }; this.fade = 0; this.fadeDur = fade;
  }
  update(dt: number): Pose {
    const c = this.clips[this.current.name];
    this.current.t += dt * this.timeScale * (c.speed ?? 1);
    if (this.previous) this.previous.t += dt * this.timeScale;
    this.fade = Math.min(1, this.fade + dt / Math.max(0.001, this.fadeDur));
    const a = c.fn(c.loop ? this.current.t : Math.min(this.current.t, c.duration));
    if (!this.previous || this.fade >= 1) { this.previous = null; return a; }
    const pc = this.clips[this.previous.name];
    const b = pc.fn(pc.loop ? this.previous.t : Math.min(this.previous.t, pc.duration));
    const w = this.fade * this.fade * (3 - 2 * this.fade);
    const out: Pose = {};
    const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
    for (const k of keys) {
      const va = a[k] ?? [0, 0, 0], vb = b[k] ?? [0, 0, 0];
      out[k] = [vb[0] + (va[0] - vb[0]) * w, vb[1] + (va[1] - vb[1]) * w, vb[2] + (va[2] - vb[2]) * w];
    }
    return out;
  }
}
