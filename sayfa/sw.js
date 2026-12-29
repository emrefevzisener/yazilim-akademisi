/* Uygulama hizmet çalışanı: açılışı hızlandırır, indirilen dersleri internetsiz açar.
   Kişisel dosyalar "ozel" ve "video" bölmelerinde durur; çıkış yapınca silinir. */
const ACIK = 'acik', OZEL = 'ozel', VIDEO = 'video', KABUK = '/';
const YOK = '<!DOCTYPE html><html lang="tr"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Yazılım Akademim</title><body style="font:18px/1.5 system-ui;margin:0;display:grid;place-content:center;min-height:100vh;padding:24px;background:#101214;color:#fff"><h1 style="margin:0 0 8px">İnternet yok</h1><p style="margin:0">Bağlantı gelince uygulamayı yeniden aç.</p>';
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(ACIK).then(c => c.addAll(['/acik/stil.css?s=__S__', '/acik/giris.css?s=__S__', '/acik/giris.js?s=__S__', '/acik/simge-192.png'])).catch(() => {})); });
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
const sureli = (p, ms) => new Promise((ok, no) => { setTimeout(() => no(new Error('süre')), ms); p.then(ok, no); });
async function sakla(bolme, istek, yanit) { const c = await caches.open(bolme), u = new URL(istek.url || istek, location.origin); for (const k of await c.keys()) { const x = new URL(k.url); if (x.pathname === u.pathname && x.search !== u.search) await c.delete(k); } await c.put(istek, yanit); }
/* Önce internet; gecikirse ya da yoksa cihazdaki kopya */
async function once(e, bolme, anahtar, ms) {
  const c = await caches.open(bolme), ag = fetch(e.request).then(r => { if (r.ok && !r.redirected && r.type === 'basic') { const k = r.clone(); e.waitUntil(sakla(bolme, anahtar, k)); } return r; });
  ag.catch(() => {}); const eski = await c.match(anahtar); if (!eski) return ag;
  try { const r = await sureli(ag, ms); return r.status >= 500 ? eski : r; } catch { return eski; }
}
/* Sürüm damgalı dosya değişmez: cihazda varsa oradan */
async function sabit(e, bolme) { const c = await caches.open(bolme), v = await c.match(e.request); if (v) return v; const r = await fetch(e.request); if (r.ok) { const k = r.clone(); e.waitUntil(sakla(bolme, e.request, k)); } return r; }
async function film(istek) {
  const c = await caches.open(VIDEO), v = await c.match(new URL(istek.url).pathname); if (!v) return fetch(istek);
  const b = await v.blob(), n = b.size, m = /^bytes=(\d*)-(\d*)$/.exec(istek.headers.get('range') || ''), bas = { 'Content-Type': 'video/mp4', 'Accept-Ranges': 'bytes' };
  if (!m || !m[1] && !m[2]) return new Response(b, { headers: { ...bas, 'Content-Length': n } });
  const a = m[1] ? +m[1] : Math.max(0, n - +m[2]), z = m[1] && m[2] ? Math.min(n - 1, +m[2]) : n - 1; if (a > z) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${n}` } });
  return new Response(b.slice(a, z + 1, 'video/mp4'), { status: 206, headers: { ...bas, 'Content-Range': `bytes ${a}-${z}/${n}`, 'Content-Length': z - a + 1 } });
}
self.addEventListener('fetch', e => {
  const i = e.request, u = new URL(i.url); if (i.method !== 'GET' || u.origin !== location.origin) return;
  if (i.mode === 'navigate') { if (u.pathname === '/') e.respondWith(once(e, OZEL, KABUK, 3500).catch(() => new Response(YOK, { headers: { 'Content-Type': 'text/html' } }))); else if (u.pathname === '/giris') e.respondWith(fetch(i).catch(() => new Response(YOK, { headers: { 'Content-Type': 'text/html' } }))); return; }
  if (u.pathname.startsWith('/video/')) return e.respondWith(film(i));
  if (u.pathname === '/api/mufredat' || u.pathname.startsWith('/api/ders/')) return e.respondWith(once(e, OZEL, u.pathname, 4000));
  if (u.pathname.startsWith('/acik/')) return e.respondWith(u.search ? sabit(e, ACIK) : once(e, ACIK, i, 3000));
  if (u.pathname.startsWith('/varlik/')) return e.respondWith(u.search ? sabit(e, OZEL) : once(e, OZEL, i, 3000));
});
