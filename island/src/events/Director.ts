// Threat director: 10-minute safe period, atmosphere shift, then events chosen from time of day, outpost level, base state,
// history, player location and difficulty. Raids are always telegraphed (drums, signal fires, bell, timer).
import * as THREE from 'three';
import { DIRECTOR } from '../config/balance';
import { Ctx } from '../core/types';
import { RaiderSystem } from '../ai/Raiders';
import { Ecosystem } from '../ai/Creatures';
import { Weather } from '../world/Weather';
import { LANDMARKS } from '../world/IslandData';
import { mulberry32 } from '../core/rng';

export type Phase = 'safe' | 'shift' | 'open';
export interface RaidPlan { at: number; dir: number; comp: string[]; warned: boolean; announced: boolean }
export class Director {
  elapsed = 0; phase: Phase = 'safe'; nextEvent = 120; nextRaid = DIRECTOR.firstRaidAfter; raid: RaidPlan | null = null; raidsSurvived = 0; history: string[] = [];
  shiftAnnounced = false; signFires: THREE.Mesh[] = []; private rng = mulberry32(Date.now() & 0xffff); lastReport: any = null; warnBonus = 0; delayBonus = 0;
  constructor(private ctx: Ctx, private raiders: RaiderSystem, private eco: Ecosystem, private weather: Weather, private scene: THREE.Scene) {}
  get safeLeft() { return Math.max(0, DIRECTOR.safePeriod - this.elapsed); }
  update(dt: number, outpostLevel: number) {
    this.elapsed += dt; const ctx = this.ctx;
    if (this.phase === 'safe' && this.elapsed > DIRECTOR.safePeriod - DIRECTOR.calmFade) {
      this.phase = 'shift'; ctx.notify('Птицы замолкли. Ветер усиливается… Остров меняется.', 'warn'); ctx.sfx('drums_far'); this.weather.set('cloudy', 200);
    }
    if (this.phase === 'shift' && this.elapsed > DIRECTOR.safePeriod) { this.phase = 'open'; ctx.notify('Безопасный период окончен. Хищники и Багровые Маски вышли на охоту.', 'bad'); this.nextEvent = this.elapsed + 40; }
    if (this.phase !== 'open') return;
    // ambient events
    if (this.elapsed > this.nextEvent) { this.nextEvent = this.elapsed + (DIRECTOR.eventInterval[0] + this.rng() * (DIRECTOR.eventInterval[1] - DIRECTOR.eventInterval[0])) / ctx.difficulty; this.randomEvent(outpostLevel); }
    // raids require an outpost; they scale with level, survived raids and difficulty
    const hasBase = !!ctx.structures.banner;
    if (hasBase && !this.raid && !this.raiders.raidActive && this.elapsed > this.nextRaid) this.planRaid(outpostLevel);
    if (this.raid) {
      const left = this.raid.at - this.elapsed;
      if (!this.raid.warned && left < DIRECTOR.raidWarning + this.warnBonus) { this.raid.warned = true; ctx.notify('Слышны барабаны Багровых Масок. Готовьте оборону!', 'bad'); ctx.sfx('drums'); this.lightSignFires(); }
      if (left <= 0) this.launchRaid();
    }
    for (const f of this.signFires) f.scale.y = 0.8 + Math.sin(this.elapsed * 9 + f.id) * 0.2;
  }
  private randomEvent(lvl: number) {
    const ctx = this.ctx; const p = ctx.player.pos; const night = ctx.night > 0.5; const r = this.rng();
    const terr = ctx.structures.territory();
    if (r < 0.2 && terr) { // predator tracks near base
      const a = this.rng() * 6.28; const x = terr.x + Math.cos(a) * (terr.r + 40), z = terr.z + Math.sin(a) * (terr.r + 40); this.eco.spawn('jaguar', x, z);
      ctx.notify('У аванпоста свежие следы ягуара.', 'warn'); this.history.push('tracks');
    } else if (r < 0.4) { // raider patrol
      const a = this.rng() * 6.28, d = 110 + this.rng() * 60; const x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d; if (ctx.hf.at(x, z) < 1) return;
      const n = 2 + Math.min(3, lvl); for (let i = 0; i < n; i++) { const k = i === 0 && lvl > 2 ? 'archer' : this.rng() < 0.6 ? 'scout' : 'warrior'; const rr = this.raiders.spawn(k, x + i * 2, z + i, false); rr.home.set(x, 0, z); }
      ctx.notify('Патруль Багровых Масок замечен поблизости.', 'warn'); this.history.push('patrol');
    } else if (r < 0.55) { this.weather.set(this.rng() < 0.5 ? 'storm' : 'rain', 160 + this.rng() * 120); ctx.notify(this.weather.kind === 'storm' ? 'Надвигается тропический шторм.' : 'Начинается ливень.', 'info'); }
    else if (r < 0.65) { this.weather.set('mist', 160); ctx.notify('Над джунглями поднимается туман.', 'info'); }
    else if (r < 0.8) { // migration: herd of tapirs/boars passes
      const a = this.rng() * 6.28; for (let i = 0; i < 4; i++) this.eco.spawn(this.rng() < 0.5 ? 'tapir' : 'boar', p.x + Math.cos(a) * 70 + i * 3, p.z + Math.sin(a) * 70 + i * 2);
      ctx.notify('Стадо животных мигрирует через долину.', 'info');
    } else if (night) { for (let i = 0; i < 2; i++) this.eco.spawn('jaguar', p.x + 80 * Math.cos(i * 3), p.z + 80 * Math.sin(i * 3)); ctx.notify('Ночью джунгли оживают. Держитесь у огня.', 'warn'); }
    else { ctx.notify('Разведчики сообщают: рудная жила обнажилась после оползня у северных скал.', 'good'); this.history.push('ore'); }
  }
  private planRaid(lvl: number) {
    const d = this.ctx.difficulty; const n = Math.round((3 + lvl * 2 + this.raidsSurvived * 1.5) * d); const comp: string[] = [];
    for (let i = 0; i < Math.min(n, DIRECTOR.maxRaiders); i++) { const r = this.rng(); comp.push(lvl >= 2 && r < 0.2 ? 'archer' : lvl >= 2 && r < 0.32 ? 'torch' : lvl >= 3 && r < 0.45 ? 'brute' : r < 0.7 ? 'warrior' : 'scout'); }
    if (this.raidsSurvived >= 2 && this.raidsSurvived % 2 === 0) comp.push('chief');
    // prefer direction of raider camp, bias by history
    const t = this.ctx.structures.territory()!; const camp = LANDMARKS.find((l) => l.id === 'lm_camp')!; const base = Math.atan2(camp.z - t.z, camp.x - t.x);
    this.raid = { at: this.elapsed + 110 + this.delayBonus, dir: base + (this.rng() - 0.5) * 1.6, comp, warned: false, announced: true };
    this.ctx.notify(`Разведка: Багровые Маски собирают отряд (${comp.length}). Нападение примерно через 2 минуты.`, 'warn');
  }
  private lightSignFires() {
    const t = this.ctx.structures.territory(); if (!t || !this.raid) return; const mat = new THREE.MeshBasicMaterial({ color: 0xff6a20, transparent: true, opacity: 0.85 });
    for (let i = 0; i < 3; i++) { const a = this.raid.dir + (i - 1) * 0.3, d = t.r + 120; const x = t.x + Math.cos(a) * d, z = t.z + Math.sin(a) * d;
      const m = new THREE.Mesh(new THREE.ConeGeometry(1.2, 5, 6), mat); m.position.set(x, this.ctx.hf.at(x, z) + 2.5, z); this.scene.add(m); this.signFires.push(m);
      const L = new THREE.PointLight(0xff7020, 30, 60); L.position.copy(m.position); m.add(L); L.position.set(0, 1, 0); }
  }
  private launchRaid() {
    const t = this.ctx.structures.territory(); const plan = this.raid!; this.raid = null; if (!t) return;
    for (const f of this.signFires) this.scene.remove(f); this.signFires = [];
    this.raiders.raidActive = true; this.raiders.raidKills = 0; this.raiders.raidSize = plan.comp.length; this.raiders.lootStolen = {};
    plan.comp.forEach((k, i) => { let a = plan.dir + (i % 3 - 1) * 0.25, d = t.r + 70 + (i % 4) * 4; let x = t.x + Math.cos(a) * d, z = t.z + Math.sin(a) * d;
      for (let k2 = 0; k2 < 8 && this.ctx.hf.at(x, z) < 0.5; k2++) { a += 0.4; x = t.x + Math.cos(a) * d; z = t.z + Math.sin(a) * d; }
      const r = this.raiders.spawn(k, x, z, true); r.home.set(t.x + Math.cos(plan.dir) * 260, 0, t.z + Math.sin(plan.dir) * 260); });
    this.ctx.notify('РЕЙД! Багровые Маски атакуют аванпост!', 'bad'); this.ctx.sfx('war_horn'); this.history.push('raid');
    this.lastReport = { started: this.elapsed, size: plan.comp.length };
  }
  raidFinished(survived: boolean, destroyed: number, stolen: Record<string, number>) {
    this.raidsSurvived += survived ? 1 : 0; this.nextRaid = this.elapsed + DIRECTOR.raidInterval[0] + this.rng() * (DIRECTOR.raidInterval[1] - DIRECTOR.raidInterval[0]);
    this.lastReport = { ...this.lastReport, survived, destroyed, stolen };
  }
  serialize() { return { e: this.elapsed, ne: this.nextEvent, nr: this.nextRaid, rs: this.raidsSurvived, h: this.history.slice(-20), raid: this.raid }; }
  restore(d: any) { this.elapsed = d.e; this.nextEvent = d.ne; this.nextRaid = d.nr; this.raidsSurvived = d.rs; this.history = d.h ?? []; this.raid = d.raid ?? null;
    this.phase = this.elapsed > DIRECTOR.safePeriod ? 'open' : this.elapsed > DIRECTOR.safePeriod - DIRECTOR.calmFade ? 'shift' : 'safe'; }
}
