// Petits outils d'interface : construction du DOM (pas d'innerHTML pour les
// données), icônes, toast, feuille de choix wilaya/commune.
import { loadGeo, wilayaName, communeName } from './geo.js';

export function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'html') el.innerHTML = v;            // réservé aux icônes internes
    else if (k === 'value') el.value = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const k of kids.flat(Infinity)) {
    if (k == null || k === false) continue;
    el.append(k instanceof Node ? k : document.createTextNode(String(k)));
  }
  return el;
}

const P = {
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2"/>',
  wrench: '<path d="M14 7a4 4 0 0 0 5 5l-8 8a2 2 0 0 1-3-3l8-8a4 4 0 0 1 3-5z"/>',
  bolt: '<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>',
  drop: '<path d="M12 3s6 7 6 11a6 6 0 0 1-12 0c0-4 6-11 6-11z"/>',
  truck: '<path d="M2 16V8h11v8M13 11h4l3 3v2h-7"/><circle cx="6" cy="17" r="2"/><circle cx="17" cy="17" r="2"/>',
  car: '<path d="M3 13l2-5h14l2 5v5H3z"/><path d="M7 18v2M17 18v2M3 13h18"/>',
  home: '<path d="M3 11l9-7 9 7v9h-6v-6H9v6H3z"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  pin: '<path d="M12 21s7-6 7-12a7 7 0 0 0-14 0c0 6 7 12 7 12z"/><circle cx="12" cy="9" r="2.5"/>',
  back: '<path d="M9 6l6 6-6 6"/>',
  chev: '<path d="M15 6l-6 6 6 6"/>',
  phone: '<path d="M5 4h4l2 5-3 2a11 11 0 0 0 5 5l2-3 5 2v4a2 2 0 0 1-2 2A17 17 0 0 1 3 6a2 2 0 0 1 2-2z"/>',
  wa: '<path d="M4 20l1.3-4A8 8 0 1 1 8 18.7z"/><path d="M9 9.5c0 3 2.5 5.5 5.5 5.5l1-1.5-2-1-1 .8a4 4 0 0 1-1.8-1.8l.8-1-1-2z"/>',
  flag: '<path d="M5 21V4h12l-2 4 2 4H5"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4-6 8-6s7 2 8 6"/>',
  store: '<path d="M4 10v10h16V10M3 10l2-6h14l2 6M9 20v-6h6v6"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/>',
};
export function icon(name, size = 22, color = 'currentColor') {
  const s = h('span', { 'aria-hidden': 'true', style: 'display:inline-flex' });
  s.innerHTML = `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${P[name] || ''}</svg>`;
  return s;
}
export function verifiedBadge(size = 18) {
  const s = h('span', { class: 'verified', role: 'img', 'aria-label': 'موثّق', title: 'موثّق' });
  s.innerHTML = `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2l3 2.5 4-.5.5 4L22 12l-2.5 3.5.5 4-4 .5L12 22l-3-2-4 .5-.5-4L2 12l2.5-3.5L4 4.5l4 .5z"/><path d="M8 12l3 3 5-5" stroke="#fff" stroke-width="2" fill="none"/></svg>`;
  return s;
}
export function initials(name) {
  const w = String(name).replace(/[^\p{L}\p{N} ]/gu, '').trim().split(/\s+/);
  return ((w[0] || '')[0] || '').toUpperCase() + ((w[1] || '')[0] || '').toUpperCase();
}

export function toast(msg, ms = 2600) {
  const t = h('div', { class: 'toast', role: 'status' }, msg);
  document.body.append(t);
  setTimeout(() => t.remove(), ms);
}

// Numéros algériens : 0661…/+213661… -> +213661…
export function normalizeMobile(v) {
  const d = String(v).replace(/[^\d+]/g, '');
  const m = d.match(/^(?:\+?213|0)?([5-7]\d{8})$/);
  return m ? '+213' + m[1] : null;
}
export function normalizePhone(v) {
  const d = String(v).replace(/[^\d+]/g, '');
  const m = d.match(/^(?:\+?213|0)?(\d{8,9})$/);
  return m ? '+213' + m[1] : null;
}
export function displayPhone(p) {
  if (!p) return '';
  const d = '0' + p.replace('+213', '');
  return d.replace(/^(\d{4})(\d{2})(\d{2})(\d{2})$/, '$1 $2 $3 $4');
}
export function openWhatsApp(phone, text) {
  location.href = `https://wa.me/${phone.replace('+', '')}?text=${encodeURIComponent(text)}`;
}

// Ouvert maintenant ? (heure d'Alger)
export function openNow(s) {
  if (!s.opens_at || !s.closes_at) return null;
  const now = new Date(new Date().toLocaleString('en-US', { timeZone: 'Africa/Algiers' }));
  const t = now.getHours() * 60 + now.getMinutes();
  const m = (x) => { const [a, b] = x.split(':'); return +a * 60 + +b; };
  return t >= m(s.opens_at) && t < m(s.closes_at);
}

export function placeLabel(w, c) {
  if (!w) return 'كل الولايات';
  return c ? `${communeName(c)}، ${wilayaName(w)}` : `ولاية ${wilayaName(w)}`;
}

// ---------------------------------------------------------------------
// Feuille : choisir une wilaya puis une commune (groupées par daïra)
// ---------------------------------------------------------------------
const norm = (s) => String(s).toLowerCase().replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/[\u064B-\u0652]/g, '');

export async function pickPlace({ allowAll = true, requireCommune = false } = {}) {
  const geo = await loadGeo();
  return new Promise((resolve) => {
    let step = 'w', wil = null, q = '';
    const body = h('div', { class: 'sheet-body' });
    const title = h('h2', {}, '');
    const sub = h('span', { class: 'muted' }, '');
    const input = h('input', { placeholder: '', 'aria-label': 'بحث', oninput: (e) => { q = e.target.value; render(); } });
    const back = h('button', { class: 'iconbtn', 'aria-label': 'رجوع', onclick: () => {
      if (step === 'c') { step = 'w'; q = ''; input.value = ''; render(); } else close(undefined);
    } }, icon('back', 20));
    const sheet = h('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true' },
      h('div', { class: 'sheet-head' },
        h('div', { class: 'row' }, back, h('div', { class: 'grow' }, title, h('br'), sub)),
        h('label', { class: 'search' }, icon('search', 18, '#586968'), input)),
      body);
    const bg = h('div', { class: 'sheet-bg', onclick: (e) => { if (e.target === bg) close(undefined); } }, sheet);
    function close(v) { bg.remove(); document.removeEventListener('keydown', esc); resolve(v); }
    const esc = (e) => { if (e.key === 'Escape') close(undefined); };
    document.addEventListener('keydown', esc);

    function render() {
      body.replaceChildren();
      const nq = norm(q.trim());
      if (step === 'w') {
        title.textContent = 'اختار الولاية'; sub.textContent = '69 ولاية'; input.placeholder = 'ابحث بالاسم ولا بالرقم…';
        if (allowAll && !nq) body.append(h('button', { class: 'li', onclick: () => close({ wilaya: null, commune: null }) },
          h('span', { class: 'code' }, icon('pin', 18)), h('b', { class: 'grow' }, 'كل الولايات')));
        for (const [code, ar, fr] of geo.w) {
          if (nq && !norm(ar).includes(nq) && !norm(fr).includes(nq) && String(code) !== nq) continue;
          const n = geo.byWilaya[code].length;
          body.append(h('button', { class: 'li', onclick: () => { wil = code; step = 'c'; q = ''; input.value = ''; render(); body.scrollTop = 0; } },
            h('span', { class: 'code' + (code > 58 ? ' new' : '') }, String(code).padStart(2, '0')),
            h('span', { class: 'grow' }, h('b', {}, ar), h('br'), h('span', { class: 'muted' }, fr)),
            h('span', { class: 'muted' }, `${n} بلدية`), icon('chev', 16, '#8CA0A0')));
        }
      } else {
        const list = geo.byWilaya[wil];
        title.textContent = 'ولاية ' + wilayaName(wil);
        sub.textContent = `${new Set(list.map((c) => c[4])).size} دائرة · ${list.length} بلدية`;
        input.placeholder = 'ابحث عن البلدية…';
        if (!requireCommune && !nq) body.append(h('button', { class: 'li', onclick: () => close({ wilaya: wil, commune: null }) },
          h('span', { class: 'code' }, icon('pin', 18)), h('b', { class: 'grow' }, 'كل ولاية ' + wilayaName(wil))));
        let daira = null;
        for (const c of list) {
          if (nq && !norm(c[2]).includes(nq) && !norm(c[3]).includes(nq) && !norm(c[4]).includes(nq)) continue;
          if (c[4] !== daira) { daira = c[4]; body.append(h('div', { class: 'group' }, 'دائرة ' + daira)); }
          body.append(h('button', { class: 'li', onclick: () => close({ wilaya: wil, commune: c[0] }) },
            h('span', { class: 'grow' }, h('span', {}, c[2]), h('br'), h('span', { class: 'muted' }, c[3]))));
        }
        if (!body.querySelector('.li')) body.append(h('p', { class: 'empty' }, 'ما لقينا حتى بلدية بهذا الاسم'));
      }
    }
    render();
    document.body.append(bg);
    input.focus({ preventScroll: true });
  });
}
