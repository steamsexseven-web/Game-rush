import * as THREE from 'three';

/** Procedural horror soundscape with HRTF 3D panning. All sounds are synthesized (no assets). */
export class Audio {
  ctx: AudioContext | null = null;
  private master!: GainNode; private sfx!: GainNode; private amb!: GainNode;
  private noise!: AudioBuffer;
  private heart = 0; private heartT = 0; private ambT = 4; private breathNode: { g: GainNode; p: PannerNode } | null = null;
  private siren: OscillatorNode | null = null;
  volume = 0.9;
  unlock() {
    if (this.ctx) { if (this.ctx.state !== 'running') this.ctx.resume(); return; }
    const AC = window.AudioContext || (window as any).webkitAudioContext; if (!AC) return;
    const c = (this.ctx = new AC());
    this.master = c.createGain(); this.master.gain.value = this.volume;
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 5;
    // cheap reverb: feedback delay network gives the hollow building feel
    const verbIn = c.createGain(); verbIn.gain.value = 0.35;
    const d1 = c.createDelay(); d1.delayTime.value = 0.097; const d2 = c.createDelay(); d2.delayTime.value = 0.143;
    const fb = c.createGain(); fb.gain.value = 0.55; const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2400;
    verbIn.connect(d1); d1.connect(d2); d2.connect(lp); lp.connect(fb); fb.connect(d1); lp.connect(comp);
    this.master.connect(comp).connect(c.destination); this.master.connect(verbIn);
    this.sfx = c.createGain(); this.sfx.connect(this.master);
    this.amb = c.createGain(); this.amb.gain.value = 0.5; this.amb.connect(this.master);
    this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const d = this.noise.getChannelData(0); let b = 0; for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; b = 0.98 * b + 0.02 * w; d[i] = w * 0.5 + b * 4; }
    this.startAmbience();
  }
  setVolume(v: number) { this.volume = v; if (this.ctx) this.master.gain.setTargetAtTime(v, this.ctx.currentTime, 0.1); }
  suspend(s: boolean) { if (!this.ctx) return; s ? this.ctx.suspend() : this.ctx.resume(); }

  /** Keep the listener on the camera. */
  listen(cam: THREE.Camera) {
    if (!this.ctx) return; const l = this.ctx.listener; const p = cam.position;
    const f = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion), u = new THREE.Vector3(0, 1, 0).applyQuaternion(cam.quaternion);
    if (l.positionX) { l.positionX.value = p.x; l.positionY.value = p.y; l.positionZ.value = p.z; l.forwardX.value = f.x; l.forwardY.value = f.y; l.forwardZ.value = f.z; l.upX.value = u.x; l.upY.value = u.y; l.upZ.value = u.z; }
    else { (l as any).setPosition(p.x, p.y, p.z); (l as any).setOrientation(f.x, f.y, f.z, u.x, u.y, u.z); }
  }
  private panner(p: THREE.Vector3, ref = 2, max = 40): PannerNode {
    const pn = this.ctx!.createPanner(); pn.panningModel = 'HRTF'; pn.distanceModel = 'inverse'; pn.refDistance = ref; pn.maxDistance = max; pn.rolloffFactor = 1.4;
    pn.positionX.value = p.x; pn.positionY.value = p.y; pn.positionZ.value = p.z; pn.connect(this.sfx); return pn;
  }
  private nz(out: AudioNode, t: number, dur: number, vol: number, type: BiquadFilterType, f0: number, f1: number, q = 1, attack = 0.005) {
    const c = this.ctx!; const s = c.createBufferSource(); s.buffer = this.noise; const f = c.createBiquadFilter(); f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(out); s.start(t, Math.random()); s.stop(t + dur + 0.05);
  }
  private tone(out: AudioNode, t: number, type: OscillatorType, f0: number, f1: number, dur: number, vol: number, attack = 0.01) {
    const c = this.ctx!; const o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(10, f1), t + dur);
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(out); o.start(t); o.stop(t + dur + 0.05);
  }
  private get ok() { return !!this.ctx && this.ctx.state === 'running'; }

  private startAmbience() {
    const c = this.ctx!;
    // low drone: detuned saws through a slowly breathing low-pass
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 180; lp.Q.value = 4; lp.connect(this.amb);
    const lfo = c.createOscillator(); lfo.frequency.value = 0.05; const lg = c.createGain(); lg.gain.value = 90; lfo.connect(lg).connect(lp.frequency); lfo.start();
    for (const f of [41.2, 41.7, 61.8, 82.1]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; const g = c.createGain(); g.gain.value = 0.05; o.connect(g).connect(lp); o.start(); }
    // wind through broken windows
    const s = c.createBufferSource(); s.buffer = this.noise; s.loop = true; const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 420; bp.Q.value = 0.8;
    const wl = c.createOscillator(); wl.frequency.value = 0.09; const wg = c.createGain(); wg.gain.value = 260; wl.connect(wg).connect(bp.frequency); wl.start();
    const g = c.createGain(); g.gain.value = 0.05; s.connect(bp).connect(g).connect(this.amb); s.start();
    // fluorescent buzz
    const hum = c.createOscillator(); hum.type = 'square'; hum.frequency.value = 100; const hf = c.createBiquadFilter(); hf.type = 'bandpass'; hf.frequency.value = 1200; hf.Q.value = 6; const hg = c.createGain(); hg.gain.value = 0.006; hum.connect(hf).connect(hg).connect(this.amb); hum.start();
  }

  footstep(surface: string, run: boolean, crouch: boolean) {
    if (!this.ok) return; const t = this.ctx!.currentTime; const v = (run ? 0.5 : crouch ? 0.08 : 0.22) * (0.8 + Math.random() * 0.4);
    const bright = surface === 'tile' ? 3200 : surface === 'wood' ? 1400 : surface === 'concrete' ? 1800 : 900;
    this.nz(this.sfx, t, 0.09, v, 'bandpass', bright, bright * 0.5, 1.2); this.tone(this.sfx, t, 'sine', 120, 50, 0.08, v * 0.6);
    if (surface === 'water') this.nz(this.sfx, t + 0.02, 0.25, v * 0.8, 'bandpass', 2600, 800, 3);
  }
  monsterStep(p: THREE.Vector3, run: boolean) {
    if (!this.ok) return; const t = this.ctx!.currentTime; const pn = this.panner(p, 2.5);
    this.tone(pn, t, 'sine', 70, 30, 0.22, run ? 0.9 : 0.55); this.nz(pn, t, 0.18, run ? 0.45 : 0.25, 'lowpass', 900, 150);
    if (Math.random() < 0.3) this.nz(pn, t + 0.05, 0.4, 0.15, 'bandpass', 300, 200, 6); // bone creak / drag
  }
  /** Ragged breathing loop that follows the monster. */
  breath(p: THREE.Vector3, on: boolean, t: number) {
    if (!this.ok) return;
    if (!this.breathNode && on) {
      const c = this.ctx!; const s = c.createBufferSource(); s.buffer = this.noise; s.loop = true;
      const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 700; f.Q.value = 2; const g = c.createGain(); g.gain.value = 0;
      const pn = this.panner(p, 1.5, 25); s.connect(f).connect(g).connect(pn); s.start(); this.breathNode = { g, p: pn };
    }
    if (this.breathNode) {
      const k = Math.max(0, Math.sin(t * 2.6)) ** 3 * (on ? 0.5 : 0);
      this.breathNode.g.gain.setTargetAtTime(k, this.ctx!.currentTime, 0.05);
      this.breathNode.p.positionX.value = p.x; this.breathNode.p.positionY.value = 2.2; this.breathNode.p.positionZ.value = p.z;
    }
  }
  screech(p: THREE.Vector3) {
    if (!this.ok) return; const t = this.ctx!.currentTime; const pn = this.panner(p, 4);
    for (const f of [520, 690, 830]) this.tone(pn, t, 'sawtooth', f, f * 0.6, 1.2, 0.12, 0.02);
    this.nz(pn, t, 1.2, 0.5, 'bandpass', 2500, 900, 2);
  }
  scream() {
    if (!this.ctx) return; const t = this.ctx.currentTime;
    for (const f of [380, 507, 760, 1013]) this.tone(this.sfx, t, 'sawtooth', f * 1.3, f * 0.5, 1.6, 0.3, 0.005);
    this.nz(this.sfx, t, 1.6, 1.0, 'highpass', 900, 3000, 0.7, 0.002); this.tone(this.sfx, t, 'sine', 60, 25, 1.4, 1.0, 0.002);
  }
  door(p: THREE.Vector3, slam: boolean) {
    if (!this.ok) return; const t = this.ctx!.currentTime; const pn = this.panner(p, 2);
    const c = this.ctx!; const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(140, t);
    const lfo = c.createOscillator(); lfo.frequency.value = 24; const lg = c.createGain(); lg.gain.value = 60; lfo.connect(lg).connect(o.frequency);
    const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 900; f.Q.value = 8; const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.25, t + 0.1); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.9);
    o.frequency.linearRampToValueAtTime(220, t + 0.9); o.connect(f).connect(g).connect(pn); o.start(t); lfo.start(t); o.stop(t + 1); lfo.stop(t + 1);
    if (slam) { this.tone(pn, t + 0.05, 'sine', 90, 40, 0.4, 0.9); this.nz(pn, t + 0.05, 0.35, 0.8, 'lowpass', 2000, 200); }
  }
  pickup() { if (!this.ok) return; const t = this.ctx!.currentTime; [392, 466, 587].forEach((f, i) => this.tone(this.sfx, t + i * 0.08, 'triangle', f, f, 0.6, 0.08)); }
  click() { if (!this.ok) return; const t = this.ctx!.currentTime; this.nz(this.sfx, t, 0.03, 0.3, 'highpass', 3000, 5000); }
  paper() { if (!this.ok) return; const t = this.ctx!.currentTime; for (let i = 0; i < 4; i++) this.nz(this.sfx, t + i * 0.05, 0.08, 0.12, 'highpass', 2500, 6000); }
  locked() { if (!this.ok) return; const t = this.ctx!.currentTime; for (let i = 0; i < 3; i++) { this.tone(this.sfx, t + i * 0.09, 'square', 180, 160, 0.05, 0.08); this.nz(this.sfx, t + i * 0.09, 0.05, 0.2, 'bandpass', 1500, 800, 3); } }
  powerOn() {
    if (!this.ok) return; const c = this.ctx!; const t = c.currentTime;
    this.tone(this.sfx, t, 'sine', 40, 50, 0.6, 0.9, 0.002); this.nz(this.sfx, t, 0.5, 0.6, 'lowpass', 3000, 200);
    this.tone(this.sfx, t + 0.3, 'sawtooth', 30, 100, 3, 0.15, 1.5);
    this.siren = c.createOscillator(); this.siren.type = 'triangle'; const sg = c.createGain(); sg.gain.value = 0.05;
    const lfo = c.createOscillator(); lfo.frequency.value = 0.5; const lg = c.createGain(); lg.gain.value = 220; lfo.connect(lg).connect(this.siren.frequency); this.siren.frequency.value = 620;
    this.siren.connect(sg).connect(this.sfx); this.siren.start(t + 2); lfo.start(t + 2);
  }
  stopSiren() { try { this.siren?.stop(); } catch { /* */ } this.siren = null; }
  /** Heartbeat speeds up and gets louder as the monster gets closer. */
  heartbeat(dt: number, fear: number) {
    if (!this.ok || fear < 0.15) return; this.heartT -= dt;
    if (this.heartT <= 0) { this.heartT = 1.1 - fear * 0.65; const t = this.ctx!.currentTime; const v = 0.25 + fear * 0.6; this.tone(this.sfx, t, 'sine', 62, 38, 0.15, v); this.tone(this.sfx, t + 0.18, 'sine', 55, 35, 0.15, v * 0.7); }
    void this.heart;
  }
  /** Random distant events: bangs, creaks, whispers, drips. */
  ambience(dt: number, near: THREE.Vector3, zone: string) {
    if (!this.ok) return; this.ambT -= dt; if (this.ambT > 0) return;
    this.ambT = 6 + Math.random() * 12;
    const t = this.ctx!.currentTime; const a = Math.random() * Math.PI * 2, r = 8 + Math.random() * 14;
    const p = new THREE.Vector3(near.x + Math.cos(a) * r, 1.5, near.z + Math.sin(a) * r); const pn = this.panner(p, 3);
    const k = Math.random();
    if (k < 0.3) { this.tone(pn, t, 'sine', 70, 35, 0.6, 0.5); this.nz(pn, t, 0.5, 0.3, 'lowpass', 800, 100); }
    else if (k < 0.55) { for (let i = 0; i < 5; i++) this.nz(pn, t + i * 0.13 + Math.random() * 0.05, 0.15, 0.08, 'bandpass', 600 + Math.random() * 500, 400, 9); }
    else if (k < 0.8) { // whisper: formant-filtered breathy noise
      for (let i = 0; i < 6; i++) this.nz(pn, t + i * 0.18, 0.2, 0.05, 'bandpass', [800, 1200, 2400, 600][i % 4], 700, 12);
    } else { this.tone(pn, t, 'sine', 1800, 1200, 0.15, 0.08); }
    if (zone === 'showers' || zone === 'basement') for (let i = 0; i < 4; i++) this.tone(this.sfx, t + 0.5 + i * 0.9, 'sine', 1600 + Math.random() * 400, 900, 0.06, 0.05);
  }
}
