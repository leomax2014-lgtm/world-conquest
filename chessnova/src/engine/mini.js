// ChessNova-Engine: kompakte Alpha-Beta-Suche in reinem JavaScript.
// Spielt die unteren Schwierigkeitsgrade und springt ein, wenn Stockfish
// (WebAssembly) nicht geladen werden kann – z. B. offline als Einzeldatei.
/* 0x88-Brett: Feld = Reihe*16 + Linie, a1 = 0. Weiß > 0, Schwarz < 0. */
const P = 1, N = 2, B = 3, R = 4, Q = 5, K = 6;
const VAL = [0, 100, 320, 332, 505, 950, 0];
const CH = '.pnbrqk';
const KN = [33, 31, 18, 14, -33, -31, -18, -14], DG = [17, 15, -17, -15], OR = [16, 1, -16, -1], AL = [...OR, ...DG];
const DIRS = [null, null, KN, DG, OR, AL, AL];
const CAP = 1 << 17, EPF = 1 << 18, CAS = 1 << 19, DBL = 1 << 20;
const MATE = 30000, INF = 32000;

const T = (s) => s.trim().split(/\s+/).map(Number);
// Feldtabellen aus Sicht von Weiß, oberste Zeile = 8. Reihe
const PST_MG = [null,
  T(`0 0 0 0 0 0 0 0 60 60 60 60 60 60 60 60 14 16 24 34 34 24 16 14 4 6 12 28 28 12 6 4 0 0 8 24 24 4 0 0 4 -2 -6 4 4 -8 -2 4 4 10 10 -22 -22 12 12 4 0 0 0 0 0 0 0 0`),
  T(`-50 -40 -30 -30 -30 -30 -40 -50 -40 -20 0 0 0 0 -20 -40 -30 0 12 16 16 12 0 -30 -30 6 16 22 22 16 6 -30 -30 0 16 20 20 16 0 -30 -30 5 11 14 14 11 5 -30 -40 -20 0 5 5 0 -20 -40 -50 -38 -30 -30 -30 -30 -38 -50`),
  T(`-20 -10 -10 -10 -10 -10 -10 -20 -10 0 0 0 0 0 0 -10 -10 0 6 10 10 6 0 -10 -10 6 6 12 12 6 6 -10 -10 2 12 12 12 12 2 -10 -10 10 10 8 8 10 10 -10 -10 8 0 3 3 0 8 -10 -20 -10 -14 -10 -10 -14 -10 -20`),
  T(`0 0 0 0 0 0 0 0 8 12 12 12 12 12 12 8 -5 0 0 0 0 0 0 -5 -5 0 0 0 0 0 0 -5 -5 0 0 0 0 0 0 -5 -5 0 0 0 0 0 0 -5 -5 0 0 2 2 0 0 -5 -2 0 5 9 9 6 0 -2`),
  T(`-20 -10 -10 -5 -5 -10 -10 -20 -10 0 0 0 0 0 0 -10 -10 0 5 5 5 5 0 -10 -5 0 5 5 5 5 0 -5 -3 0 5 5 5 5 0 -5 -10 4 5 4 4 5 0 -10 -10 0 4 2 2 0 0 -10 -20 -10 -10 2 -5 -10 -10 -20`),
  T(`-60 -60 -60 -60 -60 -60 -60 -60 -50 -50 -50 -50 -50 -50 -50 -50 -40 -45 -45 -50 -50 -45 -45 -40 -30 -40 -40 -50 -50 -40 -40 -30 -20 -30 -30 -40 -40 -30 -30 -20 -10 -20 -22 -24 -24 -22 -20 -10 15 15 -6 -12 -12 -6 15 15 18 32 12 -6 0 8 34 20`)];
const PST_EG = [null,
  T(`0 0 0 0 0 0 0 0 110 110 105 100 100 105 110 110 65 65 60 55 55 60 65 65 32 30 24 20 20 24 30 32 14 12 6 4 4 6 12 14 5 6 2 4 4 2 6 5 6 6 6 8 8 6 6 6 0 0 0 0 0 0 0 0`),
  PST_MG[2], PST_MG[3], PST_MG[4],
  T(`-10 0 10 14 14 10 0 -10 0 14 20 26 26 20 14 0 0 14 22 32 32 22 14 0 4 20 28 34 34 28 20 4 0 18 26 32 32 26 18 0 -8 4 14 16 16 14 4 -8 -14 -8 0 2 2 0 -8 -14 -20 -16 -12 -8 -8 -12 -16 -20`),
  T(`-50 -36 -24 -18 -18 -24 -36 -50 -26 -8 6 12 12 6 -8 -26 -18 8 24 30 30 24 8 -18 -20 6 30 38 38 30 6 -20 -24 2 26 36 36 26 2 -24 -24 -4 16 24 24 16 -4 -24 -30 -14 2 8 8 2 -14 -30 -54 -36 -24 -20 -20 -24 -36 -54`)];
const PHASE = [0, 0, 1, 1, 2, 4, 0];

const sqName = (s) => 'abcdefgh'[s & 7] + ((s >> 4) + 1);
const sqNum = (n) => (n.charCodeAt(1) - 49) * 16 + n.charCodeAt(0) - 97;

let zs = 987654321;
const z32 = () => { zs ^= zs << 13; zs ^= zs >>> 17; zs ^= zs << 5; return zs | 0; };
const ZL = new Int32Array(13 * 128), ZH = new Int32Array(13 * 128), ZX = new Int32Array(64);
for (let i = 0; i < ZL.length; i++) { ZL[i] = z32(); ZH[i] = z32(); }
for (let i = 0; i < 64; i++) ZX[i] = z32();

const TT_BITS = 18, TT_SIZE = 1 << TT_BITS;
const ttKey = new Int32Array(TT_SIZE), ttMove = new Int32Array(TT_SIZE), ttInfo = new Int32Array(TT_SIZE); // Score<<10 | Tiefe<<2 | Typ

const CR = new Uint8Array(128).fill(15); // Rochaderechte, die beim Berühren des Felds bleiben
CR[4] = 12; CR[0] = 13; CR[7] = 14; CR[0x74] = 3; CR[0x70] = 7; CR[0x77] = 11;

class Position {
  b = new Int8Array(128); side = 1; cr = 0; ep = -1; half = 0; mg = 0; eg = 0; ph = 0; lo = 0; hi = 0; k = [0, 0]; undo = []; keys = [];
  put(p, s) { this.b[s] = p; this.#add(p, s, 1); if (p === K) this.k[0] = s; else if (p === -K) this.k[1] = s; }
  del(s) { this.#add(this.b[s], s, -1); this.b[s] = 0; }
  #add(p, s, d) {
    const a = p > 0 ? p : -p, c = p > 0 ? d : -d, i = p > 0 ? (7 - (s >> 4)) * 8 + (s & 7) : (s >> 4) * 8 + (s & 7);
    this.mg += c * (VAL[a] + PST_MG[a][i]); this.eg += c * (VAL[a] + (a === P ? 14 : a === R ? 20 : 0) + PST_EG[a][i]); this.ph += d * PHASE[a];
    const z = (p + 6) * 128 + s; this.lo ^= ZL[z]; this.hi ^= ZH[z];
  }
  key() { return this.lo ^ ZX[this.cr] ^ (this.ep >= 0 ? ZX[16 + (this.ep & 7)] : 0) ^ (this.side > 0 ? 0 : ZX[40]); }
  load(fen) {
    const [bd, st, cr, ep, half] = fen.split(' ');
    let r = 7, f = 0;
    for (const c of bd) { if (c === '/') { r--; f = 0; } else if (c > '0' && c < '9') f += +c; else { const t = CH.indexOf(c.toLowerCase()); this.put(c === c.toLowerCase() ? -t : t, r * 16 + f); f++; } }
    this.side = st === 'w' ? 1 : -1;
    for (const c of cr) this.cr |= { K: 1, Q: 2, k: 4, q: 8 }[c] ?? 0;
    this.ep = ep && ep !== '-' ? sqNum(ep) : -1; this.half = +half || 0;
    return this;
  }
  attacked(s, by) { // greift Farbe "by" (1/-1) das Feld an?
    const b = this.b; let t;
    t = s - 16 * by; if (!((t - 1) & 0x88) && b[t - 1] === by * P) return true; if (!((t + 1) & 0x88) && b[t + 1] === by * P) return true;
    for (let i = 0; i < 8; i++) { t = s + KN[i]; if (!(t & 0x88) && b[t] === by * N) return true; }
    for (let i = 0; i < 8; i++) {
      const d = AL[i]; t = s + d; let n = 1;
      while (!(t & 0x88)) { const p = b[t] * by; if (b[t]) { if (p === Q || (p === K && n === 1) || (p === R && i < 4) || (p === B && i > 3)) return true; break; } t += d; n++; }
    }
    return false;
  }
  inCheck() { return this.attacked(this.k[this.side > 0 ? 0 : 1], -this.side); }
  moves(capsOnly) {
    const out = [], b = this.b, me = this.side;
    for (let s = 0; s < 120; s++) {
      if (s & 0x88) { s += 7; continue; }
      const p = b[s] * me; if (p <= 0) continue;
      if (p === P) {
        const d = 16 * me, last = me > 0 ? 7 : 0, t = s + d;
        const push = (to, fl) => { if (to >> 4 === last) { out.push(s | to << 7 | Q << 14 | fl); if (!capsOnly) out.push(s | to << 7 | N << 14 | fl, s | to << 7 | R << 14 | fl, s | to << 7 | B << 14 | fl); } else out.push(s | to << 7 | fl); };
        if (!b[t] && (!capsOnly || t >> 4 === last)) { push(t, 0); if (!capsOnly && s >> 4 === (me > 0 ? 1 : 6) && !b[t + d]) out.push(s | (t + d) << 7 | DBL); }
        for (const c of [t - 1, t + 1]) if (!(c & 0x88)) { if (b[c] * me < 0) push(c, CAP); else if (c === this.ep) out.push(s | c << 7 | CAP | EPF); }
      } else {
        const ds = DIRS[p], slide = p > N && p < K;
        for (let i = 0; i < ds.length; i++) { let t = s + ds[i]; while (!(t & 0x88)) { const q = b[t] * me; if (q > 0) break; if (q < 0) { out.push(s | t << 7 | CAP); break; } if (!capsOnly) out.push(s | t << 7); if (!slide) break; t += ds[i]; } }
        if (p === K && !capsOnly) {
          const r = me > 0 ? 0 : 0x70, sh = me > 0 ? 0 : 2;
          if (s === r + 4 && this.cr >> sh & 3 && !this.attacked(s, -me)) {
            if (this.cr >> sh & 1 && !b[r + 5] && !b[r + 6] && !this.attacked(r + 5, -me)) out.push(s | (r + 6) << 7 | CAS);
            if (this.cr >> sh & 2 && !b[r + 3] && !b[r + 2] && !b[r + 1] && !this.attacked(r + 3, -me)) out.push(s | (r + 2) << 7 | CAS);
          }
        }
      }
    }
    return out;
  }
  make(m) { // false = König stünde im Schach (Zug wird zurückgenommen)
    const f = m & 127, t = m >> 7 & 127, pr = m >> 14 & 7, me = this.side, p = this.b[f], cs = m & EPF ? t - 16 * me : t, cap = this.b[cs];
    this.undo.push(m, cap, this.cr, this.ep, this.half, this.lo, this.hi, this.mg, this.eg, this.ph); this.keys.push(this.key());
    if (cap) this.del(cs);
    this.del(f); this.put(pr ? pr * me : p, t);
    if (m & CAS) { const [a, c] = t > f ? [t + 1, t - 1] : [t - 2, t + 1]; const r = this.b[a]; this.del(a); this.put(r, c); }
    this.cr &= CR[f] & CR[t]; this.ep = m & DBL ? f + 16 * me : -1; this.half = cap || p === me * P ? 0 : this.half + 1; this.side = -me;
    if (this.attacked(this.k[me > 0 ? 0 : 1], -me)) { this.unmake(); return false; }
    return true;
  }
  unmake() {
    const u = this.undo, ph = u.pop(), eg = u.pop(), mg = u.pop(), hi = u.pop(), lo = u.pop(); this.half = u.pop(); this.ep = u.pop(); this.cr = u.pop(); const cap = u.pop(), m = u.pop();
    this.keys.pop(); this.side = -this.side;
    const f = m & 127, t = m >> 7 & 127, me = this.side, b = this.b, p = m >> 14 & 7 ? me * P : b[t];
    b[t] = 0; b[f] = p; if (p === K) this.k[0] = f; else if (p === -K) this.k[1] = f;
    if (cap) b[m & EPF ? t - 16 * me : t] = cap;
    if (m & CAS) { const [a, c] = t > f ? [t + 1, t - 1] : [t - 2, t + 1]; b[a] = b[c]; b[c] = 0; }
    this.mg = mg; this.eg = eg; this.ph = ph; this.lo = lo; this.hi = hi;
  }
  repeated() { const k = this.key(), a = this.keys; for (let i = a.length - 2, n = this.half; i >= 0 && n > 0; i -= 2, n -= 2) if (a[i] === k) return true; return false; }
  eval() {
    const ph = this.ph > 24 ? 24 : this.ph; let e = (this.mg * ph + this.eg * (24 - ph)) / 24;
    if (ph < 8 && (e > 350 || e < -350)) { // Mattführung: König an den Rand treiben, eigenen König heran
      const s = e > 0 ? 1 : -1, l = this.k[s > 0 ? 1 : 0], w = this.k[s > 0 ? 0 : 1], ed = Math.max(3 - (l & 7), (l & 7) - 4) + Math.max(3 - (l >> 4), (l >> 4) - 4);
      e += s * (ed * 12 + (14 - Math.abs((l & 7) - (w & 7)) - Math.abs((l >> 4) - (w >> 4))) * 5);
    }
    return (e * this.side | 0) + 8;
  }
}

const uci = (m) => sqName(m & 127) + sqName(m >> 7 & 127) + (m >> 14 & 7 ? CH[m >> 14 & 7] : '');
export function setup(fen, moves = []) {
  const pos = new Position().load(fen);
  for (const u of moves) { const m = pos.moves(false).find((x) => uci(x) === u); if (m === undefined || !pos.make(m)) throw new Error('bad move ' + u); }
  return pos;
}
export function perft(pos, d) { if (!d) return 1; let n = 0; for (const m of pos.moves(false)) if (pos.make(m)) { n += perft(pos, d - 1); pos.unmake(); } return n; }

// Suche: liefert [{ cp | mate, pv, depth }] aus Sicht der Seite am Zug
export function think({ fen, moves = [], depth = 30, movetime = 1000, multipv = 1 }) {
  const pos = setup(fen, moves), t0 = Date.now(), base = pos.undo.length;
  let nodes = 0, stop = false;
  const killers = new Int32Array(256), hist = new Int32Array(13 * 128);
  const check = () => { if (!(++nodes & 1023) && Date.now() - t0 > movetime) stop = true; };
  const score = (m, tt, ply) => {
    if (m === tt) return 1e9;
    if (m & CAP) return 1e7 + VAL[Math.abs(pos.b[m >> 7 & 127]) || P] * 16 - VAL[Math.abs(pos.b[m & 127])];
    if (m >> 14 & 7) return 9e6;
    if (m === killers[ply * 2]) return 8e6; if (m === killers[ply * 2 + 1]) return 7e6;
    return hist[(pos.b[m & 127] + 6) * 128 + (m >> 7 & 127)];
  };
  const order = (ms, tt, ply) => { const s = new Map(ms.map((m) => [m, score(m, tt, ply)])); return ms.sort((a, b) => s.get(b) - s.get(a)); };
  function quiesce(a, b, ply) {
    check(); if (stop) return 0;
    const st = pos.eval(); if (st >= b || ply > 60) return st; if (st > a) a = st;
    for (const m of order(pos.moves(true), 0, 0)) {
      if (st + VAL[Math.abs(pos.b[m >> 7 & 127]) || P] + (m >> 14 & 7 ? 800 : 0) + 180 < a) continue;
      if (!pos.make(m)) continue; const s = -quiesce(-b, -a, ply + 1); pos.unmake();
      if (stop) return 0; if (s >= b) return s; if (s > a) a = s;
    }
    return a;
  }
  function search(d, a, b, ply, nullOk) {
    if (ply && (pos.half >= 100 || pos.repeated())) return 0;
    const chk = pos.inCheck(); if (chk) d++;
    if (d <= 0) return quiesce(a, b, ply);
    check(); if (stop) return 0;
    const key = pos.key(), i = pos.hi & (TT_SIZE - 1); let tt = 0;
    if (ttKey[i] === key) {
      tt = ttMove[i]; const inf = ttInfo[i], td = inf >> 2 & 255, ty = inf & 3; let s = inf >> 10;
      if (s > MATE - 500) s -= ply; else if (s < -MATE + 500) s += ply;
      if (ply && td >= d && (ty === 0 || (ty === 1 && s >= b) || (ty === 2 && s <= a)) && b - a === 1) return s;
    }
    if (nullOk && !chk && d > 2 && b - a === 1 && pos.ph > 3 && pos.eval() >= b) {
      const ep = pos.ep; pos.keys.push(pos.key()); pos.ep = -1; pos.side = -pos.side;
      const s = -search(d - 3, -b, -b + 1, ply + 1, false); pos.side = -pos.side; pos.ep = ep; pos.keys.pop();
      if (stop) return 0; if (s >= b) return s > MATE - 500 ? b : s;
    }
    let best = -INF, bm = 0, n = 0; const a0 = a;
    for (const m of order(pos.moves(false), tt, ply)) {
      if (!pos.make(m)) continue; n++; let s;
      if (n === 1) s = -search(d - 1, -b, -a, ply + 1, true);
      else {
        const red = n > 4 && d > 2 && !chk && !(m & CAP) && !(m >> 14 & 7) ? 1 + (n > 12) : 0;
        s = -search(d - 1 - red, -a - 1, -a, ply + 1, true);
        if (s > a && (red || s < b)) s = -search(d - 1, -b, -a, ply + 1, true);
      }
      pos.unmake(); if (stop) return 0;
      if (s > best) { best = s; bm = m; }
      if (s > a) a = s;
      if (a >= b) { if (!(m & CAP)) { if (killers[ply * 2] !== m) { killers[ply * 2 + 1] = killers[ply * 2]; killers[ply * 2] = m; } hist[(pos.b[m & 127] + 6) * 128 + (m >> 7 & 127)] += d * d; } break; }
    }
    if (!n) return chk ? -MATE + ply : 0;
    const st = best > MATE - 500 ? best + ply : best < -MATE + 500 ? best - ply : best;
    ttKey[i] = key; ttMove[i] = bm; ttInfo[i] = st << 10 | Math.min(d, 255) << 2 | (best >= b ? 1 : best > a0 ? 0 : 2);
    return best;
  }
  const pvFrom = (first) => {
    const pv = [uci(first)]; pos.make(first); let made = 1; const seen = new Set();
    while (made < 12) { const i = pos.hi & (TT_SIZE - 1), k = pos.key(); if (ttKey[i] !== k || seen.has(k)) break; seen.add(k); const m = ttMove[i]; if (!m || !pos.moves(false).includes(m) || !pos.make(m)) break; pv.push(uci(m)); made++; }
    while (made--) pos.unmake(); return pv;
  };
  let root = pos.moves(false).filter((m) => pos.make(m) && (pos.unmake(), true));
  if (!root.length) return [];
  let lines = [];
  for (let d = 1; d <= depth && !stop; d++) {
    const cur = [], used = new Set();
    for (let k = 0; k < Math.min(multipv, root.length) && !stop; k++) {
      let a = -INF, bm = 0;
      for (const m of root) {
        if (used.has(m)) continue;
        pos.make(m); let s = a === -INF ? -search(d - 1, -INF, INF, 1, true) : -search(d - 1, -a - 1, -a, 1, true);
        if (!stop && a !== -INF && s > a) s = -search(d - 1, -INF, -a, 1, true);
        pos.unmake(); if (stop) break;
        if (s > a) { a = s; bm = m; }
      }
      if (stop || !bm) break;
      used.add(bm); cur.push({ m: bm, s: a });
    }
    while (pos.undo.length > base) pos.unmake();
    if (stop && !(d === 1 && !lines.length)) break;
    if (!cur.length) cur.push({ m: root[0], s: 0 });
    lines = cur.map(({ m, s }) => ({ depth: d, pv: pvFrom(m), ...(Math.abs(s) > MATE - 500 ? { mate: s > 0 ? Math.ceil((MATE - s) / 2) : -Math.ceil((MATE + s) / 2) } : { cp: Math.round(s) }) }));
    root = [...cur.map((c) => c.m), ...root.filter((m) => !used.has(m))];
    if (Math.abs(cur[0].s) > MATE - 500 && MATE - Math.abs(cur[0].s) <= d) break;
    if (root.length === 1 && d > 4) break;
  }
  return lines;
}
