import * as THREE from 'three';
import { fxw, fzw, type Fixture } from '../world/Layout';
import { WALL_H } from '../core/GameConfig';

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
  constructor(private scene: THREE.Scene, fixtures: Fixture[], poolSize: number, private warm = new THREE.Color('#ffd65a'), panelScale = 1) {
    const sc = new THREE.Vector3(panelScale, 1, panelScale);
    const geo = new THREE.BoxGeometry(0.6, 0.03, 1.2); // 2x4 ft troffer
    this.panelMat = new THREE.MeshStandardMaterial({ color: '#fffdf2', emissive: '#fff1c4', emissiveIntensity: 3, roughness: 0.4 });
    this.offMat = new THREE.MeshStandardMaterial({ color: '#4a463a', roughness: 0.6, metalness: 0.2 });
    const lit = fixtures.filter((f) => f.state !== 'off'), off = fixtures.filter((f) => f.state === 'off');
    this.panels = new THREE.InstancedMesh(geo, this.panelMat, Math.max(1, lit.length));
    this.offPanels = new THREE.InstancedMesh(geo, this.offMat, Math.max(1, off.length));
    const m = new THREE.Matrix4(); const white = new THREE.Color(1, 1, 1);
    lit.forEach((f, i) => { m.makeRotationY(f.rot ? Math.PI / 2 : 0).scale(sc).setPosition(fxw(f), WALL_H - 0.021, fzw(f)); this.panels.setMatrixAt(i, m); this.panels.setColorAt(i, white);
      if (f.state === 'flicker') this.flick.push({ f, i, phase: Math.random() * 10, level: 1 }); });
    off.forEach((f, i) => { m.makeRotationY(f.rot ? Math.PI / 2 : 0).scale(sc).setPosition(fxw(f), WALL_H - 0.02, fzw(f)); this.offPanels.setMatrixAt(i, m); });
    this.panels.count = lit.length; this.offPanels.count = off.length;
    // aluminium troffer frame around each panel (photo #03: lit diffuser inside a pale frame)
    this.frameGeo = new THREE.BoxGeometry(0.68, 0.025, 1.28); this.frameMat = new THREE.MeshStandardMaterial({ color: '#d4cdb6', roughness: 0.5, metalness: 0.3 });
    this.frames = new THREE.InstancedMesh(this.frameGeo, this.frameMat, Math.max(1, fixtures.length));
    fixtures.forEach((f, i) => { m.makeRotationY(f.rot ? Math.PI / 2 : 0).scale(sc).setPosition(fxw(f), WALL_H - 0.012, fzw(f)); this.frames.setMatrixAt(i, m); }); this.frames.count = fixtures.length;
    scene.add(this.panels, this.offPanels, this.frames);
    this.litFixtures = lit;
    for (let i = 0; i < poolSize; i++) {
      const L = new THREE.PointLight(this.warm, 0, Math.max(12, WALL_H * 3.5), 1.0); L.castShadow = false; scene.add(L); this.pool.push(L);
    }
  }
  private litFixtures: Fixture[]; private frames: THREE.InstancedMesh; private frameGeo: THREE.BoxGeometry; private frameMat: THREE.MeshStandardMaterial;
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
      const sorted = this.litFixtures.map((f) => ({ f, d: (fxw(f) - px) ** 2 + (fzw(f) - pz) ** 2 }))
        .sort((a, b) => a.d - b.d).slice(0, this.pool.length);
      this.assigned = sorted.map((s) => s.f);
    }
    this.pool.forEach((L, i) => {
      const f = this.assigned[i];
      if (!f) { L.intensity = 0; return; }
      L.position.set(fxw(f), WALL_H - 0.25, fzw(f));
      // smooth fade avoids popping when the pool re-assigns
      const target = this.intensity * this.level(f);
      L.intensity += (target - L.intensity) * Math.min(1, dt * 12);
    });
  }
  intensity = 6; private assigned: Fixture[] = []; private wasBlackout = false;
  dispose() { this.scene.remove(this.panels, this.offPanels, this.frames, ...this.pool); this.frameGeo.dispose(); this.frameMat.dispose(); this.panels.geometry.dispose(); this.panelMat.dispose(); this.offMat.dispose(); this.pool.forEach((l) => l.dispose()); }
}
