// Hand-authored landmark sets built from the procedural kit: radio towers, temple ruins, fishing village, raider camp, cave, wreck, shrine.
import * as THREE from 'three';
import { Builder, rockGeo } from '../engine/Kit';
import { HeightField, LANDMARKS, Landmark } from './IslandData';
import { mulberry32 } from '../core/rng';
import { SpatialHash, Body } from '../core/SpatialHash';

export interface Lootable { id: string; x: number; y: number; z: number; loot: Record<string, number>; taken: boolean; label: string; mesh?: THREE.Object3D }
export interface ClimbPoint { lm: Landmark; x: number; z: number; topY: number; activated: boolean }
export interface Walkable { x: number; z: number; hw: number; hd: number; rot: number; y: number }

export class Landmarks {
  group = new THREE.Group(); loot: Lootable[] = []; climbs: ClimbPoint[] = []; walk: Walkable[] = []; fires: THREE.Vector3[] = [];
  constructor(private hf: HeightField, private colliders: SpatialHash<Body>) {
    for (const lm of LANDMARKS) {
      const g = new THREE.Group(); const y = hf.at(lm.x, lm.z); g.position.set(lm.x, y, lm.z);
      const r = mulberry32(lm.x * 7 + lm.z);
      switch (lm.kind) {
        case 'tower': this.tower(g, lm); break;
        case 'ruins': this.ruins(g, lm, r); break;
        case 'village': this.village(g, lm, r); break;
        case 'camp': this.camp(g, lm, r); break;
        case 'cave': this.cave(g, lm, r); break;
        case 'wreck': this.wreck(g, lm, r); break;
        case 'shrine': case 'peak': this.shrine(g, lm); break;
        default: break;
      }
      this.group.add(g);
    }
  }
  private ground(x: number, z: number) { return this.hf.at(x, z); }
  private box(cx: number, cz: number, hw: number, hd: number, rot = 0, kind = 'wall') { this.colliders.insert({ x: cx, z: cz, r: 0, kind, box: { hw, hd, rot } }); }
  private addLoot(id: string, x: number, z: number, loot: Record<string, number>, label = 'Тайник') {
    const y = this.ground(x, z); const b = new Builder(); b.box('plank', 0.9, 0.55, 0.6, 0, 0.28, 0); b.box('iron', 0.95, 0.06, 0.65, 0, 0.56, 0); b.box('rust', 0.12, 0.2, 0.05, 0, 0.4, 0.31);
    const m = b.build(); m.position.set(x, y, z); this.group.add(m); this.loot.push({ id, x, y, z, loot, taken: false, label, mesh: m });
  }
  private tower(g: THREE.Group, lm: Landmark) {
    const b = new Builder(); const H = 22;
    for (const [sx, sz] of [[-2, -2], [2, -2], [2, 2], [-2, 2]]) b.log(new THREE.Vector3(sx * 1.4, 0, sz * 1.4), new THREE.Vector3(sx * 0.6, H, sz * 0.6), 0.16, 'rust', 6);
    for (let h = 3; h < H; h += 3.5) { const k = 1.4 - (h / H) * 0.8; for (let i = 0; i < 4; i++) { const a = [[-2, -2], [2, -2], [2, 2], [-2, 2]][i], c = [[-2, -2], [2, -2], [2, 2], [-2, 2]][(i + 1) % 4];
      b.log(new THREE.Vector3(a[0] * k, h, a[1] * k), new THREE.Vector3(c[0] * k, h + 3.5, c[1] * k), 0.06, 'iron', 4); } }
    b.box('weathered', 3.2, 0.2, 3.2, 0, H, 0); b.box('tin', 3.4, 0.1, 3.4, 0, H + 2.6, 0, 0, 0.1); for (const [x, z] of [[-1.5, -1.5], [1.5, -1.5], [1.5, 1.5], [-1.5, 1.5]]) b.box('iron', 0.1, 2.6, 0.1, x, H + 1.3, z);
    b.box('iron', 0.08, 5, 0.08, 0.5, H + 5, 0.5); b.box('rust', 0.8, 0.6, 0.5, -0.8, H + 0.5, 0.8);
    // ladder
    for (let h = 0; h < H; h += 0.5) b.box('iron', 0.7, 0.05, 0.05, 0, h, -1.9); b.box('iron', 0.05, H, 0.05, -0.35, H / 2, -1.9); b.box('iron', 0.05, H, 0.05, 0.35, H / 2, -1.9);
    g.add(b.build());
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.25), new THREE.MeshBasicMaterial({ color: 0xff3020 })); lamp.position.y = H + 7.6; g.add(lamp); lamp.userData.blink = true;
    this.climbs.push({ lm, x: lm.x, z: lm.z - 1.9, topY: g.position.y + H, activated: false });
    this.walk.push({ x: lm.x, z: lm.z, hw: 1.6, hd: 1.6, rot: 0, y: g.position.y + H + 0.1 });
    for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) this.colliders.insert({ x: lm.x + sx * 1.4 * 1.4, z: lm.z + sz * 1.4 * 1.4, r: 0.25, kind: 'wall' });
    this.addLoot(lm.id + '_c', lm.x + 3, lm.z + 2, { scrap: 2, fiber: 4, notes: 1 }, 'Ящик связиста');
  }
  private ruins(g: THREE.Group, lm: Landmark, r: () => number) {
    const b = new Builder(); const base = g.position.y;
    // stepped temple
    for (let i = 0; i < 4; i++) { const s = 18 - i * 4; b.box('stone', s, 1.6, s, 0, 0.8 + i * 1.6, 0); }
    this.walk.push({ x: lm.x, z: lm.z, hw: 9, hd: 9, rot: 0, y: base + 1.6 }); this.walk.push({ x: lm.x, z: lm.z, hw: 7, hd: 7, rot: 0, y: base + 3.2 });
    this.walk.push({ x: lm.x, z: lm.z, hw: 5, hd: 5, rot: 0, y: base + 4.8 }); this.walk.push({ x: lm.x, z: lm.z, hw: 3, hd: 3, rot: 0, y: base + 6.4 });
    for (let i = 0; i < 4; i++) b.box('stone', 3, 0.8, 1, 0, 0.4 + i * 1.6 + 0.8, 9.5 - i * 2);
    // columns and broken walls
    for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2, d = 16 + r() * 18; const x = Math.cos(a) * d, z = Math.sin(a) * d; const h = 1.5 + r() * 5;
      const gy = this.ground(lm.x + x, lm.z + z) - base;
      if (i % 2) { b.add('stone', new THREE.CylinderGeometry(0.7, 0.8, h, 10), x, gy + h / 2, z, r() * 0.2, 0, r() * 0.15); this.colliders.insert({ x: lm.x + x, z: lm.z + z, r: 0.8, kind: 'wall' }); }
      else { b.box('stone', 4 + r() * 3, h, 1, x, gy + h / 2, z, a + Math.PI / 2); this.box(lm.x + x, lm.z + z, 2.8, 0.5, -(a + Math.PI / 2)); }
    }
    // serpent head statue
    b.box('stone', 2, 2.5, 2, 0, 7.6, 0); b.box('stone', 2.4, 1, 3, 0, 9.3, 0.5); b.box('crystal', 0.3, 0.3, 0.3, 0.6, 9.5, 1.8); b.box('crystal', 0.3, 0.3, 0.3, -0.6, 9.5, 1.8);
    this.box(lm.x, lm.z, 9, 9, 0, 'ruin');
    g.add(b.build());
    this.addLoot('ruins_1', lm.x + 1.5, lm.z - 1.5, { notes: 2, crystal: 1, gears: 1 }, 'Подношение у статуи');
    this.addLoot('ruins_2', lm.x - 22, lm.z + 14, { stone: 6, scrap: 2, notes: 1 }, 'Обвалившаяся ниша');
    this.addLoot('ruins_3', lm.x + 25, lm.z - 10, { flint: 6, iron: 2 }, 'Сундук экспедиции');
  }
  private shack(b: Builder, x: number, z: number, w: number, d: number, ry: number, base: number, r: () => number, stilts = false) {
    const gy = this.ground(x, z) - base + (stilts ? 1.2 : 0); const H = 2.8;
    const c = Math.cos(ry), s = Math.sin(ry); const L = (lx: number, lz: number) => [x + lx * c - lz * s, z + lx * s + lz * c] as const;
    const P = (lx: number, ly: number, lz: number) => { const [wx, wz] = L(lx, lz); return new THREE.Vector3(wx, gy + ly, wz); };
    b.box('weathered', w, 0.15, d, x, gy, z, -ry);
    if (stilts) for (const [a, e] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) b.log(P(a * w / 2.2, -3, e * d / 2.2), P(a * w / 2.2, 0, e * d / 2.2), 0.12, 'log');
    for (const side of [-1, 1]) { const [wx, wz] = L(0, side * d / 2); b.box('weathered', w, H, 0.12, wx, gy + H / 2, wz, -ry); }
    const [ex, ez] = L(-w / 2, 0); b.box('weathered', 0.12, H, d, ex, gy + H / 2, ez, -ry);
    const [fx, fz] = L(w / 2, d / 4); b.box('weathered', 0.12, H, d / 2, fx, gy + H / 2, fz, -ry);
    b.box('tin', w + 0.8, 0.06, d + 0.8, x, gy + H + 0.3, z, -ry, 0, 0.08 + r() * 0.05);
    this.box(x, z, w / 2, d / 2, -ry, 'wall');
  }
  private village(g: THREE.Group, lm: Landmark, r: () => number) {
    const b = new Builder(); const base = g.position.y;
    const spots = [[-20, -12, 6, 4], [-6, -22, 7, 4.5], [12, -16, 5, 4], [22, 2, 6, 4], [-24, 8, 5, 4], [6, 14, 8, 4.5], [-8, 26, 5, 4]];
    spots.forEach(([x, z, w, d], i) => this.shack(b, lm.x + x, lm.z + z, w, d, r() * 0.6 - 0.3 + (i % 2) * 1.57, base, r, i === 5));
    // shift into world-relative: shacks used world coords; convert group to world origin
    g.position.set(0, base, 0);
    // dock toward the sea (south-east)
    for (let i = 0; i < 14; i++) { const x = lm.x + 22 + i * 1.6, z = lm.z + 26 + i * 1.2; b.box('weathered', 2.2, 0.12, 1.4, x, 0.9 - base + 0.4, z, -0.64, 0, (r() - 0.5) * 0.05);
      if (i % 3 === 0) { b.log(new THREE.Vector3(x - 0.9, -3 - base, z), new THREE.Vector3(x - 0.9, 1.2 - base, z), 0.1); }
      this.walk.push({ x, z, hw: 1.1, hd: 0.9, rot: 0.64, y: 1.35 }); }
    // rusty car + pipes + barrels
    b.box('rust', 3.8, 1, 1.8, lm.x - 4, this.ground(lm.x - 4, lm.z) - base + 0.6, lm.z, -0.4); b.box('rust', 2, 0.7, 1.6, lm.x - 4.3, this.ground(lm.x - 4, lm.z) - base + 1.4, lm.z - 0.1, -0.4);
    this.box(lm.x - 4, lm.z, 1.9, 0.9, 0.4);
    for (let i = 0; i < 6; i++) { const x = lm.x + 14 + r() * 6, z = lm.z - 4 + r() * 6; b.add('rust', new THREE.CylinderGeometry(0.4, 0.4, 1.1, 10), x, this.ground(x, z) - base + 0.55, z); }
    g.add(b.build());
    this.fires.push(new THREE.Vector3(lm.x + 2, this.ground(lm.x + 2, lm.z + 2) + 0.4, lm.z + 2));
    this.addLoot('vil_1', lm.x - 20, lm.z - 12, { scrap: 4, fiber: 6, notes: 1 }, 'Ящик рыбака');
    this.addLoot('vil_2', lm.x + 22, lm.z + 2, { scrap: 3, iron: 2, gears: 1 }, 'Мастерская механика');
    this.addLoot('vil_3', lm.x + 6, lm.z + 14, { bandage: 3, water_flask: 1, notes: 1 }, 'Аптечка');
    this.addLoot('vil_4', lm.x - 8, lm.z + 26, { arrow: 12, bow: 1 }, 'Охотничий тайник');
  }
  private camp(g: THREE.Group, lm: Landmark, r: () => number) {
    const b = new Builder(); const base = g.position.y; g.position.set(0, base, 0);
    // bamboo palisade ring with a gap (ref image 5)
    for (let i = 0; i < 64; i++) { const a = (i / 64) * Math.PI * 2; if (Math.abs(a - 1.2) < 0.25) continue; const x = lm.x + Math.cos(a) * 28, z = lm.z + Math.sin(a) * 28;
      b.stake(x, z, 3.4 + r() * 0.6, 0.28, 'log', 0, 0); b.box('log', 0.1, 0, 0.1, x, 0, z); this.colliders.insert({ x, z, r: 1.4, kind: 'wall' }); }
    // adjust stakes Y by baking ground: stakes were added at y=0 relative to base -> fine on the flattened clearing
    for (let i = 0; i < 5; i++) { const a = (i / 5) * 6.28 + 0.5; const x = lm.x + Math.cos(a) * 15, z = lm.z + Math.sin(a) * 15;
      b.add('thatch', new THREE.ConeGeometry(3.6, 3.2, 12, 1, true), x, this.ground(x, z) - base + 3.4, z); b.add('log', new THREE.CylinderGeometry(3, 3, 1.8, 12, 1, true), x, this.ground(x, z) - base + 0.9, z);
      this.colliders.insert({ x, z, r: 3.1, kind: 'wall' }); }
    // skull totem with brazier
    b.log(new THREE.Vector3(lm.x, 0, lm.z), new THREE.Vector3(lm.x, 6, lm.z), 0.25, 'log');
    for (let i = 0; i < 14; i++) b.add('bone', new THREE.SphereGeometry(0.28, 7, 6), lm.x + Math.cos(i * 1.3) * 0.5, 1 + i * 0.32, lm.z + Math.sin(i * 1.3) * 0.5);
    b.add('rust', new THREE.ConeGeometry(1.4, 1.4, 10, 1, true), lm.x, 6.6, lm.z, Math.PI);
    b.add('cloth', new THREE.PlaneGeometry(1.4, 2.2), lm.x + 0.8, 4.4, lm.z);
    g.add(b.build()); this.colliders.insert({ x: lm.x, z: lm.z, r: 0.8, kind: 'wall' });
    this.fires.push(new THREE.Vector3(lm.x, base + 6.6, lm.z), new THREE.Vector3(lm.x + 8, this.ground(lm.x + 8, lm.z - 5) + 0.3, lm.z - 5));
    this.addLoot('camp_1', lm.x - 6, lm.z + 6, { notes: 3, gunpowder: 4, gears: 2 }, 'Сундук вождя');
    this.addLoot('camp_2', lm.x + 12, lm.z - 12, { scrap: 6, iron: 3, arrow: 10 }, 'Склад трофеев');
  }
  private cave(g: THREE.Group, lm: Landmark, r: () => number) {
    const b = new Builder(); const base = g.position.y;
    // ring of huge rocks forming a grotto mouth
    for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; const d = 18 + r() * 4; const s = 4 + r() * 4; if (Math.abs(Math.sin(a) - 1) < 0.15) continue;
      const geo = rockGeo(i * 13 + 5, 1); geo.scale(s, s * 1.6, s); b.add('rock', geo, Math.cos(a) * d, s * 0.6, Math.sin(a) * d * 0.6); this.colliders.insert({ x: lm.x + Math.cos(a) * d, z: lm.z + Math.sin(a) * d * 0.6, r: s * 0.8, kind: 'wall' }); }
    const roof = rockGeo(77, 1); roof.scale(20, 4, 14); b.add('rock', roof, 0, 13, -2);
    g.add(b.build());
    const glow = new THREE.PointLight(0x5fd8ff, 6, 30, 1.6); glow.position.set(0, 3, -4); g.add(glow);
    this.addLoot('cave_1', lm.x - 4, lm.z - 6, { crystal: 2, notes: 2, sulfur: 3 }, 'Забытый рюкзак спелеолога');
  }
  private wreck(g: THREE.Group, lm: Landmark, r: () => number) {
    const b = new Builder();
    if (lm.id === 'lm_start') { // our own plane/boat wreck on the start beach
      b.box('tin', 9, 1.8, 2.4, 0, 0.6, 0, 0.3, 0, 0.18); b.box('tin', 3, 0.1, 9, 1, 1.4, 0, 0.3, 0.1, 0); b.box('dark', 1.6, 1.2, 1.8, -3.5, 1.3, -1.1, 0.3);
      b.add('cloth', new THREE.PlaneGeometry(3, 2), 3, 2.2, 1.5, 0, 0.6, 0.2);
      this.box(lm.x, lm.z, 4.6, 1.3, -0.3); g.add(b.build());
      this.addLoot('start_kit', lm.x + 4, lm.z - 4, { fiber: 4, bandage: 2, water_flask: 1, coconut: 2 }, 'Аварийный набор');
      return;
    }
    // galleon hull pieces
    for (let i = 0; i < 12; i++) { const a = -0.6 + i * 0.11; b.box('weathered', 0.4, 0.4, 16, Math.sin(a) * 5, 1 + Math.cos(a) * 3 - 3, 0, 0, 0, a); }
    b.log(new THREE.Vector3(0, 0, -3), new THREE.Vector3(2, 14, -2), 0.3, 'log'); b.add('cloth', new THREE.PlaneGeometry(5, 6), 1.2, 9, -2.4, 0, 0.3, 0.1);
    this.box(lm.x, lm.z, 3, 8); g.add(b.build());
    this.addLoot('wreck_1', lm.x + 4, lm.z + 6, { notes: 2, iron: 4, gears: 2, crystal: 1 }, 'Капитанский сундук');
  }
  private shrine(g: THREE.Group, lm: Landmark) {
    const b = new Builder(); b.box('stone', 3, 0.6, 3, 0, 0.3, 0); b.box('stone', 0.8, 2.6, 0.8, 0, 1.9, 0); b.add('crystal', new THREE.OctahedronGeometry(0.5), 0, 3.6, 0);
    g.add(b.build()); this.colliders.insert({ x: lm.x, z: lm.z, r: 0.7, kind: 'wall' });
    this.addLoot(lm.id + '_c', lm.x + 2, lm.z, lm.kind === 'peak' ? { notes: 1, hide: 2 } : { notes: 2, crystal: 2, orchid: 1 }, 'Подношение');
  }
}
