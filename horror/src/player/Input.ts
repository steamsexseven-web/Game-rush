/** Desktop (WASD + pointer lock) and mobile (virtual joystick + look drag + buttons) input. */
export class Input {
  move = { x: 0, y: 0 };
  look = { x: 0, y: 0 };
  run = false; crouch = false;
  private keys = new Set<string>();
  private pressed = new Set<string>();
  sensitivity = 1;
  touch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
  private joyId: number | null = null; private joyStart = { x: 0, y: 0 };
  private lookId: number | null = null; private lookLast = { x: 0, y: 0 };
  enabled = false;
  constructor(private canvas: HTMLCanvasElement) {
    addEventListener('keydown', (e) => { if (e.repeat) return; this.keys.add(e.code); this.pressed.add(e.code); if (['Space', 'ArrowUp', 'ArrowDown'].includes(e.code)) e.preventDefault(); });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => this.keys.clear());
    addEventListener('mousemove', (e) => { if (document.pointerLockElement === canvas && this.enabled) { this.look.x += e.movementX * 0.0022 * this.sensitivity; this.look.y += e.movementY * 0.0022 * this.sensitivity; } });
    canvas.addEventListener('click', () => { if (this.enabled && !this.touch && document.pointerLockElement !== canvas) canvas.requestPointerLock?.(); });
    const joy = document.getElementById('joy')!, knob = document.getElementById('joy-knob')!;
    canvas.addEventListener('touchstart', (e) => {
      for (const t of Array.from(e.changedTouches)) {
        if (t.clientX < innerWidth * 0.45 && this.joyId === null) { this.joyId = t.identifier; this.joyStart = { x: t.clientX, y: t.clientY }; joy.style.left = `${t.clientX - 60}px`; joy.style.top = `${t.clientY - 60}px`; joy.classList.add('on'); }
        else if (this.lookId === null) { this.lookId = t.identifier; this.lookLast = { x: t.clientX, y: t.clientY }; }
      }
      e.preventDefault();
    }, { passive: false });
    canvas.addEventListener('touchmove', (e) => {
      for (const t of Array.from(e.changedTouches)) {
        if (t.identifier === this.joyId) {
          let dx = t.clientX - this.joyStart.x, dy = t.clientY - this.joyStart.y; const d = Math.hypot(dx, dy), max = 55;
          if (d > max) { dx *= max / d; dy *= max / d; }
          this.move.x = dx / max; this.move.y = -dy / max; knob.style.transform = `translate(${dx}px,${dy}px)`;
          this.run = d > max * 0.98 && this.runToggle;
        } else if (t.identifier === this.lookId) {
          this.look.x += (t.clientX - this.lookLast.x) * 0.0055 * this.sensitivity; this.look.y += (t.clientY - this.lookLast.y) * 0.0055 * this.sensitivity;
          this.lookLast = { x: t.clientX, y: t.clientY };
        }
      }
      e.preventDefault();
    }, { passive: false });
    const end = (e: TouchEvent) => { for (const t of Array.from(e.changedTouches)) { if (t.identifier === this.joyId) { this.joyId = null; this.move.x = this.move.y = 0; knob.style.transform = ''; joy.classList.remove('on'); } if (t.identifier === this.lookId) this.lookId = null; } };
    canvas.addEventListener('touchend', end); canvas.addEventListener('touchcancel', end);
    const btn = (id: string, down: () => void, up?: () => void) => { const el = document.getElementById(id); if (!el) return; el.addEventListener('touchstart', (e) => { e.preventDefault(); e.stopPropagation(); down(); el.classList.add('on'); }, { passive: false }); el.addEventListener('touchend', (e) => { e.preventDefault(); up?.(); el.classList.remove('on'); }); el.addEventListener('click', () => down()); };
    btn('b-run', () => { this.runToggle = !this.runToggle; document.getElementById('b-run')!.classList.toggle('active', this.runToggle); });
    btn('b-crouch', () => this.pressed.add('KeyC'));
    btn('b-light', () => this.pressed.add('KeyF'));
    btn('b-use', () => this.pressed.add('KeyE'));
  }
  private runToggle = false;
  /** Called once per frame. */
  poll() {
    if (!this.touch || this.joyId === null) {
      const k = this.keys;
      this.move.x = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0);
      this.move.y = (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0);
      if (!this.touch) this.run = k.has('ShiftLeft') || k.has('ShiftRight');
      else this.run = this.runToggle && Math.hypot(this.move.x, this.move.y) > 0.1;
    }
    if (this.touch && this.joyId !== null) this.run = this.runToggle;
  }
  consume(code: string) { const h = this.pressed.has(code); this.pressed.delete(code); return h; }
  takeLook() { const l = { ...this.look }; this.look.x = this.look.y = 0; return l; }
  clear() { this.pressed.clear(); this.keys.clear(); this.move.x = this.move.y = 0; this.look.x = this.look.y = 0; }
}
