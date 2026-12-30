# Marmelo

Standalone jelly bar with a pebble and a sheet of paper: WebGL 2, Web Audio, Vite, TypeScript, no framework, no runtime dependencies. See README.md for the file map.

- Node 24, pnpm 10. `pnpm test` runs the physics, dragging, print and note tests, `pnpm build` type-checks.
- Shaders compile only in the browser. Tests and the build stay green when a shader is broken, so open the page after editing one.
- World units: `src/geometry.ts` is the only place for the bar's size and camera tilt. The `aspect-ratio` of `.bar`, the 2.6 and the 0.328 in `src/style.css` are derived from it.
- The jelly's shape is written twice: `softened` in `src/jelly.ts` and `crown` in `src/shaders/glass.frag`. Change both, or the pebble floats.
- The jelly distance in `glass.frag` is divided by its steepness. Without that, rays jump through thin, pressed jelly and draw a flat grey slab.
- `VIEW`, `SHEET` and `curl` in `src/print.ts` describe the baked `paper.webp`. A new paper image needs new values.
- `src/style.css` is linked in `index.html`, not imported in `src/main.ts`. Importing it shows the pebble and paper images unstyled for a moment on reload.
- The page colour comes from `--page` in `src/style.css` and is passed to the shader.
- Keep the page minimal: the bar and two small things, no labels, titles or counters. Names show on hover only.
- A push to `master` publishes to https://chinmaykunkikar.github.io/marmelo/ through `.github/workflows/site.yml`. The page lives under `/marmelo/`, so let Vite resolve asset paths instead of writing them by hand in scripts.
