// First-person survivor: movement over terrain and structures, swimming, stamina, hunger/thirst, damage, fall, noise emission.
import * as THREE from 'three';
import { HeightField, SEA, riverQuery } from '../world/IslandData';
import { SpatialHash, Body, resolveCircle } from '../core/SpatialHash';
import { SURVIVAL } from '../config/balance';
import { Input } from './Input';
import { clamp } from '../core/rng';

export interface Surface { x: number; z: number; hw: number; hd: number; rot: number; y: number }
export class Player {
  pos = new THREE.Vector3(30, 3, 505); vel = new THREE.Vector3(); yaw = Math.PI; pitch = -0.05; onGround = true; swimming = false;
  hp = SURVIVAL.maxHp; stamina = SURVIVAL.maxStamina; hunger = 85; thirst = 85; armor = 0; staminaMul = 1; speedMul = 1; dead = false;
  eye = 1.65; radius = 0.4; noise = 0; bob = 0; crouch = false; lastHurt = 0; hurtDir = 0; fallStartY = 0; inShelter = false; wading = false;
  constructor(public cam: THREE.PerspectiveCamera, private hf: HeightField, private colliders: SpatialHash<Body>[], private surfaces: () => Surface[]) {}
  groundAt(x: number, z: number, fromY: number) {
    let g = this.hf.at(x, z);
    for (const s of this.surfaces()) {
      const c = Math.cos(-s.rot), sn = Math.sin(-s.rot); const lx = (x - s.x) * c - (z - s.z) * sn, lz = (x - s.x) * sn + (z - s.z) * c;
      if (Math.abs(lx) <= s.hw + 0.2 && Math.abs(lz) <= s.hd + 0.2 && s.y <= fromY + 0.65 && s.y > g) g = s.y;
    }
    return g;
  }
  update(dt: number, input: Input, opts: { pathBoost: boolean; locked: boolean; time: number }) {
    if (this.dead) return;
    const [ax, az] = opts.locked ? [0, 0] : input.axis();
    this.yaw -= input.lookX; this.pitch = clamp(this.pitch - input.lookY, -1.45, 1.45);
    this.crouch = input.held('KeyC') && false; // C is craft; crouch on Ctrl
    this.crouch = input.held('ControlLeft');
    const wantRun = (input.held('ShiftLeft') || input.touchSprint) && az < 0 && this.stamina > 2 && !this.crouch;
    let speed = (this.crouch ? 2 : wantRun ? 7.4 : 4.4) * this.speedMul * (opts.pathBoost ? 1.2 : 1);
    if (this.hunger <= 0 || this.thirst <= 0) speed *= 0.8;
    const sinY = Math.sin(this.yaw), cosY = Math.cos(this.yaw);
    const wx = (ax * cosY + az * sinY), wz = (-ax * sinY + az * cosY);
    const ground = this.groundAt(this.pos.x, this.pos.z, this.pos.y);
    // water: sea or river
    const rq = riverQuery(this.pos.x, this.pos.z); const waterY = rq.d < rq.w ? rq.surf : SEA;
    const depth = waterY - ground; this.swimming = depth > 1.35; this.wading = depth > 0.25 && !this.swimming;
    if (this.swimming) speed *= 0.55; else if (this.wading) speed *= 0.8;
    const accel = this.onGround || this.swimming ? 12 : 2.5;
    this.vel.x += (wx * speed - this.vel.x) * Math.min(1, accel * dt); this.vel.z += (wz * speed - this.vel.z) * Math.min(1, accel * dt);
    if (wantRun && Math.hypot(ax, az) > 0.1) this.stamina -= SURVIVAL.staminaRun * dt; else this.stamina += SURVIVAL.staminaRegen * this.staminaMul * dt * (this.hunger > 20 ? 1 : 0.5);
    this.stamina = clamp(this.stamina, 0, SURVIVAL.maxStamina);
    if (this.swimming) { this.vel.y += ((waterY - 1.2 - this.pos.y) * 3 - this.vel.y) * dt * 3; if (input.held('Space')) this.vel.y = 2; }
    else {
      this.vel.y -= 22 * dt;
      if ((input.hit('Space')) && this.onGround && this.stamina > SURVIVAL.jumpCost) { this.vel.y = 7.2; this.stamina -= SURVIVAL.jumpCost; this.onGround = false; this.fallStartY = this.pos.y; }
    }
    const nx = this.pos.x + this.vel.x * dt, nz = this.pos.z + this.vel.z * dt;
    // slope limit
    const ng = this.groundAt(nx, nz, this.pos.y); const tooSteep = ng - ground > 0.9 && this.onGround && ng > this.pos.y + 0.6;
    if (!tooSteep) { this.pos.x = nx; this.pos.z = nz; } else { this.vel.x *= -0.1; this.vel.z *= -0.1; }
    // colliders
    for (const h of this.colliders) for (const b of h.query(this.pos.x, this.pos.z, 4)) {
      if (b.y1 !== undefined && (this.pos.y > b.y1 - 0.2 || this.pos.y + 1.7 < (b.y0 ?? -1e9))) continue;
      const r = resolveCircle(this.pos.x, this.pos.z, this.radius, b); if (r) { this.pos.x = r[0]; this.pos.z = r[1]; }
    }
    this.pos.y += this.vel.y * dt;
    const g2 = this.groundAt(this.pos.x, this.pos.z, this.pos.y);
    if (this.pos.y <= g2) {
      if (!this.onGround && !this.swimming) { const fall = this.fallStartY - g2; if (fall > 5) this.hurt((fall - 5) * 9, null, opts.time); }
      this.pos.y = g2; this.vel.y = 0; this.onGround = true;
    } else if (this.pos.y > g2 + 0.25) { if (this.onGround) this.fallStartY = this.pos.y; this.onGround = false; }
    if (this.onGround && this.pos.y - g2 < 0.6 && this.vel.y <= 0) this.pos.y = g2; // stick to stairs/slopes
    if (this.swimming) this.fallStartY = this.pos.y;
    // world bounds
    const R = Math.hypot(this.pos.x, this.pos.z); if (R > 760) { this.pos.x *= 760 / R; this.pos.z *= 760 / R; }
    // survival
    this.hunger = Math.max(0, this.hunger - SURVIVAL.hungerRate * dt * (wantRun ? 1.6 : 1));
    this.thirst = Math.max(0, this.thirst - SURVIVAL.thirstRate * dt * (wantRun ? 1.6 : 1));
    if (this.hunger <= 0 || this.thirst <= 0) this.hp -= SURVIVAL.starveDmg * dt;
    else if (this.hunger > 50 && this.thirst > 50 && opts.time - this.lastHurt > 8) this.hp = Math.min(SURVIVAL.maxHp, this.hp + dt * (this.inShelter ? 1.2 : 0.5));
    if (this.hp <= 0) { this.hp = 0; this.dead = true; }
    // noise level (heard by AI)
    const sp = Math.hypot(this.vel.x, this.vel.z); this.noise = this.crouch ? sp * 0.6 : sp > 6 ? 18 : sp > 1 ? 8 : 1;
    // camera
    this.bob += sp * dt * 1.8; const bobY = this.onGround ? Math.sin(this.bob * 2) * 0.04 * Math.min(1, sp / 4) : 0;
    const eyeH = this.swimming ? 0.35 : this.crouch ? 1.05 : this.eye;
    this.cam.position.set(this.pos.x, this.pos.y + eyeH + bobY, this.pos.z);
    this.cam.rotation.set(this.pitch, this.yaw, Math.sin(this.bob) * 0.004 * Math.min(1, sp / 4), 'YXZ');
  }
  forward(out = new THREE.Vector3()) { return this.cam.getWorldDirection(out); }
  hurt(amount: number, from: THREE.Vector3 | null, time: number) {
    if (this.dead) return; const a = amount * (1 - this.armor); this.hp -= a; this.lastHurt = time;
    if (from) this.hurtDir = Math.atan2(from.x - this.pos.x, from.z - this.pos.z) - this.yaw;
    if (this.hp <= 0) { this.hp = 0; this.dead = true; }
  }
  eat(f: { hunger: number; thirst: number; hp: number }) { this.hunger = clamp(this.hunger + f.hunger, 0, 100); this.thirst = clamp(this.thirst + f.thirst, 0, 100); this.hp = clamp(this.hp + f.hp, 1, SURVIVAL.maxHp); }
}
