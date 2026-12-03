import type { Layout } from '../world/Layout';
import { generateLobby } from './lobby/LobbyGenerator';
import { thresholdLayout } from './threshold/ThresholdLayout';

/** Each level declares its generator, palette and whether it has a creature. New levels plug in here. */
export interface LevelDef {
  id: string; title: string; subtitle: string; hasCreature: boolean;
  fog: string; fogDensity: number; ambientSky: string; ambientGround: string; ambient: number;
  generate(seed: number): Layout; intro: string;
  /** ceiling height (m), lamp colour, lamp panel scale, footstep surface + room acoustics, exposure, in the run rotation */
  ceilH?: number; lamp?: string; panelScale?: number; surface?: 'carpet' | 'concrete'; exposure?: number; inRun?: boolean; theme?: 'lobby' | 'habitation';
}
export const LEVELS: Record<string, LevelDef> = {
  lobby: { id: 'lobby', title: 'THE LOBBY', subtitle: 'LEVEL 01', hasCreature: true,
    fog: '#6e5f28', fogDensity: 0.022, ambientSky: '#ffd860', ambientGround: '#6a5208', ambient: 0.16,
    generate: generateLobby, intro: 'Find the EXIT. Something here listens.', inRun: true },
  habitation: { id: 'habitation', title: 'HABITATION', subtitle: 'LEVEL 02', hasCreature: false,
    fog: '#262824', fogDensity: 0.03, ambientSky: '#b9c1c4', ambientGround: '#26251f', ambient: 0.22,
    generate: (s) => generateLobby(s, 'habitation'), intro: 'Concrete halls. Follow the light strips to the EXIT.',
    ceilH: 5.2, lamp: '#e9eef2', panelScale: 1.6, surface: 'concrete', exposure: 1.05, inRun: true, theme: 'habitation' },
  threshold: { id: 'threshold', title: 'THRESHOLD', subtitle: 'TEST SCENE', hasCreature: false,
    fog: '#1d1a12', fogDensity: 0.07, ambientSky: '#d8d2c0', ambientGround: '#2a2418', ambient: 0.3,
    generate: thresholdLayout, intro: 'Test corridor.', inRun: false },
};
