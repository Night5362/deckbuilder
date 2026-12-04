// 峽谷秘典：單張卡片頁 /card/<卡號>（給搜尋引擎收錄用）
// 使用者看到的仍是原本的網站（會自動開啟該卡片），這裡只替換 <head> 的標題、描述與預覽圖。
let DATA = null, DATA_T = 0;
const DOMN = { body: '身軀', calm: '止靜', chaos: '渾沌', fury: '狂怒', mind: '心智', order: '秩序', colorless: '無色' };
const TYPEN = { legend: '傳奇', unit: '單位', spell: '法術', gear: '裝備', signature: '專屬', battlefield: '戰場', rune: '符文' };

async function siteData(env, origin) {
  if (DATA && Date.now() - DATA_T < 10 * 60 * 1000) return DATA;
  const get = async (p) => { try { const r = await env.ASSETS.fetch(new Request(origin + p)); return r.ok ? await r.json() : null; } catch (e) { return null; } };
  const [cards, zh] = await Promise.all([get('/cards.json'), get('/zh.json')]);
  const z = {};
  if (zh) for (const k in zh) z[k.toLowerCase()] = zh[k];
  DATA = { cards: Array.isArray(cards) ? cards : [], zh: z }; DATA_T = Date.now();
  return DATA;
}

function plain(t) {
  return String(t || '')
    .replace(/\[>\]/g, '')
    .replace(/\[(M|Might)\]/gi, '戰力')
    .replace(/\[(Body|Calm|Chaos|Fury|Mind|Order|Colorless)\]/gi, (m, d) => DOMN[d.toLowerCase()] + '符能')
    .replace(/\[([^\]]*)\]/g, '$1')
    .replace(/\s*\n\s*/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export async function onRequest(ctx) {
  const { request, env, params } = ctx;
  const url = new URL(request.url);
  const page = await env.ASSETS.fetch(new Request(url.origin + '/'));
  let id = String(params.id || '');
  try { id = decodeURIComponent(id); } catch (e) {}
  const { cards, zh } = await siteData(env, url.origin);
  const low = id.toLowerCase();
  const c = cards.find((x) => String(x.id || '').toLowerCase() === low) || cards.find((x) => String(x.name || '').toLowerCase() === low);
  if (!c) return page;

  const z = zh[String(c.id).toLowerCase()] || zh[String(c.name || '').toLowerCase()] || {};
  const zhName = z.name || '';
  const enName = c.name || z.en || '';
  const type = TYPEN[String(c.type || '').toLowerCase()] || '';
  const dom = (Array.isArray(c.dom) ? c.dom : []).map((d) => DOMN[String(d).toLowerCase()] || d).join('／');
  const body = plain(z.text || '') || plain(c.text || '');
  const nameLine = zhName && zhName !== enName ? zhName + '（' + enName + '）' : enName;
  const title = nameLine + '｜符文戰場 Riftbound 卡片效果｜峽谷秘典';
  const facts = [type, dom, c.cost != null && c.cost !== '' ? '費用 ' + c.cost : '', c.might != null && c.might !== '' ? '戰力 ' + c.might : ''].filter(Boolean).join('・');
  let desc = (facts ? facts + '。' : '') + (body || '查看這張卡片的中文效果與相關牌組。');
  if (desc.length > 150) desc = desc.slice(0, 148) + '…';

  let img = c.img || '';
  const zr = zh;
  const sets = Array.isArray(zr._imgsets) ? zr._imgsets : [];
  const set = String(c.set || String(c.id).split('-')[0] || '').toLowerCase();
  if (zr._imgdir && sets.indexOf(set) > -1) {
    const dir = String(zr._imgdir), f = String(c.id).toLowerCase().replace(/\*/g, 'star') + (zr._imgext || '.png');
    if (/^https?:\/\//i.test(dir)) {
      try { const h = await fetch(dir + f, { method: 'HEAD' }); if (h.ok) img = dir + f; } catch (e) {}
    } else {
      const p = '/' + dir.replace(/^\/+/, '') + f;
      try { const h = await env.ASSETS.fetch(new Request(url.origin + p, { method: 'HEAD' })); if (h.ok) img = url.origin + p; } catch (e) {}
    }
  }

  const pageUrl = url.origin + '/card/' + encodeURIComponent(c.id);
  const set1 = (v) => ({ element(e) { e.setAttribute('content', v); } });
  const ld = { '@context': 'https://schema.org', '@type': 'WebPage', name: nameLine, description: desc, url: pageUrl, inLanguage: 'zh-Hant', isPartOf: { '@type': 'WebSite', name: '峽谷秘典', url: url.origin + '/' } };
  if (img) ld.primaryImageOfPage = img;
  let rw = new HTMLRewriter()
    .on('title', { element(e) { e.setInnerContent(title); } })
    .on('meta[name="description"]', set1(desc))
    .on('meta[property="og:type"]', set1('article'))
    .on('meta[property="og:title"]', set1(title))
    .on('meta[property="og:description"]', set1(desc))
    .on('meta[property="og:url"]', set1(pageUrl))
    .on('meta[name="twitter:title"]', set1(title))
    .on('meta[name="twitter:description"]', set1(desc))
    .on('link[rel="canonical"]', { element(e) { e.setAttribute('href', pageUrl); } })
    .on('head', { element(e) { e.append('<script type="application/ld+json">' + JSON.stringify(ld).replace(/</g, '\\u003c') + '</script>', { html: true }); } })
    .on('body', { element(e) { e.append('<noscript><h1>' + esc(nameLine) + '</h1><p>' + esc(facts) + '</p><p>' + esc(body) + '</p></noscript>', { html: true }); } });
  if (img) {
    rw = rw
      .on('meta[property="og:image"]', set1(img))
      .on('meta[name="twitter:image"]', set1(img))
      .on('meta[property="og:image:alt"]', set1(nameLine))
      .on('meta[property="og:image:width"]', { element(e) { e.remove(); } })
      .on('meta[property="og:image:height"]', { element(e) { e.remove(); } })
      .on('meta[name="twitter:card"]', set1('summary'));
  }
  const res = rw.transform(page);
  const h = new Headers(res.headers);
  h.set('Cache-Control', 'public, max-age=3600');
  return new Response(res.body, { status: 200, headers: h });
}
