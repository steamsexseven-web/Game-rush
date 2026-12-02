import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import * as T from '../engine/Textures';

/** Shared prop materials (created once). */
export class PropMats {
  metalWhite: THREE.MeshStandardMaterial; metalGreen: THREE.MeshStandardMaterial; metalBlue: THREE.MeshStandardMaterial;
  rust: THREE.MeshStandardMaterial; wood: THREE.MeshStandardMaterial; mattress: THREE.MeshStandardMaterial; sheet: THREE.MeshStandardMaterial;
  chrome: THREE.MeshStandardMaterial; black: THREE.MeshStandardMaterial; glass: THREE.MeshStandardMaterial; paper: THREE.MeshStandardMaterial;
  tube: THREE.MeshStandardMaterial; tubeOff: THREE.MeshStandardMaterial; burlap: THREE.MeshStandardMaterial; ceramic: THREE.MeshStandardMaterial;
  red: THREE.MeshStandardMaterial; exitSign: THREE.MeshStandardMaterial; moon: THREE.MeshBasicMaterial; puddle: THREE.MeshStandardMaterial;
  constructor() {
    const pbr = (p: T.PBR, extra: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ ...p, ...extra });
    this.metalWhite = pbr(T.chippedMetal('#c8c3b2'), { metalness: 0.35 });
    this.metalGreen = pbr(T.chippedMetal('#4d6656'), { metalness: 0.3 });
    this.metalBlue = pbr(T.chippedMetal('#3e5872'), { metalness: 0.3 });
    this.rust = pbr(T.chippedMetal('#6b3a1c'), { metalness: 0.5 });
    this.wood = pbr(T.wood());
    this.mattress = pbr(T.fabric('#a89a78', 0.8));
    this.sheet = pbr(T.fabric('#c9c4b4', 0.6));
    this.burlap = pbr(T.burlap());
    this.chrome = new THREE.MeshStandardMaterial({ color: 0x9a9a96, metalness: 1, roughness: 0.35 });
    this.black = new THREE.MeshStandardMaterial({ color: 0x151515, roughness: 0.6 });
    this.glass = new THREE.MeshStandardMaterial({ color: 0x9fb5b0, roughness: 0.15, metalness: 0.2, transparent: true, opacity: 0.35 });
    this.paper = new THREE.MeshStandardMaterial({ color: 0xd9d2bc, roughness: 0.95, emissive: 0x2a2820, emissiveIntensity: 0.4, side: THREE.DoubleSide });
    this.tube = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xdff2ff, emissiveIntensity: 2.2 });
    this.tubeOff = new THREE.MeshStandardMaterial({ color: 0x777770, roughness: 0.3 });
    this.ceramic = new THREE.MeshStandardMaterial({ color: 0xe8e4d8, roughness: 0.25 });
    this.red = new THREE.MeshStandardMaterial({ color: 0x7a1010, roughness: 0.5, emissive: 0x200000 });
    this.exitSign = new THREE.MeshStandardMaterial({ map: T.textTexture('ВЫХОД', 256, 96, 'bold 64px sans-serif', '#d8ffe0', '#0d6b2c'), emissive: 0xffffff, emissiveMap: T.textTexture('ВЫХОД', 256, 96, 'bold 64px sans-serif', '#d8ffe0', '#0d6b2c'), emissiveIntensity: 1.6 });
    this.moon = new THREE.MeshBasicMaterial({ color: 0x4a6a9a, fog: false });
    this.puddle = new THREE.MeshStandardMaterial({ color: 0x0a0c0c, roughness: 0.02, metalness: 0.9, transparent: true, opacity: 0.85 });
  }
}

/** Collects shaped parts per material and merges them: one draw call per material per prop. */
export class PB {
  private parts = new Map<THREE.Material, THREE.BufferGeometry[]>();
  add(g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    const geo = g.index ? g.toNonIndexed() : g;
    for (const k of Object.keys(geo.attributes)) if (!['position', 'normal', 'uv'].includes(k)) geo.deleteAttribute(k);
    geo.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1)));
    let l = this.parts.get(m); if (!l) this.parts.set(m, (l = [])); l.push(geo); return this;
  }
  box(w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) { return this.add(new RoundedBoxGeometry(w, h, d, 1, Math.min(w, h, d) * 0.12), m, x, y, z, rx, ry, rz); }
  cyl(r1: number, r2: number, h: number, m: THREE.Material, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, seg = 12) { return this.add(new THREE.CylinderGeometry(r1, r2, h, seg), m, x, y, z, rx, ry, rz); }
  sph(r: number, m: THREE.Material, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1) { const g = new THREE.SphereGeometry(r, 14, 10); g.scale(sx, sy, sz); return this.add(g, m, x, y, z); }
  tor(R: number, r: number, m: THREE.Material, x: number, y: number, z: number, rx = 0, ry = 0, arc = Math.PI * 2) { return this.add(new THREE.TorusGeometry(R, r, 6, 18, arc), m, x, y, z, rx, ry); }
  build(): THREE.Group {
    const g = new THREE.Group();
    for (const [m, list] of this.parts) { const geo = mergeGeometries(list, false); if (!geo) continue; const mesh = new THREE.Mesh(geo, m); mesh.castShadow = true; mesh.receiveShadow = true; g.add(mesh); }
    return g;
  }
}

export interface PropOut { obj: THREE.Object3D; hx: number; hz: number; blocks: boolean }
type Maker = (m: PropMats, r: () => number) => PropOut;

/** Every prop: origin at floor centre, faces +Z. hx/hz = collider half extents. */
export const PROPS: Record<string, Maker> = {
  bed: (m, r) => {
    const b = new PB();
    for (const z of [-0.95, 0.95]) for (const x of [-0.42, 0.42]) b.cyl(0.025, 0.025, 0.55, m.metalWhite, x, 0.27, z);
    b.box(0.9, 0.05, 2.0, m.metalWhite, 0, 0.5, 0);
    b.box(0.86, 0.16, 1.92, m.mattress, 0, 0.6, 0);
    b.box(0.88, 0.04, 1.4, m.sheet, 0, 0.69, 0.25, r() * 0.1, 0, (r() - 0.5) * 0.1);
    b.box(0.55, 0.12, 0.35, m.sheet, 0, 0.74, -0.75, 0.2);
    for (const z of [-1, 1]) { b.cyl(0.03, 0.03, 0.9 + (z < 0 ? 0.25 : 0), m.metalWhite, -0.44, 0.48 + (z < 0 ? 0.12 : 0), z * 0.98); b.cyl(0.03, 0.03, 0.9 + (z < 0 ? 0.25 : 0), m.metalWhite, 0.44, 0.48 + (z < 0 ? 0.12 : 0), z * 0.98); b.cyl(0.025, 0.025, 0.88, m.metalWhite, 0, 0.88 + (z < 0 ? 0.24 : 0), z * 0.98, 0, 0, Math.PI / 2); for (let i = -2; i <= 2; i++) b.cyl(0.012, 0.012, 0.35, m.metalWhite, i * 0.17, 0.72 + (z < 0 ? 0.12 : 0), z * 0.98); }
    // leather restraint straps — the sanatorium was not what it seemed
    b.box(0.95, 0.03, 0.08, m.black, 0, 0.7, 0.3); b.box(0.95, 0.03, 0.08, m.black, 0, 0.7, -0.3);
    return { obj: b.build(), hx: 0.5, hz: 1.05, blocks: true };
  },
  nightstand: (m) => { const b = new PB(); b.box(0.45, 0.6, 0.4, m.metalWhite, 0, 0.3, 0); b.box(0.4, 0.2, 0.02, m.metalWhite, 0, 0.42, 0.21); b.cyl(0.02, 0.02, 0.05, m.chrome, 0, 0.42, 0.23, Math.PI / 2); b.cyl(0.03, 0.035, 0.12, m.glass, 0.1, 0.66, 0); return { obj: b.build(), hx: 0.25, hz: 0.22, blocks: true }; },
  iv: (m) => { const b = new PB(); for (let i = 0; i < 4; i++) b.cyl(0.015, 0.015, 0.35, m.chrome, Math.cos(i * 1.57) * 0.15, 0.05, Math.sin(i * 1.57) * 0.15, 0, -i * 1.57, Math.PI / 2 - 0.15); b.cyl(0.015, 0.015, 1.8, m.chrome, 0, 0.95, 0); b.cyl(0.012, 0.012, 0.4, m.chrome, 0, 1.82, 0, 0, 0, Math.PI / 2); b.box(0.12, 0.2, 0.04, m.glass, 0.15, 1.65, 0); b.cyl(0.004, 0.004, 1.2, m.glass, 0.15, 1.0, 0); return { obj: b.build(), hx: 0.15, hz: 0.15, blocks: true }; },
  wheelchair: (m) => {
    const b = new PB();
    for (const s of [-1, 1]) { b.tor(0.3, 0.02, m.black, s * 0.3, 0.32, -0.05, 0, Math.PI / 2); b.tor(0.27, 0.01, m.chrome, s * 0.33, 0.32, -0.05, 0, Math.PI / 2); b.tor(0.07, 0.02, m.black, s * 0.22, 0.07, 0.38, 0, Math.PI / 2); b.cyl(0.015, 0.015, 0.6, m.chrome, s * 0.25, 0.75, -0.2, -0.1); b.cyl(0.015, 0.015, 0.45, m.chrome, s * 0.25, 0.6, 0.1, Math.PI / 2); }
    b.box(0.5, 0.05, 0.45, m.mattress, 0, 0.5, 0.05); b.box(0.5, 0.45, 0.04, m.mattress, 0, 0.78, -0.22, -0.12);
    return { obj: b.build(), hx: 0.35, hz: 0.4, blocks: true };
  },
  gurney: (m) => { const b = new PB(); b.box(0.7, 0.06, 1.9, m.chrome, 0, 0.8, 0); b.box(0.66, 0.08, 1.85, m.mattress, 0, 0.87, 0); for (const z of [-0.85, 0.85]) for (const x of [-0.3, 0.3]) { b.cyl(0.02, 0.02, 0.75, m.chrome, x, 0.42, z); b.sph(0.05, m.black, x, 0.05, z); } b.box(0.6, 0.03, 1.4, m.sheet, 0, 0.93, 0.15, 0.05); return { obj: b.build(), hx: 0.38, hz: 0.98, blocks: true }; },
  cabinet: (m) => { const b = new PB(); b.box(0.9, 1.9, 0.45, m.metalWhite, 0, 0.95, 0); for (const y of [0.6, 1.0, 1.4]) b.box(0.84, 0.02, 0.4, m.metalWhite, 0, y, 0); b.box(0.4, 1.0, 0.02, m.glass, -0.21, 1.35, 0.23); b.box(0.4, 1.0, 0.02, m.glass, 0.21, 1.35, 0.23); for (let i = 0; i < 6; i++) b.cyl(0.04, 0.04, 0.14, i % 2 ? m.glass : m.red, -0.3 + i * 0.12, 1.08, 0.05); b.box(0.84, 0.5, 0.02, m.metalWhite, 0, 0.3, 0.23); return { obj: b.build(), hx: 0.47, hz: 0.25, blocks: true }; },
  table: (m) => { const b = new PB(); b.box(1.6, 0.05, 0.8, m.wood, 0, 0.76, 0); for (const x of [-0.72, 0.72]) for (const z of [-0.32, 0.32]) b.cyl(0.025, 0.025, 0.74, m.metalGreen, x, 0.37, z); b.box(0.35, 0.02, 0.25, m.metalWhite, 0.4, 0.8, 0.1); b.cyl(0.08, 0.06, 0.05, m.ceramic, -0.3, 0.8, -0.1); return { obj: b.build(), hx: 0.82, hz: 0.42, blocks: true }; },
  stool: (m, r) => { const b = new PB(); const tip = r() < 0.25; b.cyl(0.18, 0.18, 0.04, m.wood, 0, 0.46, 0); for (let i = 0; i < 4; i++) b.cyl(0.015, 0.02, 0.46, m.metalGreen, Math.cos(i * 1.57 + 0.78) * 0.13, 0.23, Math.sin(i * 1.57 + 0.78) * 0.13); const o = b.build(); if (tip) { o.rotation.z = Math.PI / 2; o.position.y = 0.2; } return { obj: o, hx: 0.2, hz: 0.2, blocks: false }; },
  chair: (m) => { const b = new PB(); b.box(0.45, 0.04, 0.45, m.wood, 0, 0.46, 0); b.box(0.45, 0.45, 0.04, m.wood, 0, 0.72, -0.21); for (const x of [-0.2, 0.2]) for (const z of [-0.2, 0.2]) b.cyl(0.018, 0.018, 0.46, m.metalGreen, x, 0.23, z); return { obj: b.build(), hx: 0.24, hz: 0.24, blocks: false }; },
  counter: (m) => { const b = new PB(); b.box(2.6, 1.0, 0.7, m.metalWhite, 0, 0.5, 0); b.box(2.7, 0.05, 0.8, m.chrome, 0, 1.02, 0); for (let i = 0; i < 4; i++) b.cyl(0.18, 0.15, 0.2, m.chrome, -0.9 + i * 0.6, 1.14, 0); b.box(2.7, 0.04, 0.3, m.chrome, 0, 0.9, 0.5); return { obj: b.build(), hx: 1.35, hz: 0.45, blocks: true }; },
  desk: (m) => { const b = new PB(); b.box(1.6, 0.06, 0.8, m.wood, 0, 0.76, 0); b.box(0.5, 0.72, 0.75, m.wood, -0.52, 0.37, 0); b.box(0.5, 0.72, 0.75, m.wood, 0.52, 0.37, 0); for (const y of [0.2, 0.45, 0.66]) { b.box(0.44, 0.18, 0.02, m.wood, -0.52, y, 0.38); b.cyl(0.015, 0.015, 0.08, m.chrome, -0.52, y, 0.4, 0, 0, Math.PI / 2); } b.cyl(0.08, 0.1, 0.3, m.metalGreen, 0.55, 0.95, -0.2); b.sph(0.12, m.metalGreen, 0.55, 1.12, -0.12, 1, 0.6, 1); b.box(0.3, 0.02, 0.22, m.paper, 0, 0.8, 0.1, 0, 0.2); b.box(0.22, 0.14, 0.18, m.black, -0.5, 0.86, -0.15); return { obj: b.build(), hx: 0.82, hz: 0.42, blocks: true }; },
  bookshelf: (m, r) => { const b = new PB(); b.box(1.2, 2.1, 0.35, m.wood, 0, 1.05, 0); for (let s = 0; s < 5; s++) { const y = 0.25 + s * 0.42; b.box(1.12, 0.02, 0.32, m.wood, 0, y - 0.12, 0.01); let x = -0.52; while (x < 0.5) { const w = 0.04 + r() * 0.05, h = 0.22 + r() * 0.1; b.box(w, h, 0.22, r() < 0.5 ? m.red : r() < 0.5 ? m.metalGreen : m.paper, x + w / 2, y - 0.1 + h / 2, 0.04, 0, 0, r() < 0.1 ? 0.3 : 0); x += w + 0.005; } } return { obj: b.build(), hx: 0.6, hz: 0.2, blocks: true }; },
  bench: (m) => { const b = new PB(); for (let i = 0; i < 3; i++) b.box(1.6, 0.04, 0.12, m.wood, 0, 0.45, -0.15 + i * 0.15); for (let i = 0; i < 2; i++) b.box(1.6, 0.1, 0.03, m.wood, 0, 0.65 + i * 0.16, -0.24); for (const x of [-0.7, 0.7]) b.box(0.05, 0.45, 0.45, m.metalGreen, x, 0.22, 0); return { obj: b.build(), hx: 0.82, hz: 0.25, blocks: true }; },
  radiator: (m) => { const b = new PB(); for (let i = 0; i < 12; i++) b.box(0.07, 0.6, 0.12, m.metalWhite, -0.45 + i * 0.082, 0.45, 0); b.cyl(0.02, 0.02, 1.0, m.rust, 0, 0.2, 0, 0, 0, Math.PI / 2); return { obj: b.build(), hx: 0.5, hz: 0.08, blocks: false }; },
  shower: (m) => { const b = new PB(); b.cyl(0.025, 0.025, 2.2, m.rust, 0, 1.1, -0.05); b.cyl(0.02, 0.02, 0.35, m.rust, 0, 2.15, 0.12, Math.PI / 2); b.cyl(0.1, 0.05, 0.05, m.chrome, 0, 2.08, 0.3); b.sph(0.05, m.chrome, 0.1, 1.2, 0); b.box(0.05, 2.0, 1.0, m.ceramic, 0.75, 1.0, 0.45); return { obj: b.build(), hx: 0.1, hz: 0.1, blocks: false }; },
  sink: (m) => { const b = new PB(); b.box(0.6, 0.18, 0.45, m.ceramic, 0, 0.85, 0); b.cyl(0.04, 0.05, 0.8, m.ceramic, 0, 0.4, -0.05); b.cyl(0.015, 0.015, 0.2, m.chrome, 0, 1.0, -0.15, 0.6); b.box(0.5, 0.6, 0.02, m.glass, 0, 1.5, -0.2); return { obj: b.build(), hx: 0.3, hz: 0.25, blocks: true }; },
  boiler: (m) => { const b = new PB(); b.cyl(0.9, 0.9, 2.6, m.rust, 0, 1.3, 0, 0, 0, 0, 20); b.cyl(0.95, 0.95, 0.12, m.metalGreen, 0, 0.3, 0, 0, 0, 0, 20); b.cyl(0.95, 0.95, 0.12, m.metalGreen, 0, 2.3, 0, 0, 0, 0, 20); b.cyl(0.18, 0.18, 1.2, m.rust, 0, 3.0, 0); for (let i = 0; i < 3; i++) b.cyl(0.12, 0.12, 0.08, m.chrome, Math.cos(i) * 0.95, 1.4 + i * 0.25, Math.sin(i) * 0.95, Math.PI / 2, -i); b.box(0.6, 0.5, 0.05, m.black, 0, 0.9, 0.92); return { obj: b.build(), hx: 0.95, hz: 0.95, blocks: true }; },
  crates: (m, r) => { const b = new PB(); for (let i = 0; i < 3; i++) { const s = 0.5 + r() * 0.3; b.box(s, s, s, m.wood, (i - 1) * 0.55, s / 2 + (i === 1 ? 0 : 0), r() * 0.2, 0, r() * 0.5); } b.box(0.5, 0.5, 0.5, m.wood, 0, 0.95, 0, 0, 0.3); return { obj: b.build(), hx: 0.85, hz: 0.4, blocks: true }; },
  barrel: (m) => { const b = new PB(); b.cyl(0.3, 0.3, 0.9, m.rust, 0, 0.45, 0, 0, 0, 0, 16); b.tor(0.3, 0.02, m.metalGreen, 0, 0.2, 0, Math.PI / 2); b.tor(0.3, 0.02, m.metalGreen, 0, 0.7, 0, Math.PI / 2); return { obj: b.build(), hx: 0.3, hz: 0.3, blocks: true }; },
  safe: (m) => { const b = new PB(); b.box(0.7, 0.9, 0.6, m.metalGreen, 0, 0.45, 0); b.cyl(0.08, 0.08, 0.04, m.chrome, 0.1, 0.55, 0.31, Math.PI / 2); b.box(0.04, 0.2, 0.04, m.chrome, -0.2, 0.5, 0.31); return { obj: b.build(), hx: 0.36, hz: 0.31, blocks: true }; },
  reception: (m) => { const b = new PB(); b.box(3.0, 1.1, 0.6, m.wood, 0, 0.55, 0); b.box(3.1, 0.05, 0.75, m.wood, 0, 1.12, 0.05); b.box(0.35, 0.25, 0.25, m.black, -0.8, 1.27, -0.1); b.box(0.3, 0.02, 0.4, m.paper, 0.6, 1.16, 0.1, 0, 0.4); b.cyl(0.05, 0.05, 0.12, m.black, 1.1, 1.2, 0); return { obj: b.build(), hx: 1.55, hz: 0.4, blocks: true }; },
  plant: (m, r) => { const b = new PB(); b.cyl(0.22, 0.17, 0.4, m.ceramic, 0, 0.2, 0); for (let i = 0; i < 6; i++) b.cyl(0.008, 0.008, 0.6 + r() * 0.4, m.wood, (r() - 0.5) * 0.15, 0.6, (r() - 0.5) * 0.15, (r() - 0.5) * 0.9, 0, (r() - 0.5) * 0.9); return { obj: b.build(), hx: 0.22, hz: 0.22, blocks: true }; },
  pipes: (m) => { const b = new PB(); for (let i = 0; i < 3; i++) b.cyl(0.07 + i * 0.03, 0.07 + i * 0.03, 3.0, i === 1 ? m.metalGreen : m.rust, -0.6 + i * 0.4, 2.85 - i * 0.05, 0, Math.PI / 2); return { obj: b.build(), hx: 0, hz: 0, blocks: false }; },
};
