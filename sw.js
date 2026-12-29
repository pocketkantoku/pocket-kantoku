// ポケット監督：オフラインでも起動できるようにする
const VER = '0.9.20';
const CORE = 'pm-core-' + VER;
const FONTS = 'pm-fonts';
const FILES = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png', './apple-touch-icon.png'];
const NET_WAIT = 3500; // 電波が弱いとき、これ以上待たずに保存済みの本体で起動する（ミリ秒）
self.addEventListener('install', e => { e.waitUntil(caches.open(CORE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('pm-core-') && k !== CORE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request; if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // 文字（Google Fonts）：一度読んだものを使い回す
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    e.respondWith(caches.open(FONTS).then(async c => { const hit = await c.match(req); if (hit) return hit; try { const res = await fetch(req); if (res.ok || res.type === 'opaque') c.put(req, res.clone()); return res; } catch (err) { return hit || Response.error(); } }));
    return;
  }
  if (url.origin !== location.origin) return;
  // ゲーム本体：通信できれば最新を取る。できない・遅いときは保存済みを使う。
  // 失敗した応答（404など）は保存しない（公開の作業中に開いても、壊れたページを覚えないように）
  if (req.mode === 'navigate' || url.pathname.endsWith('/') || url.pathname.endsWith('index.html')) {
    const net = fetch(req).then(res => { if (res.ok && res.type === 'basic') { const cp = res.clone(); caches.open(CORE).then(c => c.put('./index.html', cp)); } return res; });
    e.respondWith((async () => {
      const cached = await caches.match('./index.html');
      if (!cached) return net;
      const quick = await Promise.race([net.then(r => (r.ok ? r : null), () => null), new Promise(r => setTimeout(() => r(null), NET_WAIT))]);
      return quick || cached;
    })());
    e.waitUntil(net.catch(() => {}));
    return;
  }
  e.respondWith(caches.match(req).then(hit => hit || fetch(req)));
});
