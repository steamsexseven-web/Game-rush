// Ecosystem: boars, tapirs, crabs (neutral/prey), jaguars & crocodiles (predators), bird flocks and fish schools.
// Finite-state machines with perception (sight cone + hearing), memory of last known position, day/night behaviour.
import * as THREE from 'three';
import { CREATURES, CreatureDef, DIRECTOR } from '../config/balance';
import { Ctx } from '../core/types';
import { mulberry32, clamp } from '../core/rng';
import { zoneAt, Zone, riverQuery, SEA } from '../world/IslandData';

type State = 'idle' | 'wander' | 'graze' | 'flee' | 'stalk' | 'chase' | 'attack' | 'search' | 'return' | 'dead' | 'charge' | 'snared';
export interface Creature { def: CreatureDef; pos: THREE.Vector3; yaw: number; hp: number; state: State; t: number; target: THREE.Vector3; home: THREE.Vector3; prey?: Creature | null;
  lastKnown: THREE.Vector3 | null; obj: THREE.Group; legs: THREE.Object3D[]; gait: number; atkCd: number; alert: number; slowUntil: number; tracks: number }

const C = (c: number) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.9 });
function quadruped(kind: string): { g: THREE.Group; legs: THREE.Object3D[] } {
  const g = new THREE.Group(); const legs: THREE.Object3D[] = [];
  const spec: Record<string, { body: [number, number, number]; col: number; head: [number, number, number]; leg: number; tail?: number; snout?: number; belly?: number }> = {
    boar: { body: [0.55, 0.5, 1.2], col: 0x3a2e26, head: [0.42, 0.42, 0.5], leg: 0.45, tail: 0.25, snout: 0x6a4a3a },
    tapir: { body: [0.75, 0.7, 1.7], col: 0xb8946a, head: [0.45, 0.5, 0.6], leg: 0.6, snout: 0x8a6a4a },
    jaguar: { body: [0.5, 0.5, 1.5], col: 0x1d1a1c, head: [0.4, 0.38, 0.45], leg: 0.55, tail: 1.1 },
    croc: { body: [0.9, 0.38, 3], col: 0x4a5a32, head: [0.6, 0.3, 1.2], leg: 0.22, tail: 2.2 },
    crab: { body: [0.4, 0.15, 0.3], col: 0xd2502a, head: [0.1, 0.1, 0.1], leg: 0.12 },
  };
  const s = spec[kind]; const m = C(s.col);
  const body = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), m); body.scale.set(s.body[0], s.body[1], s.body[2] / 2); body.position.y = s.leg + s.body[1] * 0.6; g.add(body);
  const head = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), m); head.scale.set(...s.head); head.position.set(0, s.leg + s.body[1] * 0.8, -s.body[2] / 2 - s.head[2] * 0.4); head.name = 'head'; g.add(head);
  if (s.snout) { const sn = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 0.35, 8), C(s.snout)); sn.rotation.x = Math.PI / 2; sn.position.set(0, head.position.y - 0.08, head.position.z - s.head[2] * 0.9); g.add(sn); }
  if (kind === 'boar') for (const x of [-0.12, 0.12]) { const t = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.18, 5), C(0xf0e8d0)); t.position.set(x, head.position.y - 0.12, head.position.z - 0.45); t.rotation.x = -2.2; g.add(t); }
  if (kind === 'jaguar') for (const x of [-0.12, 0.12]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.045, 6, 4), new THREE.MeshBasicMaterial({ color: 0xffd040 })); e.position.set(x, head.position.y + 0.08, head.position.z - 0.38); g.add(e); }
  if (s.tail) { const t = new THREE.Mesh(new THREE.CylinderGeometry(0.03, kind === 'croc' ? 0.3 : 0.06, s.tail, 6), m); t.rotation.x = Math.PI / 2 - (kind === 'jaguar' ? 0.4 : 0); t.position.set(0, body.position.y + (kind === 'jaguar' ? 0.15 : 0), s.body[2] / 2 + s.tail / 2 - 0.1); g.add(t); }
  const lx = s.body[0] * 0.6, lz = s.body[2] * 0.32;
  for (const [x, z] of [[-lx, -lz], [lx, -lz], [-lx, lz], [lx, lz]]) { const piv = new THREE.Group(); piv.position.set(x, s.leg, z);
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.06 + s.body[0] * 0.08, 0.05, s.leg, 6), m); leg.position.y = -s.leg / 2; piv.add(leg); g.add(piv); legs.push(piv); }
  g.traverse((o) => { if ((o as THREE.Mesh).isMesh) o.castShadow = true; });
  return { g, legs };
}

export class Ecosystem {
  list: Creature[] = []; birds: { obj: THREE.Group; c: THREE.Vector3; r: number; a: number; h: number; flee: number; speed: number }[] = [];
  fish: THREE.InstancedMesh; private fishData: { x: number; z: number; a: number; c: [number, number] }[] = []; private rng = mulberry32(77); spawnT = 0;
  constructor(private ctx: Ctx, private scene: THREE.Scene) {
    // bird flocks (white/teal shapes circling palms & cliffs)
    const wing = new THREE.BufferGeometry(); wing.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.3, -0.7, 0.1, 0, 0, 0, -0.3, 0, 0, 0.3, 0.7, 0.1, 0, 0, 0, -0.3], 3)); wing.computeVertexNormals();
    const bm = new THREE.MeshStandardMaterial({ color: 0xf2f2ee, side: THREE.DoubleSide });
    const nests: [number, number][] = [[40, 470], [-120, 380], [300, -150], [-380, 10], [100, -300], [320, 380], [-540, 260], [60, 40], [-120, 200], [200, 220]];
    for (const [cx, cz] of nests) for (let i = 0; i < 6; i++) { const o = new THREE.Group(); const m = new THREE.Mesh(wing, i % 3 ? bm : C(0xd04a2a)); o.add(m); scene.add(o);
      this.birds.push({ obj: o, c: new THREE.Vector3(cx, 0, cz), r: 14 + this.rng() * 20, a: this.rng() * 6.28, h: 18 + this.rng() * 14, flee: 0, speed: 0.4 + this.rng() * 0.3 }); }
    // fish in shallows
    const fg = new THREE.ConeGeometry(0.12, 0.6, 5); fg.rotateX(Math.PI / 2);
    this.fish = new THREE.InstancedMesh(fg, new THREE.MeshStandardMaterial({ color: 0x4aa8c8, metalness: 0.4, roughness: 0.4 }), 140);
    const spots: [number, number][] = [[30, 590], [-100, 560], [140, 560], [360, 440], [-520, 300], [470, 300], [600, 100], [-600, -60]];
    for (let i = 0; i < 140; i++) { const s = spots[i % spots.length]; this.fishData.push({ x: s[0] + (this.rng() - 0.5) * 30, z: s[1] + (this.rng() - 0.5) * 30, a: this.rng() * 6.28, c: s }); }
    scene.add(this.fish);
  }
  spawn(kind: string, x: number, z: number) {
    const def = CREATURES[kind]; const { g, legs } = quadruped(kind); const y = this.ctx.hf.at(x, z); g.position.set(x, y, z); this.scene.add(g);
    const c: Creature = { def, pos: new THREE.Vector3(x, y, z), yaw: this.rng() * 6.28, hp: def.hp, state: 'wander', t: 0, target: new THREE.Vector3(x, y, z), home: new THREE.Vector3(x, y, z), lastKnown: null, obj: g, legs, gait: 0, atkCd: 0, alert: 0, slowUntil: 0, tracks: 0 };
    this.list.push(c); return c;
  }
  remove(c: Creature) { this.scene.remove(c.obj); this.list.splice(this.list.indexOf(c), 1); }
  private pickSpawn(): [string, number, number] | null {
    const p = this.ctx.player.pos; const a = this.rng() * 6.28, d = 90 + this.rng() * 120; const x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d; const h = this.ctx.hf.at(x, z);
    if (h < 1 || this.ctx.hf.slope(x, z) > 0.8) return null; const zone = zoneAt(x, z, h); const night = this.ctx.night > 0.5;
    if (this.ctx.structures.inTerritory(x, z)) return null;
    const r = this.rng();
    if (zone === Zone.Beach) return r < 0.7 ? ['crab', x, z] : ['boar', x, z];
    if (zone === Zone.River && riverQuery(x, z).d < 20 && !this.ctx.safe && r < 0.2) return ['croc', x, z];
    const predators = this.list.filter((c) => c.def.hostile).length;
    if (!this.ctx.safe && predators < DIRECTOR.maxPredators && (zone === Zone.Jungle || zone === Zone.Cliffs || zone === Zone.Hidden) && r < (night ? 0.35 : 0.12)) return ['jaguar', x, z];
    if (zone === Zone.Plains) return r < 0.55 ? ['tapir', x, z] : ['boar', x, z];
    return r < 0.55 ? ['boar', x, z] : ['tapir', x, z];
  }
  hearNoise(x: number, z: number, radius: number) {
    for (const c of this.list) { if (c.state === 'dead') continue; const d = Math.hypot(c.pos.x - x, c.pos.z - z); if (d > radius + c.def.hearing * 0.3) continue;
      if (c.def.hostile) { if (c.state !== 'chase' && c.state !== 'attack') { c.lastKnown = new THREE.Vector3(x, 0, z); c.state = 'search'; c.t = 14; } }
      else if (d < radius) { c.state = 'flee'; c.t = 6; c.target.set(c.pos.x + (c.pos.x - x), 0, c.pos.z + (c.pos.z - z)); } }
    for (const b of this.birds) if (Math.hypot(b.c.x - x, b.c.z - z) < radius * 2) b.flee = 8;
  }
  damage(c: Creature, dmg: number, from: THREE.Vector3) {
    if (c.state === 'dead') return; c.hp -= dmg; c.alert = 1;
    if (c.hp <= 0) { c.state = 'dead'; c.t = 30; this.ctx.drop({ ...c.def.drops }, c.pos.clone().setY(c.pos.y + 0.5)); this.ctx.onKill(c.def.id, c.pos); this.ctx.sfx('animal_die', c.pos); return; }
    this.ctx.sfx(c.def.id === 'jaguar' ? 'growl' : 'grunt', c.pos);
    if (c.def.id === 'boar' || c.def.hostile) { c.state = 'chase'; c.lastKnown = from.clone(); c.t = 12; } else { c.state = 'flee'; c.t = 8; c.target.set(c.pos.x * 2 - from.x, 0, c.pos.z * 2 - from.z); }
  }
  canSeePlayer(c: Creature) {
    const p = this.ctx.player.pos; const d = c.pos.distanceTo(p); const light = this.ctx.lightAt(p.x, p.z);
    let range = c.def.sight * (0.45 + 0.55 * light) * (this.ctx.player.crouch ? 0.6 : 1) * (1 - this.ctx.rain * 0.25) * (1 - this.ctx.mist * 0.4);
    if (c.def.id === 'jaguar') range *= 1 + this.ctx.night * 0.6; // night hunter
    if (d > range) return false; const ang = Math.atan2(p.x - c.pos.x, p.z - c.pos.z); let da = Math.abs(((ang - (c.yaw + Math.PI)) + Math.PI * 3) % (Math.PI * 2) - Math.PI);
    return da < 1.2 || d < 5 || d < this.ctx.player.noise;
  }
  update(dt: number) {
    const ctx = this.ctx; const p = ctx.player.pos;
    this.spawnT -= dt; if (this.spawnT <= 0) { this.spawnT = 3; if (this.list.length < DIRECTOR.maxAnimals) { const s = this.pickSpawn(); if (s) this.spawn(...s); } }
    for (let i = this.list.length - 1; i >= 0; i--) {
      const c = this.list[i]; const dist = c.pos.distanceTo(p);
      if (c.state === 'dead') { c.t -= dt; c.obj.rotation.z = Math.min(Math.PI / 2, c.obj.rotation.z + dt * 4); if (c.t <= 0) this.remove(c); continue; }
      if (dist > 320) { this.remove(c); continue; }
      c.t -= dt; c.atkCd -= dt; let speed = 0;
      const sees = this.canSeePlayer(c);
      // fire / torch deterrence for predators
      const scared = c.def.hostile && ctx.lightAt(p.x, p.z) > 0.8 && ctx.night > 0.4 && c.state !== 'attack';
      switch (c.state) {
        case 'wander': case 'graze': case 'idle':
          speed = c.state === 'wander' ? c.def.speed : 0;
          if (c.t <= 0) { const r = this.rng(); c.state = r < 0.45 ? 'wander' : r < 0.8 ? 'graze' : 'idle'; c.t = 3 + this.rng() * 6; const a = this.rng() * 6.28, d = 8 + this.rng() * 25; c.target.set(c.home.x + Math.cos(a) * d, 0, c.home.z + Math.sin(a) * d); }
          if (c.def.hostile) { if (sees && !ctx.safe && !scared) { c.state = 'stalk'; c.t = 10; ctx.sfx('growl', c.pos, 0.6); }
            else if (c.def.id === 'jaguar') { // hunt prey animals
              const prey = this.list.find((o) => !o.def.hostile && o.state !== 'dead' && o.def.id !== 'crab' && o.pos.distanceTo(c.pos) < 40); if (prey && this.rng() < dt * 0.2) { c.prey = prey; c.state = 'chase'; c.t = 10; } } }
          else if (sees && dist < (c.def.id === 'crab' ? 4 : 12 + ctx.player.noise)) { c.state = 'flee'; c.t = 5; c.target.set(c.pos.x * 2 - p.x, 0, c.pos.z * 2 - p.z); ctx.sfx('grunt', c.pos, 0.4); }
          break;
        case 'flee': speed = c.def.run; if (c.t <= 0) { c.state = 'wander'; c.t = 2; c.home.copy(c.pos); } break;
        case 'stalk': // approach slowly while unseen, then pounce
          speed = c.def.speed * 1.3; c.target.copy(p); if (scared) { c.state = 'flee'; c.t = 6; c.target.set(c.pos.x * 2 - p.x, 0, c.pos.z * 2 - p.z); break; }
          if (dist < 14 || c.t <= 0) { c.state = 'chase'; c.t = 12; ctx.sfx('roar', c.pos); } if (!sees) { c.lastKnown = p.clone(); c.state = 'search'; c.t = 10; } break;
        case 'chase': case 'charge':
          speed = c.def.run * (performance.now() < c.slowUntil ? 0.3 : 1);
          if (c.prey) { if (c.prey.state === 'dead' || c.t <= 0) { c.prey = null; c.state = 'wander'; c.t = 4; break; } c.target.copy(c.prey.pos); c.prey.state = 'flee'; c.prey.t = 3; c.prey.target.set(c.prey.pos.x * 2 - c.pos.x, 0, c.prey.pos.z * 2 - c.pos.z);
            if (c.pos.distanceTo(c.prey.pos) < 2) this.damage(c.prey, 60, c.pos); break; }
          if (sees) { c.lastKnown = p.clone(); c.t = 8; } c.target.copy(c.lastKnown ?? p);
          if (dist < c.def.radius + 1.6 && c.atkCd <= 0) { c.atkCd = 1.3; ctx.hitPlayer(c.def.dmg * ctx.difficulty, c.pos); ctx.sfx(c.def.id === 'boar' ? 'grunt' : 'roar', c.pos); if (c.def.id === 'boar' && this.rng() < 0.5) { c.state = 'flee'; c.t = 3; c.target.set(c.pos.x * 2 - p.x, 0, c.pos.z * 2 - p.z); } }
          if (!sees && c.lastKnown && c.pos.distanceTo(c.lastKnown) < 2) { c.state = 'search'; c.t = 10; }
          if (c.t <= 0 || (c.def.id === 'boar' && dist > 30) || scared) { c.state = 'return'; c.t = 20; }
          if (c.hp < c.def.hp * 0.25 && c.def.hostile) { c.state = 'flee'; c.t = 10; c.target.set(c.pos.x * 2 - p.x, 0, c.pos.z * 2 - p.z); }
          break;
        case 'search': speed = c.def.speed * 1.4; if (c.lastKnown) c.target.set(c.lastKnown.x + Math.sin(c.t) * 6, 0, c.lastKnown.z + Math.cos(c.t) * 6);
          if (sees && !ctx.safe) { c.state = 'chase'; c.t = 10; } if (c.t <= 0) { c.state = 'return'; c.t = 25; c.lastKnown = null; } break;
        case 'return': speed = c.def.speed * 1.2; c.target.copy(c.home); if (c.pos.distanceTo(c.home) < 4 || c.t <= 0) { c.state = 'wander'; c.t = 3; } if (sees && c.def.hostile && !ctx.safe && !scared) { c.state = 'stalk'; c.t = 8; } break;
        case 'snared': speed = 0; if (c.t <= 0) { c.state = c.def.hostile ? 'chase' : 'flee'; c.t = 6; } break;
      }
      // move
      if (speed > 0) {
        const dx = c.target.x - c.pos.x, dz = c.target.z - c.pos.z; const L = Math.hypot(dx, dz);
        if (L > 0.5) { const want = Math.atan2(-dx, -dz); let d = want - c.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); c.yaw += clamp(d, -dt * 4, dt * 4);
          let nx = c.pos.x - Math.sin(c.yaw) * speed * dt, nz = c.pos.z - Math.cos(c.yaw) * speed * dt; const nh = ctx.hf.at(nx, nz);
          const aquatic = c.def.id === 'croc'; if ((!aquatic && nh < SEA - 0.3) || ctx.hf.slope(nx, nz) > 1 || ctx.structures.inTerritory(nx, nz) && !c.def.hostile) { c.yaw += 1.5; c.target.set(c.pos.x + (this.rng() - 0.5) * 30, 0, c.pos.z + (this.rng() - 0.5) * 30); }
          else { for (const b of ctx.colliders.query(nx, nz, 3)) { if (b.box) continue; const ddx = nx - b.x, ddz = nz - b.z, dd = Math.hypot(ddx, ddz), m = b.r + c.def.radius; if (dd < m && dd > 0.01) { nx = b.x + ddx / dd * m; nz = b.z + ddz / dd * m; } }
            for (const b of ctx.structures.hash.query(nx, nz, 3)) { const s = b.ref; if (Math.hypot(nx - b.x, nz - b.z) < 1.4 && c.def.hostile && c.atkCd <= 0) { c.atkCd = 1.5; ctx.structures.damage(s, c.def.dmg); ctx.structureDamaged(s, c.def.id); } if (Math.hypot(nx - b.x, nz - b.z) < 1.2) { nx = c.pos.x; nz = c.pos.z; } }
            c.pos.x = nx; c.pos.z = nz; }
        }
        c.gait += dt * speed * 2.2;
      }
      c.pos.y = ctx.hf.at(c.pos.x, c.pos.z); if (c.def.id === 'croc') c.pos.y = Math.max(c.pos.y, Math.min(riverQuery(c.pos.x, c.pos.z).surf, SEA) - 0.25);
      const sw = speed > 0 ? Math.sin(c.gait) * 0.6 : 0; c.legs.forEach((l, k) => (l.rotation.x = (k === 0 || k === 3 ? sw : -sw)));
      const head = c.obj.getObjectByName('head'); if (head) head.rotation.x = c.state === 'graze' ? 0.5 + Math.sin(c.t * 3) * 0.1 : 0;
      c.obj.position.copy(c.pos); c.obj.rotation.y = c.yaw; c.obj.rotation.z = 0;
      // predator tracks near base -> director uses this as an early sign
      if (c.def.hostile && ctx.structures.territory() && !c.tracks) { const t = ctx.structures.territory()!; if (Math.hypot(c.pos.x - t.x, c.pos.z - t.z) < t.r + 30) c.tracks = 1; }
    }
    // birds
    for (const b of this.birds) { b.flee = Math.max(0, b.flee - dt); b.a += dt * b.speed * (1 + b.flee * 0.4);
      const near = Math.hypot(b.c.x - p.x, b.c.z - p.z) < 25; if (near && ctx.player.noise > 6) b.flee = 6;
      const h = ctx.hf.at(b.c.x, b.c.z) + b.h + b.flee * 4; b.obj.position.set(b.c.x + Math.cos(b.a) * b.r, h + Math.sin(b.a * 3) * 1.5, b.c.z + Math.sin(b.a) * b.r);
      b.obj.rotation.y = -b.a; (b.obj.children[0] as THREE.Mesh).scale.y = 1; b.obj.children[0].rotation.z = Math.sin(performance.now() * 0.02 + b.r) * 0.6; }
    // fish
    const d = new THREE.Object3D(); this.fishData.forEach((f, i) => { const dp = Math.hypot(f.x - p.x, f.z - p.z); f.a += dt * (dp < 6 ? 3 : 0.6) * (i % 2 ? 1 : -1);
      f.x = f.c[0] + Math.cos(f.a + i) * (8 + (i % 7)); f.z = f.c[1] + Math.sin(f.a * 1.3 + i) * (6 + (i % 5)); const depth = ctx.hf.at(f.x, f.z);
      d.position.set(f.x, Math.min(-0.4, depth + 0.6), f.z); d.rotation.y = f.a * (i % 2 ? 1 : -1) + Math.PI / 2; d.scale.setScalar(depth < -0.3 ? 1 : 0.001); d.updateMatrix(); this.fish.setMatrixAt(i, d.matrix); });
    this.fish.instanceMatrix.needsUpdate = true;
  }
  nearestFish(p: THREE.Vector3) { return this.fishData.some((f) => Math.hypot(f.x - p.x, f.z - p.z) < 5); }
  serialize() { return this.list.filter((c) => c.state !== 'dead').map((c) => [c.def.id, Math.round(c.pos.x), Math.round(c.pos.z), Math.round(c.hp)]); }
  restore(a: any[]) { for (const [k, x, z, hp] of a) { const c = this.spawn(k, x, z); c.hp = hp; } }
}
