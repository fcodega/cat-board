/**
 * Service worker di Cat Climbing.
 * Strategia "stale-while-revalidate" per i file dell'app e per la foto del pannello:
 * si risponde subito dalla cache (avvio istantaneo, funziona anche offline) e intanto
 * si scarica la versione nuova, che sarà usata dall'apertura successiva.
 * Se un file dell'app è cambiato, la pagina mostra "nuova versione disponibile".
 * Le chiamate al backend (POST verso Google) non passano dalla cache.
 *
 * Non serve modificare questo file a ogni aggiornamento del sito.
 */
const CACHE = 'catboard-v1';

// config.js dice qual è la foto del pannello. Importandolo qui, se cambia config.js
// il browser vede anche il service worker come aggiornato e rifà la cache.
try {
  importScripts('config.js');
} catch (err) { /* la foto verrà messa in cache al primo utilizzo */ }
const FILE_APP = [
  'index.html',
  'config.js',
  'manifest.json',
  'css/app.css',
  'js/app.js',
  'js/api.js',
  'js/dati.js',
  'js/logica.js',
  'js/pannello.js',
  'js/ui.js',
  'js/viste/login.js',
  'js/viste/lista.js',
  'js/viste/blocco.js',
  'js/viste/editor.js',
  'js/viste/mappa.js',
  'js/viste/profilo.js',
  'icons/favicon-32.png',
  'icons/icon-192.png',
  'icons/apple-touch-icon.png',
];
// Cartelle che non servono all'app (o che devono restare sempre fresche in sviluppo)
const ESCLUSE = /\/(dev|test|apps-script|strumenti)\//;

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(FILE_APP.map((f) => new Request(f, { cache: 'reload' })));
    const foto = self.CATBOARD_CONFIG && self.CATBOARD_CONFIG.FOTO_PANNELLO;
    if (foto) await cache.add(new Request(foto, { cache: 'reload' })).catch(() => {});
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    const chiavi = await caches.keys();
    await Promise.all(chiavi.filter((k) => k !== CACHE).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

const TESTUALE = /\.(html|js|css|json)$/;

async function avvisaAggiornamento() {
  const finestre = await self.clients.matchAll({ type: 'window' });
  for (const c of finestre) c.postMessage({ tipo: 'aggiornamento' });
}

async function staleWhileRevalidate(evento, chiave, daScaricare) {
  const cache = await caches.open(CACHE);
  const inCache = await cache.match(chiave, { ignoreSearch: true });
  const dallaRete = fetch(daScaricare, { cache: 'no-cache' }).then(async (risposta) => {
    if (risposta && risposta.ok && risposta.type === 'basic') {
      if (inCache && TESTUALE.test(new URL(chiave.url || chiave, self.location).pathname)) {
        const [vecchio, nuovo] = await Promise.all([inCache.clone().text(), risposta.clone().text()]);
        if (vecchio !== nuovo) avvisaAggiornamento();
      }
      await cache.put(chiave, risposta.clone());
    }
    return risposta;
  }).catch(() => null);

  if (inCache) {
    evento.waitUntil(dallaRete);
    return inCache;
  }
  const risposta = await dallaRete;
  return risposta || new Response('Sei offline e questa risorsa non è ancora in cache.', {
    status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || ESCLUSE.test(url.pathname)) return;
  if (req.mode === 'navigate') {
    // Tutte le pagine dell'app sono index.html (la navigazione interna usa #/...)
    const indice = new Request(new URL('index.html', self.registration.scope).href);
    e.respondWith(staleWhileRevalidate(e, indice, indice));
    return;
  }
  e.respondWith(staleWhileRevalidate(e, req, req));
});
