// IndexedDB save slots with versioning + migration. Settings mirrored in localStorage.
export const SAVE_VERSION = 2;
const DB = 'island-frontier', STORE = 'saves';
function open(): Promise<IDBDatabase> { return new Promise((res, rej) => { const r = indexedDB.open(DB, 1); r.onupgradeneeded = () => r.result.createObjectStore(STORE); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }); }
export async function saveGame(slot: string, data: any) { const db = await open(); await new Promise<void>((res, rej) => { const tx = db.transaction(STORE, 'readwrite'); tx.objectStore(STORE).put({ v: SAVE_VERSION, at: Date.now(), data }, slot); tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error); }); db.close(); }
export async function loadGame(slot: string): Promise<any | null> { const db = await open(); const r: any = await new Promise((res, rej) => { const q = db.transaction(STORE).objectStore(STORE).get(slot); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); }); db.close(); return r ? migrate(r) : null; }
export async function hasSave(slot: string) { try { return !!(await loadGame(slot)); } catch { return false; } }
export function migrate(rec: { v: number; at: number; data: any }) {
  const d = rec.data; if (rec.v < 2) { d.spec = d.spec ?? null; d.journal = d.journal ?? []; } return { ...rec, v: SAVE_VERSION, data: d };
}
export interface Settings { quality: 'low' | 'medium' | 'high' | 'ultra'; volume: number; music: number; sens: number; fov: number; invertY: boolean; difficulty: 'easy' | 'normal' | 'hard'; touchSize: number; touchOpacity: number; showFps: boolean }
export const DEFAULT_SETTINGS: Settings = { quality: 'medium', volume: 0.8, music: 0.5, sens: 1, fov: 72, invertY: false, difficulty: 'normal', touchSize: 1, touchOpacity: 0.55, showFps: false };
export function loadSettings(): Settings { try { return { ...DEFAULT_SETTINGS, ...JSON.parse(localStorage.getItem('if_settings') || '{}') }; } catch { return { ...DEFAULT_SETTINGS }; } }
export function storeSettings(s: Settings) { localStorage.setItem('if_settings', JSON.stringify(s)); }
