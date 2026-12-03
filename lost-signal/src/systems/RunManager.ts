import { Random } from '../core/Random';
/** Picks the next level: random, never the same level twice in a row. */
export class RunManager {
  depth = 0; startTime = 0; current: string | null = null;
  constructor(public pool: string[], private rng = new Random(Random.newSeed())) {}
  nextLevel(): string {
    const options = this.pool.filter((l) => l !== this.current);
    const pickFrom = options.length ? options : this.pool;
    this.current = this.rng.pick(pickFrom);
    return this.current;
  }
  reset(now: number): void { this.depth = 0; this.current = null; this.startTime = now; }
}
