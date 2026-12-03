// Sky dome (Preetham), sun/moon lights, stars, drifting clouds, day-night colour grading and weather influence.
import * as THREE from 'three';
import { Sky as SkyObj } from 'three/examples/jsm/objects/Sky.js';
import { cloudTex } from '../engine/Textures';
import { mulberry32, smoothstep, lerp } from '../core/rng';

export class SkySystem {
  sky = new SkyObj(); sun = new THREE.DirectionalLight(0xfff1d6, 3.2); hemi = new THREE.HemisphereLight(0xbfe3ff, 0x4a5a2a, 1.1);
  moon = new THREE.DirectionalLight(0x8fa8ff, 0); stars: THREE.Points; clouds = new THREE.Group(); sunDir = new THREE.Vector3();
  fogColor = new THREE.Color(); skyColor = new THREE.Color(); night = 0; cloudCover = 0.35; private cloudMats: THREE.SpriteMaterial[] = [];
  constructor(private scene: THREE.Scene, shadowSize = 2048) {
    this.sky.scale.setScalar(4500); scene.add(this.sky);
    const u = this.sky.material.uniforms; u.turbidity.value = 3.2; u.rayleigh.value = 1.25; u.mieCoefficient.value = 0.004; u.mieDirectionalG.value = 0.82;
    this.sun.castShadow = shadowSize > 0; this.sun.shadow.mapSize.set(shadowSize || 512, shadowSize || 512);
    const cam = this.sun.shadow.camera; cam.left = -70; cam.right = 70; cam.top = 70; cam.bottom = -70; cam.near = 1; cam.far = 400;
    this.sun.shadow.bias = -0.0004; this.sun.shadow.normalBias = 0.6;
    scene.add(this.sun, this.sun.target, this.hemi, this.moon, this.moon.target);
    const r = mulberry32(3); const sp: number[] = [];
    for (let i = 0; i < 2200; i++) { const t = r() * Math.PI * 2, p = Math.acos(r() * 0.95); sp.push(Math.sin(p) * Math.cos(t) * 4000, Math.cos(p) * 4000, Math.sin(p) * Math.sin(t) * 4000); }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
    this.stars = new THREE.Points(sg, new THREE.PointsMaterial({ size: 2.2, sizeAttenuation: false, color: 0xffffff, transparent: true, opacity: 0, fog: false, depthWrite: false }));
    scene.add(this.stars);
    const ct = cloudTex();
    for (let i = 0; i < 46; i++) {
      const m = new THREE.SpriteMaterial({ map: ct, transparent: true, depthWrite: false, fog: false, opacity: 0.9 }); this.cloudMats.push(m);
      const s = new THREE.Sprite(m); const a = r() * Math.PI * 2, d = 600 + r() * 1700; s.position.set(Math.cos(a) * d, 220 + r() * 160, Math.sin(a) * d);
      const k = 260 + r() * 420; s.scale.set(k, k * 0.5, 1); this.clouds.add(s);
    }
    scene.add(this.clouds);
  }
  /** t = 0..1 time of day (0.25 sunrise, 0.5 noon, 0.75 sunset) */
  update(t: number, center: THREE.Vector3, dt: number, rain: number, fogBoost: number, scene: THREE.Scene) {
    const ang = (t - 0.25) * Math.PI * 2; // 0 at sunrise
    this.sunDir.set(Math.cos(ang) * 0.85, Math.sin(ang), 0.35).normalize();
    const elev = this.sunDir.y; const day = smoothstep(-0.12, 0.18, elev); this.night = 1 - day;
    const sunPos = this.sunDir.clone().multiplyScalar(4000);
    this.sky.material.uniforms.sunPosition.value.copy(sunPos);
    this.sky.material.uniforms.rayleigh.value = lerp(1.25, 3.2, smoothstep(0.35, 0.02, elev)) * (1 - rain * 0.5);
    this.sky.material.uniforms.turbidity.value = 3.2 + rain * 10;
    const golden = smoothstep(0.35, 0.03, elev) * day;
    this.sun.color.setRGB(1, lerp(0.96, 0.62, golden), lerp(0.88, 0.38, golden));
    this.sun.intensity = 3.1 * day * (1 - rain * 0.6);
    this.sun.position.copy(center).addScaledVector(this.sunDir, 200); this.sun.target.position.copy(center);
    const mdir = this.sunDir.clone().negate(); this.moon.intensity = 0.55 * this.night; this.moon.position.copy(center).addScaledVector(mdir, 200); this.moon.target.position.copy(center);
    this.hemi.intensity = lerp(0.28, 1.05, day) * (1 - rain * 0.3);
    this.hemi.color.setRGB(lerp(0.32, 0.75, day), lerp(0.4, 0.89, day), lerp(0.7, 1, day));
    (this.stars.material as THREE.PointsMaterial).opacity = this.night * (1 - rain);
    // horizon fog colour
    const dayFog = new THREE.Color('#bfe0f0').lerp(new THREE.Color('#ffc58f'), golden * 0.7);
    this.fogColor.copy(dayFog).lerp(new THREE.Color('#0c1626'), this.night).lerp(new THREE.Color('#8a96a0').multiplyScalar(1 - this.night * 0.8), rain * 0.7);
    this.skyColor.set('#8fcaf5').lerp(new THREE.Color('#ffb98a'), golden * 0.5).lerp(new THREE.Color('#0a1222'), this.night);
    const fog = scene.fog as THREE.FogExp2; fog.color.copy(this.fogColor); fog.density = (0.0016 + rain * 0.0035 + fogBoost * 0.006) * (1 + this.night * 0.6);
    this.clouds.position.set(center.x * 0.9, 0, center.z * 0.9);
    this.clouds.rotation.y += dt * 0.002;
    const cc = Math.min(1, this.cloudCover + rain * 0.7);
    this.cloudMats.forEach((m, i) => { m.opacity = (i / this.cloudMats.length < cc ? 0.92 : 0.0) * (1 - this.night * 0.75);
      m.color.setRGB(lerp(1, 0.45, rain), lerp(1, 0.48, rain), lerp(1, 0.52, rain)).lerp(new THREE.Color('#ffae7a'), golden * 0.5).multiplyScalar(1 - this.night * 0.8); });
  }
}
