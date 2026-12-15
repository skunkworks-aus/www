// Bundles scripts/skunkie/main.mjs into /skunkie.js (the site has no build step, and its CSP
// only allows same-origin scripts). Needs: npm i --no-save esbuild
import {build} from 'esbuild';

await build({entryPoints: [new URL('./main.mjs', import.meta.url).pathname], bundle: true, minify: true, format: 'esm',
  outfile: new URL('../../skunkie.js', import.meta.url).pathname, legalComments: 'eof'});
