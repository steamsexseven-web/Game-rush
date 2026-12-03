// Chunked instanced vegetation + gatherable resource nodes, with wind sway, distance culling, felling and regrowth.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { HeightField, HALF, WORLD_SIZE, zoneAt, Zone, LANDMARKS, riverQuery } from './IslandData';
import { mulberry32, fbm, range } from '../core/rng';
import { frondTex, broadLeafTex, fernTex, grassTex, flowerTex, canopyTex, barkTex, rockTex } from '../engine/Textures';
import { rockGeo } from '../engine/Kit';
import { SpatialHash, Body } from '../core/SpatialHash';

export type NodeType = 'palm' | 'jungle' | 'giant' | 'bamboo' | 'rock' | 'boulder' | 'ore' | 'sulfur' | 'crystal' | 'bush' | 'fiber' | 'orchid' | 'clay' | 'fern' | 'leafy' | 'flower' | 'grass';
export interface ResNode extends Body { id: number; type: NodeType; hp: number; maxHp: number; alive: boolean; regrowAt: number; chunk: number; slot: number; scale: number; rot: number; y: number; harvestable: boolean }

export const CHUNK = 128; const NC = Math.ceil(WORLD_SIZE / CHUNK);
interface PartDef { geo: THREE.BufferGeometry; mat: THREE.Material; shadow: boolean; far: number }
export const NODE_INFO: Record<string, { hp: number; drops: Record<string, number>; tool: 'wood' | 'stone' | 'ore' | 'hand'; regrow: number; collide: number; name: string }> = {
  palm: { hp: 60, drops: { wood: 5, leaves: 4, coconut: 1 }, tool: 'wood', regrow: 600, collide: 0.35, name: 'Пальма' },
  jungle: { hp: 110, drops: { wood: 9, hardwood: 1, fiber: 1 }, tool: 'wood', regrow: 900, collide: 0.6, name: 'Дерево джунглей' },
  giant: { hp: 260, drops: { wood: 14, hardwood: 6 }, tool: 'wood', regrow: 1500, collide: 1.3, name: 'Древний гигант' },
  bamboo: { hp: 30, drops: { bamboo: 5, leaves: 1 }, tool: 'wood', regrow: 400, collide: 0.5, name: 'Бамбук' },
  rock: { hp: 50, drops: { stone: 5, flint: 2 }, tool: 'stone', regrow: 700, collide: 0.8, name: 'Камень' },
  boulder: { hp: 140, drops: { stone: 14, flint: 3, clay: 0 }, tool: 'stone', regrow: 1200, collide: 2.0, name: 'Валун' },
  ore: { hp: 120, drops: { iron_ore: 4, stone: 3 }, tool: 'ore', regrow: 1400, collide: 1.1, name: 'Железная жила' },
  sulfur: { hp: 90, drops: { sulfur: 3, stone: 2 }, tool: 'ore', regrow: 1400, collide: 0.9, name: 'Серный выход' },
  crystal: { hp: 100, drops: { crystal: 1, stone: 2 }, tool: 'ore', regrow: 2400, collide: 0.8, name: 'Лазурный кристалл' },
  bush: { hp: 1, drops: { berries: 3, fiber: 1 }, tool: 'hand', regrow: 300, collide: 0, name: 'Ягодный куст' },
  fiber: { hp: 1, drops: { fiber: 3 }, tool: 'hand', regrow: 240, collide: 0, name: 'Волокнистая трава' },
  orchid: { hp: 1, drops: { orchid: 1 }, tool: 'hand', regrow: 900, collide: 0, name: 'Кровавая орхидея' },
  clay: { hp: 1, drops: { clay: 3 }, tool: 'hand', regrow: 500, collide: 0, name: 'Глиняный берег' },
};

function windPatch(mat: THREE.Material, amp: number, uniforms: { uTime: { value: number }; uWind: { value: number } }) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = uniforms.uTime; sh.uniforms.uWind = uniforms.uWind;
    sh.vertexShader = 'uniform float uTime; uniform float uWind;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef USE_INSTANCING
        vec2 ip = instanceMatrix[3].xz;
      #else
        vec2 ip = vec2(0.0);
      #endif
      float hk = max(0.0, position.y) * ${amp.toFixed(3)};
      float ph = uTime * (1.3 + uWind) + ip.x * 0.11 + ip.y * 0.07;
      transformed.x += sin(ph) * hk * (0.25 + uWind) + sin(ph * 2.7 + position.x) * hk * 0.15 * uWind;
      transformed.z += cos(ph * 0.8) * hk * (0.18 + uWind * 0.8);`);
  };
  mat.customProgramCacheKey = () => 'wind' + amp;
}
const cards = (w: number, h: number, n: number, tilt = 0, y0 = 0) => {
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < n; i++) { const g = new THREE.PlaneGeometry(w, h, 1, 2); g.translate(0, h / 2 + y0, 0); g.rotateX(tilt); g.rotateY((i / n) * Math.PI); parts.push(g); }
  return mergeGeometries(parts);
};

export class Vegetation {
  nodes: ResNode[] = []; hash = new SpatialHash<ResNode>(10); group = new THREE.Group();
  private meshes = new Map<string, THREE.InstancedMesh>(); // key type|chunk|part
  private parts: Record<string, PartDef[]> = {} as any; private chunkCenters: THREE.Vector3[] = [];
  uniforms = { uTime: { value: 0 }, uWind: { value: 0.3 } }; private dummy = new THREE.Object3D(); private felling: { mesh: THREE.Group; t: number; axis: THREE.Vector3 }[] = [];
  viewDist = 420; detailDist = 150; grassDist = 70; density = 1;
  constructor(private hf: HeightField, private scene: THREE.Scene, quality: { density: number; shadows: boolean; view: number }) {
    this.density = quality.density; this.viewDist = quality.view; this.buildParts(quality.shadows); this.scatter(); this.createMeshes(); scene.add(this.group);
  }
  private std(o: THREE.MeshStandardMaterialParameters, wind = 0) { const m = new THREE.MeshStandardMaterial({ roughness: 0.85, ...o }); if (wind) windPatch(m, wind, this.uniforms); return m; }
  private buildParts(shadows: boolean) {
    const leafOpts = (map: THREE.Texture, color = 0xffffff) => ({ map, alphaTest: 0.45, side: THREE.DoubleSide, color });
    const bark = barkTex();
    // palm: curved trunk + coconuts / fronds
    const trunk = new THREE.CylinderGeometry(0.17, 0.3, 11, 7, 10); trunk.translate(0, 5.5, 0);
    const tp = trunk.attributes.position as THREE.BufferAttribute; for (let i = 0; i < tp.count; i++) { const y = tp.getY(i); tp.setX(i, tp.getX(i) + (y / 11) ** 2 * 1.6); }
    trunk.computeVertexNormals();
    const nuts: THREE.BufferGeometry[] = [trunk.toNonIndexed()]; for (let i = 0; i < 4; i++) { const s = new THREE.SphereGeometry(0.19, 6, 5); s.translate(1.6 + Math.cos(i * 1.6) * 0.3, 10.6, Math.sin(i * 1.6) * 0.3); nuts.push(s.toNonIndexed()); }
    const fr: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 11; i++) { const g = new THREE.PlaneGeometry(1.5, 5.2, 1, 6); const p = g.attributes.position as THREE.BufferAttribute;
      for (let k = 0; k < p.count; k++) { const y = p.getY(k) + 2.6; p.setXYZ(k, p.getX(k), y * 0.42 - (y / 5.2) ** 2 * 2.2, y); }
      g.rotateY((i / 11) * Math.PI * 2 + (i % 2) * 0.2); g.translate(1.6, 11, 0); fr.push(g); }
    this.parts.palm = [{ geo: mergeGeometries(nuts), mat: this.std({ map: bark, color: 0xb7a58c }, 0.006), shadow: shadows, far: 1 }, { geo: mergeGeometries(fr), mat: this.std(leafOpts(frondTex()), 0.03), shadow: shadows, far: 1 }];
    // jungle broadleaf tree with buttress
    const jt = new THREE.CylinderGeometry(0.35, 0.75, 14, 8, 6); jt.translate(0, 7, 0);
    const jp = jt.attributes.position as THREE.BufferAttribute; for (let i = 0; i < jp.count; i++) { const y = jp.getY(i); if (y < 2) { const a = Math.atan2(jp.getZ(i), jp.getX(i)); const f = 1 + (2 - y) * 0.45 * Math.max(0, Math.cos(a * 4)); jp.setX(i, jp.getX(i) * f); jp.setZ(i, jp.getZ(i) * f); } }
    jt.computeVertexNormals(); const branches: THREE.BufferGeometry[] = [jt.toNonIndexed()];
    const cl: THREE.BufferGeometry[] = []; const rr = mulberry32(9);
    for (let i = 0; i < 9; i++) { const a = rr() * 6.28, d = 1 + rr() * 3.6, y = 11 + rr() * 5; const c = cards(4.2 + rr() * 2, 3.6, 3, 0, -1.8); c.translate(Math.cos(a) * d, y, Math.sin(a) * d); cl.push(c);
      const b = new THREE.CylinderGeometry(0.08, 0.16, d + 0.5, 5); b.rotateZ(Math.PI / 2); b.translate(d / 2, 0, 0); b.rotateY(-a); b.translate(0, y - 0.6, 0); branches.push(b.toNonIndexed()); }
    const flat = new THREE.PlaneGeometry(9, 9); flat.rotateX(-Math.PI / 2); flat.translate(0, 15.5, 0); cl.push(flat);
    this.parts.jungle = [{ geo: mergeGeometries(branches), mat: this.std({ map: bark, color: 0x9c8a74 }), shadow: shadows, far: 1 }, { geo: mergeGeometries(cl.map((g) => g.index ? g.toNonIndexed() : g)), mat: this.std(leafOpts(canopyTex()), 0.012), shadow: shadows, far: 1 }];
    this.parts.giant = this.parts.jungle; // scaled up at placement
    // bamboo clump
    const bb: THREE.BufferGeometry[] = []; const bl: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 9; i++) { const a = rr() * 6.28, d = rr() * 0.9, h = 7 + rr() * 4; const c = new THREE.CylinderGeometry(0.07, 0.09, h, 6, 8); c.translate(0, h / 2, 0);
      const cp = c.attributes.position as THREE.BufferAttribute; for (let k = 0; k < cp.count; k++) cp.setX(k, cp.getX(k) + (cp.getY(k) / h) ** 2 * (0.5 + d)); c.translate(Math.cos(a) * d, 0, Math.sin(a) * d); bb.push(c.toNonIndexed());
      const l = cards(1.8, 2.4, 2, 0.3, 0); l.translate(Math.cos(a) * d + 0.6 + d, h - 1.6, Math.sin(a) * d); bl.push(l.index ? l.toNonIndexed() : l); }
    this.parts.bamboo = [{ geo: mergeGeometries(bb), mat: this.std({ color: 0x8faa4a, roughness: 0.6 }, 0.01), shadow: shadows, far: 1 }, { geo: mergeGeometries(bl), mat: this.std(leafOpts(grassTex(), 0xa6c86a), 0.04), shadow: false, far: 1 }];
    const rockMat = this.std({ map: rockTex(), color: 0xd2c8b6, flatShading: false });
    const rg = rockGeo(3); this.parts.rock = [{ geo: rg, mat: rockMat, shadow: shadows, far: 0.7 }];
    this.parts.boulder = [{ geo: rockGeo(7, 2), mat: rockMat, shadow: shadows, far: 1 }];
    this.parts.ore = [{ geo: rockGeo(11), mat: this.std({ map: rockTex(), color: 0xa8705a }), shadow: shadows, far: 0.6 }];
    this.parts.sulfur = [{ geo: rockGeo(13), mat: this.std({ map: rockTex(), color: 0xe0cf5a, emissive: 0x2a2400 }), shadow: shadows, far: 0.6 }];
    const cr = new THREE.OctahedronGeometry(0.6, 0); cr.scale(0.6, 1.8, 0.6); const crs = [0, 1, 2, 3].map((i) => { const g = cr.clone(); g.rotateZ((i - 1.5) * 0.35); g.translate((i - 1.5) * 0.35, 0.8, (i % 2) * 0.3); return g; });
    this.parts.crystal = [{ geo: mergeGeometries(crs), mat: this.std({ color: 0x5fdcff, emissive: 0x1880b0, emissiveIntensity: 1.4, roughness: 0.15 }), shadow: false, far: 0.6 }];
    const berries: THREE.BufferGeometry[] = []; for (let i = 0; i < 14; i++) { const s = new THREE.SphereGeometry(0.07, 5, 4); s.translate((rr() - 0.5) * 1.4, 0.5 + rr() * 0.7, (rr() - 0.5) * 1.4); berries.push(s.toNonIndexed()); }
    this.parts.bush = [{ geo: cards(2, 1.6, 3), mat: this.std(leafOpts(broadLeafTex(), 0x88b070), 0.05), shadow: false, far: 0.45 }, { geo: mergeGeometries(berries), mat: this.std({ color: 0xc0203a, roughness: 0.4 }), shadow: false, far: 0.3 }];
    this.parts.fiber = [{ geo: cards(1.4, 1.8, 3), mat: this.std(leafOpts(grassTex(), 0xd8d080), 0.08), shadow: false, far: 0.35 }];
    this.parts.orchid = [{ geo: cards(0.9, 0.9, 2), mat: this.std({ ...leafOpts(flowerTex(), 0xff6080), emissive: 0x300010 }, 0.1), shadow: false, far: 0.3 }];
    const cg = new THREE.CircleGeometry(1.6, 9); cg.rotateX(-Math.PI / 2); cg.translate(0, 0.05, 0);
    this.parts.clay = [{ geo: cg, mat: this.std({ color: 0xb06c45, roughness: 0.6 }), shadow: false, far: 0.3 }];
    this.parts.fern = [{ geo: cards(2.4, 1.5, 3, 0.5), mat: this.std(leafOpts(fernTex()), 0.08), shadow: false, far: 0.4 }];
    this.parts.leafy = [{ geo: cards(2.6, 2.4, 3), mat: this.std(leafOpts(broadLeafTex()), 0.05), shadow: false, far: 0.45 }];
    this.parts.flower = [{ geo: cards(1, 0.9, 2), mat: this.std(leafOpts(flowerTex()), 0.08), shadow: false, far: 0.3 }];
    this.parts.grass = [{ geo: cards(1.3, 0.8, 3), mat: this.std(leafOpts(grassTex(), 0xd8f0b0), 0.12), shadow: false, far: 0 }];
  }
  private place(type: NodeType, x: number, z: number, scale: number, r: () => number) {
    const y = this.hf.at(x, z); const info = NODE_INFO[type];
    const ci = Math.floor((x + HALF) / CHUNK), cj = Math.floor((z + HALF) / CHUNK);
    const n: ResNode = { id: this.nodes.length, type, x, z, y, r: (info?.collide ?? 0) * scale, kind: 'node', hp: (info?.hp ?? 1) * scale, maxHp: (info?.hp ?? 1) * scale, alive: true, regrowAt: 0,
      chunk: cj * NC + ci, slot: 0, scale, rot: r() * Math.PI * 2, harvestable: !!info };
    n.ref = n; this.nodes.push(n); if (info) this.hash.insert(n);
  }
  private scatter() {
    const r = mulberry32(1234); const D = this.density;
    const step = 6; // sample grid metres
    for (let z = -HALF + 3; z < HALF; z += step) for (let x = -HALF + 3; x < HALF; x += step) {
      const px = x + (r() - 0.5) * step, pz = z + (r() - 0.5) * step; const h = this.hf.at(px, pz); if (h < 0.6) continue;
      const s = this.hf.slope(px, pz); const zone = zoneAt(px, pz, h); const n = fbm(px / 90, pz / 90, 3, 99) * 0.5 + 0.5;
      const rq = riverQuery(px, pz); if (rq.d < rq.w + 1) continue;
      let lmClear = false; for (const lm of LANDMARKS) if (Math.hypot(px - lm.x, pz - lm.z) < lm.r * (lm.kind === 'tower' ? 0.8 : 0.75)) lmClear = true;
      const startClear = Math.hypot(px - 30, pz - 505) < 26;
      const roll = r();
      const add = (t: NodeType, sc: number) => this.place(t, px + (r() - 0.5) * 3, pz + (r() - 0.5) * 3, sc, r);
      if (s > 1.1) { if (roll < 0.05) add('boulder', range(r, 1.2, 2.6)); if (zone === Zone.Cliffs && roll > 0.97) add('ore', range(r, 0.9, 1.3)); continue; }
      if (lmClear || startClear) { if (r() < 0.6 * D) add('grass', range(r, 0.8, 1.3)); continue; }
      switch (zone) {
        case Zone.Beach:
          if (h > 1.4 && roll < 0.08) add('palm', range(r, 0.8, 1.15));
          else if (h > 2 && roll < 0.12) add('leafy', range(r, 0.6, 1));
          else if (roll < 0.15) add('rock', range(r, 0.4, 0.8));
          if (h > 2.5 && r() < 0.5 * D) add('grass', range(r, 0.7, 1.1));
          break;
        case Zone.Jungle: case Zone.River: case Zone.Hidden: {
          const dense = 0.55 + n * 0.45;
          if (roll < 0.17 * dense) add('jungle', range(r, 0.8, 1.35));
          else if (roll < 0.27 * dense) add('palm', range(r, 0.85, 1.25));
          else if (roll < 0.30 && n > 0.5) add('bamboo', range(r, 0.8, 1.2));
          else if (roll < 0.32) add('rock', range(r, 0.5, 1.1));
          else if (roll < 0.345) add('bush', range(r, 0.8, 1.2));
          else if (roll < 0.36) add('fiber', range(r, 0.8, 1.2));
          if (zone === Zone.River && rq.d < rq.w + 6 && r() < 0.06) add('clay', 1);
          if (zone === Zone.River && Math.hypot(px - 304, pz + 150) < 70 && r() < 0.05) add('orchid', 1);
          if (zone === Zone.Hidden && r() < 0.02) add('orchid', 1);
          for (let k = 0; k < 3; k++) { const q = r(); if (q < 0.35 * D) add('fern', range(r, 0.7, 1.5)); else if (q < 0.55 * D) add('leafy', range(r, 0.7, 1.4)); else if (q < 0.62 * D) add('flower', range(r, 0.7, 1.2)); }
          if (r() < 0.5 * D) add('grass', range(r, 0.8, 1.2));
          break; }
        case Zone.Plains:
          if (roll < 0.015) add('jungle', range(r, 1, 1.4)); else if (roll < 0.03) add('palm', 1); else if (roll < 0.05) add('rock', range(r, 0.5, 1));
          else if (roll < 0.08) add('fiber', 1); else if (roll < 0.095) add('bush', 1);
          for (let k = 0; k < 3; k++) if (r() < 0.8 * D) add('grass', range(r, 0.8, 1.4)); if (r() < 0.25 * D) add('flower', range(r, 0.6, 1));
          break;
        case Zone.Cliffs: case Zone.Caves:
          if (roll < 0.04) add('boulder', range(r, 1, 2.2)); else if (roll < 0.09) add('rock', range(r, 0.6, 1.2)); else if (roll < 0.105) add('ore', range(r, 0.9, 1.3));
          else if (roll < 0.11) add('sulfur', 1); else if (roll < 0.15 && h < 70) add('palm', 0.9); else if (roll < 0.2 && h < 60) add('jungle', 0.9);
          if (r() < 0.3 * D) add('grass', 0.9); if (r() < 0.2 * D && h < 60) add('fern', 1);
          break;
        case Zone.Ruins: case Zone.Village: case Zone.Danger:
          if (roll < 0.05) add('jungle', range(r, 0.9, 1.3)); else if (roll < 0.1) add('palm', 1); else if (roll < 0.13) add('rock', 0.8); else if (roll < 0.15) add('fiber', 1);
          if (r() < 0.5 * D) add('grass', 1); if (r() < 0.3 * D) add('fern', 1);
          break;
      }
    }
    // landmark-specific resources
    for (let i = 0; i < 18; i++) { const a = r() * 6.28, d = 6 + r() * 22; this.place(i % 3 === 0 ? 'crystal' : i % 3 === 1 ? 'ore' : 'sulfur', -170 + Math.cos(a) * d, -345 + Math.sin(a) * d * 0.6, 1, r); }
    for (let i = 0; i < 7; i++) { const a = r() * 6.28, d = 8 + r() * 28; this.place('giant', 60 + Math.cos(a) * d, 40 + Math.sin(a) * d, range(r, 1.6, 2.1), r); }
    for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.28; this.place(i % 2 ? 'bush' : 'fiber', 30 + Math.cos(a) * 30, 500 + Math.sin(a) * 14, 1, r); }
    this.place('rock', 46, 512, 0.7, r); this.place('rock', 14, 498, 0.6, r); this.place('rock', 52, 488, 0.8, r);
  }
  private createMeshes() {
    const counts = new Map<string, number>();
    for (const n of this.nodes) { const k = n.type + '|' + n.chunk; n.slot = counts.get(k) ?? 0; counts.set(k, n.slot + 1); }
    for (const [k, c] of counts) {
      const [type, chunkS] = k.split('|'); const chunk = +chunkS;
      this.parts[type].forEach((p, pi) => { const m = new THREE.InstancedMesh(p.geo, p.mat, c); m.castShadow = p.shadow; m.receiveShadow = true; m.userData = { type, chunk, far: p.far };
        m.frustumCulled = true; this.meshes.set(k + '|' + pi, m); this.group.add(m); });
    }
    for (const n of this.nodes) this.writeMatrix(n);
    for (const m of this.meshes.values()) { m.instanceMatrix.needsUpdate = true; m.computeBoundingSphere(); }
    for (let j = 0; j < NC; j++) for (let i = 0; i < NC; i++) this.chunkCenters.push(new THREE.Vector3(-HALF + (i + 0.5) * CHUNK, 0, -HALF + (j + 0.5) * CHUNK));
  }
  private writeMatrix(n: ResNode, extraScale = 1) {
    const d = this.dummy; const sc = n.alive ? n.scale * extraScale : 0.0001;
    const sink = n.type === 'rock' || n.type === 'boulder' || n.type === 'ore' ? n.scale * 0.25 : 0.05;
    d.position.set(n.x, n.y - sink, n.z); d.rotation.set(0, n.rot, 0); d.scale.setScalar(sc); d.updateMatrix();
    this.parts[n.type].forEach((_, pi) => { const m = this.meshes.get(n.type + '|' + n.chunk + '|' + pi); if (m) { m.setMatrixAt(n.slot, d.matrix); m.instanceMatrix.needsUpdate = true; } });
  }
  /** apply damage; returns true if destroyed */
  damage(n: ResNode, amount: number, from: THREE.Vector3, time: number): boolean {
    if (!n.alive) return false; n.hp -= amount;
    if (n.hp > 0) { this.writeMatrix(n, 0.97); setTimeout(() => this.writeMatrix(n), 90); return false; }
    n.alive = false; n.regrowAt = time + NODE_INFO[n.type].regrow * (0.8 + Math.random() * 0.4); this.writeMatrix(n); this.hash.remove(n);
    if (n.type === 'palm' || n.type === 'jungle' || n.type === 'giant' || n.type === 'bamboo') this.spawnFalling(n, from);
    return true;
  }
  harvest(n: ResNode, time: number) { n.alive = false; n.regrowAt = time + NODE_INFO[n.type].regrow; this.writeMatrix(n); this.hash.remove(n); }
  private spawnFalling(n: ResNode, from: THREE.Vector3) {
    const g = new THREE.Group(); this.parts[n.type].forEach((p) => { const m = new THREE.Mesh(p.geo, p.mat); m.castShadow = true; g.add(m); });
    g.position.set(n.x, n.y, n.z); g.rotation.y = n.rot; g.scale.setScalar(n.scale);
    const dir = new THREE.Vector3(n.x - from.x, 0, n.z - from.z).normalize(); const axis = new THREE.Vector3(dir.z, 0, -dir.x);
    this.scene.add(g); this.felling.push({ mesh: g, t: 0, axis });
  }
  /** restore nodes (regrowth) – respects a cap around the player's base so the island never becomes a desert */
  update(dt: number, time: number, cam: THREE.Vector3, blocked: (x: number, z: number) => boolean) {
    this.uniforms.uTime.value = time;
    for (let i = this.felling.length - 1; i >= 0; i--) { const f = this.felling[i]; f.t += dt; const a = Math.min(Math.PI / 2, f.t * f.t * 1.6);
      f.mesh.quaternion.setFromAxisAngle(f.axis, a); if (f.t > 2.4) { f.mesh.position.y -= dt * 2; } if (f.t > 3.4) { this.scene.remove(f.mesh); this.felling.splice(i, 1); } }
    // regrowth check (spread over frames)
    for (let k = 0; k < 40; k++) { const n = this.nodes[(this.regIdx = (this.regIdx + 1) % this.nodes.length)];
      if (!n.alive && n.regrowAt > 0 && time > n.regrowAt) { if (blocked(n.x, n.z) || Math.hypot(n.x - cam.x, n.z - cam.z) < 30) { n.regrowAt = time + 60; continue; }
        n.alive = true; n.hp = n.maxHp; this.writeMatrix(n); if (NODE_INFO[n.type]) this.hash.insert(n); } }
    // chunk visibility / LOD
    this.visT -= dt; if (this.visT > 0) return; this.visT = 0.4;
    for (const m of this.meshes.values()) { const c = this.chunkCenters[m.userData.chunk]; const d = Math.hypot(c.x - cam.x, c.z - cam.z) - CHUNK * 0.7;
      const far = m.userData.far as number; const lim = far === 0 ? this.grassDist : far < 0.5 ? this.detailDist * (far / 0.45) : far < 0.8 ? this.detailDist * 1.6 : this.viewDist;
      m.visible = d < lim; }
  }
  private regIdx = 0; private visT = 0;
  nearest(x: number, z: number, rad: number, filter?: (n: ResNode) => boolean) {
    let best: ResNode | null = null, bd = rad; for (const n of this.hash.query(x, z, rad)) { if (!n.alive || (filter && !filter(n))) continue; const d = Math.hypot(n.x - x, n.z - z) - n.r; if (d < bd) { bd = d; best = n; } } return best;
  }
  serialize() { const dead: [number, number][] = []; for (const n of this.nodes) if (!n.alive) dead.push([n.id, Math.round(n.regrowAt)]); return dead; }
  restore(dead: [number, number][]) { for (const [id, t] of dead) { const n = this.nodes[id]; if (!n || !n.alive) continue; n.alive = false; n.regrowAt = t; this.writeMatrix(n); this.hash.remove(n); } }
  clearArea(x: number, z: number, r: number) { for (const n of this.nodes) if (n.alive && (n.type === 'grass' || n.type === 'fern' || n.type === 'leafy' || n.type === 'flower') && Math.hypot(n.x - x, n.z - z) < r) { n.alive = false; n.regrowAt = 0; this.writeMatrix(n); } }
}
