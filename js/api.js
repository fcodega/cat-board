/**
 * Chiamate al backend Apps Script.
 * POST con Content-Type text/plain: è una "richiesta semplice" per il browser,
 * quindi niente preflight CORS (Apps Script non lo gestirebbe).
 * In modalità demo (?mock nell'URL) le chiamate vanno al finto backend locale,
 * che esegue il vero Code.gs su un finto Sheet salvato nel browser.
 */
const CONFIG = self.CATBOARD_CONFIG || {};
const parametri = new URLSearchParams(location.search);

export const MOCK = parametri.has('mock') || CONFIG.API_URL === 'mock';
export const CONFIGURATO = MOCK || /^https:\/\/\S+$/.test(CONFIG.API_URL || '');

// La demo ha prese finte, mappate sulla foto segnaposto: usa quella, non la foto vera.
if (MOCK) CONFIG.FOTO_PANNELLO = 'img/pannello-segnaposto.webp';

/** Errore restituito dal server (validazione, permessi, sessione scaduta...). */
export class ErroreApi extends Error {
  constructor(codice, messaggio) {
    super(messaggio);
    this.codice = codice;
  }
}

/** Errore di rete o risposta illeggibile: l'operazione si può ritentare. */
export class ErroreRete extends Error {}

let moduloMock = null;
export async function strumentiMock() {
  if (!moduloMock) moduloMock = await import('../dev/mock-backend.js');
  return moduloMock;
}

function verifica(json) {
  if (!json || json.ok !== true) {
    throw new ErroreApi((json && json.codice) || 'ERRORE', (json && json.errore) || 'Errore sconosciuto dal server.');
  }
  return json;
}

// Il server può attendere il lock fino a 20 s e poi lavorare: il timeout del client è più lungo.
export async function chiama(corpo, { timeout = 60000 } = {}) {
  if (MOCK) {
    const mock = await strumentiMock();
    let r;
    try {
      r = await mock.chiama(corpo);
    } catch (e) {
      throw new ErroreRete(e.message);
    }
    return verifica(r);
  }
  if (!CONFIGURATO) {
    throw new ErroreApi('NON_CONFIGURATO', 'Backend non configurato: inserisci API_URL in config.js.');
  }
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeout);
  try {
    let risposta;
    try {
      risposta = await fetch(CONFIG.API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(corpo),
        redirect: 'follow',
        cache: 'no-store',
        signal: ctrl.signal,
      });
    } catch (e) {
      throw new ErroreRete(navigator.onLine === false ? 'Sei offline.' : 'Server non raggiungibile.');
    }
    if (!risposta.ok) throw new ErroreRete(`Il server ha risposto con errore ${risposta.status}.`);
    let json;
    try {
      json = await risposta.json();
    } catch (e) {
      throw new ErroreRete('Risposta non valida dal server (controlla il deployment della Web App).');
    }
    return verifica(json);
  } finally {
    clearTimeout(timer);
  }
}
