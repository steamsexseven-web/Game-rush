import { describe, it, expect } from 'vitest';
import { generateLobby } from '../src/levels/lobby/LobbyGenerator';
import { validateLayout } from '../src/world/LevelValidator';
import { GridNav } from '../src/enemies/EnemyNavigation';
import { RunManager } from '../src/systems/RunManager';
import { SaveManager } from '../src/systems/SaveManager';

describe('Lobby generator', () => {
  it('produces valid layouts for 500 seeds', () => {
    let totalAttempts = 0, minDist = 1e9; const sizes: number[] = [];
    for (let s = 1; s <= 500; s++) {
      const l = generateLobby(s * 2654435761 >>> 0);
      const v = validateLayout(l);
      expect(v.errors).toEqual([]);
      totalAttempts += l.attempts; minDist = Math.min(minDist, v.spawnToExit); sizes.push(v.floorCells);
    }
    console.log(`avg attempts ${(totalAttempts / 500).toFixed(2)}, min spawn->exit ${minDist}, floor cells ${Math.min(...sizes)}..${Math.max(...sizes)}`);
  });
  it('is deterministic per seed', () => {
    const a = generateLobby(1234), b = generateLobby(1234);
    expect(Array.from(a.cells)).toEqual(Array.from(b.cells));
    expect(a.exit).toEqual(b.exit);
  });
  it('varies exit location across seeds', () => {
    const exits = new Set<string>();
    for (let s = 1; s <= 40; s++) { const l = generateLobby(s * 97); exits.add(`${l.exit.x},${l.exit.y}`); }
    expect(exits.size).toBeGreaterThan(30);
  });
  it('enemy can path to the exit and to the player spawn', () => {
    for (let s = 1; s <= 100; s++) {
      const l = generateLobby(s * 31337);
      const nav = new GridNav(l);
      expect(nav.find(l.enemySpawn.x, l.enemySpawn.y, l.exit.x - l.exit.dx, l.exit.y - l.exit.dy, 20000)).not.toBeNull();
      expect(nav.find(l.enemySpawn.x, l.enemySpawn.y, l.spawn.x, l.spawn.y, 20000)).not.toBeNull();
    }
  });
});
describe('Run + save', () => {
  it('never repeats the same level twice in a row', () => {
    const rm = new RunManager(['lobby', 'threshold', 'x']); let prev = '';
    for (let i = 0; i < 300; i++) { const n = rm.nextLevel(); expect(n).not.toBe(prev); prev = n; }
  });
  it('save survives corrupt data and old versions', () => {
    const mem: Record<string, string> = { 'the-lost-signal.save': '{broken' };
    const st = { getItem: (k: string) => mem[k] ?? null, setItem: (k: string, v: string) => { mem[k] = v; } };
    const s = new SaveManager(st, false); expect(s.stats.runs).toBe(0);
    s.stats.runs = 3; s.save(); expect(new SaveManager(st, false).stats.runs).toBe(3);
    mem['the-lost-signal.save'] = JSON.stringify({ version: 99 }); expect(new SaveManager(st, false).stats.runs).toBe(0);
  });
});

import { generateLobby as genHab } from '../src/levels/lobby/LobbyGenerator';
import { validateLayout as valHab } from '../src/world/LevelValidator';
describe('Habitation generator', () => {
  it('produces valid layouts for 300 seeds', () => {
    for (let s = 1; s <= 300; s++) { const l = genHab(s * 31, 'habitation'); expect(valHab(l).ok).toBe(true); }
  });
});
