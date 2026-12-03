# Build report (v0.1)

## Verified
- Production build: `tsc` strict typecheck and Vite build pass.
- Unit tests: 6 vitest tests pass (inventory, config integrity, crafting queue, island geography, save migration).
- Real headless Chromium (software WebGL):
  - The world generates in about 2 s.
  - Main menu works; NEW GAME starts.
  - HUD, quests, safe-period timer and minimap render.
  - E-interaction with the start loot works.
  - Hand chopping yields wood.
  - The water shader compile error was found and fixed.

## Not verified
- Headless software rendering crashes after about 10–15 s of gameplay, so the following were not run end-to-end in a browser:
  - save → reload → continue
  - the raid scenario
  - the visual tour of every zone
- Not tested on a phone or a real GPU, and audio was not listened to.
- Emoji icons render as squares in the headless browser only.

## Known gaps
- No Rapier physics and no GLTF assets.
- Balance is first-pass.

## v0.2 update
- Simulation harness (`tests/sim/run_sim.sh tests/sim/sc_raid.js`) steps game logic without rendering. The headless GPU runs at about 4 real FPS, which is why earlier real-time browser runs looked broken.
- **Verified with the harness:**
  - Raid: 5 raiders path to the outpost, turrets kill 4, morale breaks, the survivor retreats and the raid ends.
  - Save → reset → continue restores inventory, structures, storage contents, tech, quests, felled trees, time of day and territory.
- **Fixed:**
  - Projectile tunneling: fast arrows and bullets skipped past targets between frames; hits now use a segment test.
  - Turrets lost their aim when switching between nearby enemies; they now keep a target lock and lead moving targets.
  - The simulation time step was capped at 0.05 s, which slowed the game below real time on weak devices; the cap is now 0.1 s.
  - The FPS meter now shows the real frame rate.
- **Added:**
  - Dynamic resolution scaling.
  - GPU particles: wood chips, stone dust, sparks, blood, splashes, leaves, catapult impact dust, musket smoke, smoke and embers from campfires, furnaces, torches, burning buildings and landmark fires.
  - Hit marker, enemy health bars, red threat arrows around the crosshair, and a damage-direction arc.
