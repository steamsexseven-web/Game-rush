// Ballistic projectiles shared by player weapons, archers, turrets and catapults.
import * as THREE from 'three';
import { mats } from '../engine/Kit';
export interface Proj { pos: THREE.Vector3; vel: THREE.Vector3; dmg: number; owner: 'player' | 'enemy' | 'turret'; kind: 'arrow' | 'bolt' | 'shot' | 'stone'; life: number; mesh: THREE.Object3D; splash: number }
export class Projectiles {
  list: Proj[] = []; private geos: Record<string, THREE.BufferGeometry> = {
    arrow: new THREE.CylinderGeometry(0.015, 0.015, 0.8, 4).rotateX(Math.PI / 2), bolt: new THREE.CylinderGeometry(0.025, 0.025, 0.6, 4).rotateX(Math.PI / 2),
    shot: new THREE.SphereGeometry(0.05, 6, 4), stone: new THREE.DodecahedronGeometry(0.35) };
  constructor(private scene: THREE.Scene) {}
  fire(kind: Proj['kind'], from: THREE.Vector3, dir: THREE.Vector3, speed: number, dmg: number, owner: Proj['owner'], splash = 0) {
    const m = new THREE.Mesh(this.geos[kind], kind === 'stone' ? mats().rock : kind === 'shot' ? mats().iron : mats().log); m.position.copy(from); this.scene.add(m);
    this.list.push({ pos: from.clone(), vel: dir.clone().normalize().multiplyScalar(speed), dmg, owner, kind, life: 6, mesh: m, splash });
  }
  /** hitTest returns true when the projectile is consumed */
  update(dt: number, ground: (x: number, z: number) => number, hitTest: (p: Proj, prev: THREE.Vector3) => boolean, onGround: (p: Proj) => void) {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const p = this.list[i]; const prev = p.pos.clone(); p.vel.y -= (p.kind === 'shot' ? 2 : p.kind === 'stone' ? 14 : 9.8) * dt; p.pos.addScaledVector(p.vel, dt); p.life -= dt;
      p.mesh.position.copy(p.pos); p.mesh.lookAt(p.pos.clone().add(p.vel)); if (p.kind === 'stone') p.mesh.rotation.x += dt * 5;
      let done = hitTest(p, prev); if (!done && p.pos.y < ground(p.pos.x, p.pos.z)) { onGround(p); done = true; }
      if (done || p.life <= 0) { this.scene.remove(p.mesh); this.list.splice(i, 1); }
    }
  }
}
