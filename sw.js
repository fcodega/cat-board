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
    // C'era già una versione attiva: questa installazione è un aggiornamento dell'app
    // (sw.js o config.js sono cambiati), quindi le pagine aperte stanno usando file vecchi.
    const aggiornamento = !!self.registration.active;
    const cache = await caches.open(CACHE);
    await cache.addAll(FILE_APP.map((f) => new Request(f, { cache: 'reload' })));
    const foto = self.CATBOARD_CONFIG && self.CATBOARD_CONFIG.FOTO_PANNELLO;
    if (foto) await cache.add(new Request(foto, { cache: 'reload' })).catch(() => {});
    if (aggiornamento) await avvisaAggiornamento();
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

// Quando un file dell'app risulta cambiato, il service worker se lo annota in cache con l'ora.
// La pagina, appena pronta, la legge (fetch di questo indirizzo): se è più recente del momento in
// cui la pagina è stata aperta, ha usato file vecchi. Serve perché il messaggio diretto si perde
// se il controllo finisce mentre la pagina si sta ancora caricando.
const CHIAVE_CAMBIO = '__ultimo-cambio';

async function avvisaAggiornamento() {
  const cache = await caches.open(CACHE);
  await cache.put(new Request(CHIAVE_CAMBIO), new Response(String(Date.now())));
  const finestre = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  for (const c of finestre) c.postMessage({ tipo: 'aggiornamento' });
}

// Controllo chiesto dalla pagina quando l'app torna in primo piano (sul telefono può restare
// aperta per giorni senza ricaricare nulla): riscarica i file di testo e avvisa se qualcuno è cambiato.
async function controllaAggiornamenti() {
  const cache = await caches.open(CACHE);
  const cambiati = await Promise.all(FILE_APP.filter((f) => TESTUALE.test(f)).map(async (f) => {
    const req = new Request(f);
    try {
      const nuovo = await fetch(req, { cache: 'no-cache' });
      if (!nuovo.ok || nuovo.type !== 'basic') return false;
      const vecchio = await cache.match(req, { ignoreSearch: true });
      const diverso = !!vecchio && (await vecchio.text()) !== (await nuovo.clone().text());
      await cache.put(req, nuovo);
      return diverso;
    } catch (err) {
      return false; // offline: si riproverà
    }
  }));
  if (cambiati.some(Boolean)) await avvisaAggiornamento();
}

self.addEventListener('message', (e) => {
  if (e.data && e.data.tipo === 'controlla') e.waitUntil(controllaAggiornamenti());
});

async function staleWhileRevalidate(evento, chiave, daScaricare) {
  const cache = await caches.open(CACHE);
  const inCache = await cache.match(chiave, { ignoreSearch: true });
  const dallaRete = fetch(daScaricare, { cache: 'no-cache' }).then(async (risposta) => {
    if (risposta && risposta.ok && risposta.type === 'basic') {
      let cambiato = false;
      if (inCache && TESTUALE.test(new URL(chiave.url || chiave, self.location).pathname)) {
        const [vecchio, nuovo] = await Promise.all([inCache.clone().text(), risposta.clone().text()]);
        cambiato = vecchio !== nuovo;
      }
      await cache.put(chiave, risposta.clone());
      if (cambiato) await avvisaAggiornamento();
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
  if (url.pathname.endsWith(`/${CHIAVE_CAMBIO}`)) {
    e.respondWith(caches.open(CACHE)
      .then((c) => c.match(CHIAVE_CAMBIO))
      .then((r) => r || new Response('0')));
    return;
  }
  if (req.mode === 'navigate') {
    // Tutte le pagine dell'app sono index.html (la navigazione interna usa #/...)
    const indice = new Request(new URL('index.html', self.registration.scope).href);
    e.respondWith(staleWhileRevalidate(e, indice, indice));
    return;
  }
  e.respondWith(staleWhileRevalidate(e, req, req));
});
