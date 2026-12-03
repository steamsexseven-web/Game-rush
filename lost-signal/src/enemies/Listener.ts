import * as THREE from 'three';
import { CELL } from '../core/GameConfig';
import type { EventBus } from '../core/EventBus';
import type { Layout } from '../world/Layout';
import { EnemyMemory } from './EnemyMemory';
import { EnemyPerception } from './EnemyPerception';
import { GridNav } from './EnemyNavigation';
import { ListenerModel } from './ListenerModel';

export type ListenerState = 'IDLE' | 'PATROL' | 'LISTEN' | 'INVESTIGATE' | 'SEARCH' | 'CHASE' | 'RETURN' | 'EXIT_RUSH';

/**
 * THE LISTENER — hunts by sound.
 * Perception -> Memory -> Decision (state machine below) -> Navigation -> Animation/Audio.
 * Key behaviours: freezes and "listens" before committing; investigates the loudest remembered sound,
 * not the player; loses the player if they go quiet; is pulled to the exit by the door's mechanism noise.
 */
export class Listener {
  state: ListenerState = 'IDLE';
  readonly pos = new THREE.Vector3(); readonly facing = new THREE.Vector3(0, 0, 1);
  readonly model = new ListenerModel();
  private mem = new EnemyMemory(8); private perc: EnemyPerception; private nav: GridNav;
  private path: { x: number; y: number }[] = []; private pathI = 0; private goal: THREE.Vector3 | null = null; private repath = 0;
  private stateT = 0; private speed = 0; private searchLeft = 0; private home = new THREE.Vector3();
  private grace: number; private stuckT = 0; private lastPos = new THREE.Vector3();
  /** exposed for audio + HUD */
  awareness = 0; vocal: 'none' | 'click' | 'shriek' = 'none';
  private exitTarget: THREE.Vector3 | null = null; private off: (() => void)[] = [];
  constructor(private l: Layout, private bus: EventBus, grace = 14) {
    this.perc = new EnemyPerception(l); this.nav = new GridNav(l);
    this.pos.set((l.enemySpawn.x + 0.5) * CELL, 0, (l.enemySpawn.y + 0.5) * CELL); this.home.copy(this.pos); this.lastPos.copy(this.pos);
    this.model.root.position.copy(this.pos); this.grace = grace;
    this.off.push(bus.on('sound', (e) => this.onSound(e.pos, e.loudness, e.kind, e.fromPlayer)));
    this.off.push(bus.on('door:opened', (e) => {
      // the exit mechanism is heard everywhere in the level: rush to it
      this.exitTarget = e.pos.clone().addScaledVector(new THREE.Vector3(l.exit.dx, 0, l.exit.dy), -CELL * 0.8);
      this.grace = 0; this.setState('EXIT_RUSH');
    }));
  }
  private onSound(pos: THREE.Vector3, loud: number, kind: string, fromPlayer: boolean) {
    if (this.state === 'EXIT_RUSH') return;
    const p = this.perc.hear(this.pos, pos, loud);
    if (p < 0.35) return;
    this.mem.remember({ pos, strength: p, t: performance.now() / 1000, fromPlayer, kind });
    if (this.grace > 0) return;
    if (this.state === 'IDLE' || this.state === 'PATROL' || this.state === 'RETURN') this.setState('LISTEN');
    else if (this.state === 'SEARCH' || this.state === 'INVESTIGATE') { if (p > 1.6 && fromPlayer) this.setState('CHASE'); else this.setState('INVESTIGATE'); }
  }
  private setState(s: ListenerState) {
    if (this.state === s) return;
    this.state = s; this.stateT = 0; this.goal = null; this.path = [];
    this.bus.emit('enemy:state', { state: s });
    if (s === 'SEARCH') this.searchLeft = 3;
  }
  private goTo(p: THREE.Vector3) {
    const cx = Math.floor(this.pos.x / CELL), cy = Math.floor(this.pos.z / CELL), tx = Math.floor(p.x / CELL), ty = Math.floor(p.z / CELL);
    const path = this.nav.find(cx, cy, tx, ty);
    this.goal = p.clone(); this.path = path ?? []; this.pathI = path && path.length > 1 ? 1 : 0; this.repath = 1;
    return !!path;
  }
  /** Returns true when the creature reached the player (kill). */
  update(dt: number, player: THREE.Vector3, playerNoise: number, playerLit: boolean, exitOpen: boolean): boolean {
    this.stateT += dt; this.grace = Math.max(0, this.grace - dt); this.mem.decay(dt);
    // brushing distance / weak sight: only close and in light
    const eye = this.pos.clone().setY(1.6);
    const seen = this.grace <= 0 && this.perc.see(eye, this.facing, player.clone().setY(1.2)) && (playerLit || this.pos.distanceTo(player) < 1.8);
    if (seen) { this.mem.remember({ pos: player.clone(), strength: 1.4, t: performance.now() / 1000, fromPlayer: true, kind: 'sight' }); if (this.state !== 'EXIT_RUSH') this.setState('CHASE'); }
    // continuous breathing-distance hearing of a moving player even between footsteps when very close
    if (this.grace <= 0 && playerNoise > 0 && this.state === 'CHASE' && this.perc.hear(this.pos, player, playerNoise) > 0.9) this.mem.remember({ pos: player.clone(), strength: 1.2, t: performance.now() / 1000, fromPlayer: true, kind: 'step' });
    let targetSpeed = 0; let listening = false; this.vocal = 'none';
    switch (this.state) {
      case 'IDLE':
        listening = true;
        if (this.stateT > 3 + Math.random() * 2) this.setState('PATROL');
        break;
      case 'PATROL': {
        targetSpeed = 0.95;
        if (!this.goal) this.goTo(this.patrolPoint());
        if (this.arrived(0.6)) this.setState(Math.random() < 0.4 ? 'IDLE' : 'PATROL'), (this.goal = null);
        break;
      }
      case 'LISTEN': { // freeze, turn the head, decide
        listening = true; this.vocal = 'click';
        const s = this.mem.strongest(); this.model.lookAt(s ? s.pos.clone().setY(1.5) : null);
        if (this.stateT > 1.4) { if (s && s.strength > 1.2 && s.fromPlayer) this.setState('CHASE'); else if (s) this.setState('INVESTIGATE'); else this.setState('PATROL'); }
        break;
      }
      case 'INVESTIGATE': {
        targetSpeed = 1.8; const s = this.mem.strongest();
        if (!s) { this.setState('SEARCH'); break; }
        if (!this.goal || this.goal.distanceTo(s.pos) > CELL * 1.5) this.goTo(s.pos);
        if (this.arrived(0.9)) { this.mem.forget(s.pos, 2.5); this.setState('SEARCH'); }
        break;
      }
      case 'SEARCH': { // sweep nearby cells, pausing to listen at each
        targetSpeed = 1.1;
        if (!this.goal) { const p = this.nearbyPoint(5); if (p) this.goTo(p); }
        if (this.arrived(0.6)) { this.goal = null; this.searchLeft--; this.stateT = -1.2; }
        if (this.stateT < 0) { targetSpeed = 0; listening = true; this.vocal = 'click'; }
        if (this.searchLeft <= 0) this.setState('RETURN');
        break;
      }
      case 'CHASE': {
        targetSpeed = Math.min(4.35, 2.8 + this.stateT * 0.6); this.vocal = 'shriek';
        const s = this.mem.lastPlayerPos; const age = performance.now() / 1000 - this.mem.lastPlayerT;
        if (!s || age > 4.5) { this.setState('SEARCH'); break; }
        this.repath -= dt; if (!this.goal || this.repath <= 0 || this.goal.distanceTo(s) > CELL) this.goTo(s);
        if (this.arrived(0.5)) { this.setState('SEARCH'); }
        break;
      }
      case 'RETURN':
        targetSpeed = 1.0; if (!this.goal) this.goTo(this.home);
        if (this.arrived(1)) this.setState('IDLE');
        break;
      case 'EXIT_RUSH': {
        targetSpeed = Math.min(3.7, 1.6 + this.stateT * 0.8); this.vocal = 'shriek';
        if (this.exitTarget && (!this.goal || this.goal.distanceTo(this.exitTarget) > 0.1)) this.goTo(this.exitTarget);
        // near the exit and hearing the player -> attack
        if (this.pos.distanceTo(player) < 6 && this.perc.hear(this.pos, player, Math.max(playerNoise, 0.3)) > 0.6) { this.mem.remember({ pos: player.clone(), strength: 1.5, t: performance.now() / 1000, fromPlayer: true, kind: 'step' }); }
        if (this.pos.distanceTo(player) < 4.5 && !exitOpen) this.setState('CHASE');
        if (this.mem.lastPlayerPos && this.pos.distanceTo(player) < 3.5) { this.goTo(player); }
        break;
      }
    }
    if (this.state !== 'LISTEN') this.model.lookAt(this.state === 'CHASE' || this.state === 'EXIT_RUSH' ? player.clone().setY(1.4) : this.goal ? this.goal.clone().setY(1.5) : null);
    // inertia: heavy creature accelerates/decelerates
    this.speed += (targetSpeed - this.speed) * Math.min(1, dt * (targetSpeed > this.speed ? 1.6 : 4));
    this.follow(dt);
    this.awareness = this.state === 'CHASE' || this.state === 'EXIT_RUSH' ? 1 : this.state === 'INVESTIGATE' || this.state === 'LISTEN' ? 0.6 : this.state === 'SEARCH' ? 0.4 : 0.1;
    this.model.root.position.copy(this.pos);
    const yaw = Math.atan2(this.facing.x, this.facing.z); this.model.root.rotation.y = yaw;
    this.model.update(dt, this.speed, listening, this.state === 'CHASE' || this.state === 'EXIT_RUSH');
    // stuck detection: if barely moving while wanting to, repath
    if (targetSpeed > 0.5) { this.stuckT = this.pos.distanceTo(this.lastPos) < 0.02 ? this.stuckT + dt : 0; if (this.stuckT > 1.5 && this.goal) { this.goTo(this.goal); this.stuckT = 0; } }
    this.lastPos.copy(this.pos);
    return this.grace <= 0 && this.pos.distanceTo(new THREE.Vector3(player.x, 0, player.z)) < 0.85;
  }
  private follow(dt: number) {
    if (!this.path.length || this.pathI >= this.path.length) return;
    const n = this.path[this.pathI]; const target = new THREE.Vector3((n.x + 0.5) * CELL, 0, (n.y + 0.5) * CELL);
    if (this.pathI === this.path.length - 1 && this.goal) target.set(this.goal.x, 0, this.goal.z);
    const to = target.sub(this.pos); const d = to.length();
    if (d < 0.25) { this.pathI++; return; }
    to.normalize();
    // turn rate limit: it pivots its body rather than snapping
    const cur = Math.atan2(this.facing.x, this.facing.z), want = Math.atan2(to.x, to.z);
    let diff = want - cur; while (diff > Math.PI) diff -= Math.PI * 2; while (diff < -Math.PI) diff += Math.PI * 2;
    const turn = Math.sign(diff) * Math.min(Math.abs(diff), dt * (this.speed > 2.5 ? 5 : 3));
    const ny = cur + turn; this.facing.set(Math.sin(ny), 0, Math.cos(ny));
    const align = Math.max(0.15, Math.cos(diff));
    this.pos.addScaledVector(this.facing, Math.min(d, this.speed * dt * align));
  }
  private arrived(r: number) { return !!this.goal && (this.pathI >= this.path.length || this.pos.distanceTo(new THREE.Vector3(this.goal.x, 0, this.goal.z)) < r); }
  private patrolPoint(): THREE.Vector3 {
    const p = this.l.patrol[Math.floor(Math.random() * this.l.patrol.length)];
    return new THREE.Vector3((p.x + 0.5) * CELL, 0, (p.y + 0.5) * CELL);
  }
  private nearbyPoint(radius: number): THREE.Vector3 | null {
    const cx = Math.floor(this.pos.x / CELL), cy = Math.floor(this.pos.z / CELL);
    for (let t = 0; t < 30; t++) {
      const x = cx + Math.round((Math.random() - 0.5) * 2 * radius), y = cy + Math.round((Math.random() - 0.5) * 2 * radius);
      if (this.nav.ok(x, y) && this.nav.find(cx, cy, x, y, 800)) return new THREE.Vector3((x + 0.5) * CELL, 0, (y + 0.5) * CELL);
    }
    return null;
  }
  dispose() { this.off.forEach((f) => f()); this.model.dispose(); }
}
