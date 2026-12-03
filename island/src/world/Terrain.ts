// Terrain mesh with biome vertex colours, detail texture, wetness and a height DataTexture for water depth shading.
import * as THREE from 'three';
import { HeightField, WORLD_SIZE, HALF, zoneAt, Zone, riverQuery } from './IslandData';
import { detailTex } from '../engine/Textures';
import { fbm, smoothstep, clamp } from '../core/rng';

export class Terrain {
  mesh: THREE.Mesh; heightTex: THREE.DataTexture; material: THREE.MeshStandardMaterial;
  constructor(public hf: HeightField, segments = 320) {
    const geo = new THREE.PlaneGeometry(WORLD_SIZE, WORLD_SIZE, segments, segments); geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position as THREE.BufferAttribute; const cols = new Float32Array(pos.count * 3); const c = new THREE.Color();
    const sand = new THREE.Color('#e6d3a1'), wetSand = new THREE.Color('#bfa877'), grass = new THREE.Color('#5f9a33'), jungle = new THREE.Color('#3f6a24'),
      soil = new THREE.Color('#6e5638'), rock = new THREE.Color('#8b8478'), darkRock = new THREE.Color('#5d5850'), plains = new THREE.Color('#86ad45'),
      moss = new THREE.Color('#5c7a3a'), red = new THREE.Color('#8a5a3c'), under = new THREE.Color('#c9b98a');
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i); const h = hf.at(x, z); pos.setY(i, h);
      const s = hf.slope(x, z); const zone = zoneAt(x, z, h); const n = fbm(x / 25, z / 25, 3, 77) * 0.5 + 0.5;
      if (h < -0.5) c.copy(under).lerp(new THREE.Color('#8fa08a'), clamp(-h / 18, 0, 1));
      else if (h < 1.0) c.copy(wetSand);
      else if (h < 3.2 && zone !== Zone.River) c.copy(sand).lerp(grass, smoothstep(2.4, 3.4, h + n * 0.8));
      else {
        switch (zone) {
          case Zone.Plains: c.copy(plains).lerp(grass, n * 0.6); break;
          case Zone.Jungle: c.copy(jungle).lerp(soil, smoothstep(0.55, 0.85, n) * 0.6); break;
          case Zone.Ruins: c.copy(moss).lerp(soil, n * 0.5); break;
          case Zone.Danger: c.copy(red).lerp(soil, n); break;
          case Zone.Village: c.copy(sand).lerp(soil, 0.5 + n * 0.3); break;
          case Zone.River: { const rq = riverQuery(x, z); c.copy(jungle).lerp(soil, smoothstep(rq.w + 6, rq.w - 2, rq.d)); break; }
          default: c.copy(grass).lerp(jungle, n);
        }
        if (h > 40) c.lerp(rock, smoothstep(40, 80, h) * 0.7);
      }
      c.lerp(s > 1.2 ? darkRock : rock, smoothstep(0.55, 1.0, s));
      cols[i * 3] = c.r; cols[i * 3 + 1] = c.g; cols[i * 3 + 2] = c.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(cols, 3)); geo.computeVertexNormals();
    const dt = detailTex(); dt.repeat.set(WORLD_SIZE / 6, WORLD_SIZE / 6);
    this.material = new THREE.MeshStandardMaterial({ vertexColors: true, map: dt, roughness: 0.95, metalness: 0 });
    this.mesh = new THREE.Mesh(geo, this.material); this.mesh.receiveShadow = true; this.mesh.name = 'terrain';
    // height texture for water shading
    const R = hf.res, data = new Float32Array(R * R); data.set(hf.data);
    this.heightTex = new THREE.DataTexture(data, R, R, THREE.RedFormat, THREE.FloatType);
    this.heightTex.magFilter = this.heightTex.minFilter = THREE.LinearFilter; this.heightTex.needsUpdate = true;
  }
  setWet(w: number) { this.material.roughness = 0.95 - w * 0.45; this.material.color.setScalar(1 - w * 0.18); }
}
export { HALF };
