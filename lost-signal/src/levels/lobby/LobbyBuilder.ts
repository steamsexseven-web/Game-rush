import * as THREE from 'three';
import { CELL, WALL_H } from '../../core/GameConfig';
import { Cell, cellAt, type Layout } from '../../world/Layout';
import { carpet, ceilingTile, wallpaper } from '../../visuals/TextureFactory';
import { Random } from '../../core/Random';

/**
 * Turns the logical grid into merged geometry: one draw call per surface type.
 * Only wall faces that touch walkable space are emitted (no hidden faces).
 */
class GeoBuilder {
  pos: number[] = []; nor: number[] = []; uv: number[] = []; ind: number[] = [];
  quad(a: number[], b: number[], c: number[], d: number[], n: number[], uvs: number[][]) {
    const base = this.pos.length / 3;
    for (const p of [a, b, c, d]) this.pos.push(p[0], p[1], p[2]);
    for (let i = 0; i < 4; i++) this.nor.push(n[0], n[1], n[2]);
    for (const t of uvs) this.uv.push(t[0], t[1]);
    this.ind.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setIndex(this.ind); g.computeBoundingSphere(); return g;
  }
}

export interface BuiltLevel { group: THREE.Group; dispose(): void; }

export function buildLobby(l: Layout, quality: 'low' | 'medium' | 'high'): BuiltLevel {
  const group = new THREE.Group();
  const r = new Random(l.seed ^ 0x5eed);
  const tex = quality === 'low' ? 256 : 512;
  const wp = wallpaper(l.seed, tex), cp = carpet(l.seed + 1, tex), ct = ceilingTile(l.seed + 2, 256);
  const disposables: { dispose(): void }[] = [wp.map, wp.normal, cp.map, cp.normal, ct.map, ct.normal];
  const floor = new GeoBuilder(), ceil = new GeoBuilder(), walls = new GeoBuilder(), base = new GeoBuilder(), vest = new GeoBuilder();
  const S = CELL, WU = 1 / 2.4, CU = 1 / (CELL * 2);
  const walk = (x: number, y: number) => cellAt(l, x, y) !== Cell.Wall;
  for (let y = 0; y < l.h; y++) for (let x = 0; x < l.w; x++) {
    const c = cellAt(l, x, y); const x0 = x * S, z0 = y * S, x1 = x0 + S, z1 = z0 + S;
    if (c === Cell.Floor || c === Cell.Door) {
      floor.quad([x0, 0, z0], [x0, 0, z1], [x1, 0, z1], [x1, 0, z0], [0, 1, 0], [[x0 / 2, z0 / 2], [x0 / 2, z1 / 2], [x1 / 2, z1 / 2], [x1 / 2, z0 / 2]]);
      // occasional missing ceiling tile: black void above (Lobby detail)
      if (c === Cell.Floor && r.chance(0.012)) {
        ceil.quad([x0, WALL_H + 0.6, z0], [x1, WALL_H + 0.6, z0], [x1, WALL_H + 0.6, z1], [x0, WALL_H + 0.6, z1], [0, -1, 0], [[0.01, 0.01], [0.01, 0.01], [0.01, 0.01], [0.01, 0.01]]);
        for (const [ax, az, bx, bz] of [[x0, z0, x1, z0], [x1, z0, x1, z1], [x1, z1, x0, z1], [x0, z1, x0, z0]])
          walls.quad([ax, WALL_H, az], [bx, WALL_H, bz], [bx, WALL_H + 0.6, bz], [ax, WALL_H + 0.6, az], [0, -1, 0], [[0, 0], [0, 0], [0, 0], [0, 0]]);
      } else ceil.quad([x0, WALL_H, z0], [x1, WALL_H, z0], [x1, WALL_H, z1], [x0, WALL_H, z1], [0, -1, 0], [[x0 * CU, z0 * CU], [x1 * CU, z0 * CU], [x1 * CU, z1 * CU], [x0 * CU, z1 * CU]]);
    } else if (c === Cell.Vestibule) {
      vest.quad([x0, 0, z0], [x0, 0, z1], [x1, 0, z1], [x1, 0, z0], [0, 1, 0], [[0, 0], [0, 1], [1, 1], [1, 0]]);
      vest.quad([x0, WALL_H, z0], [x1, WALL_H, z0], [x1, WALL_H, z1], [x0, WALL_H, z1], [0, -1, 0], [[0, 0], [0, 1], [1, 1], [1, 0]]);
    }
    if (c !== Cell.Wall) continue;
    // emit faces of this wall cell that look into walkable cells
    const faces: [number, number, number[], number[], number[]][] = [
      [x + 1, y, [x1, 0, z1], [x1, 0, z0], [1, 0, 0]], [x - 1, y, [x0, 0, z0], [x0, 0, z1], [-1, 0, 0]],
      [x, y + 1, [x0, 0, z1], [x1, 0, z1], [0, 0, 1]], [x, y - 1, [x1, 0, z0], [x0, 0, z0], [0, 0, -1]],
    ];
    for (const [nx, ny, a, b, n] of faces) {
      if (!walk(nx, ny)) continue;
      const nc = cellAt(l, nx, ny);
      const target = nc === Cell.Vestibule ? vest : walls;
      const ua = (n[0] !== 0 ? a[2] : a[0]) * WU, ub = (n[0] !== 0 ? b[2] : b[0]) * WU;
      target.quad([a[0], 0, a[2]], [b[0], 0, b[2]], [b[0], WALL_H, b[2]], [a[0], WALL_H, a[2]], n, [[ua, 0], [ub, 0], [ub, WALL_H * WU], [ua, WALL_H * WU]]);
      if (nc !== Cell.Vestibule) { // baseboard: thin dark strip slightly proud of the wall
        const o = 0.012; const ax = a[0] + n[0] * o, az = a[2] + n[2] * o, bx = b[0] + n[0] * o, bz = b[2] + n[2] * o;
        base.quad([ax, 0, az], [bx, 0, bz], [bx, 0.11, bz], [ax, 0.11, az], n, [[0, 0], [1, 0], [1, 1], [0, 1]]);
      }
    }
  }
  const wallMat = new THREE.MeshStandardMaterial({ map: wp.map, normalMap: wp.normal, normalScale: new THREE.Vector2(0.6, 0.6), roughness: 0.88, color: '#e8d9a6' });
  const floorMat = new THREE.MeshStandardMaterial({ map: cp.map, normalMap: cp.normal, normalScale: new THREE.Vector2(0.5, 0.5), roughness: 0.97, color: '#d8cfae' });
  const ceilMat = new THREE.MeshStandardMaterial({ map: ct.map, normalMap: ct.normal, roughness: 0.95, color: '#e4dcbc' });
  const baseMat = new THREE.MeshStandardMaterial({ color: '#4a3c22', roughness: 0.7 });
  const vestMat = new THREE.MeshStandardMaterial({ color: '#fff4dc', emissive: '#fff0cf', emissiveIntensity: 1.6, roughness: 1 });
  disposables.push(wallMat, floorMat, ceilMat, baseMat, vestMat);
  for (const [b, m] of [[walls, wallMat], [floor, floorMat], [ceil, ceilMat], [base, baseMat], [vest, vestMat]] as [GeoBuilder, THREE.Material][]) {
    const g = b.build(); disposables.push(g); const mesh = new THREE.Mesh(g, m); mesh.matrixAutoUpdate = false; mesh.updateMatrix(); group.add(mesh);
  }
  // sparse props: wall outlets and a few abandoned office chairs (ref: almost empty rooms)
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
