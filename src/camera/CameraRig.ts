import * as THREE from 'three';
import { damp } from '../core/constants';

/** Third-person chase camera with inertia, lane lean, jump follow, landing dip and trauma shake. */
export class CameraRig {
  readonly camera: THREE.PerspectiveCamera;
  private pos = new THREE.Vector3(0, 4, 8);
  private look = new THREE.Vector3();
  private trauma = 0;
  private dip = 0;
  private t = 0;
  height = 3.3; distance = 6.4; lookAhead = 7;
  chaseLift = 0; // extra height while Turbo Pig is close so he never blocks the slime
  fovBase = 62;
  fovBoost = 0;

  constructor(aspect: number) {
    this.camera = new THREE.PerspectiveCamera(this.fovBase, aspect, 0.1, 400);
  }
  shake(amount: number) { this.trauma = Math.min(1, this.trauma + amount); }
  landDip(v: number) { this.dip = Math.min(0.5, this.dip + v); }
  snap(target: THREE.Vector3) {
    this.pos.set(target.x * 0.6, this.height, target.z + this.distance);
    this.look.set(target.x * 0.7, 1.2, target.z - this.lookAhead);
  }

  update(dt: number, target: THREE.Vector3, speedK: number) {
    this.t += dt;
    const desired = new THREE.Vector3(target.x * 0.62, this.height + this.chaseLift + target.y * 0.55 - this.dip, target.z + this.distance + speedK * 0.8);
    this.pos.x = damp(this.pos.x, desired.x, 7, dt);
    this.pos.y = damp(this.pos.y, desired.y, 5, dt);
    this.pos.z = damp(this.pos.z, desired.z, 18, dt);
    const lookT = new THREE.Vector3(target.x * 0.75, 1.1 + target.y * 0.65, target.z - this.lookAhead);
    this.look.x = damp(this.look.x, lookT.x, 9, dt);
    this.look.y = damp(this.look.y, lookT.y, 6, dt);
    this.look.z = lookT.z;
    this.dip = damp(this.dip, 0, 6, dt);
    this.trauma = Math.max(0, this.trauma - dt * 1.6);
    const s = this.trauma * this.trauma * 0.35;
    this.camera.position.set(
      this.pos.x + s * Math.sin(this.t * 41.3),
      this.pos.y + s * Math.sin(this.t * 37.1 + 1.2),
      this.pos.z);
    this.camera.lookAt(this.look);
    this.camera.rotation.z += (this.look.x - this.pos.x) * -0.012 + s * 0.08 * Math.sin(this.t * 29);
    const fov = this.fovBase + speedK * 8 + this.fovBoost;
    if (Math.abs(this.camera.fov - fov) > 0.05) { this.camera.fov = damp(this.camera.fov, fov, 3, dt); this.camera.updateProjectionMatrix(); }
  }
  resize(aspect: number) {
    this.camera.aspect = aspect;
    // portrait phones need a wider vertical FOV so all three lanes stay visible
    this.fovBase = aspect < 0.7 ? 70 : aspect < 1 ? 66 : 58;
    this.camera.updateProjectionMatrix();
  }
}
