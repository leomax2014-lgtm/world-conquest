// Ersetzt für Tests das Supabase-Gateway: leitet /auth, /rest und /realtime an den Docker-Stack weiter
// und liefert die App mit passender config.js aus.
import { createServer, request } from 'node:http';
import { connect } from 'node:net';
import { createHmac } from 'node:crypto';
import { serveStatic } from '../tools/serve.mjs';
const SECRET = 'super-secret-jwt-token-with-at-least-32-characters', b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const sign = (role) => { const d = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ role, iss: 'supabase', iat: 1700000000, exp: 2000000000 })}`; return `${d}.${createHmac('sha256', SECRET).update(d).digest('base64url')}`; };
export const ANON = sign('anon'); export const PORT = Number(process.env.PORT || 54321); export const URL_ = `http://localhost:${PORT}`;
const MAP = [['/auth/v1', 59999, ''], ['/rest/v1', 53000, ''], ['/realtime/v1', 54000, '/socket']];
export function startGateway() {
  const srv = createServer((q, r) => {
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*, authorization, apikey, content-type, x-client-info, prefer, accept-profile, content-profile, x-supabase-api-version', 'access-control-allow-methods': '*', 'access-control-expose-headers': '*' }; if (q.method === 'OPTIONS') { r.writeHead(204, cors).end(); return; }
    if (q.url.startsWith('/config.js')) { r.writeHead(200, { 'content-type': 'text/javascript' }).end(`window.CHESSNOVA_CONFIG=${JSON.stringify({ supabaseUrl: URL_, supabaseKey: ANON })}`); return; }
    const m = MAP.find(([p]) => q.url.startsWith(p)); if (!m) { serveStatic(q, r); return; }
    const u = request({ port: m[1], path: m[2] + q.url.slice(m[0].length), method: q.method, headers: { ...q.headers, host: 'realtime-dev.supabase-realtime' } }, (x) => { r.writeHead(x.statusCode, { ...x.headers, ...cors }); x.pipe(r); }); u.on('error', () => { r.writeHead(502, cors).end(); }); q.pipe(u);
  });
  srv.on('upgrade', (q, s, head) => { const u = connect(54000, 'localhost', () => { const h = { ...q.headers, host: 'realtime-dev.supabase-realtime' }; u.write(`GET ${q.url.replace('/realtime/v1', '/socket')} HTTP/1.1\r\n${Object.entries(h).map(([k, v]) => `${k}: ${v}`).join('\r\n')}\r\n\r\n`); u.write(head); u.pipe(s); s.pipe(u); }); u.on('error', () => s.destroy()); s.on('error', () => u.destroy()); });
  return new Promise((ok) => srv.listen(PORT, () => ok(srv)));
}
if (process.argv[1] === new URL(import.meta.url).pathname) startGateway().then(() => console.log(URL_, ANON));
