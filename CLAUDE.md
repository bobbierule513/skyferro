# Skyferro

## What it is
Futuristic 3D racing game for the browser. One track (Cityscape), time attack, 3 laps. Our game, built on an MIT-licensed open-source base (see `THIRD-PARTY-NOTICES.txt`).

## Run it
Needs a local server; there is no build step.

```
python3 -m http.server 8000 --bind 127.0.0.1
```

Run from this folder and open http://127.0.0.1:8000. Controls are in `README.md`. Menu settings can be preset in the URL: `?quality=0..3&controlType=0..2&hud=0|1&godmode=0|1`.

## Structure
- `index.html` loads every script in order with `<script>` tags. All code hangs off one global, `racer`.
- `src/main.js`: menu and startup. The running game is `window.game`.
- `src/Game.js` (renderer, composer, tuning), `Gameplay.js` (countdown, laps, checkpoints), `ShipControls.js` (input, handling, collisions), `ShipEffects.js`, `CameraChase.js`, `HUD.js`, `Audio.js`.
- `src/tracks/Cityscape.js`: asset list, materials and scene for the track.
- `src/Loader.js`, `RenderManager.js`, `Shaders.js`, `Particles.js`, `Timer.js`, `ImageData.js`, `Utils.js`: engine helpers.
- `src/controllers/`: touch and gamepad.
- `textures/` is used by LOW and MID quality, `textures.full/` by HIGH and VERY HIGH. `collision.png` and `height.png` drive the physics, so they are not just art.
- `libs/`: three.js r50dev, minified, plus trimmed post-processing.

## Watch out for
- three.js r50dev is far older than current docs and the `threejs-*` skills (r187). Check APIs against `libs/three.min.js`.
- `THIRD-PARTY-NOTICES.txt` (base code and three.js, MIT) must ship in every build, but is deliberately not shown or linked in the game. `CREDITS.md` is the full asset record; the Licenses page in `index.html` is its player-facing version, so update both. The CC BY credits must stay visible there. Remove an entry only when what it covers is gone.
- Seven core files were marked CC BY-NC (non-commercial) by the original author while the repo said MIT. Get written confirmation or rewrite them before earning money from the game. They are listed in `THIRD-PARTY-NOTICES.txt`.
- `ShipControls.falling` is never cleared, so restarting with Esc after falling off the track may leave the ship falling. Present in the original.

## Decisions
- 2026-12-14: Moved here from the `MyGames` root because it is a browser game.
- 2026-12-14: We own this version. Other developers' names removed everywhere except `CREDITS.md` and `THIRD-PARTY-NOTICES.txt`, which the licenses require.
- 2026-12-14: Namespace is `racer`, independent of the game's name, so renaming the game does not touch the code.
- 2026-12-14: CoffeeScript sources dropped; plain JavaScript is the only source.
- 2026-12-14: Removed Leap Motion and tilt input, replay mode, the unfinished ladder and share links, the original analytics and the Firefox OS packaging. None worked or was reachable from the menu, except Leap Motion.
- 2026-12-14: No analytics or keys. Add our own when we have an account for it.
- 2026-12-14: Named Skyferro; folder renamed from `HexGL`. The logo (`css/logo.png`) is separate from the ship art (`css/title.png`), both 900x560, so either can change alone.
- 2026-12-14: New ship: "Racing ship" by pedrolopezgarcia (Sketchfab, CC BY 4.0, commercial use allowed). Picked because it is an original design with no logos. Source GLB: `MyGames/assets-source/skyferro-ship/`. Its three materials are merged into one atlas, and the booster flame sits on its nozzle at (0, 1.09, -3.4).
- 2026-12-14: Git repo is this folder (branch `main`), local only, no remote yet.
- 2026-12-14: Skyferro is a Career Network product (user's company, https://careernetwork.co/). Logo on the menu, results and Licenses pages: `css/company-logo.svg` (light backgrounds) and `css/company-logo-white.svg` (dark), taken from the company site. Wording follows the site: "CareerNetwork.co. All rights reserved."

## Status
Cleaned up and checked in Chromium on 2026-12-14: all four quality levels, keyboard, simulated touch and gamepad, finish, destroyed and restart. Physics match the original exactly over 2,500 scripted frames. Not tested on a real phone or gamepad. Original backup: `MyGames/backups/HexGL-original-2026-12-14.tar.gz`.

## Next
- Settle the non-commercial question before publishing.
- Test on a real phone and gamepad.
- `css/title.png` is a render of the ship; redo it if the ship changes. The loader reads three.js JSON (format 3.1), so new models need converting.
