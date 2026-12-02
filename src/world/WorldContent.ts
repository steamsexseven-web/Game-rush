import * as THREE from 'three';
import { InstancedAsset } from '../engine/InstancePool';
import { mats } from '../engine/Materials';
import { GeoBuilder } from '../engine/GeoBuilder';
import { buildObstacle, OBSTACLE_SPECS, type StaticObstacleKind } from '../obstacles/ObstacleFactory';
import { createVehicle, VEHICLE_SPECS, type Vehicle, type VehicleType } from '../traffic/VehicleFactory';
import { buildPowerModel, POWER_IDS, type PowerId } from '../powerups/PowerUps';
import { TrackGenerator, type Row } from './TrackGenerator';
import { LANES, makeRng, type Rng } from '../core/constants';

export interface Collider {
  id: number; x: number; w: number; y0: number; y1: number; z: number; d: number;
  soft: boolean; walkable: boolean; kind: string; action: 'jump' | 'slide' | 'lane';
  ramp?: { zLow: number; zHigh: number; h: number };
  hit: boolean; passed: boolean; roof?: boolean; onTop?: boolean;
  slot?: { asset: InstancedAsset; id: number }; vehicle?: ActiveVehicle;
}
interface ActiveVehicle { v: Vehicle; type: VehicleType; zm: number; vz: number; lane: number; facing: number; collider: Collider; moving: boolean; lastZ: number; honked: boolean; axles: THREE.Mesh[] }
export interface Coin { x: number; y: number; z: number; alive: boolean; vx: number; vy: number; vz: number; magnet: boolean; kind: 'coin' | 'gem' | 'letter'; letter?: string; mesh?: THREE.Object3D }
export interface Pickup { id: PowerId; group: THREE.Group; x: number; y: number; z: number; alive: boolean; t: number }

const m4 = new THREE.Matrix4(); const q = new THREE.Quaternion(); const v3 = new THREE.Vector3(); const one = new THREE.Vector3(1, 1, 1); const UP = new THREE.Vector3(0, 1, 0);
const COIN_CAP = 320;
const LETTERS = ['S', 'L', 'I', 'M', 'E'];

export class WorldContent {
  readonly group = new THREE.Group();
  colliders: Collider[] = [];
  coins: Coin[] = [];
  pickups: Pickup[] = [];
  private obstacleAssets = new Map<StaticObstacleKind, InstancedAsset>();
  private vehiclePool = new Map<VehicleType, Vehicle[]>();
  private vehicles: ActiveVehicle[] = [];
  private coinMesh: THREE.InstancedMesh;
  private pickupPool = new Map<PowerId, THREE.Group[]>();
  private gemPool: THREE.Object3D[] = []; private letterPool = new Map<string, THREE.Object3D>();
  private gen!: TrackGenerator;
  private rng!: Rng;
  private nextId = 1;
  private nextPowerAt = 0; private nextGemAt = 0; private nextLetterAt = 0; letterIndex = 0;
  private t = 0;
  onHonk: ((x: number, dist: number) => void) | null = null;
  onDust: ((x: number, z: number) => void) | null = null;

  constructor(scene: THREE.Scene) {
    scene.add(this.group);
    const m = mats();
    for (const kind of Object.keys(OBSTACLE_SPECS) as StaticObstacleKind[]) {
      const g = buildObstacle(kind);
      const parts = Object.entries(g).map(([layer, geo]) => ({ geo: geo!, mat: layer === 'emissive' ? m.emissive : layer === 'metal' ? m.metal : layer === 'glass' ? m.glass : m.gloss }));
      this.obstacleAssets.set(kind, new InstancedAsset('ob_' + kind, parts, kind === 'ramp' ? 8 : 26, this.group));
    }
    // Slime Coin: thick rim, embossed crown on both faces
    const cb = new GeoBuilder();
    cb.cyl(0.42, 0.42, 0.11, '#ffffff', 0, 0, 0, 28, { rx: Math.PI / 2 });
    cb.torus(0.4, 0.05, '#ffffff', 0, 0, 0, {});
    for (const s of [-1, 1]) {
      cb.box(0.34, 0.08, 0.04, '#ffffff', 0, -0.1, s * 0.06);
      for (const x of [-0.13, 0, 0.13]) cb.cone(0.06, x === 0 ? 0.24 : 0.18, '#ffffff', x, x === 0 ? 0.06 : 0.03, s * 0.06, 4);
    }
    this.coinMesh = new THREE.InstancedMesh(cb.build().body!, m.coin, COIN_CAP);
    this.coinMesh.frustumCulled = false; this.coinMesh.castShadow = true;
    this.group.add(this.coinMesh);
    for (let i = 0; i < COIN_CAP; i++) this.coins.push({ x: 0, y: 0, z: 0, alive: false, vx: 0, vy: 0, vz: 0, magnet: false, kind: 'coin' });
    for (const id of POWER_IDS) this.pickupPool.set(id, [buildPowerModel(id), buildPowerModel(id)]);
    for (let i = 0; i < 2; i++) {
      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 0), new THREE.MeshStandardMaterial({ color: 0xb45cff, emissive: 0x6a1aff, emissiveIntensity: 0.6, metalness: 0.3, roughness: 0.1 }));
      gem.scale.y = 1.4; this.gemPool.push(gem);
    }
    for (const L of LETTERS) {
      const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d')!;
      g.fillStyle = '#7be35a'; g.beginPath(); g.arc(64, 64, 60, 0, Math.PI * 2); g.fill(); g.lineWidth = 8; g.strokeStyle = '#fff'; g.stroke();
      g.fillStyle = '#ffffff'; g.font = 'bold 84px "Arial Black", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(L, 64, 70);
      const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
      const sp = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.12, 24), [new THREE.MeshStandardMaterial({ color: 0x4cc23e }), new THREE.MeshStandardMaterial({ map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.25 }), new THREE.MeshStandardMaterial({ map: tex })]);
      sp.rotation.x = Math.PI / 2; const holder = new THREE.Group(); holder.add(sp);
      this.letterPool.set(L, holder);
    }
  }

  reset(seed: number) {
    for (const c of [...this.colliders]) this.removeCollider(c);
    this.colliders = []; this.vehicles = [];
    this.coins.forEach((c) => { c.alive = false; if (c.mesh) { c.mesh.removeFromParent(); c.mesh = undefined; } });
    this.pickups.forEach((p) => p.group.removeFromParent()); this.pickups = [];
    this.gen = new TrackGenerator(seed, 70);
    this.rng = makeRng(seed + 7);
    this.nextPowerAt = 260; this.nextGemAt = 900 + this.rng.range(0, 600); this.nextLetterAt = 450; this.letterIndex = 0;
    // opening coin line so the first seconds feel rewarding
    for (let i = 0; i < 10; i++) this.addCoin(LANES[1], 0.9, -18 - i * 2.6);
  }

  // ------------------------------------------------------------------ spawning
  update(dt: number, playerZ: number, playerX: number, speed: number) {
    this.t += dt;
    const dist = -playerZ;
    const rows = this.gen.generate(dist + 230, dist, speed);
    for (const r of rows) this.spawnRow(r);
    // moving vehicles: position is a function of player progress so they meet exactly at the validated row
    for (const av of this.vehicles) {
      const c = av.collider;
      let zc = c.z;
      if (av.moving) {
        const tMeet = (playerZ - av.zm) / Math.max(1, speed);
        const front = av.zm - av.vz * tMeet;
        zc = front - VEHICLE_SPECS[av.type].length / 2;
        const dz = zc - av.lastZ;
        av.axles.forEach((a) => (a.rotation.x += dz / VEHICLE_SPECS[av.type].wheelR));
        if (!av.honked && Math.abs(zc - playerZ) < 30 && Math.abs(c.x - playerX) < 1.2) { av.honked = true; this.onHonk?.(c.x - playerX, Math.abs(zc - playerZ)); }
        if (Math.random() < dt * 4) this.onDust?.(c.x + (Math.random() - 0.5) * 2, zc - VEHICLE_SPECS[av.type].length / 2);
        av.lastZ = zc;
        av.v.group.position.z = zc; c.z = zc;
      }
    }
    // despawn behind the camera
    for (let i = this.colliders.length - 1; i >= 0; i--) {
      const c = this.colliders[i];
      if (c.z - c.d / 2 > playerZ + 14) this.removeCollider(c);
    }
    for (const c of this.coins) if (c.alive && c.z > playerZ + 10) this.killCoin(c);
    for (let i = this.pickups.length - 1; i >= 0; i--) { const p = this.pickups[i]; if (!p.alive || p.z > playerZ + 10) { p.group.removeFromParent(); this.pickups.splice(i, 1); } }
  }

  private spawnRow(r: Row) {
    const z = -r.d;
    const usedCoinLane = this.rng.int(0, 2);
    r.lanes.forEach((cell, lane) => {
      const x = LANES[lane];
      switch (cell) {
        case 'J': this.addStatic(this.rng.pick(['barrier', 'cones', 'crates', 'manhole', 'barrier'] as StaticObstacleKind[]), x, z); break;
        case 'S': this.addStatic('overhead', x, z); break;
        case 'B': this.addStatic(this.rng.pick(['roadblock', 'dumpster', 'roadblock'] as StaticObstacleKind[]), x, z); break;
        case 'P': this.addVehicle(this.rng.pick(['car', 'suv', 'van', 'taxi', 'bus', 'truck', 'icecream', 'car'] as VehicleType[]), lane, z, false); break;
        case 'R': {
          const type: VehicleType = this.rng.chance(0.65) ? 'bus' : 'truck';
          const h = VEHICLE_SPECS[type].roof;
          const ramp = this.addStatic('ramp', x, z - 3, h / 3.2);
          ramp.ramp = { zLow: z, zHigh: z - 6, h };
          ramp.y1 = h;
          this.addVehicle(type, lane, z - 6, false);
          break;
        }
        case 'M': this.addVehicle(this.rng.pick(['car', 'taxi', 'bus', 'car', 'suv'] as VehicleType[]), lane, z, true); break;
      }
    });
    // coin trail into a passable lane (arc over jump obstacles, up the ramp and along the roof)
    const order = [usedCoinLane, (usedCoinLane + 1) % 3, (usedCoinLane + 2) % 3];
    const lane = order.find((l) => ['.', 'J', 'R', 'S'].includes(r.lanes[l]));
    if (lane !== undefined && this.rng.chance(0.85)) {
      const cell = r.lanes[lane]; const x = LANES[lane];
      if (cell === 'R') {
        const roofCol = this.colliders[this.colliders.length - 1];
        for (let i = 0; i < 12; i++) { const cz = z + 2 - i * 2.2; const h = cz > z - 6 ? Math.max(0, Math.min(1, (z - cz) / 6)) * (roofCol?.y1 ?? 3.2) : roofCol?.y1 ?? 3.2; this.addCoin(x, h + 0.9, cz); }
      } else if (cell === 'J') {
        for (let i = 0; i < 7; i++) { const k = (i - 3) / 3; this.addCoin(x, 0.9 + (1 - k * k) * 1.5, z + k * 4.5); }
      } else if (cell === 'S') {
        for (let i = 0; i < 6; i++) this.addCoin(x, 0.45, z + 5 - i * 2);
      } else {
        for (let i = 0; i < 7; i++) this.addCoin(x, 0.9, z + 8 - i * 2.4);
      }
    }
    const freeLane = r.lanes.findIndex((c) => c === '.');
    if (freeLane >= 0) {
      if (r.d > this.nextPowerAt) { this.nextPowerAt = r.d + this.rng.range(380, 650); this.addPickup(this.rng.pick(POWER_IDS), LANES[freeLane], z + 9); }
      else if (r.d > this.nextGemAt) { this.nextGemAt = r.d + this.rng.range(1200, 2000); this.addSpecial('gem', LANES[freeLane], z + 9); }
      else if (r.d > this.nextLetterAt) { this.nextLetterAt = r.d + this.rng.range(500, 800); this.addSpecial('letter', LANES[freeLane], z + 9); }
    }
  }

  private addStatic(kind: StaticObstacleKind, x: number, z: number, scaleY = 1): Collider {
    const spec = OBSTACLE_SPECS[kind];
    const asset = this.obstacleAssets.get(kind)!;
    q.setFromAxisAngle(UP, 0);
    m4.compose(v3.set(x, 0, z), q, scaleY === 1 ? one : new THREE.Vector3(1, scaleY, 1));
    const id = asset.alloc(m4);
    const c: Collider = { id: this.nextId++, x, w: spec.w, y0: spec.y0, y1: spec.y1 * scaleY, z, d: spec.d, soft: spec.soft, walkable: spec.walkable, kind, action: spec.action, hit: false, passed: false, slot: id >= 0 ? { asset, id } : undefined };
    this.colliders.push(c);
    return c;
  }

  private addVehicle(type: VehicleType, lane: number, frontZ: number, moving: boolean) {
    let pool = this.vehiclePool.get(type); if (!pool) this.vehiclePool.set(type, (pool = []));
    const v = pool.pop() ?? createVehicle(type, this.rng.int(0, 4));
    const spec = VEHICLE_SPECS[type];
    const facing = moving ? 1 : this.rng.chance(0.5) ? 1 : -1; // +1: faces the player (oncoming)
    v.group.rotation.y = facing > 0 ? 0 : Math.PI;
    const zc = frontZ - spec.length / 2;
    v.group.position.set(LANES[lane], 0, zc);
    this.group.add(v.group);
    const c: Collider = { id: this.nextId++, x: LANES[lane], w: spec.width, y0: 0, y1: spec.roof, z: zc, d: spec.length, soft: false, walkable: !moving, kind: type, action: 'lane', hit: false, passed: false, roof: !moving && spec.roof > 2.4 };
    const av: ActiveVehicle = { v, type, zm: frontZ, vz: moving ? (type === 'bus' ? 6 : 9 + this.rng.range(0, 3)) : 0, lane, facing, collider: c, moving, lastZ: zc, honked: false, axles: v.axles };
    c.vehicle = av;
    this.vehicles.push(av);
    this.colliders.push(c);
  }

  private removeCollider(c: Collider) {
    const i = this.colliders.indexOf(c); if (i >= 0) this.colliders.splice(i, 1);
    if (c.slot) { c.slot.asset.release(c.slot.id); c.slot = undefined; }
    if (c.vehicle) {
      const av = c.vehicle; av.v.group.removeFromParent();
      this.vehiclePool.get(av.type)!.push(av.v);
      const k = this.vehicles.indexOf(av); if (k >= 0) this.vehicles.splice(k, 1);
      c.vehicle = undefined;
    }
  }
  /** Soft obstacles (cones/crates) get knocked away instead of ending the run. */
  smash(c: Collider) { if (c.slot) { c.slot.asset.release(c.slot.id); c.slot = undefined; } c.y1 = -10; c.hit = true; }

  addCoin(x: number, y: number, z: number) {
    const c = this.coins.find((k) => !k.alive && !k.mesh);
    if (!c) return;
    Object.assign(c, { x, y, z, alive: true, vx: 0, vy: 0, vz: 0, magnet: false, kind: 'coin', letter: undefined });
  }
  private addSpecial(kind: 'gem' | 'letter', x: number, z: number) {
    const c = this.coins.find((k) => !k.alive && !k.mesh); if (!c) return;
    let mesh: THREE.Object3D | undefined;
    if (kind === 'gem') mesh = this.gemPool.find((g) => !g.parent);
    else { const L = LETTERS[this.letterIndex % 5]; mesh = this.letterPool.get(L); if (mesh?.parent) mesh = undefined; c.letter = L; }
    if (!mesh) return;
    Object.assign(c, { x, y: 1.2, z, alive: true, magnet: false, kind });
    c.mesh = mesh; mesh.position.set(x, 1.2, z); this.group.add(mesh);
  }
  addPickup(id: PowerId, x: number, z: number) {
    const g = this.pickupPool.get(id)!.find((gg) => !gg.parent); if (!g) return;
    g.position.set(x, 1.2, z); g.scale.setScalar(0.01); this.group.add(g);
    this.pickups.push({ id, group: g, x, y: 1.2, z, alive: true, t: 0 });
  }
  killCoin(c: Coin) { c.alive = false; if (c.mesh) { c.mesh.removeFromParent(); c.mesh = undefined; } }

  /** Per-frame coin spin/bob + magnet attraction; returns collected coins. */
  animateCollectibles(dt: number, px: number, py: number, pz: number, magnet: boolean): Coin[] {
    const got: Coin[] = [];
    const spin = this.t * 3.2;
    q.setFromAxisAngle(UP, spin);
    let i = 0;
    for (const c of this.coins) {
      if (c.alive) {
        if (magnet && !c.magnet && c.z < pz + 2 && c.z > pz - 18) c.magnet = true;
        if (c.magnet) {
          const dx = px - c.x, dy = py + 0.6 - c.y, dz = pz - c.z; const d = Math.hypot(dx, dy, dz) || 1;
          const sp = 26 * dt + d * 6 * dt; c.x += (dx / d) * Math.min(d, sp); c.y += (dy / d) * Math.min(d, sp); c.z += (dz / d) * Math.min(d, sp);
        }
        if (Math.abs(c.x - px) < 0.95 && Math.abs(c.y - (py + 0.6)) < 1.25 && Math.abs(c.z - pz) < 1.0) { got.push({ ...c }); this.killCoin(c); }
      }
      if (c.mesh) { c.mesh.position.set(c.x, c.y + Math.sin(this.t * 3 + c.z) * 0.12, c.z); c.mesh.rotation.y = spin; }
      if (c.alive && !c.mesh) m4.compose(v3.set(c.x, c.y + Math.sin(this.t * 4 + c.z * 0.3) * 0.06, c.z), q, one);
      else m4.makeScale(0, 0, 0);
      this.coinMesh.setMatrixAt(i++, m4);
    }
    this.coinMesh.instanceMatrix.needsUpdate = true;
    for (const p of this.pickups) {
      p.t += dt;
      const pop = Math.min(1, p.t * 3); const s = pop < 1 ? 1.25 * Math.sin(pop * Math.PI * 0.5) : 1 + Math.sin(p.t * 4) * 0.06;
      p.group.scale.setScalar(s);
      p.group.position.y = 1.3 + Math.sin(p.t * 2.5) * 0.18;
      p.group.rotation.y = p.t * 1.8;
      const halo = p.group.getObjectByName('halo'); if (halo) { halo.rotation.x = Math.PI / 2; halo.scale.setScalar(1 + Math.sin(p.t * 5) * 0.1); }
    }
    return got;
  }
  checkPickups(px: number, py: number, pz: number): Pickup | null {
    for (const p of this.pickups) if (p.alive && Math.abs(p.x - px) < 1.1 && Math.abs(p.group.position.y - (py + 0.6)) < 1.5 && Math.abs(p.z - pz) < 1.2) { p.alive = false; return p; }
    return null;
  }
  skyCoins(x: number, z: number, n: number, y = 6.2) { for (let i = 0; i < n; i++) this.addCoin(x, y, z - i * 2.4); }
  get stats() { return { colliders: this.colliders.length, vehicles: this.vehicles.length, coins: this.coins.filter((c) => c.alive).length, rejected: this.gen?.rejected ?? 0 }; }
}
