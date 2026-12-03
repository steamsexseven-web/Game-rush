import type * as THREE from 'three';
import type { HeightField } from '../world/IslandData';
import type { Player } from '../player/Player';
import type { Structures, Structure } from '../building/Structures';
import type { Vegetation } from '../world/Vegetation';
import type { SpatialHash, Body } from './SpatialHash';
import type { NavGrid } from '../ai/Nav';
export interface Ctx {
  scene: THREE.Scene; hf: HeightField; player: Player; structures: Structures; veg: Vegetation; colliders: SpatialHash<Body>; nav: NavGrid;
  time: number; night: number; rain: number; mist: number; difficulty: number; safe: boolean;
  noise(x: number, z: number, radius: number, source: 'player' | 'combat' | 'build'): void;
  sfx(name: string, pos?: THREE.Vector3, vol?: number): void;
  notify(text: string, kind?: 'info' | 'warn' | 'good' | 'bad'): void;
  drop(items: Record<string, number>, pos: THREE.Vector3): void;
  hitPlayer(dmg: number, from: THREE.Vector3): void;
  onKill(kind: string, pos: THREE.Vector3): void;
  lightAt(x: number, z: number): number; // 0..1 how lit a spot is (fires, lamps, daylight)
  structureDamaged(s: Structure, by: string): void;
}
