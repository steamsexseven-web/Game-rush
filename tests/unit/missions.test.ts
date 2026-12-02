import { describe, it, expect } from 'vitest';
import { refreshDaily, applyStats, emptyStats } from '../../src/missions/Missions';
import { defaultSave } from '../../src/save/SaveManager';
import { checkAchievements } from '../../src/progression/Achievements';

describe('Missions & achievements', () => {
  it('picks 3 distinct daily missions and keeps them for the day', () => {
    const s = defaultSave(); refreshDaily(s, new Date(2026, 11, 3));
    expect(s.missions.daily).toHaveLength(3);
    expect(new Set(s.missions.daily.map((m) => m.id)).size).toBe(3);
    const ids = s.missions.daily.map((m) => m.id); refreshDaily(s, new Date(2026, 11, 3, 20));
    expect(s.missions.daily.map((m) => m.id)).toEqual(ids);
  });
  it('completes a total-scope mission from deltas', () => {
    const s = defaultSave(); refreshDaily(s);
    const run = emptyStats(); run.coins = 6000;
    const done = applyStats(s, run, { coins: 6000 });
    expect(done.some((m) => m.id === 'l_coins5k')).toBe(true);
  });
  it('awards achievements once', () => {
    const s = defaultSave(); s.totalRuns = 1;
    expect(checkAchievements(s).map((a) => a.id)).toContain('first_escape');
    expect(checkAchievements(s).map((a) => a.id)).not.toContain('first_escape');
  });
});
