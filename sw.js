// Service worker do Parmegiana.
// IMPORTANTE: a cada push que mudar index.html/app.js/logic.js/style.css,
// aumente a versão do CACHE_NAME, senão os celulares servem o código antigo.
const CACHE_NAME = "parmegiana-v11";
const ARQUIVOS = ["./", "index.html", "style.css", "app.js", "logic.js", "config.js", "manifest.json", "icon.svg"];

self.addEventListener("install", (evento) => {
  evento.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ARQUIVOS)).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (evento) => {
  evento.waitUntil(
    caches.keys()
      .then((nomes) => Promise.all(nomes.filter((n) => n !== CACHE_NAME).map((n) => caches.delete(n))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (evento) => {
  const url = new URL(evento.request.url);
  // Só cacheia os arquivos do próprio site; Google Maps e Firestore vão sempre à rede.
  if (url.origin !== self.location.origin || evento.request.method !== "GET") return;
  evento.respondWith(
    caches.match(evento.request).then((emCache) => emCache || fetch(evento.request))
  );
});
