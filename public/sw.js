// =============================================================
// SERVICE WORKER — o que faz o jogo ser "instalável" como app.
// Estratégia "rede primeiro": sempre busca a versão mais nova no servidor;
// a cópia guardada só é usada se a internet cair (para abrir a tela inicial).
// =============================================================
const CACHE = 'imperios-v1';
const ESSENCIAIS = ['/', '/estilo.css', '/js/app.js', '/js/mapa.js', '/shared/regras.js', '/shared/jogo.js', '/shared/mapa.json', '/icones/icone-192.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ESSENCIAIS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((nomes) => Promise.all(nomes.filter((n) => n !== CACHE).map((n) => caches.delete(n))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  // a conexão em tempo real do jogo (socket.io) nunca passa pelo cache
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/socket.io')) return;
  e.respondWith(
    fetch(e.request)
      .then((resp) => {
        if (resp.ok) { const copia = resp.clone(); caches.open(CACHE).then((c) => c.put(e.request, copia)); }
        return resp;
      })
      .catch(() => caches.match(e.request).then((r) => r || caches.match('/'))),
  );
});
