// First-person held item (refs 7, 8, 2, 6: hands holding bamboo bow / spear / flintlock). Procedural swing, draw, recoil, sway.
import * as THREE from 'three';
import { Builder } from '../engine/Kit';
const skin = new THREE.MeshStandardMaterial({ color: 0xc8906a, roughness: 0.7 });
const strap = new THREE.MeshStandardMaterial({ color: 0x2a2a2a, roughness: 0.8 });
function hand(): THREE.Group { const g = new THREE.Group(); const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.05, 0.42, 4, 8), skin); arm.rotation.x = Math.PI / 2; arm.position.z = 0.25; g.add(arm);
  const fist = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), skin); fist.scale.set(1, 0.9, 1.3); g.add(fist); const band = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.056, 0.05, 10), strap); band.rotation.x = Math.PI / 2; band.position.z = 0.12; g.add(band); return g; }
function itemModel(id: string): THREE.Group {
  const b = new Builder(); const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  switch (id) {
    case 'stone_axe': case 'iron_axe': b.log(V(0, -0.15, 0), V(0, 0.45, 0), 0.02); b.box(id === 'iron_axe' ? 'iron' : 'rock', 0.03, 0.1, 0.16, 0, 0.4, -0.07); b.box('rope', 0.05, 0.05, 0.05, 0, 0.38, 0); break;
    case 'stone_pick': case 'iron_pick': b.log(V(0, -0.15, 0), V(0, 0.45, 0), 0.02); b.box(id === 'iron_pick' ? 'iron' : 'rock', 0.03, 0.05, 0.38, 0, 0.42, 0, 0, 0.1); break;
    case 'hammer': b.log(V(0, -0.15, 0), V(0, 0.35, 0), 0.02); b.box('rock', 0.08, 0.08, 0.18, 0, 0.35, 0); break;
    case 'spear': b.log(V(0, -0.6, 0), V(0, 1.0, 0), 0.018, 'bark'); b.add('rock', new THREE.ConeGeometry(0.025, 0.14, 4), 0, 1.07, 0); b.box('rope', 0.045, 0.06, 0.045, 0, 0.98, 0); break;
    case 'machete': b.box('iron', 0.01, 0.45, 0.06, 0, 0.3, 0); b.box('dark', 0.03, 0.14, 0.035, 0, 0, 0); break;
    case 'torch': b.log(V(0, -0.15, 0), V(0, 0.38, 0), 0.022); b.add('rope', new THREE.CylinderGeometry(0.035, 0.03, 0.09, 6), 0, 0.4, 0); break;
    case 'bow': { for (let i = 0; i < 8; i++) { const a0 = -0.9 + i * 0.225, a1 = a0 + 0.225; b.log(V(Math.cos(a0) * 0.2 - 0.2, Math.sin(a0) * 0.62, 0), V(Math.cos(a1) * 0.2 - 0.2, Math.sin(a1) * 0.62, 0), 0.014, 'bark'); }
      b.log(V(-0.075, -0.49, 0), V(-0.075, 0.49, 0), 0.003, 'rope'); b.box('rope', 0.04, 0.1, 0.04, 0, 0, 0); break; }
    case 'crossbow': b.box('plank', 0.05, 0.05, 0.6, 0, 0, -0.1); b.box('iron', 0.6, 0.03, 0.03, 0, 0, -0.35); b.box('rope', 0.6, 0.005, 0.005, 0, 0.01, -0.25); break;
    case 'musket': b.box('plank', 0.05, 0.09, 0.45, 0, -0.02, 0.1); b.add('iron', new THREE.CylinderGeometry(0.014, 0.016, 0.85, 8), 0, 0.03, -0.45, Math.PI / 2); b.box('iron', 0.03, 0.06, 0.08, 0.03, 0.05, 0); break;
    default: break;
  }
  return b.build(false);
}
export class ViewModel {
  root = new THREE.Group(); private right = hand(); private left = hand(); private item = new THREE.Group(); private current = ''; private swing = 0; private draw = 0; private recoil = 0; private sway = new THREE.Vector2(); flame?: THREE.PointLight;
  constructor(cam: THREE.Camera) { cam.add(this.root); this.root.add(this.right, this.left); this.right.add(this.item); this.root.traverse((o) => (o.renderOrder = 10)); }
  set(id: string) {
    if (id === this.current) return; this.current = id; this.right.remove(this.item); this.item = itemModel(id); this.right.add(this.item);
    if (this.flame) { this.flame.removeFromParent(); this.flame = undefined; }
    if (id === 'torch') { this.flame = new THREE.PointLight(0xffa050, 6, 14, 1.6); this.flame.position.set(0, 0.5, 0); this.item.add(this.flame); const f = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.16, 6), new THREE.MeshBasicMaterial({ color: 0xffb040 })); f.position.y = 0.5; this.item.add(f); }
    this.item.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.castShadow = false; (m.material as THREE.Material).depthTest = true; } });
    this.left.visible = ['bow', 'crossbow', 'musket', 'spear'].includes(id);
  }
  attack() { this.swing = 1; } drawBow(v: number) { this.draw = v; } fire() { this.recoil = 1; this.draw = 0; }
  update(dt: number, moving: number, look: THREE.Vector2, time: number) {
    this.swing = Math.max(0, this.swing - dt * 3.2); this.recoil = Math.max(0, this.recoil - dt * 5);
    this.sway.lerp(look.clone().multiplyScalar(-0.6), Math.min(1, dt * 8));
    const bob = Math.sin(time * 9) * 0.012 * moving, bob2 = Math.abs(Math.cos(time * 9)) * 0.01 * moving; const s = Math.sin(this.swing * Math.PI);
    const id = this.current; const ranged = id === 'bow' || id === 'crossbow' || id === 'musket';
    if (id === 'bow') { this.right.position.set(0.02 + this.sway.x, -0.2 + bob + this.sway.y, -0.45); this.right.rotation.set(0, 0, 0.15); this.left.position.set(0.03, -0.18 + bob, -0.45 + 0.25 * this.draw); this.left.rotation.set(0.1, 0, 0); this.item.rotation.set(0, 0, -0.1); }
    else if (ranged) { this.right.position.set(0.16 + this.sway.x, -0.2 + bob + this.recoil * 0.03, -0.42 + this.recoil * 0.08); this.right.rotation.set(this.recoil * 0.3, 0, 0); this.left.position.set(0.05, -0.22 + bob, -0.65); this.item.rotation.set(0, 0, 0); }
    else if (id === 'spear') { this.right.position.set(0.18 + this.sway.x, -0.28 + bob, -0.35 - s * 0.45); this.right.rotation.set(-1.45 + s * 0.1, 0, 0); this.left.position.set(0.06, -0.3 + bob, -0.75 - s * 0.45); this.item.rotation.set(0, 0, 0); }
    else { this.right.position.set(0.26 + this.sway.x, -0.26 + bob + bob2 + this.sway.y, -0.42 - s * 0.12); this.right.rotation.set(-0.3 - s * 1.5 + (1 - this.swing) * 0, 0.2 - s * 0.4, -0.2 + s * 0.3); this.item.rotation.set(-0.4, 0, 0); }
    if (this.flame) this.flame.intensity = 5 + Math.sin(time * 17) * 0.8;
  }
}
