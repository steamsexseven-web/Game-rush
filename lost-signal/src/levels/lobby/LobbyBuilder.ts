import * as THREE from 'three';
import { CELL, WALL_H } from '../../core/GameConfig';
import { Cell, cellAt, fxw, fzw, type Layout } from '../../world/Layout';
import { carpet, carpetDark, ceilingDark, ceilingTile, paintedWall, wallpaper } from '../../visuals/TextureFactory';
import { Random } from '../../core/Random';
import type { LobbyPBR } from '../../visuals/PBR';

/**
 * Turns the logical grid into merged geometry: one draw call per surface type.
 * Only wall faces that touch walkable space are emitted (no hidden faces).
 */
/** Baked lighting: soft light falloff from every lamp (with wall occlusion) + corner ambient occlusion, stored per vertex. */
type Baker = (p: number[], n: number[]) => number;
let BAKE: Baker | null = null;
class GeoBuilder {
  pos: number[] = []; nor: number[] = []; uv: number[] = []; ind: number[] = []; col: number[] = [];
  quad(a: number[], b: number[], c: number[], d: number[], n: number[], uvs: number[][]) {
    const base = this.pos.length / 3;
    for (const p of [a, b, c, d]) { this.pos.push(p[0], p[1], p[2]); const v = BAKE ? BAKE(p, n) : 1; this.col.push(v, v, v); }
    for (let i = 0; i < 4; i++) this.nor.push(n[0], n[1], n[2]);
    for (const t of uvs) this.uv.push(t[0], t[1]);
    this.ind.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setIndex(this.ind); g.computeBoundingSphere(); return g;
  }
}

export interface BuiltLevel { group: THREE.Group; dispose(): void; }

export function buildLobby(l: Layout, quality: 'low' | 'medium' | 'high', pbr: LobbyPBR | null, theme: 'lobby' | 'habitation' = 'lobby'): BuiltLevel {
  const HAB = theme === 'habitation';
  const group = new THREE.Group();
  const r = new Random(l.seed ^ 0x5eed);
  const tex = quality === 'low' ? 256 : 512;
  // Theme A = photo #03 (painted yellow drywall, light carpet, light ceiling). Theme B = photo #02 (damask, dark ceiling, dark carpet).
  const pw = paintedWall(l.seed, tex), wp = wallpaper(l.seed, tex), cp = carpet(l.seed + 1, tex), cd = carpetDark(l.seed + 3, 256), ct = ceilingTile(l.seed + 2, 256), ck = ceilingDark(l.seed + 4, 256);
  const disposables: { dispose(): void }[] = [pw.map, pw.normal, wp.map, wp.normal, cp.map, cp.normal, cd.map, cd.normal, ct.map, ct.normal, ck.map, ck.normal];
  const themeB = (x: number, y: number) => { if (HAB) return false; const id = l.roomOf[y * l.w + x]; if (id < 0) return false; const rm = l.rooms[id]; return id === l.exitRoom || rm.kind === 'dark' || rm.kind === 'secret'; };
  const G = () => new GeoBuilder();
  const hazard = G(), floorA = G(), floorB = G(), ceilA = G(), ceilB = G(), wallA = G(), wallB = G(), baseA = G(), baseB = G(), vest = G(), voids = G();
  // ceiling texture sheet = 2x2 tiles of 0.6 x 1.2 m -> sheet is 1.2 x 2.4 m
  const S = CELL, WU = 1 / 2.4;
  BAKE = makeBaker(l, HAB ? Math.pow(WALL_H / 2.75, 1.6) : 1);
  const walk = (x: number, y: number) => cellAt(l, x, y) !== Cell.Wall;
  for (let y = 0; y < l.h; y++) for (let x = 0; x < l.w; x++) {
    const c = cellAt(l, x, y); const x0 = x * S, z0 = y * S, x1 = x0 + S, z1 = z0 + S;
    if (c === Cell.Floor || c === Cell.Door) {
      const B = c === Cell.Floor && themeB(x, y);
      const fs = B ? 1 / 1.5 : 1 / 2.0;
      (B ? floorB : floorA).quad([x0, 0, z0], [x0, 0, z1], [x1, 0, z1], [x1, 0, z0], [0, 1, 0], [[x0 * fs, z0 * fs], [x0 * fs, z1 * fs], [x1 * fs, z1 * fs], [x1 * fs, z0 * fs]]);
      const ceil = B ? ceilB : ceilA;
      if (c === Cell.Floor && !B && !HAB && r.chance(0.01) && !l.fixtures.some((f) => f.x === x && f.y === y)) { // missing ceiling tile: black void above
        voids.quad([x0, WALL_H + 0.6, z0], [x1, WALL_H + 0.6, z0], [x1, WALL_H + 0.6, z1], [x0, WALL_H + 0.6, z1], [0, -1, 0], [[0, 0], [0, 0], [0, 0], [0, 0]]);
        for (const [ax, az, bx, bz] of [[x0, z0, x1, z0], [x1, z0, x1, z1], [x1, z1, x0, z1], [x0, z1, x0, z0]])
          voids.quad([ax, WALL_H, az], [bx, WALL_H, bz], [bx, WALL_H + 0.6, bz], [ax, WALL_H + 0.6, az], [0, -1, 0], [[0, 0], [0, 0], [0, 0], [0, 0]]);
      } else ceil.quad([x0, WALL_H, z0], [x1, WALL_H, z0], [x1, WALL_H, z1], [x0, WALL_H, z1], [0, -1, 0], (B ? [[x0 / 1.2, z0 / 2.4], [x1 / 1.2, z0 / 2.4], [x1 / 1.2, z1 / 2.4], [x0 / 1.2, z1 / 2.4]] : [[x0 / 3.6, z0 / 7.2], [x1 / 3.6, z0 / 7.2], [x1 / 3.6, z1 / 7.2], [x0 / 3.6, z1 / 7.2]]));
    } else if (c === Cell.Vestibule) {
      vest.quad([x0, 0, z0], [x0, 0, z1], [x1, 0, z1], [x1, 0, z0], [0, 1, 0], [[0, 0], [0, 1], [1, 1], [1, 0]]);
      vest.quad([x0, WALL_H, z0], [x1, WALL_H, z0], [x1, WALL_H, z1], [x0, WALL_H, z1], [0, -1, 0], [[0, 0], [0, 1], [1, 1], [1, 0]]);
    }
    if (c !== Cell.Wall) continue;
    const faces: [number, number, number[], number[], number[]][] = [
      [x + 1, y, [x1, 0, z1], [x1, 0, z0], [1, 0, 0]], [x - 1, y, [x0, 0, z0], [x0, 0, z1], [-1, 0, 0]],
      [x, y + 1, [x0, 0, z1], [x1, 0, z1], [0, 0, 1]], [x, y - 1, [x1, 0, z0], [x0, 0, z0], [0, 0, -1]],
    ];
    for (const [nx, ny, a, b2, n] of faces) {
      if (!walk(nx, ny)) continue;
      const nc = cellAt(l, nx, ny);
      if (nc === Cell.Vestibule) { vest.quad([a[0], 0, a[2]], [b2[0], 0, b2[2]], [b2[0], WALL_H, b2[2]], [a[0], WALL_H, a[2]], n, [[0, 0], [1, 0], [1, 1], [0, 1]]); continue; }
      const B = themeB(nx, ny);
      const ua = (n[0] !== 0 ? a[2] : a[0]) * WU, ub = (n[0] !== 0 ? b2[2] : b2[0]) * WU;
      const rows = HAB ? [0, 0.35, 1.6, 2.1, 3.6, WALL_H] : [0, 0.35, 1.2, 2.1, WALL_H];
      // free-standing column (all four sides open): yellow/black hazard band at the bottom (photo #04)
      const pillar = HAB && walk(x + 1, y) && walk(x - 1, y) && walk(x, y + 1) && walk(x, y - 1);
      for (let k = 0; k < rows.length - 1; k++) { const y0 = rows[k], y1 = rows[k + 1]; const vs = B ? WU : 1 / 2.5, us = B ? 1 : (1 / 2.5) / WU;
        const hz = pillar && y1 <= 1.6 + 1e-3;
        if (hz) { hazard.quad([a[0], y0, a[2]], [b2[0], y0, b2[2]], [b2[0], y1, b2[2]], [a[0], y1, a[2]], n, [[ua / WU / CELL, y0 / CELL], [ub / WU / CELL, y0 / CELL], [ub / WU / CELL, y1 / CELL], [ua / WU / CELL, y1 / CELL]]); continue; }
        (B ? wallB : wallA).quad([a[0], y0, a[2]], [b2[0], y0, b2[2]], [b2[0], y1, b2[2]], [a[0], y1, a[2]], n, [[ua * us, y0 * vs], [ub * us, y0 * vs], [ub * us, y1 * vs], [ua * us, y1 * vs]]); }
      // baseboard: 10 cm, proud of the wall, with a top face so it catches light (photo #03: cream vinyl base)
      const o = 0.015, hb = 0.1; const ax = a[0] + n[0] * o, az = a[2] + n[2] * o, bx = b2[0] + n[0] * o, bz = b2[2] + n[2] * o;
      const bb = B ? baseB : baseA;
      bb.quad([ax, 0, az], [bx, 0, bz], [bx, hb, bz], [ax, hb, az], n, [[0, 0], [1, 0], [1, 1], [0, 1]]);
      bb.quad([ax, hb, az], [bx, hb, bz], [b2[0], hb, b2[2]], [a[0], hb, a[2]], [0, 1, 0], [[0, 0], [1, 0], [1, 1], [0, 1]]);
    }
  }
  // Framed doorways (photo #03): lintel at door height, white casing on both faces, white lining through the opening
  const trim = G(), trimU = G(); const DOOR_H = 2.1, TW = 0.08, TP = 0.025;
  const side = (gb: GeoBuilder, n: number[], a: number[], b: number[], y0: number, y1: number) => {
    const ua = (n[0] !== 0 ? a[1] : a[0]) / 2.5, ub = (n[0] !== 0 ? b[1] : b[0]) / 2.5;
    gb.quad([a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]], n, [[ua, y0 / 2.5], [ub, y0 / 2.5], [ub, y1 / 2.5], [ua, y1 / 2.5]]);
  };
  const under = (gb: GeoBuilder, x0: number, z0: number, x1: number, z1: number, y: number) => gb.quad([x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1], [0, -1, 0], [[0, 0], [1, 0], [1, 1], [0, 1]]);
  // axis-aligned box: 4 sides + underside (tops are never seen)
  const box = (gb: GeoBuilder, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) => {
    side(gb, [1, 0, 0], [x1, z1], [x1, z0], y0, y1); side(gb, [-1, 0, 0], [x0, z0], [x0, z1], y0, y1);
    side(gb, [0, 0, 1], [x0, z1], [x1, z1], y0, y1); side(gb, [0, 0, -1], [x1, z0], [x0, z0], y0, y1);
    if (y0 > 0.001) under(gb, x0, z0, x1, z1, y0);
  };
  for (const d of l.doorways ?? []) {
    const x0 = d.x * S, x1 = x0 + S, z0 = d.y * S, z1 = z0 + S;
    const sA = d.vert ? [d.x - 1, d.y] : [d.x, d.y - 1], sB = d.vert ? [d.x + 1, d.y] : [d.x, d.y + 1];
    const wa = themeB(sA[0], sA[1]) ? wallB : wallA, wb = themeB(sB[0], sB[1]) ? wallB : wallA;
    // lintel faces toward each side + underside lined in white
    if (d.vert) { side(wa, [-1, 0, 0], [x0, z0], [x0, z1], DOOR_H, WALL_H); side(wb, [1, 0, 0], [x1, z1], [x1, z0], DOOR_H, WALL_H); }
    else { side(wa, [0, 0, -1], [x1, z0], [x0, z0], DOOR_H, WALL_H); side(wb, [0, 0, 1], [x0, z1], [x1, z1], DOOR_H, WALL_H); }
    under(trimU, x0, z0, x1, z1, DOOR_H);
    // lining on the two jamb faces of the opening
    if (d.vert) { side(trim, [0, 0, 1], [x0, z0 + 0.004], [x1, z0 + 0.004], 0, DOOR_H); side(trim, [0, 0, -1], [x1, z1 - 0.004], [x0, z1 - 0.004], 0, DOOR_H); }
    else { side(trim, [1, 0, 0], [x0 + 0.004, z1], [x0 + 0.004, z0], 0, DOOR_H); side(trim, [-1, 0, 0], [x1 - 0.004, z0], [x1 - 0.004, z1], 0, DOOR_H); }
    // casing: two jambs + head on each face, proud of the wall
    for (const s of [-1, 1]) {
      if (d.vert) { const fx = s < 0 ? x0 : x1, ax = Math.min(fx, fx + s * TP), bx = Math.max(fx, fx + s * TP);
        box(trim, ax, 0, z0, bx, DOOR_H + TW, z0 + TW); box(trim, ax, 0, z1 - TW, bx, DOOR_H + TW, z1); box(trim, ax, DOOR_H, z0, bx, DOOR_H + TW, z1);
      } else { const fz = s < 0 ? z0 : z1, az = Math.min(fz, fz + s * TP), bz = Math.max(fz, fz + s * TP);
        box(trim, x0, 0, az, x0 + TW, DOOR_H + TW, bz); box(trim, x1 - TW, 0, az, x1, DOOR_H + TW, bz); box(trim, x0, DOOR_H, az, x1, DOOR_H + TW, bz); }
    }
  }
  const M = (o: THREE.MeshStandardMaterialParameters) => { const m = new THREE.MeshStandardMaterial(o); disposables.push(m); return m; };
  if (HAB && pbr) {
    const habMats: [GeoBuilder, THREE.Material][] = [
      [wallA, M({ map: pbr.plaster.color, normalMap: pbr.plaster.normal, roughnessMap: pbr.plaster.rough, color: new THREE.Color().setRGB(0.6, 0.6, 0.57), vertexColors: true })],
      [floorA, M({ map: pbr.carpet.color, normalMap: pbr.carpet.normal, roughnessMap: pbr.carpet.rough, color: new THREE.Color().setRGB(0.75, 0.74, 0.7), metalness: 0.05, vertexColors: true })],
      [ceilA, M({ map: pbr.ceiling.color, normalMap: pbr.ceiling.normal, roughnessMap: pbr.ceiling.rough, color: new THREE.Color().setRGB(0.45, 0.45, 0.44), vertexColors: true })],
      [hazard, M({ map: pbr.hazard ?? null, normalMap: pbr.plaster.normal, roughness: 0.7, vertexColors: true })],
      [baseA, M({ color: '#3d3c38', roughness: 0.8, vertexColors: true })],
      [vest, M({ color: '#fff4dc', emissive: '#fff0cf', emissiveIntensity: 2.5, roughness: 1 })],
      [trim, M({ color: '#7d7c76', roughness: 0.5, metalness: 0.4, vertexColors: true, side: THREE.DoubleSide })],
      [trimU, M({ color: '#7d7c76', emissive: '#2a2a28', emissiveIntensity: 1, roughness: 0.6, side: THREE.DoubleSide })],
    ];
    for (const [gb, m] of habMats) { if (!gb.ind.length) continue; const g = gb.build(); disposables.push(g); const mesh = new THREE.Mesh(g, m); mesh.matrixAutoUpdate = false; mesh.updateMatrix(); group.add(mesh); }
    BAKE = null;
    return { group, dispose() { disposables.forEach((d) => d.dispose()); } };
  }
  const mats: [GeoBuilder, THREE.Material][] = [
    [wallA, pbr ? M({ map: pbr.plaster.color, normalMap: pbr.plaster.normal, roughnessMap: pbr.plaster.rough, color: new THREE.Color().setRGB(1.05, 0.86, 0.16), vertexColors: true })
      : M({ map: pw.map, normalMap: pw.normal, normalScale: new THREE.Vector2(0.4, 0.4), roughness: 0.82, vertexColors: true })],
    [wallB, M({ map: wp.map, normalMap: wp.normal, normalScale: new THREE.Vector2(0.5, 0.5), roughness: 0.9, vertexColors: true })],
    [floorA, pbr ? M({ map: pbr.carpet.color, normalMap: pbr.carpet.normal, roughnessMap: pbr.carpet.rough, color: new THREE.Color().setRGB(0.37, 0.37, 0.1), vertexColors: true })
      : M({ map: cp.map, normalMap: cp.normal, normalScale: new THREE.Vector2(0.4, 0.4), roughness: 0.96, vertexColors: true })],
    [floorB, M({ map: cd.map, normalMap: cd.normal, normalScale: new THREE.Vector2(0.4, 0.4), roughness: 0.97, vertexColors: true })],
    [ceilA, pbr ? M({ map: pbr.ceiling.color, normalMap: pbr.ceiling.normal, roughnessMap: pbr.ceiling.rough, color: new THREE.Color().setRGB(0.34, 0.22, 0.08), vertexColors: true })
      : M({ map: ct.map, normalMap: ct.normal, normalScale: new THREE.Vector2(0.6, 0.6), roughness: 0.95, vertexColors: true })],
    [ceilB, M({ map: ck.map, normalMap: ck.normal, normalScale: new THREE.Vector2(0.6, 0.6), roughness: 0.95, vertexColors: true })],
    [baseA, M({ color: '#e9e2c6', roughness: 0.55, vertexColors: true })],
    [baseB, M({ color: '#2a2016', roughness: 0.7 })],
    [vest, M({ color: '#fff4dc', emissive: '#fff0cf', emissiveIntensity: 2.5, roughness: 1 })],
    [voids, M({ color: '#050403', roughness: 1 })],
    [trim, M({ color: '#f2ead2', roughness: 0.45, vertexColors: true, side: THREE.DoubleSide })],
    // lintel undersides face the floor, so no ceiling lamp reaches them: give them the bounce light they'd get from the carpet
    [trimU, M({ color: '#f2ead2', emissive: '#7a6420', emissiveIntensity: 1, roughness: 0.6, side: THREE.DoubleSide })],
  ];
  for (const [gb, m] of mats) {
    if (!gb.ind.length) continue;
    const g = gb.build(); disposables.push(g); const mesh = new THREE.Mesh(g, m); mesh.matrixAutoUpdate = false; mesh.updateMatrix(); group.add(mesh);
  }
  BAKE = null;
  addProps(l, group, r, disposables);
  return { group, dispose() { disposables.forEach((d) => d.dispose()); } };
}

function addProps(l: Layout, group: THREE.Group, r: Random, disp: { dispose(): void }[]) {
  const outletGeo = new THREE.BoxGeometry(0.08, 0.12, 0.02), outletMat = new THREE.MeshStandardMaterial({ color: '#ddd6c0', roughness: 0.5 });
  const seatMat = new THREE.MeshStandardMaterial({ color: '#2c2a28', roughness: 0.8 }), metal = new THREE.MeshStandardMaterial({ color: '#555', metalness: 0.8, roughness: 0.4 });
  disp.push(outletGeo, outletMat, seatMat, metal);
  const outlets: THREE.Matrix4[] = [];
  for (const rm of l.rooms) {
    if (rm.kind === 'corridor') continue;
    // outlets on south wall
    if (r.chance(0.6) && cellAt(l, rm.x + 1, rm.y - 1) === Cell.Wall) outlets.push(new THREE.Matrix4().makeTranslation((rm.x + 1.5) * CELL, 0.32, rm.y * CELL + 0.012));
    if (rm.kind === 'office' && r.chance(0.35)) {
      const x = (rm.x + r.range(1, rm.w - 1)) * CELL, z = (rm.y + r.range(1, rm.h - 1)) * CELL;
      const ch = new THREE.Group();
      const seat = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.08, 0.44), seatMat); seat.position.y = 0.46;
      const back = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.5, 0.06), seatMat); back.position.set(0, 0.76, -0.2);
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.4), metal); post.position.y = 0.24;
      const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.03, 5), metal); foot.position.y = 0.04;
      ch.add(seat, back, post, foot); ch.position.set(x, 0, z); ch.rotation.y = r.next() * 6.28;
      if (r.chance(0.25)) { ch.rotation.z = Math.PI / 2; ch.position.y = 0.25; } // knocked over
      ch.traverse((o) => { if (o instanceof THREE.Mesh) disp.push(o.geometry); });
      group.add(ch);
    }
  }
  const inst = new THREE.InstancedMesh(outletGeo, outletMat, Math.max(1, outlets.length));
  outlets.forEach((m, i) => inst.setMatrixAt(i, m)); inst.count = outlets.length; group.add(inst);
}

function makeBaker(l: Layout, gain = 1): Baker {
  const lamps = l.fixtures.filter((f) => f.state !== 'off').map((f) => [fxw(f), WALL_H - 0.05, fzw(f)]);
  const wall = (x: number, z: number) => cellAt(l, Math.floor(x / CELL), Math.floor(z / CELL)) === Cell.Wall;
  // grid of lamps for fast lookup
  const near = (x: number, z: number) => lamps.filter((p) => Math.abs(p[0] - x) < 9 && Math.abs(p[2] - z) < 9);
  return (p, n) => {
    if (n[1] < -0.5 && p[1] < WALL_H - 0.1) return 0.75; // door lintel undersides: lit by bounce, not by the ceiling falloff
    const px = p[0] + n[0] * 0.08, py = p[1] + n[1] * 0.08, pz = p[2] + n[2] * 0.08;
    let light = 0;
    for (const f of near(px, pz)) {
      const lx = f[0] - px, ly = f[1] - py, lz = f[2] - pz; const d = Math.hypot(lx, ly, lz);
      const ndl = n[1] < -0.5 ? Math.max(0, 1 - d / 3.2) ** 2 : Math.max(0, (lx * n[0] + ly * n[1] + lz * n[2]) / d);
      if (ndl <= 0) continue;
      // occlusion: march across the grid toward the lamp
      const steps = Math.ceil(Math.hypot(lx, lz) / 0.4); let blocked = false;
      for (let i = 1; i < steps && !blocked; i++) { const t = i / steps; if (wall(px + lx * t, pz + lz * t)) blocked = true; }
      if (blocked) continue;
      const down = n[1] < -0.5 ? 1 : Math.max(0.25, ly / d); // troffers throw light downward
      light += gain * ndl * down / (1 + 0.16 * d * d);
    }
    // corner ambient occlusion
    let ao = 1;
    if (n[1] !== 0) { // floor/ceiling vertex sits on a grid corner: darken by surrounding wall cells
      let w = 0; for (const [ox, oz] of [[-0.3, -0.3], [0.3, -0.3], [-0.3, 0.3], [0.3, 0.3]]) if (wall(p[0] + ox, p[2] + oz)) w++;
      ao = 1 - 0.13 * w;
    } else { if (p[1] < 0.01) ao = 0.72; else if (p[1] > WALL_H - 0.01) ao = 0.8; }
    return Math.min(1.0, ((n[1] < -0.5 ? 0.2 : n[1] > 0.5 ? 0.3 : 0.42) + light * (n[1] < -0.5 ? 1.0 : 0.9))) * ao;
  };
}
