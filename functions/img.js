import { CORS, options } from './_util.js';
export const onRequestOptions = options;
export async function onRequestGet({ request }) {
  const u = new URL(request.url).searchParams.get('u') || '';
  let t; try { t = new URL(u); } catch { return new Response('bad', { status: 400, headers: CORS }); }
  if (!/^https?:$/.test(t.protocol) || t.hostname === 'localhost' || /^\d+\.\d+\.\d+\.\d+$/.test(t.hostname))
    return new Response('bad', { status: 400, headers: CORS });
  const r = await fetch(t.href, { signal: AbortSignal.timeout(8000) });
  const ct = r.headers.get('content-type') || '';
  if (!r.ok || !ct.startsWith('image/')) return new Response('nope', { status: 404, headers: CORS });
  return new Response(r.body, { headers: { ...CORS, 'content-type': ct, 'cache-control': 'public, max-age=86400' } });
}
