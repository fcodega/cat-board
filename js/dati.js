/**
 * Stato dell'app: cache locale + coda di scritture ottimistiche + sincronizzazione.
 *
 *  stato visibile = dati dell'ultima risposta del server + operazioni ancora in coda
 *
 * - All'avvio si mostra subito la cache (localStorage), poi si aggiorna in background.
 * - Ogni scrittura viene applicata subito in locale e messa in coda.
 * - La coda parte in un'unica richiesta "batch" che restituisce anche i dati aggiornati.
 * - Se la rete manca, la coda resta salvata e si ritenta (con attesa crescente,
 *   al ritorno online e quando l'app torna in primo piano).
 * - Il server è idempotente: ritentare un'operazione già eseguita non crea doppioni.
 */
import { chiama, ErroreApi } from './api.js';
import { applicaOp, deriva, nuovoId, statoVuoto } from './logica.js';

const K = { sessione: 'cb.sessione', server: 'cb.server', coda: 'cb.coda' };
const MAX_OPS_PER_RICHIESTA = 50;
const MAX_TENTATIVI_ERRORE_SERVER = 5;

function leggi(chiave, predefinito) {
  try {
    const v = localStorage.getItem(chiave);
    return v ? JSON.parse(v) : predefinito;
  } catch (e) {
    return predefinito;
  }
}
function scrivi(chiave, valore) {
  try {
    if (valore === null) localStorage.removeItem(chiave);
    else localStorage.setItem(chiave, JSON.stringify(valore));
  } catch (e) {
    console.warn('Impossibile salvare in locale', e);
  }
}

let sessione = leggi(K.sessione, null); // { token, me, scadenza } — token null = sessione scaduta
let server = leggi(K.server, null) || { dati: statoVuoto(), aggiornato: 0 };
let coda = leggi(K.coda, null) || { utente_id: null, ops: [] };
let stato = statoVuoto();
let derivato = null;
const sync = { fase: 'ok', errore: '', ultima: server.aggiornato || 0 };

const ascoltatori = new Set();
const ascoltatoriSync = new Set();
const eventi = new EventTarget();
let firmaServer = JSON.stringify(server.dati);
const inVolo = new Set();
let inCorso = null;
let ancora = false;
let timerSync = 0;
let timerRetry = 0;
let ritardoRetry = 0;

export const getSessione = () => sessione;
export const getMe = () => (sessione && sessione.me) || null;
export const loggato = () => !!(sessione && sessione.token);
export const getStato = () => stato;
export const haDati = () => server.aggiornato > 0;
export const getSync = () => ({ ...sync, inAttesa: coda.ops.length });
export function getDerivato() {
  if (!derivato) derivato = deriva(stato, getMe());
  return derivato;
}

/** fn viene chiamata quando cambiano i dati visibili. */
export function iscriviti(fn) {
  ascoltatori.add(fn);
  return () => ascoltatori.delete(fn);
}
/** fn viene chiamata quando cambia lo stato della sincronizzazione (indicatore). */
export function iscrivitiSync(fn) {
  ascoltatoriSync.add(fn);
  return () => ascoltatoriSync.delete(fn);
}
export function on(nome, fn) {
  eventi.addEventListener(nome, (e) => fn(e.detail));
}
function emetti(nome, detail) {
  eventi.dispatchEvent(new CustomEvent(nome, { detail }));
}

function ricalcola() {
  const me = getMe();
  stato = me ? coda.ops.reduce((s, op) => applicaOp(s, op, me, op.ts), server.dati) : server.dati;
  derivato = null;
}
function chiamaTutti(insieme) {
  for (const fn of insieme) {
    try { fn(); } catch (e) { console.error(e); }
  }
}
function notifica() {
  chiamaTutti(ascoltatori);
  chiamaTutti(ascoltatoriSync);
}
function impostaSync(campi) {
  Object.assign(sync, campi);
  chiamaTutti(ascoltatoriSync);
}
function impostaServer(dati) {
  server = { dati, aggiornato: Date.now() };
  const firma = JSON.stringify(dati);
  const cambiati = firma !== firmaServer;
  firmaServer = firma;
  return cambiati;
}
function salvaTutto() {
  scrivi(K.sessione, sessione);
  scrivi(K.server, server);
  scrivi(K.coda, coda);
}

/* ---------- Accesso ---------- */

export async function login(nome, pin) {
  const r = await chiama({ action: 'login', nome, pin });
  // Le modifiche non sincronizzate di un altro utente su questo telefono vanno scartate.
  if (coda.utente_id && coda.utente_id !== r.me.id) coda = { utente_id: r.me.id, ops: [] };
  coda.utente_id = r.me.id;
  sessione = { token: r.token, me: r.me, scadenza: r.scadenza };
  impostaServer(r.dati);
  salvaTutto();
  ricalcola();
  Object.assign(sync, { fase: 'ok', errore: '', ultima: Date.now() });
  notifica();
  if (coda.ops.length) sincronizza();
}

export function logout() {
  const token = sessione && sessione.token;
  sessione = null;
  coda = { utente_id: null, ops: [] };
  impostaServer(statoVuoto());
  server.aggiornato = 0;
  salvaTutto();
  ricalcola();
  notifica();
  if (token) chiama({ action: 'logout', token }).catch(() => {});
}

/* ---------- Scritture ottimistiche ---------- */

/** Applica subito l'operazione in locale e la mette in coda per il server. */
export function esegui(action, dati) {
  const me = getMe();
  if (!me) return;
  const ts = new Date().toISOString();
  const ultima = coda.ops[coda.ops.length - 1];
  if (action === 'saveHolds' && ultima && ultima.action === 'saveHolds' && !inVolo.has(ultima.opId)) {
    // La mappatura è un "sostituisci tutto": basta inviare l'ultima versione.
    ultima.dati = dati;
    ultima.ts = ts;
  } else {
    coda.ops.push({ opId: nuovoId('o'), action, dati, ts, tentativi: 0 });
  }
  coda.utente_id = me.id;
  scrivi(K.coda, coda);
  ricalcola();
  notifica();
  programmaSync(300);
}

/**
 * Operazione da fare subito, online, fuori dalla coda: per i PIN, che non devono restare salvati
 * sul telefono in attesa della rete. Restituisce la risposta del server e aggiorna i dati;
 * se non riesce lancia l'errore (ErroreApi o ErroreRete) e non resta nulla da ritentare.
 */
export async function eseguiOnline(action, campi) {
  if (!loggato()) throw new ErroreApi('TOKEN_NON_VALIDO', 'Sessione scaduta: accedi di nuovo.');
  const token = sessione.token;
  const sessioneCambiata = () => !sessione || sessione.token !== token;
  let r;
  try {
    r = await chiama({ ...campi, action, token, getAll: true });
  } catch (e) {
    if (e instanceof ErroreApi && e.codice === 'TOKEN_NON_VALIDO' && !sessioneCambiata()) {
      sessione = { ...sessione, token: null };
      scrivi(K.sessione, sessione);
      emetti('sessione-scaduta', e.message);
    }
    throw e;
  }
  if (sessioneCambiata()) return r;
  impostaServer(r.dati);
  sessione = { ...sessione, me: r.me };
  sync.ultima = Date.now();
  salvaTutto();
  ricalcola();
  notifica();
  // Una sincronizzazione partita prima potrebbe riportare dati di prima: se ce n'è una in corso, se ne fa un'altra dopo
  if (inCorso) ancora = true;
  return r;
}

function programmaSync(ms) {
  clearTimeout(timerSync);
  timerSync = setTimeout(sincronizza, ms);
}

function programmaRetry() {
  clearTimeout(timerRetry);
  ritardoRetry = ritardoRetry ? Math.min(ritardoRetry * 2, 60000) : 3000;
  timerRetry = setTimeout(sincronizza, ritardoRetry);
}

/** Invia la coda (se c'è) e scarica i dati aggiornati. */
export function sincronizza() {
  if (!loggato()) return Promise.resolve();
  if (inCorso) {
    if (coda.ops.some((o) => !inVolo.has(o.opId))) ancora = true;
    return inCorso;
  }
  clearTimeout(timerSync);
  clearTimeout(timerRetry);
  inCorso = (async () => {
    const ops = coda.ops.slice(0, MAX_OPS_PER_RICHIESTA);
    ops.forEach((o) => inVolo.add(o.opId));
    const tokenInviato = sessione.token;
    // Se nel frattempo si è usciti o è entrato un altro utente, la risposta va ignorata.
    const sessioneCambiata = () => !sessione || sessione.token !== tokenInviato;
    let datiCambiati = false;
    impostaSync({ fase: 'sync' });
    try {
      // opId permette al server di riconoscere un'operazione già eseguita e ritentata
      const corpo = ops.length
        ? { action: 'batch', token: tokenInviato, getAll: true, ops: ops.map((o) => ({ ...o.dati, action: o.action, opId: o.opId })) }
        : { action: 'getAll', token: tokenInviato };
      const r = await chiama(corpo);
      if (sessioneCambiata()) return;

      const concluse = new Set();
      const rifiutate = [];
      let daRitentare = false;
      ops.forEach((op, i) => {
        const esito = r.risultati && r.risultati[i];
        if (!esito) { daRitentare = true; return; } // non eseguita (sequenza interrotta)
        if (esito.ok) { concluse.add(op.opId); return; }
        if (esito.codice === 'ERRORE_SERVER' && ++op.tentativi < MAX_TENTATIVI_ERRORE_SERVER) { daRitentare = true; return; }
        concluse.add(op.opId);
        rifiutate.push({ op, errore: esito.errore, codice: esito.codice });
      });
      coda.ops = coda.ops.filter((o) => !concluse.has(o.opId));
      const primiDati = !haDati();
      datiCambiati = impostaServer(r.dati) || primiDati || concluse.size > 0 ||
        JSON.stringify(sessione.me) !== JSON.stringify(r.me);
      sessione = { ...sessione, me: r.me };
      salvaTutto();
      if (!daRitentare) ritardoRetry = 0;
      sync.fase = 'ok';
      sync.errore = '';
      sync.ultima = Date.now();
      if (rifiutate.length) emetti('rifiuto', rifiutate);
      if (daRitentare) programmaRetry();
      else if (coda.ops.length) ancora = true; // operazioni arrivate durante l'invio o oltre il limite
    } catch (e) {
      if (sessioneCambiata()) return;
      if (e instanceof ErroreApi && e.codice === 'TOKEN_NON_VALIDO') {
        sessione = { ...sessione, token: null };
        scrivi(K.sessione, sessione);
        sync.fase = 'ok';
        sync.errore = '';
        emetti('sessione-scaduta', e.message);
      } else {
        sync.fase = 'errore';
        sync.errore = e.message;
        programmaRetry();
      }
    } finally {
      ops.forEach((o) => inVolo.delete(o.opId));
      inCorso = null;
      if (datiCambiati) {
        ricalcola();
        notifica();
      } else {
        chiamaTutti(ascoltatoriSync);
      }
      if (ancora) {
        ancora = false;
        programmaSync(0);
      }
    }
  })();
  return inCorso;
}

/** Da chiamare una volta all'avvio: mostra la cache e aggiorna in background. */
export function avvia() {
  ricalcola();
  if (loggato()) sincronizza();
  // Un'altra scheda dell'app ha salvato qualcosa: si riparte dai suoi dati per non sovrascriverli.
  window.addEventListener('storage', (e) => {
    if (![K.sessione, K.server, K.coda].includes(e.key)) return;
    sessione = leggi(K.sessione, null);
    server = leggi(K.server, null) || { dati: statoVuoto(), aggiornato: 0 };
    coda = leggi(K.coda, null) || { utente_id: null, ops: [] };
    firmaServer = JSON.stringify(server.dati);
    ricalcola();
    notifica();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && (coda.ops.length || Date.now() - sync.ultima > 30000)) sincronizza();
  });
  window.addEventListener('online', () => sincronizza());
  setInterval(() => {
    if (document.visibilityState === 'visible' && !inCorso && Date.now() - sync.ultima > 120000) sincronizza();
  }, 30000);
}
