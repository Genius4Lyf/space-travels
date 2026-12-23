# Downrange

A cinematic 3D space flight game for phones and computers, built with three.js. Launch through the weather, cross deep space, land by hand, then walk on the Moon, Mars, Europa or Titan.

## Play it locally

The game is plain HTML and JavaScript modules. There is no build step, but it must be served over HTTP:

```sh
npx serve .
```

Then open the address it prints.

## Deploy

It is a static site. On Vercel, import this repository, choose the "Other" framework preset and leave the build command empty.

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
| `js/models.js` | Planets, stars, spacecraft, astronaut |
| `js/prep.js` | Launch preparation, countdown and ignition |
| `js/sky.js` | The atmosphere, the Earth below it, and the layer facts |
| `js/launch.js`, `cruise.js`, `landing.js`, `eva.js` | The four stages |
| `js/surface.js` | Terrain, sky and weather on each world |
| `tex/` | Textures |
| `mdl/` | 3D models: GLB files stored as base64 inside JSON, so any static host serves them |

Player progress is saved in the browser with `localStorage`. There are no accounts or online leaderboard yet.

## Credits

- The Saturn V, launch tower, assembly building, Apollo spacecraft, Lunar Module, Z-2 suit and space station are adapted from [NASA 3D Resources](https://github.com/nasa/NASA-3D-Resources), which NASA describes as free and without copyright. The Mars, Jupiter and Europa maps come from the same collection.
- Earth by day and night: NASA Blue Marble and Black Marble.
- Earth clouds and elevation: from [webgl-earth](https://github.com/turban/webgl-earth).

The game is not made or endorsed by NASA.
