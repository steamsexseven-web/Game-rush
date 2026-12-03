/** Per-level inventory. Cleared on every transition and on death (design rule: nothing carries over). */
export type ItemId = 'almond' | 'bottle' | 'fragment';
export const ITEM_INFO: Record<ItemId, { name: string; desc: string; max: number }> = {
  almond: { name: 'Almond Water', desc: 'Restores stamina. [Q]', max: 2 },
  bottle: { name: 'Empty Bottle', desc: 'Throw to make noise elsewhere. [F]', max: 3 },
  fragment: { name: 'Signal Fragment', desc: 'A recording. Someone was here before you.', max: 1 },
};
export class Inventory {
  counts: Record<ItemId, number> = { almond: 0, bottle: 0, fragment: 0 };
  add(id: ItemId): boolean { if (this.counts[id] >= ITEM_INFO[id].max) return false; this.counts[id]++; return true; }
  take(id: ItemId): boolean { if (this.counts[id] <= 0) return false; this.counts[id]--; return true; }
  clear() { this.counts = { almond: 0, bottle: 0, fragment: 0 }; }
}
