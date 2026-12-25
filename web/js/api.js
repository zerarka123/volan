// Couche de données : même interface en mode démo et avec Supabase.
import { SUPABASE_URL, SUPABASE_KEY, DEMO } from './config.js';

let sb = null;
async function client() {
  if (!sb) {
    const { createClient } = await import('https://esm.sh/@supabase/supabase-js@2');
    sb = createClient(SUPABASE_URL, SUPABASE_KEY);
  }
  return sb;
}
function check({ data, error }) {
  if (error) throw new Error(error.message || 'server_error');
  return data;
}

// Catégories affichées. `service` filtre les garages par spécialité.
export const CATEGORIES = [
  { key: 'parts',    type: 'parts_shop', label: 'قطع الغيار',    icon: 'gear' },
  { key: 'mechanic', type: 'garage',     label: 'ميكانيك',        icon: 'wrench', service: 'ميكانيك' },
  { key: 'electric', type: 'garage',     label: 'إلكتريسيان',     icon: 'bolt',   service: 'كهرباء' },
  { key: 'wash',     type: 'garage',     label: 'لافاج',          icon: 'drop',   service: 'لافاج' },
  { key: 'tow',      type: 'tow',        label: 'دباناج',         icon: 'truck' },
  { key: 'dealer',   type: 'dealer',     label: 'معارض السيارات', icon: 'car' },
];
// Spécialités fixes (pour filtrer exactement côté base)
export const SERVICE_TAGS = {
  parts_shop: ['قطع أصلية', 'ماركات مضمونة', 'قطع اقتصادية', 'قطع مستعملة (كاس)', 'توصيل 69 ولاية', 'عجلات وبنو', 'زيوت وفيلترات', 'باتريات'],
  garage: ['ميكانيك', 'ديزل', 'كهرباء', 'دياغنوستيك', 'كليماتيزور', 'طولة وبانتير', 'لافاج', 'لافاج للدار', 'بوليساج', 'فيدونج سريع'],
  tow: ['بلاطو', '24/24', 'الأوطوروت', 'ميكانيسيان في الطريق', 'تشغيل باتري'],
  dealer: ['سيارات مستعملة', 'سيارات جديدة', 'نقبل التبديل', 'وراق مأكدة'],
};
export const TYPE_LABEL = { parts_shop: 'محل قطع الغيار', garage: 'ورشة', tow: 'دباناج', dealer: 'معرض سيارات' };

// ---------------------------------------------------------------------
// Mode démo : données d'exemple + localStorage (si disponible)
// ---------------------------------------------------------------------
const store = {
  get(k, d) { try { const v = localStorage.getItem('volan:' + k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('volan:' + k, JSON.stringify(v)); } catch { /* stockage indisponible */ } },
};
let demoShops = null;
async function demoData() {
  if (!demoShops) {
    const base = (await (await fetch('data/demo.json')).json()).shops;
    demoShops = store.get('shops', null) || base.map((s) => ({ ...s, status: 'active', created_at: new Date().toISOString() }));
  }
  return demoShops;
}
function demoSave() { store.set('shops', demoShops); }
function demoEvent(type, shopId) {
  const ev = store.get('events', []);
  ev.push({ type, shopId, at: Date.now() });
  store.set('events', ev.slice(-5000));
}
const uid = () => 'x' + Math.random().toString(36).slice(2, 10);

function matches(s, f) {
  if (f.type && s.type !== f.type) return false;
  if (f.service && !(s.services || []).includes(f.service)) return false;
  if (f.wilaya && s.wilaya_code !== f.wilaya) return false;
  if (f.commune && s.commune_id !== f.commune) return false;
  if (f.q) {
    const q = f.q.toLowerCase();
    const hay = [s.name, s.description, s.address, ...(s.services || []), ...(s.brands || [])].join(' ').toLowerCase();
    if (!hay.includes(q)) return false;
  }
  return true;
}
const sortShops = (a, b) => (b.is_verified - a.is_verified) || a.name.localeCompare(b.name);

// ---------------------------------------------------------------------
// Public
// ---------------------------------------------------------------------
export async function listShops(f = {}) {
  if (DEMO) return (await demoData()).filter((s) => s.status === 'active' && matches(s, f)).sort(sortShops);
  const c = await client();
  let q = c.from('public_businesses').select('*').order('is_verified', { ascending: false }).order('name').limit(200);
  if (f.type) q = q.eq('type', f.type);
  if (f.service) q = q.contains('services', [f.service]);
  if (f.wilaya) q = q.eq('wilaya_code', f.wilaya);
  if (f.commune) q = q.eq('commune_id', f.commune);
  if (f.q) q = q.or(`name.ilike.%${f.q.replace(/[%,()]/g, '')}%,description.ilike.%${f.q.replace(/[%,()]/g, '')}%`);
  return check(await q);
}

export async function getShop(id) {
  if (DEMO) { demoEvent('detail', id); return (await demoData()).find((s) => s.id === id) || null; }
  const c = await client();
  c.rpc('track', { p_type: 'detail', p_business: id }).then(() => {}, () => {});
  return check(await c.from('public_businesses').select('*').eq('id', id).maybeSingle());
}

// Renvoie { phone, message } et compte le clic
export async function contactShop(id, channel) {
  if (DEMO) {
    const s = (await demoData()).find((x) => x.id === id);
    demoEvent(channel === 'call' ? 'call_click' : 'whatsapp_click', id);
    return { phone: channel === 'call' ? (s.phone || s.whatsapp) : (s.whatsapp || s.phone), message: `السلام، لقيتك على volan (${s.name}).` };
  }
  const c = await client();
  const rows = check(await c.rpc('contact_business', { p_business: id, p_channel: channel }));
  return rows[0];
}

export async function submitShop(d) {
  if (DEMO) {
    const subs = store.get('subs', []);
    if (subs.filter((s) => s.whatsapp === d.whatsapp && Date.now() - s.at < 864e5).length >= 3) throw new Error('too_many_submissions');
    subs.push({ ...d, id: uid(), status: 'pending', at: Date.now() });
    store.set('subs', subs);
    return;
  }
  const c = await client();
  check(await c.from('shop_submissions').insert(d));
}

export async function reportShop(id, reason, details) {
  if (DEMO) { const r = store.get('reports', []); r.push({ id, reason, details, at: Date.now() }); store.set('reports', r); return; }
  const c = await client();
  const { data: { user } } = await c.auth.getUser();
  check(await c.from('reports').insert({ reporter_id: user ? user.id : null, target_type: 'business', target_id: id, reason, details }));
}

// ---------------------------------------------------------------------
// Équipe (administration)
// ---------------------------------------------------------------------
export async function session() {
  if (DEMO) return store.get('demo_session', null);
  const c = await client();
  const { data } = await c.auth.getSession();
  if (!data.session) return null;
  const prof = (await c.from('profiles').select('full_name, role').eq('id', data.session.user.id).maybeSingle()).data;
  return { email: data.session.user.email, name: prof?.full_name, role: prof?.role || 'user' };
}
export async function signIn(email, password) {
  if (DEMO) { const s = { email, name: email.split('@')[0], role: 'admin' }; store.set('demo_session', s); return s; }
  const c = await client();
  check(await c.auth.signInWithPassword({ email, password }));
  return session();
}
export async function signOut() {
  if (DEMO) { store.set('demo_session', null); return; }
  await (await client()).auth.signOut();
}

export async function adminSubmissions() {
  if (DEMO) return store.get('subs', []).filter((s) => s.status === 'pending').sort((a, b) => a.at - b.at);
  const c = await client();
  return check(await c.from('shop_submissions').select('*').eq('status', 'pending').order('created_at'));
}
export async function adminReview(id, approve) {
  if (DEMO) {
    const subs = store.get('subs', []);
    const s = subs.find((x) => x.id === id);
    s.status = approve ? 'approved' : 'rejected';
    store.set('subs', subs);
    if (approve) {
      const shops = await demoData();
      shops.push({ id: uid(), type: s.type, name: s.name, wilaya_code: s.wilaya_code, commune_id: s.commune_id, address: s.address || '',
        services: s.services || [], brands: s.brands || [], is_verified: false, description: s.note || '', whatsapp: s.whatsapp, status: 'active',
        created_at: new Date().toISOString() });
      demoSave();
    }
    return;
  }
  const c = await client();
  check(await c.rpc('admin_approve_submission', { p_id: id, p_approve: approve }));
}

export async function adminShops(f = {}) {
  if (DEMO) return (await demoData()).filter((s) => matches(s, f) && (!f.status || s.status === f.status)).sort((a, b) => b.created_at.localeCompare(a.created_at));
  const c = await client();
  let q = c.from('businesses').select('*, business_contacts(whatsapp, phone)').order('created_at', { ascending: false }).limit(300);
  if (f.type) q = q.eq('type', f.type);
  if (f.wilaya) q = q.eq('wilaya_code', f.wilaya);
  if (f.status) q = q.eq('status', f.status);
  if (f.q) q = q.ilike('name', `%${f.q.replace(/[%,()]/g, '')}%`);
  return check(await q).map((b) => ({ ...b, whatsapp: b.business_contacts?.whatsapp || '', phone: b.business_contacts?.phone || '' }));
}

const SHOP_FIELDS = ['type', 'name', 'wilaya_code', 'commune_id', 'address', 'description', 'services', 'brands', 'opens_at', 'closes_at', 'is_verified', 'status'];
export async function adminSaveShop(d) {
  if (DEMO) {
    const shops = await demoData();
    if (d.id) Object.assign(shops.find((s) => s.id === d.id), d);
    else shops.unshift({ ...d, id: uid(), created_at: new Date().toISOString() });
    demoSave();
    return;
  }
  const c = await client();
  const row = Object.fromEntries(SHOP_FIELDS.map((k) => [k, d[k] === '' ? null : d[k]]));
  let id = d.id;
  if (id) check(await c.from('businesses').update(row).eq('id', id));
  else id = check(await c.from('businesses').insert(row).select('id').single()).id;
  check(await c.from('business_contacts').upsert({ business_id: id, whatsapp: d.whatsapp || null, phone: d.phone || null }));
}

export async function adminStats() {
  if (DEMO) {
    const shops = (await demoData()).filter((s) => s.status === 'active');
    const ev = store.get('events', []).filter((e) => Date.now() - e.at < 30 * 864e5);
    const by = (k) => shops.reduce((m, s) => ((m[s[k]] = (m[s[k]] || 0) + 1), m), {});
    const count = (t) => ev.filter((e) => e.type === t).length;
    const top = shops.map((s) => ({ id: s.id, name: s.name, type: s.type, wilaya_code: s.wilaya_code,
      whatsapp: ev.filter((e) => e.shopId === s.id && e.type === 'whatsapp_click').length,
      calls: ev.filter((e) => e.shopId === s.id && e.type === 'call_click').length,
      views: ev.filter((e) => e.shopId === s.id && e.type === 'detail').length }))
      .filter((t) => t.whatsapp + t.calls + t.views > 0).sort((a, b) => b.whatsapp - a.whatsapp || b.views - a.views).slice(0, 20);
    return { shops_active: shops.length, shops_by_type: by('type'),
      shops_by_wilaya: Object.entries(by('wilaya_code')).map(([w, n]) => ({ wilaya: +w, n })).sort((a, b) => b.n - a.n),
      pending_submissions: store.get('subs', []).filter((s) => s.status === 'pending').length,
      whatsapp_clicks: count('whatsapp_click'), call_clicks: count('call_click'), profile_views: count('detail'), top_shops: top };
  }
  const c = await client();
  return check(await c.rpc('admin_shop_stats'));
}
