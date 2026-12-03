// Free building system: ghost preview, grid/edge snapping, validation, construction progress, upgrade/repair/demolish,
// colliders + walkable surfaces, power grid, stations, storage and outpost level/territory.
import * as THREE from 'three';
import { STRUCTURES, StructDef, OUTPOST_LEVELS, Cost } from '../config/balance';
import { structureModel } from './Models';
import { mats } from '../engine/Kit';
import { HeightField } from '../world/IslandData';
import { SpatialHash, Body } from '../core/SpatialHash';
import { Inventory } from '../economy/Inventory';
import { StationState, stationOf } from '../economy/Crafting';
import { Surface } from '../player/Player';

export interface Structure { uid: number; def: StructDef; x: number; y: number; z: number; rot: number; hp: number; maxHp: number; built: number; obj: THREE.Group;
  body?: Body; storage?: Inventory; station?: StationState; open?: boolean; door?: THREE.Object3D; head?: THREE.Object3D; arm?: THREE.Object3D;
  cooldown: number; uses: number; light?: THREE.PointLight; powered: boolean; fire: number; ammo?: Inventory; target?: any; trophy?: string; grow?: number }

export class Structures {
  list: Structure[] = []; hash = new SpatialHash<Body>(8); group = new THREE.Group(); private uid = 1;
  ghost: THREE.Group | null = null; ghostId = ''; ghostRot = 0; ghostOk = false; ghostPos = new THREE.Vector3(); snapOn = true; hpMul = 1;
  constructor(private hf: HeightField, private scene: THREE.Scene, private isBlockedByWorld: (x: number, z: number, r: number) => boolean) { scene.add(this.group); }
  get banner() { return this.list.find((s) => s.def.id === 'banner' && s.built >= 1); }
  territory() { const b = this.banner; return b ? { x: b.x, z: b.z, r: OUTPOST_LEVELS[this.level() - 1].radius } : null; }
  inTerritory(x: number, z: number) { const t = this.territory(); return !!t && Math.hypot(x - t.x, z - t.z) <= t.r; }
  count(id: string | string[]) { const ids = Array.isArray(id) ? id : [id]; return this.list.filter((s) => ids.includes(s.def.id) && s.built >= 1).length; }
  level() {
    const walls = this.count(['wall_wood', 'wall_rein', 'wall_stone', 'gate']); if (!this.list.some((s) => s.def.id === 'banner' && s.built >= 1)) return 1;
    let l = 1;
    if (this.count('campfire') && walls >= 4 && this.count('tower') && this.count(['workbench', 'workbench2']) && walls >= 10) l = 2;
    if (l === 2 && this.count(['workshop', 'workshop2']) && this.count('smelter') && this.count(['turret', 'turret2', 'gun_turret']) >= 2 && walls >= 20) l = 3;
    if (l === 3 && this.count('catapult') && this.count('generator') && this.count('wall_stone') >= 12 && this.count('workshop2')) l = 4;
    return l;
  }
  surfaces(): Surface[] { const out: Surface[] = []; for (const s of this.list) if (s.def.walkTop !== undefined && s.built >= 1) out.push({ x: s.x, z: s.z, hw: s.def.size[0] / 2, hd: s.def.size[2] / 2, rot: s.rot, y: s.y + s.def.walkTop });
    // stairs: sloped surface approximated in 3 steps
    for (const s of this.list) if (s.def.id === 'stairs' && s.built >= 1) for (let i = 0; i < 4; i++) { const lz = 1.1 - i * 0.75; const c = Math.cos(s.rot), sn = Math.sin(s.rot);
      out.push({ x: s.x - lz * sn, z: s.z + lz * c, hw: 0.95, hd: 0.4, rot: s.rot, y: s.y + 0.4 + i * 0.6 }); }
    return out; }
  // ---------------- placement ----------------
  startGhost(id: string) { this.cancelGhost(); this.ghostId = id; this.ghost = structureModel(id); this.ghost.traverse((o) => { if ((o as THREE.Mesh).isMesh) { (o as THREE.Mesh).material = mats().ghostOk; (o as THREE.Mesh).castShadow = false; } }); this.scene.add(this.ghost); }
  cancelGhost() { if (this.ghost) this.scene.remove(this.ghost); this.ghost = null; this.ghostId = ''; }
  updateGhost(cam: THREE.Camera, playerPos: THREE.Vector3, canAfford: boolean, techOk: boolean): string {
    if (!this.ghost) return ''; const def = STRUCTURES[this.ghostId];
    const dir = new THREE.Vector3(); cam.getWorldDirection(dir); const reach = Math.max(4, def.size[0] + 2.5);
    let x = playerPos.x + dir.x * reach, z = playerPos.z + dir.z * reach; let rot = this.ghostRot;
    if (this.snapOn && def.snap !== 'free') {
      if (def.snap === 'edge') { // walls sit on cell edges: snap centre to 2m grid on the axis along the wall, cell edge on the other
        const r = Math.round(rot / (Math.PI / 2)) % 2; if (r === 0) { x = Math.round((x - 1) / 2) * 2 + 1; z = Math.round(z / 2) * 2; } else { x = Math.round(x / 2) * 2; z = Math.round((z - 1) / 2) * 2 + 1; }
        rot = Math.round(rot / (Math.PI / 2)) * (Math.PI / 2);
      } else { const g = def.size[0] > 2.5 ? 1 : 2; x = Math.round(x / g) * g + (g === 2 ? 1 : 0); z = Math.round(z / g) * g + (g === 2 ? 1 : 0); rot = Math.round(rot / (Math.PI / 2)) * (Math.PI / 2); }
    }
    let y = this.hf.at(x, z);
    if (def.id === 'floor' || def.id === 'platform' || def.id === 'bridge') { const ys = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => this.hf.at(x + a * def.size[0] / 2, z + b * def.size[2] / 2)); y = Math.max(...ys, def.id === 'bridge' || def.id === 'platform' ? 0.3 : -99); }
    // stacking onto platforms / floors
    for (const s of this.surfaces()) if (Math.abs(x - s.x) < s.hw + 0.1 && Math.abs(z - s.z) < s.hd + 0.1 && s.y > y && s.y < playerPos.y + 3) y = s.y;
    this.ghostPos.set(x, y, z); this.ghost.position.copy(this.ghostPos); this.ghost.rotation.y = rot; this.ghostRotSnapped = rot;
    const why = this.validate(def, x, y, z, rot, canAfford, techOk);
    this.ghostOk = !why; const m = this.ghostOk ? mats().ghostOk : mats().ghostBad; this.ghost.traverse((o) => { if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).material = m; });
    return why;
  }
  ghostRotSnapped = 0;
  validate(def: StructDef, x: number, y: number, z: number, rot: number, canAfford: boolean, techOk: boolean): string {
    if (!techOk) return 'Нужна технология'; if (!canAfford) return 'Не хватает ресурсов';
    if (def.limit && this.list.filter((s) => s.def.id === def.id).length >= def.limit) return 'Можно построить только одно';
    if (def.needsTerritory && def.id !== 'banner' && !this.inTerritory(x, z)) return this.banner ? 'Вне территории аванпоста' : 'Сначала установите Знамя аванпоста';
    const ground = this.hf.at(x, z); const water = ground < 0.2 && !['platform', 'bridge', 'stakes'].includes(def.id);
    if (water) return 'Нельзя строить в воде (используйте платформу)';
    if (def.snap !== 'edge' && !def.walkTop && this.hf.slope(x, z) > 0.75 && y - ground < 0.2) return 'Слишком крутой склон';
    const r = Math.max(def.size[0], def.size[2]) * 0.42;
    if (def.blocks !== false && this.isBlockedByWorld(x, z, r * 0.8)) return 'Мешают деревья или камни';
    for (const s of this.list) { if (s.def.blocks === false && def.blocks === false && s.def.id !== def.id) continue;
      const d = Math.hypot(s.x - x, s.z - z); const same = Math.abs(s.y - y) < 1.5;
      if (!same) continue; const rr = Math.max(s.def.size[0], s.def.size[2]) * 0.42;
      if (def.snap === 'edge' && s.def.snap === 'edge') { if (d < 0.5) return 'Место занято'; continue; }
      if (def.walkTop !== undefined && s.def.walkTop !== undefined && d > 1.2) continue;
      if (d < (r + rr) * 0.7) return 'Место занято'; }
    return '';
  }
  // ---------------- lifecycle ----------------
  place(id: string, x: number, y: number, z: number, rot: number, built = 0, hp?: number): Structure {
    const def = STRUCTURES[id]; const obj = structureModel(id); obj.position.set(x, y, z); obj.rotation.y = rot; this.group.add(obj);
    const s: Structure = { uid: this.uid++, def, x, y, z, rot, hp: 0, maxHp: def.hp * this.hpMul, built, obj, cooldown: 0, uses: id === 'spike_trap' ? 3 : id === 'fire_trap' ? 5 : id === 'snare' ? 2 : id === 'stakes' ? 12 : 0, powered: false, fire: 0 };
    s.hp = hp ?? (built >= 1 ? s.maxHp : s.maxHp * 0.1);
    if (def.blocks !== false) { s.body = { x, z, r: 0, kind: 'struct', ref: s, y0: y - 0.5, y1: y + def.size[1], box: { hw: def.size[0] / 2, hd: Math.max(0.25, def.size[2] / 2), rot: -rot } };
      if (id === 'tower' || id === 'hut' || id === 'catapult' || id === 'workshop' || id === 'workshop2') s.body.box = { hw: def.size[0] / 2 * 0.85, hd: def.size[2] / 2 * 0.85, rot: -rot };
      this.hash.insert(s.body); }
    if (id === 'tower') { s.body!.y1 = y + 4.0; } // can stand on top
    if (id === 'storage') s.storage = new Inventory(30); if (id === 'hut') s.storage = new Inventory(8);
    const st = stationOf(id); if (st) s.station = { kind: st.kind, level: st.level, queue: [], output: new Inventory(8), fuel: id === 'smelter' ? 0 : 1, powered: false };
    if (id === 'gate') { const d = structureModel('gate_door'); obj.add(d); s.door = d; }
    if (id === 'turret' || id === 'turret2' || id === 'gun_turret') { const h = structureModel(id + '_head'); h.position.y = 1.35; obj.add(h); s.head = h; s.ammo = new Inventory(2); }
    if (id === 'catapult') { const a = structureModel('catapult_arm'); a.position.set(0, 2.4, 0); a.rotation.x = -0.9; obj.add(a); s.arm = a; s.ammo = new Inventory(2); }
    if (id === 'campfire' || id === 'torch_post' || id === 'lamp' || id === 'smelter' || id === 'fire_trap') {
      const col = id === 'lamp' ? 0xcfefff : 0xff9a40; const L = new THREE.PointLight(col, 0, id === 'lamp' ? 26 : 18, 1.7); L.position.y = id === 'lamp' ? 3.1 : id === 'torch_post' ? 2.5 : 0.8; obj.add(L); s.light = L;
      if (id !== 'lamp') { const f = new THREE.Mesh(new THREE.ConeGeometry(id === 'campfire' ? 0.35 : 0.14, id === 'campfire' ? 0.9 : 0.45, 7), mats().fire); f.position.y = L.position.y - 0.1; f.name = 'flame'; f.visible = id !== 'fire_trap'; obj.add(f); }
    }
    this.setBuiltVisual(s); this.list.push(s); return s;
  }
  private setBuiltVisual(s: Structure) { const k = 0.25 + 0.75 * Math.min(1, s.built); s.obj.scale.set(1, k, 1);
    s.obj.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && m.material !== mats().fire) { m.castShadow = s.built >= 1; } }); }
  remove(s: Structure) { this.group.remove(s.obj); if (s.body) this.hash.remove(s.body); this.list.splice(this.list.indexOf(s), 1); }
  /** returns true if destroyed */
  damage(s: Structure, amount: number): boolean { s.hp -= amount; if (s.hp <= 0) { if (s.def.id === 'banner') { s.hp = 1; return false; } this.remove(s); return true; } return false; }
  repairCost(s: Structure): Cost { const f = 1 - s.hp / s.maxHp; const c: Cost = {}; for (const k in s.def.cost) if (k !== 'notes') { const v = Math.ceil(s.def.cost[k] * f * 0.4); if (v > 0) c[k] = v; } return c; }
  refund(s: Structure): Cost { const c: Cost = {}; for (const k in s.def.cost) if (k !== 'notes') c[k] = Math.floor(s.def.cost[k] * 0.5 * (s.hp / s.maxHp)); return c; }
  upgrade(s: Structure): Structure { const to = s.def.upgradeTo!; const keep = { storage: s.storage, station: s.station, ammo: s.ammo }; this.remove(s);
    const n = this.place(to, s.x, s.y, s.z, s.rot, 0); if (keep.storage && n.storage) n.storage = keep.storage; if (keep.station && n.station) { n.station.queue = keep.station.queue; n.station.output = keep.station.output; n.station.fuel = keep.station.fuel; }
    if (keep.ammo && n.ammo) n.ammo = keep.ammo; return n; }
  nearestTo(x: number, z: number, rad: number, filter?: (s: Structure) => boolean) { let best: Structure | null = null, bd = rad; for (const s of this.list) { if (filter && !filter(s)) continue; const d = Math.hypot(s.x - x, s.z - z) - Math.max(s.def.size[0], s.def.size[2]) * 0.4; if (d < bd) { bd = d; best = s; } } return best; }
  /** power balance: generators supply, consumers by priority (turrets > lamps > workshop) */
  power(fuelOk: (s: Structure) => boolean) {
    let supply = 0, demand = 0; for (const s of this.list) { if (s.built < 1 || !s.def.power) continue; if (s.def.power < 0) { if (fuelOk(s)) supply += -s.def.power; } else demand += s.def.power; }
    let left = supply; const cons = this.list.filter((s) => s.built >= 1 && (s.def.power ?? 0) > 0).sort((a, b) => prio(b) - prio(a));
    for (const s of cons) { s.powered = left >= s.def.power!; if (s.powered) left -= s.def.power!; if (s.station) s.station.powered = s.powered; }
    return { supply, demand };
  }
  update(dt: number, time: number, playerPos: THREE.Vector3, night: number, buildMul: number) {
    for (const s of this.list) {
      if (s.built < 1) { if (Math.hypot(s.x - playerPos.x, s.z - playerPos.z) < 16) { s.built = Math.min(1, s.built + (dt / s.def.buildTime) * buildMul); s.hp = Math.max(s.hp, s.maxHp * s.built); this.setBuiltVisual(s); } }
      if (s.door) { const tgt = s.open ? -1.6 : 0; s.door.rotation.y += (tgt - s.door.rotation.y) * Math.min(1, dt * 5); if (s.body) s.body.box!.hw = s.open ? 0.15 : 1; }
      if (s.light) { const on = s.def.id === 'lamp' ? s.powered : s.def.id === 'fire_trap' ? s.fire > 0 : s.def.id === 'smelter' ? (s.station!.fuel > 0 && s.station!.queue.length > 0) : true;
        const base = s.def.id === 'campfire' ? 7 : s.def.id === 'lamp' ? 9 : 4; s.light.intensity = on && s.built >= 1 ? base * (0.4 + night * 0.9) * (0.85 + Math.sin(time * 13 + s.uid) * 0.08 + Math.sin(time * 7.3) * 0.07) : 0;
        const fl = s.obj.getObjectByName('flame'); if (fl) { fl.visible = on && s.built >= 1; fl.scale.y = 0.85 + Math.sin(time * 15 + s.uid) * 0.15; } }
      if (s.fire > 0) { s.fire -= dt; this.damage(s, dt * 6); }
    }
  }
  serialize() { return this.list.map((s) => ({ id: s.def.id, x: s.x, y: s.y, z: s.z, r: s.rot, hp: Math.round(s.hp), b: s.built, st: s.storage?.serialize(), q: s.station ? { q: s.station.queue, o: s.station.output.serialize(), f: s.station.fuel } : undefined, a: s.ammo?.serialize(), u: s.uses, t: s.trophy, g: s.grow })); }
  restore(arr: any[]) { for (const s of [...this.list]) this.remove(s); for (const d of arr) { const s = this.place(d.id, d.x, d.y, d.z, d.r, d.b, d.hp); if (d.st && s.storage) s.storage.restore(d.st);
    if (d.q && s.station) { s.station.queue = d.q.q; s.station.output.restore(d.q.o); s.station.fuel = d.q.f; } if (d.a && s.ammo) s.ammo.restore(d.a); s.uses = d.u ?? s.uses; s.trophy = d.t; s.grow = d.g; } }
}
const prio = (s: Structure) => (s.def.id === 'gun_turret' ? 3 : s.def.id === 'lamp' ? 2 : 1);
