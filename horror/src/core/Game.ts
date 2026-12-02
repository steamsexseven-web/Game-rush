import * as THREE from 'three';
import { Renderer, QUALITY, type Quality } from '../engine/Renderer';
import { Level, type Interactable } from '../world/Level';
import { GameMap, PLAYER_START, MONSTER_START, ZONE_NAMES, CELL, type Zone } from '../world/MapData';
import { Player } from '../player/Player';
import { Input } from '../player/Input';
import { Monster } from '../enemy/Monster';
import { Audio } from '../audio/Audio';
import { NOTES } from '../story/Notes';
import { UI } from '../ui/UI';

type State = 'menu' | 'playing' | 'paused' | 'reading' | 'dying' | 'dead' | 'won';
interface Save { fuses: number; keycard: boolean; taken: string[]; notes: number[]; x: number; z: number; yaw: number; inserted: boolean; time: number; deaths: number; basementOpen: boolean }
const SAVE_KEY = 'tihiy-chas-save';
const SETTINGS_KEY = 'tihiy-chas-settings';

export class Game {
  state: State = 'menu';
  readonly r: Renderer; readonly level: Level; readonly player: Player; readonly monster: Monster; readonly input: Input; readonly audio = new Audio(); readonly ui: UI;
  fuses = 0; keycard = false; inserted = false; notes = new Set<number>(); taken = new Set<string>(); deaths = 0; time = 0; basementOpen = false;
  private clock = new THREE.Clock(); private t = 0; private focus: Interactable | null = null;
  private zone: Zone | null = null; private dieT = 0; private activateT = 50; private escapeT = 0;
  settings = { sens: 1, volume: 0.9, quality: 'high' as Quality, brightness: 1 };

  constructor(canvas: HTMLCanvasElement) {
    try { Object.assign(this.settings, JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}')); } catch { /* defaults */ }
    if (!localStorage.getItem(SETTINGS_KEY) && /Android|iPhone|iPad/i.test(navigator.userAgent)) this.settings.quality = 'medium';
    this.r = new Renderer(canvas); this.r.quality = this.settings.quality; this.r.setQuality(this.settings.quality);
    this.level = new Level(this.r.scene, QUALITY[this.settings.quality].lamps);
    this.player = new Player(this.r.camera, this.r.scene);
    this.player.setShadowSize(QUALITY[this.settings.quality].shadowSize, QUALITY[this.settings.quality].shadows);
    this.monster = new Monster(this.level.mats); this.r.scene.add(this.monster.root);
    this.r.scene.add(new THREE.HemisphereLight(0x2a3a55, 0x0a0806, 0.35));
    this.input = new Input(canvas); this.input.sensitivity = this.settings.sens;
    this.r.brightness = this.settings.brightness; this.audio.volume = this.settings.volume;
    this.ui = new UI(this);
    this.player.onStep = (run) => { const sf = this.surface(); this.audio.footstep(sf, run, this.player.crouching); };
    this.monster.onStep = (p) => this.audio.monsterStep(p, this.monster.state === 'chase');
    this.monster.onDoor = (p) => this.audio.door(new THREE.Vector3((p as any).x, 1.2, (p as any).z), this.monster.state === 'chase');
    this.monster.onSpot = (p) => { this.audio.screech(p); this.ui.flashMsg('ОН ТЕБЯ ВИДИТ — БЕГИ'); };
    document.addEventListener('visibilitychange', () => { if (document.hidden && this.state === 'playing') this.pause(true); });
    document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement && this.state === 'playing' && !this.input.touch) this.pause(true); });
    this.setupMenuCamera();
    (window as any).__game = this;
  }

  // ------------------------------------------------------------ lifecycle
  start() { const loop = () => { requestAnimationFrame(loop); this.frame(); }; loop(); }
  private setupMenuCamera() { const c = GameMap.world(5, 10); this.player.spawn(c.x, c.z, 0.6); }
  hasSave() { return !!localStorage.getItem(SAVE_KEY); }
  newGame() { localStorage.removeItem(SAVE_KEY); this.load(null); }
  continueGame() { try { this.load(JSON.parse(localStorage.getItem(SAVE_KEY)!)); } catch { this.newGame(); } }
  private load(s: Save | null) {
    this.audio.unlock(); this.audio.stopSiren();
    this.fuses = s?.fuses ?? 0; this.keycard = s?.keycard ?? false; this.inserted = s?.inserted ?? false; this.time = s?.time ?? 0; this.deaths = s?.deaths ?? 0;
    this.notes = new Set(s?.notes ?? []); this.taken = new Set(s?.taken ?? []); this.basementOpen = s?.basementOpen ?? false;
    for (const i of this.level.interactables) { if (this.taken.has(i.id)) this.level.remove(i); else if (['fuse', 'keycard', 'battery', 'note'].includes(i.kind)) { i.enabled = true; i.obj.visible = true; } }
    for (const d of this.level.doors) { d.open = false; d.target = 0; d.angle = 0; if (d.kind === 'L') d.locked = !this.basementOpen; if (d.kind === 'G') d.locked = true; }
    if (this.basementOpen) this.unlockBasement(false);
    if (s) this.player.spawn(s.x, s.z, s.yaw); else { const c = GameMap.world(PLAYER_START.x, PLAYER_START.y); this.player.spawn(c.x, c.z, 0); }
    this.player.battery = 1; this.player.flashlightOn = true;
    // the Orderly wakes up after a while (or immediately when resuming)
    this.monster.state = 'dormant'; this.monster.root.visible = false; this.activateT = s ? 6 : 50;
    this.escapeT = 0; this.state = 'playing'; this.input.enabled = true; this.input.clear();
    this.ui.show('hud'); this.ui.objective(this.objectiveText());
    if (!s) this.ui.flashMsg('Дверь захлопнулась. Найди другой выход.');
    if (!this.input.touch) this.r.renderer.domElement.requestPointerLock?.();
  }
  private checkpoint() {
    const s: Save = { fuses: this.fuses, keycard: this.keycard, taken: [...this.taken], notes: [...this.notes], x: this.player.pos.x, z: this.player.pos.z, yaw: this.player.yaw, inserted: this.inserted, time: this.time, deaths: this.deaths, basementOpen: this.basementOpen };
    localStorage.setItem(SAVE_KEY, JSON.stringify(s)); this.ui.flashMsg('Прогресс сохранён', 1.5);
  }
  pause(p: boolean) {
    if (p && this.state === 'playing') { this.state = 'paused'; this.input.enabled = false; this.audio.suspend(true); this.ui.show('pause'); if (document.pointerLockElement) document.exitPointerLock(); }
    else if (!p && this.state === 'paused') { this.state = 'playing'; this.input.enabled = true; this.input.clear(); this.audio.suspend(false); this.ui.show('hud'); if (!this.input.touch) this.r.renderer.domElement.requestPointerLock?.(); }
  }
  toMenu() { this.audio.stopSiren(); this.audio.suspend(false); this.state = 'menu'; this.input.enabled = false; this.monster.root.visible = false; this.monster.state = 'dormant'; this.setupMenuCamera(); this.ui.show('menu'); }
  saveSettings() {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(this.settings));
    this.input.sensitivity = this.settings.sens; this.audio.setVolume(this.settings.volume); this.r.brightness = this.settings.brightness;
    if (this.r.quality !== this.settings.quality) { this.r.setQuality(this.settings.quality); this.level.setLampCount(QUALITY[this.settings.quality].lamps); this.player.setShadowSize(QUALITY[this.settings.quality].shadowSize, QUALITY[this.settings.quality].shadows); }
  }

  // ------------------------------------------------------------ helpers
  private surface() {
    const c = GameMap.cellOf(this.player.pos.x, this.player.pos.z); const z = this.level.map.zone(c.x, c.y);
    if (this.level.puddles.some((p) => Math.hypot(p.x - this.player.pos.x, p.z - this.player.pos.z) < 1.1)) return 'water';
    return z === 'office' ? 'wood' : z === 'basement' ? 'concrete' : ['hall', 'canteen', 'procedures', 'showers'].includes(z) ? 'tile' : 'lino';
  }
  objectiveText() {
    if (this.inserted) return 'Беги к воротам в холле!';
    if (this.fuses >= 3 && this.basementOpen) return 'Вставь предохранители в щит в котельной';
    const parts = [`Предохранители: ${this.fuses}/3`];
    if (!this.keycard) parts.push('найди ключ-карту главврача'); else if (!this.basementOpen) parts.push('открой котельную ключ-картой');
    return parts.join(' · ');
  }
  private unlockBasement(sound = true) { const d = this.level.doors.find((x) => x.kind === 'L'); if (d) { d.locked = false; const led = d.pivot.parent?.getObjectByName('led') as THREE.Mesh | undefined; if (led) (led.material as THREE.MeshBasicMaterial).color.setHex(0x20ff40); } this.basementOpen = true; if (sound) this.audio.pickup(); }

  private interact(i: Interactable) {
    const a = this.audio;
    switch (i.kind) {
      case 'fuse': this.fuses++; this.taken.add(i.id); this.level.remove(i); a.pickup(); this.ui.flashMsg(`Предохранитель (${this.fuses}/3)`); if (this.monster.state === 'dormant') this.activateT = Math.min(this.activateT, 4); this.checkpoint(); break;
      case 'keycard': this.keycard = true; this.taken.add(i.id); this.level.remove(i); a.pickup(); this.ui.flashMsg('Ключ-карта главврача'); this.checkpoint(); break;
      case 'battery': this.player.battery = Math.min(1, this.player.battery + 0.5); this.taken.add(i.id); this.level.remove(i); a.click(); this.ui.flashMsg('Батарейка +50%'); break;
      case 'note': this.notes.add(i.note!); this.taken.add(i.id); this.level.remove(i); a.paper(); this.read(i.note!); break;
      case 'locker': this.toggleHide(i); break;
      case 'panel':
        if (this.inserted) break;
        if (this.fuses < 3) { a.locked(); this.ui.flashMsg(`Не хватает предохранителей: ${this.fuses}/3`); break; }
        this.inserted = true; this.level.powerOn(); a.powerOn(); this.ui.flashMsg('ТОК ПОДАН. ВОРОТА ОТКРЫТЫ. БЕГИ!', 4); this.r.flash = 0.25;
        // the siren wakes him: he knows where you are
        if (this.monster.state === 'dormant') this.monster.spawn(MONSTER_START.x, MONSTER_START.y);
        this.monster.state = 'chase'; this.monster.lastSeen.copy(this.player.pos); this.monster.hearNoise(this.player.pos); this.monster.state = 'search';
        this.checkpoint();
        break;
      case 'door': case 'gate': {
        const d = i.door!;
        if (d.kind === 'L' && d.locked) { if (this.keycard) { this.unlockBasement(); this.ui.flashMsg('Котельная открыта'); this.checkpoint(); } else { a.locked(); this.ui.flashMsg('Заперто. Нужна ключ-карта.'); break; } }
        if (d.kind === 'G' && d.locked) { a.locked(); this.ui.flashMsg('Электрозамок. Нет питания.'); break; }
        if (d.toggle(this.t)) a.door(i.pos, false);
        break;
      }
    }
    this.ui.objective(this.objectiveText()); this.ui.inventory(this);
  }
  private toggleHide(i: Interactable) {
    const p = this.player;
    if (p.hidden) { p.hidden = false; const back = new THREE.Vector3(Math.sin(i.facing!), 0, Math.cos(i.facing!)).multiplyScalar(0.9); p.pos.copy(i.pos).setY(0).add(back); p.hideSpot = null; this.ui.hidden(false); this.audio.door(i.pos, false); return; }
    p.hidden = true; p.hideSpot = { pos: i.pos.clone().setY(0), facing: (i.facing ?? 0) + Math.PI }; p.yaw = p.hideSpot.facing - Math.PI; // look out of the locker
    p.hideSpot.facing = (i.facing ?? 0); p.yaw = (i.facing ?? 0); p.pitch = 0;
    this.ui.hidden(true); this.audio.door(i.pos, false);
  }
  private read(n: number) { this.state = 'reading'; this.input.enabled = false; if (document.pointerLockElement) document.exitPointerLock(); this.ui.note(NOTES[n], this.notes.size, NOTES.length); }
  closeNote() { if (this.state !== 'reading') return; this.state = 'playing'; this.input.enabled = true; this.input.clear(); this.ui.show('hud'); if (!this.input.touch) this.r.renderer.domElement.requestPointerLock?.(); }

  // ------------------------------------------------------------ frame
  private frame() {
    const dt = Math.min(0.05, this.clock.getDelta()); this.t += dt;
    if (this.state === 'menu') {
      this.player.yaw = 0.6 + Math.sin(this.t * 0.12) * 0.5; this.player.pitch = Math.sin(this.t * 0.2) * 0.05;
      this.player.update(dt, this.input, this.level, this.t); this.level.update(dt, this.t, this.player.pos);
    } else if (this.state === 'playing') this.play(dt);
    else if (this.state === 'dying') this.dying(dt);
    this.r.flash = Math.max(0, this.r.flash - dt * 1.5);
    this.audio.listen(this.r.camera);
    this.r.render(this.t);
  }

  private play(dt: number) {
    this.time += dt;
    this.input.poll();
    if (this.input.consume('Escape') || this.input.consume('KeyP')) { this.pause(true); return; }
    const p = this.player;
    p.update(dt, this.input, this.level, this.t);
    this.level.update(dt, this.t, p.pos);
    // wake the monster
    if (this.monster.state === 'dormant') { this.activateT -= dt; if (this.activateT <= 0) { this.monster.spawn(MONSTER_START.x, MONSTER_START.y); this.audio.screech(this.monster.pos); this.ui.flashMsg('Где-то хлопнула дверь…'); } }
    // noise from slamming doors / running reaches the monster
    this.monster.update(dt, this.level, { pos: p.pos, hidden: p.hidden, noise: p.noise, flashOn: p.flashlightOn && p.battery > 0, yaw: p.yaw });
    // fear: distance + chase
    const md = this.monster.root.visible ? this.monster.pos.distanceTo(p.pos) : 99;
    const fear = Math.max(0, Math.min(1, (14 - md) / 12)) * (this.monster.state === 'chase' ? 1 : 0.6);
    this.r.fear += (fear - this.r.fear) * Math.min(1, dt * 2);
    this.audio.heartbeat(dt, this.r.fear); this.audio.breath(this.monster.pos, this.monster.root.visible && md < 20, this.t);
    const cell = GameMap.cellOf(p.pos.x, p.pos.z); const z = this.level.map.zone(cell.x, cell.y);
    this.audio.ambience(dt, p.pos, z);
    if (z !== this.zone) { this.zone = z; this.ui.zone(ZONE_NAMES[z]); }
    // caught?
    if (this.monster.root.visible && md < 1.15 && (!p.hidden || this.monster.sawHide)) { this.die(); return; }
    if (p.hidden && this.monster.sawHide && md < 1.8) { this.die(); return; }
    // interaction focus: nearest enabled thing in front of the camera
    this.focus = null; let best = 1e9;
    const fwd = new THREE.Vector3(); this.r.camera.getWorldDirection(fwd);
    for (const i of this.level.interactables) {
      if (!i.enabled) continue;
      const to = i.pos.clone().sub(this.r.camera.position); const d = to.length(); if (d > i.radius + 0.6) continue;
      if (p.hidden && i.kind !== 'locker') continue;
      const dot = to.normalize().dot(fwd); if (dot < (i.kind === 'door' || i.kind === 'gate' ? 0.35 : 0.55) && !(p.hidden && i.kind === 'locker')) continue;
      const score = d - dot * 2; if (score < best) { best = score; this.focus = i; }
    }
    if (p.hidden) this.focus = this.level.interactables.find((i) => i.kind === 'locker' && i.pos.distanceTo(p.pos.clone().setY(i.pos.y)) < 1) ?? this.focus;
    this.ui.prompt(this.focus ? this.promptFor(this.focus) : '');
    if (this.focus && this.input.consume('KeyE')) this.interact(this.focus);
    // escape: walk through the open gate
    const gate = this.level.doors.find((d) => d.kind === 'G')!;
    if (this.inserted && !gate.blocking) { const g = GameMap.world(gate.cx, gate.cy); if (Math.hypot(p.pos.x - g.x, p.pos.z - g.z) < 1.2) { this.win(); return; } }
    this.ui.bars(p.battery, p.stamina, p.exhausted);
    this.ui.inventory(this);
  }
  private promptFor(i: Interactable) {
    const pc = this.input.touch ? '' : '[E] ';
    switch (i.kind) {
      case 'fuse': return pc + 'Взять предохранитель'; case 'keycard': return pc + 'Взять ключ-карту'; case 'battery': return pc + 'Взять батарейку';
      case 'note': return pc + 'Прочитать записку'; case 'locker': return pc + (this.player.hidden ? 'Выйти из шкафа' : 'Спрятаться в шкафу');
      case 'panel': return pc + (this.inserted ? 'Ток подан' : this.fuses >= 3 ? 'Вставить предохранители' : `Электрощит (${this.fuses}/3)`);
      case 'gate': return pc + (i.door!.locked ? 'Ворота (нет питания)' : i.door!.open ? 'Закрыть ворота' : 'Открыть ворота');
      case 'door': return pc + (i.door!.kind === 'L' && i.door!.locked ? (this.keycard ? 'Открыть ключ-картой' : 'Заперто') : i.door!.open ? 'Закрыть дверь' : 'Открыть дверь');
    }
  }

  // ------------------------------------------------------------ death & win
  private die() {
    this.state = 'dying'; this.dieT = 0; this.input.enabled = false; this.deaths++;
    if (document.pointerLockElement) document.exitPointerLock();
    this.player.hidden = false; this.ui.hidden(false); this.ui.show('none');
    this.audio.scream(); this.r.flash = 0.6;
  }
  private dying(dt: number) {
    this.dieT += dt;
    const cam = this.r.camera; const fwd = new THREE.Vector3(); cam.getWorldDirection(fwd); fwd.y = 0; fwd.normalize();
    // the Orderly lunges right into the camera
    const d = Math.max(0.55, 1.4 - this.dieT * 2.5);
    this.monster.root.visible = true;
    this.monster.root.position.set(cam.position.x + fwd.x * d, cam.position.y - 2.35, cam.position.z + fwd.z * d);
    this.monster.root.rotation.y = Math.atan2(-fwd.x, -fwd.z);
    this.monster.lunge(this.t);
    cam.position.x += (Math.random() - 0.5) * 0.06; cam.rotation.z = (Math.random() - 0.5) * 0.1;
    this.player.flashlight.intensity = Math.random() < 0.5 ? 38 : 0;
    this.r.fear = 1;
    if (this.dieT > 1.6) { this.state = 'dead'; this.r.fear = 0.3; this.ui.dead(this.hasSave()); }
  }
  retry() { this.ui.hidden(false); if (this.hasSave()) this.continueGame(); else this.newGame(); }
  private win() {
    this.state = 'won'; this.input.enabled = false; this.audio.stopSiren(); if (document.pointerLockElement) document.exitPointerLock();
    localStorage.removeItem(SAVE_KEY);
    this.ui.won(this.time, this.notes.size, NOTES.length, this.deaths);
  }
  /** Debug helper for screenshots/tests: teleport to a map cell and look at a yaw. */
  debugGo(cx: number, cy: number, yaw: number, pitch = 0) { const c = GameMap.world(cx, cy); this.player.pos.set(c.x, 0, c.z); this.player.yaw = yaw; this.player.pitch = pitch; void CELL; }
}
