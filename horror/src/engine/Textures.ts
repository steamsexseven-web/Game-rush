import * as THREE from 'three';

/**
 * Procedural PBR texture factory. Every surface gets an albedo, a normal map derived from a
 * height canvas (Sobel) and a roughness map — no downloads, no licensing, and still "worn" detail.
 */
type Ctx = CanvasRenderingContext2D;
export interface PBR { map: THREE.Texture; normalMap: THREE.Texture; roughnessMap: THREE.Texture }

let seed = 1337;
const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
const R = (a: number, b: number) => a + (b - a) * rnd();

function canvas(w: number, h = w): [HTMLCanvasElement, Ctx] {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  return [c, c.getContext('2d', { willReadFrequently: true })!];
}
/** Smooth value noise: random pixels on a tiny canvas, upscaled with smoothing. Several octaves = grime. */
function blotch(g: Ctx, size: number, cells: number, color: string, alpha: number, octaves = 3) {
  for (let o = 0; o < octaves; o++) {
    const n = cells * (1 << o);
    const [c, cg] = canvas(n);
    const img = cg.createImageData(n, n);
    for (let i = 0; i < n * n; i++) { img.data[i * 4 + 3] = Math.pow(rnd(), 2.2) * 255; }
    cg.putImageData(img, 0, 0);
    // tint
    cg.globalCompositeOperation = 'source-in'; cg.fillStyle = color; cg.fillRect(0, 0, n, n);
    g.save(); g.globalAlpha = alpha / (o + 1); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
    g.drawImage(c, 0, 0, size, size); g.restore();
  }
}
function speckle(g: Ctx, w: number, h: number, n: number, color: (i: number) => string, smin = 0.5, smax = 2) {
  for (let i = 0; i < n; i++) { g.fillStyle = color(i); const s = R(smin, smax); g.fillRect(R(0, w), R(0, h), s, s); }
}
function crack(g: Ctx, x: number, y: number, len: number, color: string, width = 1.2) {
  g.strokeStyle = color; g.lineWidth = width; g.lineCap = 'round';
  g.beginPath(); g.moveTo(x, y);
  let a = R(0, Math.PI * 2);
  for (let i = 0; i < len; i++) {
    a += R(-0.6, 0.6); x += Math.cos(a) * R(3, 9); y += Math.sin(a) * R(3, 9); g.lineTo(x, y);
    if (rnd() < 0.12) crack(g, x, y, Math.floor(len / 3), color, width * 0.6);
  }
  g.stroke();
}
function drips(g: Ctx, w: number, y0: number, n: number, color: string, maxLen: number) {
  for (let i = 0; i < n; i++) {
    const x = R(0, w), len = R(maxLen * 0.2, maxLen), wd = R(2, 7);
    const grd = g.createLinearGradient(0, y0, 0, y0 + len);
    grd.addColorStop(0, color); grd.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grd; g.fillRect(x, y0, wd, len);
  }
}

/** Height (grayscale canvas) -> tangent-space normal map. */
function normalFromHeight(hc: HTMLCanvasElement, strength: number): HTMLCanvasElement {
  const w = hc.width, h = hc.height;
  const src = hc.getContext('2d')!.getImageData(0, 0, w, h).data;
  const [nc, ng] = canvas(w, h);
  const out = ng.createImageData(w, h);
  const H = (x: number, y: number) => src[(((y + h) % h) * w + ((x + w) % w)) * 4] / 255;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const dx = (H(x + 1, y - 1) + 2 * H(x + 1, y) + H(x + 1, y + 1) - H(x - 1, y - 1) - 2 * H(x - 1, y) - H(x - 1, y + 1)) * strength;
    const dy = (H(x - 1, y + 1) + 2 * H(x, y + 1) + H(x + 1, y + 1) - H(x - 1, y - 1) - 2 * H(x, y - 1) - H(x + 1, y - 1)) * strength;
    const l = Math.hypot(dx, dy, 1);
    const i = (y * w + x) * 4;
    out.data[i] = (-dx / l * 0.5 + 0.5) * 255; out.data[i + 1] = (dy / l * 0.5 + 0.5) * 255; out.data[i + 2] = (1 / l * 0.5 + 0.5) * 255; out.data[i + 3] = 255;
  }
  ng.putImageData(out, 0, 0);
  return nc;
}

function pack(albedo: HTMLCanvasElement, height: HTMLCanvasElement, rough: HTMLCanvasElement, nStrength: number, repeat: [number, number] = [1, 1]): PBR {
  const mk = (c: HTMLCanvasElement, srgb: boolean) => {
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]);
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = 8;
    return t;
  };
  return { map: mk(albedo, true), normalMap: mk(normalFromHeight(height, nStrength), false), roughnessMap: mk(rough, false) };
}

const S = 512;

/** Soviet painted wall: glossy oil-paint panel below, whitewash above, stains, chips, cracks, mould. */
export function paintedWall(lower: string, upper = '#cfcabd', stripe = '#3d4a3f'): PBR {
  const [a, g] = canvas(S); const [hc, hg] = canvas(S); const [rc, rg] = canvas(S);
  const split = S * 0.55;
  g.fillStyle = upper; g.fillRect(0, 0, S, split);
  g.fillStyle = lower; g.fillRect(0, split, S, S - split);
  blotch(g, S, 6, 'rgba(90,80,60,1)', 0.35); blotch(g, S, 10, 'rgba(255,255,240,1)', 0.12);
  hg.fillStyle = '#808080'; hg.fillRect(0, 0, S, S); blotch(hg, S, 24, '#9a9a9a', 0.5, 2);
  rg.fillStyle = '#d8d8d8'; rg.fillRect(0, 0, S, split); rg.fillStyle = '#5a5a5a'; rg.fillRect(0, split, S, S - split);
  // dividing stripe
  g.fillStyle = stripe; g.fillRect(0, split - 4, S, 8); hg.fillStyle = '#a0a0a0'; hg.fillRect(0, split - 4, S, 8);
  // paint chips revealing plaster
  for (let i = 0; i < 9; i++) {
    const x = R(0, S), y = R(split, S), w = R(3, 16), h = R(2, 9);
    g.fillStyle = '#8f897b'; g.beginPath(); g.ellipse(x, y, w, h, R(0, 3), 0, Math.PI * 2); g.fill();
    hg.fillStyle = '#5c5c5c'; hg.beginPath(); hg.ellipse(x, y, w, h, R(0, 3), 0, Math.PI * 2); hg.fill();
    rg.fillStyle = '#e0e0e0'; rg.beginPath(); rg.ellipse(x, y, w, h, R(0, 3), 0, Math.PI * 2); rg.fill();
  }
  // water streaks from the ceiling + damp near floor
  drips(g, S, 0, 14, 'rgba(110,90,50,0.35)', S * 0.6);
  const grd = g.createLinearGradient(0, S * 0.8, 0, S); grd.addColorStop(0, 'rgba(30,40,20,0)'); grd.addColorStop(1, 'rgba(30,40,20,0.55)');
  g.fillStyle = grd; g.fillRect(0, S * 0.8, S, S * 0.2);
  blotch(g, S, 8, 'rgba(25,35,15,1)', 0.25, 2);
  for (let i = 0; i < 5; i++) { crack(g, R(0, S), R(0, split), 14, 'rgba(40,35,30,0.7)'); }
  hg.drawImage(a, 0, 0); hg.globalCompositeOperation = 'saturation'; hg.fillStyle = '#000'; hg.fillRect(0, 0, S, S);
  speckle(g, S, S, 3000, () => `rgba(0,0,0,${R(0.05, 0.2)})`);
  return pack(a, hc, rc, 2.2);
}

/** Small square tiles (shower / procedures / hall checker). */
export function tiles(c1: string, c2: string | null, n: number, grout = '#4a473f', dirty = 0.5): PBR {
  const [a, g] = canvas(S); const [hc, hg] = canvas(S); const [rc, rg] = canvas(S);
  const t = S / n;
  g.fillStyle = grout; g.fillRect(0, 0, S, S); hg.fillStyle = '#303030'; hg.fillRect(0, 0, S, S); rg.fillStyle = '#c8c8c8'; rg.fillRect(0, 0, S, S);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const col = c2 && (x + y) % 2 ? c2 : c1;
    const broken = rnd() < 0.03;
    g.fillStyle = col; g.fillRect(x * t + 2, y * t + 2, t - 4, t - 4);
    g.fillStyle = `rgba(0,0,0,${R(0, 0.12)})`; g.fillRect(x * t + 2, y * t + 2, t - 4, t - 4);
    hg.fillStyle = broken ? '#555' : `rgb(${200 + R(-10, 10)},0,0)`.replace(/rgb\((\d+\.?\d*),0,0\)/, (_m, v) => `rgb(${v | 0},${v | 0},${v | 0})`);
    hg.fillRect(x * t + 3, y * t + 3, t - 6, t - 6);
    rg.fillStyle = broken ? '#e0e0e0' : '#2a2a2a'; rg.fillRect(x * t + 3, y * t + 3, t - 6, t - 6);
    if (broken) { g.fillStyle = '#6a655a'; g.fillRect(x * t + 4, y * t + 4, t - 8, t - 8); crack(g, x * t + t / 2, y * t + t / 2, 4, 'rgba(20,20,20,0.8)'); }
  }
  blotch(g, S, 6, 'rgba(70,60,40,1)', dirty); blotch(g, S, 14, 'rgba(20,25,10,1)', dirty * 0.5, 2);
  blotch(rg, S, 8, '#ffffff', 0.25, 2);
  return pack(a, hc, rc, 3);
}

export function linoleum(base = '#7a3b2a'): PBR {
  const [a, g] = canvas(S); const [hc, hg] = canvas(S); const [rc, rg] = canvas(S);
  g.fillStyle = base; g.fillRect(0, 0, S, S);
  blotch(g, S, 5, 'rgba(0,0,0,1)', 0.35); blotch(g, S, 12, 'rgba(255,220,180,1)', 0.12);
  // worn walking path + seams + tears
  const grd = g.createLinearGradient(0, 0, S, 0); grd.addColorStop(0.3, 'rgba(180,150,110,0)'); grd.addColorStop(0.5, 'rgba(180,150,110,0.25)'); grd.addColorStop(0.7, 'rgba(180,150,110,0)');
  g.fillStyle = grd; g.fillRect(0, 0, S, S);
  hg.fillStyle = '#909090'; hg.fillRect(0, 0, S, S); blotch(hg, S, 30, '#a8a8a8', 0.4, 2);
  g.fillStyle = 'rgba(0,0,0,0.5)'; g.fillRect(S / 2 - 1, 0, 2, S); hg.fillStyle = '#404040'; hg.fillRect(S / 2 - 2, 0, 4, S);
  for (let i = 0; i < 4; i++) { const x = R(0, S), y = R(0, S); g.fillStyle = '#4a4438'; g.beginPath(); g.ellipse(x, y, R(10, 35), R(6, 20), R(0, 3), 0, Math.PI * 2); g.fill(); hg.fillStyle = '#505050'; hg.beginPath(); hg.ellipse(x, y, R(10, 35), R(6, 20), 0, 0, Math.PI * 2); hg.fill(); }
  speckle(g, S, S, 4000, () => `rgba(0,0,0,${R(0.05, 0.25)})`);
  rg.fillStyle = '#7a7a7a'; rg.fillRect(0, 0, S, S); blotch(rg, S, 8, '#303030', 0.5);
  return pack(a, hc, rc, 1.5);
}

export function parquet(): PBR {
  const [a, g] = canvas(S); const [hc, hg] = canvas(S); const [rc, rg] = canvas(S);
  hg.fillStyle = '#202020'; hg.fillRect(0, 0, S, S); rg.fillStyle = '#909090'; rg.fillRect(0, 0, S, S);
  const pw = S / 8, pl = S / 2;
  for (let row = 0; row < 8; row++) for (let k = -1; k < 3; k++) {
    const x = row * pw, y = k * pl + (row % 2) * pl / 2;
    const tone = R(-25, 15);
    g.fillStyle = `rgb(${110 + tone},${70 + tone * 0.7},${40 + tone * 0.5})`; g.fillRect(x + 1, y + 1, pw - 2, pl - 2);
    for (let l = 0; l < 9; l++) { g.fillStyle = `rgba(40,20,5,${R(0.05, 0.2)})`; g.fillRect(x + R(2, pw - 3), y, R(0.5, 1.5), pl); }
    hg.fillStyle = `rgb(${170 + tone},${170 + tone},${170 + tone})`; hg.fillRect(x + 1.5, y + 1.5, pw - 3, pl - 3);
  }
  blotch(g, S, 6, 'rgba(20,10,0,1)', 0.45); blotch(g, S, 4, 'rgba(160,150,130,1)', 0.15);
  blotch(rg, S, 6, '#c0c0c0', 0.4);
  return pack(a, hc, rc, 2);
}

export function concrete(tint = '#6b6a64'): PBR {
  const [a, g] = canvas(S); const [hc, hg] = canvas(S); const [rc, rg] = canvas(S);
  g.fillStyle = tint; g.fillRect(0, 0, S, S);
  blotch(g, S, 4, 'rgba(0,0,0,1)', 0.4); blotch(g, S, 16, 'rgba(255,255,255,1)', 0.15); blotch(g, S, 8, 'rgba(60,70,30,1)', 0.25);
  hg.fillStyle = '#808080'; hg.fillRect(0, 0, S, S); blotch(hg, S, 40, '#b0b0b0', 0.6, 2);
  for (let i = 0; i < 400; i++) { const x = R(0, S), y = R(0, S), r = R(0.5, 2.5); hg.fillStyle = '#303030'; hg.beginPath(); hg.arc(x, y, r, 0, 7); hg.fill(); g.fillStyle = 'rgba(20,20,20,0.5)'; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
  g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(0, S / 2, S, 2); hg.fillStyle = '#505050'; hg.fillRect(0, S / 2, S, 3); // formwork line
  for (let i = 0; i < 4; i++) crack(g, R(0, S), R(0, S), 18, 'rgba(10,10,10,0.6)');
  drips(g, S, 0, 10, 'rgba(60,40,20,0.35)', S * 0.7);
  rg.fillStyle = '#e8e8e8'; rg.fillRect(0, 0, S, S); blotch(rg, S, 6, '#606060', 0.4);
  return pack(a, hc, rc, 3);
}

export function wallpaper(): PBR {
  const [a, g] = canvas(S); const [hc, hg] = canvas(S); const [rc, rg] = canvas(S);
  const split = S * 0.62;
  g.fillStyle = '#6b5a3c'; g.fillRect(0, 0, S, split);
  for (let y = 0; y < split; y += 64) for (let x = 0; x < S; x += 64) {
    g.strokeStyle = 'rgba(200,170,110,0.35)'; g.lineWidth = 3;
    g.beginPath(); g.ellipse(x + 32 + (y / 64 % 2) * 32, y + 32, 14, 24, 0, 0, 7); g.stroke();
    g.beginPath(); g.moveTo(x + 32, y + 4); g.lineTo(x + 32, y + 60); g.stroke();
  }
  for (let x = 0; x < S; x += 32) { g.fillStyle = 'rgba(0,0,0,0.08)'; g.fillRect(x, 0, 2, split); }
  // peeling strips
  for (let i = 0; i < 5; i++) { const x = R(0, S), w = R(20, 60), h = R(40, 160); g.fillStyle = '#a49a84'; g.fillRect(x, R(0, split - h), w, h); }
  // wood wainscot
  for (let x = 0; x < S; x += S / 4) { g.fillStyle = '#3e2412'; g.fillRect(x, split, S / 4, S - split); g.fillStyle = '#4e301a'; g.fillRect(x + 10, split + 18, S / 4 - 20, S - split - 36); }
  g.fillStyle = '#2a170a'; g.fillRect(0, split - 6, S, 12);
  blotch(g, S, 6, 'rgba(20,10,0,1)', 0.45); drips(g, S, 0, 8, 'rgba(60,40,10,0.35)', S * 0.5);
  hg.fillStyle = '#808080'; hg.fillRect(0, 0, S, S);
  for (let x = 0; x < S; x += S / 4) { hg.fillStyle = '#606060'; hg.fillRect(x, split, 6, S - split); hg.fillStyle = '#a0a0a0'; hg.fillRect(x + 10, split + 18, S / 4 - 20, S - split - 36); }
  hg.fillStyle = '#c0c0c0'; hg.fillRect(0, split - 6, S, 12);
  rg.fillStyle = '#d0d0d0'; rg.fillRect(0, 0, S, split); rg.fillStyle = '#707070'; rg.fillRect(0, split, S, S - split);
  return pack(a, hc, rc, 2);
}

export function ceiling(): PBR {
  const [a, g] = canvas(S); const [hc, hg] = canvas(S); const [rc, rg] = canvas(S);
  g.fillStyle = '#bdb8aa'; g.fillRect(0, 0, S, S);
  blotch(g, S, 4, 'rgba(120,90,40,1)', 0.5); blotch(g, S, 10, 'rgba(0,0,0,1)', 0.2);
  for (let i = 0; i < 3; i++) { const x = R(0, S), y = R(0, S), r = R(30, 90); const grd = g.createRadialGradient(x, y, r * 0.3, x, y, r); grd.addColorStop(0, 'rgba(140,100,40,0.35)'); grd.addColorStop(0.8, 'rgba(110,80,30,0.5)'); grd.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = grd; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
  for (let i = 0; i < 6; i++) crack(g, R(0, S), R(0, S), 20, 'rgba(50,40,30,0.6)');
  hg.fillStyle = '#808080'; hg.fillRect(0, 0, S, S); blotch(hg, S, 30, '#aaaaaa', 0.5, 2);
  rg.fillStyle = '#e8e8e8'; rg.fillRect(0, 0, S, S);
  return pack(a, hc, rc, 2);
}

/** Small-scale material textures for props. */
export function chippedMetal(paint: string): PBR {
  const s = 256; const [a, g] = canvas(s); const [hc, hg] = canvas(s); const [rc, rg] = canvas(s);
  g.fillStyle = paint; g.fillRect(0, 0, s, s); blotch(g, s, 4, 'rgba(60,40,20,1)', 0.35);
  hg.fillStyle = '#909090'; hg.fillRect(0, 0, s, s); rg.fillStyle = '#606060'; rg.fillRect(0, 0, s, s);
  for (let i = 0; i < 40; i++) { const x = R(0, s), y = R(0, s), r = R(2, 12); g.fillStyle = rnd() < 0.5 ? '#6b3d1e' : '#4a4a48'; g.beginPath(); g.ellipse(x, y, r, r * R(0.4, 1), R(0, 3), 0, 7); g.fill(); hg.fillStyle = '#505050'; hg.beginPath(); hg.arc(x, y, r, 0, 7); hg.fill(); rg.fillStyle = '#d0d0d0'; rg.beginPath(); rg.arc(x, y, r, 0, 7); rg.fill(); }
  drips(g, s, 0, 6, 'rgba(90,50,20,0.4)', s);
  return pack(a, hc, rc, 2);
}
export function fabric(base: string, stains = 0.5): PBR {
  const s = 256; const [a, g] = canvas(s); const [hc, hg] = canvas(s); const [rc, rg] = canvas(s);
  g.fillStyle = base; g.fillRect(0, 0, s, s);
  hg.fillStyle = '#808080'; hg.fillRect(0, 0, s, s);
  for (let y = 0; y < s; y += 3) { hg.fillStyle = y % 6 ? '#909090' : '#707070'; hg.fillRect(0, y, s, 1.5); }
  for (let x = 0; x < s; x += 3) { hg.fillStyle = 'rgba(100,100,100,0.5)'; hg.fillRect(x, 0, 1.5, s); }
  blotch(g, s, 3, 'rgba(110,80,30,1)', stains); blotch(g, s, 5, 'rgba(60,10,5,1)', stains * 0.35);
  rg.fillStyle = '#f0f0f0'; rg.fillRect(0, 0, s, s);
  return pack(a, hc, rc, 1.2);
}
export function wood(): PBR {
  const s = 256; const [a, g] = canvas(s); const [hc, hg] = canvas(s); const [rc, rg] = canvas(s);
  g.fillStyle = '#5a3a20'; g.fillRect(0, 0, s, s); hg.fillStyle = '#808080'; hg.fillRect(0, 0, s, s);
  for (let i = 0; i < 70; i++) { const y = R(0, s); g.strokeStyle = `rgba(30,15,5,${R(0.1, 0.4)})`; g.lineWidth = R(0.5, 2); g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(s / 3, y + R(-6, 6), s * 2 / 3, y + R(-6, 6), s, y); g.stroke(); hg.strokeStyle = '#707070'; hg.beginPath(); hg.moveTo(0, y); hg.lineTo(s, y); hg.stroke(); }
  blotch(g, s, 4, 'rgba(0,0,0,1)', 0.35); rg.fillStyle = '#a0a0a0'; rg.fillRect(0, 0, s, s);
  return pack(a, hc, rc, 1.5);
}
export function burlap(): PBR {
  const s = 256; const [a, g] = canvas(s); const [hc, hg] = canvas(s); const [rc, rg] = canvas(s);
  g.fillStyle = '#6e5a3c'; g.fillRect(0, 0, s, s); hg.fillStyle = '#808080'; hg.fillRect(0, 0, s, s);
  for (let y = 0; y < s; y += 4) for (let x = 0; x < s; x += 4) { const on = ((x + y) / 4) % 2; g.fillStyle = on ? 'rgba(160,130,90,0.35)' : 'rgba(40,30,15,0.3)'; g.fillRect(x, y, 4, 4); hg.fillStyle = on ? '#a8a8a8' : '#606060'; hg.fillRect(x, y, 4, 4); }
  blotch(g, s, 3, 'rgba(70,5,5,1)', 0.7); blotch(g, s, 5, 'rgba(20,10,0,1)', 0.5);
  rg.fillStyle = '#f4f4f4'; rg.fillRect(0, 0, s, s);
  return pack(a, hc, rc, 2.5);
}
export function poster(lines: string[], bg: string, fg: string): THREE.Texture {
  const [c, g] = canvas(256, 360);
  g.fillStyle = bg; g.fillRect(0, 0, 256, 360);
  g.fillStyle = fg; g.font = 'bold 30px "Arial Black", sans-serif'; g.textAlign = 'center';
  lines.forEach((l, i) => g.fillText(l, 128, 70 + i * 40));
  g.beginPath(); g.arc(128, 250, 55, 0, 7); g.fillStyle = fg; g.fill(); g.fillStyle = bg; g.font = 'bold 60px sans-serif'; g.fillText('+', 128, 272);
  blotch(g, 256, 3, 'rgba(90,70,30,1)', 0.6); blotch(g, 256, 6, 'rgba(0,0,0,1)', 0.3);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
export function textTexture(text: string, w: number, h: number, font: string, fg: string, bg: string): THREE.CanvasTexture {
  const [c, g] = canvas(w, h); g.fillStyle = bg; g.fillRect(0, 0, w, h);
  g.fillStyle = fg; g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, w / 2, h / 2);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
