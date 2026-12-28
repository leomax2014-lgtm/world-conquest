// Figurensets als SVG. Drei Formfamilien (Staunton, Minimal, Kristall), fünf Materialien.
const TYPES = ['k', 'q', 'r', 'b', 'n', 'p'];

// ── Formen (viewBox 100×100). body = Silhouetten, det = Zierlinien, hi = Glanzkante ──
const BASE = 'M24 90 Q23 82 30 80 L70 80 Q77 82 76 90 Q76 93 73 93 L27 93 Q24 93 24 90 Z';
const STAUNTON = {
  p: { body: ['M42 47 C42 60 37 68 32 80 L68 80 C63 68 58 60 58 47 Z', 'M36 44 Q36 40.500 40 40.500 L60 40.500 Q64 40.500 64 44 Q64 48.500 60 48.500 L40 48.500 Q36 48.500 36 44 Z', 'M50 16 A13.500 13.500 0 1 1 49.900 16 Z', BASE], det: ['M31 85.500 H69'], hi: ['M42.500 24 Q45 19.500 50 19', 'M44.500 53 Q43.500 64 39 74'] },
  r: { body: ['M37 42 L34 80 L66 80 L63 42 Z', 'M29 17 H39 V24 H45 V17 H55 V24 H61 V17 H71 V34 L64 43 H36 L29 34 Z', BASE], det: ['M31 34 H69', 'M31 85.500 H69'], hi: ['M32.500 20 V32', 'M41 48 L39 74'] },
  b: { body: ['M42 54 C42 64 38 70 33 80 L67 80 C62 70 58 64 58 54 Z', 'M50 17 C61 25 67 35 62 47 Q60 51 50 51 Q40 51 38 47 C33 35 39 25 50 17 Z', 'M35 53 Q35 49.500 39 49.500 L61 49.500 Q65 49.500 65 53 Q65 57 61 57 L39 57 Q35 57 35 53 Z', 'M50 8 A5 5 0 1 1 49.900 8 Z', BASE], det: ['M52 38 L60 27', 'M31 85.500 H69'], hi: ['M41 41 Q40 31 47 24', 'M44.500 61 Q43 68 39 76'] },
  q: { body: ['M40 50 C41 62 37 70 31 80 L69 80 C63 70 59 62 60 50 Z', 'M23 23 L36 43 Q50 48 64 43 L77 23 L64.500 32 L59 17 L50 30 L41 17 L35.500 32 Z', 'M34 46.500 Q34 42.500 38 42.500 L62 42.500 Q66 42.500 66 46.500 Q66 51 62 51 L38 51 Q34 51 34 46.500 Z', 'M23 17.500 A4.300 4.300 0 1 1 22.900 17.500 Z', 'M41 11 A4.300 4.300 0 1 1 40.900 11 Z', 'M59 11 A4.300 4.300 0 1 1 58.900 11 Z', 'M77 17.500 A4.300 4.300 0 1 1 76.900 17.500 Z', BASE], det: ['M36 38 Q50 43 64 38', 'M31 85.500 H69'], hi: ['M30 29 L38 40', 'M43.500 56 Q43 67 37 76'] },
  k: { body: ['M40 52 C41 63 37 70 31 80 L69 80 C63 70 59 63 60 52 Z', 'M46.500 6 H53.500 V11.500 H59.500 V18 H53.500 V27 H46.500 V18 H40.500 V11.500 H46.500 Z', 'M37 46 L31 31 Q31 25 40 24 Q50 22 60 24 Q69 25 69 31 L63 46 Z', 'M34 49 Q34 45 38 45 L62 45 Q66 45 66 49 Q66 53.500 62 53.500 L38 53.500 Q34 53.500 34 49 Z', BASE], det: ['M34 35 Q50 31 66 35', 'M31 85.500 H69'], hi: ['M36 30 L41 42', 'M43.500 58 Q43 68 37 76'] },
  n: { body: ['M31 80 C31 68 43 62 46 51 C41 55 37 55 33.500 59.500 C31 64 24 63.500 21.500 59 C19 54.500 20 51 23 47 C26.500 41 28 35 32 29 C34 25 37 22 41 20 L41.500 9 C46 11.500 49 14.500 51 18 C67 21 76 37 76 56 C76 66 73 73 70 80 Z', BASE], det: ['M54 25 C65 31 70 43 69 58', 'M51 34 C60 40 63 49 62 61', 'M46 51 Q51 47 52 41', 'M31 85.500 H69'], hi: ['M27 48 C30 42 32 36 36 31'], eye: [39.5, 32.5], nose: [25.500, 54] },
};
const MB = 'M26 92 Q26 78 36 78 L64 78 Q74 78 74 92 Z';
const MINIMAL = {
  p: { body: ['M50 24 A14.500 14.500 0 1 1 49.900 24 Z M41 50 H59 L65 82 H35 Z', MB] },
  r: { body: ['M30 20 Q30 17 33 17 H40 V27 H46 V17 H54 V27 H60 V17 H67 Q70 17 70 20 V42 H63 L66 82 H34 L37 42 H30 Z', MB] },
  b: { body: ['M50 10 C66 26 68 40 59 52 L65 82 H35 L41 52 C32 40 34 26 50 10 Z', MB], cut: ['M50 42 L61 26'] },
  q: { body: ['M24 20 L38 34 L50 13 L62 34 L76 20 L66 54 H63 L66 82 H34 L37 54 H34 Z', MB], cut: ['M35 54 H65'] },
  k: { body: ['M45.500 8 H54.500 V15 H62 V24 H54.500 V31 H66 Q71 31 70 36 L66 55 H63 L66 82 H34 L37 55 H34 L30 36 Q29 31 34 31 H45.500 V24 H38 V15 H45.500 Z', MB], cut: ['M35 55 H65'] },
  n: { body: ['M34 82 C34 70 46 64 47 53 L33 61 Q29 63 26 60 L22 54 Q20 51 22 48 L35 27 L40 11 L51 21 C68 23 74 38 72 56 L67 82 Z', MB], eye: [41, 34] },
};
const CB = 'M22 92 L28 79 H72 L78 92 Z';
const CRYSTAL = {
  p: { body: ['M50 14 L63 24 L63 38 L50 47 L37 38 L37 24 Z', 'M43 45 H57 L67 79 H33 Z', CB], facet: ['M50 14 L63 24 L50 31 L37 24 Z', 'M50 45 H57 L67 79 H50 Z'] },
  r: { body: ['M28 16 H39 L42 24 H46 V16 H54 V24 H58 L61 16 H72 L67 42 H33 Z', 'M37 42 H63 L68 79 H32 Z', CB], facet: ['M50 24 H58 L61 16 H72 L67 42 H50 Z', 'M50 42 H63 L68 79 H50 Z'] },
  b: { body: ['M50 7 L64 34 L58 50 H42 L36 34 Z', 'M41 50 H59 L68 79 H32 Z', CB], facet: ['M50 7 L64 34 L58 50 H50 Z', 'M50 50 H59 L68 79 H50 Z'], cut: ['M50 37 L59 25'] },
  q: { body: ['M20 18 L35 32 L38 12 L50 29 L62 12 L65 32 L80 18 L67 50 H33 Z', 'M37 50 H63 L69 79 H31 Z', CB], facet: ['M50 29 L62 12 L65 32 L80 18 L67 50 H50 Z', 'M50 50 H63 L69 79 H50 Z'] },
  k: { body: ['M50 4 L58 14 L50 24 L42 14 Z', 'M30 26 L50 33 L70 26 L64 51 H36 Z', 'M37 51 H63 L69 79 H31 Z', CB], facet: ['M50 4 L58 14 L50 24 Z', 'M50 33 L70 26 L64 51 H50 Z', 'M50 51 H63 L69 79 H50 Z'] },
  n: { body: ['M33 79 L47 56 L34 62 L22 58 L21 49 L35 28 L41 9 L51 20 L68 29 L75 50 L69 79 Z', CB], facet: ['M51 20 L68 29 L75 50 L69 79 H54 L60 48 Z', 'M21 49 L35 28 L47 45 L34 62 Z'], eye: [42, 34] },
};

const grad = (id, stops, dir = 'x1="0" y1="0" x2="1" y2="0"') => `<linearGradient id="${id}" ${dir}>${stops.map(([o, c, a]) => `<stop offset="${o}" stop-color="${c}"${a !== undefined ? ` stop-opacity="${a}"` : ''}/>`).join('')}</linearGradient>`;
const paths = (ds, attr) => (ds ?? []).map((d) => `<path d="${d}" ${attr}/>`).join('');
const SHADOW = '<ellipse cx="50" cy="92" rx="31" ry="5.500" fill="#000" opacity=".3"/>';

const halo = (s, m) => (m.halo ? paths(s.body, `fill="none" stroke="${m.halo}" stroke-width="5.200" stroke-linejoin="round" opacity=".55"`) : '');

function staunton(t, m) {
  const s = STAUNTON[t];
  return `<defs>${grad('g', m.fill)}${m.shade ? grad('v', [[0, m.shade, 0], [1, m.shade, 0.55]], 'x1="0" y1="0" x2="0" y2="1"') : ''}</defs>${SHADOW}${halo(s, m)}
  <g stroke="${m.line}" stroke-width="${m.w ?? 2.4}" stroke-linejoin="round">${paths(s.body, 'fill="url(#g)"')}</g>
  ${m.shade ? paths(s.body, 'fill="url(#v)"') : ''}
  <g fill="none" stroke-linecap="round"><g stroke="${m.det}" stroke-width="2">${paths(s.det, '')}</g><g stroke="${m.hi}" stroke-width="2.600" opacity="${m.ho ?? 0.8}">${paths(s.hi, '')}</g></g>
  ${s.eye ? `<circle cx="${s.eye[0]}" cy="${s.eye[1]}" r="2.800" fill="${m.eye ?? m.det}"/><circle cx="${s.nose[0]}" cy="${s.nose[1]}" r="1.600" fill="${m.eye ?? m.det}"/>` : ''}`;
}
function minimal(t, m) {
  const s = MINIMAL[t];
  return `${SHADOW}<g fill="${m.fill}" stroke="${m.line}" stroke-width="5" stroke-linejoin="round" paint-order="stroke">${paths(s.body, '')}</g><g fill="${m.fill}">${paths(s.body, '')}</g>
  <g stroke="${m.cut}" stroke-width="4" stroke-linecap="round" fill="none">${paths(s.cut, '')}<path d="M34 81 H66"/></g>${s.eye ? `<circle cx="${s.eye[0]}" cy="${s.eye[1]}" r="3.500" fill="${m.cut}"/>` : ''}`;
}
function neon(t, m) {
  const s = STAUNTON[t], all = s.body.join(' ');
  return `${paths(s.body, `fill="none" stroke="${m.glow}" stroke-width="11" stroke-linejoin="round" opacity=".16"`)}${paths(s.body, `fill="none" stroke="${m.glow}" stroke-width="6.500" stroke-linejoin="round" opacity=".32"`)}
  <defs>${grad('g', m.fill, 'x1="0" y1="0" x2="0" y2="1"')}</defs><path d="${all}" fill="url(#g)" stroke="${m.glow}" stroke-width="3" stroke-linejoin="round"/>
  <g fill="none" stroke="${m.core}" stroke-width="1.300" stroke-linejoin="round" stroke-linecap="round"><path d="${all}"/>${paths(s.det, `stroke="${m.glow}" stroke-width="2"`)}</g>
  ${s.eye ? `<circle cx="${s.eye[0]}" cy="${s.eye[1]}" r="3" fill="${m.core}"/>` : ''}`;
}
function crystal(t, m) {
  const s = CRYSTAL[t];
  return `<defs>${grad('g', m.fill, 'x1="0" y1="0" x2="0" y2="1"')}${grad('f', m.facet, 'x1="0" y1="0" x2="0" y2="1"')}</defs>${SHADOW}${halo(s, m)}
  <g fill="url(#g)" stroke="${m.line}" stroke-width="2.600" stroke-linejoin="round">${paths(s.body, '')}</g>${paths(s.facet, 'fill="url(#f)"')}<path d="M50 79 H72 L78 92 H50 Z" fill="url(#f)"/>
  <g fill="none" stroke="${m.edge}" stroke-width="1.500" stroke-linejoin="round" opacity=".9">${paths(s.facet, '')}</g>
  <g fill="none" stroke="${m.core}" stroke-width="2.600" stroke-linecap="round">${paths(s.cut, '')}<path d="M36 85.500 H64"/></g>${s.eye ? `<path d="M${s.eye[0] - 4} ${s.eye[1] + 1} l7 -3" stroke="${m.core}" stroke-width="3" stroke-linecap="round"/>` : ''}`;
}

export const PIECE_SETS = {
  classic: { name: 'Klassisch', note: 'Elfenbein und Ebenholz', draw: staunton,
    w: { fill: [[0, '#fffaf0'], [0.45, '#f6ead2'], [1, '#dcc59d']], shade: '#b08d55', line: '#4a3317', det: '#8a6a3c', hi: '#ffffff', eye: '#4a3317' },
    b: { fill: [[0, '#6b5648'], [0.4, '#3a2b23'], [1, '#17100c']], shade: '#000000', line: '#0c0705', halo: '#f0dcb8', det: '#b98f5a', hi: '#d8b88f', ho: 0.55, eye: '#e6c18b' } },
  minimal: { name: 'Minimal', note: 'Flach und klar', draw: minimal,
    w: { fill: '#ffffff', line: '#2a3142', cut: '#8b95ab' }, b: { fill: '#232a3a', line: '#f1f4fa', cut: '#8e9ab4' } },
  gold: { name: 'Gold', note: 'Poliertes Gold gegen Onyx', draw: staunton,
    w: { fill: [[0, '#b77f1f'], [0.22, '#ffe9a3'], [0.42, '#f0bd4a'], [0.72, '#c68a22'], [0.88, '#ffdc85'], [1, '#9a6413']], shade: '#7a4806', line: '#4d2d04', det: '#fff2c4', hi: '#fffdf0', eye: '#4d2d04' },
    b: { fill: [[0, '#1b1c22'], [0.25, '#5a5d69'], [0.5, '#25262d'], [1, '#08090b']], shade: '#000000', line: '#d9a441', w: 2, det: '#e9b955', hi: '#aeb4c4', ho: 0.5, eye: '#ffd573' } },
  neon: { name: 'Neon', note: 'Cyan gegen Magenta', draw: neon,
    w: { glow: '#27e0ff', core: '#eafdff', fill: [[0, '#0d5a78'], [1, '#062838']] }, b: { glow: '#ff3fd0', core: '#ffe6fa', fill: [[0, '#5b1150'], [1, '#22061f']] } },
  future: { name: 'Kristall', note: 'Facettiertes Titan', draw: crystal,
    w: { fill: [[0, '#ffffff'], [1, '#b9c9de']], facet: [[0, '#c4d5ea'], [1, '#7f97b8']], line: '#1d2c44', edge: '#ffffff', core: '#0fa7d6' },
    b: { fill: [[0, '#4a5170'], [1, '#1c2036']], facet: [[0, '#2a2f4a'], [1, '#0c0e1b']], line: '#05060d', halo: '#b9c4f5', edge: '#8d97c9', core: '#b18cff' } },
};

const cache = new Map();
export function pieceSvg(set, color, type) { const s = PIECE_SETS[set] ?? PIECE_SETS.classic; return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">${s.draw(type, s[color])}</svg>`; }
export function pieceUrl(set, color, type) {
  const k = set + color + type;
  if (!cache.has(k)) cache.set(k, `data:image/svg+xml,${encodeURIComponent(pieceSvg(set, color, type).replace(/\s+/g, ' '))}`);
  return cache.get(k);
}
// Ein <style>-Block je Set hält die 12 Bilder; Figuren bekommen nur Klassen.
export function ensurePieceStyles(set) {
  const id = `ps-${set}`; if (document.getElementById(id)) return;
  const st = document.createElement('style'); st.id = id;
  st.textContent = ['w', 'b'].flatMap((c) => TYPES.map((t) => `.ps-${set} .p-${c}${t},.p-${c}${t}.ps-${set}{background-image:url("${pieceUrl(set, c, t)}")}`)).join('');
  document.head.append(st);
}
