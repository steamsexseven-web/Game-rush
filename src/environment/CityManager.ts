import * as THREE from 'three';
import { InstancedAsset } from '../engine/InstancePool';
import { mats } from '../engine/Materials';
import { GeoBuilder } from '../engine/GeoBuilder';
import { buildVariant, buildBackdrop } from './BuildingFactory';
import { buildProp, buildRoad, type PropKind } from './Props';
import { BUILDING_LINE, LANE_WIDTH, ROAD_HALF_WIDTH, SEGMENT_LENGTH, SEGMENTS_AHEAD, SEGMENTS_BEHIND, SIDEWALK_WIDTH, makeRng } from '../core/constants';

interface Slot { asset: InstancedAsset; id: number }
interface Segment { index: number; z0: number; slots: Slot[] }
const BUILDING_VARIANTS = 18;
const PROP_KINDS: PropKind[] = ['lamp', 'tree', 'treeRound', 'phone', 'bench', 'mailbox', 'bin', 'planter', 'hydrant', 'busStop', 'signNoEntry', 'trafficLight', 'cafeTable', 'bollard', 'newsStand', 'fountain'];
const m4 = new THREE.Matrix4(); const q = new THREE.Quaternion(); const v = new THREE.Vector3(); const one = new THREE.Vector3(1, 1, 1);
const UP = new THREE.Vector3(0, 1, 0);

/**
 * Builds and recycles the endless Central Slime City street around the player.
 * Every repeated thing is an InstancedAsset; segments only hold slot ids, so recycling is O(1)
 * and memory/draw calls stay flat for any run length.
 */
export class CityManager {
  readonly group = new THREE.Group();
  private buildings: { asset: InstancedAsset; width: number }[] = [];
  private props = new Map<PropKind, InstancedAsset>();
  private roads: InstancedAsset[] = [];
  private backdrops: InstancedAsset[] = [];
  private segments: Segment[] = [];
  private nextIndex = 0;
  private lastPicked: number[][] = [[], []];
  propDensity = 1;
  private clouds = new THREE.Group();
  private blimp = new THREE.Group();
  private sky: THREE.Mesh;
  private t = 0;

  constructor(private scene: THREE.Scene) {
    scene.add(this.group);
    const m = mats();
    const layerMat = (layer: string, signMat?: THREE.Material) => layer === 'glass' ? m.glass : layer === 'emissive' ? m.emissive : layer === 'metal' ? m.metal : layer === 'sign' ? signMat ?? m.body : m.body;
    for (let i = 0; i < BUILDING_VARIANTS; i++) {
      const bv = buildVariant(i, 1000 + i * 77);
      const signMat = bv.sign ? m.sign(bv.sign.text, bv.sign.bg, bv.sign.fg) : undefined;
      const parts = Object.entries(bv.geos).map(([layer, geo]) => ({ geo: geo!, mat: layerMat(layer, signMat), shadow: layer === 'body' }));
      this.buildings.push({ asset: new InstancedAsset(bv.id, parts, 14, this.group), width: bv.width });
    }
    for (const k of PROP_KINDS) {
      const g = buildProp(k, k.length * 13);
      let signMat: THREE.Material | undefined;
      if (k === 'busStop') signMat = m.sign('BUS STOP', '#ffd23d', '#6b4cff', 'bold 80px sans-serif');
      const parts = Object.entries(g).map(([layer, geo]) => ({ geo: geo!, mat: layerMat(layer, signMat), shadow: k !== 'bollard' && layer === 'body' }));
      this.props.set(k, new InstancedAsset(k, parts, k === 'lamp' || k === 'tree' || k === 'bollard' ? 40 : 18, this.group));
    }
    for (let vtx = 0; vtx < 3; vtx++) {
      const r = buildRoad(SEGMENT_LENGTH, vtx, ROAD_HALF_WIDTH, SIDEWALK_WIDTH, LANE_WIDTH);
      const parts: { geo: THREE.BufferGeometry; mat: THREE.Material; shadow?: boolean }[] = [
        { geo: r.asphalt, mat: m.asphalt, shadow: false }, { geo: r.walk, mat: m.sidewalk, shadow: false }, { geo: r.paint, mat: m.body, shadow: false },
      ];
      if (r.paintMetal) parts.push({ geo: r.paintMetal, mat: m.metal, shadow: false });
      this.roads.push(new InstancedAsset('road' + vtx, parts, SEGMENTS_AHEAD + SEGMENTS_BEHIND + 3, this.group));
    }
    const backMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, fog: true });
    for (let i = 0; i < 3; i++) this.backdrops.push(new InstancedAsset('skyline' + i, [{ geo: buildBackdrop(i), mat: backMat, shadow: false }], 2 * (SEGMENTS_AHEAD + SEGMENTS_BEHIND + 3), this.group));
    // ground beyond buildings
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(400, 600), new THREE.MeshStandardMaterial({ color: 0xc9b7c8, roughness: 1 }));
    ground.rotation.x = -Math.PI / 2; ground.position.y = -0.02; ground.name = 'ground';
    this.group.add(ground);

    // gradient sky dome
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(380, 24, 12), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { top: { value: new THREE.Color(0x3e8eff) }, horizon: { value: new THREE.Color(0xcbe6ff) } },
      vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: 'uniform vec3 top; uniform vec3 horizon; varying vec3 vP; void main(){ float h = clamp(vP.y*1.6+0.05,0.0,1.0); vec3 c = mix(horizon, top, pow(h,0.7)); gl_FragColor = vec4(c,1.0); #include <colorspace_fragment> }',
    }));
    this.sky.renderOrder = -10;
    scene.add(this.sky);
    // clouds (soft blob clusters drifting)
    const cloudGeo = (() => { const b = new GeoBuilder(); for (let i = 0; i < 6; i++) b.blob(2 + Math.random() * 1.5, '#ffffff', i * 2.2 - 5, Math.random() * 1.2, Math.random() * 1.5, { sy: 0.7 }, 2); return b.build().body!; })();
    const cloudMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, emissive: 0xffffff, emissiveIntensity: 0.35, fog: false });
    for (let i = 0; i < 9; i++) {
      const c = new THREE.Mesh(cloudGeo, cloudMat);
      c.position.set((Math.random() - 0.5) * 220, 45 + Math.random() * 25, -60 - Math.random() * 250);
      c.scale.setScalar(1 + Math.random() * 1.2);
      this.clouds.add(c);
    }
    scene.add(this.clouds);
    // pink blimp (from the concept art)
    const bb = new GeoBuilder();
    bb.sphere(4, '#ff8fc8', 0, 0, 0, { sx: 2.2, sy: 1, sz: 1 }, 24, 14);
    bb.rbox(2.4, 0.9, 1.2, 0.3, '#ffffff', 0, -4.3, 0);
    for (const s of [-1, 1]) bb.box(1.6, 0.15, 2.2, '#8e5cf0', -8, 0, s * 1.8, { rx: s * 0.3 });
    bb.box(1.6, 2.4, 0.15, '#8e5cf0', -8, 1.6, 0);
    bb.use('emissive').box(6, 1.2, 0.05, '#c8ff4a', 0, 0.2, 4.02).use('body');
    const bg = bb.build();
    this.blimp.add(new THREE.Mesh(bg.body!, m.gloss), new THREE.Mesh(bg.emissive!, m.emissive));
    this.blimp.position.set(-60, 55, -160);
    scene.add(this.blimp);
  }

  setSky(top: number, horizon: number) {
    const u = (this.sky.material as THREE.ShaderMaterial).uniforms;
    u.top.value.setHex(top); u.horizon.value.setHex(horizon);
  }

  reset(seed = 1) {
    for (const s of this.segments) this.freeSegment(s);
    this.segments = []; this.nextIndex = 0; this.lastPicked = [[], []];
    this.seed = seed;
  }
  private seed = 1;

  update(dt: number, playerZ: number) {
    this.t += dt;
    const ahead = playerZ - SEGMENT_LENGTH * SEGMENTS_AHEAD;
    while (this.segments.length === 0 || this.segments[this.segments.length - 1].z0 - SEGMENT_LENGTH > ahead) this.addSegment();
    while (this.segments.length && this.segments[0].z0 - SEGMENT_LENGTH > playerZ + SEGMENT_LENGTH * SEGMENTS_BEHIND) this.freeSegment(this.segments.shift()!);
    this.sky.position.set(0, 0, playerZ);
    this.clouds.position.z = playerZ * 0.85;
    this.clouds.children.forEach((c, i) => { c.position.x += dt * (0.6 + (i % 3) * 0.3); if (c.position.x > 130) c.position.x = -130; });
    this.blimp.position.x += dt * 2.2; if (this.blimp.position.x > 120) this.blimp.position.x = -120;
    this.blimp.position.z = playerZ - 170; this.blimp.position.y = 55 + Math.sin(this.t * 0.4) * 2;
    const ground = this.group.getObjectByName('ground'); if (ground) ground.position.z = playerZ - 150;
  }

  private place(asset: InstancedAsset | undefined, seg: Segment, x: number, z: number, rotY: number, scale = 1) {
    if (!asset) return;
    q.setFromAxisAngle(UP, rotY);
    m4.compose(v.set(x, 0, z), q, scale === 1 ? one : new THREE.Vector3(scale, scale, scale));
    const id = asset.alloc(m4);
    if (id >= 0) seg.slots.push({ asset, id });
  }

  private addSegment() {
    const index = this.nextIndex++;
    const z0 = -index * SEGMENT_LENGTH + SEGMENT_LENGTH * 2; // start a little behind the origin
    const seg: Segment = { index, z0, slots: [] };
    const rng = makeRng(this.seed * 9973 + index * 131);
    const roadVariant = index % 5 === 3 ? 1 : index % 3 === 1 ? 2 : 0;
    this.place(this.roads[roadVariant], seg, 0, z0, 0);
    // buildings on both sides, facades towards the road
    for (const side of [-1, 1]) {
      let z = z0 - rng.range(0, 1.5);
      const end = z0 - SEGMENT_LENGTH;
      const hist = this.lastPicked[side < 0 ? 0 : 1];
      while (z > end) {
        let pick = rng.int(0, BUILDING_VARIANTS - 1), guard = 0;
        while ((hist.includes(pick) || this.buildings[pick].asset.used >= this.buildings[pick].asset.capacity) && guard++ < 30) pick = rng.int(0, BUILDING_VARIANTS - 1);
        const bld = this.buildings[pick];
        hist.push(pick); if (hist.length > 5) hist.shift();
        const w = bld.width;
        const cz = z - w / 2;
        if (cz - w / 2 < end - 3) break;
        this.place(bld.asset, seg, side * BUILDING_LINE, cz, side < 0 ? Math.PI / 2 : -Math.PI / 2);
        z -= w + rng.range(0.05, 0.4);
      }
      this.place(this.backdrops[rng.int(0, 2)], seg, side * (BUILDING_LINE + 26), z0 - SEGMENT_LENGTH / 2, side < 0 ? Math.PI / 2 : -Math.PI / 2, 1.2);
      // curbside furniture: lamps, trees, bollards (rhythm + variation)
      const curbX = side * (ROAD_HALF_WIDTH + 0.9);
      for (let k = 0; k < 3; k++) {
        const pz = z0 - 6 - k * 16 + (side > 0 ? 8 : 0);
        this.place(this.props.get('lamp'), seg, curbX, pz, side < 0 ? Math.PI / 2 : -Math.PI / 2);
        if (rng.chance(0.8 * this.propDensity)) this.place(this.props.get(rng.chance(0.5) ? 'tree' : 'treeRound'), seg, curbX + side * 0.4, pz - 8, rng.range(0, 6), rng.range(0.9, 1.15));
      }
      // facade-side furniture
      const facadeX = side * (BUILDING_LINE - 1.3);
      const kinds: PropKind[] = ['bench', 'mailbox', 'bin', 'planter', 'phone', 'newsStand', 'cafeTable', 'hydrant', 'busStop', 'planter', 'bin'];
      const n = Math.round(rng.range(3, 5) * this.propDensity);
      for (let k = 0; k < n; k++) {
        const kind = rng.pick(kinds);
        const pz = z0 - 3 - (k + rng.range(0.1, 0.8)) * (SEGMENT_LENGTH / (n + 0.5));
        const x = kind === 'hydrant' || kind === 'busStop' ? side * (ROAD_HALF_WIDTH + 1.6) : facadeX;
        const rot = (side < 0 ? Math.PI / 2 : -Math.PI / 2) + (kind === 'busStop' || kind === 'bench' ? 0 : rng.range(-0.3, 0.3));
        this.place(this.props.get(kind), seg, x, pz, rot);
      }
      if (index % 4 === 2 && side < 0) this.place(this.props.get('fountain'), seg, side * (BUILDING_LINE - 2.2), z0 - 24, 0);
      if (roadVariant === 1) { this.place(this.props.get('trafficLight'), seg, side * (ROAD_HALF_WIDTH + 0.5), z0 - SEGMENT_LENGTH * 0.5 + 3, side < 0 ? Math.PI / 2 : -Math.PI / 2); for (let b = 0; b < 3; b++) this.place(this.props.get('bollard'), seg, side * (ROAD_HALF_WIDTH + 0.5), z0 - SEGMENT_LENGTH * 0.5 - 2 - b * 1.2, 0); }
    }
    this.segments.push(seg);
  }

  private freeSegment(s: Segment) { for (const sl of s.slots) sl.asset.release(sl.id); s.slots.length = 0; }

  setShadows(on: boolean) { this.buildings.forEach((b) => b.asset.setShadows(on)); this.props.forEach((p) => p.setShadows(on)); }
  get stats() { let inst = 0; this.buildings.forEach((b) => (inst += b.asset.used)); this.props.forEach((p) => (inst += p.used)); return { segments: this.segments.length, instances: inst }; }
}
