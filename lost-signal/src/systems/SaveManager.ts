/** Versioned persistent storage (localStorage). Migrates old versions forward; corrupt data resets safely. */
export interface Stats {
  runs: number; levelsCleared: number; deaths: number; longestRun: number; bestStreak: number;
  totalSurvival: number; secretsFound: string[]; uniqueLevels: string[]; fastestExit: number | null;
}
export interface Settings {
  sensitivity: number; invertY: boolean; fov: number; headBob: boolean; volume: number; postFx?: boolean;
  quality: 'low' | 'medium' | 'high'; showFps: boolean;
}
interface SaveV1 { version: 1; stats: Stats; settings: Settings; }
const KEY = 'the-lost-signal.save';
export const DEFAULT_STATS: Stats = { runs: 0, levelsCleared: 0, deaths: 0, longestRun: 0, bestStreak: 0,
  totalSurvival: 0, secretsFound: [], uniqueLevels: [], fastestExit: null };
export function defaultSettings(touch: boolean): Settings {
  return { sensitivity: 1, invertY: false, fov: 72, headBob: true, volume: 0.8, quality: touch ? 'low' : 'high', showFps: false };
}
export interface Storage { getItem(k: string): string | null; setItem(k: string, v: string): void; }

export class SaveManager {
  stats: Stats; settings: Settings;
  constructor(private store: Storage | null, touch: boolean) {
    const d: SaveV1 = { version: 1, stats: { ...DEFAULT_STATS }, settings: defaultSettings(touch) };
    let data = d;
    try {
      const raw = store?.getItem(KEY);
      if (raw) data = SaveManager.migrate(JSON.parse(raw), d);
    } catch { data = d; }
    this.stats = data.stats; this.settings = data.settings;
  }
  static migrate(o: any, d: SaveV1): SaveV1 {
    if (!o || typeof o !== 'object' || o.version !== 1) return d;
    return { version: 1, stats: { ...d.stats, ...o.stats }, settings: { ...d.settings, ...o.settings } };
  }
  save(): void {
    try { this.store?.setItem(KEY, JSON.stringify({ version: 1, stats: this.stats, settings: this.settings })); } catch { /* quota / private mode */ }
  }
}
