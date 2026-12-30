/**
 * Service worker di Cat Climbing.
 * Strategia "stale-while-revalidate" per i file dell'app e per la foto del pannello:
 * si risponde subito dalla cache (avvio istantaneo, funziona anche offline) e intanto
 * si scarica la versione nuova, che sarà usata dall'apertura successiva.
 * Se un file dell'app è cambiato si riscaricano TUTTI i file dell'app e si sostituiscono insieme
 * (solo se sono arrivati tutti): così la cache non mescola mai file vecchi e nuovi. Poi la pagina
 * si ricarica da sola o mostra "nuova versione disponibile".
 * Le chiamate al backend (POST verso Google) non passano dalla cache.
 *
 * Non serve modificare questo file a ogni aggiornamento del sito.
 */
// v2: la v1 poteva restare con file vecchi o mescolati (il confronto falliva sempre); cambiando nome si riparte puliti.
const CACHE = 'catboard-v2';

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
  'js/viste/training.js',
  'js/viste/timer.js',
  'js/viste/schede.js',
  'js/attrezzi.js',
  'js/suoni.js',
  'js/viste/utenti.js',
  'icons/favicon-32.png',
  'icons/icon-192.png',
  'icons/apple-touch-icon.png',
];
// Cartelle che non servono all'app (o che devono restare sempre fresche in sviluppo)
const ESCLUSE = /\/(dev|test|apps-script|strumenti)\//;

// C'era già una versione attiva: questa installazione è un aggiornamento dell'app
// (sw.js o config.js sono cambiati), quindi le pagine aperte stanno usando file vecchi.
let eraUnAggiornamento = false;

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    eraUnAggiornamento = !!self.registration.active;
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
    // Avviso solo ora che questa versione risponde alle pagine: ricaricando prendono i file nuovi
    if (eraUnAggiornamento) await avvisaAggiornamento();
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

const FILE_TESTO = FILE_APP.filter((f) => TESTUALE.test(f));

/**
 * Riscarica tutti i file di testo dell'app e, se almeno uno è cambiato (o se `forza`), li mette in
 * cache tutti insieme. Se anche uno solo non arriva (rete ballerina) non tocca nulla: meglio restare
 * alla versione vecchia completa che a un miscuglio con cui l'app non parte. Una sola alla volta.
 */
let aggiornamentoInCorso = null;
let aggiornatoAlle = 0;
function aggiornaTutto({ forza = false } = {}) {
  // Più file della stessa apertura possono accorgersi del cambio: basta un aggiornamento
  if (forza && Date.now() - aggiornatoAlle < 15000) return Promise.resolve(false);
  if (!aggiornamentoInCorso) {
    aggiornamentoInCorso = (async () => {
      let nuovi;
      try {
        nuovi = await Promise.all(FILE_TESTO.map(async (f) => {
          const r = await fetch(new Request(f), { cache: 'no-cache' });
          if (!r.ok || r.type !== 'basic') throw new Error(`${f}: ${r.status}`);
          return [f, r, await r.clone().text()];
        }));
      } catch (err) {
        return false; // si riproverà alla prossima apertura
      }
      const cache = await caches.open(CACHE);
      let cambiato = forza;
      for (const [f, , testo] of nuovi) {
        if (cambiato) break;
        const vecchio = await cache.match(f, { ignoreSearch: true });
        cambiato = !vecchio || (await vecchio.text()) !== testo;
      }
      if (!cambiato) return false;
      await Promise.all(nuovi.map(([f, r]) => cache.put(new Request(f), r)));
      aggiornatoAlle = Date.now();
      await avvisaAggiornamento();
      return true;
    })().finally(() => { aggiornamentoInCorso = null; });
  }
  return aggiornamentoInCorso;
}

// Controllo chiesto dalla pagina quando l'app torna in primo piano (sul telefono può restare
// aperta per giorni senza ricaricare nulla).
self.addEventListener('message', (e) => {
  if (e.data && e.data.tipo === 'controlla') e.waitUntil(aggiornaTutto());
});

async function staleWhileRevalidate(evento, chiave, daScaricare) {
  const cache = await caches.open(CACHE);
  const inCache = await cache.match(chiave, { ignoreSearch: true });
  const testuale = TESTUALE.test(new URL(chiave.url || chiave, self.location).pathname);
  // Il testo vecchio va letto da una copia fatta ORA: la risposta in cache la consuma la pagina
  const testoVecchio = inCache && testuale ? inCache.clone().text() : null;
  const dallaRete = fetch(daScaricare, { cache: 'no-cache' }).then(async (risposta) => {
    if (risposta && risposta.ok && risposta.type === 'basic') {
      if (testoVecchio && (await testoVecchio) !== (await risposta.clone().text())) {
        // Un file dell'app è cambiato: si aggiornano tutti insieme (questo compreso), poi si avvisa
        await aggiornaTutto({ forza: true });
      } else if (!inCache || !testuale) {
        await cache.put(chiave, risposta.clone()); // prima volta, o foto/icone
      }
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
