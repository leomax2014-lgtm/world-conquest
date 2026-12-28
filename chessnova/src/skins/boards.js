// Vier Bretter, prozedural auf Canvas gemalt: Holzmaserung, Glas, Neon-Raster, Marmoradern.
// Das Bild entsteht einmal pro Größe; animiert wird darüber nur mit CSS-Transforms.
export const BOARDS = {
  royal: { name: 'Royal Classic', note: 'Walnuss, Ahorn und Goldintarsien', frame: 0.042, coords: ['#6b4526', '#f0dcb8'], paint: royal },
  glass: { name: 'Liquid Glass', note: 'Licht, das durch Glas fällt', frame: 0.026, coords: ['#eafaff', '#bfeaff'], paint: glass },
  neon: { name: 'Neon Cyber', note: 'Arena unter Strom', frame: 0.03, coords: ['#8fdcff', '#c9a6ff'], paint: neon },
  marble: { name: 'Marble Luxury', note: 'Carrara, Nero Marquina, Blattgold', frame: 0.036, coords: ['#5b5a5c', '#d9cfbb'], paint: marble },
};
export const boardOf = (id) => BOARDS[id] ?? BOARDS.royal;

// ── Rauschen ──
const PERM = new Uint8Array(512); { let s = 7; for (let i = 0; i < 256; i++) PERM[i] = i; for (let i = 255; i; i--) { s = (s * 16807) % 2147483647; const j = s % (i + 1);[PERM[i], PERM[j]] = [PERM[j], PERM[i]]; } PERM.copyWithin(256, 0, 256); }
const lat = (x, y) => PERM[PERM[x & 255] + (y & 255)] / 255;
function noise(x, y) { const xi = Math.floor(x), yi = Math.floor(y); let u = x - xi, v = y - yi; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); const a = lat(xi, yi), b = lat(xi + 1, yi), c = lat(xi, yi + 1), d = lat(xi + 1, yi + 1); return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; }
const fbm = (x, y, o = 4) => { let s = 0, a = 0.5; for (let i = 0; i < o; i++) { s += a * noise(x, y); x = x * 2.03 + 17; y = y * 2.03 + 5; a /= 2; } return s; };
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

const texCache = new Map();
function texture(key, w, h, fn) {
  if (texCache.has(key)) return texCache.get(key);
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'), im = x.createImageData(w, h), d = im.data;
  for (let j = 0, i = 0; j < h; j++) for (let k = 0; k < w; k++, i += 4) { const p = fn(k, j); d[i] = p[0]; d[i + 1] = p[1]; d[i + 2] = p[2]; d[i + 3] = 255; }
  x.putImageData(im, 0, 0); texCache.set(key, c); return c;
}
function wood(key, a, b, c, scale) {
  const A = hex(a), B = hex(b), C = hex(c);
  return texture(key, 420, 420, (x, y) => {
    const u = x / 420 * scale, v = y / 420;
    const warp = fbm(u * 1.4, v * 1.6, 3), ring = Math.abs(Math.sin((u * 3.1 + warp * 2.6) * Math.PI));
    const fiber = noise(x * 0.9, y * 0.035) * 0.5 + noise(x * 0.35 + 40, y * 0.02) * 0.5;
    const pore = noise(x * 1.3, y * 0.09) > 0.83 ? 0.22 : 0;
    return mix(mix(A, B, ring * 0.62 + fiber * 0.38), C, pore + (fiber - 0.5) * 0.25 + 0.06);
  });
}
function marbleTex(key, base, tint, vein, gold, amt) {
  const B = hex(base), T = hex(tint), V = hex(vein), G = hex(gold);
  return texture(key, 460, 460, (x, y) => {
    const u = x / 92, v = y / 92, w1 = fbm(u * 0.9, v * 0.9, 4), w2 = fbm(u * 0.9 + 9, v * 0.9 + 3, 4);
    const cloud = fbm(u * 0.7 + w1 * 1.4, v * 0.7 + w2 * 1.4, 3);
    const l = (k, o, p) => (1 - Math.abs(Math.sin((u * 0.55 + v * 0.85 * o + w1 * k) * 2.1))) ** p;
    const v1 = l(5.2, 1, 22) * (0.35 + cloud), v2 = l(7.5, -0.7, 38) * 0.75, g = l(4.1, 0.45, 90) * (cloud > 0.46 ? 1 : 0.15);
    return mix(mix(mix(B, T, cloud), V, Math.min(1, (v1 + v2) * amt)), G, Math.min(0.85, g * 0.8));
  });
}
const rr = (x, a, b, w, h, r) => { x.beginPath(); x.roundRect(a, b, w, h, r); };
const lin = (x, x0, y0, x1, y1, st) => { const g = x.createLinearGradient(x0, y0, x1, y1); st.forEach(([o, c]) => g.addColorStop(o, c)); return g; };
const rad = (x, cx, cy, r, st) => { const g = x.createRadialGradient(cx, cy, 0, cx, cy, r); st.forEach(([o, c]) => g.addColorStop(o, c)); return g; };
function squares(f, s, fn) { for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) fn(f + c * s, f + r * s, (r + c) % 2 === 0, c, r); } // true = helles Feld

function royal(x, S, f, s) {
  const lw = wood('w-l', '#f3e2c0', '#e6cda0', '#c9a873', 5), dw = wood('w-d', '#8a5a34', '#6d4224', '#3f2412', 5.5), fw = wood('w-f', '#4a2b18', '#331c0e', '#1c0e06', 7);
  x.drawImage(fw, 0, 0, S, S);
  x.fillStyle = lin(x, 0, 0, S, S, [[0, 'rgba(255,210,150,.28)'], [0.4, 'rgba(255,210,150,0)'], [1, 'rgba(0,0,0,.45)']]); x.fillRect(0, 0, S, S);
  squares(f, s, (a, b, l, c, r) => {
    const t = l ? lw : dw, k = PERM[c * 31 + r * 7], w = 110; x.save(); x.beginPath(); x.rect(a, b, s, s); x.clip(); x.translate(a + s / 2, b + s / 2); if (l) x.rotate(Math.PI / 2);
    x.drawImage(t, k % 300, (k * 7) % 300, w, w, -s / 2 - 0.5, -s / 2 - 0.5, s + 1, s + 1); x.restore();
    x.fillStyle = `rgba(${l ? '90,50,10' : '0,0,0'},${(k % 13) / 13 * 0.1})`; x.fillRect(a, b, s, s);
    x.fillStyle = 'rgba(255,240,210,.16)'; x.fillRect(a, b, s, Math.max(1, s * 0.014)); x.fillStyle = 'rgba(20,8,0,.24)'; x.fillRect(a, b + s - Math.max(1, s * 0.014), s, Math.max(1, s * 0.014));
  });
  const gold = lin(x, 0, 0, S, S, [[0, '#ffe9a8'], [0.3, '#b98328'], [0.5, '#ffe39a'], [0.75, '#a06c1a'], [1, '#f2c866']]);
  x.strokeStyle = gold; x.lineWidth = Math.max(1.2, S * 0.0042); x.strokeRect(f - S * 0.004, f - S * 0.004, s * 8 + S * 0.008, s * 8 + S * 0.008);
  x.lineWidth = Math.max(0.8, S * 0.0016); x.strokeRect(f * 0.36, f * 0.36, S - f * 0.72, S - f * 0.72);
  x.fillStyle = rad(x, S * 0.3, S * 0.18, S, [[0, 'rgba(255,236,200,.2)'], [0.5, 'rgba(255,236,200,0)'], [1, 'rgba(10,4,0,.34)']]); x.fillRect(f, f, s * 8, s * 8);
}
function glass(x, S, f, s) {
  x.fillStyle = lin(x, 0, 0, S, S, [[0, '#0d3a66'], [0.5, '#0a1f47'], [1, '#07122e']]); x.fillRect(0, 0, S, S);
  for (const [a, b, r, c] of [[0.16, 0.2, 0.5, '64,214,255'], [0.86, 0.3, 0.42, '56,120,255'], [0.72, 0.86, 0.5, '40,200,235'], [0.18, 0.84, 0.36, '110,120,255'], [0.5, 0.5, 0.3, '30,150,220']]) { x.fillStyle = rad(x, a * S, b * S, r * S, [[0, `rgba(${c},.6)`], [1, `rgba(${c},0)`]]); x.fillRect(0, 0, S, S); }
  const g = Math.max(1, s * 0.022), R = s * 0.13;
  squares(f, s, (a, b, l) => {
    rr(x, a + g, b + g, s - 2 * g, s - 2 * g, R);
    x.fillStyle = l ? lin(x, a, b, a + s, b + s, [[0, 'rgba(236,250,255,.78)'], [0.5, 'rgba(176,222,246,.6)'], [1, 'rgba(130,190,232,.6)']]) : lin(x, a, b, a + s, b + s, [[0, 'rgba(16,58,110,.72)'], [1, 'rgba(6,22,58,.82)']]); x.fill();
    x.save(); x.clip(); x.fillStyle = l ? 'rgba(255,255,255,.22)' : 'rgba(130,215,255,.1)'; x.beginPath(); x.ellipse(a + s * 0.35, b - s * 0.05, s * 0.8, s * 0.42, -0.2, 0, 7); x.fill(); x.restore();
    rr(x, a + g, b + g, s - 2 * g, s - 2 * g, R); x.lineWidth = Math.max(0.8, s * 0.018); x.strokeStyle = lin(x, a, b, a + s, b + s, [[0, `rgba(255,255,255,${l ? 0.95 : 0.5})`], [0.45, 'rgba(255,255,255,.08)'], [1, `rgba(120,225,255,${l ? 0.6 : 0.34})`]]); x.stroke();
  });
  x.strokeStyle = lin(x, 0, 0, S, S, [[0, 'rgba(255,255,255,.85)'], [0.4, 'rgba(255,255,255,.1)'], [1, 'rgba(90,220,255,.7)']]); x.lineWidth = S * 0.004; rr(x, S * 0.004, S * 0.004, S * 0.992, S * 0.992, S * 0.03); x.stroke();
}
function neon(x, S, f, s) {
  x.fillStyle = '#04040b'; x.fillRect(0, 0, S, S); x.fillStyle = rad(x, S / 2, S / 2, S * 0.75, [[0, 'rgba(60,30,150,.4)'], [1, 'rgba(0,0,0,0)']]); x.fillRect(0, 0, S, S);
  squares(f, s, (a, b, l) => {
    x.fillStyle = l ? lin(x, a, b, a + s, b + s, [[0, '#1a4d9e'], [1, '#123274']]) : lin(x, a, b, a, b + s, [[0, '#0b0b1c'], [1, '#07070f']]); x.fillRect(a, b, s, s);
    if (l) { x.strokeStyle = 'rgba(90,200,255,.55)'; x.lineWidth = Math.max(0.7, s * 0.014); x.strokeRect(a + s * 0.07, b + s * 0.07, s * 0.86, s * 0.86); }
    else { x.fillStyle = 'rgba(165,110,255,.4)'; const d = s * 0.13, w = Math.max(1, s * 0.018); for (const [cx, cy, dx, dy] of [[a + s * 0.08, b + s * 0.08, 1, 1], [a + s * 0.92, b + s * 0.92, -1, -1]]) { x.fillRect(Math.min(cx, cx + dx * d), cy - (dy < 0 ? w : 0), d, w); x.fillRect(cx - (dx < 0 ? w : 0), Math.min(cy, cy + dy * d), w, d); } }
  });
  x.save(); x.lineWidth = Math.max(1, S * 0.0018); x.strokeStyle = 'rgba(60,190,255,.7)'; x.shadowColor = '#22b8ff'; x.shadowBlur = S * 0.012; x.beginPath(); for (let i = 1; i < 8; i++) { x.moveTo(f + i * s, f); x.lineTo(f + i * s, f + 8 * s); x.moveTo(f, f + i * s); x.lineTo(f + 8 * s, f + i * s); } x.stroke();
  x.strokeStyle = '#a45cff'; x.shadowColor = '#8a3dff'; x.shadowBlur = S * 0.03; x.lineWidth = S * 0.005; for (let i = 0; i < 2; i++) { rr(x, f * 0.62, f * 0.62, S - f * 1.24, S - f * 1.24, S * 0.012); x.stroke(); } x.restore();
  x.strokeStyle = 'rgba(240,225,255,.85)'; x.lineWidth = Math.max(0.8, S * 0.0014); rr(x, f * 0.62, f * 0.62, S - f * 1.24, S - f * 1.24, S * 0.012); x.stroke();
}
function marble(x, S, f, s) {
  const w = marbleTex('m-w', '#f7f5f1', '#e2dfda', '#8f8d90', '#c9a55c', 0.85), b = marbleTex('m-b', '#1a1a1e', '#2b2b31', '#d9d6cf', '#c79a45', 0.62);
  x.drawImage(b, 0, 0, S, S);
  squares(f, s, (a, c, l, i, j) => {
    const k = PERM[i * 17 + j * 53]; x.drawImage(l ? w : b, k % 340, (k * 5) % 340, 118, 118, a, c, s, s);
    x.fillStyle = lin(x, a, c, a + s, c + s, l ? [[0, 'rgba(255,255,255,.5)'], [0.5, 'rgba(255,255,255,0)'], [1, 'rgba(70,60,50,.16)']] : [[0, 'rgba(255,255,255,.17)'], [0.45, 'rgba(255,255,255,0)'], [1, 'rgba(0,0,0,.3)']]); x.fillRect(a, c, s, s);
  });
  const gold = lin(x, 0, 0, S, S, [[0, '#f8e2a4'], [0.35, '#b98a3a'], [0.55, '#fbe7ae'], [1, '#a87a2c']]); x.strokeStyle = gold; x.lineWidth = Math.max(0.9, S * 0.0021); x.beginPath();
  for (let i = 0; i <= 8; i++) { x.moveTo(f + i * s, f); x.lineTo(f + i * s, f + 8 * s); x.moveTo(f, f + i * s); x.lineTo(f + 8 * s, f + i * s); } x.stroke();
  x.lineWidth = S * 0.0045; x.strokeRect(f, f, 8 * s, 8 * s); x.lineWidth = Math.max(0.8, S * 0.0015); x.strokeRect(f * 0.4, f * 0.4, S - f * 0.8, S - f * 0.8);
  x.save(); x.beginPath(); x.rect(f, f, 8 * s, 8 * s); x.clip(); x.fillStyle = lin(x, 0, 0, S, S * 0.8, [[0.12, 'rgba(255,255,255,0)'], [0.24, 'rgba(255,255,255,.12)'], [0.33, 'rgba(255,255,255,0)'], [0.6, 'rgba(255,255,255,0)'], [0.68, 'rgba(255,255,255,.07)'], [0.74, 'rgba(255,255,255,0)']]); x.fillRect(0, 0, S, S); x.restore();
}

export function paintBoard(canvas, id, cssSize, dpr = Math.min(devicePixelRatio || 1, 2.5)) {
  const b = boardOf(id), S = Math.round(cssSize * dpr); if (!S) return;
  if (canvas.dataset.k === `${id}${S}`) return; canvas.dataset.k = `${id}${S}`;
  canvas.width = canvas.height = S; const f = S * b.frame; b.paint(canvas.getContext('2d'), S, f, (S - 2 * f) / 8);
}
