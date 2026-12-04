// 峽谷秘典：分享預覽（public）
// 讓 LINE、Discord、Facebook 等分享預覽顯示牌組名稱與傳奇卡圖。
// 使用者看到的頁面與原本完全相同（仍是 index.html），只替換 <head> 裡的標題與預覽資訊。
const SB_URL = 'https://mibivznenhauezbjotjm.supabase.co';
const SB_KEY = 'sb_publishable_5sMXvITqcu55oqQbrEIo1w_LJe09-1Y';
const KIND = 'public';
let DATA = null, DATA_T = 0;

async function siteData(env, origin) {
  if (DATA && Date.now() - DATA_T < 10 * 60 * 1000) return DATA;
  const get = async (p) => { try { const r = await env.ASSETS.fetch(new Request(origin + p)); return r.ok ? await r.json() : null; } catch (e) { return null; } };
  const [cards, zh] = await Promise.all([get('/cards.json'), get('/zh.json')]);
  DATA = { cards: Array.isArray(cards) ? cards : [], zh: zh || {} }; DATA_T = Date.now();
  return DATA;
}

async function sbGet(path, opt) {
  const r = await fetch(SB_URL + path, Object.assign({ headers: { apikey: SB_KEY, 'Content-Type': 'application/json' } }, opt || {}));
  if (!r.ok) return null;
  const j = await r.json();
  return Array.isArray(j) ? j[0] || null : j;
}

async function legendInfo(env, origin, leg) {
  if (!leg) return null;
  const { cards, zh } = await siteData(env, origin);
  const key = String(leg).toLowerCase();
  const c = cards.find((x) => String(x.id || '').toLowerCase() === key) || cards.find((x) => String(x.name || '').toLowerCase() === key);
  if (!c) return null;
  const z = zh[String(c.id).toLowerCase()] || zh[String(c.name || '').toLowerCase()] || {};
  const name = z.name || c.name || '';
  let img = c.img || '';
  const set = String(c.set || String(c.id).split('-')[0] || '').toLowerCase();
  const sets = Array.isArray(zh._imgsets) ? zh._imgsets : [];
  if (zh._imgdir && sets.indexOf(set) > -1) {
    const dir = String(zh._imgdir), f = String(c.id).toLowerCase().replace(/\*/g, 'star') + (zh._imgext || '.png');
    if (/^https?:\/\//i.test(dir)) {
      try { const h = await fetch(dir + f, { method: 'HEAD' }); if (h.ok) img = dir + f; } catch (e) {}
    } else {
      const p = '/' + dir.replace(/^\/+/, '') + f;
      try { const h = await env.ASSETS.fetch(new Request(origin + p, { method: 'HEAD' })); if (h.ok) img = origin + p; } catch (e) {}
    }
  }
  return { name, img };
}

async function deckInfo(env, origin, id) {
  if (KIND === 'public') {
    let d = await sbGet('/rest/v1/rpc/get_shared_deck', { method: 'POST', body: JSON.stringify({ did: id }) });
    if (!d) d = await sbGet('/rest/v1/shared_decks?id=eq.' + encodeURIComponent(id) + '&select=name,author,legend,cover');
    if (!d || !d.name) return null;
    const lg = await legendInfo(env, origin, d.legend);
    return {
      title: d.name + '｜峽谷秘典',
      desc: (d.author ? d.author + ' 的牌組' : '玩家公開牌組') + (lg && lg.name ? '・傳奇：' + lg.name : '') + '｜符文戰場 Riftbound',
      img: d.cover || (lg && lg.img),
      wide: !!d.cover,
    };
  }
  const t = await sbGet('/rest/v1/tour_decks?id=eq.' + encodeURIComponent(id) + '&select=name,event,placing,player,legend,cover');
  if (!t || !t.name) return null;
  const lg = await legendInfo(env, origin, t.legend);
  const ev = [t.event, t.placing].filter(Boolean).join(' ');
  return {
    title: t.name + '｜峽谷秘典 賽場牌組',
    desc: [ev, t.player, lg && lg.name ? '傳奇：' + lg.name : ''].filter(Boolean).join('・') + '｜符文戰場 Riftbound',
    img: t.cover || (lg && lg.img),
    wide: !!t.cover,
  };
}

export async function onRequest(ctx) {
  const { request, env, params } = ctx;
  const url = new URL(request.url);
  const page = await env.ASSETS.fetch(new Request(url.origin + '/'));
  const id = String(params.id || '');
  if (!/^[0-9a-f-]{36}$/i.test(id)) return page;
  let info = null;
  try { info = await deckInfo(env, url.origin, id); } catch (e) { info = null; }
  if (!info) return page;
  const pageUrl = url.origin + url.pathname;
  const set = (v) => ({ element(e) { e.setAttribute('content', v); } });
  let rw = new HTMLRewriter()
    .on('title', { element(e) { e.setInnerContent(info.title); } })
    .on('meta[name="description"]', set(info.desc))
    .on('meta[property="og:type"]', set('article'))
    .on('meta[property="og:title"]', set(info.title))
    .on('meta[property="og:description"]', set(info.desc))
    .on('meta[property="og:url"]', set(pageUrl))
    .on('meta[name="twitter:title"]', set(info.title))
    .on('meta[name="twitter:description"]', set(info.desc))
    .on('link[rel="canonical"]', { element(e) { e.setAttribute('href', pageUrl); } });
  if (info.img) {
    rw = rw
      .on('meta[property="og:image"]', set(info.img))
      .on('meta[name="twitter:image"]', set(info.img))
      .on('meta[property="og:image:alt"]', set(info.title))
      .on('meta[property="og:image:width"]', info.wide ? set('1200') : { element(e) { e.remove(); } })
      .on('meta[property="og:image:height"]', info.wide ? set('630') : { element(e) { e.remove(); } });
  }
  const res = rw.transform(page);
  const h = new Headers(res.headers);
  h.set('Cache-Control', 'public, max-age=300');
  return new Response(res.body, { status: 200, headers: h });
}
