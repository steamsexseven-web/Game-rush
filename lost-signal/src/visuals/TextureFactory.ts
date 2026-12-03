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

/** Mustard damask wallpaper (refs #2, #3): repeating diamond/medallion motif, low contrast, water stains, scuffs. */
export function wallpaper(seed = 1, size = 512) {
  return make(size, seed, (g, h, s, r) => {
    g.fillStyle = '#b8984a'; g.fillRect(0, 0, s, s);
    const cell = s / 8;
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
      const cx = x * cell + (y % 2 ? cell / 2 : 0), cy = y * cell + cell / 2;
      g.strokeStyle = 'rgba(122,92,35,0.45)'; g.lineWidth = 3;
      g.beginPath(); g.moveTo(cx, cy - cell * 0.42); g.lineTo(cx + cell * 0.3, cy); g.lineTo(cx, cy + cell * 0.42); g.lineTo(cx - cell * 0.3, cy); g.closePath(); g.stroke();
      g.fillStyle = 'rgba(214,183,100,0.35)'; g.beginPath(); g.ellipse(cx, cy, cell * 0.12, cell * 0.2, 0, 0, 7); g.fill();
      g.strokeStyle = 'rgba(122,92,35,0.3)'; g.lineWidth = 2; g.beginPath(); g.ellipse(cx, cy, cell * 0.17, cell * 0.27, 0, 0, 7); g.stroke();
    }
    noise(g, s, r, 4000, 0.08, ['#6b5524', '#e0c27a', '#8a6d30'], 0.5, 2);
    // vertical drip stains
    for (let i = 0; i < 5; i++) { const x = r.next() * s, top = r.next() * s * 0.4; const grd = g.createLinearGradient(0, top, 0, top + s * 0.6);
      grd.addColorStop(0, 'rgba(90,70,25,0)'); grd.addColorStop(0.3, 'rgba(90,70,25,0.18)'); grd.addColorStop(1, 'rgba(90,70,25,0)');
      g.fillStyle = grd; g.fillRect(x, top, r.range(6, 22), s * 0.6); }
    // seams between wallpaper strips
    g.fillStyle = 'rgba(70,55,20,0.25)'; for (let x = 0; x < s; x += s / 2) g.fillRect(x, 0, 2, s);
    for (let i = 0; i < h.length; i++) h[i] = 0.02 * Math.sin(i * 0.37) + 0.02 * r.next();
    for (let x = 0; x < s; x += s / 2) for (let y = 0; y < s; y++) h[y * s + x] = -0.4;
  }, 2.5);
}
/** Damp, mottled office carpet (refs #2, #3): olive-beige, speckled, darker damp patches. */
export function carpet(seed = 2, size = 512) {
  return make(size, seed, (g, h, s, r) => {
    g.fillStyle = '#8a7a4a'; g.fillRect(0, 0, s, s);
    noise(g, s, r, 26000, 0.35, ['#6e6038', '#a3915c', '#5c5130', '#b5a46b'], 0.4, 1.3);
    for (let i = 0; i < 7; i++) { const grd = g.createRadialGradient(0, 0, 0, 0, 0, r.range(40, 120)); grd.addColorStop(0, 'rgba(60,52,28,0.35)'); grd.addColorStop(1, 'rgba(60,52,28,0)');
      g.save(); g.translate(r.next() * s, r.next() * s); g.scale(1, r.range(0.5, 1.2)); g.fillStyle = grd; g.fillRect(-130, -130, 260, 260); g.restore(); }
    for (let i = 0; i < h.length; i++) h[i] = r.next() * 0.5;
  }, 1.6);
}
/** Drop-ceiling tiles (ref #3): off-white mineral fibre, pitted, 2x2 per texture with aluminium grid. */
export function ceilingTile(seed = 3, size = 256) {
  return make(size, seed, (g, h, s, r) => {
    g.fillStyle = '#cbbf95'; g.fillRect(0, 0, s, s);
    noise(g, s, r, 5000, 0.25, ['#9e9470', '#e0d6ae', '#7d7556'], 0.4, 1.1);
    for (let i = 0; i < 3; i++) { g.fillStyle = 'rgba(120,95,40,0.22)'; g.beginPath(); g.ellipse(r.next() * s, r.next() * s, r.range(10, 40), r.range(8, 30), r.next() * 3, 0, 7); g.fill(); }
    g.fillStyle = '#8e8668'; g.fillRect(0, 0, s, 3); g.fillRect(0, 0, 3, s); g.fillRect(0, s / 2, s, 3); g.fillRect(s / 2, 0, 3, s);
    for (let i = 0; i < h.length; i++) h[i] = r.next() * 0.25;
    for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) if (x % (s / 2) < 3 || y % (s / 2) < 3) h[y * s + x] = -1;
  }, 3);
}
/** Grey painted metal for the exit door. */
export function doorMetal(seed = 4, size = 256) {
  return make(size, seed, (g, h, s, r) => {
    g.fillStyle = '#3f4043'; g.fillRect(0, 0, s, s);
    noise(g, s, r, 3000, 0.2, ['#2a2b2d', '#5a5b5f', '#4b3a2a'], 0.5, 2.5);
    for (let i = 0; i < h.length; i++) h[i] = r.next() * 0.1;
  }, 1.2);
}
