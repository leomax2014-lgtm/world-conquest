// Baut ChessNova zu einer einzigen index.html (HTML + CSS + JS + Schrift).
import { build } from 'esbuild';
import { readFileSync, writeFileSync, copyFileSync, watch } from 'node:fs';
import { createHash } from 'node:crypto';

const workerPlugin = { name: 'worker', setup(b) {
  b.onResolve({ filter: /^worker:/ }, (a) => ({ path: new URL(a.path.slice(7), `file://${a.resolveDir}/`).pathname, namespace: 'worker' }));
  b.onLoad({ filter: /.*/, namespace: 'worker' }, async (a) => { const r = await build({ entryPoints: [a.path], bundle: true, minify: true, write: false, format: 'iife', target: 'safari15' }); return { contents: r.outputFiles[0].text, loader: 'text', watchFiles: [a.path] }; });
} };

async function run() {
  const js = (await build({ entryPoints: ['src/main.js'], bundle: true, minify: true, write: false, format: 'iife', target: 'safari15', legalComments: 'none', plugins: [workerPlugin], loader: { '.json': 'json' } })).outputFiles[0].text;
  const css = (await build({ entryPoints: ['src/styles/app.css'], bundle: true, minify: true, write: false, target: 'safari15', loader: { '.woff2': 'dataurl' } })).outputFiles[0].text;
  const html = readFileSync('src/index.template.html', 'utf8').replace('/*CSS*/', () => css).replace('/*JS*/', () => js.replaceAll('</script', '<\\/script'));
  writeFileSync('index.html', html);
  for (const f of ['stockfish.wasm.js', 'stockfish.wasm', 'Copying.txt']) copyFileSync(`node_modules/stockfish.js/${f}`, `engine/${f}`);
  const v = createHash('sha1').update(html).digest('hex').slice(0, 10);
  writeFileSync('sw.js', readFileSync('src/sw.template.js', 'utf8').replace('__VERSION__', v));
  console.log(`index.html ${(html.length / 1024).toFixed(0)} KB (JS ${(js.length / 1024).toFixed(0)}, CSS ${(css.length / 1024).toFixed(0)}) · Version ${v}`);
}
await run();
if (process.argv.includes('--watch')) { let t; watch('src', { recursive: true }, () => { clearTimeout(t); t = setTimeout(() => run().catch((e) => console.error(e.message)), 100); }); console.log('beobachte src/ …'); }
