import * as THREE from 'three';
import { GeoBuilder } from '../engine/GeoBuilder';
import { makeRng, type Rng } from '../core/constants';

/**
 * Procedural architecture kit for Central Slime City. Each variant is a unique building
 * (archetype + proportions + palette + details), facade facing +Z, origin at ground/front-centre.
 * Seven archetypes so the street never reads as one template recoloured.
 */
export interface BuildingVariant { id: string; width: number; height: number; geos: Partial<Record<string, THREE.BufferGeometry>>; sign?: { text: string; bg: string; fg: string } }

const PALETTES = [
  { wall: '#f08a3c', trim: '#ffe2b8', accent: '#6b4cff', roof: '#8a3f22' }, // orange
  { wall: '#ef5b7a', trim: '#ffd6de', accent: '#2fc4c9', roof: '#7c2846' }, // pink-red
  { wall: '#2fb8c4', trim: '#e8fbff', accent: '#ff7a3d', roof: '#1f6b7a' }, // teal
  { wall: '#8e5cf0', trim: '#efe3ff', accent: '#ffd03d', roof: '#4a2c8a' }, // purple
  { wall: '#ffc93c', trim: '#fff6d8', accent: '#e8475f', roof: '#a8641d' }, // yellow
  { wall: '#5aa0ff', trim: '#e3efff', accent: '#ff5fa2', roof: '#2a4f9c' }, // blue
  { wall: '#ff7b6b', trim: '#fff0e6', accent: '#36c27a', roof: '#9b3b2f' }, // coral
  { wall: '#c45bd6', trim: '#fde6ff', accent: '#3ad1ff', roof: '#6c2a7a' }, // magenta
  { wall: '#57c98a', trim: '#e8fff1', accent: '#ff8a3d', roof: '#2a7a4f' }, // mint
];
const SHOP_NAMES = ['SLIME CAFE', 'GOO MART', 'HARD BAKERY', 'WEST', 'MARTIN', 'JELLY BEANS', 'PIZZA BLOB', 'BOOKS', 'GOOEY TOYS', 'FLOWERS', 'ICE CREAM', 'SODA POP', 'RECORDS', 'SLIME NEWS'];

function windowUnit(b: GeoBuilder, x: number, y: number, z: number, w: number, h: number, frame: string, curtain: string, arched: boolean, rng: Rng) {
  b.use('body');
  b.box(w + 0.24, h + 0.24, 0.12, frame, x, y, z + 0.02); // frame
  b.box(w, h, 0.1, '#2a2f4a', x, y, z - 0.02); // dark interior
  b.box(w + 0.4, 0.12, 0.3, frame, x, y - h / 2 - 0.12, z + 0.1); // sill
  if (arched) b.cyl(w / 2 + 0.12, w / 2 + 0.12, 0.12, frame, x, y + h / 2, z + 0.02, 14, { rx: Math.PI / 2 });
  // curtains (half drawn, random) for "lived-in" feel
  if (rng.chance(0.65)) { b.box(w * 0.32, h * 0.9, 0.04, curtain, x - w * 0.32, y, z + 0.035); b.box(w * 0.32, h * 0.9, 0.04, curtain, x + w * 0.32, y, z + 0.035); }
  if (rng.chance(0.25)) { b.box(w * 0.7, 0.18, 0.25, '#7a4a2a', x, y - h / 2 + 0.05, z + 0.25); b.sphere(0.14, rng.pick(['#ff5f8f', '#ffd23d', '#ff7b3a']), x - 0.2, y - h / 2 + 0.25, z + 0.25); b.sphere(0.14, '#5cd16a', x + 0.2, y - h / 2 + 0.25, z + 0.25); }
  b.use('glass');
  b.box(w, h, 0.03, '#a9dcff', x, y, z + 0.06);
  if (arched) b.cyl(w / 2, w / 2, 0.03, '#a9dcff', x, y + h / 2, z + 0.06, 14, { rx: Math.PI / 2 });
  b.use('body');
  b.box(0.05, h, 0.05, frame, x, y, z + 0.09); b.box(w, 0.05, 0.05, frame, x, y + h * 0.15, z + 0.09); // mullions
}

function storefront(b: GeoBuilder, w: number, pal: typeof PALETTES[0], rng: Rng, signText: string) {
  const sh = 2.7;
  b.use('body');
  b.box(w, 0.35, 0.3, pal.trim, 0, sh + 0.15, 0.15); // shop band
  // big display window + door
  const ww = w * 0.55;
  b.box(ww + 0.2, 2.1, 0.12, pal.trim, -w * 0.15, 1.35, 0.06);
  b.box(ww, 1.9, 0.1, '#ffe9c7', -w * 0.15, 1.35, -0.2); // warm interior
  // goods on display (boxes, jars, cakes)
  for (let i = 0; i < 5; i++) {
    const gx = -w * 0.15 - ww / 2 + 0.4 + i * (ww - 0.8) / 4;
    b.box(0.4, 0.06, 0.4, '#8a5a3a', gx, 0.9, -0.05);
    if (rng.chance(0.5)) b.cyl(0.14, 0.16, 0.3, rng.pick(['#ff6f9a', '#7fe06f', '#ffd23d', '#6fb6ff']), gx, 1.08, -0.05, 10);
    else b.sphere(0.17, rng.pick(['#ff6f9a', '#7fe06f', '#ffd23d', '#6fb6ff', '#c67bff']), gx, 1.1, -0.05);
  }
  b.box(ww + 0.3, 0.12, 0.45, pal.trim, -w * 0.15, 0.4, 0.15); // bulkhead
  b.box(ww + 0.3, 0.4, 0.15, pal.accent, -w * 0.15, 0.2, 0.1);
  b.use('glass').box(ww, 1.9, 0.04, '#cfeeff', -w * 0.15, 1.35, 0.1).use('body');
  // door + steps
  const dx = w * 0.32;
  b.box(1.25, 2.3, 0.12, pal.trim, dx, 1.15, 0.06);
  b.box(1.0, 2.1, 0.1, pal.accent, dx, 1.05, 0.08);
  b.use('glass').box(0.6, 0.9, 0.04, '#cfeeff', dx, 1.5, 0.14).use('body');
  b.use('metal').sphere(0.05, '#f4c542', dx + 0.35, 1.0, 0.17).use('body');
  b.box(1.5, 0.15, 0.6, '#c9b9b0', dx, 0.075, 0.35);
  // striped awning (alternating stripes, sloped)
  const aw = w * 0.9, stripes = Math.max(6, Math.round(aw / 0.45));
  for (let i = 0; i < stripes; i++) {
    const sx = -aw / 2 + (i + 0.5) * (aw / stripes);
    b.box(aw / stripes, 0.06, 1.3, i % 2 ? '#ffffff' : pal.accent, sx, 2.75, 0.75, { rx: 0.42 });
    b.box(aw / stripes, 0.3, 0.05, i % 2 ? '#ffffff' : pal.accent, sx, 2.36, 1.33); // valance
  }
  // sign board (texture layer)
  b.use('sign').plane(Math.min(w * 0.8, 4.2), 0.85, '#ffffff', 0, sh + 0.85, 0.32).use('body');
  b.box(Math.min(w * 0.8, 4.2) + 0.2, 1.0, 0.15, pal.roof, 0, sh + 0.85, 0.22);
  void signText;
}

export function buildVariant(index: number, seed: number): BuildingVariant {
  const rng = makeRng(seed);
  const pal = PALETTES[index % PALETTES.length];
  const archetype = index % 7;
  const b = new GeoBuilder();
  const curtain = rng.pick(['#fff3c4', '#ffd0e1', '#c9f0ff', '#e6d4ff']);
  let w = 7.5, floors = 3, fh = 2.9;
  const D = 8;
  let signText = SHOP_NAMES[(index * 5 + 3) % SHOP_NAMES.length];
  switch (archetype) {
    case 0: w = rng.range(7, 8.5); floors = rng.int(3, 4); break; // townhouse
    case 1: w = rng.range(8, 9.5); floors = rng.int(5, 6); break; // corner tower
    case 2: w = rng.range(7.5, 9); floors = 3; fh = 3.2; break; // arched classic
    case 3: w = rng.range(8, 9.5); floors = rng.int(4, 5); break; // balcony apartments
    case 4: w = rng.range(7, 8); floors = 2; break; // cafe
    case 5: w = rng.range(8.5, 10); floors = rng.int(5, 7); break; // modern stacked
    case 6: w = rng.range(6.5, 7.5); floors = 3; break; // gable house
  }
  const H = 3.1 + floors * fh;
  // main mass + plinth + cornice
  b.use('body');
  b.box(w, H, D, pal.wall, 0, H / 2, -D / 2);
  b.box(w + 0.1, 0.5, 0.25, pal.roof, 0, 0.25, 0.08);
  // corner pilasters
  b.box(0.35, H, 0.3, pal.trim, -w / 2 + 0.18, H / 2, 0.1); b.box(0.35, H, 0.3, pal.trim, w / 2 - 0.18, H / 2, 0.1);
  // floor bands
  for (let f = 1; f <= floors; f++) b.box(w, 0.14, 0.18, pal.trim, 0, 3.1 + (f - 1) * fh, 0.06);
  storefront(b, w, pal, rng, signText);

  const cols = Math.max(2, Math.floor((w - 1) / 2.1));
  for (let f = 0; f < floors; f++) {
    const y = 3.1 + f * fh + fh * 0.52;
    for (let c = 0; c < cols; c++) {
      const x = -w / 2 + 0.5 + (c + 0.5) * ((w - 1) / cols);
      const arched = archetype === 2 || (archetype === 1 && f === floors - 1);
      const ww = archetype === 5 ? (w - 1) / cols - 0.35 : 1.15;
      windowUnit(b, x, y, 0.02, ww, archetype === 2 ? 1.5 : 1.45, pal.trim, curtain, arched, rng);
      if (archetype === 3 && c % 2 === 0) { // balconies with railings
        b.use('body').box(2.0, 0.14, 0.9, pal.trim, x + 0.5, y - 0.85, 0.45);
        for (let r = 0; r < 7; r++) b.use('metal').cyl(0.025, 0.025, 0.6, '#3a3550', x - 0.45 + r * 0.32, y - 0.5, 0.86, 6);
        b.use('metal').box(2.0, 0.05, 0.05, '#3a3550', x + 0.5, y - 0.2, 0.88).use('body');
      }
      if (archetype === 0 && rng.chance(0.4)) { // shutters
        b.box(0.45, 1.5, 0.06, pal.accent, x - 0.85, y, 0.1); b.box(0.45, 1.5, 0.06, pal.accent, x + 0.85, y, 0.1);
      }
    }
  }
  // roofs
  const top = H;
  switch (archetype) {
    case 0: case 3:
      b.box(w + 0.4, 0.45, 0.6, pal.trim, 0, top - 0.1, 0.2); // cornice
      for (let i = 0; i < Math.floor(w / 0.6); i++) b.box(0.18, 0.22, 0.2, pal.trim, -w / 2 + 0.3 + i * 0.6, top - 0.42, 0.35); // dentils
      b.box(1.2, 1.4, 1.2, pal.roof, w * 0.25, top + 0.7, -3); // rooftop room
      b.cyl(0.5, 0.5, 1.4, '#b7c2cf', -w * 0.25, top + 1.2, -4, 12); // water tank
      b.cone(0.6, 0.6, pal.roof, -w * 0.25, top + 2.2, -4, 12);
      break;
    case 1:
      b.cyl(1.6, 1.6, H + 1.5, pal.trim, w / 2 - 0.6, (H + 1.5) / 2, -0.6, 20); // corner turret
      b.cyl(1.75, 1.75, 0.3, pal.roof, w / 2 - 0.6, H + 1.6, -0.6, 20);
      b.sphere(1.6, pal.accent, w / 2 - 0.6, H + 1.7, -0.6, { sy: 0.9 }, 18, 10);
      b.cone(0.12, 0.9, '#f4c542', w / 2 - 0.6, H + 3.4, -0.6, 8);
      b.box(w + 0.3, 0.5, 0.5, pal.roof, 0, top, 0.1);
      break;
    case 2:
      b.prism(w + 0.4, 2.0, 1.6, pal.roof, 0, top, -0.2); // pediment
      b.box(w + 0.5, 0.35, 0.6, pal.trim, 0, top, 0.25);
      b.cyl(0.35, 0.35, 0.05, pal.trim, 0, top + 0.8, 0.62, 16, { rx: Math.PI / 2 }); // round crest window
      b.use('glass').cyl(0.28, 0.28, 0.06, '#a9dcff', 0, top + 0.8, 0.64, 16, { rx: Math.PI / 2 }).use('body');
      break;
    case 4: // cafe: rooftop terrace with umbrellas + big neon cup
      b.box(w, 0.9, 0.12, pal.trim, 0, top + 0.45, 0.05);
      for (let i = 0; i < 2; i++) { const ux = -w / 4 + i * w / 2; b.cyl(0.04, 0.04, 2.0, '#ffffff', ux, top + 1, -2, 6); b.cone(1.3, 0.6, i ? pal.accent : '#ffffff', ux, top + 2.1, -2, 12); }
      b.use('emissive').cyl(0.5, 0.38, 0.8, '#ffd9a8', w * 0.3, top + 1.0, -0.2, 14).torus(0.25, 0.06, '#ffd9a8', w * 0.3 + 0.55, top + 1.05, -0.2, { ry: Math.PI / 2 }).use('body');
      break;
    case 5: // modern stacked offsets + rooftop billboard frame
      b.box(w * 0.7, 2.4, D * 0.8, pal.accent, -w * 0.12, top + 1.2, -D / 2 + 0.3);
      b.use('glass').box(w * 0.6, 1.8, 0.05, '#a9dcff', -w * 0.12, top + 1.2, -D / 2 + 0.3 + D * 0.4).use('body');
      b.box(w + 0.2, 0.3, 0.4, pal.trim, 0, top, 0.1);
      for (let i = 0; i < 3; i++) b.cyl(0.05, 0.05, 1.2, '#3a3550', w * 0.35, top + 0.6 + i * 0.4, -2 + i * 0.3, 6); // antenna
      break;
    case 6: // pitched roof, chimney, dormer, bay window
      b.prism(w + 0.6, 3.0, D + 0.6, pal.roof, 0, top, -D / 2, { ry: Math.PI / 2 });
      b.box(0.8, 2.6, 0.8, '#a8553a', w * 0.25, top + 2.0, -D * 0.6);
      b.box(1.0, 0.2, 1.0, '#7a3a2a', w * 0.25, top + 3.3, -D * 0.6);
      b.box(2.0, 1.6, 1.4, pal.wall, 0, top + 0.9, -0.6);
      b.prism(2.3, 0.9, 1.6, pal.roof, 0, top + 1.7, -0.6);
      windowUnit(b, 0, top + 0.9, 0.12, 1.0, 1.0, pal.trim, curtain, false, rng);
      b.box(3.0, 2.4, 1.0, pal.trim, 0, 3.1 + fh * 0.5, 0.5); // bay
      break;
  }
  // AC units + pipes on the side for detail
  b.box(0.9, 0.6, 0.5, '#d9dee6', w / 2 - 0.9, 3.1 + fh * 1.2, 0.3);
  b.use('metal').cyl(0.06, 0.06, H, '#8c95a6', -w / 2 + 0.45, H / 2, 0.25, 8).use('body');

  const geos = b.build({ ao: 2.2 });
  const signBg = pal.accent; const signFg = '#ffffff';
  return { id: `bld_${index}`, width: w, height: H + 2, geos, sign: { text: signText, bg: signBg, fg: signFg } };
}

/** Distant skyline block (fog-tinted silhouettes) to give depth behind the street. */
export function buildBackdrop(index: number): THREE.BufferGeometry {
  const rng = makeRng(900 + index);
  const b = new GeoBuilder();
  for (let i = 0; i < 6; i++) {
    const w = rng.range(5, 9), h = rng.range(14, 34), x = i * 8 - 20;
    b.box(w, h, 6, rng.pick(['#9db7e8', '#b6a6e8', '#e8b6c8', '#a6d8e0', '#c7b2f0']), x, h / 2, rng.range(-4, 4));
    if (rng.chance(0.5)) b.cone(w * 0.4, rng.range(3, 7), '#8fa4d8', x, h + 1.5, 0, 4);
    for (let r = 0; r < Math.floor(h / 3); r++) b.box(w * 0.8, 0.4, 0.1, '#eef3ff', x, 2 + r * 3, 3.05);
  }
  return b.build().body!;
}
