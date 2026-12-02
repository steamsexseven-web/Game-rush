import * as THREE from 'three';
import { GeoBuilder } from '../engine/GeoBuilder';
import { mats } from '../engine/Materials';

export type VehicleType = 'bus' | 'car' | 'suv' | 'taxi' | 'truck' | 'van' | 'icecream';
export interface VehicleSpec { type: VehicleType; length: number; width: number; height: number; roof: number; axles: number[]; wheelR: number }
export const VEHICLE_SPECS: Record<VehicleType, VehicleSpec> = {
  bus: { type: 'bus', length: 11, width: 2.2, height: 3.2, roof: 3.2, axles: [3.6, -3.4], wheelR: 0.55 },
  car: { type: 'car', length: 4.0, width: 1.95, height: 1.55, roof: 1.55, axles: [1.3, -1.3], wheelR: 0.38 },
  suv: { type: 'suv', length: 4.6, width: 2.05, height: 1.95, roof: 1.95, axles: [1.5, -1.5], wheelR: 0.45 },
  taxi: { type: 'taxi', length: 4.2, width: 1.95, height: 1.85, roof: 1.6, axles: [1.35, -1.35], wheelR: 0.38 },
  truck: { type: 'truck', length: 8.2, width: 2.25, height: 3.4, roof: 3.4, axles: [2.7, -1.2, -2.8], wheelR: 0.55 },
  van: { type: 'van', length: 5.2, width: 2.1, height: 2.55, roof: 2.55, axles: [1.7, -1.7], wheelR: 0.45 },
  icecream: { type: 'icecream', length: 5.6, width: 2.15, height: 3.3, roof: 2.6, axles: [1.8, -1.8], wheelR: 0.45 },
};
const PALETTE: Record<VehicleType, string[]> = {
  bus: ['#ffc21a', '#8e5cf0', '#2fb8c4'],
  car: ['#e8382f', '#2f7be0', '#ff8a3d', '#f2f2f2', '#57c98a'],
  suv: ['#3a3d4a', '#c45bd6', '#2fb8c4'],
  taxi: ['#ffd21a'],
  truck: ['#2f7be0', '#e8382f', '#57c98a'],
  van: ['#ffffff', '#ff7b6b', '#5aa0ff'],
  icecream: ['#ff8fc8'],
};

/** Pooled vehicle instance: one merged body + glass + lights + sign, and rotating axles. */
export class Vehicle {
  readonly group = new THREE.Group();
  readonly axles: THREE.Mesh[] = [];
  constructor(readonly spec: VehicleSpec, readonly variant: number) {}
}

function wheelGeo(r: number, track: number): THREE.BufferGeometry {
  const b = new GeoBuilder();
  for (const s of [-1, 1]) {
    b.cyl(r, r, 0.34, '#1b1c22', s * track, 0, 0, 18, { rz: Math.PI / 2 });
    b.use('body').cyl(r * 0.55, r * 0.55, 0.36, '#d9dde6', s * track, 0, 0, 12, { rz: Math.PI / 2 });
    b.box(r * 1.1, 0.08, 0.1, '#9aa1b0', s * (track + 0.02), 0, 0); // spoke (shows rotation)
    b.box(0.1, 0.08, r * 1.1, '#9aa1b0', s * (track + 0.02), 0, 0);
  }
  return b.build().body!;
}

const geoCache = new Map<string, { geos: Partial<Record<string, THREE.BufferGeometry>>; wheel: THREE.BufferGeometry; signMat?: THREE.Material }>();

function buildGeos(type: VehicleType, variant: number) {
  const s = VEHICLE_SPECS[type];
  const col = PALETTE[type][variant % PALETTE[type].length];
  const b = new GeoBuilder();
  const L = s.length, W = s.width, H = s.height, r = s.wheelR;
  const lightsF = (y: number, z: number, wx: number) => {
    b.use('emissive'); b.sphere(0.16, '#fff6c8', -wx, y, z, { sz: 0.4 }); b.sphere(0.16, '#fff6c8', wx, y, z, { sz: 0.4 });
    b.box(0.35, 0.14, 0.05, '#ff3b30', -wx, y, -L / 2 - 0.01); b.box(0.35, 0.14, 0.05, '#ff3b30', wx, y, -L / 2 - 0.01); b.use('body');
  };
  const plate = (y: number) => { b.box(0.6, 0.18, 0.04, '#f4f4f0', 0, y, L / 2 + 0.02); b.box(0.6, 0.18, 0.04, '#f4f4f0', 0, y, -L / 2 - 0.02); };
  const mirrors = (y: number, z: number) => { for (const sx of [-1, 1]) b.rbox(0.12, 0.22, 0.28, 0.04, col, sx * (W / 2 + 0.1), y, z); };
  let signText: string | undefined, signBg = '#ffffff', signFg = '#2a2d3a';
  switch (type) {
    case 'bus': {
      b.rbox(W, H - 0.5, L, 0.35, col, 0, r + (H - 0.5) / 2 - 0.05, 0);
      b.box(W + 0.02, 0.35, L - 0.4, '#8e5cf0', 0, r + 0.55, 0); // livery stripe
      b.box(W + 0.03, 0.12, L - 0.4, '#ffffff', 0, r + 0.82, 0);
      b.rbox(1.2, 0.35, 2.2, 0.1, '#d9dde6', 0, H + 0.05, -1.5); // roof AC
      b.box(W - 0.2, 0.22, 0.1, '#1b1c22', 0, r + 0.15, L / 2 - 0.02); // bumper
      b.box(W - 0.2, 0.22, 0.1, '#1b1c22', 0, r + 0.15, -L / 2 + 0.02);
      b.use('glass');
      b.box(W + 0.02, 1.0, L - 1.6, '#3a5a8a', 0, H - 1.05, -0.3); // window band
      b.box(W - 0.3, 1.3, 0.05, '#3a5a8a', 0, H - 1.1, L / 2 + 0.01); // windshield
      b.use('emissive').box(1.4, 0.28, 0.05, '#ff9a1a', 0, H - 0.25, L / 2 + 0.02).use('body'); // destination board
      for (let i = 0; i < 5; i++) b.box(0.08, 1.0, 0.05, col, W / 2 + 0.02, H - 1.05, -4.5 + i * 2, { ry: Math.PI / 2 }); // pillars
      b.box(0.05, 1.9, 1.1, '#2a3a5a', W / 2 + 0.02, r + 1.0, 3.2); // door
      mirrors(H - 0.8, L / 2 - 0.3);
      lightsF(r + 0.45, L / 2 + 0.02, W / 2 - 0.35);
      plate(r + 0.2);
      signText = 'SLIME CITY'; signBg = '#6b4cff'; signFg = '#c8ff4a';
      b.use('sign').plane(3.4, 0.8, '#ffffff', W / 2 + 0.03, r + 1.25, -1.2, { ry: Math.PI / 2 }).plane(3.4, 0.8, '#ffffff', -W / 2 - 0.03, r + 1.25, -1.2, { ry: -Math.PI / 2 }).use('body');
      break;
    }
    case 'car': case 'suv': case 'taxi': {
      const bodyH = type === 'suv' ? 0.95 : 0.7;
      const cabH = type === 'suv' ? 0.75 : 0.62;
      b.rbox(W, bodyH, L, 0.28, col, 0, r + bodyH / 2 - 0.05, 0);
      b.rbox(W - 0.25, cabH, L * 0.55, 0.22, col, 0, r + bodyH + cabH / 2 - 0.12, -L * 0.05);
      b.box(W + 0.04, 0.2, 0.25, '#2a2d3a', 0, r + 0.12, L / 2 - 0.08); // bumpers
      b.box(W + 0.04, 0.2, 0.25, '#2a2d3a', 0, r + 0.12, -L / 2 + 0.08);
      b.box(0.03, bodyH * 0.7, 0.03, '#2a2d3a', W / 2 + 0.005, r + bodyH * 0.45, 0.2); // door seams
      b.box(0.03, bodyH * 0.7, 0.03, '#2a2d3a', -W / 2 - 0.005, r + bodyH * 0.45, 0.2);
      b.use('glass');
      b.box(W - 0.3, cabH * 0.75, L * 0.5, '#3a5a8a', 0, r + bodyH + cabH / 2 - 0.12, -L * 0.05, { sx: 1.04 });
      b.use('body');
      // interior hint: seats + steering wheel visible through glass
      b.box(W * 0.35, 0.5, 0.4, '#5a3a2a', -0.4, r + bodyH + 0.1, -0.3); b.box(W * 0.35, 0.5, 0.4, '#5a3a2a', 0.4, r + bodyH + 0.1, -0.3);
      b.torus(0.16, 0.03, '#1b1c22', -0.4, r + bodyH + 0.25, 0.3, { rx: -0.6 });
      mirrors(r + bodyH + 0.05, L * 0.2);
      lightsF(r + bodyH * 0.6, L / 2 + 0.01, W / 2 - 0.35);
      plate(r + 0.2);
      if (type === 'taxi') {
        b.rbox(0.9, 0.28, 0.4, 0.06, '#ffffff', 0, r + bodyH + cabH + 0.05, -L * 0.05);
        for (let i = 0; i < 6; i++) b.box(W + 0.03, 0.12, 0.3, i % 2 ? '#1b1c22' : '#ffffff', 0, r + bodyH * 0.5, -1.6 + i * 0.3);
      }
      break;
    }
    case 'truck': {
      b.rbox(W, 2.2, 2.2, 0.3, col, 0, r + 1.2, L / 2 - 1.1); // cab
      b.rbox(W + 0.05, 3.4 - r - 0.25, L - 2.6, 0.12, '#f2f2f2', 0, r + 0.25 + (3.4 - r - 0.25) / 2, -1.25); // cargo box
      b.box(W + 0.02, 0.25, L - 2.6, col, 0, r + 0.45, -1.25);
      b.use('glass').box(W - 0.3, 0.9, 0.05, '#3a5a8a', 0, r + 1.7, L / 2 + 0.01).box(0.05, 0.8, 1.0, '#3a5a8a', W / 2 + 0.01, r + 1.7, L / 2 - 0.8).box(0.05, 0.8, 1.0, '#3a5a8a', -W / 2 - 0.01, r + 1.7, L / 2 - 0.8).use('body');
      b.box(W + 0.05, 0.3, 0.3, '#2a2d3a', 0, r + 0.15, L / 2 + 0.05);
      b.use('metal').cyl(0.1, 0.1, 1.6, '#c9ccd4', W / 2 + 0.05, r + 2.0, L / 2 - 2.0, 8).use('body'); // exhaust stack
      mirrors(r + 1.8, L / 2 - 0.3);
      lightsF(r + 0.6, L / 2 + 0.06, W / 2 - 0.35);
      plate(r + 0.25);
      signText = 'GOO EXPRESS'; signBg = '#2fc46a'; signFg = '#ffffff';
      b.use('sign').plane(4.6, 1.4, '#ffffff', W / 2 + 0.04, 2.1, -1.25, { ry: Math.PI / 2 }).plane(4.6, 1.4, '#ffffff', -W / 2 - 0.04, 2.1, -1.25, { ry: -Math.PI / 2 }).use('body');
      break;
    }
    case 'van': case 'icecream': {
      const hh = type === 'icecream' ? 2.6 : 2.55;
      b.rbox(W, hh - r, L, 0.35, col, 0, r + (hh - r) / 2, 0);
      b.box(W + 0.04, 0.22, 0.25, '#2a2d3a', 0, r + 0.12, L / 2 - 0.08); b.box(W + 0.04, 0.22, 0.25, '#2a2d3a', 0, r + 0.12, -L / 2 + 0.08);
      b.use('glass').box(W - 0.25, 0.8, 0.05, '#3a5a8a', 0, hh - 0.6, L / 2 + 0.01).box(0.05, 0.7, 0.9, '#3a5a8a', W / 2 + 0.01, hh - 0.6, L / 2 - 0.7).box(0.05, 0.7, 0.9, '#3a5a8a', -W / 2 - 0.01, hh - 0.6, L / 2 - 0.7).use('body');
      mirrors(hh - 0.9, L / 2 - 0.3);
      lightsF(r + 0.55, L / 2 + 0.01, W / 2 - 0.35);
      plate(r + 0.22);
      if (type === 'icecream') {
        b.box(0.05, 1.0, 2.2, '#3a2a4a', W / 2 + 0.02, r + 1.3, -0.6); // serving hatch
        b.box(0.5, 0.08, 2.3, '#ffffff', W / 2 + 0.25, r + 0.8, -0.6);
        b.cone(0.45, 1.1, '#e8b26a', 0, hh + 0.55, -0.6, 12, { rx: Math.PI }); // giant cone
        b.sphere(0.55, '#fff0f6', 0, hh + 1.2, -0.6); b.sphere(0.4, '#8fe06f', 0, hh + 1.6, -0.6); b.sphere(0.12, '#e8382f', 0, hh + 2.0, -0.6);
        signText = 'ICE SLIME'; signBg = '#ff5fa2'; signFg = '#ffffff';
      } else { signText = 'SLIME POST'; signBg = '#ffc21a'; signFg = '#6b4cff'; }
      b.use('sign').plane(3.0, 0.75, '#ffffff', -W / 2 - 0.04, r + 1.2, -0.5, { ry: -Math.PI / 2 }).plane(3.0, 0.75, '#ffffff', W / 2 + 0.04, r + (type === 'icecream' ? 2.05 : 1.2), -0.5, { ry: Math.PI / 2 }).use('body');
      break;
    }
  }
  const geos = b.build({ ao: 0.9 });
  const signMat = signText ? mats().sign(signText, signBg, signFg, 'bold 70px "Trebuchet MS", "Arial Black", sans-serif') : undefined;
  return { geos, wheel: wheelGeo(r, W / 2 - 0.12), signMat };
}

export function createVehicle(type: VehicleType, variant: number): Vehicle {
  const key = type + variant;
  let c = geoCache.get(key);
  if (!c) geoCache.set(key, (c = buildGeos(type, variant)));
  const spec = VEHICLE_SPECS[type];
  const v = new Vehicle(spec, variant);
  const m = mats();
  for (const [layer, geo] of Object.entries(c.geos)) {
    const mat = layer === 'glass' ? m.glass : layer === 'emissive' ? m.emissive : layer === 'metal' ? m.metal : layer === 'sign' ? c.signMat! : m.gloss;
    if (!mat) continue;
    const mesh = new THREE.Mesh(geo!, mat); mesh.castShadow = layer === 'body'; mesh.receiveShadow = true;
    v.group.add(mesh);
  }
  for (const z of spec.axles) {
    const a = new THREE.Mesh(c.wheel, m.gloss); a.position.set(0, spec.wheelR, z); a.castShadow = true;
    v.group.add(a); v.axles.push(a);
  }
  return v;
}
