import * as THREE from 'three';

/**
 * Procedural Web Audio: no audio files to license or download.
 * - Ambient: 60/120 Hz mains hum + fluorescent buzz + room tone, level follows proximity to lit fixtures.
 * - Spatial (HRTF PannerNodes): creature breathing/clicks/shriek, door mechanism, bottle smash, distant knocks.
 * - Player: carpet-muffled footsteps, breathing when exhausted.
 */
export class AudioManager {
  ctx: AudioContext | null = null; private master!: GainNode; private amb!: GainNode; private buzz!: GainNode;
  private creature!: { panner: PannerNode; breath: GainNode; breathFilter: BiquadFilterNode };
  private noiseBuf!: AudioBuffer; private heart!: GainNode; private playerBreath!: GainNode;
  volume = 0.8;
  init() {
    if (this.ctx) { void this.ctx.resume(); return; }
    const ctx = new AudioContext(); this.ctx = ctx;
    this.master = ctx.createGain(); this.master.gain.value = this.volume; this.master.connect(ctx.destination);
    const len = ctx.sampleRate * 2; this.noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = this.noiseBuf.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    // ambient bed
    this.amb = ctx.createGain(); this.amb.gain.value = 0.0; this.amb.connect(this.master);
    const hum = ctx.createOscillator(); hum.frequency.value = 60; const hg = ctx.createGain(); hg.gain.value = 0.22; hum.connect(hg).connect(this.amb); hum.start();
    const hum2 = ctx.createOscillator(); hum2.type = 'sawtooth'; hum2.frequency.value = 120; const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 240; bp.Q.value = 6;
    this.buzz = ctx.createGain(); this.buzz.gain.value = 0.05; hum2.connect(bp).connect(this.buzz).connect(this.amb); hum2.start();
    const tone = this.noise(); const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 380; const tg = ctx.createGain(); tg.gain.value = 0.06; tone.connect(lp).connect(tg).connect(this.amb); tone.start();
    // creature breathing loop (spatial)
    const panner = this.panner(); panner.connect(this.master);
    const br = this.noise(); const bf = ctx.createBiquadFilter(); bf.type = 'bandpass'; bf.frequency.value = 700; bf.Q.value = 1.2;
    const bg = ctx.createGain(); bg.gain.value = 0; br.connect(bf).connect(bg).connect(panner); br.start();
    this.creature = { panner, breath: bg, breathFilter: bf };
    // heartbeat (non-spatial) rises with danger
    this.heart = ctx.createGain(); this.heart.gain.value = 0; this.heart.connect(this.master);
    this.playerBreath = ctx.createGain(); this.playerBreath.gain.value = 0; const pb = this.noise(); const pbf = ctx.createBiquadFilter(); pbf.type = 'bandpass'; pbf.frequency.value = 1100; pbf.Q.value = 0.8; pb.connect(pbf).connect(this.playerBreath).connect(this.master); pb.start();
    // room reverb: generated stereo impulse, wet send shared by footsteps and one-shots
    this.verb = ctx.createConvolver(); this.verbSend = ctx.createGain(); this.verbSend.gain.value = 0.22;
    this.verbSend.connect(this.verb).connect(this.master);
    // large-space bed (used by concrete halls): sub drone + low wind
    this.big = ctx.createGain(); this.big.gain.value = 0; this.big.connect(this.master);
    const sub = ctx.createOscillator(); sub.frequency.value = 43; const sg = ctx.createGain(); sg.gain.value = 0.16; sub.connect(sg).connect(this.big); sub.start();
    const wind = this.noise(); const wl = ctx.createBiquadFilter(); wl.type = 'lowpass'; wl.frequency.value = 160; const wg = ctx.createGain(); wg.gain.value = 0.22; wind.connect(wl).connect(wg).connect(this.big); wind.start();
    this.setRoom(this.surface);
  }
  private verb!: ConvolverNode; private verbSend!: GainNode; private big!: GainNode; surface: 'carpet' | 'concrete' = 'carpet'; private foot = 1;
  /** Surface + room acoustics per level: carpeted office (short, dry) or concrete hall (long, wet). */
  setRoom(kind: 'carpet' | 'concrete') {
    this.surface = kind; if (!this.ctx) return; const ctx = this.ctx;
    const dur = kind === 'concrete' ? 3.2 : 0.7, decay = kind === 'concrete' ? 2.2 : 4.5;
    const len = Math.floor(ctx.sampleRate * dur); const ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay); }
    this.verb.buffer = ir; this.verbSend.gain.setTargetAtTime(kind === 'concrete' ? 0.5 : 0.18, ctx.currentTime, 0.2);
    const t = ctx.currentTime;
    this.amb.gain.setTargetAtTime(kind === 'concrete' ? 0.35 : 1, t, 1.5); if (this.big) this.big.gain.setTargetAtTime(kind === 'concrete' ? 1 : 0, t, 1.5);
  }
  private noise(): AudioBufferSourceNode { const s = this.ctx!.createBufferSource(); s.buffer = this.noiseBuf; s.loop = true; s.loopStart = Math.random(); return s; }
  private panner(p?: THREE.Vector3): PannerNode {
    const pn = this.ctx!.createPanner(); pn.panningModel = 'HRTF'; pn.distanceModel = 'inverse'; pn.refDistance = 1.5; pn.rolloffFactor = 1.3; pn.maxDistance = 60;
    if (p) { pn.positionX.value = p.x; pn.positionY.value = p.y; pn.positionZ.value = p.z; }
    return pn;
  }
  setVolume(v: number) { this.volume = v; if (this.ctx) this.master.gain.setTargetAtTime(v, this.ctx.currentTime, 0.05); }
  setListener(cam: THREE.Camera) {
    if (!this.ctx) return; const L = this.ctx.listener; const f = new THREE.Vector3(); cam.getWorldDirection(f); const t = this.ctx.currentTime;
    if (L.positionX) { L.positionX.setTargetAtTime(cam.position.x, t, 0.02); L.positionY.setTargetAtTime(cam.position.y, t, 0.02); L.positionZ.setTargetAtTime(cam.position.z, t, 0.02);
      L.forwardX.setTargetAtTime(f.x, t, 0.02); L.forwardY.setTargetAtTime(f.y, t, 0.02); L.forwardZ.setTargetAtTime(f.z, t, 0.02); L.upX.value = 0; L.upY.value = 1; L.upZ.value = 0; }
    else { (L as any).setPosition(cam.position.x, cam.position.y, cam.position.z); (L as any).setOrientation(f.x, f.y, f.z, 0, 1, 0); }
  }
  /** occlusion 0..1 (1 = fully open) lowers volume and brightness of creature sounds behind walls */
  updateCreature(pos: THREE.Vector3, speed: number, occlusion: number, hunting: boolean, active: boolean) {
    if (!this.ctx) return; const t = this.ctx.currentTime; const c = this.creature;
    c.panner.positionX.setTargetAtTime(pos.x, t, 0.05); c.panner.positionY.setTargetAtTime(1.7, t, 0.05); c.panner.positionZ.setTargetAtTime(pos.z, t, 0.05);
    const breathe = 0.5 + 0.5 * Math.sin(t * (hunting ? 5.5 : 1.6));
    c.breath.gain.setTargetAtTime(active ? (0.15 + speed * 0.05) * breathe * occlusion : 0, t, 0.08);
    c.breathFilter.frequency.setTargetAtTime(300 + 900 * occlusion + (hunting ? 400 : 0), t, 0.1);
  }
  setDanger(d: number, exhausted: boolean) {
    if (!this.ctx) return; const t = this.ctx.currentTime;
    this.playerBreath.gain.setTargetAtTime(exhausted ? 0.05 * (0.5 + 0.5 * Math.sin(t * 6)) : 0, t, 0.1);
    this.heartLevel = d;
  }
  private heartLevel = 0; private nextBeat = 0;
  tick(dt: number, lightProximity: number) {
    if (!this.ctx) return; const t = this.ctx.currentTime;
    this.buzz.gain.setTargetAtTime(0.02 + 0.08 * lightProximity, t, 0.3);
    if (this.heartLevel > 0.3) { this.nextBeat -= dt; if (this.nextBeat <= 0) { this.nextBeat = 1.1 - this.heartLevel * 0.55; this.thump(0.25 * this.heartLevel, 55); setTimeout(() => this.thump(0.18 * this.heartLevel, 50), 160); } }
  }
  private env(g: GainNode, a: number, peak: number, dec: number) { const t = this.ctx!.currentTime; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + dec); }
  private thump(v: number, f: number) { const ctx = this.ctx!; const o = ctx.createOscillator(); o.frequency.value = f; const g = ctx.createGain(); o.connect(g).connect(this.heart.gain.value >= 0 ? this.master : this.master); this.env(g, 0.01, Math.max(0.001, v), 0.18); o.start(); o.stop(ctx.currentTime + 0.3); }
  /**
   * Layered footstep: heel impact (pitched thump) + surface scuff (filtered noise) + toe roll, alternating feet in stereo,
   * random variation so no two steps sound the same. Carpet = soft and dull, concrete = sharp click with a long tail.
   */
  footstep(mode: 'walk' | 'run' | 'crouch' | 'still', loud: number) {
    if (!this.ctx) return; const ctx = this.ctx; const t = ctx.currentTime;
    this.foot = -this.foot; const v = 0.85 + Math.random() * 0.3, run = mode === 'run', soft = mode === 'crouch';
    const lvl = (soft ? 0.35 : run ? 1.25 : 0.8) * v * (0.6 + loud * 0.4);
    const pan = ctx.createStereoPanner(); pan.pan.value = this.foot * (0.12 + Math.random() * 0.06);
    const out = ctx.createGain(); out.gain.value = 1; out.connect(pan); pan.connect(this.master); pan.connect(this.verbSend);
    const concrete = this.surface === 'concrete';
    // heel
    const o = ctx.createOscillator(); o.type = 'sine'; const f0 = (concrete ? 140 : 95) * (0.9 + Math.random() * 0.2);
    o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f0 * 0.55, t + 0.07);
    const og = ctx.createGain(); o.connect(og).connect(out); og.gain.setValueAtTime(0.0001, t); og.gain.exponentialRampToValueAtTime(0.32 * lvl, t + 0.004); og.gain.exponentialRampToValueAtTime(0.0001, t + 0.11);
    o.start(t); o.stop(t + 0.15);
    // scuff
    const burst = (delay: number, type: BiquadFilterType, f: number, q: number, peak: number, dec: number) => {
      const s = this.noise(); const fl = ctx.createBiquadFilter(); fl.type = type; fl.frequency.value = f * (0.88 + Math.random() * 0.24); fl.Q.value = q;
      const g = ctx.createGain(); s.connect(fl).connect(g).connect(out); const t0 = t + delay;
      g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t0 + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dec);
      s.start(t0); s.stop(t0 + dec + 0.05);
    };
    if (concrete) { burst(0, 'bandpass', 2600, 2.5, 0.22 * lvl, 0.05); burst(0.002, 'lowpass', 700, 0.7, 0.18 * lvl, 0.09); burst(0.05 + Math.random() * 0.03, 'bandpass', 3800, 3, 0.07 * lvl, 0.05); }
    else { burst(0, 'bandpass', 900, 0.9, 0.2 * lvl, 0.12); burst(0.055 + Math.random() * 0.03, 'lowpass', 650, 0.7, 0.1 * lvl, 0.1); }
    if (run) burst(0.01, 'highpass', 3200, 0.5, 0.05 * lvl, 0.14); // clothing rustle
  }
  /** one-shot at a world position */
  play(kind: 'door' | 'slam' | 'seal' | 'bottle' | 'click' | 'shriek' | 'knock' | 'pickup' | 'drink' | 'death' | 'warp' | 'arrive', pos?: THREE.Vector3) {
    if (!this.ctx) return; const ctx = this.ctx; const t = ctx.currentTime;
    const out: AudioNode = pos ? (() => { const p = this.panner(pos); p.connect(this.master); return p; })() : this.master;
    const g = ctx.createGain(); g.connect(out);
    const osc = (type: OscillatorType, f0: number, f1: number, dur: number) => { const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur); o.connect(g); o.start(t); o.stop(t + dur + 0.05); return o; };
    const nz = (ft: BiquadFilterType, f: number, q: number, dur: number, peak: number) => { const s = this.noise(); const fl = ctx.createBiquadFilter(); fl.type = ft; fl.frequency.value = f; fl.Q.value = q; const gg = ctx.createGain(); s.connect(fl).connect(gg).connect(out); this.env(gg, 0.01, peak, dur); s.start(t); s.stop(t + dur + 0.1); return fl; };
    switch (kind) {
      case 'door': { // seized hinge groan + latch clunks
        nz('bandpass', 180, 8, 0.25, 0.6); setTimeout(() => this.ctx && nz('bandpass', 140, 6, 0.2, 0.5), 450);
        const f = nz('bandpass', 400, 18, 2.2, 0.35); f.frequency.setValueAtTime(260, t + 0.6); f.frequency.linearRampToValueAtTime(620, t + 2.4);
        break; }
      case 'slam': nz('lowpass', 220, 1, 0.6, 1.0); osc('sine', 70, 35, 0.5); this.env(g, 0.005, 0.6, 0.5); break;
      case 'seal': osc('square', 880, 860, 0.9); this.env(g, 0.005, 0.12, 0.9); nz('highpass', 3000, 0.5, 1.2, 0.18); break;
      case 'bottle': nz('highpass', 2500, 1, 0.35, 0.9); nz('bandpass', 5200, 4, 0.5, 0.4); break;
      case 'click': for (let i = 0; i < 4; i++) setTimeout(() => this.ctx && nz('bandpass', 2400 + Math.random() * 1500, 12, 0.03, 0.5), i * (60 + Math.random() * 90)); break;
      case 'shriek': { const o = osc('sawtooth', 340, 1400, 0.9); const o2 = osc('sawtooth', 352, 1300, 0.9); o.detune.value = 30; o2.detune.value = -40; this.env(g, 0.05, 0.22, 0.9); break; }
      case 'knock': nz('lowpass', 300, 1, 0.15, 0.7); setTimeout(() => this.ctx && nz('lowpass', 280, 1, 0.15, 0.6), 280); break;
      case 'pickup': osc('triangle', 600, 900, 0.08); this.env(g, 0.005, 0.08, 0.1); break;
      case 'drink': nz('bandpass', 900, 3, 0.5, 0.15); break;
      case 'warp': { // the signal tears: sub swell, rising filtered static, detuned tones
        const o1 = osc('sawtooth', 55, 30, 2.6), o2 = osc('sine', 110, 880, 2.4); o1.detune.value = 12; o2.detune.value = -8;
        this.env(g, 0.9, 0.35, 1.8);
        const f = nz('bandpass', 300, 2, 2.6, 0.5); f.frequency.setValueAtTime(300, t); f.frequency.exponentialRampToValueAtTime(5200, t + 2.4);
        break; }
      case 'arrive': nz('lowpass', 180, 1, 1.4, 0.6); osc('sine', 48, 38, 1.2); this.env(g, 0.02, 0.4, 1.2); break;
      case 'death': osc('sawtooth', 200, 2400, 1.2); osc('sawtooth', 190, 60, 1.6); this.env(g, 0.01, 0.6, 1.6); nz('lowpass', 900, 1, 1.4, 0.8); break;
    }
  }
}
