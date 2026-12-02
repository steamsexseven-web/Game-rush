import { describe, it, expect } from 'vitest';
import { GameMap, ITEMS, PLAYER_START, MONSTER_START, PATROL, RAW_MAP } from '../src/world/MapData';

const m = new GameMap();
describe('Sanatorium map', () => {
  it('is rectangular', () => { for (const r of RAW_MAP) expect(r.length).toBe(RAW_MAP[0].length); });
  it('every floor cell is reachable from the start (doors passable)', () => {
    for (const [x, y] of m.floorCells()) expect(m.path(PLAYER_START.x, PLAYER_START.y, x, y), `${x},${y}`).not.toBeNull();
  });
  it('items, patrol points and spawns sit on floor cells', () => {
    for (const it of ITEMS) expect(m.isWall(it.x, it.y), it.id).toBe(false);
    for (const [x, y] of PATROL) expect(m.isWall(x, y)).toBe(false);
    expect(m.isWall(MONSTER_START.x, MONSTER_START.y)).toBe(false);
  });
  it('the basement is only reachable through the locked door', () => {
    const blocked = (x: number, y: number) => m.isWall(x, y) || m.at(x, y) === 'L';
    expect(m.path(PLAYER_START.x, PLAYER_START.y, 24, 14, blocked)).toBeNull();
    expect(m.path(PLAYER_START.x, PLAYER_START.y, 24, 14)).not.toBeNull();
  });
  it('the key card is reachable without passing the locked door', () => {
    const blocked = (x: number, y: number) => m.isWall(x, y) || m.at(x, y) === 'L';
    const k = ITEMS.find((i) => i.kind === 'keycard')!;
    expect(m.path(PLAYER_START.x, PLAYER_START.y, k.x, k.y, blocked)).not.toBeNull();
  });
  it('line of sight is blocked by walls', () => {
    const a = GameMap.world(2, 5), b = GameMap.world(20, 5), c = GameMap.world(2, 2);
    expect(m.lineOfSight(a.x, a.z, b.x, b.z)).toBe(true);
    const d = GameMap.world(7, 2); expect(m.lineOfSight(a.x, a.z, d.x, d.z)).toBe(false); void c;
  });
});
