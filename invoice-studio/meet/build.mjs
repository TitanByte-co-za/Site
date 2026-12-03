import { build } from 'esbuild';
await build({
  entryPoints: ['meet/public/room.mjs'],
  outfile: 'meet/public/room.bundle.mjs',
  bundle: true,
  external: ['./common.mjs'],
  format: 'esm',
  target: 'es2022',
  minify: true,
  logLevel: 'info',
  legalComments: 'eof',
});
