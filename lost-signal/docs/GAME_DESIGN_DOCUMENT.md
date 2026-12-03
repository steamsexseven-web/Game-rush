# Game Design Document (v0.1)

**Pitch.** First-person liminal survival horror. Each level is a place that should not exist. Find the exit door; opening it is loud; the level's creature hears it and comes. Cross the threshold before it reaches you. The door seals behind you; a different random level begins. Death ends the run.

## Loop
PLAY → random level (never the same twice in a row) → explore → find EXIT → open (event) → creature reacts → cross threshold → door closes and seals → old level unloaded → next level. Inventory resets every level. Death → main menu, persistent stats kept.

## Player
Walk 2.6 m/s, run 4.7 m/s (stamina 6 s, regen), crouch 1.3 m/s. Noise: crouch 0.08, walk 0.32, run 0.85. HUD shows a 4-bar noise meter and stamina.

## Items (Lobby)
- Almond Water (max 2): full stamina.
- Empty Bottle (max 3): throw; shatters with loudness 0.95 — the main tool to pull The Listener away from the exit before opening it. One is always placed in the spawn room so players learn it.
- Signal Fragment (secret alcove off a one-cell squeeze): lore line, counts as a secret.

## Exit
Placed on a flat wall of a far room (≥60% of max path distance, ≥28 cells), never in the same place twice (validated: >30 distinct positions in 40 seeds). Door state machine: CLOSED → OPENING (2.4 s, stuck-then-give) → OPEN → PLAYER_TRANSITION → CLOSING → SEALED.

## Atmosphere director
Every 25–60 s: distant knocks (which the creature may also investigate) or a whole room's lights dying for 6–14 s. Fluorescent flicker clusters. No jump-scare spam: the only scare is the creature itself.

## Persistent stats (versioned localStorage)
Runs, levels cleared, deaths, longest run, best streak, total survival time, fastest exit, secrets found, unique levels visited.

## Settings
Sensitivity, FOV, volume, quality (low/medium/high), head-bob toggle, invert Y, FPS counter.

## Mobile
Left-thumb floating joystick, right-thumb look drag, buttons USE / THROW / DRINK / RUN (toggle) / CROUCH (toggle) / pause. Low quality default on touch devices (no post-processing, 4 lights, 256 px textures, dynamic resolution).
