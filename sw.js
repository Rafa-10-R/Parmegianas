// Service worker do Parmegiana.
// Rede primeiro: sempre busca a versão mais nova do site e usa o cache
// só quando estiver offline. Assim correções chegam sem limpar dados.
const CACHE_NAME = "parmegiana-v15";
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
  // Só trata os arquivos do próprio site; Google Maps e Firestore vão sempre à rede.
  if (url.origin !== self.location.origin || evento.request.method !== "GET") return;
  evento.respondWith(
    fetch(evento.request)
      .then((resposta) => {
        const copia = resposta.clone();
        caches.open(CACHE_NAME).then((cache) => cache.put(evento.request, copia));
        return resposta;
      })
      .catch(() => caches.match(evento.request))
  );
});
