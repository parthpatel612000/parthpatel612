# Kill Web

An unofficial fan-made game that runs in the browser: one task force, three tabs, 25 missions. Command air defense over a whole coast from above or from inside any system you field, fly a racing drone, take a patrol ship, a submarine or a hydrofoil to sea, or fly a rocket, a tug and a rescue ship in orbit. Play it at [parth-patel.me/killweb](https://parth-patel.me/killweb/); how it works, test results and pictures are on the [project page](https://parth-patel.me/project-13.html).

## The three tabs

| Tab | Missions | What you do |
|---|---|---|
| Space | S1 Liftoff, S2 Constellation, S3 Clean Sweep, S4 Lifeline | Fly a reusable rocket, build a relay mesh, tow debris, rescue a crew |
| Sea | N1 Harbor Run, N2 Silent Strait, N3 Storm Escort, N4 Under the Ice, N5 Mayday, N6 Leviathan | Escort, hide, hunt and rescue with a ship, a submarine and a hydrofoil |
| Land, command | M1 Tripwire, M2 Static Night, M3 Corridor, M4 Eyes Forward, M5 Iron Coast, M6 Long Reach, M7 Convoy, M8 Hive, M9 Mothership | Find tracks, identify them, pair the right shooter, from above or in first person |
| Land, drones | F1 First Pack, F2 Red Line, F3 Night Shift, F4 Firebreak, F5 Runaway, F6 Inside Run | Fly a small drone from its own camera |

Everything is open from the start, at five pace levels (Patrol, Alert, Surge, Blitz, Overrun). Every tab shares one commander: level, credits, skill points, the hangar and the settings.

## First person

V (or the FPV button) looks out through any system in a command mission: a tower's mast camera, a launcher, the laser truck, a fire team, a helicopter, a jet, or an interceptor on its way. You keep command from there.

| | Keys | Touch |
|---|---|---|
| Enter, leave | V | FPV, Exit |
| Look, zoom | Drag or A D and arrow keys, wheel | Drag, pinch |
| Previous, next system | Q, E | Arrows on the bar |
| Look at the next track | Tab | Tap the track |
| Engage | R or right-click a track | Engage, or long-press a track |
| Drive or fly where you look | Hold W (S stops) | Go there |
| Ride along with a shot | G | Ride along |
| Thermal picture | T | Thermal |

V works in the sea and space missions too: the bridge, the wheelhouse, the submarine's sail, the rocket's nose and landing cameras, one of your satellites, the cockpit of the tug. On touch it is the eye button at the top.

## Controls

Command missions: right-click a hostile (long-press on touch) and the best shooter engages. Tab steps through tracks, R engages the selected one, B opens deployment, Space pauses, 1 to 4 set the speed, 0 is automatic, N skips to the next raid, M opens the map.

Drones:

| | Mouse and keys | Touch | Gamepad |
|---|---|---|---|
| Steer | Mouse or arrow keys | Left thumb | Right stick |
| Fire | Click or F | FIRE | RT or RB |
| Boost | Space | BOOST | A |
| Brake | Shift | BRAKE | LT, LB or B |
| Burst (60 Flow) | E or right click | BURST | X or Y |
| Speed, slide | W S, A D | | Left stick |

Fly close and fast: passing within 3.4 m of a surface at speed fills the Flow meter. Settings has Assist (points where you steer, holds itself up) and Acro (raw rates, thrust and gravity).

Sea:

| | Mouse and keys | Touch | Gamepad |
|---|---|---|---|
| Look and aim | Mouse | Drag on the right | Right stick |
| Speed and rudder | W S, A D | Left thumb | Left stick |
| Rise and dive (submarine) | Space, C | Left thumb | Left stick |
| Fire | Click or F | FIRE | RT |
| Dart or noisemaker | E or right click | DART, LURE | LT |
| Depth charges or ping | Q | DROP, PING | X, Y |
| Boost | Shift | BOOST | A |

Under water, speed makes noise and noise brings hunters. A ping shows everything nearby and tells them where you are.

Space: each mission shows its own controls as it goes, on keys, mouse and touch.

Everywhere you fly or sail: Tab (or the SYSTEMS button) opens the systems you can call in, X takes the one suggested on screen, Esc or P pauses.

## Systems

- Command missions field 15 systems plus the command node. The Systems list on the mission card or in the briefing picks which ones deploy; All systems is the default and the choice is saved.
- In drone and sea missions the same list sets what you can call in. Each system does something that fits the mission: a radar tower marks machines in a fight, widens the gates in a race and finds hikers over a forest fire.
- In orbit all of it can be called in, plus six space craft (Swift, Lantern, Halo, Gannet, Magpie, Halcyon) that fly only there. Up there systems act on debris, weather, glitches, fuel and air, never on a satellite or a crew.
- One hangar: 16 systems, 4 drones, 3 vessels and 6 space craft, each with two upgrades that count wherever it is used.

On phones and tablets the game plays in landscape and goes full screen on the first tap (switch it off in Settings). iPhones allow that only for a page saved to the Home Screen (Share, then Add to Home Screen).

## Legal

Unofficial fan project, made for a personal portfolio and never sold or monetized. It is not affiliated with, endorsed or sponsored by Anduril Industries, Inc. or any other company. Units carry fictional codenames or public government designations and program names (such as FQ-44A and AGM-189A), never company product names; places and people are fictional. No company logos, imagery, documents or data are used: terrain, buildings, the sea, key art, unit models, music and sound are generated by code in this project, and the mission pictures are screenshots of the game. The Vanta Combine, the Kestrel Coast and every performance value are fictional game values; the machines you meet in the drone and sea missions have nobody aboard; hangar notes describe real-world classes of systems and link to public reporting.

## Credits

- three.js 0.160 (MIT License), loaded from the jsDelivr CDN
- Barlow Semi Condensed and IBM Plex Mono (SIL Open Font License 1.1), served by Google Fonts
- Built in AI-assisted sessions with Claude (Anthropic)

## Play locally

The game uses ES modules, so it needs a web server (opening `index.html` from disk will not work):

```
python3 -m http.server 8000
```

Then open http://localhost:8000

## Deploy on GitHub Pages

1. Push this folder to a GitHub repository (files at the repository root).
2. Repository **Settings > Pages**: Source **Deploy from a branch**, branch **main**, folder **/ (root)**, Save.
3. After a minute the game is live at `https://<your-user>.github.io/<repo>/`.

Saves live in each player's browser (localStorage).

## Files

- `index.html`, `css/hands.css`: the page and its styles
- `js/app.js`, `js/menus.js`, `js/systems.js`, `js/store.js`, `js/audio.js`: title, tabs, Land tab, hangar, the Systems list, saves, sound
- `js/data.js`, `js/sim.js`, `js/world.js`, `js/mission.js`, `js/overlay.js`, `js/blueprint.js`: the command missions
- `js/fpv.js`: first person in the command missions: cameras, boxes and bearings, ride along, thermal, trees and grass
- `js/orbit.js`, `js/orbit-ui.js`, `js/orbit-art.js`, `js/craft.js`: the laser, and the hangar entries for space craft, drones and vessels
- `js/hands/`: every mission you fly or sail runs here: mission list, rewards, loop, display, systems on call
- `js/kit.js`: the engine behind the drone and sea missions: input, collision, picture, particles, sound, music
- `js/fp/`, `js/sea/`, `js/space/`: places, craft, opponents and rules for each kind of mission
- `assets/`: terrain textures, height maps and building layouts for the nine command missions, planet maps, mission pictures and icons
