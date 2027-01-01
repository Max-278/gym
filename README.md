# Gym

A phone-first tracker for the 4-day plan: legs Monday, chest Tuesday, back Thursday, shoulders and arms Friday, plus optional core and an easy run Saturday.

Every exercise has its own page: an interactive 3D model of the movement (spin it, slow it to 0.5x, switch between correct form and the common mistakes), the form points in plain English, where you should feel it, the machine, how to load it, how to progress, and a set-by-set log.

- No account and no server. Everything you log stays in this browser on this phone (localStorage).
- Each page has a slot for a photo of your gym's actual machine. The photo saves on the device too.
- Open it on your phone and use "Add to Home Screen" to run it like an app.

## Files

| File | What it is |
| --- | --- |
| `index.html` | The shell: styles, nav, stage |
| `app.js` | Views, logging, rest timer, photo slot |
| `data.js` | The plan: days, exercises, sets, reps, rest, start weights, form points, and which 3D clip each exercise uses |
| `player.js` | The 3D player, bundled with three.js |

## How the 3D works

`player.js` is esbuild output: the web player from [cihataykas/talktofit-3d-exercises](https://github.com/cihataykas/talktofit-3d-exercises) (MIT) bundled with three.js.

The clips, rigs, skins and machine models are not in this repo. They load at runtime from jsDelivr, pinned to commit `81c9cb34836166ff67e7ca2572e487a788b3975a` of that repo. If that CDN is down the page still shows every written instruction; only the model is missing.

To rebuild the bundle: copy `web/src/player` from that repo, `npm i three@0.188.0 esbuild`, then

```
npx esbuild entry.js --bundle --format=iife --minify --target=es2020 --outfile=player.js
```

with `entry.js` containing `import { ExercisePlayer } from './player/index.ts'; window.ExercisePlayer = ExercisePlayer`.

## Credits and licences

- 3D movements, bodies and player: **TalktoFit 3D Exercises**, MIT, by Mustafa Cihat Aykaş ([@cihataykas](https://github.com/cihataykas)).
- Gym machines and benches: **gym3d**, MIT, by [devteamdrew](https://github.com/devteamdrew).
- Training plan: Varun's own plan (28 December 2026).

Full licence texts in `LICENSES.md`. The TalktoFit name and logo are not part of the MIT licence and are not used here.

Not medical advice. The 3D movements are drawn from general technique, not filmed from a coach: if your machine's angle differs, trust the machine.
