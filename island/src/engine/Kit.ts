// Shared materials and procedural modelling helpers (logs, planks, thatch, ropes) for structures and landmarks.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { logTex, plankTex, thatchTex, stoneTex, rockTex, weatheredTex, barkTex } from './Textures';

let M: ReturnType<typeof makeMats> | null = null;
function makeMats() {
  const std = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0, ...o });
  return {
    log: std({ map: logTex(), color: 0xc8a07a }), plank: std({ map: plankTex(), color: 0xd8b08a }), weathered: std({ map: weatheredTex(), color: 0xc8beb0 }),
    bark: std({ map: barkTex(), color: 0xb09a80 }), thatch: std({ map: thatchTex(), color: 0xe6c88a, side: THREE.DoubleSide }), stone: std({ map: stoneTex(), color: 0xd0c8b8 }),
    rock: std({ map: rockTex(), color: 0xc8c0b0 }), rope: std({ color: 0xc9b07a }), iron: std({ color: 0x5b5f66, metalness: 0.7, roughness: 0.45 }),
    rust: std({ color: 0x8a4c2a, metalness: 0.3, roughness: 0.8 }), cloth: std({ color: 0xa8322c, side: THREE.DoubleSide }), bone: std({ color: 0xe8dcc0 }),
    fire: new THREE.MeshBasicMaterial({ color: 0xffa040, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }),
    glow: new THREE.MeshBasicMaterial({ color: 0x7fe8ff }), crystal: std({ color: 0x55d6ff, emissive: 0x1a6a9a, emissiveIntensity: 1.2, roughness: 0.2, metalness: 0.1 }),
    tin: std({ color: 0x9a8f80, metalness: 0.5, roughness: 0.7, side: THREE.DoubleSide }), clay: std({ color: 0xb8714a }), dark: std({ color: 0x1a1612 }),
    ghostOk: new THREE.MeshBasicMaterial({ color: 0x5cff8a, transparent: true, opacity: 0.38, depthWrite: false }),
    ghostBad: new THREE.MeshBasicMaterial({ color: 0xff4a3a, transparent: true, opacity: 0.38, depthWrite: false }),
  };
}
export const mats = () => (M ??= makeMats());
export type MatKey = keyof ReturnType<typeof makeMats>;

/** Collects primitives per material then merges into one mesh per material (few draw calls per model). */
export class Builder {
  parts = new Map<MatKey, THREE.BufferGeometry[]>();
  add(key: MatKey, g: THREE.BufferGeometry, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(1, 1, 1));
    const gg = g.index ? g.toNonIndexed() : g.clone(); gg.applyMatrix4(m);
    if (!gg.attributes.uv) gg.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(gg.attributes.position.count * 2), 2));
    for (const k of Object.keys(gg.attributes)) if (!['position', 'normal', 'uv'].includes(k)) gg.deleteAttribute(k);
    if (!this.parts.has(key)) this.parts.set(key, []); this.parts.get(key)!.push(gg); return this;
  }
  /** log between two points */
  log(a: THREE.Vector3, b: THREE.Vector3, r: number, key: MatKey = 'log', seg = 7) {
    const d = b.clone().sub(a); const L = d.length(); const g = new THREE.CylinderGeometry(r * 0.92, r, L, seg, 1);
    g.translate(0, L / 2, 0); const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    g.applyQuaternion(q); g.translate(a.x, a.y, a.z); return this.add(key, g);
  }
  stake(x: number, z: number, h: number, r: number, key: MatKey = 'log', lean = 0, ry = 0) {
    const g = new THREE.CylinderGeometry(r, r, h, 7); g.translate(0, h / 2, 0); const tip = new THREE.ConeGeometry(r, r * 3, 7); tip.translate(0, h + r * 1.5, 0);
    const mg = mergeGeometries([g.toNonIndexed(), tip.toNonIndexed()]);
    return this.add(key, mg, x, 0, z, lean, ry, 0);
  }
  box(key: MatKey, w: number, h: number, d: number, x: number, y: number, z: number, ry = 0, rx = 0, rz = 0) { return this.add(key, new THREE.BoxGeometry(w, h, d), x, y, z, rx, ry, rz); }
  build(castShadow = true): THREE.Group {
    const grp = new THREE.Group(); const mm = mats();
    for (const [k, list] of this.parts) { const g = mergeGeometries(list); g.computeVertexNormals(); const mesh = new THREE.Mesh(g, mm[k] as THREE.Material);
      mesh.castShadow = castShadow && k !== 'fire'; mesh.receiveShadow = true; mesh.userData.mat = k; grp.add(mesh); }
    return grp;
  }
}
/** jittered rock geometry */
export function rockGeo(seed: number, detail = 1) {
  const g = new THREE.DodecahedronGeometry(1, detail); const p = g.attributes.position as THREE.BufferAttribute; let s = seed;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const offs = new Map<string, number>();
  for (let i = 0; i < p.count; i++) { const k = `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`; if (!offs.has(k)) offs.set(k, 0.75 + rnd() * 0.45);
    const f = offs.get(k)!; p.setXYZ(i, p.getX(i) * f, p.getY(i) * f * 0.72, p.getZ(i) * f); }
  g.computeVertexNormals(); return g;
}
