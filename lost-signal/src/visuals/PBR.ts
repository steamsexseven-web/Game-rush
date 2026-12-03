
import * as THREE from 'three';
/** Real scanned CC0 materials (ambientCG): Carpet016, OfficeCeiling001, PaintedPlaster017. 1K colour/normal/roughness. */
export interface PBRSet { color: THREE.Texture; normal: THREE.Texture; rough: THREE.Texture; }
export interface LobbyPBR { carpet: PBRSet; ceiling: PBRSet; plaster: PBRSet; hazard?: THREE.Texture; }
let cache: Promise<LobbyPBR> | null = null;
export function loadLobbyPBR(renderer: THREE.WebGLRenderer): Promise<LobbyPBR> {
  if (cache) return cache;
  const L = new THREE.TextureLoader(); const aniso = renderer.capabilities.getMaxAnisotropy();
  const base = import.meta.env.BASE_URL + 'textures/';
  const one = async (name: string, srgb: boolean) => {
    const t = await L.loadAsync(base + name + '.jpg');
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = Math.min(8, aniso);
    if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t;
  };
  const set = async (n: string): Promise<PBRSet> => { const [color, normal, rough] = await Promise.all([one(n + '_color', true), one(n + '_normal', false), one(n + '_rough', false)]); return { color, normal, rough }; };
  cache = Promise.all([set('carpet'), set('ceiling'), set('plaster')]).then(([carpet, ceiling, plaster]) => ({ carpet, ceiling, plaster }));
  return cache;
}

let habCache: Promise<LobbyPBR> | null = null;
/** Level 02: concrete (Concrete034 walls, Concrete031 damp floor, Concrete042A ceiling) + painted hazard stripes. Same slots as the Lobby set. */
export function loadHabitationPBR(renderer: THREE.WebGLRenderer): Promise<LobbyPBR> {
  if (habCache) return habCache;
  const L = new THREE.TextureLoader(); const aniso = renderer.capabilities.getMaxAnisotropy();
  const base = import.meta.env.BASE_URL + 'textures/';
  const one = async (name: string, srgb: boolean) => { const t = await L.loadAsync(base + name + '.jpg'); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = Math.min(8, aniso); if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
  const set = async (n: string): Promise<PBRSet> => { const [color, normal, rough] = await Promise.all([one(n + '_color', true), one(n + '_normal', false), one(n + '_rough', false)]); return { color, normal, rough }; };
  habCache = Promise.all([set('habfloor'), set('habceil'), set('habwall'), one('hazard_color', true)]).then(([carpet, ceiling, plaster, hazard]) => ({ carpet, ceiling, plaster, hazard }));
  return habCache;
}
