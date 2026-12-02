export type InputAction = 'left' | 'right' | 'up' | 'down' | 'pause';

/**
 * Unified swipe + keyboard input. One gesture produces at most one action:
 * the action fires as soon as the finger travels past the threshold (low latency),
 * then the gesture is "consumed" until the pointer is released.
 */
export class InputManager {
  private queue: InputAction[] = [];
  private startX = 0; private startY = 0; private startT = 0;
  private activeId: number | null = null;
  private consumed = false;
  enabled = false;
  threshold = 28; // css px
  onTap: ((x: number, y: number) => void) | null = null;

  constructor(private el: HTMLElement) {
    el.style.touchAction = 'none';
    el.addEventListener('pointerdown', this.down, { passive: false });
    window.addEventListener('pointermove', this.move, { passive: false });
    window.addEventListener('pointerup', this.up);
    window.addEventListener('pointercancel', this.up);
    window.addEventListener('keydown', this.key);
    // stop browser scroll/zoom/pull-to-refresh from stealing gestures
    el.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });
    document.addEventListener('gesturestart', (e) => e.preventDefault());
  }

  private down = (e: PointerEvent) => {
    if (this.activeId !== null) return;
    this.activeId = e.pointerId;
    this.startX = e.clientX; this.startY = e.clientY; this.startT = performance.now();
    this.consumed = false;
  };
  private move = (e: PointerEvent) => {
    if (e.pointerId !== this.activeId || this.consumed) return;
    const dx = e.clientX - this.startX, dy = e.clientY - this.startY;
    const t = Math.max(this.threshold, Math.min(window.innerWidth, window.innerHeight) * 0.045);
    if (Math.abs(dx) < t && Math.abs(dy) < t) return;
    this.consumed = true;
    if (Math.abs(dx) > Math.abs(dy) * 1.05) this.push(dx > 0 ? 'right' : 'left');
    else this.push(dy > 0 ? 'down' : 'up');
  };
  private up = (e: PointerEvent) => {
    if (e.pointerId !== this.activeId) return;
    this.activeId = null;
    if (!this.consumed && performance.now() - this.startT < 300) this.onTap?.(e.clientX, e.clientY);
  };
  private key = (e: KeyboardEvent) => {
    const map: Record<string, InputAction> = {
      ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
      ArrowUp: 'up', KeyW: 'up', Space: 'up', ArrowDown: 'down', KeyS: 'down', Escape: 'pause', KeyP: 'pause',
    };
    const a = map[e.code];
    if (!a || e.repeat) return;
    if (this.enabled || a === 'pause') { e.preventDefault(); this.push(a); }
  };
  push(a: InputAction) { if (this.enabled || a === 'pause') this.queue.push(a); }
  /** Drain queued actions (max 3 per frame so buffered inputs feel intentional). */
  drain(): InputAction[] { const q = this.queue.splice(0, 3); this.queue.length = 0; return q; }
  clear() { this.queue.length = 0; }
}
