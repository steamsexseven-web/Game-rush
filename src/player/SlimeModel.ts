import * as THREE from 'three';
import { damp, clamp } from '../core/constants';

export type SlimeAnim = 'idle' | 'run' | 'jumpStart' | 'jumpLoop' | 'land' | 'slide' | 'hit' | 'recover' | 'victory' | 'excited' | 'angry' | 'scared' | 'board' | 'fly';
export type Expression = 'determined' | 'happy' | 'angry' | 'scared' | 'hurt' | 'excited';

export interface SkinDef { id: string; color: number; emissive: number; transmission: number; clearcoat: number; iridescence?: number; rainbow?: boolean; metalness?: number }

/** Target deformation parameters per animation state. Values are blended continuously. */
interface DeformTarget { stretch: number; spread: number; lean: number; wobble: number; bounce: number; flat: number }
const TARGETS: Record<SlimeAnim, DeformTarget> = {
  idle: { stretch: 0, spread: 0.15, lean: 0, wobble: 0.35, bounce: 0.25, flat: 0 },
  run: { stretch: 0, spread: 0.2, lean: 0.22, wobble: 0.55, bounce: 1, flat: 0 },
  jumpStart: { stretch: -0.35, spread: 0.45, lean: 0.1, wobble: 0.2, bounce: 0, flat: 0 },
  jumpLoop: { stretch: 0.32, spread: -0.25, lean: 0.12, wobble: 0.4, bounce: 0, flat: 0 },
  land: { stretch: -0.42, spread: 0.6, lean: 0.05, wobble: 0.9, bounce: 0, flat: 0 },
  slide: { stretch: -0.55, spread: 0.35, lean: 0.55, wobble: 0.5, bounce: 0, flat: 1 },
  hit: { stretch: -0.3, spread: 0.7, lean: -0.4, wobble: 1.4, bounce: 0, flat: 0 },
  recover: { stretch: 0.1, spread: 0.1, lean: 0, wobble: 1, bounce: 0.4, flat: 0 },
  victory: { stretch: 0.15, spread: 0.1, lean: 0, wobble: 0.6, bounce: 1.6, flat: 0 },
  excited: { stretch: 0.1, spread: 0.1, lean: 0, wobble: 0.8, bounce: 1.4, flat: 0 },
  angry: { stretch: -0.1, spread: 0.3, lean: 0.15, wobble: 0.9, bounce: 0.3, flat: 0 },
  scared: { stretch: 0.18, spread: -0.1, lean: -0.25, wobble: 1.6, bounce: 0.2, flat: 0 },
  board: { stretch: -0.1, spread: 0.2, lean: 0.3, wobble: 0.3, bounce: 0.1, flat: 0 },
  fly: { stretch: 0.2, spread: -0.1, lean: 0.4, wobble: 0.4, bounce: 0.2, flat: 0 },
};
const EXPR_FOR: Record<SlimeAnim, Expression> = {
  idle: 'happy', run: 'determined', jumpStart: 'determined', jumpLoop: 'excited', land: 'determined', slide: 'determined',
  hit: 'hurt', recover: 'angry', victory: 'happy', excited: 'excited', angry: 'angry', scared: 'scared', board: 'excited', fly: 'excited',
};

/**
 * Original procedural slime: a teardrop body with a puddle skirt, two antenna droplets, big glossy eyes,
 * eyebrows and a mouth. The body mesh is deformed per-vertex every frame (squash & stretch, lean,
 * jelly wobble waves, base spread) instead of scaling the whole object.
 */
export class SlimeModel {
  readonly root = new THREE.Group();
  private bodyGroup = new THREE.Group();
  private body: THREE.Mesh;
  private base: Float32Array;
  private geo: THREE.BufferGeometry;
  private mat: THREE.MeshPhysicalMaterial;
  private face = new THREE.Group();
  private eyes: THREE.Group[] = [];
  private pupils: THREE.Mesh[] = [];
  private lids: THREE.Mesh[] = [];
  private brows: THREE.Mesh[] = [];
  private mouth: THREE.Mesh;
  private mouthOpen: THREE.Mesh;
  private antennae: THREE.Mesh[] = [];
  readonly hatAnchor = new THREE.Group();
  readonly faceAnchor = new THREE.Group();
  private shadow: THREE.Mesh;
  anim: SlimeAnim = 'idle';
  private animTime = 0;
  private d: DeformTarget = { ...TARGETS.idle };
  private phase = 0;
  private wobbleKick = 0;
  private t = 0;
  private blink = 0; private nextBlink = 2;
  private expr: Expression = 'happy';
  private exprOverride: { e: Expression; t: number } | null = null;
  private turn = 0;
  speedK = 0;
  private rainbow = false;
  lookTarget = new THREE.Vector2();

  constructor(segments = 44, physical = true) {
    // --- body: lathe profile => teardrop with soft puddle skirt ---
    const pts: THREE.Vector2[] = [];
    const N = 22;
    for (let i = 0; i <= N; i++) {
      const a = i / N; // 0 bottom -> 1 top
      const y = a * 1.12;
      let r: number;
      if (a < 0.12) r = 0.62 + 0.06 * Math.sin((a / 0.12) * Math.PI * 0.5); // skirt
      else r = 0.68 * Math.pow(Math.sin(Math.min(1, (a - 0.02) / 0.98) * Math.PI * 0.94 + 0.12), 0.85) * (1 - a * 0.18);
      if (a === 1) r = 0.001;
      pts.push(new THREE.Vector2(Math.max(0.001, r), y));
    }
    pts[0] = new THREE.Vector2(0.001, 0.0);
    pts.splice(1, 0, new THREE.Vector2(0.5, 0.0), new THREE.Vector2(0.66, 0.03));
    let g: THREE.BufferGeometry = new THREE.LatheGeometry(pts, segments);
    g = g.toNonIndexed();
    // merge-by-distance to get smooth normals across the lathe seam
    this.geo = g;
    this.base = new Float32Array((this.geo.getAttribute('position').array as Float32Array));
    this.mat = physical
      ? new THREE.MeshPhysicalMaterial({ color: 0x55e01c, roughness: 0.12, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.08, transmission: 0.18, thickness: 0.8, ior: 1.35, sheen: 0.4, sheenColor: new THREE.Color(0xd8ff9a), emissive: 0x1f6a00, emissiveIntensity: 0.35, attenuationColor: new THREE.Color(0x2aa000), attenuationDistance: 1.2 })
      : (new THREE.MeshStandardMaterial({ color: 0x55e01c, roughness: 0.18, metalness: 0.05, emissive: 0x1f6a00, emissiveIntensity: 0.45 }) as unknown as THREE.MeshPhysicalMaterial);
    this.body = new THREE.Mesh(this.geo, this.mat);
    this.body.castShadow = true;
    this.bodyGroup.add(this.body);
    this.root.add(this.bodyGroup);

    // inner core glow (gives depth through the translucent jelly)
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.34, 16, 12), new THREE.MeshBasicMaterial({ color: 0xb4ff6a, transparent: true, opacity: 0.25 }));
    core.position.set(0, 0.45, -0.05);
    this.bodyGroup.add(core);

    // --- antenna droplets ---
    const antMat = this.mat;
    for (const s of [-1, 1]) {
      const a = new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 10), antMat);
      a.position.set(0.2 * s, 1.18, 0.02);
      this.bodyGroup.add(a); this.antennae.push(a);
      const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.05, 0.2, 8), antMat);
      stalk.position.set(0.15 * s, 1.07, 0.02); stalk.rotation.z = -0.4 * s;
      this.bodyGroup.add(stalk);
    }

    // --- face ---
    const white = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.15 });
    const iris = new THREE.MeshStandardMaterial({ color: 0x3a2a1a, roughness: 0.2 });
    const pupilM = new THREE.MeshStandardMaterial({ color: 0x050505, roughness: 0.1 });
    const shine = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const browM = new THREE.MeshStandardMaterial({ color: 0x1d4d07, roughness: 0.4 });
    const lidM = new THREE.MeshStandardMaterial({ color: 0x48c014, roughness: 0.2 });
    for (const s of [-1, 1]) {
      const eye = new THREE.Group();
      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.17, 20, 16), white);
      ball.scale.set(1, 1.12, 0.62);
      eye.add(ball);
      const ir = new THREE.Mesh(new THREE.SphereGeometry(0.1, 16, 12), iris);
      ir.scale.set(1, 1.1, 0.4); ir.position.z = 0.085;
      const pu = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 10), pupilM);
      pu.scale.set(1, 1.1, 0.4); pu.position.z = 0.1;
      const hl = new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 6), shine); hl.position.set(0.035, 0.05, 0.13);
      const hl2 = new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 6), shine); hl2.position.set(-0.03, -0.03, 0.13);
      const look = new THREE.Group(); look.add(ir, pu, hl, hl2); eye.add(look);
      this.pupils.push(look as unknown as THREE.Mesh);
      const lid = new THREE.Mesh(new THREE.SphereGeometry(0.18, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), lidM);
      lid.scale.set(1.02, 1.15, 0.7); lid.rotation.x = -1.6;
      eye.add(lid); this.lids.push(lid);
      eye.position.set(0.2 * s, 0.68, 0.5);
      eye.rotation.y = 0.28 * s;
      this.face.add(eye); this.eyes.push(eye);
      const brow = new THREE.Mesh(new THREE.CapsuleGeometry(0.03, 0.16, 4, 8), browM);
      brow.rotation.z = Math.PI / 2;
      brow.position.set(0.2 * s, 0.9, 0.53);
      this.face.add(brow); this.brows.push(brow);
    }
    const mouthM = new THREE.MeshStandardMaterial({ color: 0x1b3a06, roughness: 0.5 });
    this.mouth = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.022, 8, 16, Math.PI), mouthM);
    this.mouth.rotation.z = Math.PI; this.mouth.position.set(0, 0.48, 0.61);
    this.face.add(this.mouth);
    const openM = new THREE.MeshStandardMaterial({ color: 0x5a0f12, roughness: 0.6 });
    this.mouthOpen = new THREE.Mesh(new THREE.SphereGeometry(0.1, 14, 10), openM);
    this.mouthOpen.scale.set(1.1, 0.8, 0.35); this.mouthOpen.position.set(0, 0.45, 0.6);
    const tongue = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), new THREE.MeshStandardMaterial({ color: 0xff6b7d }));
    tongue.position.set(0, -0.05, 0.03); tongue.scale.set(1, 0.6, 0.6);
    this.mouthOpen.add(tongue);
    this.face.add(this.mouthOpen);
    this.face.add(this.hatAnchor, this.faceAnchor);
    this.hatAnchor.position.set(0, 1.1, 0);
    this.faceAnchor.position.set(0, 0.7, 0.55);
    this.bodyGroup.add(this.face);

    // contact shadow blob (soft AO under the character)
    const sc = document.createElement('canvas'); sc.width = sc.height = 64;
    const sg = sc.getContext('2d')!; const grd = sg.createRadialGradient(32, 32, 2, 32, 32, 30);
    grd.addColorStop(0, 'rgba(0,0,0,0.55)'); grd.addColorStop(1, 'rgba(0,0,0,0)'); sg.fillStyle = grd; sg.fillRect(0, 0, 64, 64);
    this.shadow = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.7), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(sc), transparent: true, depthWrite: false }));
    this.shadow.rotation.x = -Math.PI / 2; this.shadow.position.y = 0.02; this.shadow.renderOrder = 1;
    this.root.add(this.shadow);
    this.root.scale.setScalar(1.05);
  }

  applySkin(s: SkinDef) {
    const m = this.mat as THREE.MeshPhysicalMaterial;
    m.color.setHex(s.color); m.emissive.setHex(s.emissive);
    if ('transmission' in m && (m as any).isMeshPhysicalMaterial) {
      m.transmission = s.transmission; m.clearcoat = s.clearcoat; m.iridescence = s.iridescence ?? 0;
      m.attenuationColor.setHex(s.emissive);
    }
    m.metalness = s.metalness ?? 0;
    this.rainbow = !!s.rainbow;
    const lidColor = new THREE.Color(s.color).multiplyScalar(0.85);
    this.lids.forEach((l) => (l.material as THREE.MeshStandardMaterial).color.copy(lidColor));
    this.brows.forEach((b) => (b.material as THREE.MeshStandardMaterial).color.copy(new THREE.Color(s.color).multiplyScalar(0.3)));
  }

  play(a: SlimeAnim) {
    if (a === this.anim) return;
    this.anim = a; this.animTime = 0;
    if (a === 'land' || a === 'hit') this.wobbleKick = a === 'hit' ? 1.4 : 0.9;
  }
  express(e: Expression, t = 0.8) { this.exprOverride = { e, t }; }
  steer(dir: number) { this.turn = dir; this.wobbleKick = Math.max(this.wobbleKick, 0.45); }

  update(dt: number, groundGap = 0) {
    this.t += dt; this.animTime += dt;
    const tgt = TARGETS[this.anim];
    const k = this.anim === 'land' || this.anim === 'jumpStart' || this.anim === 'hit' ? 22 : 10;
    (Object.keys(this.d) as (keyof DeformTarget)[]).forEach((key) => { this.d[key] = damp(this.d[key], tgt[key], k, dt); });
    this.wobbleKick = damp(this.wobbleKick, 0, 3.2, dt);
    this.turn = damp(this.turn, 0, 6, dt);
    this.phase += dt * (this.anim === 'run' ? 9 + this.speedK * 7 : 5);

    // auto transitions (Jump Start -> Jump Loop, Land/Hit -> Run/Recover)
    if (this.anim === 'jumpStart' && this.animTime > 0.1) this.play('jumpLoop');

    const run = this.d.bounce;
    const hop = Math.abs(Math.sin(this.phase)) * run;
    const squash = this.d.stretch + (run > 0.01 ? (Math.sin(this.phase * 2) * 0.09 * run) : 0) + Math.sin(this.t * 2.2) * 0.03;
    const sy = 1 + squash; const sxz = 1 / Math.sqrt(Math.max(0.3, sy));
    const lean = this.d.lean + this.speedK * 0.1;
    const wob = 0.035 * this.d.wobble + 0.08 * this.wobbleKick;
    const spread = this.d.spread + this.wobbleKick * 0.2;
    const flat = this.d.flat;
    const turn = this.turn;
    const pos = this.geo.getAttribute('position') as THREE.BufferAttribute;
    const arr = pos.array as Float32Array; const b = this.base;
    const t = this.t;
    for (let i = 0; i < arr.length; i += 3) {
      let x = b[i], y = b[i + 1], z = b[i + 2];
      const h = y / 1.12;
      // jelly surface waves
      const w = Math.sin(t * 9 + y * 7 + x * 5) * Math.cos(t * 7.3 + z * 6) * wob * h;
      const r = Math.hypot(x, z) || 1;
      x += (x / r) * w; z += (z / r) * w;
      // base spread (puddle) — strongest at the bottom
      const sp = 1 + spread * Math.max(0, 1 - h * 2.2);
      x *= sxz * sp; z *= sxz * sp * (1 + flat * 0.6);
      y *= sy * (1 - flat * 0.35);
      // forward lean (shear), turn lean, and drag on the skirt while running
      z += lean * y * 0.55;
      x += turn * y * 0.35;
      if (h < 0.15) z -= run * 0.08 * (1 - h / 0.15);
      arr[i] = x; arr[i + 1] = y; arr[i + 2] = z;
    }
    pos.needsUpdate = true;
    this.geo.computeVertexNormals();

    this.bodyGroup.position.y = hop * 0.22;
    this.bodyGroup.rotation.z = -turn * 0.18;
    // face follows the deformed surface
    this.face.position.set(turn * 0.12, (sy - 1) * 0.55 - flat * 0.25, lean * 0.35 + (sxz - 1) * 0.4);
    this.face.scale.set(sxz, Math.min(1.15, sy), 1);
    this.antennae.forEach((a, i) => { a.position.y = 1.18 * sy - flat * 0.3 + Math.sin(t * 10 + i) * 0.02 * (1 + this.wobbleKick * 4); a.position.z = 0.02 + lean * 0.6; });
    this.hatAnchor.position.set(0, 1.1 * sy - flat * 0.35, lean * 0.45);

    // shadow shrinks when airborne
    const s = Math.max(0.35, 1 - groundGap * 0.22);
    this.shadow.scale.set(s * (1 + spread * 0.3), s * (1 + flat * 0.4), 1);
    this.shadow.position.y = 0.02 - groundGap / this.root.scale.y;
    (this.shadow.material as THREE.MeshBasicMaterial).opacity = s;

    this.updateFace(dt);
    if (this.rainbow) (this.mat.color as THREE.Color).setHSL((t * 0.25) % 1, 0.85, 0.55);
  }

  private updateFace(dt: number) {
    if (this.exprOverride) { this.exprOverride.t -= dt; if (this.exprOverride.t <= 0) this.exprOverride = null; }
    this.expr = this.exprOverride?.e ?? EXPR_FOR[this.anim];
    const e = this.expr;
    // blinking
    this.nextBlink -= dt;
    if (this.nextBlink <= 0) { this.blink = 1; this.nextBlink = 2 + Math.random() * 3; }
    this.blink = Math.max(0, this.blink - dt * 9);
    const lidBase = e === 'angry' ? 0.42 : e === 'determined' ? 0.25 : e === 'hurt' ? 0.75 : e === 'scared' ? 0 : 0.05;
    const lidAmt = Math.max(lidBase, this.blink > 0 ? 1 - Math.abs(this.blink - 0.5) * 2 : 0);
    this.lids.forEach((l) => { l.rotation.x = damp(l.rotation.x, -1.6 + lidAmt * 1.55, 30, dt); });
    const browAng = e === 'angry' ? 0.45 : e === 'determined' ? 0.3 : e === 'scared' ? -0.4 : e === 'hurt' ? -0.25 : e === 'excited' ? -0.15 : -0.08;
    const browY = e === 'scared' || e === 'excited' ? 0.98 : 0.9;
    this.brows.forEach((b, i) => { const s = i === 0 ? -1 : 1; b.rotation.z = damp(b.rotation.z, Math.PI / 2 - browAng * s, 14, dt); b.position.y = damp(b.position.y, browY, 10, dt); });
    const pupilScale = e === 'scared' ? 0.65 : e === 'excited' ? 1.2 : 1;
    this.pupils.forEach((p, i) => {
      p.scale.setScalar(damp(p.scale.x, pupilScale, 10, dt));
      p.position.x = damp(p.position.x, clamp(this.lookTarget.x, -1, 1) * 0.04 + (e === 'angry' ? (i === 0 ? 0.015 : -0.015) : 0), 8, dt);
      p.position.y = damp(p.position.y, clamp(this.lookTarget.y, -1, 1) * 0.035, 8, dt);
    });
    const open = e === 'scared' || e === 'excited' || e === 'hurt' || (e === 'happy' && this.anim === 'victory');
    this.mouthOpen.visible = open; this.mouth.visible = !open;
    if (!open) {
      const smile = e === 'happy' ? 1 : e === 'determined' ? 0.4 : e === 'angry' ? -0.8 : 0.2;
      this.mouth.rotation.z = smile >= 0 ? Math.PI : 0;
      this.mouth.scale.set(1, Math.abs(smile) * 0.8 + 0.2, 1);
      this.mouth.position.y = smile >= 0 ? 0.49 : 0.43;
    } else {
      this.mouthOpen.scale.y = (e === 'scared' ? 1.2 : 0.8) * (0.9 + Math.sin(this.t * 20) * 0.1);
    }
  }
  get material() { return this.mat; }
}
