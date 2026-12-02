import * as THREE from 'three';
import { GeoBuilder } from '../engine/GeoBuilder';
import { mats } from '../engine/Materials';

export type PowerId = 'dome' | 'board' | 'wings' | 'magnet' | 'slow' | 'decoy' | 'rainbow' | 'spring';
export interface PowerDef { id: PowerId; name: string; duration: number; color: number; icon: string; desc: string }
export const POWERS: Record<PowerId, PowerDef> = {
  dome: { id: 'dome', name: 'Jelly Dome', duration: 12, color: 0x5ad8ff, icon: '🫧', desc: 'Absorbs one crash' },
  board: { id: 'board', name: 'Slimeboard', duration: 14, color: 0xff8a3d, icon: '🛹', desc: 'Hover over goo, survives one crash' },
  wings: { id: 'wings', name: 'Jelly Wings', duration: 7, color: 0xc89bff, icon: '🪽', desc: 'Glide above the traffic' },
  magnet: { id: 'magnet', name: 'Slime Magnet', duration: 10, color: 0xff3b5c, icon: '🧲', desc: 'Pulls in coins' },
  slow: { id: 'slow', name: 'Slowdown', duration: 6, color: 0xffd23a, icon: '⏱️', desc: 'Slows the world' },
  decoy: { id: 'decoy', name: 'Slime Twin', duration: 9, color: 0x7be35a, icon: '👯', desc: 'A twin distracts Turbo Pig' },
  rainbow: { id: 'rainbow', name: 'Rainbow Pulse', duration: 5, color: 0xff5fd2, icon: '🌈', desc: 'Smash through everything' },
  spring: { id: 'spring', name: 'Spring Jump', duration: 12, color: 0x3ad1a0, icon: '🌀', desc: 'Super high jumps' },
};
export const POWER_IDS = Object.keys(POWERS) as PowerId[];

/** Unique pickup model for each power-up (not one shape recoloured). */
export function buildPowerModel(id: PowerId): THREE.Group {
  const b = new GeoBuilder();
  const c = '#' + new THREE.Color(POWERS[id].color).getHexString();
  switch (id) {
    case 'dome': b.use('glass').sphere(0.55, '#bff0ff', 0, 0, 0, {}, 20, 14).use('body').sphere(0.22, '#7be35a', 0, -0.2, 0); break;
    case 'board': b.rbox(1.3, 0.12, 0.45, 0.06, c, 0, 0, 0, { rz: 0.3 }); for (const s of [-1, 1]) b.cyl(0.08, 0.08, 0.5, '#2a2d3a', s * 0.42 * Math.cos(0.3), -0.1 + s * 0.42 * Math.sin(0.3), 0, 10, { rx: Math.PI / 2 }); b.box(0.9, 0.02, 0.2, '#7be35a', 0, 0.07, 0, { rz: 0.3 }); break;
    case 'wings': for (const s of [-1, 1]) for (let i = 0; i < 3; i++) b.sphere(0.32 - i * 0.06, i ? '#ffffff' : c, s * (0.3 + i * 0.22), 0.1 + i * 0.1, 0, { sx: 1.4, sy: 0.5, sz: 0.25, rz: s * 0.5 }); b.sphere(0.18, '#ffd23a', 0, 0, 0); break;
    case 'magnet': b.torus(0.38, 0.13, c, 0, 0.1, 0, { rz: Math.PI }, Math.PI); for (const s of [-1, 1]) { b.cyl(0.13, 0.13, 0.35, c, s * 0.38, -0.08, 0, 14); b.cyl(0.135, 0.135, 0.14, '#e8e8f0', s * 0.38, -0.3, 0, 14); } break;
    case 'slow': b.cyl(0.42, 0.42, 0.18, c, 0, 0, 0, 24, { rx: Math.PI / 2 }); b.cyl(0.34, 0.34, 0.2, '#ffffff', 0, 0, 0.01, 24, { rx: Math.PI / 2 }); b.box(0.05, 0.25, 0.05, '#2a2d3a', 0, 0.1, 0.12); b.box(0.18, 0.05, 0.05, '#2a2d3a', 0.07, 0, 0.12); for (const s of [-1, 1]) b.sphere(0.1, '#e8382f', s * 0.25, 0.42, 0); b.cyl(0.06, 0.06, 0.15, '#c9ccd4', 0, 0.5, 0, 8); break;
    case 'decoy': for (const s of [-1, 1]) { b.sphere(0.3, s < 0 ? '#7be35a' : '#5ad8ff', s * 0.25, 0, 0, { sy: 1.1 }); b.sphere(0.07, '#ffffff', s * 0.25 - 0.08, 0.1, 0.26); b.sphere(0.07, '#ffffff', s * 0.25 + 0.08, 0.1, 0.26); } break;
    case 'rainbow': ['#ff4b4b', '#ff9a3d', '#ffd23a', '#57c98a', '#3a9bff', '#9b5cff'].forEach((col, i) => b.torus(0.55 - i * 0.07, 0.04, col, 0, -0.2, 0, {}, Math.PI)); b.sphere(0.15, '#ffffff', -0.5, -0.2, 0); b.sphere(0.15, '#ffffff', 0.5, -0.2, 0); break;
    case 'spring': for (let i = 0; i < 6; i++) b.torus(0.25, 0.05, c, 0, -0.35 + i * 0.13, 0, { rx: Math.PI / 2 + 0.15 }); b.cyl(0.32, 0.32, 0.08, '#e8382f', 0, 0.45, 0, 16); b.cyl(0.32, 0.32, 0.08, '#2a2d3a', 0, -0.45, 0, 16); break;
  }
  const g = new THREE.Group();
  const geos = b.build();
  const m = mats();
  for (const [layer, geo] of Object.entries(geos)) g.add(new THREE.Mesh(geo!, layer === 'glass' ? m.glass : m.gloss));
  // glowing halo ring so pickups read from far away
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.8, 0.05, 8, 32), new THREE.MeshBasicMaterial({ color: POWERS[id].color, transparent: true, opacity: 0.8 }));
  ring.name = 'halo'; g.add(ring);
  return g;
}
