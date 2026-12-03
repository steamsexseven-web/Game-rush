# Enemy Design — THE LISTENER (Level 01)

**Look.** 2.5 m, emaciated, stooped torso with a visible vertebra ridge, eyeless elongated skull, two large translucent membrane "ear fans" that flare when it listens, arms reaching almost to the floor with three long fingers, digitigrade legs. Jaundiced skin matching the Lobby palette so it reads as part of the place.

**Movement.** Procedural gait driven by distance travelled (no sliding), hip bob and sway, inertia (slow to accelerate, fast to stop), turn-rate limit (it pivots its body). Hunting pose: torso drops, arms come forward. Listening pose: freezes, head cocks toward the sound, fingers twitch, ears flare.

**Perception.** Hearing = loudness × 16 / distance × 0.45^(walls between). Sight: 3.2 m, 120° cone, only if the player is in light or within 1.8 m. It never gets the player's true position, only remembered stimuli.

**Memory.** Up to 6 stimuli, merged when close, half-life 8 s, last-known player position with timestamp.

**States.** IDLE → PATROL → LISTEN (1.4 s freeze, clicking) → INVESTIGATE (strongest memory) → SEARCH (3 points nearby with listening pauses) → RETURN; CHASE when a strong player sound or sight is confirmed (speed ramps 2.8 → 4.35 m/s, player run is 4.7 but stamina-limited); loses the player after 4.5 s without new evidence. EXIT_RUSH on `door:opened`: heads to the room-side of the exit, ramping to 3.7 m/s, switches to the player if it hears them nearby.

**Unique mechanic.** Sound is both the threat and the weapon: crouching is nearly silent, and a thrown bottle is louder than footsteps, so the player can lure it away before opening the exit.

**Audio signature.** Spatial wet breathing (filtered noise, rate rises when hunting, muffled through walls), dry clicks when it listens, a two-voice rising shriek on chase.

**Fairness.** 14 s grace at level start, spawn ≥18 path cells away, kill radius 0.85 m.

The other nine creatures (Wanderer, Diver, Crawler, Substitute, Conductor, Observer, Host, Driver, Orderly) will get their own sections when their levels enter production.
