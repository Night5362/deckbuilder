// 峽谷秘典：網站地圖 /sitemap.xml（自動依 cards.json 產生，每個卡名一頁）
export async function onRequestGet(ctx) {
  const { request, env } = ctx;
  const origin = new URL(request.url).origin;
  let cards = [];
  try { const r = await env.ASSETS.fetch(new Request(origin + '/cards.json')); if (r.ok) cards = await r.json(); } catch (e) {}
  if (!Array.isArray(cards)) cards = [];
  const seen = new Set();
  const ids = [];
  // 同名卡只收一個網址：優先標準版
  const std = cards.filter((c) => !c.v || c.v === 'Standard');
  for (const c of std.concat(cards)) {
    const n = String(c.name || '').toLowerCase();
    if (!c.id || !n || seen.has(n)) continue;
    seen.add(n); ids.push(c.id);
  }
  const today = new Date().toISOString().slice(0, 10);
  const x = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const u = (loc, pr, cf) => '<url><loc>' + x(loc) + '</loc><lastmod>' + today + '</lastmod><changefreq>' + cf + '</changefreq><priority>' + pr + '</priority></url>';
  const parts = [u(origin + '/', '1.0', 'daily'), u(origin + '/cards', '0.9', 'weekly'), u(origin + '/public', '0.7', 'daily'), u(origin + '/tour', '0.7', 'weekly')];
  ids.forEach((id) => parts.push(u(origin + '/card/' + encodeURIComponent(id), '0.6', 'monthly')));
  const xml = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' + parts.join('') + '</urlset>';
  return new Response(xml, { headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=3600' } });
}
