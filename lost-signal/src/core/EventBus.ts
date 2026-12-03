import type { Vector3 } from 'three';

/** Typed game events. Systems never call each other directly for cross-cutting reactions. */
export interface GameEvents {
  'sound': { pos: Vector3; loudness: number; kind: SoundKind; fromPlayer: boolean };
  'door:state': { state: DoorState };
  'door:opened': { pos: Vector3 };
  'transition:begin': {};
  'transition:sealed': {};
  'player:died': { cause: string };
  'item:picked': { id: string };
  'secret:found': { id: string };
  'enemy:state': { state: string };
  'hint': { text: string };
}
export type SoundKind = 'footstep' | 'run' | 'land' | 'door' | 'bottle' | 'item' | 'ambient';
export type DoorState = 'CLOSED' | 'OPENING' | 'OPEN' | 'PLAYER_TRANSITION' | 'CLOSING' | 'SEALED';

type Handler<T> = (payload: T) => void;

export class EventBus {
  private map = new Map<keyof GameEvents, Set<Handler<any>>>();
  on<K extends keyof GameEvents>(k: K, h: Handler<GameEvents[K]>): () => void {
    let s = this.map.get(k); if (!s) { s = new Set(); this.map.set(k, s); }
    s.add(h); return () => s!.delete(h);
  }
  emit<K extends keyof GameEvents>(k: K, payload: GameEvents[K]): void {
    const s = this.map.get(k); if (!s) return;
    for (const h of [...s]) h(payload);
  }
  clear(): void { this.map.clear(); }
}
