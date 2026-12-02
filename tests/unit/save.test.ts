import { describe, it, expect } from 'vitest';
import { SaveManager, migrate, SAVE_VERSION, defaultSave } from '../../src/save/SaveManager';

class MemStore { m = new Map<string, string>(); getItem(k: string) { return this.m.get(k) ?? null; } setItem(k: string, v: string) { this.m.set(k, v); } }

describe('SaveManager', () => {
  it('round-trips data', () => {
    const st = new MemStore(); const s = new SaveManager(st);
    s.data.coins = 1234; s.data.owned.push('skin_blue'); s.save(true);
    const s2 = new SaveManager(st);
    expect(s2.data.coins).toBe(1234); expect(s2.data.owned).toContain('skin_blue');
  });
  it('falls back to the backup slot when the main slot is corrupted', () => {
    const st = new MemStore(); const s = new SaveManager(st);
    s.data.coins = 50; s.save(true); s.data.coins = 60; s.save(true);
    st.setItem('slime-rush-save', '{broken json');
    expect(new SaveManager(st).data.coins).toBe(50);
  });
  it('migrates a v1 save and repairs invalid fields', () => {
    const d = migrate({ coins: -5, skin: 'skin_blue', owned: ['skin_blue'], bestScore: 'abc' });
    expect(d.version).toBe(SAVE_VERSION); expect(d.coins).toBe(0); expect(d.bestScore).toBe(0);
    expect(d.equipped.skin).toBe('skin_blue'); expect(d.owned).toContain('skin_green');
  });
  it('never equips an item that is not owned', () => {
    const d = migrate({ ...defaultSave(), equipped: { skin: 'skin_gold', hat: 'hat_none', trail: 'trail_green' } });
    expect(d.equipped.skin).toBe('skin_green');
  });
});
