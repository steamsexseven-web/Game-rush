export interface GameEvents {
  coin: { value: number; rare?: boolean };
  gem: {};
  letter: { letter: string };
  jump: { spring: boolean };
  land: { hard: boolean };
  slide: {};
  laneChange: { dir: -1 | 1 };
  stumble: { reason: string };
  crash: { reason: string };
  shieldBreak: {};
  obstaclePassed: { kind: string };
  powerup: { id: string };
  powerupEnd: { id: string };
  chaseEvent: { start: boolean };
  runStart: {};
  runEnd: { distance: number; coins: number; score: number };
  district: { id: string };
  missionComplete: { id: string; title: string; reward: number };
  achievement: { id: string; title: string };
  uiClick: {};
}
type Handler<T> = (payload: T) => void;

export class EventBus {
  private handlers = new Map<keyof GameEvents, Set<Handler<any>>>();
  on<K extends keyof GameEvents>(type: K, fn: Handler<GameEvents[K]>): () => void {
    let set = this.handlers.get(type);
    if (!set) this.handlers.set(type, (set = new Set()));
    set.add(fn);
    return () => set!.delete(fn);
  }
  emit<K extends keyof GameEvents>(type: K, payload: GameEvents[K]): void {
    const set = this.handlers.get(type);
    if (!set) return;
    for (const fn of set) {
      try { fn(payload); } catch (e) { console.error('[EventBus]', type, e); }
    }
  }
}
export const bus = new EventBus();
