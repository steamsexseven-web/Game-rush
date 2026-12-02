import * as THREE from 'three';
import { GeoBuilder } from '../engine/GeoBuilder';

export type StaticObstacleKind = 'barrier' | 'cones' | 'crates' | 'overhead' | 'roadblock' | 'dumpster' | 'ramp' | 'manhole';
export interface ObstacleSpec { kind: StaticObstacleKind; w: number; d: number; y0: number; y1: number; soft: boolean; walkable: boolean; action: 'jump' | 'slide' | 'lane' }
export const OBSTACLE_SPECS: Record<StaticObstacleKind, ObstacleSpec> = {
  barrier: { kind: 'barrier', w: 2.1, d: 0.5, y0: 0, y1: 1.0, soft: false, walkable: false, action: 'jump' },
  cones: { kind: 'cones', w: 2.0, d: 0.6, y0: 0, y1: 0.8, soft: true, walkable: false, action: 'jump' },
  crates: { kind: 'crates', w: 1.9, d: 1.0, y0: 0, y1: 1.05, soft: true, walkable: true, action: 'jump' },
  manhole: { kind: 'manhole', w: 2.0, d: 1.2, y0: 0, y1: 0.55, soft: false, walkable: false, action: 'jump' },
  overhead: { kind: 'overhead', w: 2.3, d: 0.4, y0: 0.95, y1: 3.4, soft: false, walkable: false, action: 'slide' },
  roadblock: { kind: 'roadblock', w: 2.2, d: 0.9, y0: 0, y1: 2.5, soft: false, walkable: false, action: 'lane' },
  dumpster: { kind: 'dumpster', w: 2.0, d: 1.4, y0: 0, y1: 1.7, soft: false, walkable: true, action: 'lane' },
  ramp: { kind: 'ramp', w: 2.1, d: 6, y0: 0, y1: 3.2, soft: false, walkable: true, action: 'jump' },
};

/** Distinct, readable silhouettes per obstacle category (low = jump, high bar = slide, wall = change lane). */
export function buildObstacle(kind: StaticObstacleKind) {
  const b = new GeoBuilder();
  switch (kind) {
    case 'barrier': { // red/white striped A-frame barrier
      for (const s of [-1, 1]) { b.box(0.1, 1.05, 0.1, '#ececec', s * 0.95, 0.5, 0.2, { rx: 0.25 }); b.box(0.1, 1.05, 0.1, '#ececec', s * 0.95, 0.5, -0.2, { rx: -0.25 }); }
      for (let i = 0; i < 8; i++) b.box(0.26, 0.32, 0.08, i % 2 ? '#ffffff' : '#e8382f', -0.91 + i * 0.26, 0.78, 0.0);
      for (let i = 0; i < 8; i++) b.box(0.26, 0.18, 0.06, i % 2 ? '#e8382f' : '#ffffff', -0.91 + i * 0.26, 0.38, 0.0);
      b.use('emissive').sphere(0.08, '#ffb21a', -0.9, 1.02, 0).sphere(0.08, '#ffb21a', 0.9, 1.02, 0).use('body');
      break;
    }
    case 'cones':
      for (const x of [-0.7, 0, 0.7]) { b.box(0.55, 0.06, 0.55, '#ff6a1a', x, 0.03, 0); b.cone(0.24, 0.75, '#ff6a1a', x, 0.42, 0, 14); b.cyl(0.13, 0.17, 0.14, '#ffffff', x, 0.45, 0, 14); }
      break;
    case 'crates':
      for (const x of [-0.5, 0.5]) {
        b.box(0.95, 0.95, 0.95, '#c98a4a', x, 0.48, 0);
        b.box(0.98, 0.12, 0.98, '#9a6232', x, 0.1, 0); b.box(0.98, 0.12, 0.98, '#9a6232', x, 0.86, 0);
        b.box(0.12, 0.95, 0.12, '#9a6232', x, 0.48, 0.44, { rz: 0.78 });
        b.sphere(0.22, '#7be35a', x + 0.2, 0.7, 0.45, { sz: 0.25, sx: 1.3 }); // slime splat decals like the concept art
      }
      break;
    case 'manhole': // open manhole with a no-entry sign and mini fence
      b.cyl(0.65, 0.65, 0.05, '#15161c', 0, 0.02, 0, 20);
      b.use('metal').cyl(0.6, 0.6, 0.06, '#5a5d6c', 0.8, 0.25, 0.3, 18, { rz: 1.2 }).use('body');
      b.box(0.08, 0.55, 0.08, '#d9a13a', -0.85, 0.27, 0.4); b.box(0.08, 0.55, 0.08, '#d9a13a', 0.85, 0.27, 0.4);
      b.box(1.8, 0.14, 0.06, '#ffd23d', 0, 0.48, 0.4);
      b.cyl(0.32, 0.32, 0.05, '#e8382f', 0, 0.85, 0.4, 18, { rx: Math.PI / 2 }); b.box(0.42, 0.1, 0.07, '#ffffff', 0, 0.85, 0.42);
      b.box(0.05, 0.4, 0.05, '#c9ccd4', 0, 0.6, 0.4);
      break;
    case 'overhead': { // construction gate: slide under the bar
      for (const s of [-1, 1]) { b.box(0.16, 3.4, 0.16, '#3a3550', s * 1.1, 1.7, 0); b.box(0.5, 0.2, 0.5, '#3a3550', s * 1.1, 0.1, 0); }
      for (let i = 0; i < 9; i++) b.box(0.25, 0.4, 0.14, i % 2 ? '#1b1c22' : '#ffd21a', -1.0 + i * 0.25, 1.15, 0);
      b.rbox(2.1, 1.3, 0.1, 0.08, '#ff6a1a', 0, 2.3, 0); // warning panel stops jumping over
      b.box(1.4, 0.3, 0.12, '#ffffff', 0, 2.3, 0.02);
      b.use('emissive').sphere(0.1, '#ff3b30', -1.1, 3.45, 0).sphere(0.1, '#ff3b30', 1.1, 3.45, 0).use('body');
      break;
    }
    case 'roadblock': // tall concrete jersey wall + plywood boards
      b.box(2.2, 1.1, 0.8, '#d6d2cc', 0, 0.55, 0); b.box(1.8, 0.5, 0.5, '#d6d2cc', 0, 1.3, 0);
      for (let i = 0; i < 5; i++) b.box(0.44, 0.9, 0.06, i % 2 ? '#1b1c22' : '#ffd21a', -0.88 + i * 0.44, 1.95, 0.25, { rz: 0.3 });
      b.box(2.2, 0.1, 0.08, '#c98a4a', 0, 2.45, 0.25);
      b.use('emissive').sphere(0.12, '#ffb21a', -0.9, 2.55, 0.25).sphere(0.12, '#ffb21a', 0.9, 2.55, 0.25).use('body');
      break;
    case 'dumpster':
      b.rbox(2.0, 1.4, 1.4, 0.1, '#2f8f5a', 0, 0.85, 0);
      b.box(2.05, 0.12, 1.45, '#1f6b42', 0, 1.6, -0.1, { rx: -0.12 });
      for (const s of [-1, 1]) b.cyl(0.14, 0.14, 0.1, '#1b1c22', s * 0.8, 0.14, 0.55, 10, { rz: Math.PI / 2 });
      b.sphere(0.35, '#a8e05f', -0.4, 1.7, 0.1, { sy: 0.5 }); b.box(0.5, 0.35, 0.3, '#c98a4a', 0.4, 1.75, 0.2, { ry: 0.4 });
      break;
    case 'ramp': { // striped construction ramp up onto parked buses/trucks
      const shape = new THREE.Shape(); shape.moveTo(0, 0); shape.lineTo(6, 0); shape.lineTo(0, 3.2); shape.lineTo(0, 0);
      const g = new THREE.ExtrudeGeometry(shape, { depth: 2.1, bevelEnabled: false });
      g.translate(-3, 0, -1.05); g.rotateY(Math.PI / 2); // slope rises towards -Z (away from the player)
      b.add(g, '#ffd21a');
      for (let i = 0; i < 6; i++) b.box(2.12, 0.06, 0.4, '#1b1c22', 0, 0.3 + i * 0.5, 2.45 - i * 0.95, { rx: -Math.atan2(3.2, 6) });
      break;
    }
  }
  return b.build({ ao: 0.6 });
}
