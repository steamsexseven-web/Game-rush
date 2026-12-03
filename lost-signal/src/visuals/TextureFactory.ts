import * as THREE from 'three';
import { Random } from '../core/Random';

/**
 * Procedural, license-free textures generated at load time (no downloads, works offline / on GitHub Pages).
 * Each returns a colour map plus a normal map derived from a height field, so surfaces react to the moving lights.
 */
type Painter = (g: CanvasRenderingContext2D, h: Float32Array, size: number, r: Random) => void;

function heightToNormal(h: Float32Array, size: number, strength: number): THREE.DataTexture {
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const l = h[y * size + ((x - 1 + size) % size)], rr = h[y * size + ((x + 1) % size)];
    const u = h[((y - 1 + size) % size) * size + x], d = h[((y + 1) % size) * size + x];
    let nx = (l - rr) * strength, ny = (u - d) * strength, nz = 1;
    const len = Math.hypot(nx, ny, nz); nx /= len; ny /= len; nz /= len;
    const i = (y * size + x) * 4;
    data[i] = (nx * 0.5 + 0.5) * 255; data[i + 1] = (ny * 0.5 + 0.5) * 255; data[i + 2] = (nz * 0.5 + 0.5) * 255; data[i + 3] = 255;
  }
  const t = new THREE.DataTexture(data, size, size); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.needsUpdate = true; return t;
}
function make(size: number, seed: number, paint: Painter, normalStrength: number) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d')!; const h = new Float32Array(size * size); const r = new Random(seed);
  paint(g, h, size, r);
  const map = new THREE.CanvasTexture(c); map.wrapS = map.wrapT = THREE.RepeatWrapping; map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return { map, normal: heightToNormal(h, size, normalStrength) };
}
function noise(g: CanvasRenderingContext2D, size: number, r: Random, n: number, alpha: number, cols: string[], minR = 1, maxR = 3) {
  for (let i = 0; i < n; i++) { g.globalAlpha = alpha * r.next(); g.fillStyle = r.pick(cols); const rad = r.range(minR, maxR); g.beginPath(); g.arc(r.next() * size, r.next() * size, rad, 0, 7); g.fill(); }
  g.globalAlpha = 1;
}


/** Photo A: flat painted drywall, saturated yellow, slightly uneven roller texture, a few scuffs and pin marks. */
export function paintedWall(seed = 1, size = 512) {
  return make(size, seed, (g, h, s, r) => {
    g.fillStyle = '#e2ca3c'; g.fillRect(0, 0, s, s);
    // roller texture: soft vertical bands
    for (let x = 0; x < s; x += 4) { g.fillStyle = `rgba(${r.chance(0.5) ? '255,245,170' : '150,130,30'},${r.range(0.01, 0.04)})`; g.fillRect(x, 0, 4, s); }
    noise(g, s, r, 9000, 0.05, ['#b8a33a', '#efe08a'], 0.6, 2.2);
    // grime gradient towards the floor (texture v=0 is floor level after UV mapping, canvas y flipped)
    const grd = g.createLinearGradient(0, s * 0.75, 0, s); grd.addColorStop(0, 'rgba(110,95,30,0)'); grd.addColorStop(1, 'rgba(110,95,30,0.16)');
    g.fillStyle = grd; g.fillRect(0, 0, s, s);
    for (let i = 0; i < 3; i++) { g.fillStyle = 'rgba(60,50,20,0.55)'; g.fillRect(r.next() * s, r.range(0.2, 0.5) * s, 1.5, r.range(4, 22)); }
    for (let i = 0; i < 6; i++) { g.fillStyle = 'rgba(90,80,30,0.12)'; g.beginPath(); g.ellipse(r.next() * s, r.range(0.6, 0.95) * s, r.range(8, 30), r.range(2, 6), 0, 0, 7); g.fill(); }
    for (let i = 0; i < h.length; i++) h[i] = r.next() * 0.04;
  }, 1.2);
}
/** Photo B: ochre/orange damask wallpaper with lighter ogee ornament. */
export function wallpaper(seed = 1, size = 512) {
  return make(size, seed, (g, h, s, r) => {
    g.fillStyle = '#b07a33'; g.fillRect(0, 0, s, s);
    const cw = s / 10, ch = s / 8;
    for (let y = 0; y <= 8; y++) for (let x = 0; x <= 10; x++) {
      const cx = x * cw + (y % 2 ? cw / 2 : 0), cy = y * ch;
      g.strokeStyle = 'rgba(214,170,85,0.85)'; g.lineWidth = 2.5;
      g.beginPath(); g.moveTo(cx, cy - ch * 0.48); g.bezierCurveTo(cx + cw * 0.45, cy - ch * 0.25, cx + cw * 0.45, cy + ch * 0.25, cx, cy + ch * 0.48);
      g.bezierCurveTo(cx - cw * 0.45, cy + ch * 0.25, cx - cw * 0.45, cy - ch * 0.25, cx, cy - ch * 0.48); g.stroke();
      g.fillStyle = 'rgba(205,150,70,0.6)'; g.beginPath(); g.ellipse(cx, cy, cw * 0.12, ch * 0.18, 0, 0, 7); g.fill();
      g.fillStyle = 'rgba(120,75,25,0.5)'; g.beginPath(); g.ellipse(cx, cy, cw * 0.05, ch * 0.08, 0, 0, 7); g.fill();
    }
    noise(g, s, r, 5000, 0.07, ['#7a5222', '#d6a860'], 0.5, 1.6);
    g.fillStyle = 'rgba(80,50,15,0.2)'; for (let x = 0; x < s; x += s / 2) g.fillRect(x, 0, 2, s);
    for (let i = 0; i < h.length; i++) h[i] = r.next() * 0.03;
    for (let x = 0; x < s; x += s / 2) for (let y = 0; y < s; y++) h[y * s + x] = -0.3;
  }, 2);
}
/** Photo A carpet: light beige-yellow commercial loop pile with scattered pale flecks. */
export function carpet(seed = 2, size = 512) {
  return make(size, seed, (g, h, s, r) => {
    g.fillStyle = '#cbbf86'; g.fillRect(0, 0, s, s);
    noise(g, s, r, 30000, 0.25, ['#a99e68', '#cfc590', '#9a8f5c'], 0.4, 1.0);
    // pale flecks on a loose grid (the white dots in photo A)
    for (let y = 0; y < s; y += 12) for (let x = 0; x < s; x += 12) {
      if (!r.chance(0.55)) continue; g.fillStyle = `rgba(245,240,215,${r.range(0.45, 0.85)})`;
      g.beginPath(); g.ellipse(x + r.range(-4, 4), y + r.range(-4, 4), r.range(1, 2), r.range(0.6, 1.2), r.next() * 3, 0, 7); g.fill();
    }
    for (let i = 0; i < 4; i++) { const grd = g.createRadialGradient(0, 0, 0, 0, 0, r.range(60, 140)); grd.addColorStop(0, 'rgba(110,100,55,0.12)'); grd.addColorStop(1, 'rgba(110,100,55,0)');
      g.save(); g.translate(r.next() * s, r.next() * s); g.fillStyle = grd; g.fillRect(-150, -150, 300, 300); g.restore(); }
    for (let i = 0; i < h.length; i++) h[i] = r.next() * 0.35;
  }, 1.1);
}
/** Photo B carpet: dark worn grey-brown. */
export function carpetDark(seed = 5, size = 256) {
  return make(size, seed, (g, h, s, r) => {
    g.fillStyle = '#4a4436'; g.fillRect(0, 0, s, s);
    noise(g, s, r, 12000, 0.3, ['#3a352a', '#5a5342'], 0.4, 1.0);
    for (let i = 0; i < h.length; i++) h[i] = r.next() * 0.35;
  }, 1.1);
}
/** Ceiling tile sheet: 2x2 tiles of 0.6 x 1.2 m (US 2x4 lay-in) with a thin T-bar grid. */
function ceiling(seed: number, size: number, base: string, grid: string, specks: string[]) {
  return make(size, seed, (g, h, s, r) => {
    g.fillStyle = base; g.fillRect(0, 0, s, s);
    noise(g, s, r, 7000, 0.3, specks, 0.3, 0.9);
    // fissured mineral fibre: short dark worm marks
    for (let i = 0; i < 400; i++) { g.fillStyle = 'rgba(0,0,0,0.07)'; g.fillRect(r.next() * s, r.next() * s, r.range(1, 3), 1); }
    for (let i = 0; i < 2; i++) if (r.chance(0.5)) { g.fillStyle = 'rgba(140,110,50,0.18)'; g.beginPath(); g.ellipse(r.next() * s, r.next() * s, r.range(10, 30), r.range(8, 22), r.next() * 3, 0, 7); g.fill(); }
    g.fillStyle = grid; const t = 3;
    g.fillRect(0, 0, s, t); g.fillRect(0, s / 2, s, t); g.fillRect(0, 0, t, s);
    for (let i = 0; i < h.length; i++) h[i] = r.next() * 0.2;
    for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) if (x < t || y < t || Math.abs(y - s / 2) < t) h[y * s + x] = 0.6;
  }, 2.5);
}
export function ceilingTile(seed = 3, size = 256) { return ceiling(seed, size, '#e6ddbb', '#b0a684', ['#b8af90', '#ece6cc']); }
export function ceilingDark(seed = 6, size = 256) { return ceiling(seed, size, '#3b352e', '#1c1915', ['#2c2722', '#4a443b']); }
/** Grey painted metal for the exit door. */
export function doorMetal(seed = 4, size = 256) {
  return make(size, seed, (g, h, s, r) => {
    g.fillStyle = '#3f4043'; g.fillRect(0, 0, s, s);
    noise(g, s, r, 3000, 0.2, ['#2a2b2d', '#5a5b5f', '#4b3a2a'], 0.5, 2.5);
    for (let i = 0; i < h.length; i++) h[i] = r.next() * 0.1;
  }, 1.2);
}
