# Production decisions

## D1 — Reference level: 01 THE LOBBY
Chosen because it stresses the most foundation systems at once:
- Room-based procedural generation (many room archetypes, corridors, loops) — the core generator every grid-based level reuses (School, Offices, Hotel, Hospital, Parking).
- Lighting at scale: hundreds of fixtures, flicker, blackout events → forced the light-pool architecture.
- Sound-driven AI (The Listener) exercises perception, memory, occlusion and navigation — the hardest AI to get right; sight-based creatures are a subset.
- Two references (#02, #03) including the exit-door composition itself.
Not chosen because it is "easy": open-volume levels (Habitation, Poolrooms) were deferred because they need water/reflection tech that only two levels use.

## D2 — No Rapier in v0.1
The world is a grid of axis-aligned cells. Circle-vs-cell collision with sub-stepping and axis sliding is exact, deterministic, ~0.1 ms, and ~0 KB. Rapier (WASM, ~1.5 MB) adds value when levels get stairs, ramps and dynamic props (Parking ramps, School stairs). It will be introduced behind the same `Collider` interface then.

## D3 — Procedural textures and audio instead of downloaded assets
Poly Haven / ambientCG are CC0 and will be used for later levels, but the Lobby's look is pattern-driven (wallpaper, carpet, ceiling grid) and procedural canvas textures + derived normal maps match the references, cost 0 bytes of download and have no license risk. All sound is synthesized with Web Audio (HRTF panners).

## D4 — Procedural creature rig
The Listener is built from primitives in a joint hierarchy and animated procedurally (gait from distance travelled, inertia, head tracking). Rationale: Mixamo/AccuRIG target humanoids; the Listener is deliberately non-human. A sculpted glTF can replace the meshes later without touching AI.

## D5 — Temporary test scene
Per Addendum 1 §3.4, a short "THRESHOLD" corridor exists only to prove the transition loop (door → seal → unload → new level). It will leave the pool when Level 02 exists.
