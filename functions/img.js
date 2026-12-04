// 峽谷秘典：自家圖片轉接 /img?url=...
// 匯出牌組圖片、繪製封面時，外部卡圖若不允許跨網域讀取，改由這裡代為取得並加上 CORS 標頭。
// 只轉接卡片資料裡出現過的圖片網域，避免被當成公開代理濫用。
const FIXED = ['riftgrimoire.com', 'img.riftgrimoire.com', 'mibivznenhauezbjotjm.supabase.co'];
let HOSTS = null, HOSTS_T = 0;

async function allowHosts(env, origin) {
  if (HOSTS && Date.now() - HOSTS_T < 30 * 60 * 1000) return HOSTS;
  const s = new Set(FIXED);
  try {
    const r = await env.ASSETS.fetch(new Request(origin + '/cards.json'));
    if (r.ok) {
      const cards = await r.json();
      (Array.isArray(cards) ? cards : []).forEach((c) => {
        try { if (c && c.img) s.add(new URL(c.img).hostname.toLowerCase()); } catch (e) {}
      });
    }
  } catch (e) {}
  HOSTS = s; HOSTS_T = Date.now();
  return HOSTS;
}

export async function onRequestGet(ctx) {
  const { request, env } = ctx;
  const url = new URL(request.url);
  const src = url.searchParams.get('url') || '';
  let t;
  try { t = new URL(src); } catch (e) { return new Response('bad url', { status: 400 }); }
  if (!/^https?:$/.test(t.protocol)) return new Response('bad url', { status: 400 });
  const hosts = await allowHosts(env, url.origin);
  if (!hosts.has(t.hostname.toLowerCase())) return new Response('host not allowed', { status: 403 });

  const cache = caches.default;
  const key = new Request(url.origin + '/img?url=' + encodeURIComponent(t.href));
  let res = await cache.match(key);
  if (res) return res;

  let up;
  try { up = await fetch(t.href, { cf: { cacheTtl: 604800, cacheEverything: true }, headers: { 'User-Agent': 'RiftGrimoire-ImageProxy' } }); }
  catch (e) { return new Response('fetch failed', { status: 502 }); }
  const ct = up.headers.get('Content-Type') || '';
  if (!up.ok || !/^image\//i.test(ct)) return new Response('not an image', { status: 502 });

  const h = new Headers();
  h.set('Content-Type', ct);
  h.set('Access-Control-Allow-Origin', '*');
  h.set('Cache-Control', 'public, max-age=604800, immutable');
  res = new Response(up.body, { status: 200, headers: h });
  ctx.waitUntil(cache.put(key, res.clone()));
  return res;
}
