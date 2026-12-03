// Deterministic island description: geography, zones, river, landmarks and the height field.
import { fbm, ridged, smoothstep, clamp, lerp, valueNoise } from '../core/rng';

export const WORLD_SIZE = 1600; // metres (terrain square)
export const HALF = WORLD_SIZE / 2;
export const ISLAND_R = 610;
export const SEA = 0;

export enum Zone { Ocean, Beach, Jungle, Cliffs, River, Ruins, Plains, Caves, Village, Danger, Hidden }
export const ZONE_NAMES: Record<number, string> = {
  [Zone.Ocean]: 'Открытое море', [Zone.Beach]: 'Южный пляж', [Zone.Jungle]: 'Центральные джунгли', [Zone.Cliffs]: 'Северные скалы',
  [Zone.River]: 'Восточная река', [Zone.Ruins]: 'Западные руины', [Zone.Plains]: 'Внутренние равнины', [Zone.Caves]: 'Пещеры Эха',
  [Zone.Village]: 'Заброшенный посёлок', [Zone.Danger]: 'Земли Багровых Масок', [Zone.Hidden]: 'Скрытая бухта',
};

export interface Landmark { id: string; name: string; x: number; z: number; r: number; zone: Zone; kind: 'tower' | 'ruins' | 'village' | 'cave' | 'camp' | 'wreck' | 'waterfall' | 'shrine' | 'peak' | 'grove'; notes: number; hint: string }
export const LANDMARKS: Landmark[] = [
  { id: 'lm_start', name: 'Пляж Крушения', x: 30, z: 520, r: 40, zone: Zone.Beach, kind: 'wreck', notes: 0, hint: 'Здесь всё началось.' },
  { id: 'lm_tower_s', name: 'Южная вышка связи', x: -140, z: 390, r: 18, zone: Zone.Beach, kind: 'tower', notes: 1, hint: 'Поднимитесь наверх, чтобы открыть карту.' },
  { id: 'lm_tower_e', name: 'Речная вышка', x: 420, z: 60, r: 18, zone: Zone.River, kind: 'tower', notes: 1, hint: 'Открывает восток острова.' },
  { id: 'lm_tower_n', name: 'Вышка на перевале', x: -40, z: -300, r: 18, zone: Zone.Cliffs, kind: 'tower', notes: 1, hint: 'Самая высокая точка обзора.' },
  { id: 'lm_ruins', name: 'Храм Солнечного Змея', x: -380, z: 10, r: 55, zone: Zone.Ruins, kind: 'ruins', notes: 3, hint: 'Каменные руины древних строителей.' },
  { id: 'lm_village', name: 'Посёлок Тихая Пристань', x: 320, z: 380, r: 60, zone: Zone.Village, kind: 'village', notes: 2, hint: 'Брошенные хижины, причал, металлолом.' },
  { id: 'lm_cave', name: 'Пещеры Эха', x: -170, z: -330, r: 30, zone: Zone.Caves, kind: 'cave', notes: 2, hint: 'Руда, сера и лазурные кристаллы.' },
  { id: 'lm_camp', name: 'Лагерь Багровых Масок', x: -360, z: -300, r: 50, zone: Zone.Danger, kind: 'camp', notes: 3, hint: 'Опасно. Отсюда приходят рейды.' },
  { id: 'lm_falls', name: 'Водопад Двух Радуг', x: 304, z: -150, r: 30, zone: Zone.River, kind: 'waterfall', notes: 1, hint: 'Рядом растут орхидеи.' },
  { id: 'lm_wreck', name: 'Скрытая бухта', x: -545, z: 270, r: 30, zone: Zone.Hidden, kind: 'wreck', notes: 2, hint: 'Обломки старого галеона.' },
  { id: 'lm_shrine', name: 'Святилище в скалах', x: 120, z: -420, r: 16, zone: Zone.Hidden, kind: 'shrine', notes: 2, hint: 'Тайник на вершине.' },
  { id: 'lm_peak', name: 'Пик Ветров', x: 60, z: -360, r: 25, zone: Zone.Cliffs, kind: 'peak', notes: 1, hint: 'Вид на весь остров.' },
  { id: 'lm_grove', name: 'Роща Гигантов', x: 60, z: 40, r: 40, zone: Zone.Jungle, kind: 'grove', notes: 1, hint: 'Древние деревья с твёрдой древесиной.' },
];

// River: polyline with water surface heights. Steep drop between points 2-3 forms the waterfall.
export const RIVER: [number, number, number][] = [
  [230, -330, 47], [262, -250, 45], [290, -185, 43.5], [300, -160, 42.5], [306, -146, 21], [322, -95, 18], [350, -10, 14],
  [372, 80, 9.5], [392, 170, 5.5], [430, 245, 2.2], [482, 300, 0.4], [560, 345, -0.6], [640, 380, -1],
];
export const RIVER_W = (i: number) => (i >= 4 && i <= 5 ? 16 : 9 + i * 0.6);

export function riverQuery(x: number, z: number) {
  let best = 1e9, surf = 0, w = 9, seg = 0;
  for (let i = 0; i < RIVER.length - 1; i++) {
    const [ax, az, ah] = RIVER[i], [bx, bz, bh] = RIVER[i + 1];
    const dx = bx - ax, dz = bz - az; const L2 = dx * dx + dz * dz;
    const t = clamp(((x - ax) * dx + (z - az) * dz) / L2, 0, 1);
    const px = ax + dx * t, pz = az + dz * t; const d = Math.hypot(x - px, z - pz);
    if (d < best) { best = d; surf = lerp(ah, bh, t); w = lerp(RIVER_W(i), RIVER_W(i + 1), t); seg = i + t; }
  }
  return { d: best, surf, w, seg };
}

function coastRadius(x: number, z: number) {
  const a = Math.atan2(z, x);
  return ISLAND_R + fbm(Math.cos(a) * 2.2 + 10, Math.sin(a) * 2.2 + 10, 4, 7) * 120 + valueNoise(a * 6, 3, 9) * 25;
}

/** Raw analytic height (slow); use HeightField.at for runtime queries. */
export function rawHeight(x: number, z: number): number {
  const d = Math.hypot(x, z * 1.08);
  const cr = coastRadius(x, z);
  const t = 1 - d / cr; // >0 inland
  // ocean shelf -> beach -> inland
  let h = lerp(-22, -1.2, smoothstep(-0.35, 0.0, t));
  const land = smoothstep(0.0, 0.22, t);
  const hills = (fbm(x / 210 + 3, z / 210 - 5, 5, 11) * 0.5 + 0.5) * 22 + fbm(x / 60, z / 60, 3, 21) * 2.5;
  h += land * (2.2 + hills * smoothstep(0.02, 0.3, t));
  // north mountains / cliffs
  const north = smoothstep(-120, -360, z) * land;
  h += north * (ridged(x / 170, z / 170, 4, 5) * 120 + 18);
  // western ruins plateau
  const ruins = smoothstep(90, 30, Math.hypot(x + 380, z - 10));
  h = lerp(h, 16 + fbm(x / 30, z / 30, 2, 4) * 0.6, ruins * 0.85);
  // inner plains: gentle open grassland
  const plains = smoothstep(170, 60, Math.hypot(x + 120, z - 210));
  h = lerp(h, 9 + fbm(x / 90, z / 90, 3, 8) * 2.5, plains * 0.8);
  // start beach (south) kept low and flat
  const beach = smoothstep(150, 40, Math.hypot(x - 30, z - 525));
  h = lerp(h, Math.min(h, 2.2 + Math.max(0, 470 - z) * 0.05), beach * 0.7);
  // village terrace
  const vil = smoothstep(80, 30, Math.hypot(x - 320, z - 380));
  h = lerp(h, 3.2, vil * 0.75);
  // raider camp clearing
  const camp = smoothstep(70, 30, Math.hypot(x + 360, z + 300));
  h = lerp(h, 26, camp * 0.85);
  // grove clearing
  const grove = smoothstep(60, 25, Math.hypot(x - 60, z - 40));
  h = lerp(h, 14, grove * 0.5);
  // river carve
  const rq = riverQuery(x, z);
  if (rq.d < rq.w + 40) {
    const bed = rq.surf - 2.2 * (1 - Math.min(1, (rq.d / rq.w) ** 2));
    if (rq.d < rq.w) h = Math.min(h, bed);
    else h = lerp(Math.min(h, rq.surf + 0.8 + (rq.d - rq.w) * 0.35), h, smoothstep(rq.w, rq.w + 40, rq.d));
  }
  // hidden cove: a bay with sheer walls
  const cove = smoothstep(55, 20, Math.hypot(x + 560, z - 270));
  h = lerp(h, 0.8, cove * 0.9);
  return h;
}

export function zoneAt(x: number, z: number, h: number): Zone {
  if (h < -0.6) return Zone.Ocean;
  for (const lm of LANDMARKS) {
    const d = Math.hypot(x - lm.x, z - lm.z);
    if (d < lm.r * 1.6 && (lm.kind === 'ruins' || lm.kind === 'village' || lm.kind === 'camp' || lm.kind === 'cave')) return lm.zone;
    if (lm.id === 'lm_wreck' && d < 70) return Zone.Hidden;
  }
  if (riverQuery(x, z).d < 34) return Zone.River;
  if (Math.hypot(x + 360, z + 300) < 150) return Zone.Danger;
  if (z < -170 && h > 20) return Zone.Cliffs;
  if (Math.hypot(x + 120, z - 210) < 150) return Zone.Plains;
  if (h < 3.4) return Zone.Beach;
  return Zone.Jungle;
}

/** Sampled grid for fast bilinear lookups at runtime. */
export class HeightField {
  readonly res: number; readonly cell: number; readonly data: Float32Array;
  constructor(res = 401) {
    this.res = res; this.cell = WORLD_SIZE / (res - 1); this.data = new Float32Array(res * res);
    for (let j = 0; j < res; j++) for (let i = 0; i < res; i++) this.data[j * res + i] = rawHeight(-HALF + i * this.cell, -HALF + j * this.cell);
  }
  at(x: number, z: number) {
    const fx = clamp((x + HALF) / this.cell, 0, this.res - 1.001), fz = clamp((z + HALF) / this.cell, 0, this.res - 1.001);
    const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, r = this.res, d = this.data;
    const a = d[j * r + i], b = d[j * r + i + 1], c = d[(j + 1) * r + i], e = d[(j + 1) * r + i + 1];
    return a + (b - a) * u + (c - a) * v + (a - b - c + e) * u * v;
  }
  slope(x: number, z: number) {
    const e = 1.5;
    const dx = this.at(x + e, z) - this.at(x - e, z), dz = this.at(x, z + e) - this.at(x, z - e);
    return Math.hypot(dx, dz) / (2 * e);
  }
  normal(x: number, z: number): [number, number, number] {
    const e = 1.5; const dx = this.at(x + e, z) - this.at(x - e, z), dz = this.at(x, z + e) - this.at(x, z - e);
    const l = Math.hypot(dx, 2 * e, dz); return [-dx / l, (2 * e) / l, -dz / l];
  }
  /** surface the player/AI walks on: river water counts as wadeable bed */
  isWater(x: number, z: number) { const h = this.at(x, z); if (h < SEA - 0.4) return true; const rq = riverQuery(x, z); return rq.d < rq.w && h < rq.surf - 0.3; }
}
