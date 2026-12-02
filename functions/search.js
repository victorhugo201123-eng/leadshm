import { json, options } from './_util.js';

const FIELDS = [
  'nextPageToken', 'places.id', 'places.displayName', 'places.formattedAddress', 'places.addressComponents',
  'places.location', 'places.internationalPhoneNumber', 'places.nationalPhoneNumber', 'places.websiteUri',
  'places.googleMapsUri', 'places.rating', 'places.userRatingCount', 'places.primaryTypeDisplayName',
  'places.types', 'places.businessStatus', 'places.regularOpeningHours', 'places.editorialSummary'
].join(',');

const comp = (list, ...types) => {
  for (const t of types) {
    const c = (list || []).find(x => (x.types || []).includes(t));
    if (c) return c.longText || c.shortText || '';
  }
  return '';
};

function toFeature(p) {
  const ac = p.addressComponents || [];
  return {
    id: p.id,
    geometry: { coordinates: [p.location?.longitude, p.location?.latitude] },
    properties: {
      poi: {
        name: p.displayName?.text || '',
        phone: p.internationalPhoneNumber || p.nationalPhoneNumber || '',
        url: p.websiteUri || '',
        localizedCategories: p.primaryTypeDisplayName?.text ? [p.primaryTypeDisplayName.text] : [],
        categories: p.types || []
      },
      address: {
        municipality: comp(ac, 'administrative_area_level_2', 'locality'),
        neighbourhood: comp(ac, 'sublocality_level_1', 'sublocality', 'neighborhood'),
        country: comp(ac, 'country'),
        freeformAddress: p.formattedAddress || ''
      },
      hrsG: p.regularOpeningHours?.weekdayDescriptions || [],
      rating: p.rating,
      reviews: p.userRatingCount,
      maps: p.googleMapsUri || '',
      resumo: p.editorialSummary?.text || '',
      status: p.businessStatus || ''
    }
  };
}

export const onRequestOptions = options;

export async function onRequestPost({ request, env }) {
  const key = env.GOOGLE_MAPS_API_KEY;
  if (!key) return json({ error: 'google_missing_key' }, 500);

  let b;
  try { b = await request.json(); } catch { return json({ error: 'bad_request' }, 400); }
  const niche = String(b.niche || '').trim().slice(0, 80);
  const city = String(b.city || '').trim().slice(0, 80);
  const uf = String(b.uf || '').trim().slice(0, 40);
  const country = String(b.country || 'Brasil').trim().slice(0, 60);
  if (!niche || (!city && !uf)) return json({ error: 'bad_request' }, 400);

  const where = [city, uf, country].filter(Boolean).join(', ');
  const textQuery = `${niche} em ${where}`;
  const pages = Math.min(3, Math.max(1, parseInt(b.pages, 10) || 3));

  const features = [], seen = new Set();
  let pageToken;
  for (let i = 0; i < pages; i++) {
    const body = { textQuery, languageCode: 'pt-BR', regionCode: 'BR', pageSize: 20 };
    if (pageToken) body.pageToken = pageToken;
    const r = await fetch('https://places.googleapis.com/v1/places:searchText', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'X-Goog-Api-Key': key, 'X-Goog-FieldMask': FIELDS },
      body: JSON.stringify(body)
    });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) {
      if (features.length) break; // devolve o que já veio
      return json({ error: 'google_' + (d.error?.status || r.status), message: d.error?.message || '' }, 502);
    }
    for (const p of d.places || []) {
      if (seen.has(p.id) || p.businessStatus === 'CLOSED_PERMANENTLY') continue;
      seen.add(p.id);
      features.push(toFeature(p));
    }
    pageToken = d.nextPageToken;
    if (!pageToken) break;
  }
  return json({ type: 'FeatureCollection', query: textQuery, features });
}
