import { json, options } from './_util.js';

const NETS = {
  instagram: /https?:\/\/(?:www\.)?instagram\.com\/[A-Za-z0-9_.]+/i,
  facebook: /https?:\/\/(?:www\.|m\.|pt-br\.)?facebook\.com\/(?!sharer|share|tr\?|plugins)[A-Za-z0-9_.\-\/]+/i,
  tiktok: /https?:\/\/(?:www\.)?tiktok\.com\/@[A-Za-z0-9_.]+/i,
  youtube: /https?:\/\/(?:www\.)?youtube\.com\/(?:@|channel\/|c\/|user\/)[A-Za-z0-9_.\-]+/i,
  linkedin: /https?:\/\/(?:[a-z]{2,3}\.)?linkedin\.com\/(?:company|in)\/[A-Za-z0-9_.\-%]+/i
};
const meta = (html, re) => (html.match(re) || [])[1] || '';

export const onRequestOptions = options;

export async function onRequestPost({ request }) {
  let b;
  try { b = await request.json(); } catch { return json({ error: 'bad_request' }, 400); }
  const out = { socials: {}, socialStatus: {}, siteCheck: null, ig: null, siteExtra: '', brand: {} };
  let site = String(b.website || '');
  if (!/^https?:\/\//i.test(site)) { if (!site) return json(out); site = 'http://' + site; }
  try {
    const u = new URL(site);
    if (!/^[a-z0-9.-]+$/i.test(u.hostname) || u.hostname === 'localhost' || /^\d+\.\d+\.\d+\.\d+$/.test(u.hostname)) return json(out);
    const r = await fetch(u.href, { headers: { 'user-agent': 'Mozilla/5.0 LeadsHM' }, redirect: 'follow', signal: AbortSignal.timeout(8000) });
    const html = (await r.text()).slice(0, 400000);
    for (const [k, re] of Object.entries(NETS)) {
      const m = html.match(re);
      if (m) { out.socials[k] = m[0].replace(/[\/"'<>]+$/, ''); out.socialStatus[k] = 'linked_from_official_website'; }
    }
    const theme = meta(html, /<meta[^>]+name=["']theme-color["'][^>]+content=["'](#[0-9a-f]{3,8})["']/i);
    const img = meta(html, /<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i);
    if (theme) out.brand.colors = [theme];
    if (img) { try { out.brand.image = new URL(img, u.href).href; } catch {} }
  } catch { /* site fora do ar: devolve vazio */ }
  return json(out);
}
