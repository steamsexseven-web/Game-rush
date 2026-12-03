// Hostile NPCs: the Crimson Masks (painted warriors, ref 5). FSM with patrol, hearing, sight cone, last-known-position search,
// raids that path to the outpost banner, wall breaking, torching, archers, morale & retreat.
import * as THREE from 'three';
import { RAIDERS, RaiderDef } from '../config/balance';
import { Ctx } from '../core/types';
import { Projectiles } from '../defense/Projectiles';
import { mulberry32, clamp } from '../core/rng';
import { Structure } from '../building/Structures';

type RState = 'patrol' | 'investigate' | 'chase' | 'attack' | 'search' | 'return' | 'raid' | 'breach' | 'retreat' | 'dead' | 'snared';
export interface Raider { def: RaiderDef; pos: THREE.Vector3; yaw: number; hp: number; state: RState; t: number; home: THREE.Vector3; target: THREE.Vector3; path: [number, number][] | null; pathT: number;
  lastKnown: THREE.Vector3 | null; obj: THREE.Group; parts: { la: THREE.Object3D; ra: THREE.Object3D; ll: THREE.Object3D; rl: THREE.Object3D }; gait: number; cd: number; raid: boolean; wall: Structure | null; burning: number; slow: number; alerted: number }

const paint = (c: number) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.75 });
function humanoid(def: RaiderDef) {
  const g = new THREE.Group(); const skin = paint(0x7a4a32), white = paint(0xe8e0d0), red = paint(0xa82a22), dark = paint(0x2a1a14);
  const big = def.id === 'brute' || def.id === 'chief' ? 1.25 : 1;
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.22 * big, 0.5, 4, 8), skin); torso.position.y = 1.15; g.add(torso);
  const stripe = new THREE.Mesh(new THREE.CapsuleGeometry(0.225 * big, 0.12, 4, 8), white); stripe.position.y = 1.25; g.add(stripe);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.17 * big, 10, 8), def.id === 'chief' ? red : white); head.position.y = 1.68 * (big > 1 ? 1.05 : 1); g.add(head);
  const eye = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.05, 0.05), dark); eye.position.set(0, head.position.y + 0.02, -0.15); g.add(eye);
  const hair = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.35, 6), red); hair.position.set(0, head.position.y + 0.2, 0.03); g.add(hair);
  const loin = new THREE.Mesh(new THREE.CylinderGeometry(0.24 * big, 0.3 * big, 0.3, 8), dark); loin.position.y = 0.82; g.add(loin);
  const limb = (x: number, y: number, len: number, mat: THREE.Material, r = 0.07) => { const p = new THREE.Group(); p.position.set(x, y, 0); const m = new THREE.Mesh(new THREE.CapsuleGeometry(r * big, len, 3, 6), mat); m.position.y = -len / 2 - 0.05; p.add(m); g.add(p); return p; };
  const la = limb(-0.3 * big, 1.45, 0.5, skin), ra = limb(0.3 * big, 1.45, 0.5, skin), ll = limb(-0.12, 0.8, 0.62, white, 0.08), rl = limb(0.12, 0.8, 0.62, skin, 0.08);
  // weapon
  const w = new THREE.Group(); ra.add(w); w.position.y = -0.6;
  if (def.id === 'archer') { const bow = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.025, 4, 12, Math.PI), paint(0x6a4a2a)); bow.rotation.y = Math.PI / 2; la.add(bow); bow.position.y = -0.6; }
  else if (def.id === 'brute' || def.id === 'chief') { const club = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.05, 1.1, 6), paint(0x4a3020)); club.rotation.x = Math.PI / 2; club.position.z = -0.4; w.add(club); }
  else if (def.id === 'torch') { const t = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.7, 5), paint(0x5a3a1a)); t.rotation.x = Math.PI / 2; t.position.z = -0.3; w.add(t);
    const f = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.3, 6), new THREE.MeshBasicMaterial({ color: 0xff8a20 })); f.position.set(0, 0.0, -0.7); f.rotation.x = -Math.PI / 2; w.add(f); const L = new THREE.PointLight(0xff8030, 3, 10); L.position.z = -0.7; w.add(L); }
  else { const sp = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 2, 5), paint(0x8a6a3a)); sp.rotation.x = Math.PI / 2; sp.position.z = -0.5; w.add(sp); const tip = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.2, 4), paint(0xd0d0d0)); tip.rotation.x = -Math.PI / 2; tip.position.z = -1.55; w.add(tip); }
  g.scale.setScalar(big > 1 ? 1.12 : 1); g.traverse((o) => { if ((o as THREE.Mesh).isMesh) o.castShadow = true; });
  return { g, parts: { la, ra, ll, rl } };
}

export class RaiderSystem {
  list: Raider[] = []; private rng = mulberry32(99); raidActive = false; raidKills = 0; raidSize = 0; lootStolen: Record<string, number> = {};
  constructor(private ctx: Ctx, private scene: THREE.Scene, private proj: Projectiles) {}
  spawn(kind: string, x: number, z: number, raid: boolean) {
    const def = RAIDERS[kind]; const { g, parts } = humanoid(def); const y = this.ctx.hf.at(x, z); g.position.set(x, y, z); this.scene.add(g);
    const r: Raider = { def, pos: new THREE.Vector3(x, y, z), yaw: 0, hp: def.hp * (0.85 + this.ctx.difficulty * 0.15), state: raid ? 'raid' : 'patrol', t: 0, home: new THREE.Vector3(x, y, z), target: new THREE.Vector3(x, y, z), path: null, pathT: 0,
      lastKnown: null, obj: g, parts, gait: 0, cd: 1, raid, wall: null, burning: 0, slow: 0, alerted: 0 };
    this.list.push(r); return r;
  }
  remove(r: Raider) { this.scene.remove(r.obj); this.list.splice(this.list.indexOf(r), 1); }
  hear(x: number, z: number, radius: number) { for (const r of this.list) { if (r.state === 'dead' || r.state === 'chase' || r.state === 'attack' || r.raid) continue; if (Math.hypot(r.pos.x - x, r.pos.z - z) < radius + r.def.hearing * 0.4) { r.lastKnown = new THREE.Vector3(x, 0, z); r.state = 'investigate'; r.t = 20; r.path = null; } } }
  sees(r: Raider) {
    const p = this.ctx.player.pos; const d = r.pos.distanceTo(p); const light = this.ctx.lightAt(p.x, p.z);
    const range = r.def.sight * (0.35 + 0.65 * light) * (this.ctx.player.crouch ? 0.55 : 1) * (1 - this.ctx.rain * 0.3) * (1 - this.ctx.mist * 0.45);
    if (d > range) return false; const ang = Math.atan2(-(p.x - r.pos.x), -(p.z - r.pos.z)); const da = Math.abs(Math.atan2(Math.sin(ang - r.yaw), Math.cos(ang - r.yaw)));
    return da < 1.05 || d < 4 || (d < 12 && this.ctx.player.noise > 10);
  }
  damage(r: Raider, dmg: number, from: THREE.Vector3) {
    if (r.state === 'dead') return; r.hp -= dmg; r.alerted = 1;
    if (r.hp <= 0) { r.state = 'dead'; r.t = 20; this.ctx.sfx('raider_die', r.pos); this.ctx.drop({ ...r.def.drops }, r.pos.clone().setY(r.pos.y + 0.5)); this.ctx.onKill(r.def.id, r.pos); if (r.raid) this.raidKills++;
      // morale: allies nearby may break
      if (this.raidActive && this.raidKills >= Math.ceil(this.raidSize * 0.6)) for (const o of this.list) if (o.raid && o.state !== 'dead' && o.def.id !== 'chief') { o.state = 'retreat'; o.path = null; }
      return; }
    this.ctx.sfx('raider_hurt', r.pos); if (!r.raid || r.state === 'breach' || Math.hypot(from.x - r.pos.x, from.z - r.pos.z) < 20) { r.lastKnown = from.clone(); if (r.state !== 'retreat') { r.state = 'chase'; r.t = 12; } }
    if (r.hp < r.def.hp * 0.2 && r.def.id !== 'chief' && this.rng() < 0.5) { r.state = 'retreat'; r.path = null; }
  }
  private structCost = (x: number, z: number) => { let c = 0; for (const b of this.ctx.structures.hash.query(x, z, 2.2)) { const s = b.ref as Structure; if (s.def.blocks === false) continue; c += s.def.id === 'gate' ? 6 : s.hp / 60; } return c; };
  private planPath(r: Raider, tx: number, tz: number, breakWalls: boolean) { r.path = this.ctx.nav.find(r.pos.x, r.pos.z, tx, tz, breakWalls ? this.structCost : undefined, 9000); r.pathT = 6; }
  update(dt: number) {
    const ctx = this.ctx; const p = ctx.player.pos; const tnow = ctx.time;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const r = this.list[i]; if (r.state === 'dead') { r.t -= dt; r.obj.rotation.x = Math.max(-Math.PI / 2, r.obj.rotation.x - dt * 3); r.obj.position.y = r.pos.y + 0.15; if (r.t <= 0) this.remove(r); continue; }
      const dist = r.pos.distanceTo(p); r.cd -= dt; r.t -= dt; r.pathT -= dt; let speed = 0; const sees = !ctx.player.dead && this.sees(r);
      if (r.burning > 0) { r.burning -= dt; r.hp -= dt * 12; if (r.hp <= 0) { this.damage(r, 1, r.pos); continue; } }
      if (sees && !['retreat', 'snared'].includes(r.state) && (!r.raid || dist < 18)) { if (r.state !== 'chase' && r.state !== 'attack') ctx.sfx('raider_alert', r.pos); r.lastKnown = p.clone(); r.state = dist < r.def.range ? 'attack' : 'chase'; r.t = 10; }
      switch (r.state) {
        case 'patrol': speed = r.def.speed; if (r.t <= 0 || r.pos.distanceTo(r.target) < 2) { r.t = 6 + this.rng() * 8; const a = this.rng() * 6.28, d = 10 + this.rng() * 35; r.target.set(r.home.x + Math.cos(a) * d, 0, r.home.z + Math.sin(a) * d); } break;
        case 'investigate': speed = r.def.speed * 1.4; if (r.lastKnown) r.target.copy(r.lastKnown); if (r.pos.distanceTo(r.target) < 3) { r.state = 'search'; r.t = 12; } if (r.t <= 0) { r.state = 'return'; } break;
        case 'search': speed = r.def.speed; if (r.lastKnown) r.target.set(r.lastKnown.x + Math.sin(tnow * 0.7 + i) * 8, 0, r.lastKnown.z + Math.cos(tnow * 0.6 + i) * 8); if (r.t <= 0) { r.state = r.raid ? 'raid' : 'return'; r.path = null; } break;
        case 'return': speed = r.def.speed; r.target.copy(r.home); if (r.pos.distanceTo(r.home) < 4) { r.state = 'patrol'; r.t = 2; } break;
        case 'chase': speed = r.def.run * (r.slow > tnow ? 0.35 : 1); r.target.copy(r.lastKnown ?? p);
          if (!sees && r.lastKnown && r.pos.distanceTo(r.lastKnown) < 2.5) { r.state = 'search'; r.t = 10; }
          if (r.def.ranged && sees && dist < r.def.range) { r.state = 'attack'; } if (r.t <= 0) { r.state = r.raid ? 'raid' : 'search'; r.t = 8; r.path = null; } break;
        case 'attack': {
          r.yaw = Math.atan2(-(p.x - r.pos.x), -(p.z - r.pos.z)); const inRange = dist < r.def.range;
          if (!inRange || !sees) { r.state = 'chase'; break; }
          if (r.def.ranged && dist < 6) { speed = -r.def.speed; } // keep distance
          if (r.cd <= 0) { r.cd = r.def.rate * (0.85 + this.rng() * 0.3);
            if (r.def.ranged) { const from = r.pos.clone().setY(r.pos.y + 1.5); const tgt = p.clone().setY(p.y + 1.2); const dir = tgt.sub(from); const flight = dir.length() / 40; dir.y += flight * 4.9 * 0.9; dir.x += (this.rng() - 0.5) * 1.2; this.proj.fire('arrow', from, dir, 40, r.def.dmg * ctx.difficulty, 'enemy'); ctx.sfx('bow', r.pos, 0.7); }
            else { ctx.hitPlayer(r.def.dmg * ctx.difficulty, r.pos); ctx.sfx('swing', r.pos); r.parts.ra.rotation.x = -2; } }
          break; }
        case 'raid': case 'breach': {
          const t = ctx.structures.territory(); const bn = ctx.structures.banner;
          if (!t || !bn) { r.state = 'retreat'; break; }
          speed = r.def.run * 0.62 * (r.slow > tnow ? 0.35 : 1);
          if (!r.path || r.pathT <= 0) this.planPath(r, bn.x, bn.z, true);
          // attack whatever blocks the way (walls, gates) or the nearest structure inside territory
          const blocker = ctx.structures.nearestTo(r.pos.x, r.pos.z, r.def.id === 'brute' ? 2.6 : 2.2, (s) => s.def.blocks !== false && s.built > 0.2);
          const inside = Math.hypot(r.pos.x - t.x, r.pos.z - t.z) < t.r * 0.8;
          const tgtS = blocker ?? (inside ? ctx.structures.nearestTo(r.pos.x, r.pos.z, 12, (s) => s.built > 0.2 && s.def.id !== 'path') : null);
          if (tgtS && (blocker || inside)) { r.state = 'breach'; speed = 0; r.yaw = Math.atan2(-(tgtS.x - r.pos.x), -(tgtS.z - r.pos.z));
            if (Math.hypot(tgtS.x - r.pos.x, tgtS.z - r.pos.z) > 3.2) { r.target.set(tgtS.x, 0, tgtS.z); speed = r.def.speed; }
            else if (r.cd <= 0) { r.cd = r.def.rate; r.parts.ra.rotation.x = -2.2; const dmg = r.def.structDmg * ctx.difficulty * (tgtS.def.id === 'wall_stone' && r.def.id === 'torch' ? 0.2 : 1);
              if (r.def.id === 'torch' && !tgtS.def.id.includes('stone') && ctx.rain < 0.4) tgtS.fire = Math.max(tgtS.fire, 8);
              if (tgtS.storage && tgtS.storage.slots.some(Boolean) && this.rng() < 0.3) { const s = tgtS.storage.slots.find(Boolean)!; const k = Math.ceil(s.n * 0.3); tgtS.storage.remove(s.id, k); this.lootStolen[s.id] = (this.lootStolen[s.id] ?? 0) + k; }
              ctx.sfx(tgtS.def.id.includes('stone') ? 'hit_stone' : 'hit_wood', tgtS.obj.position, 0.8); const destroyed = ctx.structures.damage(tgtS, dmg); ctx.structureDamaged(tgtS, r.def.id); if (destroyed) r.path = null; } }
          else { r.state = 'raid'; if (r.path && r.path.length) { const [wx, wz] = r.path[0]; r.target.set(wx, 0, wz); if (Math.hypot(wx - r.pos.x, wz - r.pos.z) < 2.5) r.path.shift(); } else r.target.set(bn.x, 0, bn.z); }
          break; }
        case 'retreat': speed = r.def.run; if (!r.path || r.pathT <= 0) { this.planPath(r, r.home.x, r.home.z, false); } if (r.path && r.path.length) { const [wx, wz] = r.path[0]; r.target.set(wx, 0, wz); if (Math.hypot(wx - r.pos.x, wz - r.pos.z) < 3) r.path.shift(); } else r.target.copy(r.home);
          if (r.pos.distanceTo(r.home) < 10 || dist > 200) { this.remove(r); continue; } break;
        case 'snared': speed = 0; if (r.t <= 0) r.state = r.raid ? 'raid' : 'chase'; break;
      }
      // locomotion
      if (speed !== 0) { const dx = r.target.x - r.pos.x, dz = r.target.z - r.pos.z; const L = Math.hypot(dx, dz);
        if (L > 0.6 || speed < 0) { if (speed > 0) { const want = Math.atan2(-dx, -dz); const d = Math.atan2(Math.sin(want - r.yaw), Math.cos(want - r.yaw)); r.yaw += clamp(d, -dt * 5, dt * 5); }
          let nx = r.pos.x - Math.sin(r.yaw) * speed * dt, nz = r.pos.z - Math.cos(r.yaw) * speed * dt;
          if (ctx.hf.at(nx, nz) < -0.6) { nx = r.pos.x; nz = r.pos.z; r.path = null; }
          for (const b of ctx.colliders.query(nx, nz, 3)) { if (b.box) continue; const ddx = nx - b.x, ddz = nz - b.z, dd = Math.hypot(ddx, ddz), m = b.r + 0.4; if (dd < m && dd > 0.01) { nx = b.x + ddx / dd * m; nz = b.z + ddz / dd * m; } }
          for (const b of ctx.structures.hash.query(nx, nz, 3)) { if (!b.box) continue; const s = b.ref as Structure; if (s.def.blocks === false) continue; const c = Math.cos(-b.box.rot), sn = Math.sin(-b.box.rot); const lx = (nx - b.x) * c - (nz - b.z) * sn, lz = (nx - b.x) * sn + (nz - b.z) * c;
            if (Math.abs(lx) < b.box.hw + 0.4 && Math.abs(lz) < b.box.hd + 0.4) { nx = r.pos.x; nz = r.pos.z; if (r.raid && r.state === 'raid') { r.state = 'breach'; } } }
          // traps
          for (const s of ctx.structures.list) { if (s.built < 1 || !['spike_trap', 'snare', 'fire_trap', 'stakes'].includes(s.def.id) || s.uses <= 0 || s.cooldown > tnow) continue; if (Math.hypot(s.x - nx, s.z - nz) > (s.def.id === 'stakes' ? 1.3 : 1.1)) continue;
            s.cooldown = tnow + 1.2; s.uses--; ctx.sfx('trap', s.obj.position);
            if (s.def.id === 'spike_trap') { this.damage(r, 55, r.pos); r.slow = tnow + 3; } else if (s.def.id === 'snare') { r.state = 'snared'; r.t = 4; } else if (s.def.id === 'fire_trap') { r.burning = 6; this.damage(r, 20, r.pos); } else { this.damage(r, 14, r.pos); }
            if (s.uses <= 0) s.obj.visible = s.def.id !== 'snare'; }
          r.pos.x = nx; r.pos.z = nz; }
        r.gait += dt * Math.abs(speed) * 2.6; }
      r.pos.y = ctx.hf.at(r.pos.x, r.pos.z);
      const sw = Math.sin(r.gait) * 0.7 * (speed ? 1 : 0); r.parts.ll.rotation.x = sw; r.parts.rl.rotation.x = -sw; r.parts.la.rotation.x = -sw * 0.6; r.parts.ra.rotation.x += ((speed ? sw * 0.6 : -0.3) - r.parts.ra.rotation.x) * Math.min(1, dt * 6);
      r.obj.position.copy(r.pos); r.obj.rotation.y = r.yaw;
      if (dist > 420 && !r.raid) this.remove(r);
    }
    if (this.raidActive && !this.list.some((r) => r.raid && r.state !== 'dead')) this.raidActive = false;
  }
  serialize() { return this.list.filter((r) => r.state !== 'dead' && !r.raid).map((r) => [r.def.id, Math.round(r.pos.x), Math.round(r.pos.z), Math.round(r.hp), Math.round(r.home.x), Math.round(r.home.z)]); }
  restore(a: any[]) { for (const [k, x, z, hp, hx, hz] of a) { const r = this.spawn(k, x, z, false); r.hp = hp; r.home.set(hx, 0, hz); } }
}
