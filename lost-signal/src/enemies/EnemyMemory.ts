import * as THREE from 'three';
/** Short-term auditory memory: a few remembered stimuli whose confidence decays. The creature never "knows" where the player is. */
export interface Stimulus { pos: THREE.Vector3; strength: number; t: number; fromPlayer: boolean; kind: string; }
export class EnemyMemory {
  items: Stimulus[] = [];
  lastPlayerPos: THREE.Vector3 | null = null; lastPlayerT = -1e9;
  constructor(private halfLife = 9) {}
  remember(s: Stimulus) {
    // merge with an existing memory nearby instead of piling up duplicates
    const near = this.items.find((m) => m.pos.distanceTo(s.pos) < 2.5);
    if (near) { near.pos.lerp(s.pos, 0.6); near.strength = Math.min(1.5, Math.max(near.strength, s.strength) + 0.15); near.t = s.t; near.fromPlayer ||= s.fromPlayer; }
    else this.items.push({ ...s, pos: s.pos.clone() });
    if (s.fromPlayer) { this.lastPlayerPos = s.pos.clone(); this.lastPlayerT = s.t; }
    if (this.items.length > 6) this.items.sort((a, b) => b.strength - a.strength).length = 6;
  }
  decay(dt: number) {
    const k = Math.pow(0.5, dt / this.halfLife);
    for (const m of this.items) m.strength *= k;
    this.items = this.items.filter((m) => m.strength > 0.05);
  }
  strongest(): Stimulus | null { let b: Stimulus | null = null; for (const m of this.items) if (!b || m.strength > b.strength) b = m; return b; }
  forget(pos: THREE.Vector3, r = 2) { this.items = this.items.filter((m) => m.pos.distanceTo(pos) > r); }
  clear() { this.items = []; this.lastPlayerPos = null; }
}
