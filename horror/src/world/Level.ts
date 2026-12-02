import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import * as T from '../engine/Textures';
import { GameMap, CELL, WALL_H, ITEMS, type Zone, type ItemSpawn } from './MapData';
import { PropMats, PROPS, PB } from './Props';

export interface AABB { x: number; z: number; hx: number; hz: number; y1?: number }
export interface Interactable {
  id: string; kind: 'fuse' | 'keycard' | 'battery' | 'note' | 'panel' | 'locker' | 'door' | 'gate';
  pos: THREE.Vector3; radius: number; obj: THREE.Object3D; enabled: boolean; note?: number; door?: Door; facing?: number;
}
let s = 7;
const rnd = () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };

export class Door {
  readonly pivot = new THREE.Group();
  open = false; angle = 0; target = 0; locked: boolean; collider: AABB; lastToggle = 0;
  constructor(readonly cx: number, readonly cy: number, readonly axis: 'x' | 'z', readonly kind: 'D' | 'L' | 'G', readonly hingeSign: number) {
    this.locked = kind !== 'D';
    const c = GameMap.world(cx, cy);
    this.collider = axis === 'z' ? { x: c.x, z: c.z, hx: 0.7, hz: 0.12 } : { x: c.x, z: c.z, hx: 0.12, hz: 0.7 };
  }
  toggle(now: number) { if (this.locked || now - this.lastToggle < 0.5) return false; this.open = !this.open; this.target = this.open ? 1 : 0; this.lastToggle = now; return true; }
  update(dt: number) {
    this.angle += (this.target - this.angle) * Math.min(1, dt * 4);
    this.pivot.rotation.y = this.angle * (Math.PI / 2) * this.hingeSign * (this.axis === 'z' ? 1 : -1);
  }
  get blocking() { return this.angle < 0.6; }
}

interface Lamp { pos: THREE.Vector3; mode: 'off' | 'flicker' | 'on'; mesh: THREE.Mesh; phase: number }

export class Level {
  readonly group = new THREE.Group();
  readonly map = new GameMap();
  readonly mats = new PropMats();
  colliders: AABB[] = [];
  doors: Door[] = [];
  interactables: Interactable[] = [];
  lamps: Lamp[] = [];
  private lightPool: THREE.PointLight[] = [];
  private lampTimer = 0;
  powered = false;
  puddles: THREE.Vector3[] = [];

  constructor(scene: THREE.Scene, private lampCount = 4) {
    scene.add(this.group);
    this.buildShell();
    this.buildDoors();
    this.buildProps();
    this.buildItems();
    this.buildLamps(scene);
  }

  // ------------------------------------------------------------- architecture
  private buildShell() {
    const zones: Zone[] = ['corridor', 'hall', 'ward', 'canteen', 'procedures', 'showers', 'office', 'basement'];
    const wallT: Record<Zone, T.PBR> = {
      corridor: T.paintedWall('#3c6652'), hall: T.paintedWall('#2c5566', '#c8c3b4', '#20323a'), ward: T.paintedWall('#7d97a3', '#cdc8ba', '#4a5c66'),
      canteen: T.tiles('#d4ccb4', null, 12, '#5a5446', 0.6), procedures: T.tiles('#dfe3dc', null, 16, '#6a6a60', 0.5), showers: T.tiles('#5b8a94', '#4b7a84', 16, '#2c3c3c', 0.7),
      office: T.wallpaper(), basement: T.concrete(),
    };
    const floorT: Record<Zone, T.PBR> = {
      corridor: T.linoleum('#6a3424'), hall: T.tiles('#b3a282', '#4f3624', 8, '#3a3328', 0.6), ward: T.linoleum('#5a5236'),
      canteen: T.tiles('#7d4334', '#bfae90', 10, '#3a3328', 0.6), procedures: T.tiles('#c6c6be', null, 10, '#55554c', 0.5), showers: T.tiles('#3d5a60', '#2e464c', 16, '#1c2626', 0.8),
      office: T.parquet(), basement: T.concrete('#4f4e48'),
    };
    const ceil = T.ceiling(), ceilB = T.concrete('#5c5b55');
    const mat = (p: T.PBR, extra: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ ...p, ...extra });
    const wallM = new Map<Zone, THREE.MeshStandardMaterial>(), floorM = new Map<Zone, THREE.MeshStandardMaterial>();
    for (const z of zones) { wallM.set(z, mat(wallT[z], z === 'showers' || z === 'procedures' || z === 'canteen' ? { roughness: 0.9 } : {})); floorM.set(z, mat(floorT[z])); }
    const ceilM = mat(ceil), ceilBM = mat(ceilB);
    const buckets = new Map<THREE.Material, THREE.BufferGeometry[]>();
    const push = (m: THREE.Material, g: THREE.BufferGeometry) => { let l = buckets.get(m); if (!l) buckets.set(m, (l = [])); l.push(g); };
    const q = (w: number, h: number, x: number, y: number, z: number, ry: number, rx = 0) => {
      const g = new THREE.PlaneGeometry(w, h); g.rotateX(rx); g.rotateY(ry); g.translate(x, y, z); return g;
    };
    const m = this.map;
    for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) {
      if (m.isWall(x, y)) continue;
      const zone = m.zone(x, y); const c = GameMap.world(x, y);
      push(floorM.get(zone)!, q(CELL, CELL, c.x, 0, c.z, 0, -Math.PI / 2));
      push(zone === 'basement' ? ceilBM : ceilM, q(CELL, CELL, c.x, WALL_H, c.z, 0, Math.PI / 2));
      const dirs: [number, number, number][] = [[0, -1, 0], [0, 1, Math.PI], [-1, 0, Math.PI / 2], [1, 0, -Math.PI / 2]];
      for (const [dx, dy, ry] of dirs) {
        if (!m.isWall(x + dx, y + dy)) continue;
        push(wallM.get(zone)!, q(CELL, WALL_H, c.x + dx * CELL / 2, WALL_H / 2, c.z + dy * CELL / 2, ry));
        // skirting board
        const sk = new THREE.BoxGeometry(CELL, 0.12, 0.04); sk.rotateY(ry); sk.translate(c.x + dx * (CELL / 2 - 0.02), 0.06, c.z + dy * (CELL / 2 - 0.02)); push(this.mats.wood, sk);
        // boarded windows on the outer north wall of wards/office with cold moonlight behind
        if (dy === -1 && y === 1 && (zone === 'ward' || zone === 'office') && x % 2 === 0) this.window(c.x, c.z - CELL / 2);
      }
    }
    for (const [mtl, list] of buckets) {
      const geo = mergeGeometries(list.map((g) => g.index ? g.toNonIndexed() : g), false)!;
      const mesh = new THREE.Mesh(geo, mtl); mesh.receiveShadow = true; mesh.castShadow = mtl !== ceilM && mtl !== ceilBM && !floorM.has as any;
      this.group.add(mesh);
    }
    // creepy wall details: posters and painted warnings
    const posters: [string[], string, string][] = [[['БЕРЕГИ', 'ЗДОРОВЬЕ'], '#b8a27a', '#7a1a12'], [['ТИХИЙ ЧАС', '14:00–16:00'], '#9fb3a8', '#1d3a2c'], [['СОБЛЮДАЙ', 'ТИШИНУ'], '#c9b48a', '#2a2a5a']];
    const spots: [number, number, number, number][] = [[6, 5, 0, -1], [16, 5, 0, -1], [3, 8, 0, -1], [12, 6, 0, 1], [24, 6, 0, 1], [11, 9, 1, 0]];
    spots.forEach(([cx, cy, dx, dy], i) => {
      const c = GameMap.world(cx, cy); const p = posters[i % 3];
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 1.0), new THREE.MeshStandardMaterial({ map: T.poster(p[0], p[1], p[2]), roughness: 0.9 }));
      mesh.position.set(c.x + dx * (CELL / 2 - 0.02), 1.6, c.z + dy * (CELL / 2 - 0.02)); mesh.lookAt(c.x, 1.6, c.z); mesh.rotation.z = (rnd() - 0.5) * 0.08;
      this.group.add(mesh);
    });
    const scrawl = (text: string, cx: number, cy: number, dx: number, dy: number, w: number) => {
      const tex = T.textTexture(text, 512, 160, 'bold 120px "Times New Roman", serif', 'rgba(110,8,8,0.92)', 'rgba(0,0,0,0)');
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, w * 0.31), new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.4, depthWrite: false }));
      const c = GameMap.world(cx, cy); mesh.position.set(c.x + dx * (CELL / 2 - 0.03), 1.9, c.z + dy * (CELL / 2 - 0.03)); mesh.lookAt(c.x, 1.9, c.z); mesh.rotation.z = -0.06;
      this.group.add(mesh);
    };
    scrawl('ОН СЛЫШИТ', 20, 6, 0, 1, 2.2); scrawl('ТИХО', 26, 11, 1, 0, 1.4); scrawl('НЕ СВЕТИ', 22, 15, 0, 1, 2.0); scrawl('ТИХИЙ ЧАС', 2, 3, -1, 0, 2.0);
  }

  private window(x: number, z: number) {
    const b = new PB();
    b.box(1.4, 1.5, 0.12, this.mats.wood, 0, 1.7, 0.04);
    for (let i = 0; i < 4; i++) b.box(1.5, 0.16, 0.04, this.mats.wood, (rnd() - 0.5) * 0.1, 1.15 + i * 0.36, 0.14, 0, 0, (rnd() - 0.5) * 0.25);
    const o = b.build(); o.position.set(x, 0, z + 0.02); this.group.add(o);
    const moon = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 1.3), this.mats.moon); moon.position.set(x, 1.7, z + 0.03); this.group.add(moon);
  }

  // ------------------------------------------------------------- doors
  private buildDoors() {
    const m = this.map;
    const leafM = this.mats.metalWhite, frameM = this.mats.wood;
    for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) {
      const ch = m.at(x, y); if (!m.isDoor(x, y)) continue;
      const axis = m.doorAxis(x, y); const c = GameMap.world(x, y);
      const door = new Door(x, y, axis, ch as 'D' | 'L' | 'G', rnd() < 0.5 ? 1 : -1);
      const root = new THREE.Group(); root.position.set(c.x, 0, c.z); if (axis === 'x') root.rotation.y = Math.PI / 2;
      // wall pieces around the opening + frame
      const fill = new PB();
      const wm = ch === 'G' ? this.mats.rust : this.mats.metalGreen;
      const wallMat = new THREE.MeshStandardMaterial({ color: 0x3a3a34, roughness: 0.95 });
      fill.box(0.85, WALL_H, 0.3, wallMat, -1.075, WALL_H / 2, 0); fill.box(0.85, WALL_H, 0.3, wallMat, 1.075, WALL_H / 2, 0);
      fill.box(1.3, WALL_H - 2.25, 0.3, wallMat, 0, 2.25 + (WALL_H - 2.25) / 2, 0);
      fill.box(0.08, 2.25, 0.34, frameM, -0.69, 1.125, 0); fill.box(0.08, 2.25, 0.34, frameM, 0.69, 1.125, 0); fill.box(1.46, 0.08, 0.34, frameM, 0, 2.27, 0);
      if (ch === 'L') { fill.box(0.14, 0.22, 0.05, this.mats.black, 0.85, 1.25, 0.18); }
      const fo = fill.build(); root.add(fo);
      if (ch === 'L') { const led = new THREE.Mesh(new THREE.SphereGeometry(0.02), new THREE.MeshBasicMaterial({ color: 0xff2020 })); led.position.set(0.85, 1.32, 0.21); led.name = 'led'; root.add(led); }
      // hinged leaf
      const leaf = new PB();
      leaf.box(1.3, 2.2, 0.05, ch === 'G' ? this.mats.rust : leafM, 0.65, 1.1, 0);
      if (ch !== 'G') { leaf.box(0.5, 0.5, 0.02, this.mats.glass, 0.65, 1.6, 0.02); leaf.box(1.2, 0.04, 0.06, leafM, 0.65, 1.2, 0); }
      else { for (let i = 0; i < 6; i++) leaf.box(0.04, 2.1, 0.08, this.mats.rust, 0.1 + i * 0.22, 1.1, 0.05); leaf.box(1.3, 0.1, 0.1, this.mats.rust, 0.65, 1.1, 0.06); }
      leaf.cyl(0.03, 0.03, 0.14, this.mats.chrome, 1.15, 1.0, 0.07, Math.PI / 2);
      leaf.cyl(0.03, 0.03, 0.14, this.mats.chrome, 1.15, 1.0, -0.07, Math.PI / 2);
      const lo = leaf.build();
      const hinge = door.hingeSign;
      door.pivot.position.set(-0.65 * hinge, 0, 0); door.pivot.add(lo); lo.scale.x = hinge;
      root.add(door.pivot);
      this.group.add(root);
      this.doors.push(door);
      // permanent colliders for the wall stubs around the opening
      const stub = axis === 'z' ? [{ x: c.x - 1.1, z: c.z, hx: 0.42, hz: 0.16 }, { x: c.x + 1.1, z: c.z, hx: 0.42, hz: 0.16 }] : [{ x: c.x, z: c.z - 1.1, hx: 0.16, hz: 0.42 }, { x: c.x, z: c.z + 1.1, hx: 0.16, hz: 0.42 }];
      this.colliders.push(...stub);
      this.interactables.push({ id: `door_${x}_${y}`, kind: ch === 'G' ? 'gate' : 'door', pos: new THREE.Vector3(c.x, 1.1, c.z), radius: 2.0, obj: root, enabled: true, door });
      if (ch === 'G') {
        const sign = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.26, 0.06), this.mats.exitSign); sign.position.set(c.x, 2.75, c.z - 0.2); this.group.add(sign);
        const glow = new THREE.PointLight(0x30ff70, 1.2, 5, 2); glow.position.set(c.x, 2.6, c.z - 0.6); this.group.add(glow);
      }
    }
  }
  doorAt(cx: number, cy: number) { return this.doors.find((d) => d.cx === cx && d.cy === cy); }

  // ------------------------------------------------------------- props
  private itemNear(x: number, z: number, r = 1.2) { return ITEMS.some((it) => { const c = GameMap.world(it.x, it.y); return Math.hypot(c.x - x, c.z - z) < r; }); }
  private place(kind: keyof typeof PROPS, x: number, z: number, ry = 0, force = false) {
    if (!force && this.itemNear(x, z)) return;
    const p = PROPS[kind](this.mats, rnd);
    p.obj.position.x += x; p.obj.position.z += z; p.obj.rotation.y = ry; this.group.add(p.obj);
    if (p.blocks) { const sw = Math.abs(Math.sin(ry)) > 0.7; this.colliders.push({ x, z, hx: sw ? p.hz : p.hx, hz: sw ? p.hx : p.hz }); }
  }
  private rooms(): { ch: string; x0: number; y0: number; x1: number; y1: number }[] {
    const m = this.map, seen = new Set<string>(), out: { ch: string; x0: number; y0: number; x1: number; y1: number }[] = [];
    for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) {
      const ch = m.at(x, y); if ('whcpsob'.indexOf(ch) < 0 || seen.has(`${x},${y}`)) continue;
      const st = [[x, y]]; let r = { ch, x0: x, y0: y, x1: x, y1: y };
      while (st.length) { const [a, b] = st.pop()!; if (seen.has(`${a},${b}`) || m.at(a, b) !== ch) continue; seen.add(`${a},${b}`); r = { ch, x0: Math.min(r.x0, a), y0: Math.min(r.y0, b), x1: Math.max(r.x1, a), y1: Math.max(r.y1, b) }; st.push([a + 1, b], [a - 1, b], [a, b + 1], [a, b - 1]); }
      out.push(r);
    }
    return out;
  }
  private buildProps() {
    for (const r of this.rooms()) {
      const X0 = r.x0 * CELL, Z0 = r.y0 * CELL, X1 = (r.x1 + 1) * CELL, Z1 = (r.y1 + 1) * CELL, W = X1 - X0;
      switch (r.ch) {
        case 'w':
          for (let i = 0; i < 3; i++) { const bx = X0 + 1.6 + i * (W - 3.2) / 2; this.place('bed', bx, Z0 + 1.15); this.place('nightstand', bx + 0.8, Z0 + 0.35); if (rnd() < 0.5) this.place('iv', bx - 0.75, Z0 + 0.6); }
          this.place('radiator', X0 + W / 2, Z1 - 0.15, Math.PI); if (rnd() < 0.6) this.place('wheelchair', X1 - 1.2, Z1 - 1.4, rnd() * 3);
          if (rnd() < 0.5) this.place('chair', X0 + 1.2, Z1 - 1.0, rnd() * 6);
          break;
        case 'h':
          this.place('reception', X0 + 15, Z0 + 1.2, Math.PI); this.place('bench', X0 + 1.5, Z1 - 0.5, Math.PI); this.place('bench', X0 + 0.5, Z0 + 5.5, Math.PI / 2);
          this.place('plant', X0 + 0.6, Z0 + 0.6); this.place('plant', X1 - 0.6, Z1 - 0.6); this.place('wheelchair', X0 + 9.5, Z0 + 7.5, 2.4); this.place('cabinet', X1 - 0.3, Z0 + 6, -Math.PI / 2);
          break;
        case 'c':
          this.place('counter', X0 + W / 2, Z0 + 0.6, Math.PI);
          for (let ix = 0; ix < 3; ix++) for (let iz = 0; iz < 2; iz++) { const tx = X0 + 3.6 + ix * 6.5, tz = Z0 + 4.5 + iz * 4.2; this.place('table', tx, tz); for (const s of [-1, 1]) for (const o of [-0.5, 0.5]) this.place('stool', tx + o, tz + s * 0.7); }
          break;
        case 'p':
          this.place('gurney', X0 + 3.5, Z0 + 5.5, 0.15); this.place('gurney', X0 + 8.5, Z0 + 7.5, -0.4); this.place('cabinet', X0 + 1.5, Z0 + 0.3); this.place('cabinet', X0 + 3, Z0 + 0.3);
          this.place('sink', X1 - 0.35, Z0 + 2.5, -Math.PI / 2); this.place('cabinet', X1 - 0.3, Z1 - 1.5, -Math.PI / 2); this.place('iv', X0 + 4.5, Z0 + 4.5);
          break;
        case 's':
          for (let i = 0; i < 4; i++) this.place('shower', X1 - 0.2, Z0 + 1.5 + i * 3, -Math.PI / 2, true);
          for (let i = 0; i < 3; i++) this.puddle(X0 + 2 + rnd() * 2, Z0 + 2 + rnd() * 8, 0.6 + rnd() * 0.6);
          this.place('bench', X0 + 0.4, Z0 + 6, Math.PI / 2);
          break;
        case 'o': {
          const kc = ITEMS.find((i) => i.kind === 'keycard')!; const kw = GameMap.world(kc.x, kc.y);
          this.place('desk', kw.x, kw.z, Math.PI, true); this.place('chair', kw.x, kw.z - 0.9, 0, true);
          this.place('bookshelf', X0 + 1.5, Z0 + 0.25); this.place('bookshelf', X0 + 3.0, Z0 + 0.25); this.place('safe', X1 - 0.5, Z1 - 0.5, -Math.PI / 2 - 0.3); this.place('plant', X0 + 0.6, Z1 - 0.6);
          const rug = new THREE.Mesh(new THREE.PlaneGeometry(4, 2.6), new THREE.MeshStandardMaterial({ ...T.fabric('#5a1a16', 0.9), roughness: 1 })); rug.rotation.x = -Math.PI / 2; rug.position.set(X0 + W / 2, 0.01, Z0 + 5); rug.receiveShadow = true; this.group.add(rug);
          break;
        }
        case 'b':
          this.place('boiler', X0 + 2, Z0 + 2.2); for (let i = 0; i < 7; i++) this.place('pipes', X0 + 1.5 + i * 3, Z0 + 4.5, Math.PI / 2, true);
          this.place('crates', X1 - 2, Z0 + 0.8); this.place('barrel', X0 + 5, Z1 - 0.6); this.place('barrel', X0 + 5.7, Z1 - 0.8); this.place('crates', X0 + 9, Z1 - 0.6);
          for (let i = 0; i < 2; i++) this.puddle(X0 + 6 + rnd() * 8, Z0 + 3 + rnd() * 3, 0.8 + rnd());
          break;
      }
    }
    // corridor dressing
    const cz = 5 * CELL, cz2 = 7 * CELL;
    this.place('bench', 9 * CELL + 1.5, cz + 0.35, 0); this.place('wheelchair', 17 * CELL, cz2 - 0.8, 0.8); this.place('gurney', 23 * CELL, cz + 1.2, Math.PI / 2 + 0.1);
    this.place('radiator', 4 * CELL + 1.5, cz + 0.12); this.place('radiator', 14 * CELL + 1.5, cz2 - 0.12, Math.PI); this.place('plant', 1 * CELL + 0.5, cz + 0.5); this.place('stool', 12 * CELL, cz2 - 1.2);
    this.place('bench', 27 * CELL + 2.4, 9 * CELL, -Math.PI / 2);
    // scattered papers
    for (let i = 0; i < 40; i++) {
      const cells = this.map.floorCells(); const [x, y] = cells[Math.floor(rnd() * cells.length)]; const c = GameMap.world(x, y);
      const p = new THREE.Mesh(new THREE.PlaneGeometry(0.21, 0.29), this.mats.paper); p.rotation.set(-Math.PI / 2, 0, rnd() * 6); p.position.set(c.x + (rnd() - 0.5) * 2.4, 0.005 + i * 0.0001, c.z + (rnd() - 0.5) * 2.4); this.group.add(p);
    }
  }
  private puddle(x: number, z: number, r: number) {
    const g = new THREE.CircleGeometry(r, 20); const pos = g.getAttribute('position');
    for (let i = 1; i < pos.count; i++) { const k = 0.75 + rnd() * 0.4; pos.setXY(i, pos.getX(i) * k, pos.getY(i) * k); }
    const mesh = new THREE.Mesh(g, this.mats.puddle); mesh.rotation.x = -Math.PI / 2; mesh.position.set(x, 0.006, z); this.group.add(mesh); this.puddles.push(new THREE.Vector3(x, 0, z));
  }

  // ------------------------------------------------------------- items
  private buildItems() {
    for (const it of ITEMS) {
      const c = GameMap.world(it.x, it.y);
      const obj = this.itemModel(it);
      let y = 0, x = c.x, z = c.z, facing = 0;
      if (it.kind === 'keycard') y = 0.8;
      if (it.kind === 'locker' || it.kind === 'panel') {
        // snap against the nearest wall, facing into the room
        const dirs: [number, number, number][] = [[0, -1, 0], [0, 1, Math.PI], [-1, 0, Math.PI / 2], [1, 0, -Math.PI / 2]];
        const d = dirs.find(([dx, dy]) => this.map.isWall(it.x + dx, it.y + dy)) ?? dirs[0];
        const off = it.kind === 'locker' ? CELL / 2 - 0.32 : CELL / 2 - 0.08;
        x += d[0] * off; z += d[1] * off; facing = d[2];
        obj.rotation.y = d[2];
        if (it.kind === 'locker') this.colliders.push({ x, z, hx: Math.abs(d[0]) ? 0.3 : 0.45, hz: Math.abs(d[0]) ? 0.45 : 0.3 });
      }
      if (it.kind === 'note' || it.kind === 'battery' || it.kind === 'fuse') { x += (rnd() - 0.5) * 0.8; z += (rnd() - 0.5) * 0.8; }
      obj.position.set(x, y, z); this.group.add(obj);
      this.interactables.push({ id: it.id, kind: it.kind, pos: new THREE.Vector3(x, y + 0.3, z), radius: it.kind === 'locker' ? 1.6 : it.kind === 'panel' ? 1.8 : 1.5, obj, enabled: true, note: it.note, facing });
    }
  }
  private itemModel(it: ItemSpawn): THREE.Object3D {
    const b = new PB(); const m = this.mats;
    const glow = (color: number) => new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.6, roughness: 0.4 });
    switch (it.kind) {
      case 'fuse': b.cyl(0.035, 0.035, 0.12, m.ceramic, 0, 0.04, 0, 0, 0, Math.PI / 2); b.cyl(0.04, 0.04, 0.03, m.chrome, 0.07, 0.04, 0, 0, 0, Math.PI / 2); b.cyl(0.04, 0.04, 0.03, m.chrome, -0.07, 0.04, 0, 0, 0, Math.PI / 2); b.box(0.06, 0.01, 0.07, glow(0xff8a2a), 0, 0.075, 0); break;
      case 'keycard': b.box(0.09, 0.004, 0.056, m.ceramic, 0, 0.002, 0, 0, 0.4); b.box(0.09, 0.005, 0.012, glow(0xd02020), 0, 0.003, 0.012, 0, 0.4); break;
      case 'battery': b.cyl(0.018, 0.018, 0.065, m.black, 0, 0.018, 0, 0, 0, Math.PI / 2); b.cyl(0.0185, 0.0185, 0.03, glow(0x2a8a3a), 0.015, 0.018, 0, 0, 0, Math.PI / 2); break;
      case 'note': b.add(new THREE.PlaneGeometry(0.21, 0.29).rotateX(-Math.PI / 2), m.paper, 0, 0.006, 0, 0, rnd() * 3); b.box(0.15, 0.002, 0.004, m.black, 0, 0.008, -0.05); b.box(0.12, 0.002, 0.004, m.black, 0, 0.008, -0.02); break;
      case 'panel': b.box(0.8, 1.1, 0.16, m.metalGreen, 0, 1.4, 0.08); for (let i = 0; i < 3; i++) { b.box(0.12, 0.22, 0.03, m.black, -0.22 + i * 0.22, 1.5, 0.17); } b.box(0.06, 0.25, 0.06, m.red, 0.28, 1.1, 0.18); b.box(0.5, 0.06, 0.02, glow(0xffcc00), 0, 1.82, 0.17); break;
      case 'locker': b.box(0.9, 2.0, 0.6, m.metalBlue, 0, 1.0, 0); b.box(0.84, 1.9, 0.02, m.metalBlue, 0, 1.0, 0.3); for (let i = 0; i < 6; i++) b.box(0.4, 0.02, 0.02, m.black, 0, 1.55 + i * 0.05, 0.31); b.box(0.04, 0.18, 0.04, m.chrome, 0.32, 1.0, 0.33); break;
    }
    const o = b.build(); o.name = it.kind; return o;
  }
  remove(i: Interactable) { i.enabled = false; i.obj.visible = false; }

  // ------------------------------------------------------------- lights
  private buildLamps(scene: THREE.Scene) {
    const spots: [number, number][] = [];
    for (let x = 2; x < 27; x += 4) spots.push([x, 5]);
    spots.push([26, 9], [26, 13], [4, 9], [13, 9], [19, 9], [23, 10], [3, 2], [8, 2], [13, 2], [18, 2], [24, 2], [24, 14]);
    for (const [cx, cy] of spots) {
      const c = GameMap.world(cx, cy);
      const z = cy === 5 ? c.z + 1.5 : c.z;
      const r = rnd(); const mode: Lamp['mode'] = r < 0.45 ? 'off' : r < 0.85 ? 'flicker' : 'on';
      const b = new PB(); b.box(1.3, 0.08, 0.28, this.mats.metalWhite, 0, WALL_H - 0.06, 0); b.cyl(0.03, 0.03, 0.12, this.mats.chrome, -0.5, WALL_H - 0.1, 0); const fixture = b.build(); fixture.position.set(c.x, 0, z); this.group.add(fixture);
      const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.15, 8).rotateZ(Math.PI / 2), mode === 'off' ? this.mats.tubeOff : this.mats.tube.clone());
      tube.position.set(c.x, WALL_H - 0.14, z); this.group.add(tube);
      this.lamps.push({ pos: new THREE.Vector3(c.x, WALL_H - 0.3, z), mode, mesh: tube, phase: rnd() * 100 });
    }
    for (let i = 0; i < this.lampCount; i++) { const l = new THREE.PointLight(0xcfe6ff, 0, 11, 1.6); scene.add(l); this.lightPool.push(l); }
  }
  setLampCount(n: number) { this.lightPool.forEach((l, i) => (l.visible = i < n)); }
  powerOn() { this.powered = true; for (const l of this.lamps) { l.mode = 'flicker'; l.mesh.material = this.mats.tube.clone(); } this.doors.forEach((d) => { if (d.kind === 'G') d.locked = false; }); }

  update(dt: number, t: number, player: THREE.Vector3) {
    for (const d of this.doors) d.update(dt);
    // light pool goes to the nearest lit lamps
    this.lampTimer -= dt;
    const lit = this.lamps.filter((l) => l.mode !== 'off');
    if (this.lampTimer <= 0) {
      this.lampTimer = 0.3;
      lit.sort((a, b) => a.pos.distanceToSquared(player) - b.pos.distanceToSquared(player));
      this.lightPool.forEach((l, i) => { const lamp = lit[i]; l.userData.lamp = lamp; if (lamp) l.position.copy(lamp.pos); });
    }
    for (const lamp of lit) {
      let k = 1;
      if (lamp.mode === 'flicker') {
        const n = Math.sin(t * 13 + lamp.phase) * Math.sin(t * 7.3 + lamp.phase * 2) + Math.sin(t * 31 + lamp.phase);
        k = n > 0.6 ? 0.05 : Math.sin(t * 0.7 + lamp.phase) > 0.85 ? 0.1 : 0.85 + 0.15 * Math.sin(t * 50);
      }
      lamp.mesh.userData.k = k;
      const mm = lamp.mesh.material as THREE.MeshStandardMaterial; mm.emissiveIntensity = 2.2 * k;
    }
    for (const l of this.lightPool) { const lamp = l.userData.lamp as Lamp | undefined; l.intensity = lamp ? (this.powered ? 5 : 4) * (lamp.mesh.userData.k ?? 1) : 0; l.color.setHex(this.powered ? 0xffd0c0 : 0xcfe6ff); }
  }

  /** Circle-vs-world collision (walls + props + closed doors). Returns corrected position. */
  collide(x: number, z: number, r: number, ignoreDoors = false): [number, number] {
    for (let pass = 0; pass < 2; pass++) {
      const cx = Math.floor(x / CELL), cy = Math.floor(z / CELL);
      for (let yy = cy - 1; yy <= cy + 1; yy++) for (let xx = cx - 1; xx <= cx + 1; xx++) {
        if (!this.map.isWall(xx, yy)) continue;
        [x, z] = pushOut(x, z, r, { x: (xx + 0.5) * CELL, z: (yy + 0.5) * CELL, hx: CELL / 2, hz: CELL / 2 });
      }
      for (const a of this.colliders) if (Math.abs(a.x - x) < a.hx + r + 0.1 && Math.abs(a.z - z) < a.hz + r + 0.1) [x, z] = pushOut(x, z, r, a);
      if (!ignoreDoors) for (const d of this.doors) if (d.blocking) [x, z] = pushOut(x, z, r, d.collider);
    }
    return [x, z];
  }
  /** Opaque cells for sight checks: walls + closed doors. */
  opaque = (x: number, y: number) => { if (this.map.isWall(x, y)) return true; const d = this.map.isDoor(x, y) ? this.doorAt(x, y) : undefined; return !!d && d.blocking; };
}

function pushOut(x: number, z: number, r: number, a: AABB): [number, number] {
  const nx = Math.max(a.x - a.hx, Math.min(x, a.x + a.hx)), nz = Math.max(a.z - a.hz, Math.min(z, a.z + a.hz));
  const dx = x - nx, dz = z - nz, d = Math.hypot(dx, dz);
  if (d >= r) return [x, z];
  if (d < 1e-5) { // centre inside box: push along the shallow axis
    const px = a.hx - Math.abs(x - a.x) + r, pz = a.hz - Math.abs(z - a.z) + r;
    return px < pz ? [x + Math.sign(x - a.x || 1) * px, z] : [x, z + Math.sign(z - a.z || 1) * pz];
  }
  return [nx + (dx / d) * r, nz + (dz / d) * r];
}
