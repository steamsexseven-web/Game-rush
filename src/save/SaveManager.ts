import type { QualityLevel } from '../engine/Quality';

export const SAVE_VERSION = 3;
const KEY = 'slime-rush-save';
const BACKUP_KEY = 'slime-rush-save-backup';

export interface MissionState { id: string; progress: number; done: boolean; claimed: boolean }
export interface SaveData {
  version: number;
  coins: number;
  gems: number;
  bestScore: number;
  bestDistance: number;
  totalRuns: number;
  totalCoins: number;
  totalDistance: number;
  totalPowerups: number;
  owned: string[];
  equipped: { skin: string; hat: string; trail: string };
  achievements: string[];
  missions: { dailyDate: string; daily: MissionState[]; long: MissionState[] };
  records: { score: number; distance: number; date: string }[];
  settings: { master: number; music: number; sfx: number; quality: QualityLevel | 'auto'; haptics: boolean; showFps: boolean; tutorialDone: boolean };
}

export function defaultSave(): SaveData {
  return {
    version: SAVE_VERSION, coins: 0, gems: 1, bestScore: 0, bestDistance: 0, totalRuns: 0, totalCoins: 0, totalDistance: 0, totalPowerups: 0,
    owned: ['skin_green', 'hat_none', 'trail_green'],
    equipped: { skin: 'skin_green', hat: 'hat_none', trail: 'trail_green' },
    achievements: [],
    missions: { dailyDate: '', daily: [], long: [] },
    records: [],
    settings: { master: 0.8, music: 0.6, sfx: 0.9, quality: 'auto', haptics: true, showFps: false, tutorialDone: false },
  };
}

/** Upgrades older save structures. Unknown/corrupt fields fall back to defaults instead of crashing. */
export function migrate(raw: any): SaveData {
  const d = defaultSave();
  if (!raw || typeof raw !== 'object') return d;
  const num = (v: any, f: number) => (typeof v === 'number' && isFinite(v) && v >= 0 ? v : f);
  const out: SaveData = {
    ...d,
    coins: num(raw.coins, 0), gems: num(raw.gems, d.gems), bestScore: num(raw.bestScore, 0), bestDistance: num(raw.bestDistance, 0),
    totalRuns: num(raw.totalRuns, 0), totalCoins: num(raw.totalCoins, 0), totalDistance: num(raw.totalDistance, 0), totalPowerups: num(raw.totalPowerups, 0),
    owned: Array.isArray(raw.owned) ? Array.from(new Set([...d.owned, ...raw.owned.filter((x: any) => typeof x === 'string')])) : d.owned,
    achievements: Array.isArray(raw.achievements) ? raw.achievements.filter((x: any) => typeof x === 'string') : [],
    records: Array.isArray(raw.records) ? raw.records.filter((r: any) => r && typeof r.score === 'number').slice(0, 10) : [],
  };
  // v1 stored the skin as a plain string
  if (typeof raw.skin === 'string') out.equipped.skin = raw.skin;
  if (raw.equipped && typeof raw.equipped === 'object') out.equipped = { ...d.equipped, ...raw.equipped };
  for (const k of ['skin', 'hat', 'trail'] as const) if (!out.owned.includes(out.equipped[k])) out.equipped[k] = d.equipped[k];
  if (raw.settings && typeof raw.settings === 'object') out.settings = { ...d.settings, ...raw.settings };
  if (raw.missions && typeof raw.missions === 'object' && Array.isArray(raw.missions.daily)) out.missions = { ...d.missions, ...raw.missions };
  out.version = SAVE_VERSION;
  return out;
}

export class SaveManager {
  data: SaveData;
  private timer: number | undefined;
  constructor(private storage: Pick<Storage, 'getItem' | 'setItem'> | null = typeof localStorage !== 'undefined' ? localStorage : null) {
    this.data = this.load();
  }
  load(): SaveData {
    if (!this.storage) return defaultSave();
    for (const key of [KEY, BACKUP_KEY]) {
      try {
        const txt = this.storage.getItem(key);
        if (!txt) continue;
        const parsed = JSON.parse(txt);
        return migrate(parsed);
      } catch (e) {
        console.warn('[Save] corrupted slot', key, e);
      }
    }
    return defaultSave();
  }
  /** Debounced write; previous good save is kept as a backup slot. */
  save(immediate = false) {
    if (!this.storage) return;
    const write = () => {
      try {
        const prev = this.storage!.getItem(KEY);
        if (prev) this.storage!.setItem(BACKUP_KEY, prev);
        this.storage!.setItem(KEY, JSON.stringify(this.data));
      } catch (e) { console.warn('[Save] write failed', e); }
    };
    if (immediate) { clearTimeout(this.timer); write(); return; }
    clearTimeout(this.timer);
    this.timer = setTimeout(write, 250) as unknown as number;
  }
  reset() { this.data = defaultSave(); this.save(true); }
}
