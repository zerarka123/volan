// 69 wilayas et 1 541 communes (fichier statique, mis en cache hors ligne)
let geo = null;
export async function loadGeo() {
  if (geo) return geo;
  const raw = await (await fetch('data/geo.json')).json();
  const byWilaya = {}, communes = {}, wilayas = {};
  for (const w of raw.w) { wilayas[w[0]] = w; byWilaya[w[0]] = []; }
  for (const c of raw.c) { communes[c[0]] = c; byWilaya[c[1]].push(c); }
  geo = { w: raw.w, byWilaya, communes, wilayas };
  return geo;
}
export const wilayaName = (code) => (geo && geo.wilayas[code] ? geo.wilayas[code][1] : '');
export const communeName = (id) => (geo && geo.communes[id] ? geo.communes[id][2] : '');
