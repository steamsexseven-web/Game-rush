import type { SaveData } from '../save/SaveManager';
import type { RunStats } from '../missions/Missions';

export interface AchievementDef { id: string; title: string; desc: string; icon: string; secret?: boolean; check: (s: SaveData, run?: RunStats) => boolean }
export const ACHIEVEMENTS: AchievementDef[] = [
  { id: 'first_escape', title: 'First Escape', desc: 'Finish your first run', icon: '🏃', check: (s) => s.totalRuns >= 1 },
  { id: 'coins_100', title: 'Pocket Money', desc: 'Collect 100 coins in total', icon: '🪙', check: (s) => s.totalCoins >= 100 },
  { id: 'coins_2500', title: 'Goo Banker', desc: 'Collect 2 500 coins in total', icon: '💰', check: (s) => s.totalCoins >= 2500 },
  { id: 'dist_1000', title: 'One Kilometre', desc: 'Run 1 000 m in one run', icon: '📏', check: (_s, r) => !!r && r.distance >= 1000 },
  { id: 'dist_5000', title: 'Marathon Slime', desc: 'Run 5 000 m in one run', icon: '🏅', check: (_s, r) => !!r && r.distance >= 5000 },
  { id: 'power_10', title: 'Powered Up', desc: 'Use 10 power-ups', icon: '⚡', check: (s) => s.totalPowerups >= 10 },
  { id: 'clean_60', title: 'Untouchable', desc: '60 s without a stumble', icon: '🛡️', check: (_s, r) => !!r && r.noHit >= 60 },
  { id: 'roof_runner', title: 'Roof Runner', desc: 'Run on 5 bus roofs in one run', icon: '🚌', check: (_s, r) => !!r && r.roofs >= 5 },
  { id: 'new_slime', title: 'New Look', desc: 'Unlock a new slime', icon: '🎨', check: (s) => s.owned.filter((o) => o.startsWith('skin_')).length >= 2 },
  { id: 'slime_word', title: 'S-L-I-M-E', desc: 'Spell SLIME in one run', icon: '🔤', check: (_s, r) => !!r && r.letters >= 5 },
  { id: 'gem_hunter', title: 'Gem Hunter', desc: 'Find 5 Slime Gems', icon: '💎', check: (s) => s.gems >= 5 },
  { id: 'secret_pig', title: '???', desc: 'Make Turbo Pig trip 3 times in one run', icon: '🐷', secret: true, check: () => false },
];
export function checkAchievements(save: SaveData, run?: RunStats, extra: string[] = []): AchievementDef[] {
  const got: AchievementDef[] = [];
  for (const a of ACHIEVEMENTS) {
    if (save.achievements.includes(a.id)) continue;
    if (a.check(save, run) || extra.includes(a.id)) { save.achievements.push(a.id); got.push(a); }
  }
  return got;
}
