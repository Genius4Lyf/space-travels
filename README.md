# Downrange

A cinematic 3D space flight game for phones and computers, built with three.js. Launch through the weather, cross deep space, land by hand, then walk on the Moon, Mars, Europa or Titan.

## Run it on your computer

The game itself needs no build step. Accounts and leaderboards need a Postgres database.

```sh
npm install
DATABASE_URL=postgres://localhost/downrange npm run dev
```

Without `DATABASE_URL` the game still runs, as a guest. `npm test` checks the whole API; it wipes the database it is given, so it only accepts a local one.

## Accounts, saves and leaderboards

- Players sign in with an email and a password. Guests can play everything, and their progress moves into the account when they join.
- Progress follows the player to every device. Finished missions go on the daily and all-time leaderboards under the pilot name only.
- Passwords and secret answers are stored as salted scrypt hashes, so nobody can read them, not even the owner.
- A forgotten password is reset with the secret question. If a player cannot answer it, the owner opens `/admin.html`, enters the owner key and the player's email, and sends them the one-time code it gives.

| Setting in Vercel | What it is for |
| --- | --- |
| `DATABASE_URL` | Added for you when a Neon Postgres database is connected to the project. Tables create themselves. |
| `ADMIN_KEY` | A long secret of your own, at least 12 characters. It unlocks `/admin.html`. |

Scores are checked with a flight ticket, a minimum flight time and score limits. The game runs in the player's browser, so a skilled cheat could still fake a score.

## Flags and the landing photo

The game suggests a flag from the visitor's country (`api/where.js` reads the country Vercel adds to each request; nothing is stored). Players can change it in Settings or just before the moonwalk. Their flag flies on every world and on the suit, and each finished mission makes a 1080 by 1350 photo to save or share.

Flag images are public domain, from [svg-country-flags](https://github.com/hampusborgos/country-flags), with four newer designs from [flag-icons](https://github.com/lipis/flag-icons) (MIT). Country names come from the browser.

## Flags on the Moon

Every pilot who finishes a Moon mission leaves a flag with their name between the lander and the Earth in the sky. Everyone else sees it on their own moonwalk, or from **Flags on the Moon** in the menu, which is a free walk with no clock.

- Shared flags carry the pilot name of a signed-in player. A guest can type a name, but their flag stays on their device until they join.
- A flag is planted by the server when it counts a finished flight, so nobody can add one without flying. Each pilot has one flag. Landing again raises it afresh.
- A walk shows up to 24: the very first, the newest, and a changing handful of older ones.
- Names are 3 to 16 letters or numbers, with a basic filter for rude words and phone numbers (`api/_lib/names.js`). If one slips through, take its flag down in `/admin.html`.
- The table is added to the database by itself the first time the live game runs this version. Vercel preview copies never touch it and show flags named "Sample" instead.

## The adventure

**Start the adventure** in the menu plays a story in six chapters, from a strange signal on the Moon to a world in Andromeda, where each pilot plants a second shared flag. Chapters open in order, and a preview copy opens them all. Story flights earn science points, never leaderboard points. The plan, and what could come next, is in [ADVENTURE.md](ADVENTURE.md).

## Controls

| Action | Keyboard | Touch | Gamepad |
| --- | --- | --- | --- |
| Steer, walk | Arrows or WASD | Left thumb | Left stick |
| Main action | Space | Right button | A or right trigger |
| Change camera during launch | C | View button | |
| Look around on the surface | Drag the mouse | Drag the right side | Right stick |
| Pause | Esc or P | Pause button | Start |

## The launch

You run it: fill the tanks, set the heading, pick a gap in the wind, close out the vehicle, poll the stations, then light the engines and release the clamps. On the way up, the sky is computed from real sunlight scattering over a true-scale Earth. The temperature and air readings follow the U.S. Standard Atmosphere (1976). A short quiz after the flight covers the layers you passed.

## Files

| File | What it holds |
| --- | --- |
| `index.html` | Every screen, the flight display and the styles |
| `js/main.js` | Menus, save data, ranks, daily missions, challenge codes |
| `js/lobby.js` | The 3D scene behind the menus |
| `js/core.js` | Renderer, film look, input, sound and music |
| `js/models.js` | Planets, stars, spacecraft |
| `js/suit.js` | The astronaut: the skeleton inside the suit, every pose and how it moves |
| `js/prep.js` | Launch preparation, countdown and ignition |
| `js/staging.js` | The film moment when the first stage breaks away |
| `js/sky.js` | The atmosphere, the Earth below it, and the layer facts |
| `js/launch.js`, `cruise.js`, `landing.js`, `eva.js` | The four stages |
| `js/story.js` | The six chapters: their stages, words and endings |
| `js/quests.js` | The story missions on foot: Moon, Mars and Halcyon |
| `js/dive.js`, `glide.js`, `gate.js` | Under Europa's ice, the flight on Titan, the gate and the way through |
| `js/wonders.js` | The strange things: pieces, walker, creature, gate, galaxy |
| `js/surface.js` | Terrain, sky and weather on each world |
| `js/cloud.js`, `save.js` | Signing in, cloud saves and the shape of a save |
| `api/` | The server: accounts, saves, flights, leaderboards, Moon flags |
| `js/field.js`, `api/flags.js` | Other pilots' flags on the Moon and Halcyon |
| `js/flags.js`, `flags/` | The player's country, its flag on the pole and suit |
| `tex/` | Textures |
| `mdl/` | 3D models: GLB files stored as base64 inside JSON, so any static host serves them |

## Credits

- The Saturn V, launch tower, assembly building, Apollo spacecraft, Lunar Module, Z-2 suit and space station are adapted from [NASA 3D Resources](https://github.com/nasa/NASA-3D-Resources), which NASA describes as free and without copyright. The Mars, Jupiter and Europa maps come from the same collection.
- Earth by day and night: NASA Blue Marble and Black Marble.
- Earth clouds and elevation: from [webgl-earth](https://github.com/turban/webgl-earth).

The game is not made or endorsed by NASA.
