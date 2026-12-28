/** Avvio dell'app: router (#/...), barra in alto, indicatore di sincronizzazione, service worker. */
import * as dati from './dati.js';
import { MOCK } from './api.js';
import {
  $, $$, ICONE, esc, toast, preparaSelectGradi, impostaHeader, getDestinazioneIndietro, chiudiDialog,
} from './ui.js';
import * as vLogin from './viste/login.js';
import * as vLista from './viste/lista.js';
import * as vBlocco from './viste/blocco.js';
import * as vEditor from './viste/editor.js';
import * as vMappa from './viste/mappa.js';
import * as vProfilo from './viste/profilo.js';
import * as vTraining from './viste/training.js';
import * as vTimer from './viste/timer.js';
import * as vSchede from './viste/schede.js';
import * as vUtenti from './viste/utenti.js';

const ROTTE = [
  { re: /^#\/login$/, vista: vLogin, pubblica: true },
  { re: /^#\/blocchi$/, vista: vLista, tab: 'blocchi' },
  { re: /^#\/blocco\/([\w-]+)$/, vista: vBlocco, tab: 'blocchi' },
  { re: /^#\/nuovo$/, vista: vEditor, tab: 'nuovo' },
  { re: /^#\/modifica\/([\w-]+)$/, vista: vEditor, tab: 'blocchi' },
  { re: /^#\/training$/, vista: vTraining, tab: 'training' },
  { re: /^#\/timer$/, vista: vTimer, tab: 'timer' },
  { re: /^#\/schede$/, vista: vSchede, tab: 'training' },
  { re: /^#\/scheda\/([\w-]+)$/, vista: vSchede, tab: 'training' },
  { re: /^#\/profilo$/, vista: vProfilo, tab: 'profilo' },
  { re: /^#\/mappa$/, vista: vMappa, tab: 'profilo' },
  { re: /^#\/utenti$/, vista: vUtenti, tab: 'profilo' },
];

let main = $('#vista');
let corrente = null;
let navigazioni = 0;
let messaggioLogin = '';

function naviga() {
  const hash = location.hash || '#/blocchi';
  const loggato = dati.loggato();
  if (!loggato && hash !== '#/login') { location.replace('#/login'); return; }
  if (loggato && hash === '#/login') { location.replace('#/blocchi'); return; }
  const rotta = ROTTE.find((r) => r.re.test(hash));
  if (!rotta) { location.replace('#/blocchi'); return; }

  chiudiDialog();
  if (corrente && corrente.smonta) corrente.smonta();
  // <main> nuovo a ogni pagina: così spariscono anche i listener della vista precedente
  const nuovo = main.cloneNode(false);
  nuovo.className = '';
  main.replaceWith(nuovo);
  main = nuovo;
  document.body.classList.toggle('senza-barre', !!rotta.pubblica);
  impostaHeader({});
  for (const a of $$('#barra-tab a')) {
    if (a.dataset.tab === rotta.tab) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  }
  corrente = rotta.vista.monta(main, hash.match(rotta.re).slice(1), { messaggio: messaggioLogin }) || {};
  messaggioLogin = '';
}

function aggiornaIndicatore() {
  const s = dati.getSync();
  const el = $('#indicatore-sync');
  let fase = '';
  let testo = '';
  if (!dati.loggato()) fase = '';
  else if (s.fase === 'errore') { fase = 'errore'; testo = s.inAttesa ? `Offline · ${s.inAttesa} in attesa` : 'Offline'; }
  else if (s.fase === 'sync') { fase = 'sync'; testo = s.inAttesa ? 'Salvataggio…' : ''; }
  else if (s.inAttesa) { fase = 'attesa'; testo = `${s.inAttesa} in attesa`; }
  el.hidden = !fase;
  el.dataset.fase = fase;
  el.innerHTML = `${fase === 'errore' ? ICONE.avviso : ICONE.aggiorna}${testo ? `<span>${esc(testo)}</span>` : ''}`;
  const descrizione = fase === 'errore'
    ? `Sincronizzazione non riuscita: ${s.errore} Tocca per riprovare.`
    : fase === 'sync' ? 'Sincronizzazione in corso' : `${s.inAttesa} modifiche in attesa di invio`;
  el.title = descrizione;
  el.setAttribute('aria-label', descrizione);
}

/* ---------- Avvio ---------- */

preparaSelectGradi();
for (const el of $$('[data-icona]')) el.innerHTML = ICONE[el.dataset.icona];
$('#btn-indietro').innerHTML = ICONE.indietro;
if (MOCK) document.body.classList.add('demo');

$('#btn-indietro').addEventListener('click', () => {
  if (navigazioni > 0 && history.length > 1) history.back();
  else location.hash = getDestinazioneIndietro() || '#/blocchi';
});
$('#indicatore-sync').addEventListener('click', () => dati.sincronizza());

dati.iscriviti(() => { if (corrente && corrente.aggiorna) corrente.aggiorna(); });
dati.iscrivitiSync(aggiornaIndicatore);
dati.on('rifiuto', (lista) => {
  for (const r of lista) toast(`Modifica non salvata: ${r.errore}`, { tipo: 'errore', durata: 7000 });
});
dati.on('sessione-scaduta', (msg) => {
  messaggioLogin = msg;
  location.hash = '#/login';
});

window.addEventListener('hashchange', () => {
  navigazioni++;
  naviga();
});

if ('serviceWorker' in navigator && !new URLSearchParams(location.search).has('nosw')) {
  navigator.serviceWorker.register('sw.js').catch((e) => console.warn('Service worker non registrato', e));
  // L'app parte subito dalla cache e intanto scarica i file nuovi. Se nei primi secondi (dopo l'apertura
  // o il ritorno in primo piano) si scopre una versione nuova, si ricarica da sola: così non si vede, per
  // esempio, la foto vecchia con le prese nuove. Se l'utente sta già scrivendo o modificando, chiede.
  let inizio = Date.now();
  let avvisato = false;
  const occupato = () => !!document.querySelector('dialog[open]')
    || /^#\/(nuovo|modifica|mappa)/.test(location.hash)
    || /^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement || {}).tagName || '');
  const ricaricataDaPoco = () => {
    try { return Date.now() - Number(sessionStorage.getItem('cb.ricarica') || 0) < 30000; } catch (e) { return false; }
  };
  function aggiornamentoDisponibile() {
    if (avvisato) return;
    avvisato = true;
    if (Date.now() - inizio < 10000 && !occupato() && !ricaricataDaPoco()) {
      try { sessionStorage.setItem('cb.ricarica', String(Date.now())); } catch (err) { /* niente */ }
      location.reload();
      return;
    }
    toast('È disponibile una nuova versione di Cat Climbing.', {
      durata: 0,
      azione: { testo: 'Aggiorna', fn: () => location.reload() },
    });
  }
  navigator.serviceWorker.addEventListener('message', (e) => {
    if (e.data && e.data.tipo === 'aggiornamento') aggiornamentoDisponibile();
  });
  // Il service worker annota l'ora dell'ultimo file cambiato: se è dopo l'apertura della pagina,
  // questa pagina sta usando file vecchi.
  const apertaAlle = performance.timeOrigin;
  async function chiediUltimoCambio() {
    if (!navigator.serviceWorker.controller) return;
    try {
      const r = await fetch('__ultimo-cambio', { cache: 'no-store' });
      if (Number(await r.text()) > apertaAlle) aggiornamentoDisponibile();
    } catch (e) { /* niente */ }
  }
  setTimeout(chiediUltimoCambio, 2500);
  setTimeout(chiediUltimoCambio, 6000);
  let nascostaDa = 0;
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') { nascostaDa = Date.now(); return; }
    if (!nascostaDa || Date.now() - nascostaDa < 30000) return;
    inizio = Date.now();
    navigator.serviceWorker.ready
      .then((r) => r.active && r.active.postMessage({ tipo: 'controlla' }))
      .catch(() => {});
    setTimeout(chiediUltimoCambio, 3000);
  });
}

// iPhone, app aperta dalla Home: iOS fa finire la pagina sopra il fondo dello schermo (la accorcia
// dell'altezza della zona dell'orologio) e sotto resta una fascia fuori pagina, che contiene già la
// linea per tornare alla Home. Allora la barra in basso non deve lasciarle spazio anche dentro la
// pagina (vedi --sotto in app.css). Se un giorno iOS allunga la pagina fino in fondo, la fascia
// sparisce e torna tutto come prima. navigator.standalone esiste solo su iPhone/iPad.
function segnaFasciaSotto() {
  const orizzontale = matchMedia('(orientation: landscape)').matches;
  const altezzaSchermo = orizzontale ? Math.min(screen.width, screen.height) : Math.max(screen.width, screen.height);
  const fascia = navigator.standalone === true ? altezzaSchermo - window.innerHeight : 0;
  // oltre 80 punti non è la fascia ma, per esempio, la tastiera aperta
  document.documentElement.classList.toggle('fascia-sotto', fascia >= 20 && fascia <= 80);
}
segnaFasciaSotto();
window.addEventListener('resize', segnaFasciaSotto);

dati.avvia();
naviga();
aggiornaIndicatore();

// Avvio riuscito: la rete di sicurezza in index.html non deve intervenire
window.__catAvviata = true;
