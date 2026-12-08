# PLEASE REMAIN SEATED - multiplayer social layer (Cloudflare Worker)

Author: GoldeTheOlde

Everything lives in `worker.js` (server, Durable Objects and the browser client).

## Deploy

```
npm i -g wrangler
wrangler login
wrangler deploy
```

Open the worker URL in a Chromium-based browser (HTTPS is required for the microphone, which workers.dev provides).
Local test: `wrangler dev` (microphone works on http://localhost).

## Controls

| Key | Action |
|---|---|
| WASD / mouse | move / look |
| Shift / C | sprint / crouch (hold) |
| E | open or close a door, hide behind seats, leave hiding |
| T | open chat (Enter sends, Esc closes) |
| H | open/close full chat history |
| Tab (hold) | player list |
| V (rebindable) | push to talk |
| M | enable microphone / mute / unmute |
| Esc | pause (settings, mute individual players, leave) |

## What is implemented

- Lobby: create, join by code, public lobby list, private lobbies, ready system, host-only session settings, avatars + names + mic/ready status.
- Server-authoritative room (Durable Object): movement speed/collision validation with correction, doors, hiding, disconnect and host migration, door-closing softlock guard.
- Proximity voice: WebRTC mesh, spatial HRTF audio, volume falloff, distance muffling, wall muffling, louder voices (screams) carry further, push-to-talk or voice activation, device pickers, per-player mute, self mute, mic activity icon above avatars. No audio track exists until a player enables the mic.
- Optional Listener voice detection (host toggle): the server treats a player's talking flag as a sound source.
- Text chat: lobby-wide in the lobby, proximity (18 m) in game, spectators chat among themselves, server timestamps, history, rate limit with timeouts, duplicate/link/profanity filtering. Typing never moves the player.
- Avatars: procedural 3D characters (skin, hair style/colour, outfit/colour, pants, accessory), synced to everyone, visible first-person body, walk/sprint/crouch/interact/hide animations, name tags.
- Listener: server-side sound-driven behaviour system (IDLE, LISTENING, SUSPICIOUS, INVESTIGATING, SEARCHING, HUNTING, LOST_TARGET, RETURNING) with A* navigation, wall-muffled hearing, cone vision, hiding-spot discovery, difficulty scaling, standard and hardcore modes.
- Graphics: PBR materials, image-based reflections, screen-space ambient occlusion, shadow-mapped projector spotlight with volumetric beam and dust, area light from the animated screen, bloom, colour grading, film grain, chromatic aberration, vignette, 4x MSAA.
- Graphics quality (Settings): Low (no SSAO, 1x resolution, small shadows), High (default), Ultra (stronger SSAO, 4096 shadows, 2x resolution). Drop to Low if the frame rate suffers. This is a browser renderer, so it will not match a AAA console game; the SSAO and reflection passes have not been checked on screen yet.

## Setup notes and dependencies

- Three.js r160 is loaded from unpkg at runtime.
- Keep `minify = false` in `wrangler.toml`: the page reuses one of the server functions in the browser.
- If the buttons ever do nothing, a red banner at the top of the page now shows the startup error.
- Voice uses public Google STUN. Some networks need TURN for voice to connect; see the commented block in `wrangler.toml`.
- Durable Objects need the migration in `wrangler.toml` (SQLite-backed, works on the free plan).

## Not built yet (be aware)

- The short film THE LAST SCREENING and the film-to-reality transition.
- The five memory puzzles, projector room, switches, final window, the three endings.
- The full cinema layout (lobby, corridors, storage, control room); currently one auditorium with two small door rooms.
- Seed-based replay variation and the sound-based accessibility mode.
- Voice detection by the Listener trusts a client-reported talking flag (rate limited, but a modified client could lie).
- Voice is a full mesh, which is fine for 4 players.
- Profanity filter is a short word list; extend `BAD_WORDS` for your audience.
- Not tested in a real browser or on Cloudflare yet: only the server logic was smoke-tested in Node.
