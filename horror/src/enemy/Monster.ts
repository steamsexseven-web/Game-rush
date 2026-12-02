import * as THREE from 'three';
import { PB, type PropMats } from '../world/Props';
import { GameMap, CELL, PATROL } from '../world/MapData';
import type { Level } from '../world/Level';
import * as T from '../engine/Textures';

export type MState = 'dormant' | 'patrol' | 'investigate' | 'chase' | 'search' | 'catch';

/**
 * «Санитар»: ~2.5 m gaunt figure in a stained hospital gown, burlap sack over the head,
 * arms down to the knees. Jointed rig animated procedurally with twitches.
 */
export class Monster {
  readonly root = new THREE.Group();
  private j: Record<string, THREE.Group> = {};
  state: MState = 'dormant';
  readonly pos = new THREE.Vector3();
  heading = 0;
  private path: [number, number][] = []; private pathT = 0;
  private target: [number, number] | null = null;
  lastSeen = new THREE.Vector3(); private lostT = 0; private searchT = 0; private patrolI = 0;
  sawHide = false; seesPlayer = false; private seenAt = -99;
  private t = 0; private walkPh = 0; private twitch = 0; private doorWait = 0;
  speed = 0;
  onStep: ((p: THREE.Vector3) => void) | null = null;
  onDoor: ((p: THREE.Vector3) => void) | null = null;
  onSpot: ((p: THREE.Vector3) => void) | null = null;
  private lastStep = 0;
  readonly eyes: THREE.Mesh[] = [];

  constructor(m: PropMats) {
    const skin = new THREE.MeshStandardMaterial({ ...T.fabric('#8d8a78', 0.9), color: 0x9a9a8c, roughness: 0.85 });
    const gown = new THREE.MeshStandardMaterial({ ...T.fabric('#bdb6a0', 1.0), roughness: 0.95, side: THREE.DoubleSide });
    const sack = m.burlap;
    const J = (name: string, parent: THREE.Object3D, x: number, y: number, z: number) => { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); this.j[name] = g; return g; };
    const add = (b: PB, p: THREE.Object3D) => { const o = b.build(); o.traverse((c) => { (c as THREE.Mesh).castShadow = true; }); p.add(o); };
    const hips = J('hips', this.root, 0, 1.25, 0);
    const spine = J('spine', hips, 0, 0.1, 0);
    const chest = J('chest', spine, 0, 0.45, 0);
    const neck = J('neck', chest, 0, 0.42, 0.06);
    const head = J('head', neck, 0, 0.16, 0.04);
    let b = new PB();
    b.cyl(0.17, 0.2, 0.25, gown, 0, 0, 0);
    // tattered gown skirt: irregular strips
    for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2, len = 0.45 + ((i * 37) % 7) * 0.05; b.box(0.09, len, 0.01, gown, Math.sin(a) * 0.2, -len / 2, Math.cos(a) * 0.2, 0.1 * Math.cos(a), a, 0); }
    add(b, hips);
    b = new PB(); b.cyl(0.13, 0.17, 0.5, gown, 0, 0.25, 0); add(b, spine);
    b = new PB(); b.cyl(0.24, 0.14, 0.45, gown, 0, 0.2, 0); b.sph(0.12, skin, 0, 0.42, 0.05, 1.8, 0.5, 1); // collarbones
    for (let i = 0; i < 4; i++) b.box(0.3 - i * 0.02, 0.012, 0.02, skin, 0, 0.3 - i * 0.05, 0.16); // ribs showing through a tear
    b.box(0.18, 0.3, 0.004, new THREE.MeshStandardMaterial({ color: 0x3a1010, roughness: 0.4 }), 0.05, 0.12, 0.18, 0, 0, 0.2); // old blood stain
    add(b, chest);
    b = new PB(); b.cyl(0.045, 0.055, 0.2, skin, 0, 0.08, 0); add(b, neck);
    b = new PB();
    b.sph(0.15, sack, 0, 0.13, 0, 1, 1.3, 1.05);
    b.cyl(0.11, 0.16, 0.12, sack, 0, -0.02, 0); // gathered at the neck
    b.tor(0.11, 0.012, m.black, 0, -0.03, 0, Math.PI / 2); // rope
    b.box(0.02, 0.12, 0.01, m.black, 0.06, 0.2, 0.155, 0, 0, 0.2); b.box(0.02, 0.1, 0.01, m.black, 0.03, 0.04, 0.16, 0, 0, -0.4); // stitched marks
    add(b, head);
    for (const s of [-1, 1]) {
      const hole = new THREE.Mesh(new THREE.CircleGeometry(0.03, 10), new THREE.MeshBasicMaterial({ color: 0x050202 })); hole.position.set(0.06 * s, 0.17, 0.152); hole.rotation.y = 0.25 * s; head.add(hole);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.008, 6, 6), new THREE.MeshBasicMaterial({ color: 0xffd8b0 })); eye.position.set(0.06 * s, 0.17, 0.14); head.add(eye); this.eyes.push(eye);
    }
    for (const s of [-1, 1]) {
      const sh = J(s < 0 ? 'shL' : 'shR', chest, 0.22 * s, 0.38, 0);
      b = new PB(); b.cyl(0.04, 0.035, 0.62, skin, 0, -0.31, 0); b.sph(0.05, skin, 0, -0.62, 0); add(b, sh);
      const el = J(s < 0 ? 'elL' : 'elR', sh, 0, -0.62, 0);
      b = new PB(); b.cyl(0.033, 0.026, 0.6, skin, 0, -0.3, 0); b.sph(0.045, skin, 0, -0.63, 0.01, 1, 1.3, 0.6);
      for (let f = 0; f < 4; f++) b.cyl(0.008, 0.005, 0.26, skin, (f - 1.5) * 0.022, -0.78, 0.015, 0.15, 0, (f - 1.5) * 0.08); // long fingers
      add(b, el);
      const lg = J(s < 0 ? 'legL' : 'legR', hips, 0.1 * s, -0.05, 0);
      b = new PB(); b.cyl(0.055, 0.04, 0.62, skin, 0, -0.31, 0); add(b, lg);
      const kn = J(s < 0 ? 'knL' : 'knR', lg, 0, -0.62, 0);
      b = new PB(); b.cyl(0.04, 0.03, 0.6, skin, 0, -0.3, 0); b.box(0.08, 0.04, 0.2, skin, 0, -0.6, 0.05); add(b, kn);
    }
    this.root.scale.setScalar(1.12);
    this.root.visible = false;
  }

  spawn(cx: number, cy: number) { const c = GameMap.world(cx, cy); this.pos.set(c.x, 0, c.z); this.root.visible = true; this.state = 'patrol'; this.path = []; }
  hearNoise(p: THREE.Vector3) { if (this.state === 'patrol' || this.state === 'search' || this.state === 'investigate') { this.state = 'investigate'; this.goTo(p); } }

  private goTo(p: THREE.Vector3) { const c = GameMap.cellOf(p.x, p.z); this.target = [c.x, c.y]; this.pathT = 0; }
  private repath(level: Level) {
    if (!this.target) return;
    const s = GameMap.cellOf(this.pos.x, this.pos.z);
    const p = level.map.path(s.x, s.y, this.target[0], this.target[1], (x, y) => { if (level.map.isWall(x, y)) return true; const d = level.map.isDoor(x, y) ? level.doorAt(x, y) : undefined; return !!d && d.locked; });
    this.path = p ? p.slice(1) : [];
  }

  update(dt: number, level: Level, player: { pos: THREE.Vector3; hidden: boolean; noise: number; flashOn: boolean; yaw: number }) {
    this.t += dt;
    if (this.state === 'dormant') return;
    // --- senses
    const toP = new THREE.Vector3().subVectors(player.pos, this.pos); toP.y = 0;
    const dist = toP.length();
    const facing = new THREE.Vector3(Math.sin(this.heading), 0, Math.cos(this.heading));
    const ang = dist > 0.01 ? facing.angleTo(toP) : 0;
    const los = !player.hidden && level.map.lineOfSight(this.pos.x, this.pos.z, player.pos.x, player.pos.z, level.opaque);
    const lit = player.flashOn && dist < 20;
    const sees = los && dist < (lit ? 20 : 11) && (ang < 1.15 || dist < 3.5 || (lit && ang < 1.9));
    if (sees) { if (this.state !== 'chase') this.onSpot?.(this.pos); this.state = 'chase'; this.lastSeen.copy(player.pos); this.lostT = 0; this.seenAt = this.t; }
    this.seesPlayer = sees;
    if (player.hidden) this.sawHide = this.sawHide || this.t - this.seenAt < 1.2;
    else this.sawHide = false;
    if (!sees && this.state !== 'chase' && this.state !== 'catch' && player.noise > 0 && dist < player.noise * 15) this.hearNoise(player.pos);

    // --- state machine
    let spd = 1.35;
    switch (this.state) {
      case 'patrol':
        if (!this.target || (this.path.length === 0 && this.pathT > 0.3)) { this.patrolI = (this.patrolI + 1 + Math.floor(Math.random() * 3)) % PATROL.length; this.target = PATROL[this.patrolI]; this.repath(level); }
        break;
      case 'investigate': spd = 2.3; if (this.path.length === 0 && this.pathT > 0.3) { this.state = 'search'; this.searchT = 8; } break;
      case 'chase':
        spd = 3.85;
        if (!sees) { this.lostT += dt; if (this.lostT > 4) { this.state = 'search'; this.searchT = 12; this.goTo(this.lastSeen); this.repath(level); } }
        if (player.hidden && this.sawHide) { this.goTo(player.pos); }
        else if (sees) this.goTo(player.pos);
        break;
      case 'search':
        spd = 1.9; this.searchT -= dt;
        if (this.path.length === 0 && this.pathT > 0.3) { const c = GameMap.cellOf(this.lastSeen.x, this.lastSeen.z); const r = level.map.floorCells().filter(([x, y]) => Math.abs(x - c.x) + Math.abs(y - c.y) < 4); const pick = r[Math.floor(Math.random() * r.length)]; if (pick) { this.target = pick; this.repath(level); } }
        if (this.searchT <= 0) { this.state = 'patrol'; this.target = null; }
        break;
      case 'catch': spd = 0; break;
    }
    this.pathT += dt;
    if ((this.state === 'chase' || this.state === 'investigate') && this.pathT > 0.5) { this.repath(level); this.pathT = 0.31; }

    // --- movement along the path (opens doors on the way)
    let moving = false;
    if (this.doorWait > 0) this.doorWait -= dt;
    else if (this.state === 'chase' && sees && dist < 4) { this.steer(toP, spd, dt, level); moving = true; }
    else if (this.path.length) {
      const [nx, ny] = this.path[0];
      const d = level.map.isDoor(nx, ny) ? level.doorAt(nx, ny) : undefined;
      const c = GameMap.world(nx, ny);
      const to = new THREE.Vector3(c.x - this.pos.x, 0, c.z - this.pos.z);
      if (d && d.blocking && to.length() < CELL * 0.95) { if (d.toggle(this.t + 100)) { this.doorWait = this.state === 'chase' ? 0.25 : 0.7; this.onDoor?.(c as any); } }
      else if (to.length() < 0.35) this.path.shift();
      else { this.steer(to, spd, dt, level); moving = true; }
    }
    this.speed = moving ? spd : 0;
    this.root.position.copy(this.pos);
    this.root.rotation.y = this.heading;
    this.animate(dt, moving, spd);
  }
  private steer(to: THREE.Vector3, spd: number, dt: number, level: Level) {
    const want = Math.atan2(to.x, to.z);
    let dh = want - this.heading; while (dh > Math.PI) dh -= Math.PI * 2; while (dh < -Math.PI) dh += Math.PI * 2;
    this.heading += dh * Math.min(1, dt * 6);
    const step = Math.min(to.length(), spd * dt);
    const dir = to.clone().normalize();
    const [x, z] = level.collide(this.pos.x + dir.x * step, this.pos.z + dir.z * step, 0.3, true);
    this.pos.x = x; this.pos.z = z;
  }

  private animate(dt: number, moving: boolean, spd: number) {
    const j = this.j;
    this.walkPh += dt * (moving ? spd * 2.1 : 0);
    const s = Math.sin(this.walkPh), c = Math.cos(this.walkPh);
    // random violent twitches (head snaps)
    this.twitch -= dt; if (this.twitch < -Math.random() * 3) this.twitch = 0.12;
    const tw = this.twitch > 0 ? (Math.random() - 0.5) * 0.9 : 0;
    const chase = this.state === 'chase' ? 1 : 0;
    const k = moving ? 1 : 0;
    j.hips.position.y = 1.25 + Math.abs(c) * 0.06 * k - chase * 0.12;
    j.spine.rotation.x = 0.25 + chase * 0.35 + Math.sin(this.t * 1.3) * 0.03;
    j.chest.rotation.x = 0.2 + chase * 0.15; j.chest.rotation.y = s * 0.15 * k;
    j.neck.rotation.x = -0.35 - chase * 0.35; j.head.rotation.z = 0.35 + tw + Math.sin(this.t * 0.7) * 0.1; j.head.rotation.y = tw * 0.6;
    j.legL.rotation.x = s * 0.55 * k; j.legR.rotation.x = -s * 0.55 * k;
    j.knL.rotation.x = Math.max(0, -c) * 0.9 * k + 0.08; j.knR.rotation.x = Math.max(0, c) * 0.9 * k + 0.08;
    // arms hang and swing loosely; reach forward when chasing
    j.shL.rotation.set(-s * 0.3 * k - chase * 1.1, 0, 0.12); j.shR.rotation.set(s * 0.3 * k - chase * 1.0, 0, -0.12);
    j.elL.rotation.x = -0.2 - chase * 0.3; j.elR.rotation.x = -0.25 - chase * 0.2;
    if (moving && Math.sign(s) !== Math.sign(this.lastStep)) this.onStep?.(this.pos);
    this.lastStep = s;
    this.eyes.forEach((e) => ((e.material as THREE.MeshBasicMaterial).color.setHex(chase ? 0xff3a20 : 0xffd8b0)));
  }
  /** Pose used for the jumpscare: arms up, head tilted, lunging. */
  lunge(t: number) {
    const j = this.j; j.spine.rotation.x = 0.1; j.chest.rotation.x = -0.1; j.neck.rotation.x = 0.1; j.head.rotation.z = Math.sin(t * 40) * 0.2;
    j.shL.rotation.set(-2.2, 0, 0.5); j.shR.rotation.set(-2.2, 0, -0.5); j.elL.rotation.x = -0.4; j.elR.rotation.x = -0.4;
  }
}
