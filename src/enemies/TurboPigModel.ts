import * as THREE from 'three';
import { GeoBuilder } from '../engine/GeoBuilder';
import { mats } from '../engine/Materials';
import { PoseBlender, type Pose, type Clip } from '../animations/PoseBlender';

export type PigAnim = 'idle' | 'run' | 'fastRun' | 'jump' | 'heavyLanding' | 'angry' | 'roar' | 'stumble' | 'catch' | 'recovery' | 'celebrate';

const SKIN = 0xf2a3a0, SKIN_D = 0xd9807f, LEATHER = 0x1e1d24, LEATHER2 = 0x2c2a33, GOLD = 0xf4b52a, STEEL = 0xc9ccd4, PANTS = 0x2b2d36, WHITE = 0xf3f1ea;

/**
 * Turbo Pig — original heavy biker brute built from sculpted, merged parts on a jointed rig
 * (hips, spine, chest, neck, head, shoulders, elbows, hips, knees, belly jiggle).
 * Each body part is one merged mesh; animation is procedural with weight/inertia.
 */
export class TurboPigModel {
  readonly root = new THREE.Group();
  private j: Record<string, THREE.Object3D> = {};
  private blender: PoseBlender;
  private belly!: THREE.Object3D;
  private bellyVel = 0; private bellyPos = 0;
  private lastHipsY = 0;
  private t = 0;
  stepCallback: (() => void) | null = null;
  private lastStepPhase = 0;
  readonly eyes: THREE.Mesh[] = [];

  constructor() {
    const J = (name: string, parent: THREE.Object3D, x: number, y: number, z: number) => {
      const o = new THREE.Group(); o.name = name; o.position.set(x, y, z); parent.add(o); this.j[name] = o; return o;
    };
    const mesh = (b: GeoBuilder, parent: THREE.Object3D) => {
      const g = b.build();
      const m = mats();
      for (const [layer, geo] of Object.entries(g)) {
        const mat = layer === 'metal' ? m.metal : layer === 'emissive' ? m.emissive : layer === 'glass' ? m.glass : m.gloss;
        const me = new THREE.Mesh(geo!, mat); me.castShadow = true; parent.add(me);
      }
    };
    const hips = J('hips', this.root, 0, 1.55, 0);
    const spine = J('spine', hips, 0, 0.25, 0);
    const chest = J('chest', spine, 0, 0.75, 0);
    const neck = J('neck', chest, 0, 0.75, 0.08);
    const head = J('head', neck, 0, 0.22, 0.05);
    this.belly = J('belly', spine, 0, 0.25, 0.28);

    // ---- hips & belt ----
    let b = new GeoBuilder();
    b.sphere(0.72, PANTS, 0, 0, 0, { sx: 1.15, sy: 0.7, sz: 0.95 });
    b.cyl(0.84, 0.86, 0.22, LEATHER, 0, 0.22, 0, 20);
    b.use('metal');
    b.rbox(0.36, 0.3, 0.1, 0.05, GOLD, 0, 0.22, 0.85); // buckle
    b.use('body');
    b.sphere(0.11, WHITE, 0, 0.24, 0.92, { sz: 0.6 }); // skull on buckle
    b.box(0.05, 0.03, 0.04, LEATHER, -0.04, 0.22, 0.98); b.box(0.05, 0.03, 0.04, LEATHER, 0.04, 0.22, 0.98);
    for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; b.use('metal').cone(0.05, 0.12, STEEL, Math.sin(a) * 0.88, 0.22, Math.cos(a) * 0.88, 6, { rx: Math.PI / 2 * Math.cos(a), rz: -Math.PI / 2 * Math.sin(a) }); }
    b.use('metal').torus(0.12, 0.025, STEEL, 0.65, -0.05, 0.5, { ry: 0.6 }); // chain
    b.use('metal').torus(0.12, 0.025, STEEL, 0.75, -0.2, 0.35, { ry: 0.6, rx: 0.8 });
    mesh(b, hips);

    // ---- torso (spine) + belly ----
    b = new GeoBuilder();
    b.sphere(0.78, SKIN, 0, 0.45, 0, { sx: 1.18, sy: 0.95, sz: 0.95 });
    mesh(b, spine);
    b = new GeoBuilder();
    b.sphere(0.62, SKIN, 0, 0, 0, { sx: 1.15, sy: 0.92, sz: 0.75 });
    // tattoo on the belly: an ornate "crown & wheel" made of raised strokes
    b.torus(0.26, 0.025, 0x2b3d8f, 0, 0.05, 0.46, {});
    b.torus(0.16, 0.02, 0xe8a531, 0, 0.05, 0.47, {});
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; b.box(0.03, 0.16, 0.02, 0x2b3d8f, Math.cos(a) * 0.2, 0.05 + Math.sin(a) * 0.2, 0.47, { rz: a + Math.PI / 2 }); }
    b.cone(0.05, 0.12, 0xe8a531, -0.08, 0.36, 0.44, 4); b.cone(0.05, 0.14, 0xe8a531, 0, 0.38, 0.44, 4); b.cone(0.05, 0.12, 0xe8a531, 0.08, 0.36, 0.44, 4);
    b.sphere(0.035, SKIN_D, 0, -0.22, 0.46); // belly button
    mesh(b, this.belly);

    // ---- chest + biker vest + harness + shoulder pads ----
    b = new GeoBuilder();
    b.sphere(0.85, SKIN, 0, 0.25, 0, { sx: 1.3, sy: 0.85, sz: 0.9 });
    // vest (open front)
    for (const s of [-1, 1]) {
      b.sphere(0.8, LEATHER, 0.48 * s, 0.25, -0.12, { sx: 0.75, sy: 0.92, sz: 0.95 });
      b.box(0.12, 1.2, 0.12, LEATHER2, 0.42 * s, 0.05, 0.62, { rz: 0.12 * s }); // straps
      // badges & patches (smiley, checker, star, bolt)
      b.cyl(0.08, 0.08, 0.04, s < 0 ? 0xffd23a : 0x3a7bff, 0.62 * s, 0.5, 0.55, 16, { rx: Math.PI / 2 - 0.3, rz: 0.4 * s });
      b.box(0.13, 0.13, 0.04, s < 0 ? 0xff3d6e : 0x2ee6a6, 0.75 * s, 0.22, 0.5, { rx: -0.3, ry: 0.5 * s, rz: 0.78 });
      b.cyl(0.06, 0.06, 0.04, 0x9b5cff, 0.55 * s, 0.05, 0.62, 5, { rx: Math.PI / 2 });
    }
    b.box(1.1, 0.13, 0.13, LEATHER2, 0, 0.42, 0.66, { rz: 0 }); // chest strap
    b.use('metal').cyl(0.08, 0.08, 0.06, GOLD, 0, 0.42, 0.74, 12, { rx: Math.PI / 2 });
    // backpack canister (the yellow tank from the reference)
    b.use('body').rbox(0.9, 0.95, 0.42, 0.15, LEATHER, 0, 0.35, -0.75);
    b.cyl(0.18, 0.18, 0.8, GOLD, -0.25, 0.4, -0.98, 14); b.cyl(0.18, 0.18, 0.8, GOLD, 0.25, 0.4, -0.98, 14);
    b.use('metal');
    for (let i = 0; i < 9; i++) { const x = (i - 4) * 0.2; b.cone(0.07, 0.3, STEEL, x, 0.95 - Math.abs(x) * 0.15, -0.55, 8, { rx: -0.6 }); }
    mesh(b, chest);

    const shoulderL = J('shoulderL', chest, -1.0, 0.5, 0);
    const shoulderR = J('shoulderR', chest, 1.0, 0.5, 0);
    for (const [sh, s] of [[shoulderL, -1], [shoulderR, 1]] as [THREE.Object3D, number][]) {
      b = new GeoBuilder();
      b.sphere(0.42, LEATHER, 0, 0.12, 0, { sx: 1.1, sy: 0.75, sz: 1 }); // pad
      b.use('metal');
      for (let i = 0; i < 4; i++) b.cone(0.07, 0.34, STEEL, (i - 1.5) * 0.18 * 0.6 + 0.08 * s, 0.4, (i - 1.5) * 0.14, 8, { rz: -0.4 * s });
      b.use('body');
      b.sphere(0.36, SKIN, 0.05 * s, -0.4, 0, { sx: 1, sy: 1.35, sz: 1 }); // upper arm (massive)
      b.torus(0.33, 0.04, 0x2b3d8f, 0.05 * s, -0.45, 0, { rx: Math.PI / 2 }); // tattoo band
      mesh(b, sh);
      const elbow = J(s < 0 ? 'elbowL' : 'elbowR', sh, 0.05 * s, -0.85, 0);
      b = new GeoBuilder();
      b.sphere(0.32, SKIN, 0, -0.3, 0, { sy: 1.25 });
      b.cyl(0.36, 0.36, 0.42, LEATHER, 0, -0.42, 0, 16); // bracer
      b.use('metal');
      for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; b.cone(0.05, 0.18, STEEL, Math.cos(a) * 0.38, -0.42, Math.sin(a) * 0.38, 6, { rz: -Math.PI / 2 * Math.sign(Math.cos(a) || 1), ry: -a }); }
      b.use('body');
      // fist with fingerless glove
      b.sphere(0.32, LEATHER2, 0, -0.85, 0.05, { sx: 1.05, sy: 0.95, sz: 1.1 });
      for (let i = 0; i < 4; i++) b.sphere(0.09, SKIN, (i - 1.5) * 0.13, -0.92, 0.3);
      b.use('metal').cyl(0.06, 0.06, 0.5, GOLD, 0, -0.78, 0.3, 8, { rz: Math.PI / 2 }); // knuckle bar
      mesh(b, elbow);
    }

    // ---- head: pig face + gas mask + mohawk + ears ----
    b = new GeoBuilder();
    b.sphere(0.55, SKIN, 0, 0.35, 0.05, { sx: 1.08, sy: 1, sz: 1 });
    b.sphere(0.42, SKIN, 0, 0.15, 0.15, { sx: 1.2, sy: 0.75, sz: 1 }); // jowls
    for (const s of [-1, 1]) {
      b.cone(0.2, 0.36, SKIN, 0.42 * s, 0.82, -0.02, 10, { rz: -0.7 * s, rx: -0.2 }); // ears
      b.cone(0.12, 0.25, SKIN_D, 0.42 * s, 0.8, 0.02, 10, { rz: -0.7 * s, rx: -0.2 });
      b.use('metal').torus(0.05, 0.015, GOLD, 0.55 * s, 0.75, 0.0, { ry: Math.PI / 2 }).use('body'); // earring
      b.box(0.2, 0.06, 0.06, 0x2c1b17, 0.2 * s, 0.6, 0.5, { rz: 0.35 * s }); // angry brows
      b.sphere(0.05, 0xfff4b0, 0.18 * s, 0.48, 0.5, { sz: 0.6 }); // tusks
    }
    // gas mask
    b.rbox(0.62, 0.42, 0.3, 0.12, LEATHER, 0, 0.25, 0.48);
    b.cyl(0.17, 0.2, 0.22, LEATHER2, 0, 0.18, 0.66, 18, { rx: Math.PI / 2 }); // snout cup
    for (const s of [-1, 1]) {
      b.cyl(0.13, 0.15, 0.24, LEATHER2, 0.33 * s, 0.12, 0.55, 18, { rx: Math.PI / 2, rz: 0.5 * s });
      b.use('metal').torus(0.13, 0.03, GOLD, 0.38 * s, 0.12, 0.67, { ry: 0.5 * s }).use('body');
      b.cyl(0.11, 0.11, 0.02, 0x15151a, 0.39 * s, 0.12, 0.68, 14, { rx: Math.PI / 2, rz: 0.5 * s });
      b.box(0.04, 0.3, 0.05, LEATHER2, 0.45 * s, 0.4, 0.3, { rz: 0.6 * s }); // mask straps
    }
    // mohawk
    for (let i = 0; i < 6; i++) b.cone(0.09, 0.45 - Math.abs(i - 2) * 0.05, WHITE, 0, 0.85 + Math.sin(i * 0.5) * 0.05, -0.25 + i * 0.12, 6, { rx: -0.5 + i * 0.12 });
    // forehead spike
    b.use('metal').cone(0.08, 0.3, STEEL, 0, 0.95, 0.2, 8, { rx: 0.4 });
    mesh(b, head);
    // glowing angry eyes visible above the mask
    for (const s of [-1, 1]) {
      const e = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), new THREE.MeshStandardMaterial({ color: 0x1a0b05, emissive: 0xff3300, emissiveIntensity: 0.25 }));
      e.position.set(0.17 * s, 0.52, 0.47); e.scale.set(1, 0.6, 0.5); head.add(e); this.eyes.push(e);
    }

    // ---- legs ----
    for (const s of [-1, 1]) {
      const hip = J(s < 0 ? 'legL' : 'legR', hips, 0.42 * s, -0.1, 0);
      b = new GeoBuilder();
      b.sphere(0.4, PANTS, 0, -0.3, 0, { sy: 1.3 });
      b.box(0.2, 0.25, 0.05, 0x3a3d4a, 0.3 * s, -0.3, 0.2); // pocket
      b.use('metal').torus(0.12, 0.02, STEEL, 0.38 * s, -0.25, 0.05, { ry: Math.PI / 2 }).use('body');
      mesh(b, hip);
      const knee = J(s < 0 ? 'kneeL' : 'kneeR', hip, 0, -0.68, 0);
      b = new GeoBuilder();
      b.sphere(0.32, PANTS, 0, -0.18, 0, { sy: 1.3 });
      b.use('metal').sphere(0.2, STEEL, 0, -0.02, 0.24, { sz: 0.6 }).use('body'); // knee guard
      // big boots with steel toe + spikes
      b.rbox(0.48, 0.42, 0.78, 0.16, LEATHER, 0, -0.55, 0.12);
      b.box(0.5, 0.1, 0.82, 0x111114, 0, -0.74, 0.12);
      b.use('metal').sphere(0.2, STEEL, 0, -0.6, 0.45, { sx: 1.15, sy: 0.75, sz: 0.8 });
      for (let i = 0; i < 3; i++) b.cone(0.04, 0.12, STEEL, 0.26 * s, -0.45, -0.1 + i * 0.15, 6, { rz: -Math.PI / 2 * s });
      mesh(b, knee);
    }

    this.root.traverse((o) => { if ((o as THREE.Mesh).isMesh) o.castShadow = true; });
    this.root.scale.setScalar(0.92);

    const P = (o: Pose) => o;
    const runClip = (speed: number, amp: number): Clip => ({
      loop: true, duration: 1, priority: 0, speed,
      fn: (t) => {
        const p = t * Math.PI * 2 * 1.6;
        const s = Math.sin(p), c = Math.cos(p);
        return P({
          hips: [0.25 * amp, s * 0.12, 0], spine: [0.12 + 0.05 * Math.abs(s), 0, -s * 0.06], chest: [0.1, -s * 0.18 * amp, s * 0.05],
          neck: [-0.25, s * 0.08, 0], head: [-0.05 + Math.abs(c) * 0.08, 0, 0],
          legL: [s * 0.9 * amp - 0.2, 0, 0], legR: [-s * 0.9 * amp - 0.2, 0, 0],
          kneeL: [Math.max(0, -c) * 1.2 * amp + 0.15, 0, 0], kneeR: [Math.max(0, c) * 1.2 * amp + 0.15, 0, 0],
          shoulderL: [-s * 1.0 * amp, 0, -0.35], shoulderR: [s * 1.0 * amp, 0, 0.35],
          elbowL: [-0.9 - Math.max(0, s) * 0.5, 0, 0], elbowR: [-0.9 - Math.max(0, -s) * 0.5, 0, 0],
          root: [0, Math.abs(c) * 0.28 * amp, 0],
        });
      },
    });
    const clips: Record<PigAnim, Clip> = {
      idle: { loop: true, duration: 1, priority: 0, fn: (t) => { const b = Math.sin(t * 2.2); return P({ spine: [0.05 + b * 0.03, 0, 0], chest: [b * 0.03, 0, 0], neck: [-0.05, Math.sin(t * 0.7) * 0.3, 0], shoulderL: [0.1, 0, -0.35 - b * 0.04], shoulderR: [0.1, 0, 0.35 + b * 0.04], elbowL: [-0.6, 0, 0], elbowR: [-0.6, 0, 0], legL: [0, 0, -0.08], legR: [0, 0, 0.08], kneeL: [0.1, 0, 0], kneeR: [0.1, 0, 0], root: [0, b * 0.03, 0] }); } },
      run: runClip(1, 1),
      fastRun: runClip(1.35, 1.2),
      jump: { loop: false, duration: 0.6, priority: 2, fn: (t) => { const k = Math.min(1, t / 0.3); return P({ hips: [0.2, 0, 0], spine: [-0.1 * k, 0, 0], legL: [-0.9 * k, 0, 0], legR: [0.4 * k, 0, 0], kneeL: [1.2 * k, 0, 0], kneeR: [0.8 * k, 0, 0], shoulderL: [-2.4 * k, 0, -0.5], shoulderR: [-2.4 * k, 0, 0.5], elbowL: [-0.4, 0, 0], elbowR: [-0.4, 0, 0], root: [0, Math.sin(Math.min(1, t / 0.6) * Math.PI) * 1.2, 0] }); } },
      heavyLanding: { loop: false, duration: 0.55, priority: 3, fn: (t) => { const k = Math.sin(Math.min(1, t / 0.55) * Math.PI); return P({ hips: [0.4 * k, 0, 0], spine: [0.35 * k, 0, 0], legL: [-0.6 * k, 0, -0.2 * k], legR: [-0.6 * k, 0, 0.2 * k], kneeL: [1.3 * k, 0, 0], kneeR: [1.3 * k, 0, 0], shoulderL: [0.5 * k, 0, -0.9 * k], shoulderR: [0.5 * k, 0, 0.9 * k], elbowL: [-0.5, 0, 0], elbowR: [-0.5, 0, 0], root: [0, -0.45 * k, 0] }); } },
      angry: { loop: false, duration: 1.0, priority: 2, fn: (t) => { const s = Math.sin(t * 22) * 0.12; return P({ spine: [0.15, 0, 0], chest: [0, s, 0], neck: [0.15, 0, 0], shoulderL: [-1.3, 0, -0.4 + s], shoulderR: [-1.3, 0, 0.4 - s], elbowL: [-1.6, 0, 0], elbowR: [-1.6, 0, 0], legL: [0, 0, -0.15], legR: [0, 0, 0.15], kneeL: [0.25, 0, 0], kneeR: [0.25, 0, 0] }); } },
      roar: { loop: false, duration: 1.3, priority: 4, fn: (t) => { const k = Math.min(1, t / 0.25) * (t > 1.05 ? Math.max(0, 1 - (t - 1.05) / 0.25) : 1); const sh = Math.sin(t * 40) * 0.04 * k; return P({ spine: [-0.35 * k, 0, 0], chest: [-0.2 * k, sh, 0], neck: [-0.5 * k, 0, 0], head: [-0.2 * k + sh, 0, 0], shoulderL: [-0.4 * k, 0, -1.4 * k], shoulderR: [-0.4 * k, 0, 1.4 * k], elbowL: [-1.4 * k, 0, 0], elbowR: [-1.4 * k, 0, 0], legL: [0, 0, -0.25 * k], legR: [0, 0, 0.25 * k], kneeL: [0.3 * k, 0, 0], kneeR: [0.3 * k, 0, 0], root: [0, -0.1 * k, 0] }); } },
      stumble: { loop: false, duration: 1.1, priority: 3, fn: (t) => { const k = Math.sin(Math.min(1, t / 1.1) * Math.PI); const w = Math.sin(t * 9) * 0.5 * k; return P({ hips: [0.5 * k, 0, w * 0.3], spine: [0.6 * k, 0, w * 0.2], neck: [-0.3 * k, w, 0], legL: [-1.0 * k, 0, 0], legR: [0.6 * k, 0, 0], kneeL: [0.4, 0, 0], kneeR: [1.2 * k, 0, 0], shoulderL: [-1.8 * k + w, 0, -1.2 * k], shoulderR: [-1.2 * k - w, 0, 1.4 * k], elbowL: [-0.3, 0, 0], elbowR: [-0.3, 0, 0], root: [0, -0.35 * k, 0] }); } },
      catch: { loop: false, duration: 0.9, priority: 4, fn: (t) => { const k = Math.min(1, t / 0.35); return P({ hips: [0.3, 0, 0], spine: [0.45 * k, 0, 0], chest: [0.2 * k, 0, 0], shoulderL: [-1.9 * k, 0, -0.2], shoulderR: [-1.9 * k, 0, 0.2], elbowL: [-0.2, 0, 0], elbowR: [-0.2, 0, 0], legL: [-0.8 * k, 0, 0], legR: [0.5 * k, 0, 0], kneeL: [0.6, 0, 0], kneeR: [0.9, 0, 0], root: [0, -0.15 * k, 0] }); } },
      recovery: { loop: false, duration: 0.8, priority: 2, fn: (t) => { const k = 1 - Math.min(1, t / 0.8); return P({ spine: [0.4 * k, 0, 0], neck: [0, Math.sin(t * 12) * 0.3 * k, 0], shoulderL: [0, 0, -0.5], shoulderR: [0, 0, 0.5], elbowL: [-0.8, 0, 0], elbowR: [-0.8, 0, 0], kneeL: [0.3 * k, 0, 0], kneeR: [0.3 * k, 0, 0] }); } },
      celebrate: { loop: true, duration: 1, priority: 1, fn: (t) => { const s = Math.sin(t * 9); return P({ spine: [-0.15, 0, s * 0.1], chest: [0, s * 0.2, 0], neck: [-0.3, s * 0.2, 0], shoulderL: [-2.8 + s * 0.25, 0, -0.3], shoulderR: [-2.8 - s * 0.25, 0, 0.3], elbowL: [-0.4, 0, 0], elbowR: [-0.4, 0, 0], legL: [0, 0, -0.15], legR: [0, 0, 0.15], root: [0, Math.abs(s) * 0.35, 0] }); } },
    };
    this.blender = new PoseBlender(clips as Record<string, Clip>, 'idle');
  }

  play(a: PigAnim, fade = 0.25, force = false) { this.blender.play(a, fade, force); }
  get anim(): PigAnim { return this.blender.state as PigAnim; }
  get oneShotDone() { return this.blender.finished; }
  set timeScale(v: number) { this.blender.timeScale = v; }

  update(dt: number) {
    this.t += dt;
    const pose = this.blender.update(dt);
    for (const name of ['hips', 'spine', 'chest', 'neck', 'head', 'shoulderL', 'shoulderR', 'elbowL', 'elbowR', 'legL', 'legR', 'kneeL', 'kneeR']) {
      const r = pose[name] ?? [0, 0, 0];
      this.j[name].rotation.set(r[0], r[1], r[2]);
    }
    const rp = pose.root ?? [0, 0, 0];
    const hipsY = 1.55 + rp[1];
    this.j.hips.position.y = hipsY;
    // secondary motion: belly jiggle = damped spring driven by vertical acceleration of the hips
    const acc = (hipsY - this.lastHipsY) / Math.max(dt, 1e-3);
    this.lastHipsY = hipsY;
    this.bellyVel += (-this.bellyPos * 160 - this.bellyVel * 9 - acc * 2.2) * dt;
    this.bellyPos += this.bellyVel * dt;
    const bp = Math.max(-0.25, Math.min(0.25, this.bellyPos));
    this.belly.scale.set(1 - bp * 0.3, 1 + bp, 1 - bp * 0.2);
    this.belly.position.y = 0.25 + bp * 0.12;
    // footstep callback for heavy thuds / camera shake
    const st = this.blender.state;
    if (st === 'run' || st === 'fastRun') {
      const ph = Math.sin(this.blender.time * Math.PI * 2 * 1.6 * (st === 'fastRun' ? 1.35 : 1));
      if (Math.sign(ph) !== Math.sign(this.lastStepPhase)) this.stepCallback?.();
      this.lastStepPhase = ph;
    }
    const glow = this.blender.state === 'roar' || this.blender.state === 'angry' ? 2.5 : 0.35;
    this.eyes.forEach((e) => { const m = e.material as THREE.MeshStandardMaterial; m.emissiveIntensity += (glow - m.emissiveIntensity) * Math.min(1, dt * 6); });
  }
}
