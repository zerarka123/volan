// Espace de l'équipe : connexion, demandes d'inscription, saisie des magasins, statistiques.
import { DEMO } from './config.js';
import * as api from './api.js';
import { wilayaName } from './geo.js';
import { h, icon, toast, normalizeMobile, normalizePhone, displayPhone, placeLabel, pickPlace, verifiedBadge } from './ui.js';

const TABS = [['stats', 'الإحصائيات'], ['subs', 'طلبات التسجيل'], ['shops', 'المحلات'], ['new', '+ زيد محل']];

export async function adminView(app, tab, params) {
  const me = await api.session();
  if (!me) return loginView(app);
  if (!DEMO && !['admin', 'moderator'].includes(me.role)) {
    app.replaceChildren(h('main', { class: 'wrap' }, h('div', { class: 'card empty' }, 'هذا الحساب ماشي من الفريق.',
      h('br'), h('button', { class: 'btn small', onclick: async () => { await api.signOut(); location.reload(); } }, 'خروج'))));
    return;
  }
  const body = h('div', { style: 'display:flex;flex-direction:column;gap:14px' });
  app.replaceChildren(
    h('header', { class: 'top' }, h('div', { class: 'wrap wide' },
      h('a', { href: '#/', class: 'logo' }, h('img', { src: 'icons/mark.svg', alt: '' }), 'volan'),
      h('span', { class: 'tag gold' }, 'الفريق'), h('div', { class: 'grow' }),
      h('span', { class: 'muted' }, me.name || me.email),
      h('button', { class: 'btn light small', onclick: async () => { await api.signOut(); location.hash = '#/admin'; location.reload(); } }, 'خروج'))),
    h('main', { class: 'wrap wide' },
      DEMO ? h('div', { class: 'demo' }, 'وضع تجريبي: أي إيميل وكلمة سر يدخلو، والمعطيات تتسجل غير في هذا الجهاز.') : null,
      h('div', { class: 'tabs', role: 'tablist' }, TABS.map(([k, l]) =>
        h('button', { role: 'tab', 'aria-selected': String(k === tab || (tab === 'edit' && k === 'shops')), class: k === tab || (tab === 'edit' && k === 'shops') ? 'on' : '', onclick: () => (location.hash = '#/admin/' + k) }, l))),
      body));
  if (tab === 'subs') return subsTab(body);
  if (tab === 'shops') return shopsTab(body, params);
  if (tab === 'new') return shopForm(body, null);
  if (tab === 'edit') {
    const all = await api.adminShops({});
    return shopForm(body, all.find((s) => String(s.id) === params.get('id')) || null);
  }
  return statsTab(body);
}

function loginView(app) {
  const email = h('input', { class: 'in', type: 'email', required: true, autocomplete: 'username', dir: 'ltr' });
  const pw = h('input', { class: 'in', type: 'password', required: true, autocomplete: 'current-password', dir: 'ltr' });
  const err = h('p', { class: 'err', role: 'alert' });
  const btn = h('button', { class: 'btn block', type: 'submit' }, 'دخول');
  app.replaceChildren(h('main', { class: 'wrap', style: 'min-height:90vh;justify-content:center' },
    h('a', { href: '#/', class: 'logo', style: 'align-self:center;font-size:32px' }, h('img', { src: 'icons/mark.svg', alt: '', style: 'width:40px;height:40px' }), 'volan'),
    h('h1', { style: 'text-align:center' }, 'دخول الفريق'),
    DEMO ? h('div', { class: 'demo' }, 'وضع تجريبي: اكتب أي إيميل وكلمة سر.') : null,
    h('form', { class: 'card', style: 'display:flex;flex-direction:column;gap:14px', onsubmit: async (e) => {
      e.preventDefault(); err.textContent = ''; btn.disabled = true;
      try { await api.signIn(email.value.trim(), pw.value); location.hash = '#/admin/stats'; location.reload(); }
      catch { err.textContent = 'الإيميل ولا كلمة السر غالطين.'; btn.disabled = false; }
    } }, h('label', { class: 'f' }, 'الإيميل', email), h('label', { class: 'f' }, 'كلمة السر', pw), err, btn)));
}

// ---------------------------------------------------------------------
async function statsTab(body) {
  body.replaceChildren(h('p', { class: 'muted' }, '…'));
  const s = await api.adminStats();
  const kpi = (n, v, hint) => h('div', { class: 'kpi' }, h('span', { class: 'muted' }, n), h('b', {}, String(v)), hint ? h('span', { class: 'muted' }, hint) : null);
  const max = Math.max(1, ...s.shops_by_wilaya.map((x) => x.n));
  body.replaceChildren(
    h('p', { class: 'muted' }, 'آخر 30 يوم'),
    h('div', { class: 'kpis' },
      kpi('المحلات النشيطة', s.shops_active),
      kpi('طلبات تستنى', s.pending_submissions),
      kpi('ضغطات واتساب', s.whatsapp_clicks),
      kpi('ضغطات "اتصل"', s.call_clicks),
      kpi('شافو صفحة محل', s.profile_views)),
    h('div', { class: 'grid2' },
      h('div', { class: 'card', style: 'display:flex;flex-direction:column;gap:10px' }, h('h2', {}, 'حسب النوع'),
        Object.entries(api.TYPE_LABEL).map(([k, l]) => h('div', { class: 'spread' }, h('span', {}, l), h('b', {}, String(s.shops_by_type[k] || 0))))),
      h('div', { class: 'card', style: 'display:flex;flex-direction:column;gap:10px' }, h('h2', {}, 'حسب الولاية'),
        s.shops_by_wilaya.length ? s.shops_by_wilaya.slice(0, 10).map((w) => h('div', { class: 'row' },
          h('span', { style: 'width:110px' }, wilayaName(w.wilaya)), h('div', { class: 'bar' }, h('i', { style: `width:${Math.round(100 * w.n / max)}%` })), h('b', {}, String(w.n))))
          : h('p', { class: 'muted' }, 'مازال ما كاين والو'))),
    h('h2', {}, 'المحلات اللي جابت أكثر تواصل'),
    s.top_shops.length ? h('div', { class: 'table-wrap' }, h('table', {},
      h('thead', {}, h('tr', {}, ['المحل', 'النوع', 'الولاية', 'واتساب', 'اتصال', 'شوفات'].map((t) => h('th', {}, t)))),
      h('tbody', {}, s.top_shops.map((t) => h('tr', {},
        h('td', {}, h('a', { href: '#/s/' + t.id }, t.name)), h('td', {}, api.TYPE_LABEL[t.type]), h('td', {}, wilayaName(t.wilaya_code)),
        h('td', {}, h('b', { style: 'color:#0F6B6E' }, String(t.whatsapp))), h('td', {}, String(t.calls)), h('td', {}, String(t.views)))))))
      : h('div', { class: 'card empty' }, 'مازال حتى ضغطة. كي يبداو الزبائن يتواصلو، تبانلك هنا.'));
}

// ---------------------------------------------------------------------
async function subsTab(body) {
  body.replaceChildren(h('p', { class: 'muted' }, '…'));
  const subs = await api.adminSubmissions();
  if (!subs.length) return body.replaceChildren(h('div', { class: 'card empty' }, 'ما كاين حتى طلب يستنى.'));
  body.replaceChildren(h('p', { class: 'muted' }, `${subs.length} طلب يستنى · اتصل بصاحب المحل في الواتساب قبل ما تقبل`),
    ...subs.map((s) => {
      const actions = h('div', { class: 'row', style: 'flex-wrap:wrap' },
        h('a', { class: 'btn light small', href: `https://wa.me/${s.whatsapp.replace('+', '')}`, target: '_blank', rel: 'noopener' }, icon('wa', 16), displayPhone(s.whatsapp)),
        h('button', { class: 'btn small', onclick: () => decide(true) }, 'قبول'),
        h('button', { class: 'btn danger small', onclick: () => decide(false) }, 'رفض'));
      const card = h('div', { class: 'card', style: 'display:flex;flex-direction:column;gap:8px' },
        h('div', { class: 'spread' }, h('b', { style: 'font-size:16px' }, s.name), h('span', { class: 'tag' }, api.TYPE_LABEL[s.type])),
        h('span', { class: 'muted' }, placeLabel(s.wilaya_code, s.commune_id), s.address ? ' · ' + s.address : '', s.contact_name ? ' · ' + s.contact_name : ''),
        (s.services || []).length ? h('div', { class: 'tags' }, s.services.map((x) => h('span', { class: 'tag brand' }, x))) : null,
        (s.brands || []).length ? h('span', { class: 'muted' }, 'الماركات: ' + s.brands.join('، ')) : null,
        s.note ? h('p', { style: 'font-size:14px' }, '«', s.note, '»') : null,
        actions);
      async function decide(ok) {
        actions.querySelectorAll('button').forEach((b) => (b.disabled = true));
        try { await api.adminReview(s.id, ok); card.replaceChildren(h('b', { style: 'color:' + (ok ? '#0F6B6E' : '#B42318') }, ok ? `تقبل: ${s.name} ولا يبان للزبائن` : `ترفض: ${s.name}`)); }
        catch { toast('ما خدمتش، عاود.'); actions.querySelectorAll('button').forEach((b) => (b.disabled = false)); }
      }
      return card;
    }));
}

// ---------------------------------------------------------------------
async function shopsTab(body, params) {
  let f = { q: params.get('q') || '', type: '', status: '' };
  const list = h('div', { class: 'table-wrap' });
  const q = h('input', { type: 'search', placeholder: 'ابحث بالاسم…', value: f.q, 'aria-label': 'بحث' });
  const type = h('select', { class: 'in', style: 'width:auto', 'aria-label': 'النوع' }, h('option', { value: '' }, 'كل الأنواع'),
    Object.entries(api.TYPE_LABEL).map(([k, l]) => h('option', { value: k }, l)));
  const status = h('select', { class: 'in', style: 'width:auto', 'aria-label': 'الحالة' },
    [['', 'كل الحالات'], ['active', 'ظاهر'], ['hidden', 'مخبّي'], ['pending', 'يستنى']].map(([k, l]) => h('option', { value: k }, l)));
  let timer;
  const refresh = async () => {
    const rows = await api.adminShops({ q: q.value.trim(), type: type.value, status: status.value });
    list.replaceChildren(rows.length ? h('table', {},
      h('thead', {}, h('tr', {}, ['المحل', 'النوع', 'البلاصة', 'واتساب', 'الحالة', ''].map((t) => h('th', {}, t)))),
      h('tbody', {}, rows.map((s) => h('tr', {},
        h('td', {}, h('span', { class: 'row', style: 'gap:6px' }, h('b', {}, s.name), s.is_verified ? verifiedBadge(15) : null)),
        h('td', {}, api.TYPE_LABEL[s.type]), h('td', {}, placeLabel(s.wilaya_code, s.commune_id)),
        h('td', { dir: 'ltr', style: 'text-align:right' }, displayPhone(s.whatsapp) || '—'),
        h('td', {}, h('span', { class: 'tag ' + (s.status === 'active' ? 'brand' : '') }, { active: 'ظاهر', hidden: 'مخبّي', pending: 'يستنى' }[s.status])),
        h('td', {}, h('a', { class: 'btn light small', href: '#/admin/edit?id=' + s.id }, icon('edit', 16), 'بدّل'))))))
      : h('p', { class: 'empty' }, 'ما كاين والو'));
  };
  q.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(refresh, 300); });
  type.addEventListener('change', refresh); status.addEventListener('change', refresh);
  body.replaceChildren(h('div', { class: 'row', style: 'flex-wrap:wrap' },
    h('label', { class: 'search grow', style: 'min-width:200px' }, icon('search', 18, '#586968'), q), type, status,
    h('a', { class: 'btn small', href: '#/admin/new' }, icon('plus', 16), 'زيد محل')), list);
  await refresh();
}

// ---------------------------------------------------------------------
function shopForm(body, s) {
  const d = s ? { ...s, services: new Set(s.services || []) } : { type: 'parts_shop', services: new Set(), wilaya_code: null, commune_id: null, status: 'active', is_verified: false };
  const err = h('p', { class: 'err', role: 'alert' });
  const field = (label, el, hint) => h('label', { class: 'f' }, label, hint ? h('span', { class: 'hint' }, hint) : null, el);
  const name = h('input', { class: 'in', value: d.name || '', maxlength: 80 });
  const type = h('select', { class: 'in' }, Object.entries(api.TYPE_LABEL).map(([k, l]) => h('option', { value: k, selected: d.type === k }, l)));
  const wa = h('input', { class: 'in', value: d.whatsapp ? displayPhone(d.whatsapp) : '', inputmode: 'tel', dir: 'ltr', style: 'text-align:right', placeholder: '0661 23 45 67' });
  const ph = h('input', { class: 'in', value: d.phone ? displayPhone(d.phone) : '', inputmode: 'tel', dir: 'ltr', style: 'text-align:right', placeholder: '023 45 67 89' });
  const address = h('input', { class: 'in', value: d.address || '', maxlength: 200 });
  const desc = h('textarea', { class: 'in', maxlength: 600 }, d.description || '');
  const brands = h('input', { class: 'in', value: (d.brands || []).join(', '), dir: 'auto' });
  const opens = h('input', { class: 'in', type: 'time', value: (d.opens_at || '').slice(0, 5) });
  const closes = h('input', { class: 'in', type: 'time', value: (d.closes_at || '').slice(0, 5) });
  const verified = h('input', { type: 'checkbox', checked: !!d.is_verified });
  const status = h('select', { class: 'in' }, [['active', 'ظاهر للزبائن'], ['hidden', 'مخبّي']].map(([k, l]) => h('option', { value: k, selected: d.status === k }, l)));
  const placeBtn = h('button', { type: 'button', class: 'in row', style: 'text-align:right' });
  const drawPlace = () => placeBtn.replaceChildren(icon('pin', 18, '#0F6B6E'), h('span', { class: 'grow' + (d.wilaya_code ? '' : ' muted') }, d.wilaya_code ? placeLabel(d.wilaya_code, d.commune_id) : 'اختار الولاية والبلدية'));
  placeBtn.addEventListener('click', async () => { const p = await pickPlace({ allowAll: false }); if (p) { d.wilaya_code = p.wilaya; d.commune_id = p.commune; drawPlace(); } });
  drawPlace();
  const svcBox = h('div', { class: 'tags' });
  const drawSvc = () => svcBox.replaceChildren(...api.SERVICE_TAGS[type.value].map((t) =>
    h('button', { type: 'button', class: 'chip' + (d.services.has(t) ? ' on' : ''), onclick: () => { d.services.has(t) ? d.services.delete(t) : d.services.add(t); drawSvc(); } }, t)));
  type.addEventListener('change', () => { d.services.clear(); drawSvc(); });
  drawSvc();
  const save = h('button', { class: 'btn', type: 'submit' }, s ? 'سجّل التبديلات' : 'زيد المحل');

  body.replaceChildren(h('form', { class: 'card', style: 'display:flex;flex-direction:column;gap:14px;max-width:640px', onsubmit: async (e) => {
    e.preventDefault(); err.textContent = '';
    const w = wa.value.trim() ? normalizeMobile(wa.value) : null;
    const p = ph.value.trim() ? normalizePhone(ph.value) : null;
    if (name.value.trim().length < 2) return (err.textContent = 'اكتب اسم المحل.');
    if (!d.wilaya_code) return (err.textContent = 'اختار الولاية.');
    if (wa.value.trim() && !w) return (err.textContent = 'رقم الواتساب ماشي صحيح (05/06/07 + 8 أرقام).');
    if (ph.value.trim() && !p) return (err.textContent = 'رقم الهاتف ماشي صحيح.');
    if (!w && !p) return (err.textContent = 'لازم رقم واتساب ولا هاتف، باش الزبائن يقدرو يتواصلو.');
    if ((opens.value && !closes.value) || (!opens.value && closes.value)) return (err.textContent = 'عمّر ساعة الفتح والغلق بجوج، ولا خليهم فارغين.');
    save.disabled = true;
    try {
      await api.adminSaveShop({ id: s?.id, type: type.value, name: name.value.trim(), wilaya_code: d.wilaya_code, commune_id: d.commune_id,
        address: address.value.trim(), description: desc.value.trim(), services: [...d.services],
        brands: brands.value.split(/[,،]/).map((x) => x.trim()).filter(Boolean).slice(0, 20),
        opens_at: opens.value || null, closes_at: closes.value || null, is_verified: verified.checked, status: status.value,
        whatsapp: w, phone: p });
      toast(s ? 'تسجلت التبديلات' : 'تزاد المحل');
      location.hash = '#/admin/shops';
    } catch (e2) { err.textContent = 'ما تسجلش: ' + e2.message; save.disabled = false; }
  } },
    h('h2', {}, s ? 'بدّل: ' + s.name : 'زيد محل جديد'),
    h('div', { class: 'grid2' }, field('اسم المحل', name), field('النوع', type)),
    h('div', { class: 'grid2' }, field('رقم الواتساب', wa), field('هاتف ثابت ', ph, '(اختياري)')),
    h('div', { class: 'f', style: 'display:flex;flex-direction:column;gap:6px' }, h('b', { style: 'font-size:13px' }, 'البلاصة'), placeBtn),
    field('العنوان', address),
    h('div', { style: 'display:flex;flex-direction:column;gap:8px' }, h('b', { style: 'font-size:13px' }, 'الخدمات'), svcBox),
    field('الماركات ', brands, '(فرّقهم بفاصلة)'),
    h('div', { class: 'grid2' }, field('يفتح', opens), field('يغلق', closes)),
    field('وصف قصير', desc),
    h('div', { class: 'grid2' }, field('الحالة', status), h('label', { class: 'check' }, verified, 'موثّق (تأكدنا من المحل والوراق)')),
    err, h('div', { class: 'row' }, save, h('a', { class: 'btn light', href: '#/admin/shops' }, 'إلغاء'))));
}
