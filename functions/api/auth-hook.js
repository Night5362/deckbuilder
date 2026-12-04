// 峽谷秘典：Supabase「Before User Created」驗證掛鉤 /api/auth-hook
// 用電子郵件註冊時，必須附上通過 Cloudflare Turnstile 的驗證碼，否則拒絕建立帳號。
// Google 登入等其他方式不受影響，登入（非註冊）也不受影響。
// 需要在 Cloudflare Pages 專案 → Settings → Variables and Secrets 設定：
//   TURNSTILE_SECRET：Turnstile 的 Secret Key
//   SB_HOOK_SECRET：Supabase 產生掛鉤時給的密鑰（v1,whsec_ 開頭）
const json = (o, s) => new Response(JSON.stringify(o), { status: s || 200, headers: { 'Content-Type': 'application/json' } });
const reject = (msg) => json({ error: { http_code: 400, message: msg } }, 400);

function b64(s) { const b = atob(s); const u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; }
function toB64(buf) { let s = ''; new Uint8Array(buf).forEach((x) => { s += String.fromCharCode(x); }); return btoa(s); }

async function verifySig(headers, body, secret) {
  if (!secret) return false;
  const id = headers.get('webhook-id'), ts = headers.get('webhook-timestamp'), sig = headers.get('webhook-signature');
  if (!id || !ts || !sig) return false;
  if (Math.abs(Date.now() / 1000 - Number(ts)) > 300) return false;
  const key = await crypto.subtle.importKey('raw', b64(secret.replace(/^v1,/, '').replace(/^whsec_/, '')), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const mac = toB64(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(id + '.' + ts + '.' + body)));
  return sig.split(' ').some((p) => p.split(',')[1] === mac);
}

export async function onRequestPost({ request, env }) {
  const body = await request.text();
  if (!(await verifySig(request.headers, body, env.SB_HOOK_SECRET))) return json({ error: { http_code: 401, message: 'invalid signature' } }, 401);
  let p; try { p = JSON.parse(body); } catch (e) { return reject('資料格式錯誤。'); }
  const u = p.user || {};
  const md = u.user_metadata || {};
  const prov = u.app_metadata && u.app_metadata.provider;
  // Google 等第三方登入建立的帳號直接放行
  if ((prov && prov !== 'email') || md.iss || md.sub || md.provider_id) return json({});
  const tok = md.ts;
  if (!tok) return reject('請完成人機驗證後再註冊（請重新整理頁面）。');
  if (!env.TURNSTILE_SECRET) return json({});
  const fd = new FormData();
  fd.append('secret', env.TURNSTILE_SECRET);
  fd.append('response', String(tok));
  let ok = false;
  try { const r = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body: fd }); const j = await r.json(); ok = !!j.success; } catch (e) { ok = false; }
  return ok ? json({}) : reject('人機驗證未通過，請重新整理頁面後再試。');
}
