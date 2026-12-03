# Production progress

## Phase A — Research: done
11 references analysed (VISUAL_REFERENCE_DOCUMENT.md), stack chosen (TECHNICAL_ARCHITECTURE.md).

## Phase B — Architecture: done
Module layout, event bus, grid model, validator, light pool, save versioning.

## Phase C/D — Reference level + vertical slice: v0.1 playable
Works (verified):
- Lobby generator: 500/500 seeds valid, deterministic, varied exits (unit tests).
- Enemy pathing from spawn to exit and to player: 100/100 seeds (unit test).
- Non-repeating level picker (300 picks), save corruption/version recovery (unit tests).
- Typecheck + production build clean.
- Headless browser (SwiftShader): menu → PLAY → level renders, door opens, creature switches to EXIT_RUSH, player crosses, door goes PLAYER_TRANSITION → CLOSING → SEALED. No console errors.

Partial / not verified:
- Real-GPU and phone performance not measured yet (headless runs at ~20 fps in software rendering).
- Creature behaviour tuned by reasoning, not by playtesting.
- Visual compliance needs a side-by-side check on a real screen.

## Next
1. Playtest on phone and PC, tune Listener speeds/hearing, light brightness vs ref #03.
2. Fix what playtest finds (Phase F).
3. Only then start Level 02.
