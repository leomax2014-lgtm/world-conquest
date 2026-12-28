// Kleine DOM-Hilfen. Text wird immer als Textknoten gesetzt – nie als HTML.
export function h(tag, props, ...kids) {
  const [name, ...cls] = tag.split('.'); const el = document.createElement(name || 'div');
  if (cls.length) el.className = cls.join(' ');
  if (props && (typeof props !== 'object' || props instanceof Node || Array.isArray(props))) { kids.unshift(props); props = null; }
  for (const [k, v] of Object.entries(props ?? {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'class') el.className = `${el.className} ${v}`.trim();
    else if (k === 'style' && typeof v === 'object') for (const [a, b] of Object.entries(v)) a.startsWith('--') ? el.style.setProperty(a, b) : (el.style[a] = b);
    else if (k === 'data') Object.assign(el.dataset, v);
    else if (k in el && !['list', 'form', 'type', 'role'].includes(k) && typeof v !== 'string') el[k] = v;
    else if (k === 'value') el.value = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  add(el, kids); return el;
}
export function add(el, kids) { for (const k of [kids].flat(9)) if (k !== null && k !== undefined && k !== false) el.append(k instanceof Node ? k : String(k)); return el; }
export const put = (el, ...kids) => add(el, kids);
export function set(el, ...kids) { el.replaceChildren(); return add(el, kids); }
export function svg(markup) { const t = document.createElement('template'); t.innerHTML = markup.trim(); return t.content.firstChild; } // nur für eigene, konstante Vorlagen
