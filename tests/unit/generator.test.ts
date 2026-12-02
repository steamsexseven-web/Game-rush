import { describe, it, expect } from 'vitest';
import { TrackGenerator, validate, stepReachable, type Row } from '../../src/world/TrackGenerator';
import { START_SPEED, MAX_SPEED } from '../../src/core/constants';

describe('TrackGenerator fairness', () => {
  it('rejects a row that blocks all three lanes', () => {
    expect(stepReachable(new Set([0, 1, 2]), null, { d: 50, lanes: ['B', 'B', 'B'] }, 15)).toBeNull();
  });
  it('rejects a dead end where the player cannot reach the only free lane in time', () => {
    const rows: Row[] = [{ d: 50, lanes: ['.', 'B', 'B'] }, { d: 52, lanes: ['B', 'B', '.'] }];
    expect(validate(rows, 25)).toBe(false);
  });
  it('accepts a comfortable slalom', () => {
    const rows: Row[] = [{ d: 50, lanes: ['B', '.', '.'] }, { d: 75, lanes: ['.', '.', 'B'] }];
    expect(validate(rows, 15)).toBe(true);
  });
  for (const speed of [START_SPEED, 20, MAX_SPEED]) {
    it(`every generated stream is passable at ${speed} m/s (20 seeds x 4 km)`, () => {
      for (let seed = 1; seed <= 20; seed++) {
        const g = new TrackGenerator(seed);
        const rows = g.generate(4000, 2000, speed);
        expect(rows.length).toBeGreaterThan(40);
        expect(validate(rows, speed)).toBe(true);
        for (let i = 1; i < rows.length; i++) expect(rows[i].d).toBeGreaterThan(rows[i - 1].d);
      }
    });
  }
  it('is deterministic for the same seed', () => {
    const a = new TrackGenerator(7).generate(1500, 0, 15);
    const b = new TrackGenerator(7).generate(1500, 0, 15);
    expect(a).toEqual(b);
  });
});
