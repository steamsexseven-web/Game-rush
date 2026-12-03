// Turrets (ballista / powder turret), catapults and the alarm bell. Turrets need ammo in their tray and have limited range.
import * as THREE from 'three';
import { Structures, Structure } from '../building/Structures';
import { Projectiles } from './Projectiles';
import { Ctx } from '../core/types';
import { RaiderSystem, Raider } from '../ai/Raiders';
import { Ecosystem, Creature } from '../ai/Creatures';

export const TURRET = {
  turret: { range: 32, rate: 2.2, dmg: 34, ammo: 'arrow', speed: 60 },
  turret2: { range: 40, rate: 1.5, dmg: 46, ammo: 'arrow', speed: 70 },
  gun_turret: { range: 44, rate: 1.1, dmg: 70, ammo: 'shot', speed: 140 },
} as Record<string, { range: number; rate: number; dmg: number; ammo: string; speed: number }>;
export const CATAPULT = { min: 12, max: 70, rate: 7, dmg: 90, splash: 5, ammo: 'stone' };

export class Defense {
  bellRinging = 0; dmgMul = 1; rateMul = 1;
  constructor(private ctx: Ctx, private st: Structures, private proj: Projectiles, private raiders: RaiderSystem, private eco: Ecosystem) {}
  private targets(): { pos: THREE.Vector3; ref: Raider | Creature; kind: 'r' | 'c' }[] {
    const out: { pos: THREE.Vector3; ref: Raider | Creature; kind: 'r' | 'c' }[] = [];
    for (const r of this.raiders.list) if (r.state !== 'dead') out.push({ pos: r.pos, ref: r, kind: 'r' });
    for (const c of this.eco.list) if (c.def.hostile && c.state !== 'dead') out.push({ pos: c.pos, ref: c, kind: 'c' });
    return out;
  }
  update(dt: number) {
    const tg = this.targets(); const t = this.ctx.time; const terr = this.st.territory();
    // bell
    const bell = this.st.list.find((s) => s.def.id === 'bell' && s.built >= 1);
    const threat = terr ? tg.some((x) => Math.hypot(x.pos.x - terr.x, x.pos.z - terr.z) < terr.r + 60 && x.kind === 'r') : false;
    if (bell && threat) { if (this.bellRinging <= 0) { this.ctx.sfx('bell', bell.obj.position, 1); this.ctx.notify('Сигнальный колокол: враги у аванпоста!', 'warn'); } this.bellRinging = 6; }
    this.bellRinging -= dt; const bellBoost = bell && this.bellRinging > 0 ? 1.15 : 1;
    for (const s of this.st.list) {
      if (s.built < 1) continue;
      const spec = TURRET[s.def.id];
      if (spec && s.head && s.ammo) {
        if (s.def.id === 'gun_turret' && !s.powered) continue;
        let best: typeof tg[0] | null = null, bd = spec.range; for (const x of tg) { const d = Math.hypot(x.pos.x - s.x, x.pos.z - s.z); if (d < bd) { bd = d; best = x; } }
        if (!best) { s.head.rotation.y += dt * 0.3; continue; }
        const want = Math.atan2(-(best.pos.x - s.x), -(best.pos.z - s.z)) - s.rot; const d = Math.atan2(Math.sin(want - s.head.rotation.y), Math.cos(want - s.head.rotation.y));
        s.head.rotation.y += Math.max(-dt * 3, Math.min(dt * 3, d));
        if (Math.abs(d) < 0.1 && s.cooldown <= t && s.ammo.count(spec.ammo) > 0) {
          s.cooldown = t + spec.rate / (bellBoost * this.rateMul); s.ammo.remove(spec.ammo, 1);
          const from = new THREE.Vector3(s.x, s.y + 1.5, s.z); const to = best.pos.clone().setY(best.pos.y + 1); const dir = to.sub(from); const fl = dir.length() / spec.speed; dir.y += fl * fl * 4.9 * spec.speed / Math.max(1, dir.length()) * 0;
          dir.normalize(); dir.y += fl * 4.9 / spec.speed * 1.0;
          this.proj.fire(spec.ammo === 'shot' ? 'shot' : 'bolt', from, dir, spec.speed, spec.dmg * this.dmgMul, 'turret');
          this.ctx.sfx(spec.ammo === 'shot' ? 'gun' : 'ballista', from, 0.9); if (spec.ammo === 'shot') this.ctx.noise(s.x, s.z, 80, 'combat');
        }
      }
      if (s.def.id === 'catapult' && s.arm && s.ammo) {
        // arm animation recovers after a throw
        s.arm.rotation.x += (-0.9 - s.arm.rotation.x) * Math.min(1, dt * 0.8);
        if (s.cooldown > t || s.ammo.count('stone') <= 0) continue;
        let best: typeof tg[0] | null = null, bd = CATAPULT.max; for (const x of tg) { const d = Math.hypot(x.pos.x - s.x, x.pos.z - s.z); if (d > CATAPULT.min && d < bd) { bd = d; best = x; } }
        if (!best) continue;
        s.cooldown = t + CATAPULT.rate / bellBoost; s.ammo.remove('stone', 1); s.arm.rotation.x = 0.9;
        const from = new THREE.Vector3(s.x, s.y + 4, s.z); const T = 1.6 + bd / 60; const g = 14; const lead = (best.ref as any).yaw !== undefined ? 0 : 0;
        const to = best.pos.clone(); const v = new THREE.Vector3((to.x - from.x) / T, (to.y - from.y + 0.5 * g * T * T) / T, (to.z - from.z) / T + lead);
        this.proj.fire('stone', from, v, v.length(), CATAPULT.dmg * this.dmgMul, 'turret', CATAPULT.splash); this.ctx.sfx('catapult', from, 1);
      }
    }
  }
}
