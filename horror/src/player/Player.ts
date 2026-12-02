import * as THREE from 'three';
import type { Level } from '../world/Level';
import type { Input } from './Input';

/** First-person body: movement, head bob, crouch, stamina, flashlight (battery), noise emission, hiding. */
export class Player {
  readonly pos = new THREE.Vector3();
  yaw = 0; pitch = 0;
  height = 1.65; crouching = false;
  stamina = 1; battery = 1; flashlightOn = true;
  hidden = false; hideSpot: { pos: THREE.Vector3; facing: number } | null = null;
  noise = 0; // 0..1 how loud the player is right now
  private bob = 0; private stepPhase = 0;
  speed = 0;
  readonly flashlight: THREE.SpotLight;
  private flashTarget = new THREE.Object3D();
  private sway = new THREE.Vector2();
  onStep: ((run: boolean) => void) | null = null;
  exhausted = false;
  readonly beam: THREE.Mesh;
  constructor(private cam: THREE.PerspectiveCamera, scene: THREE.Scene) {
    this.flashlight = new THREE.SpotLight(0xfff1d8, 38, 24, 0.5, 0.45, 1.6);
    this.flashlight.castShadow = true; this.flashlight.shadow.mapSize.set(1024, 1024); this.flashlight.shadow.bias = -0.0006; this.flashlight.shadow.camera.near = 0.15;
    // light cookie-like ring: subtle second inner spot gives a hot centre + falloff halo
    scene.add(this.flashlight, this.flashTarget); this.flashlight.target = this.flashTarget;
    const g = new THREE.ConeGeometry(0.9, 6, 24, 1, true); g.translate(0, -3, 0); g.rotateX(-Math.PI / 2);
    this.beam = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xfff1d8, transparent: true, opacity: 0.025, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
    scene.add(this.beam);
  }
  setShadowSize(n: number, on: boolean) { this.flashlight.castShadow = on; this.flashlight.shadow.mapSize.set(n, n); this.flashlight.shadow.map?.dispose(); (this.flashlight.shadow as any).map = null; }
  spawn(x: number, z: number, yaw: number) { this.pos.set(x, 0, z); this.yaw = yaw; this.pitch = 0; this.stamina = 1; this.hidden = false; this.hideSpot = null; this.crouching = false; }

  update(dt: number, input: Input, level: Level, t: number) {
    const look = input.takeLook();
    if (this.hidden && this.hideSpot) {
      // peek through the locker slits: limited look around
      this.yaw = this.hideSpot.facing + Math.max(-0.5, Math.min(0.5, (this.yaw - this.hideSpot.facing) - look.x));
      this.pitch = Math.max(-0.3, Math.min(0.3, this.pitch - look.y));
      this.pos.copy(this.hideSpot.pos); this.noise = 0; this.speed = 0;
      this.cam.position.set(this.pos.x, 1.62, this.pos.z);
      this.cam.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
      this.flashlight.intensity = 0; this.beam.visible = false;
      return;
    }
    this.yaw -= look.x; this.pitch = Math.max(-1.35, Math.min(1.35, this.pitch - look.y));
    if (input.consume('KeyC')) this.crouching = !this.crouching;
    const mv = new THREE.Vector2(input.move.x, input.move.y); if (mv.length() > 1) mv.normalize();
    const moving = mv.length() > 0.05;
    let running = input.run && moving && !this.crouching && !this.exhausted && mv.y > 0.2;
    if (running) { this.stamina -= dt / 6; if (this.stamina <= 0) { this.stamina = 0; this.exhausted = true; } }
    else { this.stamina = Math.min(1, this.stamina + dt / (moving ? 9 : 5)); if (this.exhausted && this.stamina > 0.35) this.exhausted = false; }
    if (this.exhausted) running = false;
    const target = this.crouching ? 1.35 : running ? 4.9 : 2.5;
    this.speed += (target * mv.length() - this.speed) * Math.min(1, dt * 8);
    const fwd = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)), right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    const dir = fwd.multiplyScalar(mv.y).add(right.multiplyScalar(mv.x)); if (dir.lengthSq() > 0) dir.normalize();
    let nx = this.pos.x + dir.x * this.speed * dt, nz = this.pos.z + dir.z * this.speed * dt;
    [nx, nz] = level.collide(nx, nz, 0.32);
    this.pos.x = nx; this.pos.z = nz;
    // head bob + footsteps
    const h = this.crouching ? 1.05 : 1.65; this.height += (h - this.height) * Math.min(1, dt * 8);
    if (moving && this.speed > 0.3) {
      this.bob += dt * this.speed * 2.3;
      const ph = Math.floor(this.bob / Math.PI); if (ph !== this.stepPhase) { this.stepPhase = ph; this.onStep?.(running); }
    }
    const bobY = Math.abs(Math.sin(this.bob)) * 0.05 * Math.min(1, this.speed / 2.5), bobX = Math.sin(this.bob) * 0.025 * Math.min(1, this.speed / 2.5);
    this.noise = running ? 1 : this.crouching ? 0.05 : moving ? 0.3 : 0;
    // breathing sway when exhausted / idle
    const breathe = Math.sin(t * (this.exhausted ? 4 : 1.3)) * (this.exhausted ? 0.012 : 0.004);
    this.cam.position.set(this.pos.x + right.x * bobX, this.height + bobY + breathe, this.pos.z + right.z * bobX);
    this.cam.rotation.set(this.pitch + breathe * 0.5, this.yaw, Math.sin(this.bob) * 0.006 * this.speed, 'YXZ');
    // flashlight lags behind the view a little (weight), flickers when battery is low
    if (input.consume('KeyF')) this.flashlightOn = !this.flashlightOn;
    if (this.flashlightOn) this.battery = Math.max(0, this.battery - dt / 170);
    this.sway.x += (this.yaw - this.sway.x) * Math.min(1, dt * 14); this.sway.y += (this.pitch - this.sway.y) * Math.min(1, dt * 14);
    const lp = new THREE.Vector3(0.18, -0.22, -0.1).applyEuler(new THREE.Euler(this.pitch, this.yaw, 0, 'YXZ')).add(this.cam.position);
    this.flashlight.position.copy(lp);
    const aim = new THREE.Vector3(0, 0, -6).applyEuler(new THREE.Euler(this.sway.y, this.sway.x, 0, 'YXZ'));
    this.flashTarget.position.copy(this.cam.position).add(aim);
    let inten = this.flashlightOn && this.battery > 0 ? 38 : 0;
    if (this.battery < 0.15 && inten > 0) inten *= Math.sin(t * 23) * Math.sin(t * 7) > 0.2 ? 0.15 : 0.7 + this.battery * 2;
    this.flashlight.intensity = inten;
    this.beam.visible = false; this.beam.position.copy(lp); this.beam.lookAt(this.flashTarget.position); (this.beam.material as THREE.MeshBasicMaterial).opacity = 0.022 * (inten / 38);
  }
  forward() { return new THREE.Vector3(-Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), -Math.cos(this.yaw) * Math.cos(this.pitch)); }
}
