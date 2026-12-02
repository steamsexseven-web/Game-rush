/** Global gameplay tuning. All distances are in metres (world units). Forward is -Z. */
export const LANE_WIDTH = 2.4;
export const LANES = [-LANE_WIDTH, 0, LANE_WIDTH] as const;
export const ROAD_HALF_WIDTH = LANE_WIDTH * 1.5 + 0.7; // 4.3
export const SIDEWALK_WIDTH = 4.4;
export const BUILDING_LINE = ROAD_HALF_WIDTH + SIDEWALK_WIDTH; // facade x distance
export const SEGMENT_LENGTH = 48;
export const SEGMENTS_AHEAD = 6;
export const SEGMENTS_BEHIND = 1;

export const START_SPEED = 13;
export const MAX_SPEED = 30;
/** Distance (m) at which ~63% of the speed ramp has been reached. */
export const SPEED_RAMP_DISTANCE = 2600;

export const GRAVITY = 42;
export const JUMP_VELOCITY = 13.5; // apex ~2.17 m, airtime ~0.64 s
export const SPRING_JUMP_VELOCITY = 20.5; // apex ~5 m
export const SLIDE_TIME = 0.7;
export const LANE_CHANGE_TIME = 0.15;
export const REACTION_TIME = 0.55;

export const PLAYER_HEIGHT = 1.25;
export const PLAYER_SLIDE_HEIGHT = 0.55;
export const PLAYER_WIDTH = 0.95;
export const PLAYER_DEPTH = 0.8;

export const speedForDistance = (d: number): number =>
  START_SPEED + (MAX_SPEED - START_SPEED) * (1 - Math.exp(-Math.max(0, d) / SPEED_RAMP_DISTANCE));

export const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const damp = (a: number, b: number, lambda: number, dt: number) => lerp(a, b, 1 - Math.exp(-lambda * dt));
export const smoothstep = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

/** Deterministic PRNG (mulberry32) so generation can be tested and reproduced. */
export function makeRng(seed: number) {
  let s = seed >>> 0;
  const next = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    range: (a: number, b: number) => a + (b - a) * next(),
    int: (a: number, b: number) => Math.floor(a + (b - a + 1) * next()),
    pick: <T>(arr: readonly T[]): T => arr[Math.floor(next() * arr.length)],
    chance: (p: number) => next() < p,
  };
}
export type Rng = ReturnType<typeof makeRng>;
