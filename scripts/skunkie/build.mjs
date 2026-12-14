// Bundles scripts/skunkie/main.mjs and three.js into /skunkie.js (the site has no build step,
// and its CSP only allows same-origin scripts). Needs: npm i --no-save three@0.181.0 esbuild
import {build} from 'esbuild';
import {readFile} from 'node:fs/promises';

// three.js makes object ids with Math.random(). They are not secrets, but code scanning flags them,
// so the bundle draws them from crypto.getRandomValues() instead (works on http pages too).
const secureIds = {name: 'secure-ids', setup(b) {
  b.onLoad({filter: /[\\/]three[\\/](build[\\/]three\.core\.js|src[\\/]math[\\/]MathUtils\.js)$/}, async ({path}) => {
    const src = await readFile(path, 'utf8');
    const out = src.replace(/const d0 = Math\.random\(\) \* 0xffffffff \| 0;\s*const d1 = Math\.random\(\) \* 0xffffffff \| 0;\s*const d2 = Math\.random\(\) \* 0xffffffff \| 0;\s*const d3 = Math\.random\(\) \* 0xffffffff \| 0;/,
      'const [ d0, d1, d2, d3 ] = crypto.getRandomValues( new Int32Array( 4 ) );');
    if (out === src) throw new Error('secure-ids: generateUUID pattern not found in ' + path);
    return {contents: out, loader: 'js'};
  });
}};

await build({entryPoints: [new URL('./main.mjs', import.meta.url).pathname], bundle: true, minify: true, format: 'esm',
  outfile: new URL('../../skunkie.js', import.meta.url).pathname, legalComments: 'eof', plugins: [secureIds],
  nodePaths: process.env.NODE_PATH ? process.env.NODE_PATH.split(':') : []});
