/** Central tuning. Units are metres and seconds. */
export const CELL = 1.25;          // grid cell size
export let WALL_H = 2.75;          // ceiling height of the current level (Lobby: low office ceiling, Habitation: tall hall)
export function setWallHeight(h: number) { WALL_H = h; }
export const PLAYER = {
  radius: 0.3, eye: 1.62, crouchEye: 1.05,
  walk: 2.6, run: 4.7, crouch: 1.3, accel: 14, decel: 18,
  staminaMax: 6, staminaRegen: 0.9, staminaRunCost: 1,
};
/** How loud (0..1) each movement mode is to creatures. */
export const NOISE = { crouch: 0.08, walk: 0.32, run: 0.85, bottle: 0.95, door: 1.0, item: 0.2 };
export const DOOR = { openTime: 2.4, closeTime: 0.9 };
