// Einfacher statischer Server zum Ausprobieren: node tools/serve.mjs [port]
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { join, normalize, extname } from 'node:path';
const ROOT = new URL('..', import.meta.url).pathname;
const TYPE = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.wasm': 'application/wasm', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.txt': 'text/plain' };
export const serveStatic = async (req, res) => {
  const p = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)); const f = join(ROOT, p.endsWith('/') ? `${p}index.html` : p);
  if (!f.startsWith(ROOT)) { res.writeHead(403).end(); return; }
  try { const b = await readFile(f); res.writeHead(200, { 'content-type': TYPE[extname(f)] ?? 'application/octet-stream', 'cache-control': 'no-store' }).end(b); } catch { res.writeHead(404).end('nicht gefunden'); }
};
if (process.argv[1] === new URL(import.meta.url).pathname) { const port = Number(process.argv[2] ?? 4173); createServer(serveStatic).listen(port, () => console.log(`http://localhost:${port}`)); }
