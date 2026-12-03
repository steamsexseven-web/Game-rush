import * as THREE from 'three';
import { CELL } from '../core/GameConfig';
import type { EventBus } from '../core/EventBus';
import type { ItemSpawn } from './Layout';
import type { ItemId } from '../inventory/Inventory';
import type { Collider } from '../player/Player';

interface WorldItem { type: ItemId; mesh: THREE.Object3D; taken: boolean; }
interface Projectile { mesh: THREE.Mesh; vel: THREE.Vector3; life: number; }

/** Pickups lying in the level and thrown bottles (simple ballistic + grid collision, shatter = sound event). */
export class ItemSystem {
  items: WorldItem[] = []; private proj: Projectile[] = []; private shards: { m: THREE.Mesh; v: THREE.Vector3; life: number }[] = [];
  private glassMat = new THREE.MeshStandardMaterial({ color: '#7f9c74', roughness: 0.1, metalness: 0.1, transparent: true, opacity: 0.8 });
  private almondMat = new THREE.MeshStandardMaterial({ color: '#f1ead8', roughness: 0.3, transparent: true, opacity: 0.9 });
  private capMat = new THREE.MeshStandardMaterial({ color: '#2c5aa0', roughness: 0.5 });
  private tapeMat = new THREE.MeshStandardMaterial({ color: '#141414', roughness: 0.4, emissive: '#2b0d00', emissiveIntensity: 0.4 });
  private bottleGeo = new THREE.CylinderGeometry(0.035, 0.045, 0.26, 10);
  private shardGeo = new THREE.TetrahedronGeometry(0.02);
  constructor(private scene: THREE.Scene, spawns: ItemSpawn[], private bus: EventBus) {
    for (const s of spawns) {
      const g = new THREE.Group();
      if (s.type === 'bottle') { const b = new THREE.Mesh(this.bottleGeo, this.glassMat); b.position.y = 0.13; g.add(b); if (Math.random() < 0.6) { b.rotation.z = Math.PI / 2; b.position.y = 0.045; } }
      else if (s.type === 'almond') { const b = new THREE.Mesh(this.bottleGeo, this.almondMat); b.position.y = 0.13; const c = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.03), this.capMat); c.position.y = 0.275; g.add(b, c); }
      else { const t = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.016, 0.065), this.tapeMat); t.position.y = 0.01; g.add(t); }
      g.position.set((s.x + 0.3 + Math.random() * 0.4) * CELL, 0, (s.y + 0.3 + Math.random() * 0.4) * CELL); g.rotation.y = Math.random() * 6;
      scene.add(g); this.items.push({ type: s.type, mesh: g, taken: false });
    }
  }
  /** Nearest pickup in front of the camera within reach. */
  focus(cam: THREE.Camera): WorldItem | null {
    const p = cam.position, f = new THREE.Vector3(); cam.getWorldDirection(f);
    let best: WorldItem | null = null, bs = 0.86;
    for (const it of this.items) {
      if (it.taken) continue;
      const d = it.mesh.position.clone().setY(0.1).sub(p); const L = d.length(); if (L > 2.1) continue;
      const s = d.normalize().dot(f); if (s > bs) { bs = s; best = it; }
    }
    return best;
  }
  take(it: WorldItem) { it.taken = true; this.scene.remove(it.mesh); }
  throwBottle(from: THREE.Vector3, dir: THREE.Vector3) {
    const m = new THREE.Mesh(this.bottleGeo, this.glassMat); m.position.copy(from).addScaledVector(dir, 0.4);
    this.scene.add(m); this.proj.push({ mesh: m, vel: dir.clone().multiplyScalar(11).add(new THREE.Vector3(0, 2.2, 0)), life: 4 });
  }
  update(dt: number, col: Collider, ceiling: number) {
    for (const p of this.proj) {
      p.life -= dt; p.vel.y -= 9.8 * dt;
      const next = p.mesh.position.clone().addScaledVector(p.vel, dt);
      const hitWall = col.solidAt(Math.floor(next.x / CELL), Math.floor(next.z / CELL));
      p.mesh.rotation.x += dt * 12;
      if (hitWall || next.y <= 0.03 || next.y >= ceiling || p.life <= 0) { this.shatter(p.mesh.position); p.life = -1; }
      else p.mesh.position.copy(next);
    }
    this.proj = this.proj.filter((p) => { if (p.life < 0) { this.scene.remove(p.mesh); return false; } return true; });
    for (const s of this.shards) { s.life -= dt; s.v.y -= 9.8 * dt; s.m.position.addScaledVector(s.v, dt); if (s.m.position.y < 0.01) { s.m.position.y = 0.01; s.v.set(0, 0, 0); } }
    this.shards = this.shards.filter((s) => { if (s.life <= 0) { this.scene.remove(s.m); return false; } return true; });
  }
  private shatter(pos: THREE.Vector3) {
    const p = pos.clone(); p.y = Math.max(0.05, p.y);
    this.bus.emit('sound', { pos: p, loudness: 0.95, kind: 'bottle', fromPlayer: false });
    for (let i = 0; i < 14; i++) { const m = new THREE.Mesh(this.shardGeo, this.glassMat); m.position.copy(p); this.scene.add(m);
      this.shards.push({ m, v: new THREE.Vector3((Math.random() - 0.5) * 3, Math.random() * 2.5, (Math.random() - 0.5) * 3), life: 6 + Math.random() * 4 }); }
  }
  dispose() {
    for (const it of this.items) this.scene.remove(it.mesh);
    for (const p of this.proj) this.scene.remove(p.mesh);
    for (const s of this.shards) this.scene.remove(s.m);
    [this.glassMat, this.almondMat, this.capMat, this.tapeMat, this.bottleGeo, this.shardGeo].forEach((d) => d.dispose());
  }
}
