// Bundles scripts/skunkie/main.mjs and three.js into /skunkie.js (the site has no build step,
// and its CSP only allows same-origin scripts). Needs: npm i --no-save three@0.181.0 esbuild
import {build} from 'esbuild';
await build({entryPoints: [new URL('./main.mjs', import.meta.url).pathname], bundle: true, minify: true, format: 'esm',
  outfile: new URL('../../skunkie.js', import.meta.url).pathname, legalComments: 'eof', nodePaths: process.env.NODE_PATH ? process.env.NODE_PATH.split(':') : []});
