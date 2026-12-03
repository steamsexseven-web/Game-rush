// Uniform-grid spatial hash for colliders, resource nodes and AI queries.
export interface Body { x: number; z: number; r: number; kind: string; ref?: any; y0?: number; y1?: number; box?: { hw: number; hd: number; rot: number } }
export class SpatialHash<T extends Body = Body> {
  private cells = new Map<number, T[]>();
  constructor(public size = 8) {}
  private key(i: number, j: number) { return (i + 2048) * 4096 + (j + 2048); }
  private extent(b: T) { const r = b.box ? Math.hypot(b.box.hw, b.box.hd) : b.r; return r; }
  insert(b: T) { const r = this.extent(b); const s = this.size;
    for (let i = Math.floor((b.x - r) / s); i <= Math.floor((b.x + r) / s); i++) for (let j = Math.floor((b.z - r) / s); j <= Math.floor((b.z + r) / s); j++) {
      const k = this.key(i, j); let a = this.cells.get(k); if (!a) this.cells.set(k, (a = [])); a.push(b); } }
  remove(b: T) { const r = this.extent(b); const s = this.size;
    for (let i = Math.floor((b.x - r) / s); i <= Math.floor((b.x + r) / s); i++) for (let j = Math.floor((b.z - r) / s); j <= Math.floor((b.z + r) / s); j++) {
      const a = this.cells.get(this.key(i, j)); if (a) { const ix = a.indexOf(b); if (ix >= 0) a.splice(ix, 1); } } }
  query(x: number, z: number, rad: number, out: T[] = []): T[] {
    out.length = 0; const s = this.size; const seen = new Set<T>();
    for (let i = Math.floor((x - rad) / s); i <= Math.floor((x + rad) / s); i++) for (let j = Math.floor((z - rad) / s); j <= Math.floor((z + rad) / s); j++) {
      const a = this.cells.get(this.key(i, j)); if (!a) continue;
      for (const b of a) if (!seen.has(b)) { seen.add(b); out.push(b); } }
    return out;
  }
}
/** push a circle (px,pz,pr) out of body b; returns corrected position or null */
export function resolveCircle(px: number, pz: number, pr: number, b: Body): [number, number] | null {
  if (b.box) {
    const c = Math.cos(-b.box.rot), s = Math.sin(-b.box.rot); const lx = (px - b.x) * c - (pz - b.z) * s, lz = (px - b.x) * s + (pz - b.z) * c;
    const cx = Math.max(-b.box.hw, Math.min(b.box.hw, lx)), cz = Math.max(-b.box.hd, Math.min(b.box.hd, lz));
    let dx = lx - cx, dz = lz - cz; let d = Math.hypot(dx, dz);
    if (d >= pr) return null;
    if (d < 1e-4) { // inside: push along smallest axis
      const ox = b.box.hw - Math.abs(lx), oz = b.box.hd - Math.abs(lz);
      if (ox < oz) { dx = Math.sign(lx) || 1; dz = 0; d = 0; const nx = (b.box.hw + pr) * dx; return toWorld(b, nx, lz); }
      dz = Math.sign(lz) || 1; return toWorld(b, lx, (b.box.hd + pr) * dz);
    }
    const k = pr / d; return toWorld(b, cx + dx * k, cz + dz * k);
  }
  const dx = px - b.x, dz = pz - b.z, d = Math.hypot(dx, dz), m = pr + b.r;
  if (d >= m || d < 1e-5) return null; return [b.x + (dx / d) * m, b.z + (dz / d) * m];
}
function toWorld(b: Body, lx: number, lz: number): [number, number] { const c = Math.cos(b.box!.rot), s = Math.sin(b.box!.rot); return [b.x + lx * c - lz * s, b.z + lx * s + lz * c]; }
