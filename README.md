# Marmelo

A jelly bar full of ink, a pebble and a sheet of paper.

Play with it at [chinmaykunkikar.github.io/marmelo](https://chinmaykunkikar.github.io/marmelo/).

![Pressing and stirring the jelly bar, resting the pebble on it, then taking a print on the paper](docs/marmelo.gif)

- Press the bar and a blot of the next colour blooms underneath. Hold to keep pouring. Drag to stir the colours and play up and down eight notes.
- Rest the pebble on the bar and the jelly sags around it while you play. Lift it off and the bar springs back.
- Lay the paper on the bar to take a print of the ink. Click the print to save it as an image.

The jelly bar is a study of the space bar on [dylansofley.com](https://dylansofley.com/), rebuilt from scratch. The pebble, the paper, the colours and the notes are new.

```sh
pnpm install
pnpm dev
pnpm test
pnpm build
```

Needs a browser with WebGL 2.

## How it works

- `src/jelly.ts`: the body. Its height along the bar is seven cosine waves, each on its own spring, so a dent made in one place travels as a wobble when you let go.
- `src/ink.ts` and `src/shaders/ink.frag`: the colour. Each drop pushes older ink outwards without covering it, as in paper marbling. A drag pulls the ink along with it.
- `src/shaders/glass.frag`: the picture. Rays bend into the jelly, bounce off its walls and land on the ink.
- `src/things.ts`: picking up, carrying and dropping. The pebble and the paper share it and differ only in what happens when they land, leave or get tapped.
- `src/print.ts`: lays the ink onto the curled sheet, and makes the saved image.
- `src/tones.ts`: the eight notes, G3 to B4, in the raga Hamsadhwani.
- `src/opening.ts`: the first drops and stroke on load.
- `src/main.ts`: pointer, touch, keyboard and the frame loop, which stops when nothing moves.

The pebble, the paper and their shadows in `src/assets` are small images rendered from the same scene as the bar.

## Things to tweak

| What | Where |
|---|---|
| Colours and their order | `DYES` in `src/ink.ts` |
| Pour speed and blot size | `POUR_SPEED`, `pour()` in `src/ink.ts` |
| First drops and stroke | `FIRST_DROPS`, `swirl` in `src/opening.ts` |
| Wobble | `MODE_FEEL` in `src/jelly.ts` |
| Dent under a finger | `DENT_DEPTH`, `DENT_WIDTH` in `src/jelly.ts` |
| Dent under the pebble | `LOADED_DENT`, `DISH_DEPTH` in `src/jelly.ts` |
| Notes | `SCALE` in `src/tones.ts` |
| Page colour | `--page` in `src/style.css`, and `theme-color` in `index.html` |
| Saved print size | `SAVED` in `src/print.ts` |
