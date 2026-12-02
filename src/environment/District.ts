/**
 * District definitions. Production rule (Addendum 2): Central Slime City is the reference district and is
 * the only one built to final quality. The data model is ready for the other six, which will receive their
 * own architecture kits after Central passes the visual quality gate.
 */
export interface DistrictDef { id: string; name: string; skyTop: number; skyHorizon: number; fog: number; sun: number; hemiSky: number; hemiGround: number; ready: boolean }
export const DISTRICTS: DistrictDef[] = [
  { id: 'central', name: 'Central Slime City', skyTop: 0x3e8eff, skyHorizon: 0xcbe6ff, fog: 0xcfe3ff, sun: 0xfff1d6, hemiSky: 0xd6ecff, hemiGround: 0xc9a58f, ready: true },
  { id: 'sunny-park', name: 'Sunny Park', skyTop: 0x4aa8ff, skyHorizon: 0xdff5d8, fog: 0xd8f0dc, sun: 0xfff5d0, hemiSky: 0xe0ffe0, hemiGround: 0x9bbf7a, ready: false },
  { id: 'candy-boulevard', name: 'Candy Boulevard', skyTop: 0xff8fd0, skyHorizon: 0xffe0f0, fog: 0xffe3f2, sun: 0xfff0f8, hemiSky: 0xffe0f5, hemiGround: 0xd9a0c0, ready: false },
  { id: 'neon-district', name: 'Neon District', skyTop: 0x1a1048, skyHorizon: 0x7a3aa8, fog: 0x3a2060, sun: 0xb0a0ff, hemiSky: 0x6a50c0, hemiGround: 0x301848, ready: false },
  { id: 'harbor-town', name: 'Harbor Town', skyTop: 0x2f7fd0, skyHorizon: 0xd0eaf5, fog: 0xc8e4f0, sun: 0xfff3e0, hemiSky: 0xd0f0ff, hemiGround: 0x8aa0b0, ready: false },
  { id: 'sky-avenue', name: 'Sky Avenue', skyTop: 0x5ab0ff, skyHorizon: 0xeaf6ff, fog: 0xe5f3ff, sun: 0xffffff, hemiSky: 0xeaf6ff, hemiGround: 0xa0b0c8, ready: false },
  { id: 'autumn-square', name: 'Autumn Square', skyTop: 0x5a90d8, skyHorizon: 0xffe0b8, fog: 0xf5dcc0, sun: 0xffd8a0, hemiSky: 0xffe8c8, hemiGround: 0xc08a5a, ready: false },
];
