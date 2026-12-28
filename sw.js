// Luu khung app de mo nhanh va mo duoc khi mang cham. Du lieu luon lay tu may chu.
// Moi ban cap nhat: doi VERSION cho trung js/config.js.
const VERSION = '1.4.0';
const CACHE = 'lich-sx-' + VERSION;
const FILES = ['./', 'index.html', 'css/nutrinest.css', 'css/app.css', 'assets/nutrinest-logo.png',
  'js/config.js', 'js/vendor/supabase.js', 'js/core.js', 'js/xlsx.js', 'js/logic.js', 'js/db.js',
  'js/plan.js', 'js/nvl.js', 'js/slip.js', 'js/load.js', 'js/catalog.js', 'js/orders.js', 'js/account.js', 'js/app.js'];

self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
// uu tien mang, mat mang moi dung ban da luu; khong dung cham toi yeu cau gui Supabase
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(res => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); }
    return res;
  }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
