# PLEASE REMAIN SEATED (Cloudflare Worker)

Author: GoldeTheOlde

Everything lives in `worker.js` (server, Durable Objects, shared world data and the browser client).
A push to `main` redeploys the site if the Cloudflare project is connected to this repo.

## The game

1-4 player co-op memory horror. You arrive at a normal, bright cinema. The first minute is calm: walk around the lobby, take your seat. Then the short film THE LAST SCREENING plays (about 4.5 minutes). It is rendered live from the real building and it is the manual for everything that follows. When the film ends the cinema transforms: lights fail, the building rots, the doors unlock, and The Listener starts moving.

- Phases: lobby, pre-show (clean cinema), film, transformation, game, ending, results.
- 12 rooms: auditorium, entrance lobby, right room (the false way out), left corridor, storage, maintenance corridor, projector room, hidden projector room, control room, service corridor, wrong room, escape room.
- Puzzles: exit-sign flicker pattern, symbol switch order (control room), final door window shape plus lever, hidden clue chain (poster number, clock time, door-frame symbol, carved armrest) that opens the hidden projector room.
- Endings: A Escape (the warm room), B Wrong Screening (the wrong room), C Extra Scene (play the reel in the hidden room).
- The Listener: server-side, sound-driven (footsteps, doors, thrown cans, switches, alarms, optional voice), A* through the whole building including doors, heat-map patrol, hiding-spot freeze, aggression after the warning note.
- Difficulty: normal / hard / nightmare. Modes: standard / hardcore.
- Seeded variation: the host can type a layout seed (blank = random). Where the clues appear, which door has which sign, and the switch/window arrangement change between seeds. The film content never changes.
- The film can be replayed from the home screen after your first run.

## Cameras and characters

First person, third person and second person (camera in front of you) - press V or choose it in Settings. The lobby has a rotating character preview for customisation; your body is visible in third/second person and others see you everywhere.

## Controls

| Key | Action |
|---|---|
| WASD / mouse | move / look |
| Shift / C | run (loud) / crouch (quiet) |
| E | interact: doors, switches, clues, hide |
| F | flashlight |
| G | throw a can (distraction, 3 per run) |
| V | change camera view |
| T / H / Tab | chat / chat history / player list |
| B | push to talk (rebindable in Settings) |
| M | microphone on / mute |
| Esc | pause |

Touch: on the home screen press CONTROLS to switch to touch. Joystick (left), drag the right side to look, buttons for E, flashlight, throw, crouch, view, chat, push-to-talk and pause. Touch is turned on automatically on phones.

## Accessibility

Subtitles (size, background), sound captions (doors, footsteps with direction, alarms), reduced flashing lights, camera shake and head bob toggles, colour modes (protanopia, deuteranopia, tritanopia, monochrome), speech announcements are also written as subtitles.

## Deploy

```
npm i -g wrangler
wrangler login
wrangler deploy
```

Open the worker URL in a Chromium-based browser (HTTPS is required for the microphone, workers.dev provides it).

## Notes

- Three.js r160 is loaded from unpkg at runtime.
- Keep `minify = false` in `wrangler.toml`: the page reuses one of the server functions in the browser.
- If the buttons ever do nothing, a red banner at the top of the page shows the startup error.
- Voice uses public Google STUN. Some networks need TURN; see the commented block in `wrangler.toml`.
- Durable Objects need the migration in `wrangler.toml` (SQLite-backed, works on the free plan).

## Honest status

The server logic (phases, puzzles, endings, Listener, door pathing) and the client code paths are covered by automated tests. The actual 3D rendering, film camerawork, lighting balance, performance on your GPU, real voice chat, mobile feel and speech announcements could not be viewed in the build environment, so expect to tune visuals after seeing them. If something looks wrong, tell the author what and where.

## Character creator and the Listener

- The lobby has a tabbed character creator (Presets, Body, Face, Eyes, Hair, Makeup, Skin, Clothes, Extras) with sliders, colours, 24 hairstyles, beards, makeup, scars, tattoos, clothing layers and accessories, three save slots, and a preview that zooms to the face on face tabs.
- The Listener is a rigged creature served from `/entity.bin` and animated procedurally (stalk, hunt, listen, claws, jaw). The older procedural model is the fallback.
- Ambient occlusion is only enabled on the ultra graphics setting. A sanitising pass removes NaN pixels before bloom so no black squares appear.

## Testgrounds mode

The host can pick Testgrounds under Mode in the lobby. Pressing Start skips the pre-show, the film and the transformation and drops everyone straight into the horror cinema with the Listener active.

## Being caught

- The victim gets a full-screen jump scare: the Listener's face lunges into the camera, shrieks, bites down and the screen goes black.
- The Listener then feasts on the body for about 30 seconds, and the body gets progressively gorier while everyone else gets time to move. Anyone who comes within about 6 metres, or yells loudly, makes it abandon the meal and hunt them.
- Mic level above the Yell setting (Settings, audio) counts as a loud noise for alive players and attracts the Listener. Dead and alive players can still talk to each other in voice chat.

## Spectating and touch controls

- After you are caught you become a ghost. Click cycles through living players; F toggles free-fly (WASD along your view, Space up, C down, Shift fast, no collision, through walls). Living players never see spectators. Other dead players appear to you as translucent blue ghosts, and the server only sends ghost positions to dead players. Voice chat still works.
- Touch: CHAT button (or tap the chat text) opens chat. The MIC button expands a panel with HOLD (hold to talk), OPEN (latch the mic on) and MUTE. A FREE button appears while spectating.
