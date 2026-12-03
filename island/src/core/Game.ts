// Game integrator: owns the renderer, world, systems and the play loop. Implements Ctx for AI/defense/director.
import * as THREE from 'three';
import { HeightField, LANDMARKS, ZONE_NAMES, zoneAt, riverQuery, SEA, HALF, WORLD_SIZE, Zone } from '../world/IslandData';
import { Terrain } from '../world/Terrain';
import { makeSeaMaterial, makeRiver } from '../world/Water';
import { SkySystem } from '../world/Sky';
import { Weather } from '../world/Weather';
import { Vegetation, NODE_INFO, ResNode } from '../world/Vegetation';
import { Landmarks } from '../world/Landmarks';
import { SpatialHash, Body } from './SpatialHash';
import { Player } from '../player/Player';
import { Input } from '../player/Input';
import { ViewModel } from '../player/ViewModel';
import { Inventory } from '../economy/Inventory';
import { recipeStatus, enqueue, tickStation, stationOf } from '../economy/Crafting';
import { Structures, Structure } from '../building/Structures';
import { NavGrid } from '../ai/Nav';
import { Ecosystem, Creature } from '../ai/Creatures';
import { RaiderSystem, Raider } from '../ai/Raiders';
import { Projectiles, Proj } from '../defense/Projectiles';
import { Defense } from '../defense/Defense';
import { Director } from '../events/Director';
import { MAIN, SIDE, JOURNAL, QuestCtx } from '../quests/Quests';
import { ITEMS, RECIPES, STRUCTURES, TECH, DIRECTOR, SURVIVAL, SPECIALIZATIONS, SpecId, Cost, OUTPOST_LEVELS } from '../config/balance';
import { saveGame, loadGame, Settings, loadSettings, storeSettings } from '../save/Save';
import { audio } from '../audio/Audio';
import { Ctx } from './types';
import { FX } from '../engine/FX';
import { clamp } from './rng';

export const QUALITY = {
  low: { pr: 0.75, shadow: 0, seg: 200, density: 0.45, view: 260, aa: false },
  medium: { pr: 1, shadow: 1024, seg: 260, density: 0.7, view: 340, aa: false },
  high: { pr: 1.5, shadow: 2048, seg: 320, density: 1, view: 420, aa: true },
  ultra: { pr: 2, shadow: 4096, seg: 400, density: 1.25, view: 520, aa: true },
};
export type GameState = 'boot' | 'menu' | 'play' | 'pause' | 'dead';
export interface Pickup { obj: THREE.Object3D; items: Record<string, number>; pos: THREE.Vector3; t: number }

export class Game implements Ctx {
  renderer: THREE.WebGLRenderer; scene = new THREE.Scene(); camera: THREE.PerspectiveCamera; settings: Settings = loadSettings(); state: GameState = 'boot';
  hf!: HeightField; terrain!: Terrain; sea!: THREE.Mesh; seaMat!: THREE.ShaderMaterial; sky!: SkySystem; weather!: Weather; veg!: Vegetation; landmarks!: Landmarks;
  colliders = new SpatialHash<Body>(8); player!: Player; input: Input; vm!: ViewModel; structures!: Structures; nav!: NavGrid; eco!: Ecosystem; raiders!: RaiderSystem;
  proj!: Projectiles; defense!: Defense; director!: Director; fx!: FX; hitMark = 0; private fireEmitters = new Map<number, any>();
  inv = new Inventory(SURVIVAL.baseSlots, SURVIVAL.baseCarry); gear: Record<string, string | null> = { bag: null, armor: null, feet: null }; hotSel = 0;
  tech = new Set<string>(); spec: SpecId | null = null; journal = new Set<string>(); visited = new Set<string>(); crafted = new Set<string>(); kills: Record<string, number> = {};
  questIdx = 0; sideDone = new Set<string>(); towers = new Set<string>(); reveal = new Uint8Array(64 * 64); pickups: Pickup[] = [];
  time = 0; dayTime = 0.3; day = 1; night = 0; rain = 0; mist = 0; difficulty = 1; get safe() { return this.director?.phase !== 'open'; }
  panel: string | null = null; panelData: any = null; buildMode = false; attackCd = 0; drawT = 0; craftT = 0; craftJob: { r: string; left: number; total: number } | null = null;
  ui: any; spawnPoint = new THREE.Vector3(30, 3, 462); autosaveT = 120; zoneName = ''; lastZone = -1; raidSnapshot = 0; hurtFlash = 0; fps = 60; dmgMul = 1; gatherMul = 1; craftMul = 1;
  private clock = new THREE.Clock(); private orbitA = 0; private lookV = new THREE.Vector2(); private lights: { p: THREE.Vector3; r: number }[] = []; private lightsT = 0; stepT = 0;
  constructor(public canvas: HTMLCanvasElement) {
    const q = QUALITY[this.settings.quality];
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: q.aa, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, q.pr)); this.renderer.setSize(innerWidth, innerHeight);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure = 1.05; this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = q.shadow > 0; this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.camera = new THREE.PerspectiveCamera(this.settings.fov, innerWidth / innerHeight, 0.1, 5000); this.scene.add(this.camera);
    this.scene.fog = new THREE.FogExp2(0xbfe0f0, 0.0016); this.input = new Input(canvas); this.input.sensitivity = this.settings.sens; this.input.invertY = this.settings.invertY;
    addEventListener('resize', () => { this.fx?.setScale(innerHeight); this.camera.aspect = innerWidth / innerHeight; this.camera.updateProjectionMatrix(); this.renderer.setSize(innerWidth, innerHeight); });
  }
  /** builds the island (async-chunked so the loading bar can update) */
  async buildWorld(progress: (p: number, label: string) => void) {
    const q = QUALITY[this.settings.quality]; const tick = () => new Promise((r) => setTimeout(r, 0));
    progress(0.05, 'Формирование рельефа…'); await tick(); this.hf = new HeightField(401);
    progress(0.3, 'Береговая линия и биомы…'); await tick(); this.terrain = new Terrain(this.hf, q.seg); this.scene.add(this.terrain.mesh);
    this.seaMat = makeSeaMaterial(this.terrain.heightTex); this.sea = new THREE.Mesh(new THREE.PlaneGeometry(WORLD_SIZE * 4, WORLD_SIZE * 4, 64, 64).rotateX(-Math.PI / 2), this.seaMat); this.sea.renderOrder = 1; this.scene.add(this.sea);
    this.scene.add(makeRiver(this.seaMat));
    progress(0.45, 'Небо и погода…'); await tick(); this.sky = new SkySystem(this.scene, q.shadow); this.weather = new Weather(this.scene);
    progress(0.55, 'Джунгли…'); await tick(); this.veg = new Vegetation(this.hf, this.scene, { density: q.density, shadows: q.shadow > 0, view: q.view });
    for (const n of this.veg.nodes) if (n.r > 0 && ['palm', 'jungle', 'giant', 'bamboo', 'boulder', 'ore', 'rock', 'sulfur', 'crystal'].includes(n.type)) this.colliders.insert({ x: n.x, z: n.z, r: n.r, kind: 'tree', ref: n });
    progress(0.75, 'Руины и посёлки…'); await tick(); this.landmarks = new Landmarks(this.hf, this.colliders); this.scene.add(this.landmarks.group);
    for (const f of this.landmarks.fires) { const L = new THREE.PointLight(0xff8a30, 8, 22, 1.6); L.position.copy(f); this.scene.add(L); const m = new THREE.Mesh(new THREE.ConeGeometry(0.4, 1.2, 7), new THREE.MeshBasicMaterial({ color: 0xff9a40 })); m.position.copy(f); this.scene.add(m); }
    progress(0.85, 'Навигация…'); await tick(); this.nav = new NavGrid(this.hf);
    this.structures = new Structures(this.hf, this.scene, (x, z, r) => this.colliders.query(x, z, r + 2).some((b) => !b.box && Math.hypot(b.x - x, b.z - z) < b.r + r && (b.ref as ResNode)?.alive !== false));
    this.player = new Player(this.camera, this.hf, [this.colliders, this.structures.hash], () => [...this.landmarks.walk, ...this.structures.surfaces()]);
    this.vm = new ViewModel(this.camera); this.proj = new Projectiles(this.scene); this.fx = new FX(this.scene); this.fx.setScale(innerHeight);
    for (const f of this.landmarks.fires) { this.fx.emitter(f.clone().setY(f.y + 0.6), 'smoke', 2.2); this.fx.emitter(f.clone().setY(f.y + 0.5), 'ember', 3); }
    this.eco = new Ecosystem(this, this.scene); this.raiders = new RaiderSystem(this, this.scene, this.proj);
    this.defense = new Defense(this, this.structures, this.proj, this.raiders, this.eco); this.director = new Director(this, this.raiders, this.eco, this.weather, this.scene);
    progress(1, 'Готово'); this.state = 'menu'; this.loop();
  }
  // ---------------- new / load / save ----------------
  resetState() {
    for (const s of [...this.structures.list]) this.structures.remove(s); for (const c of [...this.eco.list]) this.eco.remove(c); for (const r of [...this.raiders.list]) this.raiders.remove(r);
    for (const p of this.pickups) this.scene.remove(p.obj); this.pickups = [];
    this.inv = new Inventory(SURVIVAL.baseSlots, SURVIVAL.baseCarry); this.gear = { bag: null, armor: null, feet: null }; this.tech.clear(); this.spec = null; this.journal.clear(); this.visited.clear(); this.crafted.clear(); this.kills = {};
    this.questIdx = 0; this.sideDone.clear(); this.towers.clear(); this.reveal.fill(0); this.dayTime = 0.3; this.day = 1; this.time = 0; this.hotSel = 0;
    this.director = new Director(this, this.raiders, this.eco, this.weather, this.scene); this.weather.set('clear', 300);
    for (const l of this.landmarks.loot) { l.taken = false; if (l.mesh) l.mesh.visible = true; } for (const c of this.landmarks.climbs) c.activated = false;
    for (const n of this.veg.nodes) if (!n.alive) { n.regrowAt = 1; } this.veg.update(0.01, 2, this.player.pos, () => false);
    this.difficulty = DIRECTOR.difficulty[this.settings.difficulty]; this.applyModifiers();
  }
  newGame() {
    this.resetState(); const p = this.player; p.pos.set(30, this.hf.at(30, 462), 462); p.yaw = Math.PI * 0.95; p.pitch = -0.05; p.hp = 100; p.stamina = 100; p.hunger = 80; p.thirst = 70; p.dead = false; p.vel.set(0, 0, 0);
    this.spawnPoint.copy(p.pos); this.inv.add('torch', 1);
    this.state = 'play'; this.input.lock(); audio.init(); audio.musicMode = 'calm';
    this.notify('Вы очнулись на пляже. Остров тих… пока.', 'info'); setTimeout(() => this.notify('ЗАДАЧА: ПОСТРОЙ СВОЙ ПЕРВЫЙ АВАНПОСТ', 'good'), 2500);
  }
  serialize() {
    const p = this.player;
    return { player: { x: p.pos.x, y: p.pos.y, z: p.pos.z, yaw: p.yaw, hp: p.hp, st: p.stamina, hu: p.hunger, th: p.thirst }, spawn: this.spawnPoint.toArray(), inv: this.inv.serialize(), gear: this.gear, hot: this.hotSel,
      tech: [...this.tech], spec: this.spec, journal: [...this.journal], visited: [...this.visited], crafted: [...this.crafted], kills: this.kills, q: this.questIdx, side: [...this.sideDone], towers: [...this.towers],
      reveal: Array.from(this.reveal), time: this.time, dayTime: this.dayTime, day: this.day, weather: this.weather.kind, struct: this.structures.serialize(), veg: this.veg.serialize(), loot: this.landmarks.loot.filter((l) => l.taken).map((l) => l.id),
      eco: this.eco.serialize(), raiders: this.raiders.serialize(), director: this.director.serialize(), settings: { difficulty: this.settings.difficulty } };
  }
  async save(manual = false) { try { await saveGame('slot1', this.serialize()); this.notify(manual ? 'Игра сохранена' : 'Автосохранение', 'info'); } catch (e) { this.notify('Не удалось сохранить: ' + e, 'bad'); } }
  async continueGame(): Promise<boolean> {
    const rec = await loadGame('slot1'); if (!rec) return false; const d = rec.data; this.resetState();
    const p = this.player; p.pos.set(d.player.x, d.player.y, d.player.z); p.yaw = d.player.yaw; p.hp = d.player.hp; p.stamina = d.player.st; p.hunger = d.player.hu; p.thirst = d.player.th; p.dead = false;
    this.spawnPoint.fromArray(d.spawn); this.inv.restore(d.inv); this.gear = d.gear; this.hotSel = d.hot ?? 0; d.tech.forEach((t: string) => this.tech.add(t)); this.spec = d.spec;
    d.journal.forEach((t: string) => this.journal.add(t)); d.visited.forEach((t: string) => this.visited.add(t)); d.crafted.forEach((t: string) => this.crafted.add(t)); this.kills = d.kills; this.questIdx = d.q;
    d.side.forEach((t: string) => this.sideDone.add(t)); d.towers.forEach((t: string) => this.towers.add(t)); this.reveal.set(d.reveal); this.time = d.time; this.dayTime = d.dayTime; this.day = d.day; this.weather.set(d.weather, 120);
    this.structures.restore(d.struct); this.veg.restore(d.veg); for (const l of this.landmarks.loot) if (d.loot.includes(l.id)) { l.taken = true; if (l.mesh) l.mesh.visible = false; }
    for (const c of this.landmarks.climbs) c.activated = this.towers.has(c.lm.id);
    this.eco.restore(d.eco); this.raiders.restore(d.raiders); this.director.restore(d.director); this.applyModifiers();
    this.state = 'play'; this.input.lock(); audio.init(); this.notify('С возвращением на остров.', 'info'); return true;
  }
  applyModifiers() {
    const bag = this.gear.bag ? ITEMS[this.gear.bag].gear! : null; const armor = this.gear.armor ? ITEMS[this.gear.armor].gear! : null; const feet = this.gear.feet ? ITEMS[this.gear.feet].gear! : null;
    this.inv.resize(SURVIVAL.baseSlots + (bag?.slots ?? 0)); this.inv.maxWeight = SURVIVAL.baseCarry + (bag?.carry ?? 0) + (this.tech.has('t_logistics') ? 12 : 0);
    this.player.armor = armor?.armor ?? 0; this.player.staminaMul = 1 + (feet?.stamina ?? 0) + (armor?.stamina ?? 0) + (this.spec === 'explorer' ? 0.25 : 0); this.player.speedMul = this.spec === 'explorer' ? 1.08 : 1;
    this.structures.hpMul = this.spec === 'warden' ? 1.3 : 1; this.defense.dmgMul = (this.spec === 'warden' ? 1.2 : 1); this.gatherMul = this.spec === 'industry' ? 1.2 : 1; this.craftMul = this.spec === 'industry' ? 1.35 : 1;
    const racks = this.structures.list.filter((s) => s.def.id === 'trophy_rack' && s.built >= 1);
    this.dmgMul = racks.some((r) => r.trophy === 'jaguar_pelt') ? 1.1 : 1; this.director.delayBonus = racks.some((r) => r.trophy === 'chief_mask') ? 30 : 0;
    this.director.warnBonus = this.structures.count('tower') ? 40 : 0;
  }
  // ---------------- Ctx implementation ----------------
  noise(x: number, z: number, radius: number, _src?: string) { this.eco.hearNoise(x, z, radius); this.raiders.hear(x, z, radius); }
  sfx(name: string, pos?: THREE.Vector3, vol = 1) { audio.play(name, pos, vol); }
  notify(text: string, kind: 'info' | 'warn' | 'good' | 'bad' = 'info') { this.ui?.toast(text, kind); }
  drop(items: Record<string, number>, pos: THREE.Vector3) {
    const it: Record<string, number> = {}; for (const k in items) if (items[k] > 0) it[k] = items[k]; if (!Object.keys(it).length) return;
    const m = new THREE.Mesh(new THREE.IcosahedronGeometry(0.25, 0), new THREE.MeshStandardMaterial({ color: 0xc9a46a, emissive: 0x332200 })); m.position.copy(pos); this.scene.add(m);
    this.pickups.push({ obj: m, items: it, pos: pos.clone(), t: 300 });
  }
  hitPlayer(dmg: number, from: THREE.Vector3) { if (this.state !== 'play') return; this.player.hurt(dmg, from, this.time); this.hurtFlash = 1; audio.play('hurt'); }
  onKill(kind: string, pos: THREE.Vector3) { this.kills[kind] = (this.kills[kind] ?? 0) + 1; this.discover(kind); }
  lightAt(x: number, z: number) { let l = 1 - this.night * 0.85; for (const s of this.lights) { const d = Math.hypot(s.p.x - x, s.p.z - z); if (d < s.r) l = Math.max(l, 1 - d / s.r); } return clamp(l, 0, 1); }
  structureDamaged(s: Structure) { if (s.hp < s.maxHp * 0.3 && s.def.id === 'banner') this.notify('Знамя аванпоста под угрозой!', 'bad'); }
  discover(id: string) { if (this.journal.has(id) || !JOURNAL[id]) return; this.journal.add(id); this.notify('Дневник: ' + JOURNAL[id].title, 'good'); }
  // ---------------- helpers ----------------
  equipped(): string { const s = this.inv.slots[this.hotSel]; return s ? s.id : 'hands'; }
  give(items: Cost, mul = 1) { for (const k in items) { const n = Math.max(0, Math.round(items[k] * mul)); if (!n) continue; const left = this.inv.add(k, n); if (left) this.drop({ [k]: left }, this.player.pos.clone().setY(this.player.pos.y + 0.5)); if (n - left > 0) this.ui?.gain(k, n - left); } }
  baseStorage(): Inventory | undefined { const near = this.structures.list.filter((s) => s.storage && s.def.id === 'storage' && Math.hypot(s.x - this.player.pos.x, s.z - this.player.pos.z) < 30); if (!near.length) return undefined;
    const v = new Inventory(0); v.slots = near.flatMap((s) => s.storage!.slots); (v as any).remove = (id: string, n: number) => { let left = n; for (const s of near) { const k = Math.min(left, s.storage!.count(id)); if (k) s.storage!.remove(id, k); left -= k; } return left === 0; }; return v; }
  nearStations() { return this.structures.list.filter((s) => s.station && s.built >= 1 && Math.hypot(s.x - this.player.pos.x, s.z - this.player.pos.z) < 6).map((s) => ({ kind: s.station!.kind, level: s.station!.level, s })); }
  craft(rid: string): string | null {
    const r = RECIPES.find((x) => x.id === rid)!; const st = recipeStatus(r, this.tech, this.nearStations()); if (st === 'locked') return 'Нужна технология'; if (st === 'station') return 'Подойдите к нужной станции';
    if (r.station === 'hand') { if (this.craftJob) return 'Уже создаётся предмет'; if (!this.inv.pay(r.cost, this.baseStorage())) return 'Не хватает ресурсов'; this.craftJob = { r: rid, left: r.time / this.craftMul, total: r.time / this.craftMul }; return null; }
    const s = this.nearStations().find((x) => x.kind === r.station && x.level >= (r.stationLevel ?? 1))!.s; const err = enqueue(s.station!, r, this.inv, this.baseStorage()); if (!err) audio.play('craft'); return err;
  }
  unlockTech(id: string) { const t = TECH.find((x) => x.id === id)!; if (this.tech.has(id) || !t.req.every((r) => this.tech.has(r))) return 'Сначала изучите предыдущие'; if (!this.inv.remove('notes', t.cost)) return 'Не хватает записей';
    this.tech.add(id); audio.play('discover'); this.notify('Технология изучена: ' + t.name, 'good'); this.applyModifiers(); return null; }
  questCtx(): QuestCtx { const lvl = this.structures.level(); return { count: (id) => this.inv.count(id) + (id === 'bow' && this.inv.count('bow') ? 0 : 0), built: (id) => this.structures.count(id), level: lvl, visited: (id) => this.visited.has(id), towers: this.towers.size, kills: (k) => this.kills[k] ?? 0,
    raids: this.director.raidsSurvived, tech: this.tech.size, crafted: (id) => this.crafted.has(id), safeOver: !this.safe, journal: this.journal.size, spec: !!this.spec }; }
  get quest() { return MAIN[this.questIdx]; }
  // ---------------- main loop ----------------
  private loop = () => {
    requestAnimationFrame(this.loop); const raw = this.clock.getDelta(); const dt = Math.min(0.1, raw); this.fps = this.fps * 0.95 + (1 / Math.max(raw, 1e-3)) * 0.05; this.autoRes(raw);
    if (this.state === 'menu' || this.state === 'boot') this.updateMenu(dt); else if (this.state === 'play') this.updatePlay(dt); else if (this.state === 'dead' || this.state === 'pause') this.updateEnv(dt * (this.state === 'pause' ? 0 : 1));
    this.renderer.render(this.scene, this.camera); this.ui?.frame(dt); this.input.endFrame();
  };
  /** dynamic resolution: drops pixel ratio when frames are slow, restores when fast */
  private resT = 0; private prScale = 1;
  private autoRes(raw: number) {
    if (this.state !== 'play') return; this.resT += raw; if (this.resT < 2) return; this.resT = 0;
    const base = Math.min(devicePixelRatio, QUALITY[this.settings.quality].pr); let k = this.prScale;
    if (this.fps < 28 && k > 0.5) k -= 0.1; else if (this.fps > 55 && k < 1) k += 0.1;
    if (k !== this.prScale) { this.prScale = Math.round(k * 10) / 10; this.renderer.setPixelRatio(base * this.prScale); }
  }
  private updateEnv(dt: number) {
    this.time += dt; const center = this.state === 'play' || this.state === 'dead' || this.state === 'pause' ? this.player.pos : this.camera.position;
    this.weather.update(dt, this.camera.position, this.director?.phase !== 'safe' || this.time > 200); this.rain = this.weather.rain; this.mist = this.weather.mist * 0.7;
    const zone = this.player ? zoneAt(center.x, center.z, this.hf.at(center.x, center.z)) : Zone.Beach; const jungleMist = zone === Zone.Jungle || zone === Zone.Hidden ? 0.18 : zone === Zone.Danger ? 0.25 : 0;
    this.sky.update(this.dayTime, center, dt, this.rain, this.mist + jungleMist * (0.4 + this.night), this.scene); this.night = this.sky.night;
    if (this.weather.lightning > 0.95) audio.play('thunder');
    this.renderer.toneMappingExposure = 1.05 + this.weather.lightning * 2 - this.rain * 0.15;
    const u = this.seaMat.uniforms; u.uTime.value = this.time; u.uSunDir.value.copy(this.sky.sunDir); u.uSunCol.value.copy(this.sky.sun.color); u.uSkyCol.value.copy(this.sky.skyColor); u.uFogCol.value.copy(this.sky.fogColor);
    u.uFogDen.value = (this.scene.fog as THREE.FogExp2).density * 0.6; u.uNight.value = this.night; u.uRain.value = this.rain;
    this.sea.position.set(Math.round(center.x / 50) * 50, 0, Math.round(center.z / 50) * 50);
    this.terrain.setWet(this.weather.wet); this.veg.uniforms.uWind.value = this.weather.wind;
    this.veg.update(dt, this.time, center, (x, z) => this.structures.inTerritory(x, z) || this.structures.list.some((s) => Math.hypot(s.x - x, s.z - z) < 4));
    this.landmarks.group.traverse((o) => { if (o.userData.blink) (o as THREE.Mesh).visible = Math.sin(this.time * 3) > 0; });
  }
  private updateMenu(dt: number) {
    this.dayTime = 0.34 + Math.sin(this.time * 0.01) * 0.04; this.orbitA += dt * 0.025;
    const cx = Math.cos(this.orbitA) * 520, cz = Math.sin(this.orbitA) * 520 + 80; this.camera.position.set(cx, 70, cz); this.camera.lookAt(0, 20, 60);
    if (this.player) this.player.pos.set(cx * 0.5, 0, cz * 0.5); this.updateEnv(dt); audio.ambience(dt, { seaDist: 40, night: 0, rain: 0, wind: 0.3, waterfall: 0, jungle: 0.3, muted: false });
  }
  private updatePlay(dt: number) {
    const p = this.player; const inp = this.input; this.dayTime += dt / DIRECTOR.dayLength; if (this.dayTime >= 1) { this.dayTime -= 1; this.day++; this.notify(`День ${this.day}`, 'info'); }
    this.updateEnv(dt);
    // keys
    if (inp.hit('Escape')) { if (this.buildMode) this.exitBuild(); else if (this.panel) this.closePanel(); else { this.state = 'pause'; this.input.unlock(); this.ui.show('pause'); return; } }
    const toggles: Record<string, string> = { Tab: 'inventory', KeyI: 'inventory', KeyC: 'craft', KeyM: 'map', KeyJ: 'journal', KeyT: 'tech', KeyQ: 'quests' };
    for (const k in toggles) if (inp.hit(k)) { this.exitBuild(); this.togglePanel(toggles[k]); }
    if (inp.hit('KeyB')) { if (this.buildMode) this.exitBuild(); else this.togglePanel('build'); }
    for (let i = 0; i < 8; i++) if (inp.hit('Digit' + (i + 1))) this.hotSel = i; if (inp.wheel && !this.buildMode) this.hotSel = (this.hotSel + inp.wheel + 8) % 8;
    if (inp.hit('F5')) this.save(true);
    const locked = !!this.panel; p.update(dt, inp, { pathBoost: this.onPath(), locked, time: this.time });
    if (p.dead) { this.die(); return; }
    // view model
    const eq = this.equipped(); this.vm.set(eq === 'hands' ? '' : eq); const sp = Math.hypot(p.vel.x, p.vel.z);
    this.lookV.set(inp.lookX * 3, inp.lookY * 3); this.vm.update(dt, Math.min(1, sp / 5), this.lookV, this.time);
    this.stepT -= dt * sp; if (this.stepT < 0 && p.onGround) { this.stepT = 2.2; audio.play(p.wading || p.swimming ? 'splash' : 'step', undefined, p.wading ? 0.3 : 0.6); }
    // lights cache
    this.lightsT -= dt; if (this.lightsT < 0) { this.lightsT = 0.5; this.lights = [];
      for (const s of this.structures.list) if (s.light && s.light.intensity > 0) this.lights.push({ p: s.obj.position, r: s.def.id === 'lamp' ? 20 : 14 });
      for (const f of this.landmarks.fires) this.lights.push({ p: f, r: 16 }); if (eq === 'torch') this.lights.push({ p: p.pos.clone(), r: 10 }); }
    // actions
    this.attackCd -= dt;
    if (this.buildMode) this.updateBuild(); else if (!locked) this.updateCombat(dt, eq);
    if (!locked && inp.hit('KeyE')) this.interact();
    if (!locked && inp.hit('KeyF')) this.useFood();
    if (this.craftJob) { this.craftJob.left -= dt; if (this.craftJob.left <= 0) { const r = RECIPES.find((x) => x.id === this.craftJob!.r)!; this.give({ [r.out]: r.qty }); this.crafted.add(r.out); audio.play('craft'); this.notify('Создано: ' + ITEMS[r.out].name, 'good'); this.craftJob = null; } }
    // systems
    const terr = this.structures.territory(); p.inShelter = this.structures.list.some((s) => (s.def.id === 'hut' || s.def.id === 'leanto') && s.built >= 1 && Math.hypot(s.x - p.pos.x, s.z - p.pos.z) < 6);
    this.structures.update(dt, this.time, p.pos, this.night, this.spec === 'industry' ? 1.3 : 1);
    const pw = this.structures.power((s) => (s.grow ?? 0) > 0); for (const s of this.structures.list) if (s.def.id === 'generator' && (s.grow ?? 0) > 0 && pw.demand > 0) s.grow = Math.max(0, s.grow! - dt);
    (this as any).powerInfo = pw;
    for (const s of this.structures.list) { if (s.station && s.built >= 1) { const r = tickStation(s.station, dt, this.craftMul * (s.def.id === 'rack' ? 0.4 : 1)); if (r && Math.hypot(s.x - p.pos.x, s.z - p.pos.z) < 30) audio.play('craft', s.obj.position, 0.5); }
      if ((s.def.id === 'planter' || s.def.id === 'collector') && s.built >= 1) s.grow = Math.min(1, (s.grow ?? 0) + dt / (s.def.id === 'planter' ? 240 : 150) * (s.def.id === 'collector' ? 1 + this.rain * 2 : 1)); }
    for (const s of this.structures.list) { const lit = ['campfire', 'smelter', 'torch_post', 'fire_trap', 'generator'].includes(s.def.id); if ((lit || s.fire > 0) && !this.fireEmitters.has(s.uid)) {
        const top = s.obj.position.clone().setY(s.y + (s.def.id === 'smelter' ? 2.9 : s.def.id === 'torch_post' ? 2.5 : s.def.id === 'generator' ? 2.3 : 0.8)); const ss = s;
        const e1 = this.fx.emitter(top, 'smoke', s.def.id === 'torch_post' ? 0.6 : 1.6, () => ss.built >= 1 && (ss.fire > 0 || (ss.light ? ss.light.intensity > 0 : (ss.grow ?? 0) > 0)));
        const e2 = this.fx.emitter(top.clone().setY(top.y - 0.2), 'ember', s.fire > 0 ? 6 : 1.5, () => ss.built >= 1 && (ss.fire > 0 || (!!ss.light && ss.light.intensity > 0)));
        this.fireEmitters.set(s.uid, [e1, e2]); } }
    for (const [uid, es] of this.fireEmitters) if (!this.structures.list.some((s) => s.uid === uid)) { es.forEach((e: any) => this.fx.removeEmitter(e)); this.fireEmitters.delete(uid); }
    this.fx.update(dt, p.pos, this.weather.wind); this.hitMark = Math.max(0, this.hitMark - dt * 4);
    this.eco.update(dt); this.raiders.update(dt); this.defense.update(dt); this.director.update(dt, this.structures.level());
    this.proj.update(dt, (x, z) => this.hf.at(x, z), (pr, prev) => this.projHit(pr, prev), (pr) => { if (pr.kind === 'stone') this.splash(pr); else { audio.play('hit_wood', pr.pos, 0.3); const w = pr.pos.y < 0.05; this.fx.burst(w ? 'splash' : 'dust', pr.pos, w ? 8 : 4); } });
    // raid lifecycle
    if (this.raiders.raidActive && !this.raidSnapshot) { this.raidSnapshot = this.structures.list.length; audio.musicMode = 'raid'; }
    const bn = this.structures.banner; if (this.raiders.raidActive && bn && bn.hp <= 1) { for (const r of this.raiders.list) if (r.raid && r.state !== 'dead') { r.state = 'retreat'; r.path = null; } }
    if (!this.raiders.raidActive && this.raidSnapshot) { const destroyed = Math.max(0, this.raidSnapshot - this.structures.list.length); const survived = !!bn && bn.hp > bn.maxHp * 0.15; this.director.raidFinished(survived, destroyed, this.raiders.lootStolen);
      this.raidSnapshot = 0; audio.musicMode = 'calm'; this.ui.show('report'); this.save(); }
    // pickups
    for (let i = this.pickups.length - 1; i >= 0; i--) { const k = this.pickups[i]; k.t -= dt; k.obj.rotation.y += dt * 2; k.obj.position.y = this.hf.at(k.pos.x, k.pos.z) + 0.4 + Math.sin(this.time * 3) * 0.1;
      if (k.pos.distanceTo(p.pos) < 2.4) { this.give(k.items); audio.play('pickup'); this.scene.remove(k.obj); this.pickups.splice(i, 1); } else if (k.t <= 0) { this.scene.remove(k.obj); this.pickups.splice(i, 1); } }
    // exploration
    const R = 64, cs = WORLD_SIZE / R; const pi = Math.floor((p.pos.x + HALF) / cs), pj = Math.floor((p.pos.z + HALF) / cs); for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const a = pi + i, b = pj + j; if (a >= 0 && b >= 0 && a < R && b < R && i * i + j * j <= 5) this.reveal[b * R + a] = 1; }
    for (const lm of LANDMARKS) if (!this.visited.has(lm.id) && Math.hypot(lm.x - p.pos.x, lm.z - p.pos.z) < lm.r) { this.visited.add(lm.id); if (lm.notes) this.give({ notes: lm.notes + (this.spec === 'explorer' ? 1 : 0) }); audio.play('discover'); this.notify('Открыто место: ' + lm.name, 'good'); this.journal.add('lm:' + lm.id); }
    const zone = zoneAt(p.pos.x, p.pos.z, this.hf.at(p.pos.x, p.pos.z)); if (zone !== this.lastZone) { this.lastZone = zone; this.zoneName = ZONE_NAMES[zone]; this.ui.zone(this.zoneName); }
    for (const c of this.eco.list) if (c.state !== 'dead' && c.pos.distanceTo(p.pos) < 22) this.discover(c.def.id);
    for (const r of this.raiders.list) if (r.state !== 'dead' && r.pos.distanceTo(p.pos) < 25) this.discover(r.def.id);
    // quests
    const qc = this.questCtx(); while (this.quest && this.quest.done(qc)) { this.give(this.quest.reward); audio.play('quest'); this.notify('Задание выполнено: ' + this.quest.title, 'good'); this.questIdx++; }
    for (const s of SIDE) if (!this.sideDone.has(s.id) && s.done(qc)) { this.sideDone.add(s.id); this.give(s.reward); audio.play('quest'); this.notify('Доп. задание: ' + s.title, 'good'); }
    // music mood / ambience
    if (!this.raiders.raidActive) audio.musicMode = this.director.raid?.warned || this.night > 0.6 ? 'tense' : 'calm';
    const seaDist = Math.max(0, this.hf.at(p.pos.x, p.pos.z)) * 10; const rq = riverQuery(p.pos.x, p.pos.z); const wf = Math.max(0, 1 - Math.hypot(p.pos.x - 304, p.pos.z + 148) / 90);
    audio.setListener(p.pos, p.yaw); audio.ambience(dt, { seaDist, night: this.night, rain: this.rain, wind: this.weather.wind, waterfall: Math.max(wf, rq.d < 25 ? 0.15 : 0), jungle: zone === Zone.Jungle ? 1 : 0.3, muted: false });
    this.hurtFlash = Math.max(0, this.hurtFlash - dt * 1.5);
    this.autosaveT -= dt; if (this.autosaveT <= 0) { this.autosaveT = 120; this.save(); }
  }
  private onPath() { return this.structures.list.some((s) => s.def.id === 'path' && Math.abs(s.x - this.player.pos.x) < 1.1 && Math.abs(s.z - this.player.pos.z) < 1.1); }
  // ---------------- combat & gathering ----------------
  private aimTarget(range: number) {
    const p = this.player; const f = p.forward(new THREE.Vector3()); const eye = this.camera.position;
    let best: { kind: 'c' | 'r' | 'n' | 's'; ref: any; d: number } | null = null;
    const test = (pos: THREE.Vector3, rad: number, h: number) => { const to = pos.clone().setY(pos.y + h).sub(eye); const d = to.length(); if (d > range + rad) return -1; const cos = to.dot(f) / d; return cos > Math.cos(Math.atan2(rad + 0.4, d) + 0.12) ? d : -1; };
    for (const c of this.eco.list) if (c.state !== 'dead') { const d = test(c.pos, c.def.radius, 0.6); if (d >= 0 && (!best || d < best.d)) best = { kind: 'c', ref: c, d }; }
    for (const r of this.raiders.list) if (r.state !== 'dead') { const d = test(r.pos, 0.5, 1.1); if (d >= 0 && (!best || d < best.d)) best = { kind: 'r', ref: r, d }; }
    if (!best) for (const n of this.veg.hash.query(p.pos.x, p.pos.z, range + 3)) { if (!n.alive) continue; const d = test(new THREE.Vector3(n.x, n.y, n.z), Math.max(0.5, n.r + 0.3), Math.min(1.2, eye.y - n.y)); if (d >= 0 && (!best || d < best.d)) best = { kind: 'n', ref: n, d }; }
    return best;
  }
  private updateCombat(dt: number, eq: string) {
    const inp = this.input; const def = ITEMS[eq] ?? ITEMS.hands;
    if (def.ranged) {
      const ammo = def.ranged.ammo; const hold = inp.mouseDown || (this.ui?.touchAttack ?? false);
      if (eq === 'bow') { if (hold) { this.drawT = Math.min(1, this.drawT + dt * 1.4); this.vm.drawBow(this.drawT); } else if (this.drawT > 0.15) { this.shoot(eq, this.drawT); this.drawT = 0; } else { this.drawT = 0; this.vm.drawBow(0); } }
      else if ((inp.hit('Mouse0') || (hold && this.attackCd <= 0)) && this.attackCd <= 0) this.shoot(eq, 1);
      if (!this.inv.count(ammo) && inp.hit('Mouse0')) this.notify('Нет боеприпасов: ' + ITEMS[ammo].name, 'warn');
      return;
    }
    if (def.kind === 'food') return;
    const want = inp.mouseDown || (this.ui?.touchAttack ?? false); if (!want || this.attackCd > 0) return;
    const t = def.tool!; this.attackCd = t.rate; this.vm.attack(); audio.play('swing', undefined, 0.4); const p = this.player;
    if (p.stamina < 3) return; p.stamina -= 3;
    setTimeout(() => { const tg = this.aimTarget(t.range); if (!tg) return; const from = p.pos.clone();
      if (tg.kind === 'c') { this.eco.damage(tg.ref, t.dmg * this.dmgMul, from); audio.play('hit_wood', tg.ref.pos, 0.5); this.fx.burst('blood', tg.ref.pos.clone().setY(tg.ref.pos.y + 0.7), 10); this.hitMark = 1; this.wear(); }
      else if (tg.kind === 'r') { this.raiders.damage(tg.ref, t.dmg * this.dmgMul, from); audio.play('hit_wood', tg.ref.pos, 0.6); this.fx.burst('blood', tg.ref.pos.clone().setY(tg.ref.pos.y + 1.2), 12); this.hitMark = 1; this.wear(); }
      else if (tg.kind === 'n') { const n = tg.ref as ResNode; const info = NODE_INFO[n.type]; if (info.tool === 'hand') { this.notify('Соберите руками: E', 'info'); return; }
        const mult = info.tool === 'wood' ? t.wood : info.tool === 'stone' ? t.stone : t.ore; if (mult <= 0) { this.notify('Нужна кирка', 'warn'); return; }
        this.discover(n.type); const dmg = 20 * mult; audio.play(info.tool === 'wood' ? 'chop' : 'mine', new THREE.Vector3(n.x, n.y + 1, n.z)); { const hp = this.camera.position.clone().lerp(new THREE.Vector3(n.x, this.camera.position.y - 0.3, n.z), 0.75); this.fx.burst(info.tool === 'wood' ? 'wood' : 'stone', hp, 9); if (info.tool !== 'wood') this.fx.burst('spark', hp, 3); if (n.type === 'palm' || n.type === 'jungle' || n.type === 'giant') this.fx.burst('leaf', new THREE.Vector3(n.x, n.y + 8 * n.scale, n.z), 6); } this.noise(n.x, n.z, 22, 'player');
        const first = Object.keys(info.drops)[0]; if (Math.random() < 0.35) this.give({ [first]: 1 }, 1);
        if (this.veg.damage(n, dmg, from, this.time)) { const drops = { ...info.drops }; for (const k in drops) drops[k] = Math.round(drops[k] * n.scale * this.gatherMul);
          if (n.type === 'palm' && Math.random() > 0.5) delete drops.coconut; if (n.type === 'boulder' && Math.random() < 0.3) drops.iron_ore = 1; this.give(drops);
          if (['palm', 'jungle', 'giant', 'bamboo'].includes(n.type)) audio.play('tree_fall', new THREE.Vector3(n.x, n.y, n.z)); }
        this.wear(); }
    }, 160);
  }
  private wear() { const s = this.inv.slots[this.hotSel]; if (!s || s.dur === undefined) return; s.dur -= 1; if (s.dur <= 0) { this.notify(ITEMS[s.id].name + ' сломался', 'warn'); this.inv.slots[this.hotSel] = null; } }
  private shoot(eq: string, power: number) {
    const r = ITEMS[eq].ranged!; if (!this.inv.remove(r.ammo, 1)) return; this.attackCd = r.rate; this.vm.fire();
    const dir = this.player.forward(new THREE.Vector3()); dir.x += (Math.random() - 0.5) * r.spread * 2; dir.y += (Math.random() - 0.5) * r.spread * 2;
    const from = this.camera.position.clone().addScaledVector(dir, 0.6); const kind = r.ammo === 'arrow' ? 'arrow' : r.ammo === 'bolt' ? 'bolt' : 'shot';
    this.proj.fire(kind, from, dir, r.speed * (0.4 + 0.6 * power), r.dmg * (0.4 + 0.6 * power) * this.dmgMul, 'player');
    audio.play(eq === 'musket' ? 'musket' : 'bow'); if (eq === 'musket') { this.fx.burst('muzzle', from.clone().addScaledVector(dir, 0.6), 8, dir.clone().multiplyScalar(2)); this.fx.burst('spark', from.clone().addScaledVector(dir, 0.5), 5, dir.clone().multiplyScalar(4)); } this.noise(this.player.pos.x, this.player.pos.z, r.noise, 'combat'); this.wear();
  }
  /** distance from point c to segment a-b (projectiles move several metres per frame; point tests tunnel through targets) */
  private segDist(a: THREE.Vector3, b: THREE.Vector3, cx: number, cy: number, cz: number) {
    const abx = b.x - a.x, aby = b.y - a.y, abz = b.z - a.z; const L2 = abx * abx + aby * aby + abz * abz || 1e-6;
    const t = Math.max(0, Math.min(1, ((cx - a.x) * abx + (cy - a.y) * aby + (cz - a.z) * abz) / L2));
    return Math.hypot(a.x + abx * t - cx, a.y + aby * t - cy, a.z + abz * t - cz);
  }
  private projHit(pr: Proj, prev: THREE.Vector3): boolean {
    if (pr.owner === 'enemy') { const p = this.player.pos; const c = p.clone().setY(p.y + 1); if (this.segDist(prev, pr.pos, c.x, c.y, c.z) < 0.6) { this.hitPlayer(pr.dmg, prev); return true; }
      for (const b of this.structures.hash.query(pr.pos.x, pr.pos.z, 2)) { const s = b.ref as Structure; if (!b.box || s.def.blocks === false) continue; const cs = Math.cos(-b.box.rot), sn = Math.sin(-b.box.rot); const lx = (pr.pos.x - b.x) * cs - (pr.pos.z - b.z) * sn, lz = (pr.pos.x - b.x) * sn + (pr.pos.z - b.z) * cs;
        if (Math.abs(lx) < b.box.hw && Math.abs(lz) < b.box.hd + 0.1 && pr.pos.y < (b.y1 ?? 0)) { audio.play('hit_wood', pr.pos, 0.4); return true; } } return false; }
    if (pr.kind === 'stone') return false;
    for (const r of this.raiders.list) if (r.state !== 'dead' && this.segDist(prev, pr.pos, r.pos.x, r.pos.y + 1.0, r.pos.z) < (r.def.id === 'brute' || r.def.id === 'chief' ? 0.95 : 0.75)) { this.raiders.damage(r, pr.dmg, prev); audio.play('hit_wood', r.pos, 0.6); this.fx.burst('blood', r.pos.clone().setY(r.pos.y + 1.1), 10); if (pr.owner === 'player') this.hitMark = 1; return true; }
    for (const c of this.eco.list) if (c.state !== 'dead' && this.segDist(prev, pr.pos, c.pos.x, c.pos.y + 0.6, c.pos.z) < c.def.radius + 0.35) { this.eco.damage(c, pr.dmg, prev); this.fx.burst('blood', c.pos.clone().setY(c.pos.y + 0.6), 8); if (pr.owner === 'player') this.hitMark = 1; return true; }
    for (const b of this.colliders.query(pr.pos.x, pr.pos.z, 2)) if (!b.box && Math.hypot(pr.pos.x - b.x, pr.pos.z - b.z) < b.r && pr.pos.y < this.hf.at(b.x, b.z) + 6) { audio.play('hit_wood', pr.pos, 0.3); return true; }
    return false;
  }
  private splash(pr: Proj) { audio.play('impact', pr.pos); this.fx.burst('dust', pr.pos, 14); this.fx.burst('stone', pr.pos, 14); this.noise(pr.pos.x, pr.pos.z, 40, 'combat');
    for (const r of this.raiders.list) if (r.state !== 'dead') { const d = r.pos.distanceTo(pr.pos); if (d < pr.splash) this.raiders.damage(r, pr.dmg * (1 - d / pr.splash * 0.6), pr.pos); }
    for (const c of this.eco.list) if (c.state !== 'dead' && c.def.hostile) { const d = c.pos.distanceTo(pr.pos); if (d < pr.splash) this.eco.damage(c, pr.dmg * (1 - d / pr.splash * 0.6), pr.pos); } }
  private useFood() { const s = this.inv.slots[this.hotSel]; const id = s?.id; if (!id || !ITEMS[id].food) { this.notify('Выберите еду в панели быстрого доступа', 'info'); return; } this.inv.remove(id, 1); this.player.eat(ITEMS[id].food!); audio.play(id === 'water_flask' ? 'drink' : 'eat'); }
  // ---------------- interaction ----------------
  interactTarget(): { label: string; act: () => void } | null {
    const p = this.player; const f = p.forward(new THREE.Vector3()); const ahead = p.pos.clone().addScaledVector(new THREE.Vector3(f.x, 0, f.z).normalize(), 1.6);
    for (const l of this.landmarks.loot) if (!l.taken && Math.hypot(l.x - ahead.x, l.z - ahead.z) < 2.2) return { label: 'Обыскать: ' + l.label, act: () => { l.taken = true; if (l.mesh) l.mesh.visible = false; this.give(l.loot); this.visited.add(l.id); audio.play('pickup'); this.notify('Найдено: ' + Object.entries(l.loot).map(([k, v]) => `${ITEMS[k]?.name ?? k} ×${v}`).join(', '), 'good'); } };
    for (const c of this.landmarks.climbs) if (Math.hypot(c.x - p.pos.x, c.z - p.pos.z) < 3 && p.pos.y < c.topY - 2) return { label: 'Подняться на вышку', act: () => { p.pos.set(c.lm.x, c.topY + 0.2, c.lm.z); p.vel.set(0, 0, 0); p.fallStartY = p.pos.y; this.activateTower(c); } };
    const s = this.structures.nearestTo(ahead.x, ahead.z, 2.2, (s) => Math.abs(s.y - p.pos.y) < 4.5);
    if (s) { if (s.def.id === 'gate' && s.built >= 1) return { label: s.open ? 'Закрыть ворота' : 'Открыть ворота', act: () => { s.open = !s.open; audio.play('hit_wood', s.obj.position, 0.5); } };
      if (s.def.id === 'lift' && s.built >= 1) return { label: 'Подняться', act: () => { p.pos.set(s.x, s.y + 4.3, s.z); p.fallStartY = p.pos.y; } };
      if (s.def.id === 'tower' && s.built >= 1 && p.pos.y < s.y + 3) return { label: 'Подняться на вышку', act: () => { p.pos.set(s.x, s.y + 4.4, s.z); p.fallStartY = p.pos.y; } };
      return { label: (s.built < 1 ? 'Стройка: ' : '') + s.def.name, act: () => this.openPanel('structure', s) }; }
    const n = this.veg.nearest(ahead.x, ahead.z, 2.2, (n) => NODE_INFO[n.type].tool === 'hand');
    if (n) return { label: 'Собрать: ' + NODE_INFO[n.type].name, act: () => { const d = { ...NODE_INFO[n.type].drops }; this.veg.harvest(n, this.time); this.give(d, this.gatherMul); this.discover(n.type); audio.play('pickup'); } };
    const ground = this.hf.at(ahead.x, ahead.z); const rq = riverQuery(ahead.x, ahead.z);
    if ((rq.d < rq.w + 1 && ground < rq.surf) || ground < SEA - 0.1) {
      const fresh = rq.d < rq.w + 1; if (this.equipped() === 'spear' && this.eco.nearestFish(ahead)) return { label: 'Бить рыбу копьём', act: () => { if (Math.random() < 0.55) { this.give({ fish: 1 }); audio.play('splash'); } else this.notify('Промах', 'info'); } };
      return { label: fresh ? 'Пить из реки' : 'Морская вода (пить нельзя)', act: () => { if (fresh) { p.thirst = Math.min(100, p.thirst + 25); audio.play('drink'); if (this.inv.count('water_flask') === 0 && this.crafted.has('water_flask')) this.give({ water_flask: 1 }); } } };
    }
    return null;
  }
  private interact() { const t = this.interactTarget(); if (t) t.act(); }
  activateTower(c: { lm: any; activated: boolean }) {
    if (c.activated) return; c.activated = true; this.towers.add(c.lm.id); const R = 64, cs = WORLD_SIZE / R; const rad = this.spec === 'explorer' ? 330 : 260;
    for (let j = 0; j < R; j++) for (let i = 0; i < R; i++) { const x = -HALF + (i + 0.5) * cs, z = -HALF + (j + 0.5) * cs; if (Math.hypot(x - c.lm.x, z - c.lm.z) < rad) this.reveal[j * R + i] = 1; }
    audio.play('discover'); this.notify('Вышка активирована: карта открыта вокруг', 'good');
  }
  // ---------------- building ----------------
  startBuild(id: string) { this.closePanel(); this.buildMode = true; this.structures.startGhost(id); this.notify('ЛКМ — поставить, R — повернуть, G — привязка, ПКМ/Esc — отмена', 'info'); }
  exitBuild() { if (!this.buildMode) return; this.buildMode = false; this.structures.cancelGhost(); }
  private updateBuild() {
    const id = this.structures.ghostId; const def = STRUCTURES[id]; const inp = this.input;
    if (inp.hit('KeyR') || inp.wheel) this.structures.ghostRot += (Math.PI / (this.structures.snapOn ? 2 : 8)) * (inp.wheel || 1);
    if (inp.hit('KeyG')) { this.structures.snapOn = !this.structures.snapOn; this.notify('Привязка: ' + (this.structures.snapOn ? 'вкл' : 'выкл'), 'info'); }
    if (inp.hit('Mouse2') || inp.hit('KeyX')) { this.exitBuild(); return; }
    const techOk = !def.tech || this.tech.has(def.tech); const afford = this.inv.has(def.cost, this.baseStorage());
    const why = this.structures.updateGhost(this.camera, this.player.pos, afford, techOk); this.ui.buildHint(def, why);
    if ((inp.hit('Mouse0') || this.ui?.touchPlace) && this.structures.ghostOk) {
      if (this.ui) this.ui.touchPlace = false;
      this.inv.pay(def.cost, this.baseStorage()); const g = this.structures.ghostPos; const s = this.structures.place(id, g.x, g.y, g.z, this.structures.ghostRotSnapped, 0);
      this.veg.clearArea(g.x, g.z, Math.max(def.size[0], def.size[2]) * 0.6); audio.play('build', s.obj.position); this.fx.burst('dust', s.obj.position.clone().setY(g.y + 0.3), 16); this.noise(g.x, g.z, 25, 'build');
      if (id === 'banner') { this.notify('Аванпост основан! Территория: ' + OUTPOST_LEVELS[0].radius + ' м', 'good'); this.spawnPoint.set(g.x + 2, g.y, g.z + 2); }
      if (id === 'bed') this.spawnPoint.set(g.x, g.y + 0.5, g.z);
      setTimeout(() => this.applyModifiers(), (def.buildTime + 0.5) * 1000);
      if (!this.inv.has(def.cost, this.baseStorage())) this.exitBuild();
    }
  }
  // ---------------- panels ----------------
  togglePanel(name: string) { if (this.panel === name) this.closePanel(); else this.openPanel(name); }
  openPanel(name: string, data?: any) { this.panel = name; this.panelData = data; this.input.unlock(); this.ui.show(name, data); }
  closePanel() { this.panel = null; this.panelData = null; this.ui.show(null); if (this.state === 'play') this.input.lock(); }
  resume() { this.state = 'play'; this.ui.show(null); this.input.lock(); }
  sleep(): string | null {
    if (this.night < 0.5) return 'Спать можно только ночью'; if (this.raiders.raidActive || this.director.raid?.warned) return 'Рядом опасность — не уснуть';
    if (this.eco.list.some((c) => c.def.hostile && c.state !== 'dead' && c.pos.distanceTo(this.player.pos) < 40) || this.raiders.list.some((r) => r.state !== 'dead' && r.pos.distanceTo(this.player.pos) < 60)) return 'Враги поблизости';
    const skip = ((1.27 - this.dayTime) % 1) * DIRECTOR.dayLength; this.dayTime = 0.27; this.day++; this.director.elapsed += Math.min(skip, 60); this.player.hunger = Math.max(5, this.player.hunger - 20); this.player.thirst = Math.max(5, this.player.thirst - 25); this.player.hp = Math.min(100, this.player.hp + 40);
    this.save(); return null;
  }
  private die() {
    this.state = 'dead'; this.input.unlock(); const lost: Record<string, number> = {};
    for (const s of this.inv.slots) if (s && ITEMS[s.id].kind === 'res' && s.id !== 'notes') { const k = Math.floor(s.n * 0.3); if (k) { lost[s.id] = (lost[s.id] ?? 0) + k; } }
    for (const k in lost) this.inv.remove(k, lost[k]); this.drop(lost, this.player.pos.clone().setY(this.player.pos.y + 0.5)); this.ui.show('dead', lost);
  }
  respawn() { const p = this.player; p.dead = false; p.hp = 60; p.hunger = Math.max(p.hunger, 50); p.thirst = Math.max(p.thirst, 50); p.stamina = 100; p.pos.copy(this.spawnPoint); p.pos.y = this.hf.at(p.pos.x, p.pos.z) + 0.2; p.vel.set(0, 0, 0); p.fallStartY = p.pos.y; this.state = 'play'; this.ui.show(null); this.input.lock(); }
  setSettings(s: Partial<Settings>) { Object.assign(this.settings, s); storeSettings(this.settings); this.camera.fov = this.settings.fov; this.camera.updateProjectionMatrix(); this.input.sensitivity = this.settings.sens; this.input.invertY = this.settings.invertY;
    audio.setVolumes(this.settings.volume, this.settings.music); this.difficulty = DIRECTOR.difficulty[this.settings.difficulty]; }
}
