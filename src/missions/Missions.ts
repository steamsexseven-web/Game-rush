import type { SaveData, MissionState } from '../save/SaveManager';

export type Stat = 'coins' | 'distance' | 'jumps' | 'slides' | 'powerups' | 'dodged' | 'gems' | 'letters' | 'noHit' | 'roofs' | 'runs' | 'laneChanges';
export interface MissionDef { id: string; title: string; stat: Stat; target: number; scope: 'run' | 'total'; reward: number }
export type RunStats = Record<Stat, number>;
export const emptyStats = (): RunStats => ({ coins: 0, distance: 0, jumps: 0, slides: 0, powerups: 0, dodged: 0, gems: 0, letters: 0, noHit: 0, roofs: 0, runs: 0, laneChanges: 0 });

export const DAILY_POOL: MissionDef[] = [
  { id: 'd_coins150', title: 'Collect 150 coins today', stat: 'coins', target: 150, scope: 'total', reward: 150 },
  { id: 'd_coins400', title: 'Collect 400 coins today', stat: 'coins', target: 400, scope: 'total', reward: 300 },
  { id: 'd_run800', title: 'Run 800 m in one run', stat: 'distance', target: 800, scope: 'run', reward: 200 },
  { id: 'd_run1500', title: 'Run 1500 m in one run', stat: 'distance', target: 1500, scope: 'run', reward: 350 },
  { id: 'd_jump30', title: 'Jump 30 times', stat: 'jumps', target: 30, scope: 'total', reward: 120 },
  { id: 'd_slide20', title: 'Slide 20 times', stat: 'slides', target: 20, scope: 'total', reward: 120 },
  { id: 'd_power4', title: 'Use 4 power-ups', stat: 'powerups', target: 4, scope: 'total', reward: 200 },
  { id: 'd_dodge40', title: 'Pass 40 obstacles', stat: 'dodged', target: 40, scope: 'total', reward: 180 },
  { id: 'd_nohit45', title: 'Run 45 s without a stumble', stat: 'noHit', target: 45, scope: 'run', reward: 250 },
  { id: 'd_roof3', title: 'Run across 3 bus roofs', stat: 'roofs', target: 3, scope: 'total', reward: 220 },
  { id: 'd_runs5', title: 'Play 5 runs', stat: 'runs', target: 5, scope: 'total', reward: 100 },
];
export const LONG_MISSIONS: MissionDef[] = [
  { id: 'l_dist10k', title: 'Run 10 km in total', stat: 'distance', target: 10000, scope: 'total', reward: 1000 },
  { id: 'l_coins5k', title: 'Collect 5 000 coins in total', stat: 'coins', target: 5000, scope: 'total', reward: 1200 },
  { id: 'l_power50', title: 'Use 50 power-ups', stat: 'powerups', target: 50, scope: 'total', reward: 900 },
  { id: 'l_gems10', title: 'Find 10 Slime Gems', stat: 'gems', target: 10, scope: 'total', reward: 1500 },
  { id: 'l_run5k', title: 'Run 5 000 m in one run', stat: 'distance', target: 5000, scope: 'run', reward: 2500 },
  { id: 'l_letters', title: 'Collect 25 SLIME letters', stat: 'letters', target: 25, scope: 'total', reward: 800 },
];
const allDefs = [...DAILY_POOL, ...LONG_MISSIONS];
export const missionDef = (id: string) => allDefs.find((m) => m.id === id);

export function todayKey(d = new Date()) { return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; }

/** Picks 3 daily missions deterministically from the date; resets them when the day changes. */
export function refreshDaily(save: SaveData, now = new Date()) {
  const key = todayKey(now);
  if (save.missions.dailyDate !== key || save.missions.daily.length !== 3) {
    let h = 0; for (const ch of key) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    const picked: MissionState[] = []; const used = new Set<number>();
    while (picked.length < 3) { h = (h * 1103515245 + 12345) >>> 0; const i = h % DAILY_POOL.length; if (used.has(i)) continue; used.add(i); picked.push({ id: DAILY_POOL[i].id, progress: 0, done: false, claimed: false }); }
    save.missions.daily = picked; save.missions.dailyDate = key;
  }
  for (const def of LONG_MISSIONS) if (!save.missions.long.find((m) => m.id === def.id)) save.missions.long.push({ id: def.id, progress: 0, done: false, claimed: false });
}

/** Applies run stats to every mission. Returns missions that were completed by this update. */
export function applyStats(save: SaveData, run: RunStats, delta: Partial<RunStats>): MissionDef[] {
  const done: MissionDef[] = [];
  for (const st of [...save.missions.daily, ...save.missions.long]) {
    if (st.done) continue;
    const def = missionDef(st.id); if (!def) continue;
    if (def.scope === 'run') st.progress = Math.max(st.progress, run[def.stat]);
    else st.progress += delta[def.stat] ?? 0;
    if (st.progress >= def.target) { st.progress = def.target; st.done = true; done.push(def); }
  }
  return done;
}
