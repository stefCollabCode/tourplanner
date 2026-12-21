/* Service Worker Radpack – Version 8.48.
   App-Dateien: zuerst Netz (neue Version kommt beim nächsten Öffnen), ohne Netz aus dem Speicher.
   8.48: Antwortet das Netz nicht binnen NETWAIT (hängendes Netz unterwegs), kommt die gespeicherte Fassung; die Antwort aus dem Netz
   wird trotzdem noch gespeichert, sobald sie kommt. Ohne gespeicherte Fassung wird weiter auf das Netz gewartet.
   Fremde Dienste (Komoot, OpenStreetMap, Höhendaten, Supabase) werden nicht abgefangen. */
const CACHE = 'planer-8.48', NETWAIT = 3000;
const FILES = ['./', 'index.html', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'apple-touch-icon.png', 'supabase.js'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n !== CACHE).map(n => caches.delete(n)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const r = e.request; if (r.method !== 'GET' || new URL(r.url).origin !== location.origin) return;
  const saved = () => caches.match(r, { ignoreSearch: true }).then(m => m || (r.mode === 'navigate' ? caches.match('index.html') : null));
  const net = fetch(r).then(res => { if (res.ok) { const c = res.clone(); return caches.open(CACHE).then(x => x.put(r, c)).catch(() => {}).then(() => res); } return res; });
  e.waitUntil(net.catch(() => {}));
  e.respondWith(new Promise(done => {
    let fin = false; const go = v => { if (!fin && v) { fin = true; done(v); } };
    const t = setTimeout(() => saved().then(go), NETWAIT);
    net.then(res => { clearTimeout(t); go(res); }, () => { clearTimeout(t); saved().then(m => { go(m || Response.error()); }); });
  }));
});
