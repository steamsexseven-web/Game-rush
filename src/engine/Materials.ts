import * as THREE from 'three';

/** Shared material + procedural texture library. Materials are created once and reused everywhere. */
function canvasTex(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, repeat = true): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d')!;
  draw(g);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
  t.anisotropy = 4;
  return t;
}

function noise(g: CanvasRenderingContext2D, w: number, h: number, n: number, alpha: number, light = false) {
  for (let i = 0; i < n; i++) {
    const v = light ? 255 : 0;
    g.fillStyle = `rgba(${v},${v},${v},${Math.random() * alpha})`;
    const s = Math.random() * 2.2 + 0.6;
    g.fillRect(Math.random() * w, Math.random() * h, s, s);
  }
}

export class Materials {
  readonly body = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.66, metalness: 0.02 });
  readonly gloss = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.28, metalness: 0.15 });
  readonly metal = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.25, metalness: 0.85 });
  readonly glass = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.05, metalness: 0.4, transparent: true, opacity: 0.62, envMapIntensity: 1.6 });
  readonly emissive = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, emissive: 0xffffff, emissiveIntensity: 0.9 });
  readonly asphalt: THREE.MeshStandardMaterial;
  readonly sidewalk: THREE.MeshStandardMaterial;
  readonly coin: THREE.MeshStandardMaterial;
  private signCache = new Map<string, THREE.MeshStandardMaterial>();

  constructor() {
    const asphaltTex = canvasTex(512, 512, (g) => {
      g.fillStyle = '#3b3f55'; g.fillRect(0, 0, 512, 512);
      noise(g, 512, 512, 9000, 0.25); noise(g, 512, 512, 5000, 0.08, true);
      // patches & cracks = signs of real use
      g.fillStyle = 'rgba(20,22,35,0.35)'; g.fillRect(60, 300, 140, 90); g.fillRect(330, 40, 90, 160);
      g.strokeStyle = 'rgba(15,15,25,0.55)'; g.lineWidth = 2;
      for (let k = 0; k < 6; k++) {
        g.beginPath(); let x = Math.random() * 512, y = Math.random() * 512; g.moveTo(x, y);
        for (let s = 0; s < 6; s++) { x += (Math.random() - 0.5) * 50; y += Math.random() * 30; g.lineTo(x, y); }
        g.stroke();
      }
    });
    asphaltTex.repeat.set(2, 8);
    this.asphalt = new THREE.MeshStandardMaterial({ map: asphaltTex, roughness: 0.82, metalness: 0.05, color: 0xffffff });

    const walkTex = canvasTex(256, 256, (g) => {
      g.fillStyle = '#d9cfc8'; g.fillRect(0, 0, 256, 256);
      for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
        const s = 220 + Math.random() * 25;
        g.fillStyle = `rgb(${s},${s - 8},${s - 14})`; g.fillRect(x * 64 + 2, y * 64 + 2, 60, 60);
      }
      noise(g, 256, 256, 2500, 0.12);
    });
    walkTex.repeat.set(1.2, 12);
    this.sidewalk = new THREE.MeshStandardMaterial({ map: walkTex, roughness: 0.9 });
    this.coin = new THREE.MeshStandardMaterial({ color: 0xffc21a, metalness: 0.9, roughness: 0.22, emissive: 0x6a3b00, emissiveIntensity: 0.35 });
  }

  /** Text sign textures (shop names, adverts) — one material per unique sign. */
  sign(text: string, bg: string, fg: string, font = 'bold 92px "Trebuchet MS", "Arial Black", sans-serif'): THREE.MeshStandardMaterial {
    const key = text + bg + fg;
    let m = this.signCache.get(key);
    if (m) return m;
    const tex = canvasTex(512, 128, (g) => {
      const grd = g.createLinearGradient(0, 0, 0, 128);
      grd.addColorStop(0, bg); grd.addColorStop(1, shade(bg, -0.25));
      g.fillStyle = grd; g.fillRect(0, 0, 512, 128);
      g.strokeStyle = 'rgba(255,255,255,0.55)'; g.lineWidth = 8; g.strokeRect(6, 6, 500, 116);
      g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.lineWidth = 10; g.strokeStyle = 'rgba(0,0,0,0.35)'; g.strokeText(text, 256, 68);
      g.fillStyle = fg; g.fillText(text, 256, 66);
    }, false);
    m = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.5, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.18 });
    this.signCache.set(key, m);
    return m;
  }

  /** Radial soft blob used for slime decals/shadows. */
  static blobTexture(): THREE.CanvasTexture {
    return canvasTex(128, 128, (g) => {
      const grd = g.createRadialGradient(64, 64, 4, 64, 64, 62);
      grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(0.55, 'rgba(255,255,255,0.85)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = grd; g.beginPath(); g.arc(64, 64, 62, 0, Math.PI * 2); g.fill();
    }, false);
  }

  setQuality(level: number) {
    const env = level >= 2 ? 1.0 : 0.6;
    [this.body, this.gloss, this.metal, this.glass, this.asphalt, this.sidewalk, this.coin].forEach((m) => { m.envMapIntensity = m === this.glass ? env * 1.6 : env; m.needsUpdate = true; });
  }
}

export function shade(hex: string, amt: number): string {
  const c = new THREE.Color(hex);
  const hsl = { h: 0, s: 0, l: 0 };
  c.getHSL(hsl);
  c.setHSL(hsl.h, hsl.s, Math.min(1, Math.max(0, hsl.l + amt)));
  return '#' + c.getHexString();
}

export const materials = { instance: null as Materials | null };
export const mats = (): Materials => (materials.instance ??= new Materials());
