# Technical Architecture

## Stack (researched choice)
| Need | Choice | Why / alternatives |
|---|---|---|
| Language/build | TypeScript 5.6 + Vite 5 | Fast HMR, static output for GitHub Pages |
| Rendering | Three.js r170, WebGL2 | Mature, mobile-capable; Babylon.js heavier; PlayCanvas editor-centric |
| Physics | Custom grid collider (v0.1) → Rapier later | See PRODUCTION_DECISIONS D2 |
| Audio | Web Audio API (HRTF PannerNode) | Native spatialization, no library needed (Howler adds little for procedural sound) |
| Post | three/examples EffectComposer: grade (grain, vignette, fringe) | Bloom/SSAO rejected for v0.1: cost on phones vs. gain in a uniformly lit level |
| Tests | Vitest (logic), Playwright + SwiftShader (smoke) | |
| Assets (future) | Poly Haven / ambientCG (CC0), glTF-Transform + meshopt + KTX2 | Only when real models arrive |

## Modules
```
src/core        Game (loop + run lifecycle), EventBus (typed), Random (seeded), GameConfig
src/world       Layout (grid model + BFS), LevelValidator, DoorSystem (state machine), Items
src/levels      LevelRegistry; lobby/ LobbyGenerator + LobbyBuilder; threshold/ (test scene)
src/player      PlayerInput (kb/mouse/touch), Player (movement, collision, bob, noise)
src/enemies     EnemyPerception, EnemyMemory, EnemyNavigation (A*), Listener (decision), ListenerModel (rig + anim)
src/visuals     TextureFactory, LightingManager (light pool), PostProcessing
src/audio       AudioManager
src/inventory   Inventory
src/systems     SaveManager (versioned), RunManager (non-repeating random)
src/ui          UI (DOM overlay), style.css
```
Data flow: Layout (grid) is the single source of truth → geometry, collision, navigation, item/light placement all derive from it. Cross-system reactions go through EventBus: `door:opened` → creature EXIT_RUSH + audio; `transition:begin` → Game transition; `sound` → creature hearing + audio.

## Generation pipeline
seeded RNG → place archetype rooms via corridors (overlap checks with margins) → punch loop doorways → secret alcove → spawn → exit candidate scan (flat wall, 3x4 solid behind, far) → fixtures → items → enemy spawn (far from player, ~16 cells from exit) → patrol points → **validator** (connectivity, exit distance ≥28, enemy distance ≥16, sealed border, items reachable, door facing floor). Invalid → retry with derived seed. 500/500 seeds valid on first attempt in tests.

## Performance
Merged static geometry (5 draw calls for the shell), instanced light panels and outlets, constant light count (no shader recompiles), `renderer.compile` before first frame, dynamic resolution (drops 10% steps below 38 fps), dt clamp 50 ms, full disposal of geometries/materials/textures on level unload.

## Multiplayer readiness
Deterministic seeded generation (a seed is enough to sync a level), all gameplay reactions via events (serialisable), creature decisions isolated from rendering (can run on a host), player state is plain data (pos/yaw/pitch/mode). Not implemented now, per directive.

## Risks
| Risk | Mitigation |
|---|---|
| Phone GPU fill-rate | low preset, light pool 4, no post, DPR cap, dynamic res |
| Unfair creature | grace period 14 s, spawn distance validation, weak sight, sound occlusion by walls |
| Generator dead-ends / unreachable exit | validator + retry, 500-seed test |
| Double transition / return to old level | door state machine guard + Game mode guard; SEALED door is solid |
| iOS audio unlock | AudioContext created on the PLAY tap |
