import * as THREE from 'three';
import { CELL, DOOR, WALL_H } from '../core/GameConfig';
import type { DoorState, EventBus } from '../core/EventBus';
import type { Exit } from './Layout';
import { doorMetal } from '../visuals/TextureFactory';

/**
 * Exit door: CLOSED -> OPENING -> OPEN -> PLAYER_TRANSITION -> CLOSING -> SEALED.
 * Opening emits events (sound + door:opened); it never loads a level itself. TransitionManager listens.
 */
export class ExitDoor {
  state: DoorState = 'CLOSED';
  readonly group = new THREE.Group();
  private pivot = new THREE.Group();
  private t = 0; private angle = 0;
  private sealBar: THREE.Mesh; private light: THREE.PointLight; private sign: THREE.Mesh;
  /** World position of the door centre (on the wall plane) and its outward direction. */
  readonly center: THREE.Vector3; readonly out: THREE.Vector3;
  private disp: { dispose(): void }[] = [];
  constructor(exit: Exit, private bus: EventBus) {
    const { dx, dy } = exit;
    // the door plane sits on the boundary between the room cell and the door cell
    this.center = new THREE.Vector3((exit.x + 0.5 - dx * 0.5) * CELL, 0, (exit.y + 0.5 - dy * 0.5) * CELL);
    this.out = new THREE.Vector3(dx, 0, dy);
    this.group.position.copy(this.center);
    this.group.rotation.y = Math.atan2(dx, dy); // local +z points out of the room
    const dm = doorMetal(); this.disp.push(dm.map, dm.normal);
    const w = CELL * 0.86, h = 2.1;
    const frameMat = new THREE.MeshStandardMaterial({ color: '#2b2a27', roughness: 0.6, metalness: 0.5 });
    const doorMat = new THREE.MeshStandardMaterial({ map: dm.map, normalMap: dm.normal, roughness: 0.55, metalness: 0.6, color: '#a9a9a9' });
    this.disp.push(frameMat, doorMat);
    const mk = (g: THREE.BufferGeometry, m: THREE.Material) => { this.disp.push(g); return new THREE.Mesh(g, m); };
    const jambL = mk(new THREE.BoxGeometry(0.08, h + 0.08, 0.16), frameMat); jambL.position.set(-w / 2 - 0.04, h / 2, 0.02);
    const jambR = jambL.clone(); jambR.position.x = w / 2 + 0.04;
    const head = mk(new THREE.BoxGeometry(w + 0.16, 0.08, 0.16), frameMat); head.position.set(0, h + 0.04, 0.02);
    // filler wall above the door up to the ceiling, wallpaper-coloured
    const filler = mk(new THREE.BoxGeometry(CELL, WALL_H - h - 0.08, 0.1), new THREE.MeshStandardMaterial({ color: '#b09a5c', roughness: 0.9 }));
    filler.position.set(0, h + 0.08 + (WALL_H - h - 0.08) / 2, 0.06);
    const sideW = (CELL - w) / 2 - 0.08;
    const sideL = mk(new THREE.BoxGeometry(sideW, h, 0.1), filler.material as THREE.Material); sideL.position.set(-CELL / 2 + sideW / 2, h / 2, 0.06);
    const sideR = sideL.clone(); sideR.position.x = -sideL.position.x;
    // hinged panel
    this.pivot.position.set(-w / 2, 0, 0.02);
    const panel = mk(new THREE.BoxGeometry(w, h, 0.05), doorMat); panel.position.set(w / 2, h / 2, 0);
    const handle = mk(new THREE.BoxGeometry(0.14, 0.03, 0.05), frameMat); handle.position.set(w - 0.12, 1.0, -0.05);
    const plate = mk(new THREE.BoxGeometry(0.06, 0.18, 0.01), frameMat); plate.position.set(w - 0.1, 1.0, -0.03);
    this.pivot.add(panel, handle, plate);
    // EXIT sign (ref #2): green, self-lit, above the frame on the room side
    const c = document.createElement('canvas'); c.width = 128; c.height = 48; const g = c.getContext('2d')!;
    g.fillStyle = '#1f9a3c'; g.fillRect(0, 0, 128, 48); g.strokeStyle = '#d9ffe0'; g.lineWidth = 3; g.strokeRect(3, 3, 122, 42);
    g.fillStyle = '#ecffef'; g.font = 'bold 30px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('EXIT', 64, 26);
    const st = new THREE.CanvasTexture(c); st.colorSpace = THREE.SRGBColorSpace; this.disp.push(st);
    const signMat = new THREE.MeshStandardMaterial({ map: st, emissive: '#ffffff', emissiveMap: st, emissiveIntensity: 1.4 }); this.disp.push(signMat);
    this.sign = mk(new THREE.BoxGeometry(0.42, 0.16, 0.04), signMat); this.sign.position.set(0, h + 0.3, -0.04);
    // seal bar that slams across once SEALED
    const sealMat = new THREE.MeshStandardMaterial({ color: '#3a0d0b', emissive: '#ff2a1a', emissiveIntensity: 0, metalness: 0.7, roughness: 0.4 }); this.disp.push(sealMat);
    this.sealBar = mk(new THREE.BoxGeometry(w + 0.3, 0.14, 0.06), sealMat); this.sealBar.position.set(0, 1.05, -0.07); this.sealBar.visible = false;
    // light spilling from beyond the door (ref #2: blown-out warm white doorway)
    this.light = new THREE.PointLight('#fff1d0', 0, 9, 1.4); this.light.position.set(0, 1.6, 1.2);
    this.group.add(jambL, jambR, head, filler, sideL, sideR, this.pivot, this.sign, this.sealBar, this.light);
  }
  /** Is the doorway currently passable for collision? */
  passable(): boolean { return (this.state === 'OPEN' || this.state === 'PLAYER_TRANSITION') || (this.state === 'OPENING' && this.angle > 1.0); }
  interact(): boolean {
    if (this.state !== 'CLOSED') return false;
    this.set('OPENING'); this.t = 0;
    this.bus.emit('sound', { pos: this.center.clone(), loudness: 1, kind: 'door', fromPlayer: true });
    this.bus.emit('door:opened', { pos: this.center.clone() });
    return true;
  }
  /** Called by the player controller when the player has fully crossed the threshold. */
  crossed(): void { if (this.state === 'OPEN' || this.state === 'OPENING') { this.set('PLAYER_TRANSITION'); this.bus.emit('transition:begin', {}); } }
  beginClose(): void { if (this.state === 'PLAYER_TRANSITION') { this.set('CLOSING'); this.t = 0; } }
  private set(s: DoorState) { this.state = s; this.bus.emit('door:state', { state: s }); }
  update(dt: number, time: number) {
    this.t += dt;
    const openA = Math.PI * 0.55;
    if (this.state === 'OPENING') {
      // stuck-then-give mechanism: small jolts, then a heavy swing
      const k = Math.min(1, this.t / DOOR.openTime);
      const ease = k < 0.35 ? 0.06 * Math.sin(k * 60) * (k / 0.35) + k * 0.15 : 0.05 + (1 - Math.pow(1 - (k - 0.35) / 0.65, 3)) * 0.95;
      this.angle = openA * Math.max(0, ease);
      if (k >= 1) this.set('OPEN');
    } else if (this.state === 'CLOSING') {
      const k = Math.min(1, this.t / DOOR.closeTime);
      this.angle = openA * (1 - k * k);
      if (k >= 1) { this.angle = 0; this.set('SEALED'); this.sealBar.visible = true; this.bus.emit('transition:sealed', {}); }
    }
    this.pivot.rotation.y = -this.angle; // swings outward (away from the room)
    const open01 = this.angle / openA;
    this.light.intensity = this.state === 'SEALED' ? 0 : 6 * open01;
    const sm = this.sealBar.material as THREE.MeshStandardMaterial; sm.emissiveIntensity = this.state === 'SEALED' ? 1.5 + Math.sin(time * 4) * 0.5 : 0;
    (this.sign.material as THREE.MeshStandardMaterial).emissiveIntensity = 1.2 + (Math.sin(time * 31) > 0.97 ? -0.8 : 0);
  }
  dispose() { this.disp.forEach((d) => d.dispose()); this.light.dispose(); }
}
