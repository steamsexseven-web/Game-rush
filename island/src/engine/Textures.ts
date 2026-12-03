// Procedural canvas textures (no external downloads needed; small, crisp, mip-mapped).
import * as THREE from 'three';
import { mulberry32 } from '../core/rng';

function canvas(w: number, h: number) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')!] as const; }
function tex(c: HTMLCanvasElement, repeat = 1, srgb = true) {
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat, repeat);
  t.anisotropy = 4; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return t;
}
const cache = new Map<string, THREE.Texture>();
const memo = (k: string, f: () => THREE.Texture) => { if (!cache.has(k)) cache.set(k, f()); return cache.get(k)!; };

/** Grey detail noise used to break up vertex-coloured terrain. */
export const detailTex = () => memo('detail', () => {
  const [c, g] = canvas(256, 256); const r = mulberry32(5); const img = g.createImageData(256, 256);
  for (let i = 0; i < 256 * 256; i++) { const v = 200 + r() * 55; img.data[i * 4] = v; img.data[i * 4 + 1] = v; img.data[i * 4 + 2] = v; img.data[i * 4 + 3] = 255; }
  g.putImageData(img, 0, 0);
  for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '60,45,30' : '255,255,230'},${0.05 + r() * 0.08})`; const s = 1 + r() * 5; g.beginPath(); g.ellipse(r() * 256, r() * 256, s, s * (0.4 + r()), r() * 3, 0, 7); g.fill(); }
  return tex(c, 1, false);
});

/** Palm frond: a central rachis with many thin leaflets. */
export const frondTex = () => memo('frond', () => {
  const [c, g] = canvas(128, 512); const r = mulberry32(11);
  g.strokeStyle = '#6b7d2a'; g.lineWidth = 4; g.beginPath(); g.moveTo(64, 510); g.lineTo(64, 4); g.stroke();
  for (let y = 500; y > 10; y -= 7) {
    const t = 1 - y / 512, len = 60 * Math.sin(Math.min(1, t * 1.25) * Math.PI) * (0.85 + r() * 0.25);
    for (const s of [-1, 1]) {
      const grd = g.createLinearGradient(64, y, 64 + s * len, y - 30);
      grd.addColorStop(0, '#3f7a1f'); grd.addColorStop(1, r() < 0.15 ? '#9fae3a' : '#68a82e');
      g.strokeStyle = grd; g.lineWidth = 3.2; g.beginPath(); g.moveTo(64, y); g.quadraticCurveTo(64 + s * len * 0.5, y - 6, 64 + s * len, y - 26 - r() * 10); g.stroke();
    }
  }
  return tex(c);
});
/** Broad tropical leaf cluster (banana / monstera-like) for undergrowth. */
export const broadLeafTex = () => memo('broad', () => {
  const [c, g] = canvas(256, 256); const r = mulberry32(21);
  for (let i = 0; i < 7; i++) {
    g.save(); g.translate(128, 250); g.rotate(-1.1 + i * 0.37 + (r() - 0.5) * 0.2);
    const L = 150 + r() * 80, W = 26 + r() * 12;
    const grd = g.createLinearGradient(0, 0, 0, -L); grd.addColorStop(0, '#2e5d1b'); grd.addColorStop(1, i % 3 === 0 ? '#5aa035' : '#47902a');
    g.fillStyle = grd; g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(W, -L * 0.3, W, -L * 0.8, 0, -L); g.bezierCurveTo(-W, -L * 0.8, -W, -L * 0.3, 0, 0); g.fill();
    g.strokeStyle = 'rgba(200,230,140,0.45)'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -L); g.stroke();
    g.restore();
  }
  return tex(c);
});
/** Fern: many small pinnae along curved stems. */
export const fernTex = () => memo('fern', () => {
  const [c, g] = canvas(256, 256); const r = mulberry32(31);
  for (let k = 0; k < 9; k++) {
    const a = -1.3 + k * 0.32 + (r() - 0.5) * 0.15; const L = 110 + r() * 25;
    for (let s = 0; s < 1; s += 0.035) {
      const x = 128 + Math.sin(a) * L * s, y = 250 - Math.cos(a) * L * s + s * s * 30;
      const w = 18 * Math.sin(Math.PI * Math.min(1, s * 1.1));
      g.strokeStyle = s > 0.7 ? '#6fae3a' : '#3f8124'; g.lineWidth = 2.4;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * w, y + Math.sin(a) * w - 4); g.moveTo(x, y); g.lineTo(x - Math.cos(a) * w, y - Math.sin(a) * w - 4); g.stroke();
    }
  }
  return tex(c);
});
export const grassTex = () => memo('grass', () => {
  const [c, g] = canvas(128, 128); const r = mulberry32(41);
  for (let i = 0; i < 60; i++) {
    const x = 6 + r() * 116, h = 50 + r() * 74, lean = (r() - 0.5) * 30;
    const grd = g.createLinearGradient(0, 128, 0, 128 - h); grd.addColorStop(0, '#2f5a19'); grd.addColorStop(1, r() < 0.2 ? '#b4c25a' : '#76b03c');
    g.fillStyle = grd; g.beginPath(); g.moveTo(x - 2.5, 128); g.quadraticCurveTo(x + lean * 0.4, 128 - h * 0.6, x + lean, 128 - h); g.quadraticCurveTo(x + lean * 0.4 + 1, 128 - h * 0.6, x + 2.5, 128); g.fill();
  }
  return tex(c);
});
/** Tropical flowers (bromeliads, heliconia) – colours from reference images 7/8. */
export const flowerTex = () => memo('flower', () => {
  const [c, g] = canvas(128, 128); const r = mulberry32(51); const cols = ['#e0336f', '#f2a024', '#d8248f', '#f5d13a', '#ff5a2a'];
  for (let i = 0; i < 6; i++) {
    const x = 20 + r() * 88, y = 30 + r() * 40, col = cols[i % cols.length];
    g.strokeStyle = '#3d7a22'; g.lineWidth = 3; g.beginPath(); g.moveTo(x, 128); g.lineTo(x + (r() - 0.5) * 10, y); g.stroke();
    for (let p = 0; p < 7; p++) { g.fillStyle = col; g.beginPath(); g.ellipse(x + (r() - 0.5) * 8, y - p * 4, 4 - p * 0.3, 9, (r() - 0.5) * 0.8, 0, 7); g.fill(); }
  }
  for (let i = 0; i < 10; i++) { g.fillStyle = '#4b8d2a'; g.beginPath(); g.ellipse(r() * 128, 110 + r() * 18, 22, 6, (r() - 0.5) * 1.2, 0, 7); g.fill(); }
  return tex(c);
});
/** Jungle canopy foliage clumps (used on broadleaf trees). */
export const canopyTex = () => memo('canopy', () => {
  const [c, g] = canvas(256, 256); const r = mulberry32(61);
  for (let i = 0; i < 260; i++) {
    const x = 20 + r() * 216, y = 20 + r() * 216; if (Math.hypot(x - 128, y - 128) > 112) continue;
    g.fillStyle = ['#2f6a1e', '#3c7f24', '#4f962e', '#5ea83a', '#2a5a19'][Math.floor(r() * 5)];
    g.beginPath(); g.ellipse(x, y, 7 + r() * 8, 4 + r() * 4, r() * 3, 0, 7); g.fill();
  }
  return tex(c);
});
function planks(seed: number, base: [number, number, number], vertical: boolean, n: number) {
  const [c, g] = canvas(256, 256); const r = mulberry32(seed);
  const w = 256 / n;
  for (let i = 0; i < n; i++) {
    const k = 0.82 + r() * 0.3; g.fillStyle = `rgb(${base[0] * k | 0},${base[1] * k | 0},${base[2] * k | 0})`;
    if (vertical) g.fillRect(i * w, 0, w - 2, 256); else g.fillRect(0, i * w, 256, w - 2);
    for (let s = 0; s < 40; s++) { g.strokeStyle = `rgba(40,25,10,${0.08 + r() * 0.12})`; g.lineWidth = 1; g.beginPath();
      if (vertical) { const x = i * w + r() * w; g.moveTo(x, r() * 256); g.lineTo(x + (r() - 0.5) * 3, r() * 256); } else { const y = i * w + r() * w; g.moveTo(r() * 256, y); g.lineTo(r() * 256, y + (r() - 0.5) * 3); }
      g.stroke(); }
    g.fillStyle = 'rgba(20,12,5,0.55)'; if (vertical) g.fillRect(i * w + w - 2, 0, 2, 256); else g.fillRect(0, i * w + w - 2, 256, 2);
  }
  return c;
}
export const logTex = () => memo('log', () => tex(planks(71, [138, 98, 62], true, 6)));
export const plankTex = () => memo('plank', () => tex(planks(72, [150, 112, 74], false, 8)));
export const weatheredTex = () => memo('weathered', () => tex(planks(73, [128, 118, 104], true, 9)));
export const barkTex = () => memo('bark', () => {
  const [c, g] = canvas(128, 256); const r = mulberry32(81); g.fillStyle = '#6b5a45'; g.fillRect(0, 0, 128, 256);
  for (let i = 0; i < 120; i++) { g.strokeStyle = `rgba(${r() < 0.5 ? '40,30,20' : '150,135,110'},${0.2 + r() * 0.3})`; g.lineWidth = 1 + r() * 2; const x = r() * 128; g.beginPath(); g.moveTo(x, 0); g.bezierCurveTo(x + 6, 80, x - 6, 170, x + 2, 256); g.stroke(); }
  for (let y = 0; y < 256; y += 18 + r() * 10) { g.strokeStyle = 'rgba(50,40,28,0.35)'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, y); g.lineTo(128, y + 3); g.stroke(); }
  return tex(c);
});
export const thatchTex = () => memo('thatch', () => {
  const [c, g] = canvas(256, 256); const r = mulberry32(91); g.fillStyle = '#9c7b3c'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1600; i++) { const x = r() * 256, y = r() * 256; g.strokeStyle = ['#c9a45a', '#8a6a30', '#b38e48', '#6f5426', '#d8b86c'][Math.floor(r() * 5)]; g.lineWidth = 1 + r(); g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 4, y + 14 + r() * 16); g.stroke(); }
  for (let y = 0; y < 256; y += 32) { g.fillStyle = 'rgba(40,28,10,0.35)'; g.fillRect(0, y, 256, 3); }
  return tex(c);
});
export const stoneTex = () => memo('stone', () => {
  const [c, g] = canvas(256, 256); const r = mulberry32(101); g.fillStyle = '#6e6a62'; g.fillRect(0, 0, 256, 256);
  let y = 0; while (y < 256) { const h = 28 + r() * 20; let x = -r() * 40; while (x < 256) { const w = 40 + r() * 50; const k = 0.75 + r() * 0.4;
    g.fillStyle = `rgb(${132 * k | 0},${126 * k | 0},${114 * k | 0})`; g.beginPath(); (g as any).roundRect ? (g as any).roundRect(x + 2, y + 2, w - 4, h - 4, 6) : g.rect(x + 2, y + 2, w - 4, h - 4); g.fill();
    g.fillStyle = 'rgba(70,95,40,0.25)'; if (r() < 0.3) g.fillRect(x + 4, y + h - 10, w * 0.6, 6); x += w; } y += h; }
  return tex(c);
});
export const rockTex = () => memo('rock', () => {
  const [c, g] = canvas(256, 256); const r = mulberry32(111); g.fillStyle = '#8a8170'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 500; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '60,55,48' : '190,180,160'},${0.1 + r() * 0.2})`; g.beginPath(); g.ellipse(r() * 256, r() * 256, 3 + r() * 16, 2 + r() * 8, r() * 3, 0, 7); g.fill(); }
  for (let i = 0; i < 40; i++) { g.strokeStyle = 'rgba(40,36,30,0.4)'; g.lineWidth = 1 + r(); g.beginPath(); let x = r() * 256, y = r() * 256; g.moveTo(x, y); for (let k = 0; k < 5; k++) { x += (r() - 0.5) * 40; y += (r() - 0.5) * 40; g.lineTo(x, y); } g.stroke(); }
  return tex(c);
});
/** soft round sprite used for particles (rain splashes, smoke, sparks, clouds) */
export const softDot = () => memo('dot', () => {
  const [c, g] = canvas(64, 64); const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32); grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = grd; g.fillRect(0, 0, 64, 64); return tex(c);
});
export const cloudTex = () => memo('cloud', () => {
  const [c, g] = canvas(256, 128); const r = mulberry32(121);
  for (let i = 0; i < 40; i++) { const x = 40 + r() * 176, y = 50 + r() * 40 - Math.abs(x - 128) * 0.15, s = 18 + r() * 34;
    const grd = g.createRadialGradient(x, y, 0, x, y, s); grd.addColorStop(0, 'rgba(255,255,255,0.9)'); grd.addColorStop(0.6, 'rgba(245,248,252,0.5)'); grd.addColorStop(1, 'rgba(230,236,245,0)');
    g.fillStyle = grd; g.beginPath(); g.arc(x, y, s, 0, 7); g.fill(); }
  // shaded underside
  const sh = g.createLinearGradient(0, 60, 0, 128); sh.addColorStop(0, 'rgba(0,0,0,0)'); sh.addColorStop(1, 'rgba(120,135,160,0.35)'); g.globalCompositeOperation = 'source-atop'; g.fillStyle = sh; g.fillRect(0, 0, 256, 128);
  return tex(c);
});
