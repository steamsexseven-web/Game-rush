// Slot inventory with weight limit; also used for storage containers and turret ammo trays.
import { ITEMS, Cost, SURVIVAL } from '../config/balance';
export interface Slot { id: string; n: number; dur?: number }
export class Inventory {
  slots: (Slot | null)[];
  constructor(public size: number, public maxWeight = Infinity) { this.slots = new Array(size).fill(null); }
  count(id: string) { let c = 0; for (const s of this.slots) if (s && s.id === id) c += s.n; return c; }
  weight() { let w = 0; for (const s of this.slots) if (s) w += (ITEMS[s.id]?.weight ?? 0) * s.n; return w; }
  resize(n: number) { while (this.slots.length < n) this.slots.push(null); this.size = n; }
  /** add items; returns the amount that did not fit */
  add(id: string, n: number, dur?: number): number {
    const def = ITEMS[id]; if (!def) return n;
    if (this.maxWeight < Infinity && def.weight > 0) { const room = Math.floor((this.maxWeight - this.weight()) / def.weight + 1e-6); if (room <= 0) return n; if (room < n) return this.add(id, room, dur) + (n - room); }
    let left = n;
    if (def.stack > 1) for (const s of this.slots) { if (!left) break; if (s && s.id === id && s.n < def.stack) { const k = Math.min(left, def.stack - s.n); s.n += k; left -= k; } }
    for (let i = 0; i < this.slots.length && left > 0; i++) if (!this.slots[i]) { const k = Math.min(left, def.stack); this.slots[i] = { id, n: k, dur: dur ?? (def.tool?.dur || def.ranged?.dur || undefined) }; left -= k; }
    return left;
  }
  remove(id: string, n: number): boolean {
    if (this.count(id) < n) return false; let left = n;
    for (let i = this.slots.length - 1; i >= 0 && left > 0; i--) { const s = this.slots[i]; if (s && s.id === id) { const k = Math.min(left, s.n); s.n -= k; left -= k; if (s.n <= 0) this.slots[i] = null; } }
    return true;
  }
  has(cost: Cost, extra?: Inventory) { for (const k in cost) if (this.count(k) + (extra?.count(k) ?? 0) < cost[k]) return false; return true; }
  /** pay from this inventory first, then optional extra (e.g. base storage) */
  pay(cost: Cost, extra?: Inventory) { if (!this.has(cost, extra)) return false; for (const k in cost) { const mine = Math.min(this.count(k), cost[k]); if (mine) this.remove(k, mine); if (cost[k] - mine) extra!.remove(k, cost[k] - mine); } return true; }
  moveSlot(i: number, to: Inventory) { const s = this.slots[i]; if (!s) return; const left = to.add(s.id, s.n, s.dur); if (left === 0) this.slots[i] = null; else s.n = left; }
  serialize() { return this.slots.map((s) => (s ? [s.id, s.n, s.dur ?? -1] : 0)); }
  restore(d: any[]) { this.slots = new Array(Math.max(this.size, d.length)).fill(null); d.forEach((s, i) => { if (s) this.slots[i] = { id: s[0], n: s[1], dur: s[2] >= 0 ? s[2] : undefined }; }); }
}
export const playerCarry = (bonus: number) => SURVIVAL.baseCarry + bonus;
