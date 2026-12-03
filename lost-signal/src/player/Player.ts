import * as THREE from 'three';
import { CELL, NOISE, PLAYER } from '../core/GameConfig';
import type { EventBus } from '../core/EventBus';
import type { PlayerInput } from './PlayerInput';
import type { Settings } from '../systems/SaveManager';

export interface Collider { solidAt(cx: number, cy: number): boolean; }

/** First-person body: acceleration-based movement, circle-vs-grid collision with sliding, stamina, head bob, noise emission. */
export class Player {
  readonly pos = new THREE.Vector3(); readonly vel = new THREE.Vector3();
  yaw = 0; pitch = 0; stamina = PLAYER.staminaMax; eye = PLAYER.eye;
  fovBase = 72; private lean = 0; private breathT = 0; private fovKick = 0;
  private bobT = 0; private stepAcc = 0; private exhausted = false;
  /** 0..1 how loud the player currently is (for HUD + perception). */
  noise = 0; mode: 'still' | 'crouch' | 'walk' | 'run' = 'still';
  frozen = false;
  constructor(public camera: THREE.PerspectiveCamera, private bus: EventBus) {}
  spawn(x: number, z: number, yaw: number) { this.pos.set(x, 0, z); this.vel.set(0, 0, 0); this.yaw = yaw; this.pitch = 0; this.stamina = PLAYER.staminaMax; this.exhausted = false; }
  update(dt: number, input: PlayerInput, col: Collider, s: Settings) {
    const look = input.consumeLook();
    if (!this.frozen) {
      const sens = 0.0022 * s.sensitivity;
      this.yaw -= look.dx * sens; this.pitch -= look.dy * sens * (s.invertY ? -1 : 1);
      this.pitch = Math.max(-1.45, Math.min(1.45, this.pitch));
    }
    let mx = input.move.x, my = input.move.y; const ml = Math.hypot(mx, my); if (ml > 1) { mx /= ml; my /= ml; }
    if (this.frozen) { mx = my = 0; }
    const moving = Math.hypot(mx, my) > 0.1;
    const wantRun = input.run && moving && my > 0.1 && !this.exhausted;
    const crouch = input.crouch;
    this.mode = !moving ? 'still' : crouch ? 'crouch' : wantRun ? 'run' : 'walk';
    const speed = crouch ? PLAYER.crouch : wantRun ? PLAYER.run : PLAYER.walk;
    if (this.mode === 'run') { this.stamina -= PLAYER.staminaRunCost * dt; if (this.stamina <= 0) { this.stamina = 0; this.exhausted = true; } }
    else { this.stamina = Math.min(PLAYER.staminaMax, this.stamina + PLAYER.staminaRegen * dt * (this.mode === 'still' ? 1.6 : 1)); if (this.stamina > PLAYER.staminaMax * 0.35) this.exhausted = false; }
    const fwd = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)), right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    const target = fwd.multiplyScalar(my * speed).add(right.multiplyScalar(mx * speed));
    const k = 1 - Math.exp(-(moving ? PLAYER.accel : PLAYER.decel) * dt * 0.5);
    this.vel.lerp(target, k);
    this.moveAndSlide(this.vel.x * dt, this.vel.z * dt, col);
    // eye height + head bob
    const tEye = crouch ? PLAYER.crouchEye : PLAYER.eye; this.eye += (tEye - this.eye) * Math.min(1, dt * 8);
    const sp = Math.hypot(this.vel.x, this.vel.z);
    this.bobT += dt * sp * (this.mode === 'run' ? 2.3 : 2.6);
    const bobAmp = s.headBob ? Math.min(1, sp / PLAYER.walk) * (this.mode === 'run' ? 0.045 : 0.025) : 0;
    // subtle handheld camera: breathing sway (heavier when out of breath), lean into strafes, FOV push when sprinting
    this.breathT += dt;
    const breathAmp = s.headBob ? (this.exhausted ? 0.012 : 0.0035) : 0;
    const breath = Math.sin(this.breathT * (this.exhausted ? 3.2 : 1.4)) * breathAmp, sway = Math.sin(this.breathT * 0.7) * breathAmp * 0.6;
    this.lean += ((s.headBob ? -mx * 0.014 * Math.min(1, sp / PLAYER.walk) : 0) - this.lean) * Math.min(1, dt * 5);
    this.camera.position.set(this.pos.x, this.eye + Math.sin(this.bobT * 2) * bobAmp + breath * 2, this.pos.z);
    this.camera.rotation.set(this.pitch + breath, this.yaw + sway, (s.headBob ? Math.sin(this.bobT) * bobAmp * 0.25 : 0) + this.lean, 'YXZ');
    const kick = this.mode === 'run' && sp > 3 ? 6 : 0; this.fovKick += (kick - this.fovKick) * Math.min(1, dt * 4);
    const fov = this.fovBase + this.fovKick; if (Math.abs(this.camera.fov - fov) > 0.01) { this.camera.fov = fov; this.camera.updateProjectionMatrix(); }
    // footsteps: noise events at stride cadence, loudness by gait
    this.noise = this.mode === 'run' ? NOISE.run : this.mode === 'walk' ? NOISE.walk : this.mode === 'crouch' ? NOISE.crouch : 0;
    if (sp > 0.4) {
      this.stepAcc += sp * dt;
      const stride = this.mode === 'run' ? 1.5 : this.mode === 'crouch' ? 0.7 : 1.1;
      if (this.stepAcc >= stride) { this.stepAcc = 0; this.bus.emit('sound', { pos: this.pos.clone(), loudness: this.noise, kind: this.mode === 'run' ? 'run' : 'footstep', fromPlayer: true }); }
    }
  }
  private moveAndSlide(dx: number, dz: number, col: Collider) {
    // sub-step to prevent tunnelling, resolve axes separately to slide along walls
    const steps = Math.ceil(Math.max(Math.abs(dx), Math.abs(dz)) / 0.1) || 1;
    for (let i = 0; i < steps; i++) {
      this.pos.x += dx / steps; this.resolve(col); this.pos.z += dz / steps; this.resolve(col);
    }
  }
  private resolve(col: Collider) {
    const r = PLAYER.radius; const cx = Math.floor(this.pos.x / CELL), cz = Math.floor(this.pos.z / CELL);
    for (let y = cz - 1; y <= cz + 1; y++) for (let x = cx - 1; x <= cx + 1; x++) {
      if (!col.solidAt(x, y)) continue;
      const minX = x * CELL, maxX = minX + CELL, minZ = y * CELL, maxZ = minZ + CELL;
      const nx = Math.max(minX, Math.min(this.pos.x, maxX)), nz = Math.max(minZ, Math.min(this.pos.z, maxZ));
      const ddx = this.pos.x - nx, ddz = this.pos.z - nz; const d2 = ddx * ddx + ddz * ddz;
      if (d2 < r * r) {
        if (d2 > 1e-8) { const d = Math.sqrt(d2), push = r - d; this.pos.x += (ddx / d) * push; this.pos.z += (ddz / d) * push; }
        else { // centre inside the box: push out along the shallowest axis
          const pens = [this.pos.x - minX, maxX - this.pos.x, this.pos.z - minZ, maxZ - this.pos.z]; const m = Math.min(...pens);
          if (m === pens[0]) this.pos.x = minX - r; else if (m === pens[1]) this.pos.x = maxX + r; else if (m === pens[2]) this.pos.z = minZ - r; else this.pos.z = maxZ + r;
        }
      }
    }
  }
}
