// Recipe availability (station, level, tech) and production queues on stations.
import { RECIPES, Recipe, Station } from '../config/balance';
import { Inventory } from './Inventory';
export interface Job { recipe: string; left: number; total: number }
export interface StationState { kind: Station; level: number; queue: Job[]; output: Inventory; fuel: number; powered: boolean }
export function stationOf(structId: string): { kind: Station; level: number } | null {
  if (structId === 'workbench') return { kind: 'workbench', level: 1 }; if (structId === 'workbench2') return { kind: 'workbench', level: 2 };
  if (structId === 'workshop') return { kind: 'workshop', level: 1 }; if (structId === 'workshop2') return { kind: 'workshop', level: 2 };
  if (structId === 'smelter') return { kind: 'smelter', level: 1 }; if (structId === 'rack') return { kind: 'campfire', level: 1 }; if (structId === 'campfire') return { kind: 'campfire', level: 1 }; return null;
}
export function recipeStatus(r: Recipe, tech: Set<string>, near: { kind: Station; level: number }[]) {
  if (r.tech && !tech.has(r.tech)) return 'locked';
  if (r.station === 'hand') return 'ok';
  const st = near.find((s) => s.kind === r.station && s.level >= (r.stationLevel ?? 1)); return st ? 'ok' : 'station';
}
export const recipesFor = (station: Station) => RECIPES.filter((r) => r.station === station);
export function tickStation(s: StationState, dt: number, speedMul: number) {
  const j = s.queue[0]; if (!j) return null;
  if (s.kind === 'smelter' && s.fuel <= 0) return null;
  j.left -= dt * speedMul * (s.powered ? 1.5 : 1); if (s.kind === 'smelter') s.fuel = Math.max(0, s.fuel - dt * 0.25);
  if (j.left > 0) return null;
  s.queue.shift(); const r = RECIPES.find((x) => x.id === j.recipe)!; s.output.add(r.out, r.qty); return r;
}
export function enqueue(s: StationState, r: Recipe, inv: Inventory, extra?: Inventory) {
  if (s.queue.length >= 6) return 'Очередь заполнена'; if (!inv.pay(r.cost, extra)) return 'Не хватает ресурсов';
  s.queue.push({ recipe: r.id, left: r.time, total: r.time }); return null;
}
