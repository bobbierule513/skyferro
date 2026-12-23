# Skyferro

## What it is
Futuristic 3D racing game for the browser. Three maps: Cityscape, Nightfall and Caldera. Single-player against computer rivals, and live rooms of 2 to 6 people through a shared link. Our game, built on an MIT-licensed open-source base (see `THIRD-PARTY-NOTICES.txt`).

## Run it
Needs a local server; there is no build step.

```
python3 -m http.server 8000 --bind 127.0.0.1
```

Run from this folder and open http://127.0.0.1:8000. Controls are in `README.md`. Menu settings can be preset in the URL: `?menu=1&mode=rivals|collapse|boss|trial|daily&track=Cityscape|Nightfall|Caldera&quality=0..3&controlType=0..3&hud=0|1&godmode=0|1`.

## Structure
- `index.html` loads every script in order with `<script>` tags. All code hangs off one global, `racer`.
- `src/main.js`: menu and startup. The running game is `window.game`.
- `src/Game.js`: renderer, effects, handling values. `src/Race.js`: modes, countdown, laps, ranking, contact, knockouts, results.
- `src/ShipControls.js`: physics of one ship, used by the player and rivals alike. `Abilities.js`: shield boost, slipstream, drift boost. `Rival.js`: computer driver. `Items.js`: pickups.
- `src/TrackPath.js`: where things are along the track, as (s, lat). `tracks/CityscapePath.js` is the generated centre line: 1289 points, 25 units apart.
- `src/Vents.js`: erupting hazards, only where a map lists `features.vents`. Timed by the race clock so ghosts stay fair.
- `src/LivingTrack.js`: charge strips, falling sections, shortcut bridge (it edits the collision and height maps while open, and restores them).
- `src/Ghost.js` (best lap, share links), `Daily.js` (twists, local board), `Skins.js`, `Trail.js`.
- `src/Save.js`: one `skyferro.save` record in localStorage (Volts, ships, upgrades, missions, streaks, adaptive difficulty `ease`). `Ships.js`: the five ships, upgrade effects and `HullBuilder`, which makes four hulls and all upgrade parts in code. `Powers.js`: each ship's power. `Hangar.js`: the shop's 3D preview, with its own renderer.
- `src/Style.js` (combo), `Bounty.js` (crown, payback, `Purse`), `Missions.js`, `Emotes.js` (name tags and emojis), `Boss.js`, `Switches.js` (sabotage), `Coach.js` (first race). They listen to `Race.emit(type, r, by, extra)` through `race.listeners`.
- `src/HUD.js` draws speed, shield and big messages; `RacePanel.js` is the DOM overlay (place, pickup, meters, map). Sound effects are synthesised in `Audio.js`.
- `CameraChase.js`, `ShipEffects.js`.
- `src/tracks/`: `Track.js` is what all maps share (cameras, lights, ships, race). `Cityscape.js` loads model files; `Nightfall.js` and `Caldera.js` are made in code, using `Generated.js` (textures, sky, signs, edges) and `src/TrackBuilder.js` (road and physics maps from a list of points). `Maps.js` lists the maps in the menu.
- To add a map: copy `Nightfall.js`, change `points`, `pads`, `features` and the look, add it to `Maps.js` and `index.html`. Bends wider than 180 units, strands 250+ apart.
- `src/Loader.js`, `RenderManager.js`, `Shaders.js`, `Particles.js`, `ImageData.js`, `Utils.js`: engine helpers.
- `src/Net.js`: rooms over Trystero (`libs/trystero-nostr-0.27.0.min.js`, players meet through many public Nostr relays at once): host is the room maker, star layout, lobby list, pings, cleaning of all incoming data. `src/Link.js`: one race in a room: 20 Hz reports, remote ships as puppets moved along the track, events, attacks routed to the target's owner, bots taken over when someone leaves, host decides the end. `Race.mine(r)` says whether this browser flies a ship; `Race.attack()` is the only way to hurt another ship.
- `src/controllers/`: touch (◀ ▶ pad or tilt) and gamepad.
- `textures/` is used by LOW and MID quality, `textures.full/` by HIGH and VERY HIGH. `collision.png` and `height.png` drive the physics, so they are not just art.
- `libs/`: three.js r50dev, minified, plus trimmed post-processing.

## Watch out for
- three.js r50dev is far older than current docs and the `threejs-*` skills (r187). Check APIs against `libs/three.min.js`.
- `THIRD-PARTY-NOTICES.txt` (base code and three.js, MIT) must ship in every build, but is deliberately not shown or linked in the game. `CREDITS.md` is the full asset record; the Licenses page in `index.html` is its player-facing version, so update both. The CC BY credits must stay visible there. Remove an entry only when what it covers is gone.
- Seven core files were marked (one, `Gameplay.js`, is now replaced) CC BY-NC (non-commercial) by the original author while the repo said MIT. Get written confirmation or rewrite them before earning money from the game. They are listed in `THIRD-PARTY-NOTICES.txt`.

## Decisions
- 2026-12-14: Moved here from the `MyGames` root because it is a browser game.
- 2026-12-14: We own this version. Other developers' names removed everywhere except `CREDITS.md` and `THIRD-PARTY-NOTICES.txt`, which the licenses require.
- 2026-12-14: Namespace is `racer`, independent of the game's name, so renaming the game does not touch the code.
- 2026-12-14: CoffeeScript sources dropped; plain JavaScript is the only source.
- 2026-12-14: Removed Leap Motion and tilt input, replay mode, the unfinished ladder and share links, the original analytics and the Firefox OS packaging. None worked or was reachable from the menu, except Leap Motion.
- 2026-12-14: No analytics or keys. Add our own when we have an account for it.
- 2026-12-14: Named Skyferro; folder renamed from `HexGL`. The logo (`css/logo.png`) is separate from the ship art (`css/title.png`), both 900x560, so either can change alone.
- 2026-12-14: New ship: "Racing ship" by pedrolopezgarcia (Sketchfab, CC BY 4.0, commercial use allowed). Picked because it is an original design with no logos. Source GLB: `MyGames/assets-source/skyferro-ship/`. Its three materials are merged into one atlas, and the booster flame sits on its nozzle at (0, 1.09, -3.4).
- 2026-12-23: Public repo github.com/bobbierule513/skyferro (user's choice, for free hosting). Live on GitHub Pages at https://bobbierule513.github.io/skyferro/, rebuilt on every push to `main`. `.nojekyll` serves files as they are. Vercel is blocked for Claude by project settings. 2026-12-23: the user is moving hosting to Vercel themselves (import the repo, Framework Other, no build, output `.`); GitHub Pages can be turned off once that works.
- 2026-12-14: Skyferro is a Career Network product (user's company, https://careernetwork.co/). Logo on the menu, results and Licenses pages: `css/company-logo.svg` (light backgrounds) and `css/company-logo-white.svg` (dark), taken from the company site. Wording follows the site: "CareerNetwork.co. All rights reserved."
- 2026-12-15: Gameplay additions, all single-player: rivals, Sky Collapse, ghosts, daily twist, pickups, skins. No online parts yet; the user wants those later. Nothing that costs money was added.
- 2026-12-15: A wreck costs about 3 seconds, except in Sky Collapse where it eliminates. Wall damage is charged at intervals, not every frame. Simulated drivers were dying in most races before this.
- 2026-12-15: Rivals ease off when far ahead of the player and push when behind (`Rival.pace`). Their skill is `Race.SKILLS`.
- 2026-12-15: The race clock adds up frame times instead of using the system clock, so races can be simulated without a browser.
- 2026-12-18: Second map, Nightfall: neon city, about 50 s a lap against 65 for Cityscape. Fully generated, so it adds no downloads and no third-party credits. Ghosts are kept per map and links carry the map name; the Daily alternates maps by day.
- 2026-12-18: Shadows are off in Nightfall (`light.shadows`): they made blocky patterns on its flat road.
- 2026-12-18: Third map, Caldera: a double spiral up and down a volcano, about 55 s a lap, with lava vents as its own hazard. Also fully generated.
- 2026-12-21: Built for CrazyGames: ships with powers, Volts and upgrades, style combo, bounty, payback, pickup fusion, sabotage, boss, missions, chest, streaks, emojis, slow motion, and a first visit that goes straight into a race. Rivals is 2 laps, was 3.
- 2026-12-21: Ghost Trial and Daily use standard ships, so upgrades can't buy a record. Everywhere else rivals are upgraded about as far as the player.
- 2026-12-21: Difficulty adapts (`Save.adapt`): a simulated average driver came last almost every race before it, and finishes anywhere from 1st to 6th with it.
- 2026-12-21: Emojis only, no typed chat: free text would need moderation. Only bots answer until there is multiplayer.
- 2026-12-21: E is now the ship power and Q fuses; they were spare air brake keys.
- 2026-12-21: On localhost the game runs in demo mode (`Save.demo`): endless Volts, ships reset on refresh, no training race, separate record. `?demo=0` plays it normally. Off by itself on any other address.
- 2026-12-22: Multiplayer is peer to peer so the site stays static with no server or cost. 2026-12-23: PeerJS's single free broker (0.peerjs.com) refused browser connections from our network, so meeting moved to Trystero over many Nostr relays at once. Bump `Net.PREFIX` when the room protocol changes. Each browser flies its own ship and judges hits on it; the host flies bots and the boss, calls knockouts and the end. Standard ship stats in rooms. Room link `#room=<6 letters>`. No TURN server yet (STUN only): a few strict networks will fail; a paid TURN can go in `Net.connect` as `turnConfig`.
- 2026-12-23: Bots only when the host is alone in the room; with 2+ people it's people only. A player who leaves mid race disappears ("Left"), no bot replaces them. If the host leaves, the longest-waiting player becomes host (`Net.promote`, same on every screen) and takes over the bots, boss, knockouts and the end; the room link keeps working.
- 2026-12-23: Phone controls redone after the user called the old ones bad (invisible drag stick, 60 px to full lock, six small text buttons). Now: big ◀ ▶ pad (slide between them, eases in over ~0.15 s), one Drift button that drifts the way you steer, Boost, and Power/Item/Fuse above. Controls setting gains Tilt (index 3, remembered): the phone turns like a wheel, measured from gravity so it works upright, tilted back or flat; 2° dead zone, full lock at 15°; iPhones are asked for the sensor on a tap; the arrows stay until the sensor answers. Older removed tilt code is not related.
- 2026-12-22: Games are torn down in the page (`Game.dispose`, listeners on an AbortController, `EffectComposer.fresh`) so the room connection survives between races.

## Status
2026-12-21: The CrazyGames features are UNCOMMITTED until the user has tested them. Checked in headless Chromium: first visit, hangar, all five powers, boss, fusion, sabotage, payouts, damaged saves, races in every mode, layouts from 390x844 to 1366x768, 60 fps at 1280x720. Not tested by hand, nor on Safari, Firefox, a phone or a gamepad. 2026-12-22: Multiplayer built, also UNCOMMITTED; checked with 2 to 3 headless browsers through the real PeerJS service: lobby, all three modes, attacks, swap, mines, emojis, leaving, host leaving, back to the room and race again, 0 errors. Committed and live on GitHub Pages 2026-12-23. Tested live with 3 separate visible Chrome profiles (real GPU, 61 fps each): lobby sync, Rivals, Sky Collapse, Boss, emojis, leaving, rejoining mid race, host leaving, distinct colours, 0 errors. First map download can take ~50 s, so the host waits up to 90 s for everyone. Not yet tried by real people on separate networks. New phone controls checked only in emulated phones (simulated sensor), not on a real phone. Original backup: `MyGames/backups/HexGL-original-2026-12-14.tar.gz`.

## Next
- Tune with the user's feedback: prices, power strength, boss health (`Boss.reset`).
- Before CrazyGames: add their SDK (saves, ads, gameplay events), and drop the link on the company logo in that build, since they don't allow cross-promotion.
- Rewrite or clear the files marked non-commercial (`THIRD-PARTY-NOTICES.txt`) before earning money.
- New title art and store covers showing the ships and the boss.
- Faster first load (~50 s for a room's first race with an empty cache). Live test of rooms with real players; watch for connection failures on strict networks (would need a TURN service).
- Later: online leaderboard. Needs a server, so ask before anything that costs money.
- `css/title.png` is a render of the ship; redo it if the ship changes. Ship files are three.js JSON (format 3.1), so new models need converting.
