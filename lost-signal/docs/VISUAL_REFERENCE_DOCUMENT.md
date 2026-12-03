# THE LOST SIGNAL — Visual Reference Document

11 photos were received (the directive says 10). Two photos (#02, #03) both depict the Lobby, so they are treated as one level with two references: #02 = exit-door composition, #03 = corridor/ceiling/lighting. Mapping is by content, not by upload order.

Files: `docs/references/ref-01.png` … `ref-11.png`.

| Ref | Level | Creature | Core identity (must not change) |
|---|---|---|---|
| 01 | 10 THE HOSPITAL | The Orderly | Long teal-green corridor, peeling paint, gurneys along walls, debris on wet linoleum, fluorescent tubes in a T-bar ceiling |
| 02 | 01 THE LOBBY | The Listener | Dark-yellow damask wallpaper, dark ceiling tiles, green EXIT sign over a door with blown-out white light behind it |
| 03 | 01 THE LOBBY | The Listener | Mustard walls, beige speckled carpet, low drop ceiling with rectangular fluorescent panels, offset doorways, endless depth |
| 04 | 02 HABITATION | The Wanderer | Huge concrete hall, rows of columns with yellow/black hazard stripes, skylight strip, ducts, wet reflective floor, haze |
| 05 | 03 POOLROOMS | The Diver | White grid tile on every surface, barrel-vault arches, shallow turquoise water, caustics, pool ladders, dark tunnel ends |
| 06 | 04 PIPE DREAMS | The Crawler | Narrow concrete tunnel, ochre/rust pipes of many diameters along both walls, caged bulbs, sand/dirt floor, warm amber light |
| 07 | 05 THE SCHOOL | The Substitute | Locker rows both sides, tiled floor, notice boards, classroom doors, cold blue-grey light, dust particles |
| 08 | 06 LAST STATION | The Conductor | Platform edge + track, white tile wall with rust and algae drips, rusty railing, fog, wet tiles, cold strip lights |
| 09 | 07 EMPTY OFFICES | The Observer | Dark open-plan office, cubicle partitions, CRT/monitors, kitchenette, columns, green-lit restroom doorway at the end |
| 10 | 08 THE HOTEL | The Host | Narrow corridor, peeling damask wallpaper, wainscot rail, patterned red-brown carpet, numbered doors (235, padlock), sparse amber tubes |
| 11 | 09 PARKING | The Driver | Teal monochrome underground garage, square columns, pipes/conduits on ceiling, painted lines, cinderblock walls, one yellow door |

---

## 01 THE LOBBY (refs #02, #03) — reference level, implemented in v0.1

**What is shown.** #03: a 2.4–2.8 m drop ceiling of mineral tiles with 2x4 fluorescent troffers, mustard painted walls, flecked beige carpet, door openings offset left/right, a corridor running to a distant orange room. #02: a room with dark ceiling tiles, ochre damask wallpaper, a dark grey door open outward, a pure white glow through the gap, a green EXIT sign.

**Keep.** Low ceiling height; repetition of identical troffers; monochrome yellow palette; carpet; doorways cut straight into walls with no trim; the EXIT door composition from #02.

**Materials.** Wallpaper: ochre base `#b8984a` with low-contrast diamond/medallion damask, strip seams, water drips (procedural, normal-mapped). Carpet: olive-beige `#8a7a4a`, dense speckle, damp patches, roughness ~0.97. Ceiling: off-white mineral tile `#cbbf95` 2x2 grid with aluminium T-bar. Door: dark grey painted steel, metalness 0.6.

**Lighting.** Many emissive troffer panels (one per ~3 cells) + a pool of 4–8 real point lights reassigned to the panels nearest the player; warm white `#fff2c4`; hemisphere fill so corners never go pure black (refs are evenly lit). A few panels flicker; dark rooms have most panels off. Exit: strong warm-white light spilling through the door only once it opens (#02).

**Mandatory objects.** Troffers, EXIT sign, the door. Optional additions (own invention, not in photos): wall outlets, baseboards, abandoned office chairs, missing ceiling tiles showing a black void, partition stubs, pillar halls, ring-shaped atrium rooms.

**3D translation.** A logical grid (1.25 m cells) drives everything: carved rooms → merged floor/ceiling/wall geometry, only visible faces emitted. Ceiling height 2.75 m.

**Risks.** Real-time lights are expensive on phones → light pool + emissive panels. Uniform yellow can look flat → normal maps, fog falloff, film grain, flicker zones.

**Compliance check.** Screenshot from player eye height at the same framing as #03 and #02; compare palette (yellow/ochre dominant, no saturated colours except EXIT green), ceiling grid visible, troffer rhythm, carpet visible, depth falloff into fog.

## 02 HABITATION (ref #04) — design only
Huge single-volume warehouse ~10–12 m high, column grid ~8 m with hazard-striped bases, ceiling of steel trusses with a central skylight strip, big ducts on the right, wet polished concrete with strong specular reflections and haze. Needs: reflections (cheap: planar reflector only on low-roughness patches, or screen-space-like env map), volumetric shafts under skylights (additive cones), fog. Not in photo / own additions: loading docks, offices on a mezzanine, forklifts.

## 03 POOLROOMS (ref #05) — design only
Everything covered with small white square tile (grout grid must align to the arches). Barrel vaults ~3 m wide, arcade openings to the left, shallow 0.3–1 m turquoise water, sunlit caustics, chrome ladders. Water: animated normal-map plane + projected caustic texture on floor/walls + depth tint; deep pools as separate darker volumes. No visible lamp in the photo — light is ambient/skylight, so the level uses bright ambient + caustics.

## 04 PIPE DREAMS (ref #06) — design only
2.5 m wide concrete tunnel, pipes 10–60 cm diameter with flanges and bends running both walls and overhead, caged bulb lights, rust diamond plate panels, dust/sand floor, warm amber light with deep black shadows. Instanced pipe kit (straight/elbow/flange/valve), steam particles, shadows from one or two key lights.

## 05 THE SCHOOL (ref #07) — design only
Corridor ~3.5 m wide with steel lockers flush both sides, classroom doors, notice boards, square ceramic floor tiles with strong specular streak, cold teal-grey fluorescent light, floating dust. Must read as a real building: classrooms, staff room, stairwell, gym.

## 06 LAST STATION (ref #08) — design only
Platform left of an open track bed, white subway tile wall with rust drips and green algae, rusty pipe railing, strip lights on the left ceiling, dense volumetric fog, wet reflective tiles. Signs, benches, service rooms are own additions.

## 07 EMPTY OFFICES (ref #09) — design only
Open-plan office, grey cubicle partitions, monitors, backpacks, papers, kitchenette with coffee machine, white columns, many troffers but most off, a green-lit restroom doorway as the focal point. Differs from the Lobby by furniture density, cold blue-grey light and darkness.

## 08 THE HOTEL (ref #10) — design only
Narrow (~1.8 m) corridor, damask wallpaper peeling in large patches, dado rail, dark wood doors with brass numbers, padlocked rooms, red-brown patterned runner carpet, few amber tube lights, very dark far end.

## 09 PARKING (ref #11) — design only
Low concrete deck (~2.6 m), square columns every bay, conduits and sprinkler pipes on the ceiling, painted lane lines, cinderblock wall with a chain-link cage, monochrome teal grade, one warm yellow-lit door as accent. Cars are own additions.

## 10 THE HOSPITAL (ref #01) — design only
Long corridor, teal-green walls with heavy peeling and stains, gurneys and wall equipment, debris and dark puddles on the floor, fluorescent tubes in a T-bar ceiling, cold desaturated grade. No gore (directive): atmosphere through architecture and sound.
