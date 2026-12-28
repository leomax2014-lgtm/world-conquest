import { think } from './mini.js';
self.onmessage = ({ data }) => {
  let lines = [], error = null;
  try { lines = think(data.req); } catch (e) { error = String(e); }
  self.postMessage({ id: data.id, lines, error });
};
