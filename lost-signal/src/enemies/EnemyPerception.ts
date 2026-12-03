import * as THREE from 'three';
import { CELL } from '../core/GameConfig';
import { Cell, cellAt, type Layout } from '../world/Layout';

/**
 * Hearing model: perceived = loudness * hearingRange / (distance) attenuated by every wall cell between source and listener.
 * Walls muffle strongly (thick drywall + carpet), so the same footstep is heard across a room but not through two walls.
 * Sight is deliberately weak for THE LISTENER (it is near-blind): short cone, needs light.
 */
export class EnemyPerception {
  constructor(private l: Layout, public hearingRange = 16, public wallLoss = 0.45, public sightRange = 3.2, public sightCos = 0.5) {}
  wallsBetween(a: THREE.Vector3, b: THREE.Vector3): number {
    const d = a.distanceTo(b); const n = Math.ceil(d / (CELL * 0.33)); let walls = 0, last = -1;
    for (let i = 1; i < n; i++) {
      const t = i / n; const x = Math.floor((a.x + (b.x - a.x) * t) / CELL), y = Math.floor((a.z + (b.z - a.z) * t) / CELL);
      const k = y * this.l.w + x; if (k !== last && cellAt(this.l, x, y) === Cell.Wall) walls++; last = k;
    }
    return walls;
  }
  /** 0..>1 perceived intensity of a sound event at this listener. */
  hear(listener: THREE.Vector3, src: THREE.Vector3, loudness: number): number {
    const d = Math.max(1, listener.distanceTo(src));
    const occl = Math.pow(this.wallLoss, Math.min(6, this.wallsBetween(listener, src)));
    return (loudness * this.hearingRange / d) * occl;
  }
  see(eye: THREE.Vector3, facing: THREE.Vector3, target: THREE.Vector3): boolean {
    const to = target.clone().sub(eye); to.y = 0; const d = to.length(); if (d > this.sightRange) return false;
    if (d < 1.4) return true; // brushing against it
    return to.normalize().dot(facing) > this.sightCos && this.wallsBetween(eye, target) === 0;
  }
}
