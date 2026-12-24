/* Pobretify Service Worker — v30
   App abre na hora do cache e atualiza atrás (stale-while-revalidate).
   Capas do YouTube ficam em cache próprio, com limite.
   APIs de dados e o player do YouTube nunca são cacheados aqui.
   Ao lançar versão nova: subir CACHE_NAME junto com APP_VERSION. */
const CACHE_NAME = 'pobretify-v30';
const IMG_CACHE = 'pobretify-img-v30';
const SHELL = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/maskable-512.png',
  './icons/apple-touch-icon.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      /* um arquivo faltando não pode derrubar o cache inteiro */
      .then((cache) => Promise.all(SHELL.map((u) => cache.add(u).catch(() => {}))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((k) => k !== CACHE_NAME && k !== IMG_CACHE).map((k) => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  );
});

async function pruneImages(cache) {
  try {
    const keys = await cache.keys();
    if (keys.length > 140) {
      await Promise.all(keys.slice(0, keys.length - 110).map((k) => cache.delete(k)));
    }
  } catch (e) { /* cache é bônus, nunca erro para a pessoa */ }
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  let url;
  try { url = new URL(req.url); } catch (e) { return; }

  /* Capas: cache primeiro (biblioteca abre com capa mesmo sem internet) */
  if (url.hostname === 'i.ytimg.com') {
    event.respondWith(
      caches.open(IMG_CACHE).then(async (cache) => {
        const cached = await cache.match(req);
        if (cached) return cached;
        const res = await fetch(req);
        if (res && (res.ok || res.type === 'opaque')) {
          cache.put(req, res.clone()).then(() => pruneImages(cache)).catch(() => {});
        }
        return res;
      }).catch(() => fetch(req))
    );
    return;
  }

  /* Dados e player: sempre rede, sem cache do SW
     (o app já tem cache próprio com validação) */
  if (
    url.pathname.startsWith('/api/') ||
    url.hostname.includes('youtube.com') ||
    url.hostname.includes('youtube-nocookie.com') ||
    url.hostname.includes('piped') ||
    url.hostname.includes('invidious') ||
    url.hostname.includes('yewtu.be') ||
    url.hostname.includes('lrclib.net') ||
    url.hostname.includes('nadeko.net') ||
    url.hostname.includes('private.coffee') ||
    url.hostname.includes('ducks.party') ||
    url.hostname.includes('adminforge.de') ||
    url.hostname.includes('kavin.rocks') ||
    url.hostname.includes('leptons.xyz') ||
    url.hostname.includes('garudalinux.org') ||
    url.hostname.includes('drgns.space') ||
    url.hostname.includes('nerdvpn.de') ||
    url.hostname.includes('privacyredirect.com')
  ) {
    return;
  }

  if (url.origin !== self.location.origin) return;

  const isShell =
    req.mode === 'navigate' ||
    url.pathname === '/' ||
    url.pathname.endsWith('.html') ||
    url.pathname.endsWith('.webmanifest') ||
    url.pathname.includes('/icons/');

  if (!isShell) return;

  /* Abre na hora do cache; a rede atualiza para a próxima abertura.
     Sem cache e sem rede: cai para o index guardado. */
  event.respondWith(
    caches.open(CACHE_NAME).then(async (cache) => {
      const cached = await cache.match(req, { ignoreSearch: req.mode === 'navigate' });
      const network = fetch(req)
        .then((res) => {
          if (res && res.ok) cache.put(req, res.clone()).catch(() => {});
          return res;
        })
        .catch(async () => cached || (await cache.match('./index.html')) ||
          new Response('Pobretify offline', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } }));
      return cached || network;
    })
  );
});

/* A página pede para a versão nova assumir quando a pessoa toca em Atualizar */
self.addEventListener('message', (event) => {
  if (event.data === 'SKIP_WAITING') self.skipWaiting();
});
