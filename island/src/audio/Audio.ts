// Procedural Web Audio: day/night ambience layers (sea, wind, birds, insects, rain), positional SFX, situational music.
import * as THREE from 'three';
export class AudioSys {
  ctx: AudioContext | null = null; master!: GainNode; sfxBus!: GainNode; musicBus!: GainNode; private noise!: AudioBuffer;
  private layers: Record<string, { g: GainNode }> = {}; private listener = new THREE.Vector3(); private yaw = 0; private birdT = 0; private musicT = 30; musicMode: 'calm' | 'tense' | 'raid' | 'none' = 'calm';
  volume = 0.8; musicVol = 0.5;
  init() {
    if (this.ctx) { this.ctx.resume(); return; }
    const C = (window.AudioContext || (window as any).webkitAudioContext); if (!C) return; this.ctx = new C();
    this.master = this.ctx.createGain(); this.master.gain.value = this.volume; this.master.connect(this.ctx.destination);
    this.sfxBus = this.ctx.createGain(); this.sfxBus.connect(this.master); this.musicBus = this.ctx.createGain(); this.musicBus.gain.value = this.musicVol; this.musicBus.connect(this.master);
    const n = this.ctx.sampleRate * 2; this.noise = this.ctx.createBuffer(1, n, this.ctx.sampleRate); const d = this.noise.getChannelData(0); let b = 0; for (let i = 0; i < n; i++) { const w = Math.random() * 2 - 1; b = (b + 0.02 * w) / 1.02; d[i] = w * 0.5 + b * 3; }
    const loop = (name: string, type: BiquadFilterType, f: number, q: number) => { const s = this.ctx!.createBufferSource(); s.buffer = this.noise; s.loop = true; const fl = this.ctx!.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
      const g = this.ctx!.createGain(); g.gain.value = 0; s.connect(fl).connect(g).connect(this.master); s.start(); this.layers[name] = { g }; return fl; };
    const sea = loop('sea', 'lowpass', 420, 0.5); const lfo = this.ctx.createOscillator(); lfo.frequency.value = 0.12; const lg = this.ctx.createGain(); lg.gain.value = 220; lfo.connect(lg).connect(sea.frequency); lfo.start();
    loop('wind', 'bandpass', 600, 0.4); loop('rain', 'highpass', 2500, 0.3); loop('water', 'bandpass', 1400, 0.6);
    // insects: modulated high sine
    const o = this.ctx.createOscillator(); o.frequency.value = 4300; const am = this.ctx.createGain(); am.gain.value = 0; const tr = this.ctx.createOscillator(); tr.frequency.value = 38; const tg = this.ctx.createGain(); tg.gain.value = 0.5;
    tr.connect(tg).connect(am.gain); const ig = this.ctx.createGain(); ig.gain.value = 0; o.connect(am).connect(ig).connect(this.master); o.start(); tr.start(); this.layers.insects = { g: ig };
  }
  setVolumes(v: number, m: number) { this.volume = v; this.musicVol = m; if (this.ctx) { this.master.gain.value = v; this.musicBus.gain.value = m; } }
  setListener(p: THREE.Vector3, yaw: number) { this.listener.copy(p); this.yaw = yaw; }
  ambience(dt: number, o: { seaDist: number; night: number; rain: number; wind: number; waterfall: number; jungle: number; muted: boolean }) {
    if (!this.ctx) return; const set = (k: string, v: number) => this.layers[k]?.g.gain.setTargetAtTime(o.muted ? 0 : v, this.ctx!.currentTime, 0.4);
    set('sea', 0.5 * Math.max(0, 1 - o.seaDist / 160)); set('wind', 0.05 + o.wind * 0.18); set('rain', o.rain * 0.35); set('water', o.waterfall * 0.5); set('insects', o.night * 0.012 * (0.4 + o.jungle));
    this.birdT -= dt; if (this.birdT < 0 && !o.muted) { this.birdT = 0.8 + Math.random() * 3; if (o.night < 0.5 && o.rain < 0.5) this.bird(o.jungle); else if (o.night > 0.6 && Math.random() < 0.3) this.frog(); }
    this.musicT -= dt; if (this.musicT < 0 && !o.muted) { this.musicT = this.musicMode === 'raid' ? 6 : 50 + Math.random() * 70; this.music(); }
  }
  private env(g: GainNode, t: number, a: number, peak: number, d: number) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); }
  private bird(j: number) { const c = this.ctx!, t = c.currentTime; const o = c.createOscillator(), g = c.createGain(), p = c.createStereoPanner(); p.pan.value = Math.random() * 2 - 1;
    const f = 1800 + Math.random() * 2200; o.frequency.setValueAtTime(f, t); const n = 2 + Math.floor(Math.random() * 4);
    for (let i = 0; i < n; i++) { o.frequency.linearRampToValueAtTime(f * (1.3 + Math.random() * 0.4), t + i * 0.12 + 0.05); o.frequency.linearRampToValueAtTime(f, t + i * 0.12 + 0.1); }
    g.gain.value = 0; for (let i = 0; i < n; i++) { g.gain.setValueAtTime(0.0001, t + i * 0.12); g.gain.linearRampToValueAtTime(0.03 * (0.5 + j), t + i * 0.12 + 0.03); g.gain.linearRampToValueAtTime(0.0001, t + i * 0.12 + 0.1); }
    o.connect(g).connect(p).connect(this.master); o.start(t); o.stop(t + n * 0.12 + 0.2); }
  private frog() { const c = this.ctx!, t = c.currentTime; const o = c.createOscillator(); o.type = 'square'; o.frequency.value = 180 + Math.random() * 80; const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 600; const g = c.createGain();
    for (let i = 0; i < 3; i++) this.env(g, t + i * 0.18, 0.01, 0.02, 0.1); o.connect(f).connect(g).connect(this.master); o.start(t); o.stop(t + 0.7); }
  private music() { if (!this.ctx || this.musicMode === 'none') return; const c = this.ctx, t = c.currentTime;
    if (this.musicMode === 'raid') { for (let i = 0; i < 16; i++) this.drum(t + i * 0.375, i % 4 === 0 ? 70 : 110, i % 4 === 0 ? 0.5 : 0.25, this.musicBus); return; }
    const scale = this.musicMode === 'tense' ? [220, 233, 277, 330, 349] : [262, 294, 330, 392, 440, 523]; // marimba-like pentatonic phrase
    for (let i = 0; i < 10; i++) { const f = scale[Math.floor(Math.random() * scale.length)] * (Math.random() < 0.3 ? 0.5 : 1); const st = t + i * 0.42 + Math.random() * 0.05;
      const o = c.createOscillator(); o.type = 'sine'; o.frequency.value = f; const o2 = c.createOscillator(); o2.frequency.value = f * 4; const g = c.createGain(), g2 = c.createGain(); g2.gain.value = 0.15;
      this.env(g, st, 0.005, 0.12, 0.9); o.connect(g); o2.connect(g2).connect(g); g.connect(this.musicBus); o.start(st); o2.start(st); o.stop(st + 1); o2.stop(st + 1); } }
  private drum(t: number, f: number, v: number, bus: AudioNode) { const c = this.ctx!; const o = c.createOscillator(); o.frequency.setValueAtTime(f * 1.6, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.08); const g = c.createGain(); this.env(g, t, 0.003, v, 0.35); o.connect(g).connect(bus); o.start(t); o.stop(t + 0.5); }
  /** positional one-shot. Synthesised per name. */
  play(name: string, pos?: THREE.Vector3, vol = 1) {
    if (!this.ctx) return; const c = this.ctx, t = c.currentTime; let gainV = vol; const p = c.createStereoPanner();
    if (pos) { const dx = pos.x - this.listener.x, dz = pos.z - this.listener.z; const d = Math.hypot(dx, dz); gainV *= 1 / (1 + d * d * 0.004); if (gainV < 0.005) return;
      const ang = Math.atan2(dx, dz) - (this.yaw + Math.PI); p.pan.value = Math.max(-1, Math.min(1, -Math.sin(ang))); }
    const out = c.createGain(); out.gain.value = gainV; p.connect(out).connect(this.sfxBus);
    const noiseHit = (f: number, q: number, dur: number, v: number, type: BiquadFilterType = 'bandpass', delay = 0) => { const s = c.createBufferSource(); s.buffer = this.noise; const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q; const g = c.createGain(); this.env(g, t + delay, 0.004, v, dur); s.connect(fl).connect(g).connect(p); s.start(t + delay, Math.random()); s.stop(t + delay + dur + 0.1); };
    const tone = (f: number, f2: number, dur: number, v: number, type: OscillatorType = 'sine', delay = 0) => { const o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t + delay); o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t + delay + dur); const g = c.createGain(); this.env(g, t + delay, 0.005, v, dur); o.connect(g).connect(p); o.start(t + delay); o.stop(t + delay + dur + 0.1); };
    switch (name) {
      case 'chop': tone(160, 90, 0.12, 0.5, 'triangle'); noiseHit(900, 2, 0.08, 0.5); break;
      case 'hit_wood': tone(130, 70, 0.15, 0.4, 'triangle'); noiseHit(700, 1.5, 0.1, 0.4); break;
      case 'mine': case 'hit_stone': tone(900, 600, 0.06, 0.25, 'square'); noiseHit(3000, 4, 0.08, 0.5); break;
      case 'tree_fall': noiseHit(300, 0.7, 1.4, 0.6, 'lowpass'); tone(80, 40, 0.6, 0.6, 'sine', 1.1); break;
      case 'pickup': tone(660, 990, 0.08, 0.15); break;
      case 'craft': noiseHit(1200, 3, 0.05, 0.3); noiseHit(1500, 3, 0.05, 0.3, 'bandpass', 0.12); tone(520, 780, 0.15, 0.12, 'sine', 0.25); break;
      case 'build': for (let i = 0; i < 3; i++) { tone(200, 110, 0.08, 0.4, 'triangle', i * 0.18); noiseHit(1000, 2, 0.05, 0.3, 'bandpass', i * 0.18); } break;
      case 'swing': noiseHit(1800, 0.8, 0.15, 0.25, 'bandpass'); break;
      case 'bow': tone(140, 90, 0.1, 0.3, 'triangle'); noiseHit(2500, 1, 0.12, 0.2, 'highpass'); break;
      case 'ballista': tone(110, 60, 0.18, 0.5, 'sawtooth'); noiseHit(2000, 1, 0.15, 0.25, 'highpass'); break;
      case 'gun': case 'musket': noiseHit(900, 0.4, 0.5, 1, 'lowpass'); tone(90, 30, 0.4, 0.8, 'sine'); break;
      case 'catapult': tone(70, 40, 0.5, 0.6, 'sawtooth'); noiseHit(500, 0.8, 0.7, 0.5, 'lowpass'); break;
      case 'impact': noiseHit(250, 0.5, 0.6, 0.9, 'lowpass'); tone(60, 30, 0.4, 0.7); break;
      case 'trap': tone(300, 80, 0.2, 0.5, 'square'); noiseHit(800, 1, 0.2, 0.5); break;
      case 'grunt': tone(110 + Math.random() * 40, 70, 0.25, 0.4, 'sawtooth'); break;
      case 'growl': tone(70, 55, 0.9, 0.5, 'sawtooth'); noiseHit(200, 1, 0.9, 0.3, 'lowpass'); break;
      case 'roar': tone(180, 60, 0.9, 0.7, 'sawtooth'); noiseHit(400, 0.6, 0.8, 0.6, 'lowpass'); break;
      case 'animal_die': tone(160, 50, 0.6, 0.4, 'sawtooth'); break;
      case 'raider_alert': tone(300, 520, 0.25, 0.35, 'sawtooth'); tone(520, 300, 0.25, 0.3, 'sawtooth', 0.25); break;
      case 'raider_hurt': tone(260, 150, 0.2, 0.35, 'sawtooth'); break;
      case 'raider_die': tone(240, 80, 0.7, 0.4, 'sawtooth'); break;
      case 'hurt': tone(200, 90, 0.25, 0.4, 'triangle'); noiseHit(400, 1, 0.2, 0.4, 'lowpass'); break;
      case 'eat': noiseHit(1500, 2, 0.06, 0.3); noiseHit(1300, 2, 0.06, 0.3, 'bandpass', 0.15); break;
      case 'drink': tone(400, 700, 0.15, 0.15); tone(450, 750, 0.15, 0.15, 'sine', 0.2); break;
      case 'bell': for (let i = 0; i < 6; i++) { tone(880, 860, 1.2, 0.35, 'sine', i * 0.5); tone(2210, 2200, 0.8, 0.1, 'sine', i * 0.5); } break;
      case 'drums': case 'drums_far': { const v = name === 'drums' ? 0.6 : 0.25; for (let i = 0; i < 12; i++) this.drum(t + i * 0.32 + (i % 3 === 2 ? 0.08 : 0), i % 3 === 0 ? 60 : 90, v, out); break; }
      case 'war_horn': tone(146, 140, 2.2, 0.5, 'sawtooth'); tone(220, 215, 2.2, 0.25, 'sawtooth'); break;
      case 'discover': [523, 659, 784, 1046].forEach((f, i) => tone(f, f, 0.5, 0.12, 'sine', i * 0.12)); break;
      case 'quest': [392, 523, 659].forEach((f, i) => tone(f, f, 0.4, 0.12, 'triangle', i * 0.1)); break;
      case 'click': tone(900, 700, 0.03, 0.08, 'square'); break;
      case 'splash': noiseHit(1200, 0.6, 0.4, 0.4, 'lowpass'); break;
      case 'thunder': noiseHit(120, 0.4, 3, 1, 'lowpass'); break;
      case 'step': noiseHit(600 + Math.random() * 300, 1, 0.06, 0.08, 'bandpass'); break;
      default: tone(440, 440, 0.1, 0.1);
    }
  }
}
export const audio = new AudioSys();
