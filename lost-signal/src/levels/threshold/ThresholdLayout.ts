import { Cell, type Layout } from '../../world/Layout';
/**
 * TEMPORARY TEST SCENE (allowed by Addendum 1, section 3.4): a short service corridor used only to prove the
 * transition loop (exit -> seal -> unload -> new level -> exit again). It reuses the Lobby kit and has no creature.
 * It will be removed from the level pool once a second real level exists.
 */
export function thresholdLayout(seed: number): Layout {
  const w = 14, h = 34; const cells = new Uint8Array(w * h);
  const roomOf = new Int16Array(w * h).fill(-1);
  for (let y = 4; y < 30; y++) for (let x = 5; x < 8; x++) { cells[y * w + x] = Cell.Floor; roomOf[y * w + x] = 0; }
  for (let y = 12; y < 18; y++) for (let x = 2; x < 11; x++) { cells[y * w + x] = Cell.Floor; roomOf[y * w + x] = 0; }
  const exit = { x: 6, y: 3, dx: 0, dy: -1 };
  cells[3 * w + 6] = Cell.Door; cells[2 * w + 6] = Cell.Vestibule; cells[1 * w + 6] = Cell.Vestibule;
  const fixtures = [] as Layout['fixtures'];
  for (let y = 5; y < 30; y += 3) fixtures.push({ x: 6, y, state: y === 20 ? 'flicker' : 'on', zone: 1 });
  return { seed, w, h, cells, roomOf, rooms: [{ id: 0, x: 5, y: 4, w: 3, h: 26, kind: 'corridor', dark: false }], fixtures,
    items: [], spawn: { x: 6, y: 28, dx: 0, dy: -1 }, exit, enemySpawn: { x: 6, y: 28 }, patrol: [], attempts: 1, exitRoom: -1, doorways: [] };
}
