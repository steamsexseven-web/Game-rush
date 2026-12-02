import { LANES, GRAVITY, JUMP_VELOCITY, SPRING_JUMP_VELOCITY, SLIDE_TIME, LANE_CHANGE_TIME, PLAYER_HEIGHT, PLAYER_SLIDE_HEIGHT, PLAYER_WIDTH, PLAYER_DEPTH } from '../core/constants';
import type { Collider } from '../world/WorldContent';

export type PlayerEvent = 'jump' | 'springJump' | 'land' | 'hardLand' | 'slide' | 'laneLeft' | 'laneRight' | 'bumpWall';

/**
 * Deterministic, input-driven movement (no physics engine needed for the runner core):
 * three lanes, jump arcs, slides, fast-fall, walkable roofs/ramps.
 */
export class PlayerController {
  lane = 1; prevLane = 1;
  x = 0; y = 0; z = 0; vy = 0;
  grounded = true; groundY = 0;
  slideT = 0; laneT = 1;
  springJumps = false;
  flying = false; flyY = 6.2;
  hover = 0; // slimeboard hover height
  onRoof = false;
  events: PlayerEvent[] = [];
  private fromX = 0;
  private fastFall = false;
  private airTime = 0;

  reset() {
    Object.assign(this, { lane: 1, prevLane: 1, x: 0, y: 0, z: 0, vy: 0, grounded: true, groundY: 0, slideT: 0, laneT: 1, flying: false, hover: 0, onRoof: false });
    this.events = []; this.fromX = 0; this.fastFall = false;
  }
  get sliding() { return this.slideT > 0; }
  get height() { return this.sliding ? PLAYER_SLIDE_HEIGHT : PLAYER_HEIGHT; }
  get changingLane() { return this.laneT < 1; }

  move(dir: -1 | 1): boolean {
    const target = this.lane + dir;
    if (target < 0 || target > 2) { this.events.push('bumpWall'); return false; }
    this.prevLane = this.lane; this.lane = target; this.fromX = this.x; this.laneT = 0;
    this.events.push(dir < 0 ? 'laneLeft' : 'laneRight');
    return true;
  }
  /** Undo a lane change after a side bump. */
  bounceBack() { const l = this.prevLane; this.prevLane = this.lane; this.lane = l; this.fromX = this.x; this.laneT = 0; }
  jump(): boolean {
    if (this.flying) return false;
    if (!this.grounded) return false;
    this.vy = this.springJumps ? SPRING_JUMP_VELOCITY : JUMP_VELOCITY;
    this.grounded = false; this.slideT = 0; this.airTime = 0;
    this.events.push(this.springJumps ? 'springJump' : 'jump');
    return true;
  }
  slide(): boolean {
    if (this.flying) return false;
    if (!this.grounded) { this.fastFall = true; this.vy = Math.min(this.vy, -18); return true; }
    this.slideT = SLIDE_TIME; this.events.push('slide');
    return true;
  }

  update(dt: number, speed: number, colliders: Collider[]) {
    this.z -= speed * dt;
    // lane interpolation with ease-out
    if (this.laneT < 1) {
      this.laneT = Math.min(1, this.laneT + dt / LANE_CHANGE_TIME);
      const k = 1 - Math.pow(1 - this.laneT, 3);
      this.x = this.fromX + (LANES[this.lane] - this.fromX) * k;
    } else this.x = LANES[this.lane];
    if (this.slideT > 0) this.slideT -= dt;

    // ground height from walkable colliders (roofs, ramps, crates)
    let ground = 0; this.onRoof = false;
    for (const c of colliders) {
      if (!c.walkable || c.y1 < 0) continue;
      if (Math.abs(this.x - c.x) > (c.w + PLAYER_WIDTH) / 2 - 0.35) continue;
      let top: number;
      if (c.ramp) {
        if (this.z > c.ramp.zLow || this.z < c.ramp.zHigh) continue;
        top = c.ramp.h * (c.ramp.zLow - this.z) / (c.ramp.zLow - c.ramp.zHigh);
        if (this.y < top - 1.2) continue;
      } else {
        if (Math.abs(this.z - c.z) > (c.d + PLAYER_DEPTH) / 2 - 0.1) continue;
        top = c.y1;
        if (this.y < top - 0.45) continue; // below the top: that's a collision, not a landing
      }
      if (top > ground) { ground = top; this.onRoof = !!c.roof || (!!c.ramp && top > 2); }
    }
    this.groundY = ground;

    if (this.flying) {
      this.y += (this.flyY - this.y) * Math.min(1, dt * 3); this.vy = 0; this.grounded = false;
      return;
    }
    const base = ground + this.hover;
    if (this.grounded) {
      if (this.y > base + 0.05) { this.grounded = false; this.vy = 0; } // walked off a roof
      else this.y = base;
    }
    if (!this.grounded) {
      this.airTime += dt;
      this.vy -= GRAVITY * (this.vy < 0 ? 1.25 : 1) * dt;
      this.y += this.vy * dt;
      if (this.y <= base) {
        const hard = this.vy < -17 || this.airTime > 0.9;
        this.y = base; this.vy = 0; this.grounded = true;
        this.events.push(hard ? 'hardLand' : 'land');
        if (this.fastFall) { this.fastFall = false; this.slideT = SLIDE_TIME; this.events.push('slide'); }
      }
    }
  }
}
