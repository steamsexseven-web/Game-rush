import { describe, it, expect } from 'vitest';
import { PlayerController } from '../../src/player/PlayerController';
import { LANES } from '../../src/core/constants';
import type { Collider } from '../../src/world/WorldContent';

const step = (p: PlayerController, t: number, cols: Collider[] = [], speed = 15) => { for (let i = 0; i < t * 60; i++) p.update(1 / 60, speed, cols); };

describe('PlayerController', () => {
  it('switches lanes and clamps at the edges', () => {
    const p = new PlayerController(); p.reset();
    p.move(-1); step(p, 0.3); expect(p.x).toBeCloseTo(LANES[0]);
    expect(p.move(-1)).toBe(false);
    p.move(1); p.move(1); step(p, 0.3); expect(p.x).toBeCloseTo(LANES[2]);
  });
  it('jumps above a 1 m barrier and lands', () => {
    const p = new PlayerController(); p.reset(); p.jump();
    let maxY = 0; for (let i = 0; i < 60; i++) { p.update(1 / 60, 15, []); maxY = Math.max(maxY, p.y); }
    expect(maxY).toBeGreaterThan(1.9); expect(p.grounded).toBe(true); expect(p.events).toContain('land');
  });
  it('slides with a reduced hitbox and cannot double-jump', () => {
    const p = new PlayerController(); p.reset(); p.slide();
    expect(p.height).toBeLessThan(0.8); p.jump(); expect(p.jump()).toBe(false);
  });
  it('stands on walkable roofs', () => {
    const p = new PlayerController(); p.reset();
    const roof: Collider = { id: 1, x: 0, w: 2.2, y0: 0, y1: 3.2, z: -2, d: 11, soft: false, walkable: true, kind: 'bus', action: 'lane', hit: false, passed: false };
    p.y = 3.3; p.grounded = false; step(p, 0.2, [roof], 1);
    expect(p.y).toBeCloseTo(3.2); expect(p.grounded).toBe(true);
  });
});
