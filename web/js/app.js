import { DEMO } from './config.js';
import * as api from './api.js';
import { loadGeo, wilayaName, communeName } from './geo.js';
import { h, icon, verifiedBadge, initials, toast, normalizeMobile, openWhatsApp, openNow, placeLabel, pickPlace } from './ui.js';
import { adminView } from './admin.js';

const app = document.getElementById('app');
const store = {
  get(k, d) { try { const v = localStorage.getItem('volan:' + k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('volan:' + k, JSON.stringify(v)); } catch { /* indisponible */ } },
};
// Lieu choisi par l'utilisateur (gardé sur cet appareil)
let place = store.get('place', { wilaya: null, commune: null });
const setPlace = (p) => { place = p; store.set('place', p); };

const LOGO = () => h('a', { href: '#/', class: 'logo', 'aria-label': 'volan' }, h('img', { src: 'icons/mark.svg', alt: '' }), 'volan');
const demoBanner = () => DEMO ? h('div', { class: 'demo' }, 'وضع تجريبي: المحلات هنا أمثلة، وكل ما تزيدو يتسجل غير في هذا التيليفون.') : null;

function topBar(...right) {
  return h('header', { class: 'top' }, h('div', { class: 'wrap' }, ...right));
}
function backBar(title, sub) {
  return topBar(
    h('button', { class: 'iconbtn', 'aria-label': 'رجوع', onclick: () => (history.length > 1 ? history.back() : (location.hash = '#/')) }, icon('back', 20)),
    h('div', { class: 'grow' }, h('h1', { style: 'font-size:19px' }, title), sub ? h('span', { class: 'muted' }, sub) : null));
}
function nav(active) {
  const item = (href, ic, label, key) => h('a', { href, class: active === key ? 'on' : '' }, icon(ic, 22), label);
  return h('nav', { class: 'nav', 'aria-label': 'القائمة' }, h('div', { class: 'in-nav' },
    item('#/', 'home', 'الرئيسية', 'home'),
    item('#/search', 'search', 'المحلات', 'search'),
    item('#/join', 'store', 'سجّل محلك', 'join')));
}
function placeChip(onChange) {
  return h('button', { class: 'chip', onclick: async () => { const p = await pickPlace(); if (p) { setPlace(p); onChange(); } } },
    icon('pin', 16, '#0F6B6E'), placeLabel(place.wilaya, place.commune));
}

function shopCard(s) {
  const open = openNow(s);
  return h('a', { class: 'card shop', href: '#/s/' + s.id },
    h('div', { class: 'avatar' }, initials(s.name)),
    h('div', { class: 'grow' },
      h('div', { class: 'row', style: 'gap:6px' }, h('b', { style: 'font-size:15px' }, s.name), s.is_verified ? verifiedBadge(16) : null),
      h('div', { class: 'muted' }, api.TYPE_LABEL[s.type], ' · ', placeLabel(s.wilaya_code, s.commune_id)),
      (s.services || []).length ? h('div', { class: 'tags', style: 'margin-top:6px' }, s.services.slice(0, 3).map((x) => h('span', { class: 'tag' }, x))) : null),
    open === null ? null : h('span', { class: 'tag ' + (open ? 'brand' : '') }, open ? 'مفتوح' : 'مغلوق'));
}

// ---------------------------------------------------------------------
// Accueil
// ---------------------------------------------------------------------
async function homeView() {
  const list = h('div', { style: 'display:flex;flex-direction:column;gap:10px' }, h('p', { class: 'muted' }, '…'));
  const search = h('input', { type: 'search', placeholder: 'واش راك تحوس؟ محل، ماركة، خدمة…', 'aria-label': 'بحث', enterkeyhint: 'search' });
  const form = h('form', { class: 'search', onsubmit: (e) => { e.preventDefault(); location.hash = '#/search?q=' + encodeURIComponent(search.value.trim()); } },
    icon('search', 20, '#586968'), search);
  const chipHolder = h('div');
  const refresh = async () => {
    chipHolder.replaceChildren(placeChip(refresh));
    const shops = await api.listShops({ wilaya: place.wilaya, commune: place.commune });
    list.replaceChildren(...(shops.length ? shops.slice(0, 6).map(shopCard)
      : [h('div', { class: 'card empty' }, 'مازال ما كاين حتى محل هنا. ', h('a', { href: '#/join' }, 'سجّل محلك الأول'))]));
  };
  app.replaceChildren(
    topBar(LOGO(), h('div', { class: 'grow' }), chipHolder),
    h('main', { class: 'wrap' },
      demoBanner(),
      form,
      h('div', { class: 'cats' }, api.CATEGORIES.map((c) =>
        h('a', { class: 'cat', href: '#/c/' + c.key }, h('span', { class: 'ic' }, icon(c.icon, 26)), c.label))),
      h('a', { class: 'hero', href: '#/join' },
        h('b', { style: 'font-size:18px' }, 'عندك محل، ورشة ولا دباناج؟'),
        h('p', {}, 'سجّل نشاطك مجاناً، وخلي الزبائن اللي قراب منك يلقاوك ويتواصلو معاك في واتساب.'),
        h('span', { class: 'btn gold small', style: 'align-self:flex-start' }, 'سجّل محلك')),
      h('div', { class: 'cats' },
        h('div', { class: 'cat soon' }, h('span', { class: 'ic' }, icon('car', 26)), 'سوق السيارات'),
        h('div', { class: 'cat soon' }, h('span', { class: 'ic' }, icon('gear', 26)), 'اطلب قطعة'),
        h('div', { class: 'cat soon' }, h('span', { class: 'ic' }, icon('truck', 26)), 'SOS')),
      h('div', { class: 'spread' }, h('h2', {}, 'محلات قريبة منك'), h('a', { href: '#/search', class: 'muted' }, 'شوف الكل')),
      list),
    nav('home'));
  await refresh();
}

// ---------------------------------------------------------------------
// Liste (catégorie ou recherche)
// ---------------------------------------------------------------------
async function listView(catKey, params) {
  const cat = api.CATEGORIES.find((c) => c.key === catKey);
  let q = params.get('q') || '';
  const list = h('div', { style: 'display:flex;flex-direction:column;gap:10px' });
  const count = h('span', { class: 'muted' });
  const chipHolder = h('div', { class: 'row', style: 'flex-wrap:wrap' });
  const search = h('input', { type: 'search', value: q, placeholder: cat ? `ابحث في ${cat.label}…` : 'ابحث بالاسم، الماركة، الخدمة…', 'aria-label': 'بحث', enterkeyhint: 'search' });
  let timer;
  search.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(() => { q = search.value.trim(); refresh(); }, 300); });
  const refresh = async () => {
    chipHolder.replaceChildren(placeChip(refresh));
    const shops = await api.listShops({ type: cat?.type, service: cat?.service, wilaya: place.wilaya, commune: place.commune, q });
    count.textContent = `${shops.length} نتيجة`;
    list.replaceChildren(...(shops.length ? shops.map(shopCard)
      : [h('div', { class: 'card empty' }, 'ما لقينا والو. جرّب ولاية أخرى ولا كلمة أخرى.')]));
  };
  app.replaceChildren(
    backBar(cat ? cat.label : 'المحلات'),
    h('main', { class: 'wrap' }, demoBanner(),
      h('form', { class: 'search', onsubmit: (e) => e.preventDefault() }, icon('search', 20, '#586968'), search),
      h('div', { class: 'spread' }, chipHolder, count),
      cat ? null : h('div', { class: 'row', style: 'overflow-x:auto;gap:8px' }, api.CATEGORIES.map((c) => h('a', { class: 'chip', href: '#/c/' + c.key }, c.label))),
      list),
    nav('search'));
  await refresh();
}

// ---------------------------------------------------------------------
// Fiche d'un magasin
// ---------------------------------------------------------------------
async function shopView(id) {
  const s = await api.getShop(id);
  if (!s) { app.replaceChildren(backBar('غير موجود'), h('main', { class: 'wrap' }, h('div', { class: 'card empty' }, 'هذا المحل ما راهوش موجود ولا تخبّى.'))); return; }
  const open = openNow(s);
  const contact = async (channel, btn) => {
    btn.disabled = true;
    try {
      const { phone, message } = await api.contactShop(s.id, channel);
      if (channel === 'call') location.href = 'tel:' + phone; else openWhatsApp(phone, message);
    } catch { toast('ما قدرناش نجيبو الرقم. عاود جرّب.'); }
    btn.disabled = false;
  };
  const mapsQ = s.lat && s.lng ? `${s.lat},${s.lng}` : `${s.name} ${s.address || ''} ${communeName(s.commune_id)} ${wilayaName(s.wilaya_code)}`;
  const wa = h('button', { class: 'btn grow', onclick: (e) => contact('whatsapp', e.currentTarget) }, icon('wa', 20), 'واتساب');
  const call = h('button', { class: 'btn light', 'aria-label': 'اتصل', onclick: (e) => contact('call', e.currentTarget) }, icon('phone', 20), 'اتصل');
  app.replaceChildren(
    backBar(api.TYPE_LABEL[s.type]),
    h('main', { class: 'wrap', style: 'padding-bottom:110px' },
      h('div', { class: 'row', style: 'align-items:flex-start;gap:14px' },
        h('div', { class: 'avatar lg' }, initials(s.name)),
        h('div', { class: 'grow', style: 'display:flex;flex-direction:column;gap:4px' },
          h('div', { class: 'row', style: 'gap:6px' }, h('h1', {}, s.name), s.is_verified ? verifiedBadge(20) : null),
          h('span', { class: 'muted' }, api.TYPE_LABEL[s.type]),
          h('span', { class: 'row muted', style: 'gap:4px' }, icon('pin', 15), placeLabel(s.wilaya_code, s.commune_id)),
          s.opens_at ? h('span', { class: 'row', style: 'gap:6px;font-size:13px' }, icon('clock', 15),
            open === null ? '' : h('b', { style: 'color:' + (open ? '#0F6B6E' : '#B42318') }, open ? 'مفتوح' : 'مغلوق'),
            h('span', { class: 'muted' }, ` · ${s.opens_at.slice(0, 5)} – ${s.closes_at.slice(0, 5)}`)) : null)),
      s.is_verified ? h('div', { class: 'card row', style: 'background:#E2F0EF;border-color:#CFE6E5' }, verifiedBadge(20),
        h('span', { style: 'font-size:14px' }, 'محل موثّق: فريق volan تأكد من وجودو ومن الوراق تاعو.')) : null,
      s.description ? h('p', {}, s.description) : null,
      (s.services || []).length ? h('section', { style: 'display:flex;flex-direction:column;gap:8px' }, h('h2', {}, 'الخدمات'),
        h('div', { class: 'tags' }, s.services.map((x) => h('span', { class: 'tag brand' }, x)))) : null,
      (s.brands || []).length ? h('section', { style: 'display:flex;flex-direction:column;gap:8px' }, h('h2', {}, 'الماركات'),
        h('div', { class: 'tags' }, s.brands.map((x) => h('span', { class: 'tag' }, x)))) : null,
      h('a', { class: 'card row', href: 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(mapsQ), target: '_blank', rel: 'noopener', style: 'color:inherit' },
        icon('pin', 22, '#0F6B6E'),
        h('div', { class: 'grow' }, h('b', {}, 'الطريق للمحل'), h('br'), h('span', { class: 'muted' }, [s.address, placeLabel(s.wilaya_code, s.commune_id)].filter(Boolean).join(' · '))),
        icon('chev', 18, '#8CA0A0')),
      h('button', { class: 'row muted', style: 'border:0;background:none;align-self:center;min-height:44px;color:#B42318', onclick: () => reportSheet(s) }, icon('flag', 16, '#B42318'), 'سينيالي هذا المحل')),
    h('div', { class: 'bottom-bar' }, h('div', { class: 'inner' }, wa, call)));
  document.body.classList.add('no-nav');
}

function reportSheet(s) {
  const reasons = [['scam', 'غش ولا سرقة'], ['fake_price', 'معلومات ماشي صحيحة'], ['no_response', 'ما يجاوبش'], ['abuse', 'كلام ماشي لايق'], ['other', 'سبب آخر']];
  let reason = null;
  const details = h('textarea', { class: 'in', placeholder: 'زيد تفاصيل (اختياري)', maxlength: 1000 });
  const send = h('button', { class: 'btn block', disabled: true, onclick: async () => {
    send.disabled = true;
    try { await api.reportShop(s.id, reason, details.value.trim() || null); bg.remove(); toast('وصل البلاغ. الفريق يراجعو، يعطيك الصحة.'); }
    catch (e) { toast(e.message === 'too_many_reports' ? 'وصلنا بزاف تاع البلاغات على هذا المحل، راهو في المراجعة.' : 'ما وصلش البلاغ، عاود جرّب.'); send.disabled = false; }
  } }, 'ابعث البلاغ');
  const opts = reasons.map(([k, label]) => h('label', { class: 'check card' },
    h('input', { type: 'radio', name: 'r', onchange: () => { reason = k; send.disabled = false; } }), label));
  const bg = h('div', { class: 'sheet-bg', onclick: (e) => { if (e.target === bg) bg.remove(); } },
    h('div', { class: 'sheet', style: 'height:auto;max-height:92vh', role: 'dialog', 'aria-modal': 'true' },
      h('div', { class: 'sheet-head' }, h('div', { class: 'spread' }, h('h2', {}, 'سينيالي: ' + s.name),
        h('button', { class: 'iconbtn', 'aria-label': 'غلق', onclick: () => bg.remove() }, icon('close', 18)))),
      h('div', { class: 'sheet-body' }, h('div', { class: 'wrap' }, opts, details, send))));
  document.body.append(bg);
}

// ---------------------------------------------------------------------
// "Sajjel mahallek" : formulaire public d'inscription
// ---------------------------------------------------------------------
function joinView() {
  const d = { type: null, services: new Set(), wilaya: null, commune: null };
  const typeBox = h('div', { class: 'grid2' });
  const svcBox = h('div', { class: 'tags' });
  const placeBtn = h('button', { type: 'button', class: 'in row', style: 'text-align:right', onclick: async () => {
    const p = await pickPlace({ allowAll: false });
    if (p) { d.wilaya = p.wilaya; d.commune = p.commune; placeBtn.replaceChildren(icon('pin', 18, '#0F6B6E'), h('span', { class: 'grow' }, placeLabel(p.wilaya, p.commune))); }
  } }, icon('pin', 18, '#0F6B6E'), h('span', { class: 'grow muted' }, 'اختار الولاية والبلدية'));
  const name = h('input', { class: 'in', required: true, maxlength: 80, autocomplete: 'organization' });
  const person = h('input', { class: 'in', maxlength: 80, autocomplete: 'name' });
  const wa = h('input', { class: 'in', required: true, inputmode: 'tel', placeholder: '0661 23 45 67', dir: 'ltr', style: 'text-align:right', autocomplete: 'tel' });
  const address = h('input', { class: 'in', maxlength: 200 });
  const brands = h('input', { class: 'in', placeholder: 'Renault, Hyundai…', dir: 'auto' });
  const note = h('textarea', { class: 'in', maxlength: 500 });
  const err = h('p', { class: 'err', role: 'alert' });
  const submit = h('button', { class: 'btn block', type: 'submit' }, 'ابعث للتسجيل');

  const types = [['parts_shop', 'محل قطع الغيار'], ['garage', 'ميكانيك / إلكتريسيان / لافاج'], ['tow', 'دباناج'], ['dealer', 'معرض سيارات']];
  const drawTypes = () => typeBox.replaceChildren(...types.map(([k, label]) =>
    h('button', { type: 'button', class: 'chip' + (d.type === k ? ' on' : ''), style: 'min-height:52px;justify-content:center', onclick: () => { d.type = k; d.services.clear(); drawTypes(); drawSvc(); } }, label)));
  const drawSvc = () => svcBox.replaceChildren(...(d.type ? api.SERVICE_TAGS[d.type].map((t) =>
    h('button', { type: 'button', class: 'chip' + (d.services.has(t) ? ' on' : ''), onclick: () => { d.services.has(t) ? d.services.delete(t) : d.services.add(t); drawSvc(); } }, t))
    : [h('span', { class: 'muted' }, 'اختار نوع النشاط أولاً')]));
  drawTypes(); drawSvc();

  const form = h('form', { class: 'wrap', onsubmit: async (e) => {
    e.preventDefault(); err.textContent = '';
    const phone = normalizeMobile(wa.value);
    if (!d.type) return (err.textContent = 'اختار نوع النشاط.');
    if (name.value.trim().length < 2) return (err.textContent = 'اكتب اسم المحل.');
    if (!phone) return (err.textContent = 'رقم الواتساب لازم يكون جزائري: 05، 06 ولا 07 ومن بعد 8 أرقام.');
    if (!d.wilaya) return (err.textContent = 'اختار الولاية.');
    submit.disabled = true;
    try {
      await api.submitShop({ type: d.type, name: name.value.trim(), contact_name: person.value.trim() || null, whatsapp: phone,
        wilaya_code: d.wilaya, commune_id: d.commune, address: address.value.trim() || null, services: [...d.services],
        brands: brands.value.split(/[,،]/).map((x) => x.trim()).filter(Boolean).slice(0, 20), note: note.value.trim() || null });
      app.replaceChildren(backBar('سجّل محلك'), h('main', { class: 'wrap' }, h('div', { class: 'card', style: 'text-align:center;display:flex;flex-direction:column;gap:12px;padding:28px' },
        h('div', { style: 'margin:0 auto;width:64px;height:64px;border-radius:32px;background:#E2F0EF;display:flex;align-items:center;justify-content:center' }, verifiedBadge(34)),
        h('h1', {}, 'وصلنا طلبك، يعطيك الصحة'),
        h('p', { class: 'muted', style: 'font-size:15px' }, 'الفريق يراجع المعلومات ويتصل بيك في الواتساب. كي نقبلوه، محلك يبان للزبائن.'),
        h('a', { class: 'btn', href: '#/' }, 'رجوع للرئيسية'))), nav('join'));
    } catch (e2) {
      err.textContent = e2.message === 'too_many_submissions' ? 'بعثت بزاف تاع الطلبات اليوم بهذا الرقم. عاود غدوة.' : 'ما وصلش الطلب، تأكد من الإنترنت وعاود.';
      submit.disabled = false;
    }
  } },
    demoBanner(),
    h('p', { class: 'muted', style: 'font-size:14px' }, 'التسجيل مجاني. الفريق يراجع ويقبل المحل، ومن بعد يبان للزبائن اللي قراب منك.'),
    h('div', { class: 'f', style: 'display:flex;flex-direction:column;gap:8px' }, h('b', { style: 'font-size:13px' }, 'نوع النشاط'), typeBox),
    h('label', { class: 'f' }, 'اسم المحل', name),
    h('label', { class: 'f' }, 'رقم الواتساب ', h('span', { class: 'hint' }, 'الزبائن يتواصلو معاك فيه'), wa),
    h('div', { class: 'f', style: 'display:flex;flex-direction:column;gap:6px' }, h('b', { style: 'font-size:13px' }, 'البلاصة'), placeBtn),
    h('label', { class: 'f' }, 'العنوان ', h('span', { class: 'hint' }, '(اختياري)'), address),
    h('div', { style: 'display:flex;flex-direction:column;gap:8px' }, h('b', { style: 'font-size:13px' }, 'واش تخدم؟'), svcBox),
    h('label', { class: 'f' }, 'الماركات ', h('span', { class: 'hint' }, '(اختياري، فرّقهم بفاصلة)'), brands),
    h('label', { class: 'f' }, 'اسمك ', h('span', { class: 'hint' }, '(اختياري)'), person),
    h('label', { class: 'f' }, 'ملاحظة للفريق ', h('span', { class: 'hint' }, '(اختياري)'), note),
    err, submit,
    h('p', { class: 'muted' }, 'كي تبعث، راك موافق بلي رقمك يتعطى للزبائن اللي يضغطو على واتساب في صفحة محلك.'));
  app.replaceChildren(backBar('سجّل محلك', 'مجاناً'), form, nav('join'));
}

// ---------------------------------------------------------------------
// Routeur
// ---------------------------------------------------------------------
async function route() {
  document.body.classList.remove('no-nav', 'admin');
  const [path, qs] = (location.hash.slice(1) || '/').split('?');
  const params = new URLSearchParams(qs || '');
  const parts = path.split('/').filter(Boolean);
  window.scrollTo(0, 0);
  try {
    await loadGeo();
    if (!parts.length) return await homeView();
    if (parts[0] === 'search') return await listView(null, params);
    if (parts[0] === 'c') return await listView(parts[1], params);
    if (parts[0] === 's' && parts[1]) return await shopView(parts[1]);
    if (parts[0] === 'join') return joinView();
    if (parts[0] === 'admin') { document.body.classList.add('admin'); return await adminView(app, parts[1] || 'stats', params); }
    location.hash = '#/';
  } catch (e) {
    console.error(e);
    app.replaceChildren(h('main', { class: 'wrap' }, h('div', { class: 'card empty' }, 'صرات مشكلة في الاتصال. تأكد من الإنترنت ',
      h('button', { class: 'btn small', onclick: route }, 'عاود'))));
  }
}
addEventListener('hashchange', route);
route();

if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
