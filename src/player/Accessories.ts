import * as THREE from 'three';
import { GeoBuilder } from '../engine/GeoBuilder';
import { mats } from '../engine/Materials';

/** Cosmetic hats/face items. Built to sit on the slime's hat/face anchors without clipping the eyes. */
export function buildAccessory(id: string): THREE.Object3D | null {
  const b = new GeoBuilder();
  let anchor: 'hat' | 'face' = 'hat';
  switch (id) {
    case 'hat_cap':
      b.sphere(0.36, '#e8382f', 0, 0.02, 0, { sy: 0.55 }, 18, 10); b.box(0.5, 0.04, 0.36, '#e8382f', 0, -0.02, -0.38); // backwards brim
      b.sphere(0.05, '#ffffff', 0, 0.21, 0); break;
    case 'hat_shades':
      anchor = 'face';
      for (const s of [-1, 1]) b.rbox(0.3, 0.2, 0.05, 0.05, '#15151c', 0.2 * s, 0, 0.02, { ry: 0.25 * s });
      b.box(0.14, 0.04, 0.04, '#15151c', 0, 0.04, 0.03); b.box(0.75, 0.04, 0.04, '#15151c', 0, 0.08, -0.05);
      b.use('emissive').box(0.08, 0.03, 0.02, '#ffffff', 0.13, 0.05, 0.05).use('body'); break;
    case 'hat_party':
      b.cone(0.2, 0.55, '#8e5cf0', 0, 0.25, 0, 16); for (let i = 0; i < 4; i++) b.torus(0.17 - i * 0.04, 0.02, '#ffd23d', 0, 0.06 + i * 0.12, 0, { rx: Math.PI / 2 }); b.sphere(0.07, '#ff5f8f', 0, 0.55, 0); break;
    case 'hat_phones':
      b.torus(0.42, 0.04, '#2a2d3a', 0, -0.12, 0, { rz: 0 }, Math.PI); for (const s of [-1, 1]) b.rbox(0.14, 0.26, 0.22, 0.05, '#ff3b5c', 0.44 * s, -0.15, 0); break;
    case 'hat_bow':
      for (const s of [-1, 1]) b.sphere(0.16, '#ff5fa2', 0.17 * s, 0.05, 0, { sx: 1.3, sy: 0.9, sz: 0.5, rz: 0.4 * s }); b.sphere(0.07, '#ff2f7a', 0, 0.05, 0); break;
    case 'hat_crown':
      b.use('metal').cyl(0.24, 0.26, 0.18, '#ffc21a', 0, 0.06, 0, 20);
      for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; b.cone(0.06, 0.18, '#ffc21a', Math.cos(a) * 0.22, 0.24, Math.sin(a) * 0.22, 6); }
      b.use('body'); for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2 + 0.6; b.sphere(0.035, i % 2 ? '#e8382f' : '#3a9bff', Math.cos(a) * 0.255, 0.06, Math.sin(a) * 0.255); } break;
    default: return null;
  }
  const g = new THREE.Group();
  g.userData.anchor = anchor;
  const m = mats();
  for (const [layer, geo] of Object.entries(b.build())) g.add(new THREE.Mesh(geo!, layer === 'metal' ? m.metal : layer === 'emissive' ? m.emissive : m.gloss));
  return g;
}

/** Visual-only power-up attachments on the slime. */
export function buildBoard(): THREE.Object3D {
  const b = new GeoBuilder();
  b.rbox(0.8, 0.1, 1.6, 0.05, '#ff8a3d', 0, 0, 0); b.box(0.6, 0.02, 1.2, '#7be35a', 0, 0.06, 0);
  b.use('emissive'); for (const z of [-0.55, 0.55]) b.cyl(0.18, 0.12, 0.08, '#7fffd0', 0, -0.09, z, 14); b.use('body');
  const g = new THREE.Group(); const geos = b.build(); const m = mats();
  g.add(new THREE.Mesh(geos.body!, m.gloss), new THREE.Mesh(geos.emissive!, m.emissive));
  return g;
}
export function buildWings(): THREE.Object3D {
  const g = new THREE.Group();
  const mat = new THREE.MeshPhysicalMaterial({ color: 0xe6d4ff, transparent: true, opacity: 0.85, roughness: 0.1, clearcoat: 1, emissive: 0x8a5cff, emissiveIntensity: 0.3 });
  for (const s of [-1, 1]) {
    const w = new THREE.Group(); w.name = s < 0 ? 'wingL' : 'wingR';
    for (let i = 0; i < 3; i++) { const f = new THREE.Mesh(new THREE.SphereGeometry(0.32 - i * 0.05, 12, 8), mat); f.scale.set(1.5, 0.35, 0.12); f.position.set(s * (0.3 + i * 0.22), 0.1 - i * 0.08, 0); f.rotation.z = s * (0.3 + i * 0.15); w.add(f); }
    w.position.set(s * 0.35, 0.75, -0.3); g.add(w);
  }
  return g;
}
export function buildDome(): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.SphereGeometry(1.15, 32, 20), new THREE.MeshPhysicalMaterial({ color: 0x9fe8ff, transparent: true, opacity: 0.28, roughness: 0, clearcoat: 1, iridescence: 1, iridescenceIOR: 1.6, emissive: 0x2a8aff, emissiveIntensity: 0.25, depthWrite: false }));
  m.position.y = 0.65; return m;
}
