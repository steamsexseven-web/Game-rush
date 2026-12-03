import { describe, it, expect } from 'vitest';
import { Inventory } from '../../src/economy/Inventory';
import { RECIPES, STRUCTURES, ITEMS, TECH } from '../../src/config/balance';
import { recipeStatus, enqueue, tickStation } from '../../src/economy/Crafting';
import { migrate } from '../../src/save/Save';
import { rawHeight, zoneAt, Zone, LANDMARKS } from '../../src/world/IslandData';

describe('inventory', () => {
  it('stacks, respects weight and pays costs', () => {
    const inv = new Inventory(4, 10); expect(inv.add('wood', 8)).toBe(0); expect(inv.add('stone', 5)).toBe(4); // 8 + 1.5 = 9.5 <= 10
    expect(inv.has({ wood: 8, stone: 1 })).toBe(true); expect(inv.pay({ wood: 5 })).toBe(true); expect(inv.count('wood')).toBe(3);
  });
  it('serializes round-trip', () => { const a = new Inventory(5); a.add('stone_axe', 1); a.add('fiber', 30); const b = new Inventory(5); b.restore(a.serialize()); expect(b.count('fiber')).toBe(30); expect(b.slots[0]!.dur).toBe(140); });
});
describe('config integrity', () => {
  it('every recipe and structure references known items and techs', () => {
    for (const r of RECIPES) { expect(ITEMS[r.out]).toBeTruthy(); for (const k in r.cost) expect(ITEMS[k], k).toBeTruthy(); if (r.tech) expect(TECH.find((t) => t.id === r.tech)).toBeTruthy(); }
    for (const s of Object.values(STRUCTURES)) { for (const k in s.cost) expect(ITEMS[k], s.id + ':' + k).toBeTruthy(); if (s.upgradeTo) expect(STRUCTURES[s.upgradeTo]).toBeTruthy(); }
  });
});
describe('crafting', () => {
  it('station gating and production queue', () => {
    const bow = RECIPES.find((r) => r.id === 'r_bow')!; expect(recipeStatus(bow, new Set(), [])).toBe('station'); expect(recipeStatus(bow, new Set(), [{ kind: 'workbench', level: 1 }])).toBe('ok');
    const inv = new Inventory(10); inv.add('bamboo', 4); inv.add('fiber', 6); const st = { kind: 'workbench' as const, level: 1, queue: [], output: new Inventory(4), fuel: 1, powered: false };
    expect(enqueue(st, bow, inv)).toBeNull(); expect(inv.count('bamboo')).toBe(0); tickStation(st, 10, 1); expect(st.output.count('bow')).toBe(1);
  });
});
describe('island', () => {
  it('start beach is land, ocean is water, landmarks are on land', () => {
    expect(rawHeight(30, 462)).toBeGreaterThan(0.5); expect(rawHeight(0, 760)).toBeLessThan(0);
    for (const l of LANDMARKS) expect(rawHeight(l.x, l.z), l.id).toBeGreaterThan(-0.5);
    expect(zoneAt(30, 462, rawHeight(30, 462))).toBe(Zone.Beach);
  });
});
describe('save', () => { it('migrates v1 saves', () => { const r = migrate({ v: 1, at: 0, data: {} }); expect(r.v).toBe(2); expect(r.data.journal).toEqual([]); }); });
