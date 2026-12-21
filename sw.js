// บัญชีรายรับรายจ่าย: รับสลิปที่แชร์เข้ามา และเก็บไฟล์ไว้ใช้ออฟไลน์
const APP = 'rairab-app-v1', CDN = 'rairab-cdn-v1', SHARE = 'rairab-share';
const CORE = ['./', './index.html', './manifest.json', './icon-192.png'];
const CDN_HOSTS = ['cdn.jsdelivr.net', 'cdnjs.cloudflare.com', 'fonts.googleapis.com', 'fonts.gstatic.com'];

self.addEventListener('install', e => {
  self.skipWaiting();
  e.waitUntil(caches.open(APP).then(c => c.addAll(CORE)).catch(() => {}));
});
self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (![APP, CDN, SHARE].includes(k)) await caches.delete(k);
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method === 'POST' && url.origin === location.origin && url.pathname.endsWith('/share')) {
    e.respondWith((async () => {
      try {
        const fd = await req.formData(), files = fd.getAll('slips').filter(f => f && f.size);
        const c = await caches.open(SHARE);
        await Promise.all(files.map((f, i) => c.put(new Request(`./shared/${Date.now()}-${i}`), new Response(f, {
          headers: { 'content-type': f.type || 'image/jpeg', 'x-name': encodeURIComponent(f.name || 'slip.jpg'), 'x-mod': String(f.lastModified || Date.now()) }
        }))));
      } catch (err) {}
      return Response.redirect(new URL('./?share=1', self.registration.scope).href, 303);
    })());
    return;
  }
  if (req.method !== 'GET') return;
  if (url.origin === location.origin) {
    // หน้าแอป: ใช้เวอร์ชันล่าสุดจากเน็ตก่อน ถ้าออฟไลน์ใช้ที่เก็บไว้
    e.respondWith(fetch(req).then(r => {
      if (r.ok) { const copy = r.clone(); caches.open(APP).then(c => c.put(req, copy)); }
      return r;
    }).catch(() => caches.match(req, { ignoreSearch: true }).then(r => r || caches.match('./'))));
    return;
  }
  if (CDN_HOSTS.includes(url.hostname)) {
    // ไลบรารีจาก CDN (ตัวอ่าน OCR, PDF, Excel, ฟอนต์): เก็บไว้ครั้งแรก แล้วใช้จากเครื่อง
    e.respondWith(caches.open(CDN).then(async c => {
      const hit = await c.match(req);
      if (hit) return hit;
      const r = await fetch(req);
      if (r.ok || r.type === 'opaque') c.put(req, r.clone());
      return r;
    }));
  }
});
