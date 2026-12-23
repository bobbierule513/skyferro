# Skyferro

Futuristic 3D racing game for the browser.

## Run it

```
python3 -m http.server 8000 --bind 127.0.0.1
```

Run from this folder and open http://127.0.0.1:8000. There is no build step.

## Modes

- **Rivals**: 2 laps against 5 computer rivals. On the final lap the track breaks up and a shortcut opens.
- **Sky Collapse**: last place is knocked out every 30 seconds.
- **Boss**: everyone against the Leviathan, two minutes to bring it down.
- **Ghost Trial**: race your best lap, or a friend's from a link. Standard ships.
- **Daily**: one twist a day, with a board of your best times (kept in this browser). Standard ships.

A first visit skips the menu and starts a one-lap race that teaches the controls.

## Race friends
"Play with friends" on the menu makes a room and gives a link like `https://<site>/#room=abc123`. Anyone with the link joins: 2 to 6 people, and bots fill the empty places if the host wants. The host picks the mode (Rivals, Sky Collapse, Boss) and map and starts the race; after each race everyone goes back to the room. Everyone flies a standard ship of their choice with its power, so upgrades don't count.

There is no game server. Browsers connect to each other directly (WebRTC), introduced through several free public relays at once (Trystero over Nostr), so any static host works, Vercel included. Limits: a few strict networks (some offices, schools, VPNs) block these connections; players' IP addresses are visible to each other; the host should keep the tab open and in front, and if the host leaves the room closes. A player who leaves mid race is replaced by a bot.

Deploy to Vercel: push this folder to a GitHub repo and import it in Vercel with the "Other" framework preset, no build command and output folder `.`; or run `vercel` in this folder. `.vercelignore` keeps notes out of the site.

## Maps

- **Cityscape**: the original sky track, about 65 seconds a lap.
- **Nightfall**: a neon city at night, faster, with a keyhole loop the bridge jumps across.
- **Caldera**: up a volcano, through the crater and back down, dodging lava vents.

## Controls

| | Keyboard | Gamepad | Touch |
|---|---|---|---|
| Fly | Up | A / Cross | Automatic |
| Steer | Left, Right | Left stick | ◀ ▶ buttons, or tilt the phone (Controls: Tilt) |
| Air brakes, drift | A, D | L2, R2 | Drift (drifts the way you steer) |
| Boost (uses shield) | Space | B / Circle | Boost |
| Ship power | E | Y / Triangle | Power |
| Use pickup | W | X / Square | Item |
| Fuse two pickups | Q | LB / L1 | Fuse |
| Emojis | 1 to 6 | | Smiley button |
| Restart | Esc | Select | Restart |

Asset credits: `CREDITS.md`. Code licenses: `THIRD-PARTY-NOTICES.txt`.

Skyferro is a Career Network product. © 2026 CareerNetwork.co. All rights reserved, except for the third-party work listed in the files above. https://careernetwork.co/
