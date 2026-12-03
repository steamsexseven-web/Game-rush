// Unified desktop + touch input. Edge-triggered actions are consumed once per frame.
export class Input {
  keys = new Set<string>(); private pressed = new Set<string>(); lookX = 0; lookY = 0; moveX = 0; moveZ = 0; mouseDown = false; rightDown = false; wheel = 0;
  sensitivity = 1; invertY = false; locked = false; touch = false; touchSprint = false; enabled = true;
  constructor(private canvas: HTMLCanvasElement) {
    addEventListener('keydown', (e) => { if (!this.enabled) return; if (['Tab', 'Space'].includes(e.code)) e.preventDefault(); if (!this.keys.has(e.code)) this.pressed.add(e.code); this.keys.add(e.code); });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => this.keys.clear());
    canvas.addEventListener('mousedown', (e) => { if (e.button === 0) { this.mouseDown = true; this.pressed.add('Mouse0'); } if (e.button === 2) { this.rightDown = true; this.pressed.add('Mouse2'); } });
    addEventListener('mouseup', (e) => { if (e.button === 0) this.mouseDown = false; if (e.button === 2) this.rightDown = false; });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('wheel', (e) => { this.wheel += Math.sign(e.deltaY); }, { passive: true });
    addEventListener('mousemove', (e) => { if (!this.locked) return; this.lookX += e.movementX * 0.0022 * this.sensitivity; this.lookY += e.movementY * 0.0022 * this.sensitivity * (this.invertY ? -1 : 1); });
    document.addEventListener('pointerlockchange', () => { this.locked = document.pointerLockElement === canvas; });
    this.touch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
  }
  lock() { if (!this.touch && document.pointerLockElement !== this.canvas) this.canvas.requestPointerLock?.()?.catch?.(() => {}); }
  unlock() { if (document.pointerLockElement) document.exitPointerLock(); }
  press(code: string) { this.pressed.add(code); }
  hit(code: string) { return this.pressed.has(code); }
  held(code: string) { return this.keys.has(code); }
  axis() {
    let x = this.moveX, z = this.moveZ;
    if (this.held('KeyW') || this.held('ArrowUp')) z -= 1; if (this.held('KeyS') || this.held('ArrowDown')) z += 1;
    if (this.held('KeyA') || this.held('ArrowLeft')) x -= 1; if (this.held('KeyD') || this.held('ArrowRight')) x += 1;
    const l = Math.hypot(x, z); return l > 1 ? [x / l, z / l] : [x, z];
  }
  endFrame() { this.pressed.clear(); this.lookX = 0; this.lookY = 0; this.wheel = 0; }
}
