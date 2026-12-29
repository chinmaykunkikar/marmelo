# Marmelo

A jelly space bar full of ink. Press it and a blot of the next colour blooms underneath. Hold to keep pouring, drag to stir the colours and play up and down nine notes.

A study of the space bar on [dylansofley.com](https://dylansofley.com/), rebuilt from scratch.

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
- `src/tones.ts`: the nine notes, A3 to E5.
- `src/opening.ts`: the first drops and swirl on load.
- `src/main.ts`: pointer, touch, keyboard and the frame loop, which stops when nothing moves.

## Things to tweak

| What | Where |
|---|---|
| Colours and their order | `DYES` in `src/ink.ts` |
| Pour speed and blot size | `POUR_SPEED`, `pour()` in `src/ink.ts` |
| Wobble | `MODE_FEEL` in `src/jelly.ts` |
| Dent depth and width | `DENT_DEPTH`, `DENT_WIDTH` in `src/jelly.ts` |
| Notes | `SCALE` in `src/tones.ts` |
