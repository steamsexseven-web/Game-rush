# ISLAND FRONTIER

A 3D survival, crafting, base-building and base-defense game for the browser (Three.js + TypeScript + Vite). The UI is in Russian.

Run: `npm i && npm run dev`. Build: `npm run build`. Unit tests: `npm test`. Browser scenario: `./run_e2e.sh A|B|C [low|medium]`.

## Core loop
Explore → gather → craft tools → found an outpost (Banner) → build walls, towers, traps and turrets → research tech with Explorer Notes → survive telegraphed raids → repair → expand (outpost levels 1–4).

## Systems (all real, none are stubs)
- **World:** ~1.1 km² procedural island (fixed seed) with 10 zones: south beach, central jungle, north cliffs, east river with a waterfall, west temple ruins, inner plains, caves, an abandoned village, the raider camp and a hidden cove. 13 landmarks, 3 radio towers that reveal the map, loot caches.
- **Visuals:** turquoise depth-shaded water with foam and caustics, a flowing river and waterfall, Preetham sky, day/night cycle, moon and stars, clouds. Weather: rain, storm, mist and wet surfaces. Wind animates the vegetation. Shadows follow the player.
- **Vegetation:** chunked instanced vegetation with distance LOD. Felling animations and capped regrowth.
- **Survival:** health, stamina, hunger and thirst; swimming and wading; fall damage. Death drops a loot bag and you respawn at your bed.
- **Inventory:** weight limit, hotbar, gear (bags, armor, sandals), durability.
- **Crafting:** 29 recipes across hand, workbench I/II, workshop I/II, smelter and campfire/drying rack. Stations have production queues and fuel, and power speeds them up.
- **Building:** 37 structure types. Ghost preview, grid and edge snapping, rotation, validation, construction progress, upgrades (wood → reinforced → stone), repair, demolish with refund, walkable platforms, stairs and towers, gates, storage, power grid (generator, lamps, powder turret), planters, water collector, trophy rack.
- **AI:**
  - Animals (boar, tapir, crab) wander, graze and flee.
  - Predators (jaguar, crocodile) stalk, chase, lose track and search, and are scared of fire at night.
  - Bird flocks scatter on noise; fish school.
  - Crimson Mask raiders come in 6 types and use sight cones scaled by light, crouch, rain and mist, plus hearing and a last-known-position search. Raids use grid A* pathing with breakable-wall costs, and raiders torch, loot, lose morale and retreat.
- **Defense:** ballista I/II, powder turret, catapult with splash damage, spike pit, snare, fire pit, stakes, barricade, alarm bell.
- **Director:** 10-minute safe period, then an atmosphere shift, then events chosen by time of day, outpost level, history and difficulty. Raids are always telegraphed by scout reports, drums, signal fires and the bell.
- **Progression:** quest chain of 20 main and 7 side quests, an 11-node tech tree, specializations (Industry, Explorer, Warden), explorer journal, trophies.
- **Saving:** IndexedDB with versioned migration, autosave every 2 minutes, manual save (F5 or the pause menu).
- **Settings:** quality profiles Low/Medium/High/Ultra, difficulty, volume, sensitivity, FOV, invert Y, touch button size and opacity.
- **Mobile:** joystick, look pad and action buttons.

## Controls
WASD move, Shift run, Ctrl crouch, Space jump, LMB attack/gather/shoot (hold to draw a bow), E interact, F eat the selected item, B build (R rotate, G snap, RMB cancel), C craft, Tab inventory, M map, J journal, T tech, Q quests, 1–8 hotbar, Esc pause.

## Tools (honest)
- **Rapier.js:** not used. Custom heightfield, circle/OBB collision and a spatial hash are enough for this design and cheaper.
- **External assets:** none. All models, textures and sounds are generated procedurally. There is no Blender, Mixamo, Sketchfab or Freesound content.
