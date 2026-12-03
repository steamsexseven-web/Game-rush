# Reference analysis (11 images)

| # | Reference | Visual traits | In-game result |
|---|---|---|---|
| 1 | FC3-style island from the sea | turquoise shallows, rocky shore, dense canopy, distant mountain, big cumulus | depth-shaded sea, `Terrain` north mountains, cloud sprites, `lm_tower` radio towers |
| 2 | jungle gorge, river, waterfall, lily pads | teal water, steep rock walls, palms | carved river ribbon with slope-driven white water at Two Rainbows Falls (`Water.makeRiver`) |
| 3 | coastal shanty village with a dock | tin roofs, weathered planks, rusty car | `Landmarks.village`: 7 shacks, a stilt house, dock, rusty car, barrels |
| 4 | palisade camp, thatched cone huts, timber tower | warm thatch, vertical stakes | `hut`, `wall_wood`, `tower`, `banner` models (`building/Models.ts`) |
| 5 | night raider camp, painted warriors, skull totem | red/white body paint, bamboo palisade, brazier | Crimson Masks raider models, camp ring palisade, skull totem with fire |
| 6 | warthogs, flintlock in first person | first-person weapon, animal herds | boars with tusks, `musket` viewmodel, herd migration event |
| 7 | jungle undergrowth, bow, boar | ferns, bromeliads, palms, dappled light | fern/flower/broadleaf instanced cards, bamboo bow viewmodel |
| 8 | tapir in a clearing, spear | grass clearings, bright greens | tapir AI, spear viewmodel, grass cards |
| 9 | timber tower, spiked fences | sharpened stakes, plank box tower | `stakes`, `barricade`, `wall_rein`, `tower` |
| 10 | beach fortress, pagoda roofs, platforms over water | stilt platforms, walkways | `platform`, `bridge`, `stairs`, walkable surfaces |
| 11 | camp with campfire tripod, log hut, wheelbarrow | campfire with pot, log cabin | `campfire` tripod with pot, `workshop`, `rack` |

**Adapted:** photoreal PBR scans were replaced by procedural canvas textures plus vertex-coloured biomes, which keeps the build small and loading fast without downloads.
