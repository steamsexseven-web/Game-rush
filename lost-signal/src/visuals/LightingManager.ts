import * as THREE from 'three';
import type { Fixture } from '../world/Layout';
import { CELL, WALL_H } from '../core/GameConfig';

/**
 * Hundreds of ceiling fixtures, a small pool of real PointLights.
 * Every frame-group the pool is re-assigned to the fixtures nearest the player; emissive panels carry the rest.
 * This keeps the shader light count constant (no recompiles) while every visible lamp still glows.
 */
export class LightingManager {
  readonly pool: THREE.PointLight[] = [];
  private panels: THREE.InstancedMesh;
  private panelMat: THREE.MeshStandardMaterial;
  private offMat: THREE.MeshStandardMaterial;
  private offPanels: THREE.InstancedMesh;
  private flick: { f: Fixture; i: number; phase: number; level: number }[] = [];
  private assignTimer = 0; private time = 0;
  /** zone blackouts triggered by atmospheric events: zone -> seconds remaining */
  blackout = new Map<number, number>();
  constructor(private scene: THREE.Scene, fixtures: Fixture[], poolSize: number, private warm = new THREE.Color('#fff2c4')) {
    const geo = new THREE.BoxGeometry(CELL * 0.95, 0.04, CELL * 0.48);
    this.panelMat = new THREE.MeshStandardMaterial({ color: '#fffbe8', emissive: '#fff3c8', emissiveIntensity: 2.2, roughness: 0.4 });
    this.offMat = new THREE.MeshStandardMaterial({ color: '#4a463a', roughness: 0.6, metalness: 0.2 });
    const lit = fixtures.filter((f) => f.state !== 'off'), off = fixtures.filter((f) => f.state === 'off');
    this.panels = new THREE.InstancedMesh(geo, this.panelMat, Math.max(1, lit.length));
    this.offPanels = new THREE.InstancedMesh(geo, this.offMat, Math.max(1, off.length));
    const m = new THREE.Matrix4(); const white = new THREE.Color(1, 1, 1);
    lit.forEach((f, i) => { m.makeTranslation((f.x + 0.5) * CELL, WALL_H - 0.02, (f.y + 0.5) * CELL); this.panels.setMatrixAt(i, m); this.panels.setColorAt(i, white);
      if (f.state === 'flicker') this.flick.push({ f, i, phase: Math.random() * 10, level: 1 }); });
    off.forEach((f, i) => { m.makeTranslation((f.x + 0.5) * CELL, WALL_H - 0.02, (f.y + 0.5) * CELL); this.offPanels.setMatrixAt(i, m); });
    this.panels.count = lit.length; this.offPanels.count = off.length;
    scene.add(this.panels, this.offPanels);
    this.litFixtures = lit;
    for (let i = 0; i < poolSize; i++) {
      const L = new THREE.PointLight(this.warm, 0, CELL * 7.5, 1.6); L.castShadow = false; scene.add(L); this.pool.push(L);
    }
  }
  private litFixtures: Fixture[];
  /** Brightness 0..1 of a fixture this frame (flicker + blackout events). */
  level(f: Fixture): number {
    if (this.blackout.has(f.zone)) return 0;
    if (f.state !== 'flicker') return 1;
    const fl = this.flick.find((q) => q.f === f); return fl ? fl.level : 1;
  }
  update(dt: number, px: number, pz: number) {
    this.time += dt;
    for (const [z, t] of this.blackout) { if (t - dt <= 0) this.blackout.delete(z); else this.blackout.set(z, t - dt); }
    const c = new THREE.Color();
    for (const q of this.flick) {
      // irregular fluorescent starter flicker: mostly on, short clustered drop-outs
      const s = Math.sin(this.time * 2.1 + q.phase) + Math.sin(this.time * 7.3 + q.phase * 3) * 0.6 + Math.sin(this.time * 23 + q.phase) * 0.3;
      q.level = s > 1.1 ? (Math.random() < 0.5 ? 0.05 : 0.6) : 1;
      c.setScalar(q.level); this.panels.setColorAt(q.i, c);
    }
    // blackout zones: dim panels
    if (this.blackout.size) this.litFixtures.forEach((f, i) => { if (this.blackout.has(f.zone)) { c.setScalar(0.03); this.panels.setColorAt(i, c); } });
    else if (this.wasBlackout) this.litFixtures.forEach((f, i) => { if (f.state !== 'flicker') { c.setScalar(1); this.panels.setColorAt(i, c); } });
    this.wasBlackout = this.blackout.size > 0;
    if (this.panels.instanceColor) this.panels.instanceColor.needsUpdate = true;
    this.assignTimer -= dt;
    if (this.assignTimer <= 0) {
      this.assignTimer = 0.2;
      const sorted = this.litFixtures.map((f) => ({ f, d: ((f.x + 0.5) * CELL - px) ** 2 + ((f.y + 0.5) * CELL - pz) ** 2 }))
        .sort((a, b) => a.d - b.d).slice(0, this.pool.length);
      this.assigned = sorted.map((s) => s.f);
    }
    this.pool.forEach((L, i) => {
      const f = this.assigned[i];
      if (!f) { L.intensity = 0; return; }
      L.position.set((f.x + 0.5) * CELL, WALL_H - 0.35, (f.y + 0.5) * CELL);
      // smooth fade avoids popping when the pool re-assigns
      const target = 3.2 * this.level(f);
      L.intensity += (target - L.intensity) * Math.min(1, dt * 12);
    });
  }
  private assigned: Fixture[] = []; private wasBlackout = false;
  dispose() { this.scene.remove(this.panels, this.offPanels, ...this.pool); this.panels.geometry.dispose(); this.panelMat.dispose(); this.offMat.dispose(); this.pool.forEach((l) => l.dispose()); }
}
