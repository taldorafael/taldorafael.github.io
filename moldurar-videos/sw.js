/* Moldurar Vídeos — service worker.
   1) Adiciona COOP/COEP nas respostas da própria pasta: é isso
      que libera o SharedArrayBuffer e o FFmpeg multi-thread no
      GitHub Pages (que não deixa configurar cabeçalhos).
   2) Cache da tela do app para abrir rápido/instalado.
   Bibliotecas externas (unpkg/cdnjs/fontes) passam direto. */
const CACHE = 'moldurar-videos-v1';
const SHELL = ['./', './index.html', './manifest.webmanifest', './fotoperfil.png',
  './icons/icon-192.png', './icons/icon-512.png',
  './icons/maskable-512.png', './icons/apple-touch-icon.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

function withIsolation(res) {
  if (!res || res.status === 0) return res;
  const h = new Headers(res.headers);
  h.set('Cross-Origin-Opener-Policy', 'same-origin');
  h.set('Cross-Origin-Embedder-Policy', 'credentialless');
  h.set('Cross-Origin-Resource-Policy', 'same-origin');
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers: h });
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return; /* CDN/fontes: direto */
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req)
      .then(r => {
        const cp = r.clone();
        caches.open(CACHE).then(c => c.put('./index.html', cp));
        return withIsolation(r);
      })
      .catch(() => caches.match('./index.html').then(withIsolation)));
    return;
  }
  e.respondWith(caches.match(req).then(hit => {
    const net = fetch(req).then(r => {
      if (r.ok) { const cp = r.clone(); caches.open(CACHE).then(c => c.put(req, cp)); }
      return withIsolation(r);
    });
    return hit ? withIsolation(hit) : net;
  }));
});
