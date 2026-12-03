// Procedural structure models (inspired by refs 4, 9, 10, 11: thatch huts, sharpened palisades, timber watchtowers, campfire tripod).
import * as THREE from 'three';
import { Builder } from '../engine/Kit';

export function structureModel(id: string): THREE.Group {
  const b = new Builder(); const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  switch (id) {
    case 'banner':
      b.log(V(0, 0, 0), V(0, 5, 0), 0.12); b.add('cloth', new THREE.PlaneGeometry(1.6, 1.1, 4, 1), 0.82, 4.3, 0);
      for (let i = 0; i < 6; i++) b.stake(Math.cos(i) * 0.9, Math.sin(i) * 0.9, 0.6, 0.06, 'log', 0.4, -i); b.add('bone', new THREE.SphereGeometry(0.16, 8, 6), 0, 5.1, 0); break;
    case 'campfire':
      for (let i = 0; i < 9; i++) b.add('rock', new THREE.DodecahedronGeometry(0.22), Math.cos(i * 0.7) * 0.7, 0.12, Math.sin(i * 0.7) * 0.7);
      for (let i = 0; i < 5; i++) b.log(V(Math.cos(i * 1.26) * 0.5, 0.05, Math.sin(i * 1.26) * 0.5), V(0, 0.45, 0), 0.06);
      for (const a of [0, 2.1, 4.2]) b.log(V(Math.cos(a) * 1.0, 0, Math.sin(a) * 1.0), V(0, 1.9, 0), 0.05);
      b.add('dark', new THREE.CylinderGeometry(0.22, 0.16, 0.26, 10), 0, 1.25, 0); break;
    case 'leanto':
      for (const x of [-1.4, 1.4]) { b.log(V(x, 0, -1.1), V(x, 2.3, -1.1), 0.08); b.log(V(x, 0, 1.1), V(x, 1.0, 1.1), 0.07); }
      b.log(V(-1.5, 2.3, -1.1), V(1.5, 2.3, -1.1), 0.07); b.add('thatch', new THREE.PlaneGeometry(3.4, 2.7), 0, 1.7, 0, -Math.PI / 2 + 0.55); break;
    case 'bed':
      b.box('log', 1.1, 0.25, 2.1, 0, 0.13, 0); b.add('thatch', new THREE.BoxGeometry(1, 0.15, 1.9), 0, 0.32, 0); b.box('cloth', 0.6, 0.1, 0.4, 0, 0.42, -0.75); break;
    case 'hut': {
      const n = 28; for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; if (Math.abs(a - Math.PI / 2) < 0.2) continue; b.log(V(Math.cos(a) * 2.3, 0, Math.sin(a) * 2.3), V(Math.cos(a) * 2.3, 1.9, Math.sin(a) * 2.3), 0.09); }
      b.add('thatch', new THREE.ConeGeometry(3.2, 2.8, 18, 3, true), 0, 3.25, 0); b.add('thatch', new THREE.ConeGeometry(2.7, 2.4, 18, 1, true), 0, 3.15, 0);
      for (const a of [0.3, 2.4, 4.4]) b.log(V(Math.cos(a) * 0.4, 4.2, Math.sin(a) * 0.4), V(Math.cos(a) * -0.2, 5.1, Math.sin(a) * -0.2), 0.05);
      b.box('plank', 0.4, 0.5, 0.5, 1.4, 0.25, -1.2); b.box('cloth', 1.2, 0.2, 2, -1, 0.2, 0); break; }
    case 'storage':
      b.box('plank', 1.3, 0.75, 0.8, 0, 0.4, 0); b.box('log', 1.36, 0.08, 0.86, 0, 0.8, 0); b.box('iron', 0.1, 0.2, 0.04, 0, 0.62, 0.42); break;
    case 'workbench': case 'workbench2': {
      for (const [x, z] of [[-0.95, -0.4], [0.95, -0.4], [-0.95, 0.4], [0.95, 0.4]]) b.log(V(x, 0, z), V(x, 0.9, z), 0.06);
      b.box('plank', 2.2, 0.12, 1, 0, 0.95, 0); b.box('rock', 0.3, 0.2, 0.3, -0.6, 1.1, 0.1); b.box('log', 0.6, 0.12, 0.12, 0.5, 1.07, -0.2, 0.4);
      if (id === 'workbench2') { b.box('plank', 2.2, 0.8, 0.08, 0, 1.4, -0.5); b.box('iron', 0.5, 0.3, 0.2, 0.6, 1.2, 0.2); b.box('rope', 0.2, 0.2, 0.2, -0.2, 1.1, 0.25); } break; }
    case 'workshop': case 'workshop2': {
      for (const [x, z] of [[-1.9, -1.4], [1.9, -1.4], [-1.9, 1.4], [1.9, 1.4]]) b.log(V(x, 0, z), V(x, 2.6, z), 0.12);
      b.add('thatch', new THREE.PlaneGeometry(4.6, 2.2), 0, 3, -0.75, -Math.PI / 2 + 0.75); b.add('thatch', new THREE.PlaneGeometry(4.6, 2.2), 0, 3, 0.75, -Math.PI / 2 - 0.75);
      b.box('weathered', 4, 2.6, 0.1, 0, 1.3, -1.45); b.box('plank', 2.6, 0.12, 1, 0, 0.95, 0.4); for (const x of [-1.1, 1.1]) b.log(V(x, 0, 0.4), V(x, 0.9, 0.4), 0.06);
      b.add('iron', new THREE.CylinderGeometry(0.35, 0.45, 0.6, 10), 1.3, 0.3, -0.8); b.add('dark', new THREE.TorusGeometry(0.5, 0.06, 6, 16), -1.3, 1.6, -1.35);
      if (id === 'workshop2') { b.add('iron', new THREE.CylinderGeometry(0.5, 0.5, 0.15, 14), -1.2, 1.1, 0.4, Math.PI / 2); b.box('rust', 0.8, 1.2, 0.6, 1.5, 0.6, 0.9); } break; }
    case 'smelter':
      b.add('clay', new THREE.CylinderGeometry(0.7, 1, 1.8, 10), 0, 0.9, 0); b.add('clay', new THREE.CylinderGeometry(0.25, 0.35, 1.2, 8), 0, 2.3, 0); b.box('dark', 0.5, 0.45, 0.2, 0, 0.5, 0.9);
      for (let i = 0; i < 8; i++) b.add('stone', new THREE.BoxGeometry(0.5, 0.3, 0.3), Math.cos(i * 0.8) * 0.9, 0.15, Math.sin(i * 0.8) * 0.9, 0, i * 0.8); break;
    case 'generator':
      b.box('iron', 1.6, 1, 1.2, 0, 0.7, 0); b.add('iron', new THREE.CylinderGeometry(0.15, 0.15, 1.4, 8), 0.5, 1.6, -0.3); b.add('rust', new THREE.TorusGeometry(0.4, 0.08, 6, 14), -0.85, 0.8, 0, 0, Math.PI / 2);
      b.box('stone', 1.9, 0.2, 1.5, 0, 0.1, 0); b.box('glow', 0.15, 0.15, 0.05, 0.4, 1.0, 0.61); break;
    case 'rack': for (const x of [-0.9, 0.9]) b.log(V(x, 0, 0), V(x, 1.7, 0), 0.05, 'log'); for (const y of [0.9, 1.3, 1.65]) b.log(V(-1, y, 0), V(1, y, 0), 0.03, 'log');
      b.add('thatch', new THREE.PlaneGeometry(1.8, 1.2), 0, 1.2, -0.2, -0.3); break;
    case 'collector': for (const a of [0, 2.1, 4.2]) b.log(V(Math.cos(a) * 0.7, 0, Math.sin(a) * 0.7), V(0, 1.7, 0), 0.04, 'log');
      b.add('thatch', new THREE.ConeGeometry(0.9, 0.5, 10, 1, true), 0, 1.5, 0, Math.PI); b.add('log', new THREE.CylinderGeometry(0.3, 0.3, 0.6, 10), 0, 0.3, 0); break;
    case 'planter': b.box('log', 2, 0.35, 2, 0, 0.17, 0); b.box('dark', 1.8, 0.1, 1.8, 0, 0.36, 0); break;
    case 'stakes': for (let i = 0; i < 5; i++) b.stake(-0.8 + i * 0.4, 0, 1.0, 0.06, 'log', 0.75, 0); b.log(V(-1, 0.3, 0), V(1, 0.3, 0), 0.07); break;
    case 'wall_wood': for (let i = 0; i < 7; i++) b.stake(-0.86 + i * 0.287, 0, 2.5 + (i % 2) * 0.2, 0.14); b.log(V(-1, 1.6, 0.16), V(1, 1.6, 0.16), 0.06, 'rope'); b.log(V(-1, 0.7, 0.16), V(1, 0.7, 0.16), 0.06, 'rope'); break;
    case 'wall_rein': for (let i = 0; i < 7; i++) { b.stake(-0.86 + i * 0.287, -0.12, 2.7, 0.15); b.stake(-0.86 + i * 0.287 + 0.14, 0.14, 2.3, 0.13); }
      for (const y of [0.6, 1.5, 2.2]) b.box('plank', 2.1, 0.18, 0.08, 0, y, 0.3); b.log(V(-0.9, 0, 0.6), V(-0.9, 1.8, 0.25), 0.08); b.log(V(0.9, 0, 0.6), V(0.9, 1.8, 0.25), 0.08); break;
    case 'wall_stone': b.box('stone', 2, 2.8, 0.7, 0, 1.4, 0); for (let i = 0; i < 3; i++) b.box('stone', 0.5, 0.4, 0.75, -0.7 + i * 0.7, 3.0, 0); break;
    case 'gate': b.log(V(-1, 0, 0), V(-1, 3.1, 0), 0.16); b.log(V(1, 0, 0), V(1, 3.1, 0), 0.16); b.log(V(-1.1, 3, 0), V(1.1, 3, 0), 0.12); break;
    case 'gate_door': for (let i = 0; i < 6; i++) b.stake(-0.75 + i * 0.3, 0, 2.3, 0.12); b.box('plank', 1.8, 0.16, 0.1, 0, 0.6, 0.14); b.box('plank', 1.8, 0.16, 0.1, 0, 1.7, 0.14); b.box('plank', 0.16, 1.4, 0.1, 0, 1.15, 0.15, 0, 0, 0.9); break;
    case 'barricade': for (let i = 0; i < 4; i++) { b.log(V(-0.9 + i * 0.6, 0, -0.5), V(-0.6 + i * 0.6, 1.3, 0.5), 0.08); b.log(V(-0.6 + i * 0.6, 0, -0.5), V(-0.9 + i * 0.6, 1.3, 0.5), 0.08); } b.log(V(-1, 0.65, 0), V(1, 0.65, 0), 0.07); break;
    case 'tower': {
      for (const [x, z] of [[-1.1, -1.1], [1.1, -1.1], [1.1, 1.1], [-1.1, 1.1]]) b.log(V(x * 1.15, 0, z * 1.15), V(x, 6.4, z), 0.13);
      b.box('plank', 2.7, 0.16, 2.7, 0, 4.2, 0); for (const y of [1.6, 3.2]) { b.log(V(-1.2, y, -1.2), V(1.2, y + 0.9, -1.2), 0.05); b.log(V(1.2, y, 1.2), V(-1.2, y + 0.9, 1.2), 0.05); }
      for (const [x, z, ry] of [[0, -1.25, 0], [0, 1.25, 0], [-1.25, 0, Math.PI / 2], [1.25, 0, Math.PI / 2]] as [number, number, number][]) b.box('log', 2.4, 0.1, 0.08, x, 5.1, z, ry);
      b.add('thatch', new THREE.ConeGeometry(2.3, 1.4, 4, 1, true), 0, 7.1, 0, 0, Math.PI / 4);
      for (let h = 0.3; h < 4.2; h += 0.4) b.box('log', 0.8, 0.05, 0.06, 0, h, 1.5); b.box('log', 0.06, 4.3, 0.06, -0.38, 2.1, 1.5); b.box('log', 0.06, 4.3, 0.06, 0.38, 2.1, 1.5); break; }
    case 'spike_trap': b.box('dark', 1.7, 0.05, 1.7, 0, 0.03, 0); for (let i = 0; i < 16; i++) b.add('log', new THREE.ConeGeometry(0.05, 0.5, 5), -0.6 + (i % 4) * 0.4, 0.2, -0.6 + Math.floor(i / 4) * 0.4); break;
    case 'snare': b.add('rope', new THREE.TorusGeometry(0.45, 0.03, 4, 16), 0, 0.05, 0, Math.PI / 2); b.log(V(0.6, 0, 0), V(0.6, 0.8, 0), 0.04); break;
    case 'fire_trap': b.box('dark', 1.7, 0.08, 1.7, 0, 0.04, 0); for (let i = 0; i < 6; i++) b.add('rock', new THREE.DodecahedronGeometry(0.2), Math.cos(i) * 0.8, 0.1, Math.sin(i) * 0.8); b.box('rust', 0.8, 0.1, 0.8, 0, 0.1, 0); break;
    case 'turret': case 'turret2': case 'gun_turret': {
      for (const a of [0, 2.1, 4.2]) b.log(V(Math.cos(a) * 0.75, 0, Math.sin(a) * 0.75), V(0, 1.1, 0), 0.07, id === 'gun_turret' ? 'iron' : 'log');
      b.add(id === 'gun_turret' ? 'iron' : 'log', new THREE.CylinderGeometry(0.25, 0.3, 0.3, 10), 0, 1.15, 0); break; }
    case 'turret_head': b.box('plank', 0.3, 0.2, 1.4, 0, 0, 0); b.log(V(-0.8, 0, -0.4), V(0, 0, -0.6), 0.04); b.log(V(0.8, 0, -0.4), V(0, 0, -0.6), 0.04); b.box('rope', 1.5, 0.02, 0.02, 0, 0, 0.1); b.box('iron', 0.06, 0.06, 0.8, 0, 0.12, -0.3); break;
    case 'turret2_head': b.box('iron', 0.35, 0.25, 1.6, 0, 0, 0); b.log(V(-0.9, 0, -0.5), V(0, 0, -0.7), 0.05, 'iron'); b.log(V(0.9, 0, -0.5), V(0, 0, -0.7), 0.05, 'iron'); b.box('rope', 1.7, 0.03, 0.03, 0, 0, 0.1); break;
    case 'gun_turret_head': b.box('iron', 0.6, 0.5, 0.8, 0, 0, 0.1); b.add('dark', new THREE.CylinderGeometry(0.08, 0.1, 1.4, 8), 0, 0.05, -0.7, Math.PI / 2); b.box('glow', 0.1, 0.1, 0.05, 0.2, 0.2, 0.52); break;
    case 'catapult': {
      for (const x of [-1.2, 1.2]) { b.box('log', 0.25, 0.25, 3.8, x, 0.4, 0); b.log(V(x, 0.4, 0.6), V(x * 0.8, 2.4, 0), 0.12); b.log(V(x, 0.4, -0.6), V(x * 0.8, 2.4, 0), 0.12); }
      for (const z of [-1.4, 1.4]) b.box('log', 2.6, 0.2, 0.2, 0, 0.4, z); b.log(V(-1, 2.4, 0), V(1, 2.4, 0), 0.1);
      for (const [x, z] of [[-1.3, -1.4], [1.3, -1.4], [-1.3, 1.4], [1.3, 1.4]]) b.add('plank', new THREE.CylinderGeometry(0.45, 0.45, 0.15, 12), x, 0.45, z, 0, 0, Math.PI / 2);
      b.box('stone', 0.9, 0.8, 0.8, 0, 0.9, 1.3); break; }
    case 'catapult_arm': b.box('log', 0.2, 0.2, 3.4, 0, 0, -1.2); b.add('rope', new THREE.CylinderGeometry(0.35, 0.25, 0.2, 10), 0, 0.1, -2.9); break;
    case 'bell': b.log(V(-0.6, 0, 0), V(-0.6, 2.8, 0), 0.08); b.log(V(0.6, 0, 0), V(0.6, 2.8, 0), 0.08); b.log(V(-0.7, 2.75, 0), V(0.7, 2.75, 0), 0.07);
      b.add('iron', new THREE.CylinderGeometry(0.18, 0.38, 0.6, 12, 1, true), 0, 2.3, 0); b.add('thatch', new THREE.ConeGeometry(1, 0.6, 4, 1, true), 0, 3.2, 0, 0, Math.PI / 4); break;
    case 'trophy_rack': b.log(V(-0.7, 0, 0), V(-0.7, 2.2, 0), 0.07); b.log(V(0.7, 0, 0), V(0.7, 2.2, 0), 0.07); b.log(V(-0.8, 2, 0), V(0.8, 2, 0), 0.06); b.box('cloth', 1, 1.2, 0.05, 0, 1.3, 0.05); break;
    case 'floor': b.box('plank', 2, 0.3, 2, 0, 0.15, 0); break;
    case 'platform': for (const [x, z] of [[-0.85, -0.85], [0.85, -0.85], [0.85, 0.85], [-0.85, 0.85]]) b.log(V(x, -3, z), V(x, 2.1, z), 0.1); b.box('plank', 2, 0.15, 2, 0, 2.12, 0);
      b.log(V(-0.85, 1, -0.85), V(0.85, 1.8, -0.85), 0.04); b.log(V(0.85, 1, 0.85), V(-0.85, 1.8, 0.85), 0.04); break;
    case 'stairs': for (let i = 0; i < 7; i++) b.box('plank', 1.8, 0.1, 0.45, 0, 0.3 + i * 0.31, 1.3 - i * 0.43); b.log(V(-0.9, 0, 1.5), V(-0.9, 2.2, -1.5), 0.07); b.log(V(0.9, 0, 1.5), V(0.9, 2.2, -1.5), 0.07); break;
    case 'bridge': for (let i = 0; i < 10; i++) b.box('log', 2, 0.1, 0.36, 0, 0.32, -1.8 + i * 0.4, 0, 0, (i % 2 ? 0.03 : -0.03)); b.log(V(-1, 0.35, -2), V(-1, 0.35, 2), 0.05, 'rope'); b.log(V(1, 0.35, -2), V(1, 0.35, 2), 0.05, 'rope');
      for (const [x, z] of [[-1, -2], [1, -2], [-1, 2], [1, 2]]) b.log(V(x, -2.5, z), V(x, 1.1, z), 0.07); b.log(V(-1, 1, -2), V(-1, 1, 2), 0.03, 'rope'); b.log(V(1, 1, -2), V(1, 1, 2), 0.03, 'rope'); break;
    case 'path': for (let i = 0; i < 7; i++) b.add('stone', new THREE.CylinderGeometry(0.35 + (i % 3) * 0.08, 0.4, 0.08, 7), -0.6 + (i % 3) * 0.6, 0.03, -0.6 + Math.floor(i / 3) * 0.6); break;
    case 'torch_post': b.log(V(0, 0, 0), V(0, 2.2, 0), 0.06); b.add('rope', new THREE.CylinderGeometry(0.1, 0.07, 0.3, 8), 0, 2.25, 0); break;
    case 'lamp': b.add('iron', new THREE.CylinderGeometry(0.06, 0.09, 3, 8), 0, 1.5, 0); b.box('glow', 0.3, 0.35, 0.3, 0, 3.1, 0); break;
    case 'lift': for (const [x, z] of [[-0.9, -0.9], [0.9, -0.9], [0.9, 0.9], [-0.9, 0.9]]) b.log(V(x, 0, z), V(x, 4.4, z), 0.09); b.box('plank', 1.8, 0.12, 1.8, 0, 4.15, 0); b.add('rope', new THREE.TorusGeometry(0.4, 0.07, 6, 14), 0, 4.4, 0, Math.PI / 2); break;
    default: b.box('plank', 1, 1, 1, 0, 0.5, 0);
  }
  return b.build();
}
