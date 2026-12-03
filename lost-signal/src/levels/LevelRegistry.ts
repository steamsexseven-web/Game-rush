import type { Layout } from '../world/Layout';
import { generateLobby } from './lobby/LobbyGenerator';
import { thresholdLayout } from './threshold/ThresholdLayout';

/** Each level declares its generator, palette and whether it has a creature. New levels plug in here. */
export interface LevelDef {
  id: string; title: string; subtitle: string; hasCreature: boolean;
  fog: string; fogDensity: number; ambientSky: string; ambientGround: string; ambient: number;
  generate(seed: number): Layout; intro: string;
}
export const LEVELS: Record<string, LevelDef> = {
  lobby: { id: 'lobby', title: 'THE LOBBY', subtitle: 'LEVEL 01', hasCreature: true,
    fog: '#d6c256', fogDensity: 0.03, ambientSky: '#ffd860', ambientGround: '#6a5208', ambient: 0.16,
    generate: generateLobby, intro: 'Find the EXIT. Something here listens.' },
  threshold: { id: 'threshold', title: 'THRESHOLD', subtitle: 'TEST SCENE', hasCreature: false,
    fog: '#1d1a12', fogDensity: 0.07, ambientSky: '#d8d2c0', ambientGround: '#2a2418', ambient: 0.3,
    generate: thresholdLayout, intro: 'Test corridor. The next real level is under construction.' },
};
