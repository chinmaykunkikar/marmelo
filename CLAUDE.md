# Marmelo

Standalone jelly space bar: WebGL 2, Web Audio, Vite, TypeScript, no framework. See README.md for the file map.

- Node 24, pnpm 10. `pnpm test` runs the physics and note tests, `pnpm build` type-checks.
- Shaders compile only in the browser. Tests and the build stay green when a shader is broken, so open the page after editing one.
- World units: `src/geometry.ts` is the only place for the bar's size and camera tilt. The `aspect-ratio` of `.bar` and the 3.26 in `src/style.css` are derived from it.
- The page colour comes from `--page` in `src/style.css` and is passed to the shader.
