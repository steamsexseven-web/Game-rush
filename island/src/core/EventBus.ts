type Handler = (payload: any) => void;
export class EventBus {
  private map = new Map<string, Set<Handler>>();
  on(ev: string, h: Handler) { if (!this.map.has(ev)) this.map.set(ev, new Set()); this.map.get(ev)!.add(h); return () => this.map.get(ev)?.delete(h); }
  emit(ev: string, payload?: any) { this.map.get(ev)?.forEach((h) => h(payload)); }
}
export const bus = new EventBus();
