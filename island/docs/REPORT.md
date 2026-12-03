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
