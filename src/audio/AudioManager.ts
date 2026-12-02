/**
 * Fully procedural Web Audio sound system: every SFX and the music are synthesized at runtime,
 * so there are no licensing questions and zero download size. Separate master / music / sfx buses.
 */
type Sfx = 'jump' | 'springJump' | 'land' | 'slide' | 'coin' | 'gem' | 'powerup' | 'hit' | 'crash' | 'roar' | 'pigStep'
  | 'click' | 'whoosh' | 'shield' | 'horn' | 'letter' | 'mission' | 'splash';

export class AudioManager {
  ctx: AudioContext | null = null;
  private master!: GainNode; private music!: GainNode; private sfx!: GainNode; private tension!: GainNode;
  private noiseBuf!: AudioBuffer;
  private musicOn = false; private step = 0; private nextTime = 0; private timer: number | undefined;
  private lastPlay = new Map<Sfx, number>();
  private coinPitch = 0; private coinT = 0;
  tensionLevel = 0; tempo = 118;
  volumes = { master: 0.8, music: 0.6, sfx: 0.9 };

  /** Must be called from a user gesture (mobile autoplay policy). */
  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || (window as any).webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    const comp = this.ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 4;
    this.master.connect(comp).connect(this.ctx.destination);
    this.music = this.ctx.createGain(); this.music.connect(this.master);
    this.tension = this.ctx.createGain(); this.tension.gain.value = 0; this.tension.connect(this.music);
    this.sfx = this.ctx.createGain(); this.sfx.connect(this.master);
    const len = this.ctx.sampleRate;
    this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.applyVolumes();
  }
  setVolumes(v: Partial<typeof this.volumes>) { Object.assign(this.volumes, v); this.applyVolumes(); }
  private applyVolumes() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(this.volumes.master, t, 0.05);
    this.music.gain.setTargetAtTime(this.volumes.music * 0.55, t, 0.05);
    this.sfx.gain.setTargetAtTime(this.volumes.sfx, t, 0.05);
  }
  pauseAll(p: boolean) { if (!this.ctx) return; p ? this.ctx.suspend() : this.ctx.resume(); }

  private osc(type: OscillatorType, f0: number, f1: number, t0: number, dur: number, vol: number, out: AudioNode = this.sfx, curve: 'exp' | 'lin' = 'exp') {
    const c = this.ctx!;
    const o = c.createOscillator(); const g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t0);
    if (curve === 'exp') o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + dur);
    else o.frequency.linearRampToValueAtTime(f1, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g).connect(out); o.start(t0); o.stop(t0 + dur + 0.05);
  }
  private noise(t0: number, dur: number, vol: number, type: BiquadFilterType, f0: number, f1: number, q = 1, out: AudioNode = this.sfx) {
    const c = this.ctx!;
    const s = c.createBufferSource(); s.buffer = this.noiseBuf;
    const f = c.createBiquadFilter(); f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(f0, t0); f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t0 + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(vol, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    s.connect(f).connect(g).connect(out); s.start(t0, Math.random() * 0.5); s.stop(t0 + dur + 0.05);
  }
  /** Distance-based attenuation + stereo pan for positional sounds (traffic, Turbo Pig). */
  private spatial(pan: number, dist: number): AudioNode {
    const c = this.ctx!;
    const p = c.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan));
    const g = c.createGain(); g.gain.value = 1 / (1 + Math.max(0, dist) * 0.08);
    p.connect(g).connect(this.sfx);
    return p;
  }

  play(name: Sfx, opts: { pan?: number; dist?: number } = {}) {
    const c = this.ctx; if (!c || c.state !== 'running') return;
    const t = c.currentTime;
    // anti-spam: identical sounds closer than 35 ms are merged
    const last = this.lastPlay.get(name) ?? -1;
    if (t - last < 0.035) return;
    this.lastPlay.set(name, t);
    const out = opts.pan !== undefined || opts.dist !== undefined ? this.spatial(opts.pan ?? 0, opts.dist ?? 0) : this.sfx;
    switch (name) {
      case 'jump': this.osc('sine', 260, 720, t, 0.22, 0.32, out); this.noise(t, 0.12, 0.08, 'bandpass', 1800, 600, 3, out); break;
      case 'springJump': this.osc('square', 180, 1200, t, 0.35, 0.16, out); this.osc('sine', 400, 1600, t + 0.05, 0.3, 0.2, out); break;
      case 'land': this.osc('sine', 180, 60, t, 0.18, 0.4, out); this.noise(t, 0.16, 0.22, 'lowpass', 1400, 200, 1, out); break;
      case 'splash': this.noise(t, 0.3, 0.25, 'bandpass', 2400, 500, 2, out); break;
      case 'slide': this.noise(t, 0.4, 0.22, 'bandpass', 600, 2400, 2, out); break;
      case 'whoosh': this.noise(t, 0.16, 0.12, 'bandpass', 900, 2600, 1.5, out); break;
      case 'coin': {
        if (t - this.coinT > 0.6) this.coinPitch = 0;
        this.coinT = t; this.coinPitch = Math.min(this.coinPitch + 1, 12);
        const f = 1046 * Math.pow(2, (this.coinPitch % 13) / 24);
        this.osc('triangle', f, f, t, 0.12, 0.18, out, 'lin'); this.osc('sine', f * 1.5, f * 1.5, t + 0.05, 0.18, 0.14, out, 'lin');
        break;
      }
      case 'gem': [1318, 1568, 2093, 2637].forEach((f, i) => this.osc('sine', f, f, t + i * 0.06, 0.3, 0.16, out, 'lin')); break;
      case 'letter': [784, 988, 1175].forEach((f, i) => this.osc('triangle', f, f, t + i * 0.07, 0.25, 0.18, out, 'lin')); break;
      case 'powerup': [523, 659, 784, 1046, 1318].forEach((f, i) => this.osc('square', f, f * 1.01, t + i * 0.055, 0.16, 0.08, out, 'lin')); break;
      case 'shield': this.osc('sine', 300, 900, t, 0.5, 0.2, out); this.noise(t, 0.5, 0.08, 'highpass', 3000, 6000, 1, out); break;
      case 'mission': [659, 784, 1046, 1318, 1046, 1318].forEach((f, i) => this.osc('triangle', f, f, t + i * 0.09, 0.22, 0.15, out, 'lin')); break;
      case 'hit': this.osc('sine', 200, 50, t, 0.3, 0.5, out); this.noise(t, 0.25, 0.35, 'lowpass', 2500, 300, 1, out); break;
      case 'crash': this.osc('sawtooth', 160, 40, t, 0.6, 0.35, out); this.noise(t, 0.7, 0.5, 'lowpass', 4000, 150, 0.7, out); break;
      case 'roar': {
        const o = c.createOscillator(); const lfo = c.createOscillator(); const lg = c.createGain(); const f = c.createBiquadFilter(); const g = c.createGain();
        o.type = 'sawtooth'; o.frequency.setValueAtTime(95, t); o.frequency.linearRampToValueAtTime(70, t + 1.1);
        lfo.frequency.value = 23; lg.gain.value = 18; lfo.connect(lg).connect(o.frequency);
        f.type = 'lowpass'; f.frequency.setValueAtTime(500, t); f.frequency.linearRampToValueAtTime(1400, t + 0.3); f.frequency.linearRampToValueAtTime(300, t + 1.2);
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.45, t + 0.08); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.25);
        o.connect(f).connect(g).connect(out); o.start(t); lfo.start(t); o.stop(t + 1.3); lfo.stop(t + 1.3);
        this.noise(t, 1.1, 0.18, 'bandpass', 700, 300, 1.2, out);
        break;
      }
      case 'pigStep': this.osc('sine', 90, 40, t, 0.16, 0.35, out); break;
      case 'horn': this.osc('square', 392, 392, t, 0.35, 0.06, out, 'lin'); this.osc('square', 494, 494, t, 0.35, 0.05, out, 'lin'); break;
      case 'click': this.osc('sine', 900, 600, t, 0.06, 0.15, out); break;
    }
  }

  // ---------------- music: lookahead step sequencer -----------------
  startMusic() {
    if (!this.ctx || this.musicOn) return;
    this.musicOn = true; this.step = 0; this.nextTime = this.ctx.currentTime + 0.1;
    const tick = () => {
      if (!this.musicOn || !this.ctx) return;
      while (this.nextTime < this.ctx.currentTime + 0.15) { this.scheduleStep(this.step, this.nextTime); this.nextTime += 60 / this.tempo / 4; this.step++; }
      this.timer = window.setTimeout(tick, 40);
    };
    tick();
  }
  stopMusic() { this.musicOn = false; clearTimeout(this.timer); }
  setTension(v: number) {
    this.tensionLevel = v;
    if (this.ctx) this.tension.gain.setTargetAtTime(Math.min(1, v) * 0.9, this.ctx.currentTime, 0.4);
  }
  private scheduleStep(s: number, t: number) {
    const bar = Math.floor(s / 16) % 4; const i = s % 16;
    const roots = [45, 41, 48, 43]; // A, F, C, G (minor-ish, energetic)
    const midi = (n: number) => 440 * Math.pow(2, (n - 69) / 12);
    const root = roots[bar];
    // drums
    if (i % 4 === 0) { this.osc('sine', 150, 45, t, 0.18, 0.55, this.music); }
    if (i % 8 === 4) this.noise(t, 0.14, 0.32, 'bandpass', 1800, 900, 0.8, this.music);
    if (i % 2 === 1) this.noise(t, 0.04, 0.09, 'highpass', 7000, 9000, 1, this.music);
    // bass
    if ([0, 3, 6, 8, 10, 14].includes(i)) this.osc('triangle', midi(root - 12 + (i === 10 ? 7 : 0)), midi(root - 12), t, 0.2, 0.3, this.music, 'lin');
    // plucky chord stabs
    if (i === 2 || i === 7 || i === 12) [0, 3, 7].forEach((iv) => this.osc('square', midi(root + 12 + iv + (bar === 2 ? 1 : 0)), midi(root + 12 + iv), t, 0.12, 0.035, this.music, 'lin'));
    // lead hook
    const hook = [0, null, 7, null, 10, 12, null, 10, 7, null, 5, null, 3, 5, null, null];
    const n = hook[i];
    if (n !== null && bar % 2 === 1) this.osc('triangle', midi(root + 24 + n), midi(root + 24 + n), t, 0.14, 0.07, this.music, 'lin');
    // tension layer (Turbo Pig close / chase events): driving 16ths + low growl
    if (this.tensionLevel > 0.05) {
      this.osc('sawtooth', midi(root), midi(root), t, 0.09, 0.05, this.tension, 'lin');
      if (i % 4 === 2) this.noise(t, 0.08, 0.18, 'lowpass', 900, 200, 1, this.tension);
    }
  }
  vibrate(ms: number | number[]) { try { navigator.vibrate?.(ms); } catch { /* not supported */ } }
}
export const audio = new AudioManager();
