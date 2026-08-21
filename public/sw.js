/*
 * Service worker ของงูอ้วนวิ่ง
 *
 * เป้าหมาย: เปิดเกมได้แม้ไม่มีเน็ต และโหลดไวตอนเปิดซ้ำ
 *
 * ไม่ precache รายชื่อไฟล์ เพราะ Vite ใส่ hash ในชื่อไฟล์ทุกครั้งที่ build
 * จึงใช้ stale-while-revalidate เก็บสิ่งที่โหลดไปแล้วแทน
 * แล้วให้ navigation fallback ไปที่ index.html ที่แคชไว้
 */
const VERSION = 'v1';
const CACHE = `chubby-snake-${VERSION}`;
const SHELL = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      // ไฟล์ใดโหลดไม่ได้ก็ข้ามไป ไม่ให้การติดตั้งทั้งชุดล้ม
      await Promise.allSettled(SHELL.map((url) => cache.add(new Request(url, { cache: 'reload' }))));
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      await Promise.all(names.filter((n) => n !== CACHE).map((n) => caches.delete(n)));
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // เปิดหน้าเกม: เอาของใหม่ก่อน ถ้าเน็ตล่มค่อยหยิบจากแคช
  if (request.mode === 'navigate') {
    // หน้าอื่น (เช่น /simple/) มีแคชของตัวเอง ไม่ทับ shell ของหน้าหลัก
    const isRoot = url.pathname === '/' || url.pathname.endsWith('/index.html');
    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE);
        try {
          const fresh = await fetch(request);
          void cache.put(isRoot ? './index.html' : request, fresh.clone());
          return fresh;
        } catch {
          return (
            (await cache.match(request)) ??
            (isRoot ? ((await cache.match('./index.html')) ?? (await cache.match('./'))) : undefined) ??
            Response.error()
          );
        }
      })(),
    );
    return;
  }

  // asset อื่นๆ: ตอบจากแคชทันทีเพื่อความไว แล้วอัปเดตเบื้องหลัง
  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      const hit = await cache.match(request);

      const revalidate = fetch(request)
        .then((response) => {
          if (response && response.ok) void cache.put(request, response.clone());
          return response;
        })
        .catch(() => null);

      if (hit) {
        event.waitUntil(revalidate);
        return hit;
      }
      const fresh = await revalidate;
      return fresh ?? Response.error();
    })(),
  );
});
