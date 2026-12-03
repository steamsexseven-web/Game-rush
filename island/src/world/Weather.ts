// Weather state machine: clear / cloudy / rain / storm / jungle mist. Drives rain particles, wetness, fog, wind, lightning.
import * as THREE from 'three';
import { mulberry32, lerp } from '../core/rng';
export type WeatherKind = 'clear' | 'cloudy' | 'rain' | 'storm' | 'mist';
export const WEATHER_NAMES: Record<WeatherKind, string> = { clear: 'Ясно', cloudy: 'Облачно', rain: 'Дождь', storm: 'Шторм', mist: 'Туман' };

export class Weather {
  kind: WeatherKind = 'clear'; rain = 0; wet = 0; wind = 0.3; mist = 0; lightning = 0; timer = 240;
  private targetRain = 0; private targetWind = 0.3; private targetMist = 0; private rng = mulberry32(Date.now() & 0xffff);
  drops: THREE.LineSegments; private count = 2400; private pos: Float32Array;
  constructor(scene: THREE.Scene) {
    this.pos = new Float32Array(this.count * 6);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    this.drops = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xaecbe0, transparent: true, opacity: 0, depthWrite: false }));
    this.drops.frustumCulled = false; scene.add(this.drops);
    for (let i = 0; i < this.count; i++) this.resetDrop(i, new THREE.Vector3(), true);
  }
  set(kind: WeatherKind, dur = 200) {
    this.kind = kind; this.timer = dur;
    this.targetRain = kind === 'rain' ? 0.65 : kind === 'storm' ? 1 : 0; this.targetWind = kind === 'storm' ? 1 : kind === 'rain' ? 0.6 : kind === 'cloudy' ? 0.45 : 0.25;
    this.targetMist = kind === 'mist' ? 1 : 0;
  }
  private resetDrop(i: number, c: THREE.Vector3, randomY = false) {
    const x = c.x + (this.rng() - 0.5) * 70, z = c.z + (this.rng() - 0.5) * 70, y = c.y + (randomY ? this.rng() * 40 : 30 + this.rng() * 10);
    const p = this.pos; p[i * 6] = x; p[i * 6 + 1] = y; p[i * 6 + 2] = z; p[i * 6 + 3] = x + this.wind * 0.3; p[i * 6 + 4] = y - 0.9; p[i * 6 + 5] = z;
  }
  update(dt: number, cam: THREE.Vector3, allowChange: boolean, forceKind?: WeatherKind) {
    this.timer -= dt;
    if (allowChange && this.timer <= 0) {
      const r = this.rng(); const k: WeatherKind = forceKind ?? (r < 0.4 ? 'clear' : r < 0.62 ? 'cloudy' : r < 0.82 ? 'rain' : r < 0.9 ? 'storm' : 'mist');
      this.set(k, 150 + this.rng() * 220);
    }
    this.rain = lerp(this.rain, this.targetRain, Math.min(1, dt * 0.15)); this.wind = lerp(this.wind, this.targetWind, Math.min(1, dt * 0.2)); this.mist = lerp(this.mist, this.targetMist, Math.min(1, dt * 0.1));
    this.wet = Math.min(1, Math.max(0, this.wet + (this.rain > 0.2 ? dt * 0.05 : -dt * 0.012)));
    this.lightning = Math.max(0, this.lightning - dt * 3);
    if (this.kind === 'storm' && this.rng() < dt * 0.06) this.lightning = 1;
    const mat = this.drops.material as THREE.LineBasicMaterial; mat.opacity = this.rain * 0.55; this.drops.visible = this.rain > 0.02;
    if (!this.drops.visible) return;
    const n = Math.floor(this.count * Math.min(1, this.rain * 1.1)); const fall = 32 * dt; const p = this.pos;
    for (let i = 0; i < this.count; i++) {
      if (i >= n) { p[i * 6 + 1] = -999; p[i * 6 + 4] = -999; continue; }
      p[i * 6 + 1] -= fall; p[i * 6 + 4] -= fall; p[i * 6] += this.wind * 4 * dt; p[i * 6 + 3] += this.wind * 4 * dt;
      if (p[i * 6 + 1] < cam.y - 12 || Math.abs(p[i * 6] - cam.x) > 40 || Math.abs(p[i * 6 + 2] - cam.z) > 40) this.resetDrop(i, cam);
    }
    (this.drops.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
  }
}
