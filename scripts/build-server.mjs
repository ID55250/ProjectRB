// Bundles the Node server into dist/server/node.mjs (the client goes to dist/client via Vite).
import { build } from 'esbuild';

await build({
  entryPoints: ['src/server/node.ts'],
  outfile: 'dist/server/node.mjs',
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  sourcemap: true,
  external: ['ws', 'bufferutil', 'utf-8-validate'],
  logLevel: 'info',
});
