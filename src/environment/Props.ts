import * as THREE from 'three';
import { GeoBuilder } from '../engine/GeoBuilder';
import { makeRng } from '../core/constants';

export type PropKind = 'lamp' | 'tree' | 'treeRound' | 'phone' | 'bench' | 'mailbox' | 'bin' | 'planter' | 'hydrant' | 'busStop' | 'signNoEntry' | 'trafficLight' | 'cafeTable' | 'bollard' | 'newsStand' | 'fountain';

/** Street furniture for Central Slime City. Origin at ground; "front" faces +Z (towards the road after placement). */
export function buildProp(kind: PropKind, seed = 1): Partial<Record<string, THREE.BufferGeometry>> {
  const r = makeRng(seed);
  const b = new GeoBuilder();
  switch (kind) {
    case 'lamp':
      b.cyl(0.32, 0.4, 0.5, '#d8332f', 0, 0.25, 0, 12); // red base like the reference
      b.cyl(0.11, 0.14, 4.2, '#efeae3', 0, 2.5, 0, 10);
      for (let i = 0; i < 3; i++) b.torus(0.15, 0.04, '#d8332f', 0, 1.0 + i * 1.3, 0, { rx: Math.PI / 2 });
      b.cyl(0.28, 0.18, 0.15, '#efeae3', 0, 4.65, 0, 12);
      b.use('emissive').cyl(0.32, 0.26, 0.55, '#fff2b8', 0, 5.0, 0, 12).use('body');
      b.cone(0.4, 0.35, '#efeae3', 0, 5.45, 0, 12);
      break;
    case 'tree': case 'treeRound': {
      b.cyl(0.18, 0.28, 2.6, '#7a4a2a', 0, 1.3, 0, 8);
      b.cyl(0.55, 0.55, 0.25, '#5b4636', 0, 0.12, 0, 12); // tree pit
      const greens = ['#5fd34a', '#7be35a', '#4cc23e', '#9be86a'];
      const n = kind === 'tree' ? 7 : 5;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        const rr = kind === 'tree' ? 0.7 : 0.5;
        b.blob(kind === 'tree' ? r.range(0.75, 1.0) : r.range(0.9, 1.1), r.pick(greens), Math.cos(a) * rr, 3.2 + r.range(-0.2, 0.5), Math.sin(a) * rr, {}, 1);
      }
      b.blob(1.05, r.pick(greens), 0, kind === 'tree' ? 4.1 : 3.9, 0, {}, 1);
      break;
    }
    case 'phone':
      b.rbox(1.0, 2.6, 1.0, 0.06, '#d8282c', 0, 1.3, 0);
      b.box(1.08, 0.3, 1.08, '#b81f23', 0, 2.65, 0);
      b.sphere(0.5, '#d8282c', 0, 2.8, 0, { sy: 0.35 });
      b.use('emissive').box(0.7, 0.18, 0.02, '#fff7e0', 0, 2.5, 0.52).use('body');
      b.use('glass');
      for (let row = 0; row < 3; row++) b.box(0.7, 0.5, 0.02, '#cfeeff', 0, 1.0 + row * 0.55, 0.51);
      break;
    case 'bench':
      for (let i = 0; i < 4; i++) b.box(1.9, 0.06, 0.12, '#c27a3a', 0, 0.48, -0.2 + i * 0.14);
      for (let i = 0; i < 3; i++) b.box(1.9, 0.12, 0.05, '#c27a3a', 0, 0.7 + i * 0.16, -0.32, { rx: -0.15 });
      b.use('metal'); b.box(0.08, 0.5, 0.6, '#3a3550', -0.85, 0.25, 0); b.box(0.08, 0.5, 0.6, '#3a3550', 0.85, 0.25, 0); b.use('body');
      break;
    case 'mailbox':
      b.box(0.5, 1.0, 0.45, '#2f6fe0', 0, 0.75, 0); b.cyl(0.25, 0.25, 0.45, '#2f6fe0', 0, 1.25, 0, 14, { rx: Math.PI / 2 });
      b.box(0.3, 0.04, 0.03, '#1a1a2a', 0, 1.0, 0.23); b.box(0.14, 0.25, 0.14, '#1b3f8f', 0, 0.12, 0);
      break;
    case 'bin':
      b.cyl(0.3, 0.26, 0.85, '#3fae5a', 0, 0.43, 0, 12); b.cyl(0.33, 0.33, 0.08, '#2a7a3d', 0, 0.88, 0, 12);
      b.sphere(0.2, '#a8e05f', 0.05, 0.92, 0.05, { sy: 0.5 });
      break;
    case 'planter': {
      b.rbox(1.6, 0.6, 0.8, 0.08, '#c56a4a', 0, 0.3, 0);
      b.box(1.5, 0.08, 0.7, '#5b4636', 0, 0.6, 0);
      const fl = ['#ff5f8f', '#ffd23d', '#ff7b3a', '#b36bff', '#ffffff'];
      for (let i = 0; i < 9; i++) { b.blob(0.18, '#5cc24a', -0.6 + (i % 5) * 0.3, 0.72, -0.15 + Math.floor(i / 5) * 0.3, {}, 0); b.sphere(0.1, r.pick(fl), -0.6 + (i % 5) * 0.3, 0.88, -0.15 + Math.floor(i / 5) * 0.3); }
      break;
    }
    case 'hydrant':
      b.cyl(0.18, 0.2, 0.7, '#e8382f', 0, 0.35, 0, 12); b.sphere(0.2, '#e8382f', 0, 0.72, 0, { sy: 0.7 });
      b.cyl(0.08, 0.08, 0.5, '#e8382f', 0, 0.5, 0, 8, { rz: Math.PI / 2 }); b.cyl(0.26, 0.26, 0.06, '#c22a23', 0, 0.06, 0, 12);
      break;
    case 'busStop':
      b.use('metal'); b.cyl(0.06, 0.06, 2.6, '#3a3550', -1.6, 1.3, -0.4, 8); b.cyl(0.06, 0.06, 2.6, '#3a3550', 1.6, 1.3, -0.4, 8);
      b.use('body'); b.rbox(3.6, 0.15, 1.4, 0.05, '#8e5cf0', 0, 2.65, 0); b.box(3.0, 0.08, 0.4, '#c27a3a', 0, 0.5, -0.4);
      b.use('sign').plane(1.4, 0.4, '#ffffff', 0, 2.95, 0.1).use('body'); b.box(1.5, 0.5, 0.08, '#ffd23d', 0, 2.95, 0.05);
      b.use('glass').box(3.2, 1.8, 0.04, '#cfeeff', 0, 1.5, -0.62).use('body');
      break;
    case 'signNoEntry':
      b.use('metal').cyl(0.05, 0.05, 2.4, '#c9ccd4', 0, 1.2, 0, 8).use('body');
      b.cyl(0.42, 0.42, 0.05, '#e8382f', 0, 2.3, 0, 20, { rx: Math.PI / 2 }); b.box(0.55, 0.12, 0.07, '#ffffff', 0, 2.3, 0.02);
      break;
    case 'trafficLight':
      b.use('metal').cyl(0.08, 0.1, 3.4, '#2a2d3a', 0, 1.7, 0, 8).use('body');
      b.rbox(0.45, 1.2, 0.35, 0.08, '#2a2d3a', 0, 3.6, 0);
      b.use('emissive'); b.sphere(0.13, '#ff4b3a', 0, 3.95, 0.16); b.sphere(0.13, '#5a3a20', 0, 3.6, 0.16); b.sphere(0.13, '#3a5a2a', 0, 3.25, 0.16); b.use('body');
      break;
    case 'cafeTable':
      b.cyl(0.5, 0.5, 0.05, '#ffffff', 0, 0.75, 0, 16); b.use('metal').cyl(0.04, 0.04, 0.75, '#3a3550', 0, 0.37, 0, 6).use('body');
      b.cyl(0.04, 0.04, 2.2, '#ffffff', 0, 1.1, 0, 6); b.cone(1.3, 0.55, r.pick(['#ff5f8f', '#2fc4c9', '#ffd23d']), 0, 2.35, 0, 12);
      for (const s of [-1, 1]) { b.cyl(0.22, 0.22, 0.05, '#ff9a3d', 0.75 * s, 0.45, 0, 12); b.box(0.4, 0.45, 0.05, '#ff9a3d', 0.95 * s, 0.7, 0, { ry: Math.PI / 2 }); }
      break;
    case 'bollard':
      b.cyl(0.13, 0.15, 0.9, '#ffd23d', 0, 0.45, 0, 10); b.sphere(0.13, '#ffd23d', 0, 0.9, 0); b.torus(0.14, 0.03, '#2a2d3a', 0, 0.65, 0, { rx: Math.PI / 2 });
      break;
    case 'newsStand':
      b.rbox(1.6, 2.2, 1.2, 0.08, '#2fb8c4', 0, 1.1, 0); b.box(1.8, 0.12, 1.4, '#ff7a3d', 0, 2.3, 0);
      for (let i = 0; i < 4; i++) b.box(0.32, 0.42, 0.03, ['#fff', '#ffd23d', '#ff5f8f', '#a8e05f'][i], -0.55 + i * 0.37, 1.3, 0.62, { rx: -0.2 });
      break;
    case 'fountain':
      b.cyl(1.6, 1.8, 0.6, '#d9cfc8', 0, 0.3, 0, 24); b.use('glass').cyl(1.45, 1.45, 0.05, '#7fd4ff', 0, 0.55, 0, 24).use('body');
      b.cyl(0.25, 0.35, 1.4, '#d9cfc8', 0, 1.0, 0, 12); b.cyl(0.8, 0.5, 0.25, '#d9cfc8', 0, 1.7, 0, 16);
      b.sphere(0.35, '#7be35a', 0, 2.05, 0); // slime statue on top
      b.sphere(0.06, '#ffffff', -0.12, 2.15, 0.3); b.sphere(0.06, '#ffffff', 0.12, 2.15, 0.3);
      break;
  }
  return b.build({ ao: 0.8 });
}

/** Road segment kit: asphalt, lane paint, curbs, sidewalks; variants add crosswalks, manholes & drains. */
export function buildRoad(len: number, variant: number, roadHalf: number, walkW: number, laneW: number) {
  const asphalt = new THREE.PlaneGeometry(roadHalf * 2, len, 1, 1); asphalt.rotateX(-Math.PI / 2); asphalt.translate(0, 0, -len / 2);
  const walk = new GeoBuilder();
  for (const s of [-1, 1]) walk.box(walkW, 0.24, len, '#ffffff', s * (roadHalf + walkW / 2), 0.12, -len / 2);
  const walkGeo = walk.build().body!;
  // fix uv scale for sidewalk tiles
  const paint = new GeoBuilder();
  for (const s of [-1, 1]) {
    paint.box(0.3, 0.3, len, '#cfc6c2', s * (roadHalf + 0.15), 0.12, -len / 2); // curb
    paint.box(0.12, 0.012, len, '#ffffff', s * (roadHalf - 0.25), 0.012, -len / 2); // edge line
  }
  for (const s of [-0.5, 0.5]) for (let z = 0; z < len; z += 6) paint.box(0.13, 0.012, 3, '#f4f1ea', s * laneW, 0.012, -z - 1.5);
  if (variant === 1) for (let i = 0; i < 9; i++) paint.box(0.6, 0.014, 3.4, '#f6f3ec', -roadHalf + 0.6 + i * ((roadHalf * 2 - 1.2) / 8), 0.013, -len * 0.5);
  if (variant === 1) paint.box(roadHalf * 2, 0.014, 0.25, '#f6f3ec', 0, 0.013, -len * 0.5 + 2.6); // stop line
  if (variant === 2) {
    paint.use('metal').cyl(0.45, 0.45, 0.03, '#4a4d5c', laneW, 0.015, -len * 0.3, 18).cyl(0.45, 0.45, 0.03, '#4a4d5c', -laneW * 0.4, 0.015, -len * 0.75, 18).use('body');
    for (const s of [-1, 1]) for (let i = 0; i < 5; i++) paint.box(0.06, 0.02, 0.6, '#2a2c38', s * (roadHalf - 0.6) + i * 0.1 - 0.2, 0.014, -len * 0.55);
  }
  if (variant === 0) paint.box(1.2, 0.014, 0.9, '#30334a', -laneW * 0.9, 0.013, -len * 0.62); // repaired patch
  const p = paint.build();
  return { asphalt, walk: walkGeo, paint: p.body!, paintMetal: p.metal };
}
