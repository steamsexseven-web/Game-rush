/** Unified input: keyboard+mouse (pointer lock) and touch (left stick, right look-drag, buttons). */
export class PlayerInput {
  move = { x: 0, y: 0 }; look = { dx: 0, dy: 0 };
  run = false; crouch = false;
  private keys = new Set<string>();
  private pressed = new Set<string>();
  readonly touch: boolean;
  private stickId: number | null = null; private stickOrigin = { x: 0, y: 0 };
  private lookId: number | null = null; private lookLast = { x: 0, y: 0 };
  private runToggle = false; private crouchToggle = false;
  enabled = true;
  constructor(canvas: HTMLCanvasElement, private ui: HTMLElement) {
    this.touch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
    addEventListener('keydown', (e) => { if (!this.keys.has(e.code)) this.pressed.add(e.code); this.keys.add(e.code); if (e.code === 'Space') e.preventDefault(); });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => this.keys.clear());
    addEventListener('mousemove', (e) => { if (document.pointerLockElement === canvas) { this.look.dx += e.movementX; this.look.dy += e.movementY; } });
    addEventListener('mousedown', (e) => { if (document.pointerLockElement === canvas) this.pressed.add(e.button === 0 ? 'Mouse0' : 'Mouse2'); });
    if (this.touch) this.bindTouch();
  }
  private bindTouch() {
    const stick = this.ui.querySelector<HTMLElement>('#stick')!, knob = this.ui.querySelector<HTMLElement>('#knob')!;
    const zone = this.ui.querySelector<HTMLElement>('#touch')!;
    zone.addEventListener('touchstart', (e) => {
      for (const t of Array.from(e.changedTouches)) {
        const el = t.target as HTMLElement; if (el.closest('.tbtn')) continue;
        if (t.clientX < innerWidth * 0.45 && this.stickId === null) {
          this.stickId = t.identifier; this.stickOrigin = { x: t.clientX, y: t.clientY };
          stick.style.display = 'block'; stick.style.left = t.clientX - 60 + 'px'; stick.style.top = t.clientY - 60 + 'px'; knob.style.transform = 'translate(0px,0px)';
        } else if (this.lookId === null) { this.lookId = t.identifier; this.lookLast = { x: t.clientX, y: t.clientY }; }
      }
      e.preventDefault();
    }, { passive: false });
    zone.addEventListener('touchmove', (e) => {
      for (const t of Array.from(e.changedTouches)) {
        if (t.identifier === this.stickId) {
          let dx = t.clientX - this.stickOrigin.x, dy = t.clientY - this.stickOrigin.y; const L = Math.hypot(dx, dy), m = 55;
          if (L > m) { dx *= m / L; dy *= m / L; }
          this.move.x = dx / m; this.move.y = -dy / m; knob.style.transform = `translate(${dx}px,${dy}px)`;
        } else if (t.identifier === this.lookId) {
          this.look.dx += (t.clientX - this.lookLast.x) * 2.2; this.look.dy += (t.clientY - this.lookLast.y) * 2.2; this.lookLast = { x: t.clientX, y: t.clientY };
        }
      }
      e.preventDefault();
    }, { passive: false });
    const end = (e: TouchEvent) => {
      for (const t of Array.from(e.changedTouches)) {
        if (t.identifier === this.stickId) { this.stickId = null; this.move.x = this.move.y = 0; stick.style.display = 'none'; }
        if (t.identifier === this.lookId) this.lookId = null;
      }
    };
    zone.addEventListener('touchend', end); zone.addEventListener('touchcancel', end);
    const btn = (id: string, fn: () => void) => this.ui.querySelector<HTMLElement>(id)!.addEventListener('touchstart', (e) => { e.preventDefault(); e.stopPropagation(); fn(); }, { passive: false });
    btn('#bUse', () => this.pressed.add('KeyE'));
    btn('#bThrow', () => this.pressed.add('KeyF'));
    btn('#bDrink', () => this.pressed.add('KeyQ'));
    btn('#bRun', () => { this.runToggle = !this.runToggle; this.crouchToggle = false; this.syncBtns(); });
    btn('#bCrouch', () => { this.crouchToggle = !this.crouchToggle; this.runToggle = false; this.syncBtns(); });
    btn('#bPause', () => this.pressed.add('Escape'));
  }
  private syncBtns() {
    this.ui.querySelector('#bRun')!.classList.toggle('on', this.runToggle);
    this.ui.querySelector('#bCrouch')!.classList.toggle('on', this.crouchToggle);
  }
  resetToggles() { this.runToggle = this.crouchToggle = false; if (this.touch) this.syncBtns(); }
  /** Sample once per frame. */
  poll() {
    if (!this.touch) {
      const k = (c: string) => this.keys.has(c);
      this.move.x = (k('KeyD') || k('ArrowRight') ? 1 : 0) - (k('KeyA') || k('ArrowLeft') ? 1 : 0);
      this.move.y = (k('KeyW') || k('ArrowUp') ? 1 : 0) - (k('KeyS') || k('ArrowDown') ? 1 : 0);
      this.run = k('ShiftLeft') || k('ShiftRight');
      this.crouch = k('ControlLeft') || k('KeyC');
    } else {
      // pushing the stick fully also runs when run-toggle is on
      this.run = this.runToggle && Math.hypot(this.move.x, this.move.y) > 0.5; this.crouch = this.crouchToggle;
    }
    if (!this.enabled) { this.move.x = this.move.y = 0; this.run = false; }
  }
  consumeLook() { const l = { ...this.look }; this.look.dx = this.look.dy = 0; return l; }
  justPressed(code: string) { const has = this.pressed.has(code); this.pressed.delete(code); return has; }
  clearPressed() { this.pressed.clear(); }
}
