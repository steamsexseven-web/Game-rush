import * as THREE from 'three';

const HIDDEN = new THREE.Matrix4().makeScale(0, 0, 0);

/**
 * One asset = several layers (body, glass, emissive...) = several InstancedMeshes that share slots.
 * Segments allocate a slot, write a matrix, and free it when recycled. Constant draw calls no matter
 * how many copies are on screen, and no per-frame allocations.
 */
export class InstancedAsset {
  readonly meshes: THREE.InstancedMesh[] = [];
  private free: number[] = [];
  readonly capacity: number;
  constructor(public name: string, parts: { geo: THREE.BufferGeometry; mat: THREE.Material; shadow?: boolean }[], capacity: number, scene: THREE.Object3D) {
    this.capacity = capacity;
    for (const p of parts) {
      const m = new THREE.InstancedMesh(p.geo, p.mat, capacity);
      m.name = name;
      m.castShadow = p.shadow ?? true; m.receiveShadow = true;
      m.frustumCulled = false; // instances span the whole visible street; fog bounds the view
      for (let i = 0; i < capacity; i++) m.setMatrixAt(i, HIDDEN);
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      scene.add(m);
      this.meshes.push(m);
    }
    for (let i = capacity - 1; i >= 0; i--) this.free.push(i);
  }
  get used() { return this.capacity - this.free.length; }
  alloc(matrix: THREE.Matrix4): number {
    const id = this.free.pop();
    if (id === undefined) return -1;
    this.set(id, matrix);
    return id;
  }
  set(id: number, matrix: THREE.Matrix4) {
    for (const m of this.meshes) { m.setMatrixAt(id, matrix); m.instanceMatrix.needsUpdate = true; }
  }
  release(id: number) {
    if (id < 0) return;
    for (const m of this.meshes) { m.setMatrixAt(id, HIDDEN); m.instanceMatrix.needsUpdate = true; }
    this.free.push(id);
  }
  setShadows(on: boolean) { this.meshes.forEach((m) => (m.castShadow = on && m.castShadow !== false)); }
  dispose() { this.meshes.forEach((m) => { m.geometry.dispose(); m.removeFromParent(); m.dispose(); }); }
}
