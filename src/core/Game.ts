import * as THREE from 'three';
import { RenderSystem } from '../engine/RenderSystem';
import { detectQuality, type QualityLevel } from '../engine/Quality';
import { CameraRig } from '../camera/CameraRig';
import { CityManager } from '../environment/CityManager';
import { DISTRICTS } from '../environment/District';
import { WorldContent, type Collider } from '../world/WorldContent';
import { SlimeModel } from '../player/SlimeModel';
import { PlayerController } from '../player/PlayerController';
import { buildAccessory, buildBoard, buildDome, buildWings } from '../player/Accessories';
import { TurboPigModel } from '../enemies/TurboPigModel';
import { ChaseSystem } from '../enemies/ChaseSystem';
import { SlimeFX } from '../effects/SlimeFX';
import { InputManager, type InputAction } from '../input/InputManager';
import { audio } from '../audio/AudioManager';
import { SaveManager } from '../save/SaveManager';
import { POWERS, type PowerId } from '../powerups/PowerUps';
import { CATALOG, item } from '../shop/Catalog';
import { applyStats, emptyStats, refreshDaily, type RunStats } from '../missions/Missions';
import { checkAchievements } from '../progression/Achievements';
import { PerfMonitor } from '../performance/PerfMonitor';
import { bus } from './EventBus';
import { PLAYER_DEPTH, PLAYER_WIDTH, LANES, speedForDistance, clamp, damp, MAX_SPEED, START_SPEED } from './constants';
import type { UI } from '../ui/UI';

export type GameState = 'loading' | 'menu' | 'playing' | 'paused' | 'dying' | 'gameover';

export class Game {
  state: GameState = 'loading';
  readonly rs: RenderSystem;
  readonly rig: CameraRig;
  readonly city: CityManager;
  readonly world: WorldContent;
  readonly slime: SlimeModel;
  readonly pig: TurboPigModel;
  readonly fx: SlimeFX;
  readonly player = new PlayerController();
  readonly chase = new ChaseSystem();
  readonly input: InputManager;
  readonly save = new SaveManager();
  readonly perf = new PerfMonitor();
  ui!: UI;
  private clock = new THREE.Clock();
  private decoy: SlimeModel | null = null;
  private board = buildBoard(); private wings = buildWings(); private dome = buildDome();
  private hat: THREE.Object3D | null = null;
  powers = new Map<PowerId, number>();
  stats: RunStats = emptyStats(); private flushed: RunStats = emptyStats();
  coins = 0; score = 0; multiplier = 1; distance = 0; speed = START_SPEED;
  private cleanDist = 0; private stepT = 0; private flushT = 0; private dieT = 0; private lastX = 0;
  private continued = false; private wasOnRoof = false; private lettersRun = new Set<string>();
  private menuT = 0; private menuRot = 0; private dragX: number | null = null; preview = false;
  private achievementsExtra: string[] = [];
  qualityLevel: QualityLevel = 'high';

  constructor(canvas: HTMLCanvasElement) {
    this.rs = new RenderSystem(canvas);
    this.rig = new CameraRig(window.innerWidth / window.innerHeight);
    this.rs.setCamera(this.rig.camera);
    const s = this.save.data.settings;
    this.qualityLevel = s.quality === 'auto' ? detectQuality() : s.quality;
    const prof = { low: [140, 50, 160], medium: [220, 80, 260], high: [300, 120, 380], ultra: [420, 170, 560] }[this.qualityLevel];
    const district = DISTRICTS[0];
    this.city = new CityManager(this.rs.scene);
    this.city.setSky(district.skyTop, district.skyHorizon);
    this.world = new WorldContent(this.rs.scene);
    this.slime = new SlimeModel(this.qualityLevel === 'low' ? 24 : this.qualityLevel === 'medium' ? 32 : 44, this.qualityLevel === 'high' || this.qualityLevel === 'ultra');
    this.rs.scene.add(this.slime.root);
    this.pig = new TurboPigModel();
    this.rs.scene.add(this.pig.root);
    this.fx = new SlimeFX(this.rs.scene, prof[0], prof[1], prof[2]);
    this.input = new InputManager(canvas);
    this.input.onTap = () => this.onTap();
    this.rs.applyQuality(this.qualityLevel);
    this.city.propDensity = this.rs.profile.propDensity;
    this.perf.target = this.rs.profile.targetFps;
    this.perf.onScale = (sc) => this.rs.setResolutionScale(sc);
    audio.setVolumes({ master: s.master, music: s.music, sfx: s.sfx });
    this.board.visible = false; this.wings.visible = false; this.dome.visible = false;
    this.slime.root.add(this.board, this.wings, this.dome);
    this.pig.stepCallback = () => { if (this.state === 'playing' && this.chase.gap < 11) { audio.play('pigStep', { dist: this.chase.gap }); if (this.chase.gap < 5) this.rig.shake(0.08); } };
    this.world.onHonk = (pan, dist) => audio.play('horn', { pan: pan * 0.3, dist: dist * 0.5 });
    this.world.onDust = (x, z) => this.fx.dust(x, z);
    refreshDaily(this.save.data);
    this.applyCosmetics();
    // drag to rotate the slime in the menu / shop preview
    canvas.addEventListener('pointerdown', (e) => { if (this.state === 'menu') this.dragX = e.clientX; });
    window.addEventListener('pointermove', (e) => { if (this.dragX !== null && this.state === 'menu') { this.menuRot += (e.clientX - this.dragX) * 0.012; this.dragX = e.clientX; } });
    window.addEventListener('pointerup', () => (this.dragX = null));
    window.addEventListener('resize', () => this.resize());
    document.addEventListener('visibilitychange', () => { if (document.hidden && this.state === 'playing') this.pause(true); });
    this.resize();
    this.setupMenuWorld();
  }

  // ------------------------------------------------------------------ lifecycle
  start() { this.state = 'menu'; this.clock.start(); this.loop(); }
  private loop = () => {
    requestAnimationFrame(this.loop);
    const dt = Math.min(0.05, this.clock.getDelta());
    try { this.update(dt); } catch (e) { console.error(e); }
    this.rs.render(this.rig.camera);
    this.perf.tick(dt, this.rs.renderer, { particles: this.fx.activeCount, ...this.city.stats, ...this.world.stats });
    this.ui?.debug(this.perf.stats);
  };
  private resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.rs.resize(w, h); this.rig.resize(w / h);
  }

  private setupMenuWorld() {
    this.player.reset(); this.city.reset(1); this.world.reset(12345);
    this.city.update(0, 0); this.slime.root.position.set(0, 0, 0); this.slime.play('idle');
    this.pig.root.position.set(5.5, 0, -34); this.pig.root.rotation.y = 0; this.pig.play('idle', 0.1, true); this.pig.root.visible = true;
    this.fx.clear();
  }

  applyCosmetics() {
    const eq = this.save.data.equipped;
    const skin = item(eq.skin)?.skin ?? CATALOG[0].skin!;
    this.slime.applySkin(skin);
    const trail = item(eq.trail)?.trail;
    this.fx.setColor(trail?.rainbow ? 0xffffff : eq.trail === 'trail_green' ? skin.color : trail?.color ?? skin.color, !!trail?.rainbow || !!skin.rainbow);
    if (this.hat) this.hat.removeFromParent();
    this.hat = buildAccessory(eq.hat);
    if (this.hat) (this.hat.userData.anchor === 'face' ? this.slime.faceAnchor : this.slime.hatAnchor).add(this.hat);
  }
  setQuality(level: QualityLevel | 'auto') {
    this.save.data.settings.quality = level; this.save.save();
    this.qualityLevel = level === 'auto' ? detectQuality() : level;
    this.rs.applyQuality(this.qualityLevel);
    this.city.propDensity = this.rs.profile.propDensity;
    this.perf.target = this.rs.profile.targetFps;
  }

  // ------------------------------------------------------------------ run control
  startRun() {
    audio.unlock(); audio.startMusic();
    this.player.reset(); this.chase.reset(); this.powers.clear(); this.fx.clear();
    const seed = (Date.now() & 0xffff) + 1;
    this.city.reset(seed % 97 + 1); this.world.reset(seed);
    this.stats = emptyStats(); this.flushed = emptyStats(); this.stats.runs = 1;
    this.coins = 0; this.score = 0; this.multiplier = 1; this.distance = 0; this.cleanDist = 0; this.continued = false; this.lettersRun.clear();
    this.achievementsExtra = [];
    this.slime.root.rotation.y = Math.PI; this.slime.root.position.set(0, 0, 0);
    this.slime.play('run'); this.slime.express('scared', 1.2);
    this.pig.root.visible = true; this.pig.root.rotation.y = Math.PI; this.pig.play('roar', 0.1, true);
    this.chase.gap = 4.5;
    this.rig.snap(new THREE.Vector3(0, 0, 0));
    audio.play('roar', { dist: 4 }); this.rig.shake(0.5);
    this.updatePowerVisuals();
    this.state = 'playing'; this.input.enabled = true; this.input.clear();
    this.ui.show('hud');
    if (!this.save.data.settings.tutorialDone) this.ui.tutorial(true);
    bus.emit('runStart', {});
  }
  pause(p: boolean) {
    if (p && this.state === 'playing') { this.state = 'paused'; this.input.enabled = false; audio.pauseAll(true); this.ui.show('pause'); }
    else if (!p && this.state === 'paused') { this.state = 'playing'; this.input.enabled = true; this.input.clear(); audio.pauseAll(false); this.ui.show('hud'); }
  }
  toMenu() {
    audio.pauseAll(false); audio.stopMusic(); audio.setTension(0);
    this.state = 'menu'; this.input.enabled = false; this.preview = false;
    this.setupMenuWorld(); this.ui.show('menu');
  }
  canContinue() { return !this.continued && this.save.data.gems >= 1; }
  continueRun() {
    if (!this.canContinue()) return;
    this.save.data.gems -= 1; this.continued = true; this.save.save();
    // clear the road ahead and give a short shield so the restart is fair
    for (const c of [...this.world.colliders]) if (c.z < this.player.z + 4 && c.z > this.player.z - 60) this.world.smash(c);
    this.chase.danger = 0; this.chase.gap = 10; this.powers.set('dome', 4); this.updatePowerVisuals();
    this.slime.play('recover'); this.pig.play('stumble', 0.2, true);
    this.state = 'playing'; this.input.enabled = true; this.input.clear(); this.ui.show('hud');
  }

  // ------------------------------------------------------------------ update
  private update(dt: number) {
    if (this.state === 'menu') return this.updateMenu(dt);
    if (this.state === 'playing') this.updatePlay(dt);
    else if (this.state === 'dying') this.updateDying(dt);
    else if (this.state === 'gameover') { this.slime.update(dt); this.pig.update(dt); this.fx.update(dt); }
    for (const a of this.input.drain()) if (a === 'pause') this.pause(this.state === 'playing');
  }

  private updateMenu(dt: number) {
    this.menuT += dt;
    this.slime.root.rotation.y = damp(this.slime.root.rotation.y, this.menuRot + Math.sin(this.menuT * 0.5) * 0.25, 6, dt);
    if (this.slime.anim === 'excited' && this.menuT % 100 > 0 && Math.random() < dt * 0.8) this.slime.play('idle');
    const hop = this.slime.anim === 'excited' ? Math.abs(Math.sin(this.menuT * 7)) * 0.5 : 0;
    this.slime.root.position.y = hop;
    this.slime.lookTarget.set(Math.sin(this.menuT * 0.7) * 0.8, Math.sin(this.menuT * 0.43) * 0.4);
    this.slime.update(dt, hop);
    if (Math.random() < dt * 1.5) this.fx.decal((Math.random() - 0.5) * 1.2, (Math.random() - 0.5) * 1.2, 0.2 + Math.random() * 0.2, 2.5);
    // Turbo Pig lurks down the street and roars now and then
    const cyc = this.menuT % 12;
    if (cyc < dt * 1.5) { this.pig.play('roar', 0.2, true); }
    if (this.pig.oneShotDone && this.pig.anim === 'roar') this.pig.play('idle');
    this.pig.update(dt);
    this.city.update(dt, 0); this.fx.update(dt);
    const close = this.preview;
    const cam = this.rig.camera;
    const tp = close ? new THREE.Vector3(0.5, 1.25, 3.0) : new THREE.Vector3(1.4, 2.0, 5.2);
    cam.position.lerp(tp, 1 - Math.exp(-4 * dt));
    cam.lookAt(close ? 0.5 : -0.3, close ? 0.75 : 1.4, close ? 0 : -6);
    this.rs.followShadow(0);
  }

  private onTap() {
    if (this.state !== 'menu') return;
    audio.unlock();
    this.slime.play('excited'); this.slime.express('excited', 1.2);
    audio.play('jump'); this.fx.jumpDrops(0, 0.4, 0);
  }

  private handleInput(a: InputAction) {
    const p = this.player;
    if (a === 'left' || a === 'right') { const dir = a === 'left' ? -1 : 1; if (p.move(dir)) { this.stats.laneChanges++; this.slime.steer(-dir); } }
    else if (a === 'up') p.jump();
    else if (a === 'down') p.slide();
    if (!this.save.data.settings.tutorialDone) this.ui.tutorialStep(a);
  }

  private updatePlay(dt: number) {
    for (const a of this.input.drain()) { if (a === 'pause') { this.pause(true); return; } this.handleInput(a); }
    const p = this.player;
    const slow = this.powers.has('slow');
    this.speed = speedForDistance(this.distance) * (slow ? 0.62 : 1);
    this.lastX = p.x;
    p.springJumps = this.powers.has('spring');
    p.flying = this.powers.has('wings');
    p.hover = this.powers.has('board') ? 0.35 : 0;
    p.update(dt, this.speed, this.world.colliders);
    const dd = -p.z - this.distance; this.distance = -p.z; this.stats.distance = this.distance;
    this.cleanDist += dd; this.stats.noHit += dt;
    this.multiplier = 1 + Math.min(4, Math.floor(this.cleanDist / 300));
    this.score += dd * this.multiplier;
    const speedK = clamp((this.speed - START_SPEED) / (MAX_SPEED - START_SPEED), 0, 1);

    // player events -> animation, vfx, audio
    for (const ev of p.events) {
      switch (ev) {
        case 'jump': case 'springJump': this.slime.play('jumpStart'); this.fx.jumpDrops(p.x, p.y, p.z); audio.play(ev === 'jump' ? 'jump' : 'springJump'); this.stats.jumps++; bus.emit('jump', { spring: ev === 'springJump' }); break;
        case 'land': case 'hardLand': this.slime.play('land'); this.fx.landSplash(p.x, p.y, p.z, ev === 'hardLand'); audio.play('land'); audio.play('splash'); this.rig.landDip(ev === 'hardLand' ? 0.35 : 0.15); if (ev === 'hardLand') { this.rig.shake(0.15); audio.vibrate(15); } break;
        case 'slide': this.slime.play('slide'); audio.play('slide'); this.stats.slides++; break;
        case 'laneLeft': case 'laneRight': audio.play('whoosh', { pan: ev === 'laneLeft' ? -0.5 : 0.5 }); break;
        case 'bumpWall': this.slime.express('angry', 0.5); this.rig.shake(0.1); break;
      }
    }
    p.events.length = 0;
    if (this.slime.anim === 'land' || this.slime.anim === 'recover' || this.slime.anim === 'hit') { if (p.grounded && !p.sliding && Math.random() < dt * 6) this.slime.play('run'); }
    if (this.slime.anim === 'slide' && !p.sliding) this.slime.play('run');
    if (p.flying) this.slime.play('fly'); else if (this.powers.has('board') && p.grounded && !p.sliding && this.slime.anim !== 'land') this.slime.play('board');
    else if ((this.slime.anim === 'fly' || this.slime.anim === 'board') && p.grounded) this.slime.play('run');
    if (!p.grounded && !p.flying && this.slime.anim === 'run') this.slime.play('jumpLoop');

    this.collide();
    if (this.state !== 'playing') return;

    if (p.onRoof && !this.wasOnRoof) this.stats.roofs++;
    this.wasOnRoof = p.onRoof;

    // trail & running goo
    this.stepT -= dt;
    if (p.grounded && this.stepT <= 0 && p.hover === 0) { this.stepT = 0.09; if (p.sliding) this.fx.slideTrail(p.x, p.z); else this.fx.runStep(p.x, p.z, this.speed); }
    if (p.flying && Math.random() < dt * 20) this.fx.drop(p.x, p.y + 0.2, p.z + 0.4, (Math.random() - 0.5), -1, 2, 0.06, 0.7);
    if (this.powers.has('rainbow') && Math.random() < dt * 30) this.fx.spark(p.x, p.y + 0.6, p.z, new THREE.Color().setHSL(Math.random(), 1, 0.6), 1, 2, 0.6, 0.5, 0);
    if (this.powers.has('board') && Math.random() < dt * 20) this.fx.spark(p.x, p.y - 0.1, p.z + 0.6, 0x7fffd0, 1, 1, 0.5, 0.4, 0);

    // collectibles
    const got = this.world.animateCollectibles(dt, p.x, p.y, p.z, this.powers.has('magnet'));
    for (const c of got) {
      if (c.kind === 'coin') { this.coins++; this.stats.coins++; this.score += 10 * this.multiplier; this.fx.coinBurst(c.x, c.y, c.z); audio.play('coin'); bus.emit('coin', { value: 1 }); }
      else if (c.kind === 'gem') { this.save.data.gems++; this.stats.gems++; this.fx.powerBurst(c.x, c.y, c.z, 0xb45cff); audio.play('gem'); this.ui.toast('Slime Gem! +1 💎'); }
      else if (c.kind === 'letter' && c.letter) {
        this.lettersRun.add(c.letter); this.stats.letters++; this.world.letterIndex++; audio.play('letter'); this.fx.powerBurst(c.x, c.y, c.z, 0x7be35a);
        this.ui.letters([...this.lettersRun]);
        if (this.lettersRun.size === 5) { this.coins += 250; this.ui.toast('S-L-I-M-E complete! +250 coins'); audio.play('mission'); this.lettersRun.clear(); this.achievementsExtra.push('slime_word'); }
      }
    }
    const pick = this.world.checkPickups(p.x, p.y, p.z);
    if (pick) this.activatePower(pick.id);

    // power-up timers
    for (const [id, t] of this.powers) {
      const nt = t - dt;
      if (nt <= 0) { this.powers.delete(id); this.onPowerEnd(id); } else this.powers.set(id, nt);
    }
    this.chase.decoy = this.powers.has('decoy');

    // Turbo Pig pursuit
    const ch = this.chase.update(dt, this.distance);
    if (ch.startEvent) { this.pig.play('roar', 0.15, true); audio.play('roar', { dist: this.chase.gap }); this.rig.shake(0.45); this.ui.chaseEvent(true); bus.emit('chaseEvent', { start: true }); }
    if (ch.pigTrip) { this.pig.play('stumble', 0.15, true); this.coins += 50; this.ui.toast('Turbo Pig tripped! +50'); this.ui.chaseEvent(false); if (this.chase.trips >= 3) this.achievementsExtra.push('secret_pig'); }
    if (this.chase.eventT <= 0) this.ui.chaseEvent(false);
    if (this.pig.oneShotDone || this.pig.anim === 'idle') this.pig.play(this.chase.danger > 0.5 || this.chase.eventT > 0 ? 'fastRun' : 'run', 0.3);
    const pigX = this.decoy?.root.visible ? this.decoy.root.position.x : p.x;
    this.pig.root.position.set(damp(this.pig.root.position.x, pigX * 0.85, 2.5, dt), 0, p.z + this.chase.gap);
    this.pig.root.visible = this.chase.gap < 13;
    this.rig.chaseLift = damp(this.rig.chaseLift, this.chase.gap < 8 ? (8 - this.chase.gap) * 0.32 : 0, 3, dt);
    audio.setTension(Math.max(this.chase.danger - 0.3, this.chase.eventT > 0 ? 0.8 : 0));
    this.pig.update(dt);

    // decoy twin
    if (this.decoy && this.decoy.root.visible) {
      const dl = LANES[(p.lane + 1) % 3];
      this.decoy.root.position.set(damp(this.decoy.root.position.x, dl, 4, dt), 0, p.z + 1.8);
      this.decoy.update(dt);
    }

    // slime model
    this.slime.speedK = speedK;
    this.slime.root.position.set(p.x, p.y, p.z);
    this.slime.root.rotation.y = Math.PI;
    this.slime.update(dt, p.y - p.groundY);
    this.board.rotation.z = Math.sin(this.clock.elapsedTime * 3) * 0.05;
    this.wings.children.forEach((w, i) => (w.rotation.z = Math.sin(this.clock.elapsedTime * 12) * 0.5 * (i ? -1 : 1)));
    this.dome.rotation.y += dt;

    this.city.update(dt, p.z);
    this.world.update(dt, p.z, p.x, this.speed);
    this.fx.update(dt);
    this.rig.fovBoost = damp(this.rig.fovBoost, slow ? -6 : this.powers.has('rainbow') ? 6 : 0, 3, dt);
    this.rig.update(dt, new THREE.Vector3(p.x, p.y, p.z), speedK);
    this.rs.followShadow(p.z);

    // missions/achievements are flushed once a second (cheap) so popups appear mid-run
    this.flushT += dt;
    if (this.flushT > 1) { this.flushT = 0; this.flushProgress(false); }
    this.ui.hud(this);
  }

  private collide() {
    const p = this.player; const inv = this.powers.has('rainbow');
    const ph = p.height; const halfW = PLAYER_WIDTH / 2;
    for (const c of this.world.colliders) {
      if (!c.passed && p.z < c.z - c.d / 2 - 0.3) { c.passed = true; if (!c.hit) { this.stats.dodged++; this.chase.dodge(); bus.emit('obstaclePassed', { kind: c.kind }); } }
      if (c.hit || c.y1 < 0 || c.ramp) continue;
      if (Math.abs(p.z - c.z) > (c.d + PLAYER_DEPTH) / 2) continue;
      const reach = c.w / 2 + halfW - 0.18;
      if (Math.abs(p.x - c.x) >= reach) continue;
      if (c.walkable && p.y >= c.y1 - 0.45) continue;
      if (p.y + ph <= c.y0 + 0.02 || p.y >= c.y1) continue;
      if (p.flying) continue;
      const side = Math.abs(this.lastX - c.x) >= reach - 0.05;
      this.onHit(c, side, inv);
      if (this.state !== 'playing') return;
    }
  }

  private onHit(c: Collider, side: boolean, inv: boolean) {
    const p = this.player;
    c.hit = true;
    if (inv) { this.world.smash(c); this.fx.hitBurst(c.x, 0.5, c.z); audio.play('hit'); this.rig.shake(0.2); return; }
    if (side) { p.bounceBack(); return this.stumble('side'); }
    if (c.soft) { this.world.smash(c); this.fx.hitBurst(c.x, 0.4, c.z); return this.stumble(c.kind); }
    if (this.powers.has('dome')) { this.powers.delete('dome'); this.onPowerEnd('dome'); this.shieldSave(c); return; }
    if (this.powers.has('board')) { this.powers.delete('board'); this.onPowerEnd('board'); this.shieldSave(c); return; }
    this.crash(c.kind);
  }
  private shieldSave(c: Collider) {
    this.world.smash(c); this.fx.powerBurst(this.player.x, 1, this.player.z, 0x5ad8ff); audio.play('shield'); this.rig.shake(0.3);
    this.ui.toast('Saved!'); bus.emit('shieldBreak', {});
  }
  private stumble(reason: string) {
    this.slime.play('hit'); this.fx.hitBurst(this.player.x, this.player.y, this.player.z); audio.play('hit'); audio.vibrate(30);
    this.rig.shake(0.35); this.cleanDist = 0; this.stats.noHit = 0;
    bus.emit('stumble', { reason });
    if (this.chase.stumble() === 'caught') this.crash('caught');
    else { this.pig.play('angry', 0.15, true); audio.play('roar', { dist: 4 }); }
  }
  private crash(reason: string) {
    this.state = 'dying'; this.dieT = 0; this.input.enabled = false;
    this.slime.play('hit'); this.slime.express('scared', 3);
    this.fx.hitBurst(this.player.x, this.player.y + 0.4, this.player.z);
    audio.play('crash'); audio.vibrate([40, 30, 60]); this.rig.shake(0.8);
    this.pig.play('catch', 0.15, true); this.pig.root.visible = true;
    bus.emit('crash', { reason });
  }
  private updateDying(dt: number) {
    this.dieT += dt;
    const p = this.player;
    this.chase.gap = damp(this.chase.gap, 1.7, 3, dt);
    this.pig.root.position.set(damp(this.pig.root.position.x, p.x, 4, dt), 0, p.z + this.chase.gap);
    if (this.dieT > 0.9 && this.pig.anim === 'catch') { this.pig.play('celebrate', 0.3); audio.play('roar', { dist: 2 }); this.slime.play('scared'); }
    this.pig.update(dt); this.slime.update(dt); this.fx.update(dt);
    // cinematic orbit to the side so both characters are visible
    const cam = this.rig.camera; const a = Math.min(1, this.dieT / 1.6);
    const target = new THREE.Vector3(p.x + 5.5 * a, 2.4 + a * 0.6, p.z + 3 + 3 * (1 - a));
    cam.position.lerp(target, 1 - Math.exp(-3 * dt));
    cam.lookAt(p.x, 1.4, p.z + 1.2);
    if (this.dieT > 2.3) this.endRun();
  }

  private endRun() {
    this.state = 'gameover';
    audio.setTension(0);
    const d = this.save.data;
    d.coins += this.coins; d.totalCoins += this.coins; d.totalDistance += this.distance; d.totalRuns++;
    const score = Math.floor(this.score);
    const best = score > d.bestScore;
    d.bestScore = Math.max(d.bestScore, score); d.bestDistance = Math.max(d.bestDistance, Math.floor(this.distance));
    d.records.push({ score, distance: Math.floor(this.distance), date: new Date().toISOString().slice(0, 10) });
    d.records.sort((a, b) => b.score - a.score); d.records = d.records.slice(0, 10);
    const done = this.flushProgress(true);
    if (!d.settings.tutorialDone) { d.settings.tutorialDone = true; this.ui.tutorial(false); }
    this.save.save(true);
    bus.emit('runEnd', { distance: this.distance, coins: this.coins, score });
    this.ui.gameOver({ score, distance: Math.floor(this.distance), coins: this.coins, best, bestScore: d.bestScore, missions: done, canContinue: this.canContinue() });
  }

  /** Pushes stat deltas into missions + achievements and pays rewards. */
  private flushProgress(final: boolean): string[] {
    const d = this.save.data;
    const delta = {} as RunStats;
    (Object.keys(this.stats) as (keyof RunStats)[]).forEach((k) => (delta[k] = this.stats[k] - this.flushed[k]));
    // run-scope stats are absolute; "noHit" is a max-type stat
    delta.distance = this.stats.distance - this.flushed.distance; delta.noHit = 0; delta.runs = final ? 1 : 0;
    this.flushed = { ...this.stats, runs: final ? 1 : 0 };
    if (!final) delta.runs = 0;
    const completed = applyStats(d, this.stats, delta);
    const titles: string[] = [];
    for (const m of completed) { d.coins += m.reward; titles.push(m.title); this.ui.toast(`Mission complete: ${m.title} (+${m.reward})`); audio.play('mission'); bus.emit('missionComplete', { id: m.id, title: m.title, reward: m.reward }); }
    for (const a of checkAchievements(d, this.stats, this.achievementsExtra)) { this.ui.toast(`Achievement: ${a.icon} ${a.title}`); bus.emit('achievement', { id: a.id, title: a.title }); }
    this.save.save();
    return titles;
  }

  // ------------------------------------------------------------------ power-ups
  private activatePower(id: PowerId) {
    const def = POWERS[id];
    this.powers.set(id, def.duration);
    this.stats.powerups++; this.save.data.totalPowerups++;
    this.fx.powerBurst(this.player.x, this.player.y + 0.8, this.player.z, def.color);
    audio.play('powerup'); this.slime.express('excited', 1);
    this.ui.toast(`${def.icon} ${def.name}`);
    if (id === 'wings') this.world.skyCoins(this.player.x, this.player.z - 12, 40);
    if (id === 'decoy') {
      if (!this.decoy) { this.decoy = new SlimeModel(20, false); this.decoy.applySkin({ id: 'decoy', color: 0x8ff06a, emissive: 0x2a8a10, transmission: 0, clearcoat: 1 }); this.decoy.root.rotation.y = Math.PI; this.decoy.play('run'); this.rs.scene.add(this.decoy.root); }
      this.decoy.root.visible = true; this.decoy.root.position.set(this.player.x, 0, this.player.z + 1.8);
      this.pig.play('angry', 0.2, true);
    }
    if (id === 'rainbow') this.rig.shake(0.2);
    bus.emit('powerup', { id });
    this.updatePowerVisuals();
  }
  private onPowerEnd(id: PowerId) {
    if (id === 'decoy' && this.decoy) { this.fx.landSplash(this.decoy.root.position.x, 0, this.decoy.root.position.z); this.decoy.root.visible = false; }
    if (id === 'board') this.fx.powerBurst(this.player.x, 0.3, this.player.z, 0xff8a3d);
    bus.emit('powerupEnd', { id });
    this.updatePowerVisuals();
  }
  private updatePowerVisuals() {
    this.board.visible = this.powers.has('board'); this.board.position.y = -0.3;
    this.wings.visible = this.powers.has('wings');
    this.dome.visible = this.powers.has('dome');
  }

  // ------------------------------------------------------------------ shop
  buy(id: string): 'ok' | 'owned' | 'poor' {
    const it = item(id); const d = this.save.data;
    if (!it) return 'poor';
    if (d.owned.includes(id)) return 'owned';
    if (it.gems ? d.gems < it.gems : d.coins < it.price) return 'poor';
    if (it.gems) d.gems -= it.gems; else d.coins -= it.price;
    d.owned.push(id); this.equip(id);
    for (const a of checkAchievements(d)) this.ui.toast(`Achievement: ${a.icon} ${a.title}`);
    this.save.save(true); audio.play('powerup');
    return 'ok';
  }
  equip(id: string) {
    const it = item(id); if (!it || !this.save.data.owned.includes(id)) return;
    this.save.data.equipped[it.category] = id; this.save.save();
    this.applyCosmetics(); this.slime.play('excited'); this.slime.express('happy', 1);
  }
  claimMission(id: string) { void id; }
}
