import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

/**
 * Builds merged, vertex-coloured geometry from many shaped parts, grouped by "layer"
 * (one layer = one material = one draw call). This is how all procedural art assets
 * (buildings, props, vehicles, obstacles) keep draw calls low on mobile.
 */
export type Layer = 'body' | 'glass' | 'emissive' | 'metal' | 'sign';
const tmpColor = new THREE.Color();
const tmpEuler = new THREE.Euler();
const tmpQuat = new THREE.Quaternion();
const tmpMat = new THREE.Matrix4();

export interface PartOpts { rx?: number; ry?: number; rz?: number; sx?: number; sy?: number; sz?: number }

export class GeoBuilder {
  private layers = new Map<Layer, THREE.BufferGeometry[]>();
  layer: Layer = 'body';

  use(layer: Layer): this { this.layer = layer; return this; }

  add(geo: THREE.BufferGeometry, color: THREE.ColorRepresentation, x = 0, y = 0, z = 0, o: PartOpts = {}): this {
    let g = geo.index ? geo.toNonIndexed() : geo;
    if (g !== geo) geo.dispose();
    if (!g.getAttribute('uv')) {
      g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.getAttribute('position').count * 2), 2));
    }
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') g.deleteAttribute(k);
    tmpEuler.set(o.rx ?? 0, o.ry ?? 0, o.rz ?? 0);
    tmpQuat.setFromEuler(tmpEuler);
    tmpMat.compose(new THREE.Vector3(x, y, z), tmpQuat, new THREE.Vector3(o.sx ?? 1, o.sy ?? 1, o.sz ?? 1));
    g.applyMatrix4(tmpMat);
    tmpColor.set(color);
    const n = g.getAttribute('position').count;
    const col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { col[i * 3] = tmpColor.r; col[i * 3 + 1] = tmpColor.g; col[i * 3 + 2] = tmpColor.b; }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    let list = this.layers.get(this.layer);
    if (!list) this.layers.set(this.layer, (list = []));
    list.push(g);
    return this;
  }

  box(w: number, h: number, d: number, c: THREE.ColorRepresentation, x: number, y: number, z: number, o?: PartOpts) {
    return this.add(new THREE.BoxGeometry(w, h, d), c, x, y, z, o);
  }
  rbox(w: number, h: number, d: number, r: number, c: THREE.ColorRepresentation, x: number, y: number, z: number, o?: PartOpts) {
    return this.add(new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2, h / 2, d / 2) * 0.999), c, x, y, z, o);
  }
  cyl(rt: number, rb: number, h: number, c: THREE.ColorRepresentation, x: number, y: number, z: number, seg = 14, o?: PartOpts) {
    return this.add(new THREE.CylinderGeometry(rt, rb, h, seg), c, x, y, z, o);
  }
  sphere(r: number, c: THREE.ColorRepresentation, x: number, y: number, z: number, o?: PartOpts, ws = 14, hs = 10) {
    return this.add(new THREE.SphereGeometry(r, ws, hs), c, x, y, z, o);
  }
  blob(r: number, c: THREE.ColorRepresentation, x: number, y: number, z: number, o?: PartOpts, detail = 1) {
    return this.add(new THREE.IcosahedronGeometry(r, detail), c, x, y, z, o);
  }
  cone(r: number, h: number, c: THREE.ColorRepresentation, x: number, y: number, z: number, seg = 10, o?: PartOpts) {
    return this.add(new THREE.ConeGeometry(r, h, seg), c, x, y, z, o);
  }
  torus(R: number, r: number, c: THREE.ColorRepresentation, x: number, y: number, z: number, o?: PartOpts, arc = Math.PI * 2) {
    return this.add(new THREE.TorusGeometry(R, r, 8, 20, arc), c, x, y, z, o);
  }
  plane(w: number, h: number, c: THREE.ColorRepresentation, x: number, y: number, z: number, o?: PartOpts) {
    return this.add(new THREE.PlaneGeometry(w, h), c, x, y, z, o);
  }
  prism(w: number, h: number, d: number, c: THREE.ColorRepresentation, x: number, y: number, z: number, o?: PartOpts) {
    // triangular roof prism, ridge along X
    const shape = new THREE.Shape();
    shape.moveTo(-d / 2, 0); shape.lineTo(d / 2, 0); shape.lineTo(0, h); shape.lineTo(-d / 2, 0);
    const g = new THREE.ExtrudeGeometry(shape, { depth: w, bevelEnabled: false });
    g.translate(0, 0, -w / 2);
    g.rotateY(Math.PI / 2);
    return this.add(g, c, x, y, z, o);
  }

  /** Merge each layer. `ao` darkens vertices close to the ground (cheap baked ambient occlusion). */
  build(opts: { ao?: number } = {}): Partial<Record<Layer, THREE.BufferGeometry>> {
    const out: Partial<Record<Layer, THREE.BufferGeometry>> = {};
    for (const [layer, parts] of this.layers) {
      const merged = mergeGeometries(parts, false);
      parts.forEach((p) => p.dispose());
      if (!merged) continue;
      if (opts.ao) {
        const pos = merged.getAttribute('position');
        const col = merged.getAttribute('color');
        for (let i = 0; i < pos.count; i++) {
          const y = pos.getY(i);
          const k = 0.62 + 0.38 * Math.min(1, Math.max(0, y / opts.ao));
          col.setXYZ(i, col.getX(i) * k, col.getY(i) * k, col.getZ(i) * k);
        }
      }
      merged.computeBoundingBox();
      merged.computeBoundingSphere();
      out[layer] = merged;
    }
    this.layers.clear();
    return out;
  }
}
