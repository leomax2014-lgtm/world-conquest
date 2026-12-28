// Rendert die App-Icons aus dem Gold-Springer (benötigt Playwright)
import { build } from 'esbuild';
import { createRequire } from 'node:module';
const { chromium } = createRequire('/')('playwright');
const r = await build({ stdin: { contents: "import {pieceUrl} from './src/skins/pieces.js'; window.u=pieceUrl('future','w','n')", resolveDir: '.' }, bundle: true, write: false });
const b = await chromium.launch(), p = await b.newPage();
for (const s of [180, 192, 512]) {
  await p.setViewportSize({ width: s, height: s });
  await p.setContent(`<body style="margin:0;height:100vh;overflow:hidden;background:radial-gradient(circle at 72% 12%,#8c74ff,transparent 62%),radial-gradient(circle at 10% 90%,#19b5e8,transparent 60%),#0b1430;display:grid;place-items:center"><img id=i style="width:74%;margin-top:-2%;filter:drop-shadow(0 ${s / 30}px ${s / 24}px rgba(0,0,0,.5))">`);
  await p.addScriptTag({ content: r.outputFiles[0].text }); await p.evaluate(() => { document.getElementById('i').src = window.u; }); await p.waitForTimeout(150); await p.screenshot({ path: `icon-${s}.png` });
}
await b.close();
