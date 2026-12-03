import { bfs, Cell, type Layout } from './Layout';
export interface ValidationResult { ok: boolean; errors: string[]; spawnToExit: number; floorCells: number; }
/** Rejects layouts that are unfair or broken. The generator retries with a derived seed until this passes. */
export function validateLayout(l: Layout): ValidationResult {
  const errors: string[] = [];
  const d = bfs(l, l.spawn.x, l.spawn.y);
  let floor = 0, unreachable = 0;
  for (let i = 0; i < l.cells.length; i++) if (l.cells[i] !== Cell.Wall) { floor++; if (d[i] < 0) unreachable++; }
  if (unreachable > 0) errors.push(`${unreachable} walkable cells unreachable from spawn`);
  const ei = l.exit.y * l.w + l.exit.x;
  if (l.cells[ei] !== Cell.Door) errors.push('exit cell is not a door');
  const se = d[ei];
  if (se < 0) errors.push('exit unreachable');
  else if (se < 28) errors.push(`exit too close to spawn (${se})`);
  const en = d[l.enemySpawn.y * l.w + l.enemySpawn.x];
  if (en < 16) errors.push(`enemy spawn too close (${en})`);
  if (l.rooms.length < 10) errors.push(`too few rooms (${l.rooms.length})`);
  // border must be solid so nothing leaks outside the level
  for (let x = 0; x < l.w; x++) if (l.cells[x] !== Cell.Wall || l.cells[(l.h - 1) * l.w + x] !== Cell.Wall) errors.push('border breach');
  for (let y = 0; y < l.h; y++) if (l.cells[y * l.w] !== Cell.Wall || l.cells[y * l.w + l.w - 1] !== Cell.Wall) errors.push('border breach');
  // every item must sit on a reachable floor cell
  for (const it of l.items) if (d[it.y * l.w + it.x] < 0) errors.push('item unreachable');
  // the door must open from a room side: the cell in front must be floor
  if (l.cells[(l.exit.y - l.exit.dy) * l.w + (l.exit.x - l.exit.dx)] !== Cell.Floor) errors.push('door not facing floor');
  return { ok: errors.length === 0, errors: [...new Set(errors)], spawnToExit: se, floorCells: floor };
}
