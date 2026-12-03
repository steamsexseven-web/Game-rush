import * as THREE from 'three';
import { EventBus } from './EventBus';
import { CELL, NOISE, PLAYER, WALL_H, setWallHeight } from './GameConfig';
import { Random } from './Random';
import { Cell, cellAt, fxw, fzw, type Layout } from '../world/Layout';
import { ExitDoor } from '../world/DoorSystem';
import { ItemSystem } from '../world/Items';
import { buildLobby, type BuiltLevel } from '../levels/lobby/LobbyBuilder';
import { LEVELS, type LevelDef } from '../levels/LevelRegistry';
import { LightingManager } from '../visuals/LightingManager';
import { PostProcessing } from '../visuals/PostProcessing';
import { Player } from '../player/Player';
import { PlayerInput } from '../player/PlayerInput';
import { Listener } from '../enemies/Listener';
import { AudioManager } from '../audio/AudioManager';
import { Inventory, ITEM_INFO } from '../inventory/Inventory';
import { SaveManager, type Settings } from '../systems/SaveManager';
import { RunManager } from '../systems/RunManager';
import { UI } from '../ui/UI';
import { loadHabitationPBR, loadLobbyPBR, type LobbyPBR } from '../visuals/PBR';

type Mode = 'menu' | 'loading' | 'play' | 'paused' | 'transition' | 'dying' | 'dead';
interface ActiveLevel { def: LevelDef; layout: Layout; built: BuiltLevel; lights: LightingManager; door: ExitDoor; items: ItemSystem; enemy: Listener | null; t: number; }

const FRAGMENTS = [
  '"...day 4. the hum never stops. I stopped walking in my shoes. it can\'t hear socks."',
  '"...if you open the exit, RUN. it hears the door from anywhere."',
  '"...threw my water bottle down the hall. it went for the glass. I went for the door."',
];

/** Owns the loop and the run lifecycle. Systems talk through the EventBus; Game wires them together. */
export class Game {
  renderer: THREE.WebGLRenderer; scene = new THREE.Scene(); camera: THREE.PerspectiveCamera;
  bus = new EventBus(); audio = new AudioManager(); inv = new Inventory();
  save: SaveManager; ui: UI; input: PlayerInput; player: Player; run: RunManager;
  post: PostProcessing | null = null; level: ActiveLevel | null = null;
  mode: Mode = 'menu'; private clock = new THREE.Clock(); private time = 0; private fade = 0; private danger = 0;
  private hemi: THREE.HemisphereLight; private transT = 0; private deathT = 0; private eventT = 20; private rng = new Random(Random.newSeed());
  private vig = document.getElementById('vig')!; private dangerEl = document.getElementById('danger')!;
  private fpsAcc = 0; private fpsN = 0; private fps = 60; private resScale = 1; private lowFpsT = 0; private levelStart = 0;
  constructor(canvas: HTMLCanvasElement) {
    this.input = new PlayerInput(canvas, document.getElementById('ui')!);
    this.save = new SaveManager(typeof localStorage !== 'undefined' ? localStorage : null, this.input.touch);
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace; this.renderer.toneMapping = THREE.NeutralToneMapping; this.renderer.toneMappingExposure = this.exposure;
    this.camera = new THREE.PerspectiveCamera(this.save.settings.fov, 1, 0.05, 70);
    this.scene.add(this.camera);
    this.hemi = new THREE.HemisphereLight('#fff0c0', '#5a4a28', 0.4); this.scene.add(this.hemi);
    this.player = new Player(this.camera, this.bus);
    this.run = new RunManager(Object.keys(LEVELS).filter((k) => LEVELS[k].inRun));
    this.ui = new UI(this.save, (s) => this.applySettings(s));
    this.ui.setControlsHint(this.input.touch);
    this.applySettings(this.save.settings);
    addEventListener('resize', () => this.resize()); this.resize();
    this.wireEvents(); this.wireButtons();
    this.ui.screen('menu');
    this.renderer.setAnimationLoop(() => this.frame());
  }
  private applySettings(s: Settings) {
    this.camera.fov = s.fov; this.camera.updateProjectionMatrix(); this.audio.setVolume(s.volume);
    // Lens/camera post chain: MSAA target, bloom on troffers, sharpening, fringe, grain (see PostProcessing.ts)
    this.post?.dispose();
    this.post = s.postFx === false ? null : new PostProcessing(this.renderer, this.scene, this.camera, s.quality);
    this.resize();
  }
  private resize() {
    const q = this.save.settings.quality; const dpr = devicePixelRatio || 1;
    const base = q === 'low' ? Math.min(dpr, 1.5) : q === 'medium' ? Math.min(dpr, 1.75) : Math.min(dpr, 2);
    this.renderer.setPixelRatio(base * this.resScale); this.renderer.setSize(innerWidth, innerHeight, false);
    this.camera.aspect = innerWidth / innerHeight; this.camera.updateProjectionMatrix();
    this.post?.setSize(innerWidth, innerHeight);
  }
  private wireButtons() {
    const el = (id: string) => document.getElementById(id)!;
    el('play').onclick = () => this.startRun();
    el('resume').onclick = () => this.resume();
    el('quit').onclick = () => { this.recordDeathOrQuit(false); this.toMenu(); };
    el('deadMenu').onclick = () => this.toMenu();
    this.renderer.domElement.addEventListener('click', () => { if (this.mode === 'play' && !this.input.touch && document.pointerLockElement !== this.renderer.domElement) this.lock(); });
    document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement && this.mode === 'play' && !this.input.touch) this.pause(); });
    addEventListener('visibilitychange', () => { if (document.hidden && this.mode === 'play') this.pause(); });
  }
  private wireEvents() {
    this.bus.on('sound', (e) => {
      if (e.kind === 'footstep' || e.kind === 'run') this.audio.footstep(this.player.mode, e.loudness);
      else if (e.kind === 'bottle') this.audio.play('bottle', e.pos);
    });
    this.bus.on('door:opened', (e) => { this.audio.play('door', e.pos.clone().setY(1.2)); if (this.level?.enemy) { setTimeout(() => this.level?.enemy && this.audio.play('shriek', this.level.enemy.pos.clone().setY(1.7)), 900); this.ui.toast('The mechanism is LOUD. It heard that.', 3); } });
    this.bus.on('transition:begin', () => this.beginTransition());
    this.bus.on('transition:sealed', () => { const d = this.level?.door; if (d) { this.audio.play('slam', d.center); setTimeout(() => this.audio.play('seal', d.center), 250); } });
    this.bus.on('enemy:state', (e) => { if (e.state === 'LISTEN' && this.level?.enemy) this.audio.play('click', this.level.enemy.pos.clone().setY(1.8)); });
  }
  private lock() { const c = this.renderer.domElement as any; try { const p = c.requestPointerLock?.({ unadjustedMovement: true }); p?.catch?.(() => c.requestPointerLock()); } catch { c.requestPointerLock?.(); } }

  // ---------- run lifecycle ----------
  private pbr: LobbyPBR | null = null; private pbrHab: LobbyPBR | null = null; exposure = 1.0;
  private async startRun() {
    this.ui.screen('loading');
    try { this.pbr = await loadLobbyPBR(this.renderer); } catch { this.pbr = null; }
    this.audio.init(); this.audio.setVolume(this.save.settings.volume);
    this.run.reset(performance.now() / 1000);
    this.save.stats.runs++; this.save.save();
    this.inv.clear();
    const first = this.run.pool.includes('lobby') ? 'lobby' : this.run.nextLevel(); this.run.current = first;
    this.loadLevel(first);
    if (!this.input.touch) this.lock();
  }
  private loadLevel(id: string) {
    this.mode = 'loading'; this.ui.screen('loading');
    this.unloadLevel();
    const def = LEVELS[id]; setWallHeight(def.ceilH ?? 2.75); this.exposure = def.exposure ?? 1.0;
    const layout = def.generate((window as unknown as { __seed?: number }).__seed ?? Random.newSeed());
    const theme = def.theme ?? 'lobby'; const built = buildLobby(layout, this.save.settings.quality, theme === 'habitation' ? this.pbrHab : def.id === 'lobby' ? this.pbr : null, theme); this.scene.add(built.group);
    const pool = this.save.settings.quality === 'low' ? 4 : this.save.settings.quality === 'medium' ? 6 : 8;
    const lights = new LightingManager(this.scene, layout.fixtures, pool, new THREE.Color(def.lamp ?? '#ffd65a'), def.panelScale ?? 1);
    this.audio.setRoom(def.surface ?? 'carpet'); if (this.run.depth > 0) this.audio.play('arrive');
    const door = new ExitDoor(layout.exit, this.bus); this.scene.add(door.group);
    const items = new ItemSystem(this.scene, layout.items, this.bus);
    const enemy = def.hasCreature ? new Listener(layout, this.bus) : null; if (enemy) this.scene.add(enemy.model.root);
    this.scene.fog = new THREE.FogExp2(def.fog, def.fogDensity); this.scene.background = new THREE.Color(def.fog);
    this.hemi.color.set(def.ambientSky); this.hemi.groundColor.set(def.ambientGround); this.hemi.intensity = def.ambient;
    this.level = { def, layout, built, lights, door, items, enemy, t: 0 };
    const s = layout.spawn; this.player.spawn((s.x + 0.5) * CELL, (s.y + 0.5) * CELL, Math.atan2(-s.dx, -s.dy));
    this.player.frozen = false; this.input.enabled = true; this.input.resetToggles(); this.input.clearPressed();
    this.inv.clear(); this.eventT = 20 + this.rng.next() * 20; this.danger = 0; this.levelStart = this.time;
    if (!this.save.stats.uniqueLevels.includes(id)) { this.save.stats.uniqueLevels.push(id); this.save.save(); }
    // warm up shaders before showing the frame to avoid a hitch on first look
    this.renderer.compile(this.scene, this.camera);
    this.ui.card(true, def.subtitle, def.title, `depth ${this.run.depth + 1}`);
    this.fade = 1; this.mode = 'play'; this.ui.screen('none'); this.ui.hud(true, this.input.touch);
    setTimeout(() => this.ui.card(false), 1600);
    setTimeout(() => this.ui.toast(def.intro, 4), 1800);
  }
  private unloadLevel() {
    const L = this.level; if (!L) return;
    this.scene.remove(L.built.group, L.door.group); L.built.dispose(); L.lights.dispose(); L.door.dispose(); L.items.dispose();
    if (L.enemy) { this.scene.remove(L.enemy.model.root); L.enemy.dispose(); }
    this.audio.updateCreature(new THREE.Vector3(), 0, 0, false, false);
    this.level = null;
  }
  private beginTransition() {
    if (this.mode !== 'play') return; // guard against double transition
    this.mode = 'transition'; this.transT = 0; this.input.enabled = false; this.player.frozen = true;
    setTimeout(() => this.audio.play('warp'), 700);
    // stream the next level's materials while the door closes (keeps memory low: only the current level's textures are resident)
    this.nextId = this.run.nextLevel();
    this.nextReady = LEVELS[this.nextId].theme === 'habitation' && !this.pbrHab
      ? loadHabitationPBR(this.renderer).then((p) => { this.pbrHab = p; }).catch(() => { this.pbrHab = null; })
      : Promise.resolve();
  }
  private nextId: string | null = null; private nextReady: Promise<void> = Promise.resolve();
  private finishTransition() {
    const L = this.level!; const st = this.save.stats; const dt = this.time - this.levelStart;
    st.levelsCleared++; this.run.depth++; st.longestRun = Math.max(st.longestRun, this.run.depth); st.bestStreak = Math.max(st.bestStreak, this.run.depth);
    if (L.def.hasCreature) st.fastestExit = st.fastestExit === null ? dt : Math.min(st.fastestExit, dt);
    st.totalSurvival += dt; this.save.save();
    const id = this.nextId ?? this.run.nextLevel(); this.nextId = null;
    this.mode = 'loading';
    void this.nextReady.then(() => this.loadLevel(id));
  }
  private die(cause: string) {
    if (this.mode !== 'play') return;
    this.mode = 'dying'; this.deathT = 0; this.input.enabled = false; this.player.frozen = true;
    this.audio.play('death'); this.bus.emit('player:died', { cause });
  }
  private recordDeathOrQuit(death: boolean) {
    const st = this.save.stats; if (death) st.deaths++;
    if (this.level) st.totalSurvival += this.time - this.levelStart;
    st.longestRun = Math.max(st.longestRun, this.run.depth); this.save.save();
  }
  private toMenu() { this.unloadLevel(); this.inv.clear(); this.mode = 'menu'; this.ui.hud(false, false); this.ui.screen('menu'); if (document.pointerLockElement) document.exitPointerLock(); }
  private pause() { if (this.mode !== 'play') return; this.mode = 'paused'; this.ui.screen('pause'); this.ui.hud(false, false); }
  private resume() { this.mode = 'play'; this.ui.screen('none'); this.ui.hud(true, this.input.touch); if (!this.input.touch) this.lock(); this.clock.getDelta(); }

  // ---------- frame ----------
  private solidAt = (x: number, y: number) => {
    const L = this.level!; const c = cellAt(L.layout, x, y);
    if (c === Cell.Wall) return true;
    if (c === Cell.Door) return !L.door.passable();
    if (c === Cell.Vestibule) return L.door.state === 'CLOSED' || L.door.state === 'SEALED' && false;
    return false;
  };
  private frame() {
    const dt = Math.min(0.05, this.clock.getDelta()); this.time += dt;
    this.fpsAcc += dt; this.fpsN++;
    if (this.fpsAcc >= 0.5) { this.fps = Math.round(this.fpsN / this.fpsAcc); this.fpsAcc = 0; this.fpsN = 0; this.dynamicRes(); }
    const L = this.level;
    if (L && (this.mode === 'play' || this.mode === 'transition' || this.mode === 'dying')) this.updateLevel(dt, L);
    this.fade = this.mode === 'dying' ? Math.min(1, this.deathT / 2.2) : this.mode === 'transition' ? Math.max(0, (this.transT - 2.2) / 0.8) : Math.max(0, this.fade - dt * 1.2);
    if (this.mode === 'menu') { this.renderer.setClearColor('#0b0a07'); this.renderer.clear(); return; }
    if (!L) return;
    this.player.fovBase = this.save.settings.fov;
    if (this.post) { this.renderer.toneMappingExposure = this.exposure; this.post.render(this.time, this.danger, this.fade, this.mode === 'transition' ? Math.min(1, Math.max(0, (this.transT - 0.8) / 2.2)) : 0); }
    else { this.renderer.toneMappingExposure = this.exposure * (1 - this.fade); this.renderer.render(this.scene, this.camera); }
    this.vig.style.opacity = this.post ? '0' : String(0.55 + this.danger * 0.45); this.dangerEl.style.opacity = String(this.danger * 0.5);
  }
  private dynamicRes() {
    if (this.mode !== 'play') return;
    if (this.fps < 38) { this.lowFpsT += 0.5; if (this.lowFpsT >= 2 && this.resScale > 0.75) { this.resScale -= 0.1; this.lowFpsT = 0; this.resize(); } }
    else { this.lowFpsT = 0; if (this.fps > 57 && this.resScale < 1) { this.resScale = Math.min(1, this.resScale + 0.05); this.resize(); } }
  }
  private updateLevel(dt: number, L: ActiveLevel) {
    L.t += dt; this.input.poll();
    if (this.mode === 'play' && this.input.justPressed('Escape')) { this.pause(); return; }
    const col = { solidAt: this.solidAt };
    this.player.update(dt, this.input, col, this.save.settings);
    L.lights.update(dt, this.player.pos.x, this.player.pos.z);
    L.door.update(dt, this.time);
    L.items.update(dt, col, WALL_H);
    // light around player: drives creature sight + fluorescent buzz level
    let prox = 0; for (const f of L.layout.fixtures) { if (f.state === 'off') continue; const d = Math.hypot(fxw(f) - this.player.pos.x, fzw(f) - this.player.pos.z); if (d < 4) prox = Math.max(prox, (1 - d / 4) * L.lights.level(f)); }
    if (this.mode === 'play') this.interact(L);
    // threshold: player fully past the door plane into the lit vestibule
    const pc = cellAt(L.layout, Math.floor(this.player.pos.x / CELL), Math.floor(this.player.pos.z / CELL));
    if (this.mode === 'play' && pc === Cell.Vestibule && L.door.passable()) L.door.crossed();
    if (L.enemy) {
      const killed = L.enemy.update(dt, this.player.pos, this.player.noise, prox > 0.25, L.door.state === 'OPEN' || L.door.state === 'OPENING');
      const occl = Math.pow(0.45, Math.min(4, this.wallsBetween(L, L.enemy.pos)));
      this.audio.updateCreature(L.enemy.pos, 1, occl, L.enemy.awareness >= 1, true);
      const dist = L.enemy.pos.distanceTo(this.player.pos);
      this.danger += ((L.enemy.awareness >= 1 ? Math.max(0.3, 1 - dist / 14) : dist < 6 ? 0.25 : 0) - this.danger) * Math.min(1, dt * 2);
      if (killed && this.mode === 'play') this.die('THE LISTENER');
      if (this.mode === 'dying') { // face the creature
        const to = L.enemy.pos.clone().sub(this.player.pos); const yaw = Math.atan2(-to.x, -to.z);
        this.player.yaw += (yaw - this.player.yaw) * Math.min(1, dt * 6); this.player.pitch += (0.25 - this.player.pitch) * Math.min(1, dt * 4);
      }
    } else this.danger = Math.max(0, this.danger - dt);
    this.audio.setDanger(this.danger, this.player.stamina < PLAYER.staminaMax * 0.25); this.audio.tick(dt, prox); this.audio.setListener(this.camera);
    if (this.mode === 'play') this.atmosphere(dt, L);
    if (this.mode === 'transition') {
      this.transT += dt;
      // walk the player through the vestibule, then the door closes behind them
      const out = L.door.out; if (this.transT < 1.2) { this.player.pos.addScaledVector(out, dt * 1.1); }
      const yaw = Math.atan2(out.x, out.z) + Math.PI; this.player.yaw += (yaw - this.player.yaw) * Math.min(1, dt * 3);
      if (this.transT > 0.5) L.door.beginClose();
      if (this.transT > 3.2) { this.finishTransition(); return; }
    }
    if (this.mode === 'dying') { this.deathT += dt; if (this.deathT > 2.6) { this.recordDeathOrQuit(true); const depth = this.run.depth; this.unloadLevel(); this.mode = 'dead'; this.ui.hud(false, false);
      if (document.pointerLockElement) document.exitPointerLock();
      this.ui.dead([['Levels cleared this run', depth], ['Time in last level', `${Math.floor(L.t)}s`], ['Total deaths', this.save.stats.deaths], ['Longest run', this.save.stats.longestRun]]); return; } }
    this.ui.update(dt, this.player.stamina / PLAYER.staminaMax, this.player.noise, this.inv, `${L.def.subtitle} · ${L.def.title} · depth ${this.run.depth + 1}`, this.save.settings.showFps ? this.fps : null);
  }
  private wallsBetween(L: ActiveLevel, p: THREE.Vector3) {
    const a = this.player.pos, n = Math.ceil(a.distanceTo(p) / (CELL * 0.5)); let w = 0;
    for (let i = 1; i < n; i++) { const t = i / n; if (cellAt(L.layout, Math.floor((a.x + (p.x - a.x) * t) / CELL), Math.floor((a.z + (p.z - a.z) * t) / CELL)) === Cell.Wall) w++; }
    return w;
  }
  private interact(L: ActiveLevel) {
    let prompt = '';
    const toDoor = L.door.center.clone().setY(1.1).sub(this.camera.position); const fwd = new THREE.Vector3(); this.camera.getWorldDirection(fwd);
    const nearDoor = toDoor.length() < 2.0 && toDoor.normalize().dot(fwd) > 0.6;
    const item = L.items.focus(this.camera);
    if (nearDoor && L.door.state === 'CLOSED') prompt = this.input.touch ? 'USE: open EXIT' : '[E] Open EXIT';
    else if (item) prompt = (this.input.touch ? 'USE: ' : '[E] ') + 'Take ' + ITEM_INFO[item.type].name;
    this.ui.prompt(prompt);
    if (this.input.justPressed('KeyE')) {
      if (nearDoor && L.door.state === 'CLOSED') L.door.interact();
      else if (item) {
        if (this.inv.add(item.type)) {
          L.items.take(item); this.audio.play('pickup'); this.bus.emit('sound', { pos: this.player.pos.clone(), loudness: NOISE.item, kind: 'item', fromPlayer: true });
          if (item.type === 'fragment') {
            const id = `lobby-fragment-${this.save.stats.secretsFound.length % FRAGMENTS.length}`;
            if (!this.save.stats.secretsFound.includes(id)) { this.save.stats.secretsFound.push(id); this.save.save(); }
            this.ui.toast('SIGNAL FRAGMENT: ' + FRAGMENTS[this.save.stats.secretsFound.length % FRAGMENTS.length], 7);
          } else this.ui.toast(`${ITEM_INFO[item.type].name} — ${ITEM_INFO[item.type].desc}`, 3);
        } else this.ui.toast('Cannot carry more.', 1.5);
      }
    }
    if (this.input.justPressed('KeyF') || this.input.justPressed('Mouse2')) {
      if (this.inv.take('bottle')) { const d = new THREE.Vector3(); this.camera.getWorldDirection(d); L.items.throwBottle(this.camera.position.clone(), d); }
      else this.ui.toast('No bottles.', 1.2);
    }
    if (this.input.justPressed('KeyQ')) {
      if (this.inv.take('almond')) { this.player.stamina = PLAYER.staminaMax; this.audio.play('drink'); this.ui.toast('Stamina restored.', 1.5); }
      else this.ui.toast('No Almond Water.', 1.2);
    }
  }
  /** Atmospheric director: rare, quiet events — distant knocks, a zone's lights dying for a while. */
  private atmosphere(dt: number, L: ActiveLevel) {
    this.eventT -= dt; if (this.eventT > 0) return;
    this.eventT = 25 + this.rng.next() * 35;
    const roll = this.rng.next();
    if (roll < 0.5) {
      const p = L.layout.patrol.length ? this.rng.pick(L.layout.patrol) : L.layout.spawn;
      const pos = new THREE.Vector3((p.x + 0.5) * CELL, 1.2, (p.y + 0.5) * CELL);
      if (pos.distanceTo(this.player.pos) > 8) { this.audio.play('knock', pos); this.bus.emit('sound', { pos, loudness: 0.5, kind: 'ambient', fromPlayer: false }); }
    } else {
      const zones = [...new Set(L.layout.fixtures.map((f) => f.zone))];
      const near = L.layout.fixtures.filter((f) => Math.hypot(fxw(f) - this.player.pos.x, fzw(f) - this.player.pos.z) < 14).map((f) => f.zone);
      const z = near.length ? this.rng.pick(near) : this.rng.pick(zones);
      L.lights.blackout.set(z, 6 + this.rng.next() * 8);
    }
  }
}
