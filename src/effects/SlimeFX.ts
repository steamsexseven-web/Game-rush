import * as THREE from 'three';
import { Materials } from '../engine/Materials';

const m4 = new THREE.Matrix4(); const q = new THREE.Quaternion(); const e = new THREE.Euler(); const p = new THREE.Vector3(); const s = new THREE.Vector3();
const HIDDEN = new THREE.Matrix4().makeScale(0, 0, 0);

interface Drop { alive: boolean; x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; max: number; size: number; rot: number }
interface Decal { alive: boolean; x: number; z: number; y: number; life: number; max: number; size: number; rot: number; sx: number }
interface Spark { alive: boolean; x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; max: number; size: number; g: number; c: THREE.Color }

/**
 * All slime/goo VFX. Pools are fixed-size (set by the quality profile): nothing is allocated
 * during gameplay, old particles are recycled oldest-first, and everything fades out over its lifetime.
 */
export class SlimeFX {
  private drops: Drop[] = []; private dropMesh: THREE.InstancedMesh;
  private decals: Decal[] = []; private decalMesh: THREE.InstancedMesh; private decalFade: THREE.InstancedBufferAttribute;
  private sparks: Spark[] = []; private sparkGeo: THREE.BufferGeometry; private sparkPoints: THREE.Points;
  private dropCursor = 0; private decalCursor = 0; private sparkCursor = 0;
  readonly dropMat: THREE.MeshPhysicalMaterial; readonly decalMat: THREE.MeshStandardMaterial;
  color = new THREE.Color(0x55e01c);
  rainbow = false;
  private t = 0;

  constructor(scene: THREE.Scene, private maxDrops = 260, private maxDecals = 110, private maxSparks = 360) {
    this.dropMat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.1, clearcoat: 1, emissive: 0x1f6a00, emissiveIntensity: 0.3 });
    this.dropMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 8), this.dropMat, maxDrops);
    this.dropMesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(maxDrops * 3), 3);
    this.dropMesh.frustumCulled = false; this.dropMesh.castShadow = false;
    for (let i = 0; i < maxDrops; i++) { this.dropMesh.setMatrixAt(i, HIDDEN); this.drops.push({ alive: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, max: 1, size: 0.1, rot: 0 }); }
    scene.add(this.dropMesh);

    // glossy goo decals with per-instance fade (custom attribute injected into the standard shader)
    const dg = new THREE.CircleGeometry(1, 18); dg.rotateX(-Math.PI / 2);
    // wobbly edge so puddles are not perfect circles
    const pos = dg.getAttribute('position');
    for (let i = 1; i < pos.count; i++) { const a = Math.atan2(pos.getZ(i), pos.getX(i)); const k = 1 + Math.sin(a * 5) * 0.12 + Math.sin(a * 3 + 1) * 0.1; pos.setXYZ(i, pos.getX(i) * k, 0, pos.getZ(i) * k); }
    this.decalFade = new THREE.InstancedBufferAttribute(new Float32Array(maxDecals), 1);
    dg.setAttribute('aFade', this.decalFade);
    this.decalMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.08, metalness: 0.1, transparent: true, depthWrite: false, alphaMap: Materials.blobTexture(), polygonOffset: true, polygonOffsetFactor: -2 });
    this.decalMat.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aFade; varying float vFade;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvFade = aFade;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vFade;').replace('#include <alphamap_fragment>', '#include <alphamap_fragment>\ndiffuseColor.a *= vFade * 0.85;');
    };
    this.decalMesh = new THREE.InstancedMesh(dg, this.decalMat, maxDecals);
    this.decalMesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(maxDecals * 3), 3);
    this.decalMesh.frustumCulled = false; this.decalMesh.receiveShadow = true; this.decalMesh.renderOrder = 2;
    for (let i = 0; i < maxDecals; i++) { this.decalMesh.setMatrixAt(i, HIDDEN); this.decals.push({ alive: false, x: 0, y: 0, z: 0, life: 0, max: 1, size: 1, rot: 0, sx: 1 }); }
    scene.add(this.decalMesh);

    // sparkles / dust / pickup bursts as additive points
    this.sparkGeo = new THREE.BufferGeometry();
    this.sparkGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(maxSparks * 3), 3));
    this.sparkGeo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(maxSparks * 3), 3));
    this.sparkGeo.setAttribute('size', new THREE.BufferAttribute(new Float32Array(maxSparks), 1));
    this.sparkGeo.setAttribute('alpha', new THREE.BufferAttribute(new Float32Array(maxSparks), 1));
    const sparkMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { scale: { value: 300 } },
      vertexShader: 'attribute float size; attribute float alpha; attribute vec3 color; varying vec3 vC; varying float vA; uniform float scale; void main(){ vC=color; vA=alpha; vec4 mv = modelViewMatrix*vec4(position,1.0); gl_PointSize = size*scale/(-mv.z); gl_Position = projectionMatrix*mv; }',
      fragmentShader: 'varying vec3 vC; varying float vA; void main(){ vec2 d = gl_PointCoord-0.5; float r = length(d); float a = smoothstep(0.5,0.0,r); float star = max(smoothstep(0.08,0.0,abs(d.x))*smoothstep(0.5,0.0,abs(d.y)), smoothstep(0.08,0.0,abs(d.y))*smoothstep(0.5,0.0,abs(d.x))); gl_FragColor = vec4(vC, (a*0.8+star*0.6)*vA); }',
    });
    this.sparkPoints = new THREE.Points(this.sparkGeo, sparkMat); this.sparkPoints.frustumCulled = false;
    for (let i = 0; i < maxSparks; i++) this.sparks.push({ alive: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, max: 1, size: 1, g: 0, c: new THREE.Color() });
    scene.add(this.sparkPoints);
  }

  setColor(hex: number, rainbow = false) { this.color.setHex(hex); this.rainbow = rainbow; }
  private col(): THREE.Color { return this.rainbow ? new THREE.Color().setHSL((this.t * 0.3 + Math.random() * 0.2) % 1, 0.9, 0.55) : this.color; }

  drop(x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number, life = 0.8) {
    const d = this.drops[this.dropCursor]; this.dropCursor = (this.dropCursor + 1) % this.maxDrops;
    Object.assign(d, { alive: true, x, y, z, vx, vy, vz, life, max: life, size, rot: Math.random() * 6 });
    this.dropMesh.setColorAt(this.drops.indexOf(d), this.col());
  }
  decal(x: number, z: number, size: number, life = 2.5, stretch = 1, y = 0.03) {
    const i = this.decalCursor; this.decalCursor = (this.decalCursor + 1) % this.maxDecals;
    Object.assign(this.decals[i], { alive: true, x, z, y, life, max: life, size, rot: Math.random() * 6.28, sx: stretch });
    this.decalMesh.setColorAt(i, this.col());
  }
  spark(x: number, y: number, z: number, color: THREE.ColorRepresentation, n: number, speed = 4, size = 0.5, life = 0.6, gravity = -4) {
    for (let k = 0; k < n; k++) {
      const s2 = this.sparks[this.sparkCursor]; this.sparkCursor = (this.sparkCursor + 1) % this.maxSparks;
      const a = Math.random() * Math.PI * 2, b = Math.random() * Math.PI - Math.PI / 2;
      Object.assign(s2, { alive: true, x, y, z, vx: Math.cos(a) * Math.cos(b) * speed, vy: Math.abs(Math.sin(b)) * speed * 0.8 + speed * 0.3, vz: Math.sin(a) * Math.cos(b) * speed, life: life * (0.6 + Math.random() * 0.6), size: size * (0.6 + Math.random() * 0.8), g: gravity });
      s2.max = s2.life; s2.c.set(color);
    }
  }

  // ---------- composite effects ----------
  runStep(x: number, z: number, speed: number) {
    this.decal(x + (Math.random() - 0.5) * 0.3, z + 0.3, 0.32 + Math.random() * 0.22, 2.2, 1.6);
    if (Math.random() < 0.7) this.drop(x + (Math.random() - 0.5) * 0.6, 0.25, z + 0.4, (Math.random() - 0.5) * 2, 2 + Math.random() * 2, speed * 0.25 + Math.random() * 2, 0.05 + Math.random() * 0.05, 0.5);
  }
  jumpDrops(x: number, y: number, z: number) { for (let i = 0; i < 9; i++) this.drop(x, y + 0.3, z, (Math.random() - 0.5) * 4, Math.random() * 3, (Math.random() - 0.2) * 4, 0.05 + Math.random() * 0.07, 0.6); }
  landSplash(x: number, y: number, z: number, big = false) {
    const n = big ? 22 : 14;
    for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; const sp = 3 + Math.random() * 3; this.drop(x, y + 0.15, z, Math.cos(a) * sp, 2 + Math.random() * 3.5, Math.sin(a) * sp, 0.06 + Math.random() * 0.09, 0.7); }
    this.decal(x, z, big ? 1.5 : 1.1, 3.2, 1, y + 0.03);
    for (let i = 0; i < 5; i++) this.decal(x + (Math.random() - 0.5) * 2.2, z + (Math.random() - 0.5) * 2.2, 0.15 + Math.random() * 0.2, 2.6, 1, y + 0.03);
  }
  slideTrail(x: number, z: number) { this.decal(x, z + 0.4, 0.55, 2.0, 2.4); if (Math.random() < 0.5) this.drop(x + (Math.random() - 0.5) * 0.8, 0.1, z + 0.3, (Math.random() - 0.5) * 3, 1 + Math.random() * 2, 3, 0.05, 0.4); }
  hitBurst(x: number, y: number, z: number) { this.landSplash(x, y, z, true); this.spark(x, y + 0.8, z, 0xffffff, 14, 6, 0.6, 0.5); }
  coinBurst(x: number, y: number, z: number) { this.spark(x, y, z, 0xffd23a, 7, 3.5, 0.45, 0.45, 2); }
  powerBurst(x: number, y: number, z: number, color: number) { this.spark(x, y, z, color, 30, 6, 0.8, 0.8, 0); }
  dust(x: number, z: number) { this.spark(x, 0.3, z, 0xd8c8b8, 3, 1.5, 1.2, 0.8, 0.8); }

  update(dt: number) {
    this.t += dt;
    let anyD = false;
    for (let i = 0; i < this.maxDrops; i++) {
      const d = this.drops[i]; if (!d.alive) continue; anyD = true;
      d.life -= dt;
      if (d.life <= 0) { d.alive = false; this.dropMesh.setMatrixAt(i, HIDDEN); continue; }
      d.vy -= 22 * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt;
      if (d.y < 0.03) { // goo drops stick to the road and become tiny decals
        d.alive = false; this.dropMesh.setMatrixAt(i, HIDDEN);
        if (Math.random() < 0.5) this.decal(d.x, d.z, d.size * 2.4, 1.6);
        continue;
      }
      const k = d.life / d.max; const sz = d.size * (0.6 + 0.4 * k);
      const v = Math.hypot(d.vx, d.vy, d.vz);
      e.set(Math.atan2(d.vz, d.vy), 0, -Math.atan2(d.vx, d.vy)); q.setFromEuler(e);
      m4.compose(p.set(d.x, d.y, d.z), q, s.set(sz, sz * (1 + Math.min(1.2, v * 0.08)), sz));
      this.dropMesh.setMatrixAt(i, m4);
    }
    if (anyD) { this.dropMesh.instanceMatrix.needsUpdate = true; if (this.dropMesh.instanceColor) this.dropMesh.instanceColor.needsUpdate = true; }
    for (let i = 0; i < this.maxDecals; i++) {
      const d = this.decals[i]; if (!d.alive) { this.decalFade.setX(i, 0); continue; }
      d.life -= dt;
      if (d.life <= 0) { d.alive = false; this.decalMesh.setMatrixAt(i, HIDDEN); this.decalFade.setX(i, 0); continue; }
      const k = d.life / d.max; const grow = Math.min(1, (d.max - d.life) * 8);
      e.set(0, d.rot, 0); q.setFromEuler(e);
      m4.compose(p.set(d.x, d.y, d.z), q, s.set(d.size * grow, 1, d.size * grow * d.sx));
      this.decalMesh.setMatrixAt(i, m4);
      this.decalFade.setX(i, Math.min(1, k * 2.2));
    }
    this.decalMesh.instanceMatrix.needsUpdate = true; this.decalFade.needsUpdate = true;
    if (this.decalMesh.instanceColor) this.decalMesh.instanceColor.needsUpdate = true;
    const pa = this.sparkGeo.getAttribute('position') as THREE.BufferAttribute, ca = this.sparkGeo.getAttribute('color') as THREE.BufferAttribute;
    const sa = this.sparkGeo.getAttribute('size') as THREE.BufferAttribute, aa = this.sparkGeo.getAttribute('alpha') as THREE.BufferAttribute;
    for (let i = 0; i < this.maxSparks; i++) {
      const sp = this.sparks[i];
      if (!sp.alive) { aa.setX(i, 0); continue; }
      sp.life -= dt; if (sp.life <= 0) { sp.alive = false; aa.setX(i, 0); continue; }
      sp.vy += sp.g * dt; sp.x += sp.vx * dt; sp.y += sp.vy * dt; sp.z += sp.vz * dt;
      pa.setXYZ(i, sp.x, sp.y, sp.z); ca.setXYZ(i, sp.c.r, sp.c.g, sp.c.b); sa.setX(i, sp.size); aa.setX(i, sp.life / sp.max);
    }
    pa.needsUpdate = ca.needsUpdate = sa.needsUpdate = aa.needsUpdate = true;
    this.dropMat.color.set(0xffffff);
  }
  get activeCount() { return this.drops.filter((d) => d.alive).length + this.decals.filter((d) => d.alive).length + this.sparks.filter((d) => d.alive).length; }
  clear() { this.drops.forEach((d) => (d.alive = false)); this.decals.forEach((d) => (d.alive = false)); this.sparks.forEach((d) => (d.alive = false)); for (let i = 0; i < this.maxDrops; i++) this.dropMesh.setMatrixAt(i, HIDDEN); for (let i = 0; i < this.maxDecals; i++) this.decalMesh.setMatrixAt(i, HIDDEN); this.dropMesh.instanceMatrix.needsUpdate = true; this.decalMesh.instanceMatrix.needsUpdate = true; }
}
