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
| Look around on the surface | Drag the mouse | Drag the right side | Right stick |
| Pause | Esc or P | Pause button | Start |

## Files

| File | What it holds |
| --- | --- |
| `index.html` | Every screen, the flight display and the styles |
| `js/main.js` | Menus, save data, ranks, daily missions, challenge codes |
| `js/lobby.js` | The 3D scene behind the menus |
| `js/core.js` | Renderer, film look, input, sound and music |
| `js/models.js` | Planets, stars, spacecraft, astronaut |
| `js/launch.js`, `cruise.js`, `landing.js`, `eva.js` | The four stages |
| `js/surface.js` | Terrain, sky and weather on each world |
| `tex/` | Textures |

Player progress is saved in the browser with `localStorage`. There are no accounts or online leaderboard yet.

## Credits

Earth and Moon imagery comes from NASA. The game is not made or endorsed by NASA.
