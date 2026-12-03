// Pooled GPU particles: wood chips, stone dust, blood, splashes, sparks, smoke and embers. One draw call for everything.
import * as THREE from 'three';
const MAX = 2400;
export type FxKind = 'wood' | 'stone' | 'blood' | 'splash' | 'spark' | 'smoke' | 'ember' | 'dust' | 'leaf' | 'muzzle';
const SPEC: Record<FxKind, { col: [number, number, number]; size: [number, number]; life: [number, number]; grav: number; drag: number; up: number; spread: number; additive?: boolean; grow?: number; alpha: number }> = {
  wood: { col: [0.55, 0.38, 0.2], size: [0.06, 0.12], life: [0.5, 0.9], grav: 9, drag: 0.5, up: 3, spread: 3, alpha: 1 },
  stone: { col: [0.62, 0.6, 0.55], size: [0.05, 0.1], life: [0.4, 0.8], grav: 9, drag: 0.5, up: 2.5, spread: 3, alpha: 1 },
  dust: { col: [0.75, 0.7, 0.6], size: [0.4, 0.9], life: [0.8, 1.4], grav: -0.3, drag: 2, up: 0.8, spread: 1.5, grow: 2, alpha: 0.35 },
  blood: { col: [0.45, 0.04, 0.03], size: [0.06, 0.14], life: [0.4, 0.8], grav: 9, drag: 0.8, up: 1.5, spread: 2.5, alpha: 1 },
  splash: { col: [0.85, 0.95, 1], size: [0.08, 0.18], life: [0.4, 0.8], grav: 9, drag: 0.4, up: 4, spread: 2, alpha: 0.8 },
  spark: { col: [1, 0.65, 0.2], size: [0.05, 0.09], life: [0.3, 0.7], grav: 5, drag: 0.6, up: 3, spread: 3, additive: true, alpha: 1 },
  ember: { col: [1, 0.5, 0.15], size: [0.04, 0.08], life: [1.2, 2.4], grav: -1.2, drag: 0.6, up: 1.2, spread: 0.6, additive: true, alpha: 1 },
  smoke: { col: [0.5, 0.5, 0.5], size: [0.6, 1.2], life: [2.5, 4.5], grav: -0.9, drag: 0.8, up: 0.6, spread: 0.4, grow: 1.6, alpha: 0.28 },
  leaf: { col: [0.3, 0.55, 0.18], size: [0.08, 0.14], life: [1.2, 2], grav: 1.6, drag: 1.6, up: 2, spread: 2.5, alpha: 1 },
  muzzle: { col: [0.85, 0.85, 0.85], size: [0.3, 0.6], life: [0.6, 1.2], grav: -0.6, drag: 2.5, up: 0.3, spread: 1, grow: 2.5, alpha: 0.45 },
};
export class FX {
  private geo = new THREE.BufferGeometry(); private pos = new Float32Array(MAX * 3); private col = new Float32Array(MAX * 4); private size = new Float32Array(MAX);
  private vel = new Float32Array(MAX * 3); private life = new Float32Array(MAX); private maxLife = new Float32Array(MAX); private kind: FxKind[] = new Array(MAX); private base = new Float32Array(MAX);
  private next = 0; normal: THREE.Points; add: THREE.Points; private emitters: { p: THREE.Vector3; k: FxKind; rate: number; acc: number; on: () => boolean }[] = [];
  constructor(scene: THREE.Scene) {
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); this.geo.setAttribute('color', new THREE.BufferAttribute(this.col, 4)); this.geo.setAttribute('size', new THREE.BufferAttribute(this.size, 1));
    const mk = (additive: boolean) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, uniforms: { uScale: { value: 600 } },
      vertexShader: `attribute vec4 color; attribute float size; uniform float uScale; varying vec4 vC; void main(){ vC = color; vec4 mv = modelViewMatrix*vec4(position,1.0); gl_PointSize = size*uScale/max(0.1,-mv.z); gl_Position = projectionMatrix*mv; }`,
      fragmentShader: `varying vec4 vC; void main(){ vec2 d = gl_PointCoord-0.5; float r = dot(d,d); if (r>0.25) discard; gl_FragColor = vec4(vC.rgb, vC.a*(1.0-r*4.0)); }` });
    // two point sets sharing buffers would double-draw; instead additive particles live in their own geometry copy
    this.normal = new THREE.Points(this.geo, mk(false)); this.normal.frustumCulled = false; this.normal.renderOrder = 5; scene.add(this.normal);
    this.addGeo.setAttribute('position', new THREE.BufferAttribute(this.apos, 3)); this.addGeo.setAttribute('color', new THREE.BufferAttribute(this.acol, 4)); this.addGeo.setAttribute('size', new THREE.BufferAttribute(this.asize, 1));
    this.add = new THREE.Points(this.addGeo, mk(true)); this.add.frustumCulled = false; this.add.renderOrder = 6; scene.add(this.add);
  }
  private addGeo = new THREE.BufferGeometry(); private apos = new Float32Array(MAX * 3); private acol = new Float32Array(MAX * 4); private asize = new Float32Array(MAX);
  setScale(h: number) { (this.normal.material as THREE.ShaderMaterial).uniforms.uScale.value = h * 0.9; (this.add.material as THREE.ShaderMaterial).uniforms.uScale.value = h * 0.9; }
  burst(k: FxKind, p: THREE.Vector3, n = 10, dir?: THREE.Vector3) {
    const s = SPEC[k];
    for (let i = 0; i < n; i++) { const j = this.next = (this.next + 1) % MAX; this.kind[j] = k;
      this.pos[j * 3] = p.x + (Math.random() - 0.5) * 0.2; this.pos[j * 3 + 1] = p.y + (Math.random() - 0.5) * 0.2; this.pos[j * 3 + 2] = p.z + (Math.random() - 0.5) * 0.2;
      this.vel[j * 3] = (Math.random() - 0.5) * s.spread + (dir?.x ?? 0); this.vel[j * 3 + 1] = Math.random() * s.up + (dir?.y ?? 0); this.vel[j * 3 + 2] = (Math.random() - 0.5) * s.spread + (dir?.z ?? 0);
      this.maxLife[j] = this.life[j] = s.life[0] + Math.random() * (s.life[1] - s.life[0]); this.base[j] = s.size[0] + Math.random() * (s.size[1] - s.size[0]);
      const v = 0.85 + Math.random() * 0.3; this.col[j * 4] = s.col[0] * v; this.col[j * 4 + 1] = s.col[1] * v; this.col[j * 4 + 2] = s.col[2] * v; this.col[j * 4 + 3] = s.alpha; }
  }
  emitter(p: THREE.Vector3, k: FxKind, rate: number, on: () => boolean = () => true) { const e = { p, k, rate, acc: 0, on }; this.emitters.push(e); return e; }
  removeEmitter(e: any) { const i = this.emitters.indexOf(e); if (i >= 0) this.emitters.splice(i, 1); }
  update(dt: number, cam: THREE.Vector3, wind: number) {
    for (const e of this.emitters) { if (!e.on() || e.p.distanceToSquared(cam) > 160 * 160) continue; e.acc += e.rate * dt; while (e.acc >= 1) { e.acc -= 1; this.burst(e.k, e.p, 1); } }
    let a = 0; const ap = this.apos, ac = this.acol, as = this.asize;
    for (let j = 0; j < MAX; j++) {
      if (this.life[j] <= 0) { this.size[j] = 0; continue; } const s = SPEC[this.kind[j]];
      this.life[j] -= dt; const t = 1 - this.life[j] / this.maxLife[j]; const dr = Math.exp(-s.drag * dt);
      this.vel[j * 3] = this.vel[j * 3] * dr + wind * (s.grav < 0 ? 1.2 : 0.2) * dt; this.vel[j * 3 + 1] = this.vel[j * 3 + 1] * dr - s.grav * dt; this.vel[j * 3 + 2] *= dr;
      this.pos[j * 3] += this.vel[j * 3] * dt; this.pos[j * 3 + 1] += this.vel[j * 3 + 1] * dt; this.pos[j * 3 + 2] += this.vel[j * 3 + 2] * dt;
      const sz = this.base[j] * (1 + (s.grow ?? 0) * t); const alpha = s.alpha * (t < 0.1 ? t * 10 : 1 - Math.max(0, (t - 0.6) / 0.4));
      if (s.additive) { ap[a * 3] = this.pos[j * 3]; ap[a * 3 + 1] = this.pos[j * 3 + 1]; ap[a * 3 + 2] = this.pos[j * 3 + 2]; ac[a * 4] = this.col[j * 4]; ac[a * 4 + 1] = this.col[j * 4 + 1]; ac[a * 4 + 2] = this.col[j * 4 + 2]; ac[a * 4 + 3] = alpha; as[a] = sz; a++; this.size[j] = 0; }
      else { this.size[j] = sz; this.col[j * 4 + 3] = alpha; }
    }
    for (let i = a; i < MAX; i++) as[i] = 0;
    this.geo.attributes.position.needsUpdate = true; (this.geo.attributes.color as THREE.BufferAttribute).needsUpdate = true; this.geo.attributes.size.needsUpdate = true;
    this.addGeo.attributes.position.needsUpdate = true; (this.addGeo.attributes.color as THREE.BufferAttribute).needsUpdate = true; this.addGeo.attributes.size.needsUpdate = true;
    this.addGeo.setDrawRange(0, Math.max(1, a));
  }
}
