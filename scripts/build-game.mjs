import { rm, stat } from 'node:fs/promises';

await rm('dist/game-nightfall', { recursive: true, force: true });
await rm('dist/game-test', { recursive: true, force: true });
for (const path of [
  'dist/game/index.html',
  'dist/game/radio/src/car-stereo.js',
  'dist/game/radio/src/vendor/hls.light.min.mjs',
]) {
  if (!(await stat(path)).isFile())
    throw new Error(`Missing game asset: ${path}`);
}
