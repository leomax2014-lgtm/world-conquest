import { h, icon, card } from '../kit.js';
import { t } from '../../i18n/i18n.js';
import { topbar } from '../parts.js';
import { miniBoard, Board } from '../board.js';
import { settings } from '../../data/settings.js';
import { BOARDS } from '../../skins/boards.js';
import { PIECE_SETS, pieceUrl } from '../../skins/pieces.js';
import { play } from '../../audio/sound.js';
import { backend } from '../../online/backend.js';

const FEN = 'r1bq1rk1/pp2bppp/2n1pn2/3p4/2PP4/2N2N2/PP2BPPP/R1BQ1RK1 w - - 0 9';
let saveT; const saveProfile = () => { if (!backend.signedIn) return; clearTimeout(saveT); saveT = setTimeout(() => backend.updateProfile({ p_board: settings.board, p_pieces: settings.pieces }).catch(() => {}), 800); };

export function boardGrid(onPick) {
  const el = h('div.skin-grid', { role: 'radiogroup', 'aria-label': t('Brettdesign') });
  for (const [id, b] of Object.entries(BOARDS)) { const m = miniBoard(FEN, { skin: id, pieces: settings.pieces }); m.el.dataset.mini = id; el.append(h('button.skin', { type: 'button', role: 'radio', data: { id }, onclick: () => { settings.board = id; play('move'); saveProfile(); mark(); onPick?.(); } }, m.el, h('span.skin-name', h('b', b.name), h('small', t(b.note))), h('span.tick', icon('check')))); }
  const mark = () => el.querySelectorAll('.skin').forEach((x) => { const on = x.dataset.id === settings.board; x.classList.toggle('on', on); x.setAttribute('aria-checked', on); }); mark(); return el;
}
export function pieceGrid(onPick) {
  const el = h('div.set-grid', { role: 'radiogroup', 'aria-label': t('Figurenset') });
  for (const [id, p] of Object.entries(PIECE_SETS)) el.append(h('button.pset', { type: 'button', role: 'radio', data: { id }, onclick: () => { settings.pieces = id; play('move'); saveProfile(); mark(); onPick?.(); } }, h('span.pset-row', ['wk', 'wn', 'bq', 'bp'].map((x) => h('img', { src: pieceUrl(id, x[0], x[1]), alt: '' }))), h('span.skin-name', h('b', t(p.name)), h('small', t(p.note))), h('span.tick', icon('check'))));
  const mark = () => el.querySelectorAll('.pset').forEach((x) => { const on = x.dataset.id === settings.pieces; x.classList.toggle('on', on); x.setAttribute('aria-checked', on); }); mark(); return el;
}
export const skinChooser = () => h('div.chooser', h('h3', t('Brett')), boardGrid(), h('h3', t('Figuren')), pieceGrid());

export default function skins(el) {
  const big = new Board({}); big.opts.targets = null; big.set({ fen: FEN, last: { from: 'g1', to: 'f3' } }, { animate: false });
  el.append(topbar(t('Brettdesigns')), h('div.skins-layout', h('div.skins-preview', big.el), h('div', card(null, h('h2', t('Brett')), boardGrid()), card(null, h('h2', t('Figuren')), h('p.muted.small', t('Jedes Set passt zu jedem Brett.')), pieceGrid()))));
  return () => big.destroy();
}
