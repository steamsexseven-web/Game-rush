import { clamp, lerp } from '../core/constants';

/**
 * Turbo Pig pursuit model. `danger` (0..1) is how close he is. Mistakes raise it, clean running lowers it.
 * A stumble while he is already right behind you = caught. Never an instant unexplained loss.
 */
export class ChaseSystem {
  danger = 0.35; gap = 6; sinceHit = 99; eventT = 0; eventDodges = 0; nextEventAt = 650; trips = 0;
  decoy = false;
  reset() { Object.assign(this, { danger: 0.35, gap: 5, sinceHit: 99, eventT: 0, eventDodges: 0, nextEventAt: 650, trips: 0, decoy: false }); }
  /** Returns 'caught' when the stumble happens with the pig already at your heels. */
  stumble(): 'caught' | 'closer' {
    this.sinceHit = 0;
    if (this.decoy) return 'closer';
    if (this.danger >= 0.62) { this.danger = 1; return 'caught'; }
    this.danger = clamp(this.danger + 0.62, 0, 0.95); return 'closer';
  }
  dodge() { if (this.eventT > 0) this.eventDodges++; }
  update(dt: number, distance: number): { startEvent: boolean; pigTrip: boolean } {
    this.sinceHit += dt;
    let startEvent = false, pigTrip = false;
    if (this.sinceHit > 2.5) this.danger = Math.max(0, this.danger - dt * (this.eventT > 0 ? 0.02 : 0.06));
    if (this.decoy) this.danger = Math.max(0, this.danger - dt * 0.3);
    if (distance > this.nextEventAt && this.eventT <= 0) { this.eventT = 9; this.eventDodges = 0; startEvent = true; this.danger = Math.max(this.danger, 0.4); this.nextEventAt = distance + 700 + Math.random() * 500; }
    if (this.eventT > 0) {
      this.eventT -= dt;
      if (this.eventDodges >= 6) { this.eventT = 0; pigTrip = true; this.trips++; this.danger = 0; }
    }
    const target = lerp(16, 2.6, this.danger) - (this.eventT > 0 ? 3 : 0);
    this.gap += (Math.max(2.4, target) - this.gap) * Math.min(1, dt * 1.6);
    return { startEvent, pigTrip };
  }
}
