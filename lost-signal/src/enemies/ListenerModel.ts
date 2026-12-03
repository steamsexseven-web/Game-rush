import * as THREE from 'three';
/**
 * THE LISTENER — procedural rig, no external assets.
 * Silhouette: 2.5 m, emaciated, stooped torso, eyeless elongated head with two huge membranous "ear" fans,
 * very long arms whose fingers almost drag on the carpet, digitigrade legs. Pale jaundiced skin matching the Lobby palette.
 * Animation is fully procedural: gait cycle driven by distance travelled, breathing, head tracking of sounds, ear flaring.
 */
export class ListenerModel {
  root = new THREE.Group(); private hips = new THREE.Group(); private chest = new THREE.Group(); private neck = new THREE.Group(); private head = new THREE.Group();
  private legs: { thigh: THREE.Group; shin: THREE.Group; foot: THREE.Group; side: number }[] = [];
  private arms: { up: THREE.Group; low: THREE.Group; side: number }[] = [];
  private ears: THREE.Mesh[] = [];
  private phase = 0; private t = 0; private disp: { dispose(): void }[] = [];
  /** 0 = calm, 1 = listening (frozen, head cocked), 2 = hunting. Smoothed internally. */
  private listen = 0; private hunt = 0; private headTarget = new THREE.Vector3(); private hasHeadTarget = false;
  constructor() {
    const skin = new THREE.MeshStandardMaterial({ color: '#b7a77c', roughness: 0.75, metalness: 0.0 });
    const dark = new THREE.MeshStandardMaterial({ color: '#4a3d2a', roughness: 0.9 });
    const membrane = new THREE.MeshStandardMaterial({ color: '#c7a582', roughness: 0.55, side: THREE.DoubleSide, transparent: true, opacity: 0.92, emissive: '#3b1d10', emissiveIntensity: 0.3 });
    this.disp.push(skin, dark, membrane);
    const cap = (r: number, len: number, m: THREE.Material) => { const g = new THREE.CapsuleGeometry(r, len, 4, 8); this.disp.push(g); const me = new THREE.Mesh(g, m); me.castShadow = true; return me; };
    this.root.add(this.hips); this.hips.position.y = 1.18;
    const pelvis = cap(0.11, 0.14, skin); pelvis.rotation.z = Math.PI / 2; this.hips.add(pelvis);
    // spine: stooped forward
    this.hips.add(this.chest); this.chest.position.y = 0.08; this.chest.rotation.x = 0.55;
    const spine = cap(0.09, 0.62, skin); spine.position.y = 0.38; this.chest.add(spine);
    const ribs = cap(0.16, 0.22, skin); ribs.position.set(0, 0.62, 0.02); ribs.scale.set(1.15, 1, 0.8); this.chest.add(ribs);
    // visible vertebrae ridge
    for (let i = 0; i < 7; i++) { const v = cap(0.025, 0.02, dark); v.position.set(0, 0.15 + i * 0.1, -0.1); this.chest.add(v); }
    this.chest.add(this.neck); this.neck.position.y = 0.86; this.neck.rotation.x = 0.5;
    const neckM = cap(0.05, 0.26, skin); neckM.position.y = 0.15; this.neck.add(neckM);
    this.neck.add(this.head); this.head.position.y = 0.34;
    const skull = cap(0.12, 0.22, skin); skull.rotation.x = Math.PI / 2 - 0.3; skull.position.z = 0.08; this.head.add(skull);
    const jaw = cap(0.07, 0.12, dark); jaw.rotation.x = Math.PI / 2; jaw.position.set(0, -0.09, 0.17); this.head.add(jaw);
    // ear fans: thin curved membranes, the creature's "eyes"
    for (const side of [-1, 1]) {
      const shape = new THREE.Shape(); shape.moveTo(0, 0); shape.bezierCurveTo(0.15, 0.35, 0.45, 0.42, 0.5, 0.1); shape.bezierCurveTo(0.42, -0.12, 0.2, -0.2, 0, 0);
      const g = new THREE.ShapeGeometry(shape, 10); this.disp.push(g);
      const ear = new THREE.Mesh(g, membrane); ear.position.set(side * 0.09, 0.04, 0.02); ear.rotation.set(0, side > 0 ? -0.3 : Math.PI + 0.3, side * 0.25);
      this.head.add(ear); this.ears.push(ear);
    }
    // arms: shoulder -> upper -> lower -> long fingers
    for (const side of [-1, 1]) {
      const up = new THREE.Group(); up.position.set(side * 0.22, 0.72, 0.02); this.chest.add(up);
      const um = cap(0.045, 0.55, skin); um.position.y = -0.32; up.add(um);
      const low = new THREE.Group(); low.position.y = -0.64; up.add(low);
      const lm = cap(0.035, 0.6, skin); lm.position.y = -0.34; low.add(lm);
      for (let f = 0; f < 3; f++) { const fg = cap(0.012, 0.22, dark); fg.position.set((f - 1) * 0.025, -0.78, 0.02 * f); fg.rotation.x = 0.15 * f; low.add(fg); }
      this.arms.push({ up, low, side });
    }
    // digitigrade legs
    for (const side of [-1, 1]) {
      const thigh = new THREE.Group(); thigh.position.set(side * 0.12, 0, 0); this.hips.add(thigh);
      const tm = cap(0.06, 0.42, skin); tm.position.y = -0.26; thigh.add(tm);
      const shin = new THREE.Group(); shin.position.y = -0.52; thigh.add(shin);
      const sm = cap(0.045, 0.4, skin); sm.position.y = -0.24; shin.add(sm);
      const foot = new THREE.Group(); foot.position.y = -0.5; shin.add(foot);
      const fm = cap(0.035, 0.2, dark); fm.rotation.x = Math.PI / 2; fm.position.z = 0.1; foot.add(fm);
      this.legs.push({ thigh, shin, foot, side });
    }
  }
  lookAt(p: THREE.Vector3 | null) { if (p) { this.headTarget.copy(p); this.hasHeadTarget = true; } else this.hasHeadTarget = false; }
  /** speed m/s, listening/hunting flags drive the pose blend. */
  update(dt: number, speed: number, listening: boolean, hunting: boolean) {
    this.t += dt;
    this.listen += ((listening ? 1 : 0) - this.listen) * Math.min(1, dt * 4);
    this.hunt += ((hunting ? 1 : 0) - this.hunt) * Math.min(1, dt * 3);
    this.phase += speed * dt * (hunting ? 2.2 : 2.6);
    const p = this.phase, amp = Math.min(1, speed / 1.5);
    const breathe = Math.sin(this.t * (1.3 + this.hunt * 2)) * 0.03;
    // body: heavy bob, side sway, torso dips lower when hunting
    this.hips.position.y = 1.18 - this.hunt * 0.14 + Math.abs(Math.sin(p)) * 0.07 * amp;
    this.hips.rotation.z = Math.sin(p) * 0.07 * amp;
    this.chest.rotation.x = 0.55 + this.hunt * 0.35 - this.listen * 0.25 + breathe;
    this.chest.rotation.y = Math.sin(p) * 0.12 * amp;
    // legs: phase-offset swing with knee flex on the forward swing
    this.legs.forEach((L, i) => {
      const ph = p + i * Math.PI; const s = Math.sin(ph);
      L.thigh.rotation.x = -s * 0.55 * amp - 0.25;
      L.shin.rotation.x = 0.55 + Math.max(0, Math.cos(ph)) * 0.7 * amp;
      L.foot.rotation.x = -0.35 - s * 0.2 * amp;
    });
    // arms: pendulous drag; raised forward when hunting; twitching fingers while listening
    this.arms.forEach((A, i) => {
      const ph = p + i * Math.PI + 0.4;
      A.up.rotation.x = -0.6 + Math.sin(ph) * 0.35 * amp - this.hunt * 0.7 + Math.sin(this.t * 0.7 + i) * 0.04;
      A.up.rotation.z = A.side * (0.12 + this.listen * 0.25);
      A.low.rotation.x = -0.25 - this.hunt * 0.5 + Math.sin(this.t * 11 + i) * 0.03 * this.listen;
    });
    // head: cocked sideways when listening, tracks the sound, jitters (unsettling)
    let yaw = 0, pitch = 0;
    if (this.hasHeadTarget) {
      const local = this.root.worldToLocal(this.headTarget.clone());
      yaw = Math.max(-1.1, Math.min(1.1, Math.atan2(local.x, local.z))); pitch = Math.max(-0.4, Math.min(0.4, -local.y * 0.1));
    }
    const jitter = Math.sin(this.t * 37) * Math.sin(this.t * 3.1) * 0.05 * (0.4 + this.listen);
    this.head.rotation.set(-0.7 + pitch + this.listen * 0.2, yaw * 0.7 + jitter, this.listen * 0.5 * Math.sin(this.t * 0.6 + 1));
    this.neck.rotation.y = yaw * 0.3;
    this.ears.forEach((e, i) => { const s = i ? 1 : -1; e.rotation.z = s * (0.25 + this.listen * 0.55 + Math.sin(this.t * 6 + i) * 0.04 * (1 + this.hunt)); e.scale.setScalar(1 + this.listen * 0.25); });
  }
  dispose() { this.disp.forEach((d) => d.dispose()); }
}
