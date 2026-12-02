import type { SkinDef } from '../player/SlimeModel';

export type ItemCategory = 'skin' | 'hat' | 'trail';
export interface ShopItem { id: string; category: ItemCategory; name: string; price: number; gems?: number; desc: string; icon: string; skin?: SkinDef; trail?: { color: number; rainbow?: boolean } }

/** Everything is cosmetic: no item changes speed, hitboxes or scoring (fair play). */
export const CATALOG: ShopItem[] = [
  { id: 'skin_green', category: 'skin', name: 'Green Slime', price: 0, desc: 'The original. Small, fast, unstoppable.', icon: '🟢', skin: { id: 'green', color: 0x55e01c, emissive: 0x1f6a00, transmission: 0.18, clearcoat: 1 } },
  { id: 'skin_blue', category: 'skin', name: 'Blue Slime', price: 600, desc: 'Cool as a mountain lake.', icon: '🔵', skin: { id: 'blue', color: 0x2fa8ff, emissive: 0x0a3a8a, transmission: 0.25, clearcoat: 1 } },
  { id: 'skin_pink', category: 'skin', name: 'Pink Slime', price: 900, desc: 'Bubblegum energy.', icon: '🩷', skin: { id: 'pink', color: 0xff6fb5, emissive: 0x8a1a4a, transmission: 0.2, clearcoat: 1 } },
  { id: 'skin_neon', category: 'skin', name: 'Neon Slime', price: 1800, desc: 'Glows in the city lights.', icon: '💡', skin: { id: 'neon', color: 0xc8ff2a, emissive: 0x7aff00, transmission: 0.1, clearcoat: 1 } },
  { id: 'skin_crystal', category: 'skin', name: 'Crystal Slime', price: 3200, desc: 'Clear, shiny and iridescent.', icon: '💎', skin: { id: 'crystal', color: 0xd8f6ff, emissive: 0x3a8aa8, transmission: 0.7, clearcoat: 1, iridescence: 1 } },
  { id: 'skin_gold', category: 'skin', name: 'Golden Slime', price: 5000, desc: 'Pure 24-karat goo.', icon: '🥇', skin: { id: 'gold', color: 0xffc21a, emissive: 0x6a3b00, transmission: 0, clearcoat: 1, metalness: 0.75 } },
  { id: 'skin_rainbow', category: 'skin', name: 'Rainbow Slime', price: 0, gems: 6, desc: 'Every colour at once. Costs Slime Gems.', icon: '🌈', skin: { id: 'rainbow', color: 0xff5fd2, emissive: 0x401040, transmission: 0.15, clearcoat: 1, rainbow: true } },
  { id: 'hat_none', category: 'hat', name: 'No Hat', price: 0, desc: 'Natural look.', icon: '⭕' },
  { id: 'hat_cap', category: 'hat', name: 'Street Cap', price: 350, desc: 'Backwards, obviously.', icon: '🧢' },
  { id: 'hat_shades', category: 'hat', name: 'Cool Shades', price: 450, desc: 'Too cool for Turbo Pig.', icon: '🕶️' },
  { id: 'hat_party', category: 'hat', name: 'Party Hat', price: 300, desc: 'Every run is a party.', icon: '🥳' },
  { id: 'hat_phones', category: 'hat', name: 'Headphones', price: 700, desc: 'Run to the beat.', icon: '🎧' },
  { id: 'hat_bow', category: 'hat', name: 'Big Bow', price: 400, desc: 'Cute and dangerous.', icon: '🎀' },
  { id: 'hat_crown', category: 'hat', name: 'Slime Crown', price: 2500, desc: 'King of Slime City.', icon: '👑' },
  { id: 'trail_green', category: 'trail', name: 'Classic Goo', price: 0, desc: 'Matches your slime.', icon: '💚', trail: { color: 0x55e01c } },
  { id: 'trail_blue', category: 'trail', name: 'Blue Goo', price: 250, desc: 'Icy blue trail.', icon: '💙', trail: { color: 0x2fa8ff } },
  { id: 'trail_pink', category: 'trail', name: 'Pink Goo', price: 250, desc: 'Strawberry jelly.', icon: '💗', trail: { color: 0xff6fb5 } },
  { id: 'trail_gold', category: 'trail', name: 'Gold Flakes', price: 1000, desc: 'Leave money behind.', icon: '💛', trail: { color: 0xffc21a } },
  { id: 'trail_rainbow', category: 'trail', name: 'Rainbow Goo', price: 1800, desc: 'Paint the town.', icon: '🌈', trail: { color: 0xffffff, rainbow: true } },
];
export const item = (id: string) => CATALOG.find((i) => i.id === id);
