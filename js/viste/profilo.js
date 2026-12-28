import * as dati from '../dati.js';
import { MOCK, strumentiMock } from '../api.js';
import { statisticheUtente, progressoPerGrado, indiceGrado, testoTentativi, testoLivello, GRADI } from '../logica.js';
import {
  esc, formattaOra, impostaHeader, conferma, toast, testoGrado, nomeBlocco, classeGrado,
} from '../ui.js';
import { voceBlocco } from './lista.js';

const K_SCHEDA = 'cb.profilo.scheda';
const SCHEDE = [['riepilogo', 'Riepilogo'], ['diario', 'Diario'], ['obiettivi', 'Obiettivi'], ['altro', 'Altro']];

function leggiScheda() {
  try {
    const s = localStorage.getItem(K_SCHEDA);
    return SCHEDE.some(([id]) => id === s) ? s : 'riepilogo';
  } catch (e) {
    return 'riepilogo';
  }
}

/**
 * Colonne verticali, una per grado, sulla stessa scala: la traccia chiara è alta quanto i blocchi
 * disponibili di quel grado, la parte piena quanti ne hai fatti. Sopra "fatti/disponibili".
 */
function colonne(righe, descrizione) {
  const max = Math.max(1, ...righe.map((r) => r.disponibili));
  return `<ol class="colonne" aria-label="${esc(descrizione)}">${righe.map((r) => {
    const tutti = r.fatti === r.disponibili;
    const testo = `${r.grado}: ${r.fatti} su ${r.disponibili}${tutti ? ', tutti fatti' : ''}`;
    return `<li class="${tutti ? 'completo' : ''}" aria-label="${esc(testo)}" title="${esc(testo)}">
      <span class="col-area" aria-hidden="true">
        <span class="col-traccia" style="height:${(r.disponibili / max) * 100}%">
          <span class="col-num">${r.fatti}/${r.disponibili}${tutti ? ' ✓' : ''}</span>
          <span class="col-riempi" style="height:${(r.fatti / r.disponibili) * 100}%"></span>
        </span>
      </span>
      <span class="col-grado" aria-hidden="true">${esc(r.grado)}</span>
    </li>`;
  }).join('')}</ol>`;
}

/* ---------- Diario: le giornate in cui hai scalato ---------- */

const fmtGiornoSett = new Intl.DateTimeFormat('it-IT', { weekday: 'short' });
const fmtMese = new Intl.DateTimeFormat('it-IT', { month: 'long', year: 'numeric' });
const fmtData = new Intl.DateTimeFormat('it-IT', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const daISO = (s) => { const [a, m, g] = s.split('-').map(Number); return new Date(a, m - 1, g); };
const maiuscola = (s) => s.charAt(0).toUpperCase() + s.slice(1);

/**
 * Salite raggruppate per giorno (dal più recente), ogni giorno con i blocchi dal grado più alto.
 * Ci finiscono anche i tentativi non chiusi (provati), in fondo alla giornata.
 */
function giornate(salite, provati = []) {
  const perGiorno = new Map();
  const giorno = (data) => {
    if (!perGiorno.has(data)) perGiorno.set(data, []);
    return perGiorno.get(data);
  };
  for (const s of salite) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s.data || '')) continue;
    giorno(s.data).push(s);
  }
  const provatiPerGiorno = new Map();
  for (const t of provati) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(t.data || '') || !t.blocco) continue;
    giorno(t.data);
    if (!provatiPerGiorno.has(t.data)) provatiPerGiorno.set(t.data, []);
    provatiPerGiorno.get(t.data).push(t);
  }
  const indice = (s) => indiceGrado(s.blocco.gradoEffettivo || s.blocco.grado);
  return [...perGiorno.entries()]
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([data, lista]) => {
      lista.sort((a, b) => indice(b) - indice(a));
      const max = lista.find((s) => indice(s) >= 0);
      return {
        data, salite: lista, gradoMax: max ? testoGrado(max.blocco) : '',
        nFlash: lista.filter((s) => s.flash).length,
        nRifatti: lista.filter((s) => s.ripetizione).length,
        provati: provatiPerGiorno.get(data) || [],
      };
    });
}

function htmlDiario(giorni, aperti) {
  if (!giorni.length) return '<p class="testo-tenue">Le giornate in cui hai scalato compariranno qui, con i blocchi fatti.</p>';
  let mese = '';
  return giorni.map((g, i) => {
    const d = daISO(g.data);
    const m = maiuscola(fmtMese.format(d));
    const intestazione = m !== mese ? `<h3 class="diario-mese">${esc(m)}</h3>` : '';
    mese = m;
    const n = g.salite.length;
    const np = g.provati.length;
    const mini = g.salite.slice(0, 5).map((s) => `<span class="grado mini ${classeGrado(s.blocco.grado)}">${esc(testoGrado(s.blocco))}</span>`).join('')
      + (n > 5 ? `<span class="altri">+${n - 5}</span>` : '');
    const aperto = aperti.has(g.data) || (aperti.size === 0 && i === 0);
    return `${intestazione}<details class="giorno" data-giorno="${esc(g.data)}" ${aperto ? 'open' : ''}>
      <summary aria-label="${esc(maiuscola(fmtData.format(d)))}: ${n} ${n === 1 ? 'blocco' : 'blocchi'}${np ? `, ${np} ${np === 1 ? 'provato' : 'provati'}` : ''}">
        <span class="data-giorno" aria-hidden="true"><span class="gs">${esc(fmtGiornoSett.format(d).replace('.', ''))}</span><span class="n">${d.getDate()}</span></span>
        <span class="giorno-riassunto">${n ? `${n} ${n === 1 ? 'blocco' : 'blocchi'}` : `${np} ${np === 1 ? 'provato' : 'provati'}`}
          <small>${[g.gradoMax && `max ${esc(g.gradoMax)}`, g.nFlash && `${g.nFlash} ⚡`, g.nRifatti && `${g.nRifatti} 🔁`, n && np && `${np} ✗`].filter(Boolean).join(' · ')}</small></span>
        <span class="giorno-gradi" aria-hidden="true">${mini}</span>
      </summary>
      <ul>${g.salite.map((s) => `<li><a href="#/blocco/${esc(s.blocco_id)}">
        <span class="grado mini ${classeGrado(s.blocco.grado)}">${esc(testoGrado(s.blocco))}</span>
        <span><span class="${s.blocco.nome ? '' : 'senza-nome'}">${esc(nomeBlocco(s.blocco))}</span>${s.flash ? ' ⚡' : ''}${s.ripetizione
          ? ` <small class="rifatto">🔁${s.tentativi ? ` ${esc(testoTentativi(s.tentativi))}` : ''}</small>`
          : (s.tentativi && s.tentativi > 1 ? ` <small class="tentativi">${esc(testoTentativi(s.tentativi))}</small>` : '')}</span>
        ${s.blocco.benchmark ? '<span class="badge bench" title="Benchmark">★ B</span>' : '<span></span>'}
      </a></li>`).join('')}${g.provati.map((t) => `<li class="provato"><a href="#/blocco/${esc(t.blocco_id)}">
        <span class="grado mini ${classeGrado(t.blocco.grado)}">${esc(testoGrado(t.blocco))}</span>
        <span><span class="${t.blocco.nome ? '' : 'senza-nome'}">${esc(nomeBlocco(t.blocco))}</span> <small class="tentativi">✗ ${esc(testoTentativi(t.tentativi).replace('al primo colpo', '1 tentativo'))}</small></span>
        <span></span>
      </a></li>`).join('')}</ul>
    </details>`;
  }).join('');
}

export function monta(main) {
  impostaHeader({ titolo: 'Il mio profilo' });
  let offlineDemo = false;
  let scheda = leggiScheda();
  const giorniAperti = new Set(); // giornate aperte nel diario: restano aperte quando arrivano dati nuovi

  function render() {
    const me = dati.getMe();
    if (!me) return;
    const der = dati.getDerivato();
    const st = statisticheUtente(der, me.id);
    const perGrado = progressoPerGrado(der, me.id);
    const benchPerGrado = progressoPerGrado(der, me.id, { soloBenchmark: true });
    const obiettivi = der.blocchi.filter((b) => b.progetto);
    const mieiInApertura = der.blocchi.filter((b) => b.in_apertura && b.tracciatore_id === me.id);
    const stato = dati.getStato();
    const provati = (stato.provati || []).map((t) => ({ ...t, blocco: der.perId.get(t.blocco_id) })).filter((t) => t.blocco);
    const giorni = giornate(st.salite, provati);
    const liv = testoLivello(stato.livello);
    // Admin: blocchi la cui difficoltà vera (stimata dalle salite) è lontana più di un grado da quella segnata
    const daRivedere = me.admin ? der.blocchi.filter((b) => b.grado && b.dSd !== null && b.dSd < 0.7 && Math.abs(b.d - b.idxGrado) >= 1)
      .sort((a, b) => Math.abs(b.d - b.idxGrado) - Math.abs(a.d - a.idxGrado)) : [];
    const sync = dati.getSync();
    const senzaPin = me.admin ? dati.getStato().utenti.filter((u) => u.senza_pin).length : 0;
    const pannello = (id, contenuto) => `<div role="tabpanel" id="pan-${id}" aria-labelledby="tab-${id}" class="pannello-scheda" ${scheda === id ? '' : 'hidden'}>${contenuto}</div>`;

    main.innerHTML = `
      <div class="profilo">
        <div class="profilo-testa">
          <span class="avatar" aria-hidden="true">${esc(me.nome.slice(0, 1).toUpperCase())}</span>
          <div><h2>${esc(me.nome)}</h2>${me.admin ? '<span class="badge admin">Admin</span>' : ''}</div>
        </div>

        <div class="schede" role="tablist" aria-label="Sezioni del profilo">
          ${SCHEDE.map(([id, nome]) => `<button type="button" role="tab" id="tab-${id}" data-scheda="${id}"
            aria-selected="${scheda === id}" tabindex="${scheda === id ? 0 : -1}">${nome}</button>`).join('')}
        </div>

        ${pannello('riepilogo', `
          ${liv ? `<a class="riga-livello" href="#/training"><span>Livello</span>
            <b><span class="grado mini ${classeGrado(liv.gradoTondo)}">${esc(liv.grado)}</span></b>
            <span class="testo-tenue">${esc(liv.margine)} · ${liv.punteggio} punti${liv.provvisorio ? ' · provvisorio' : ''}</span></a>` : ''}
          <div class="tessere">
            <div class="tessera"><b>${st.nBlocchi}</b><span>blocchi saliti</span></div>
            <div class="tessera"><b>${st.gradoMax || '–'}</b><span>grado massimo</span></div>
            <div class="tessera"><b>${st.nFlash}</b><span>flash ⚡</span></div>
            <div class="tessera"><b>${st.nBenchmark}</b><span>benchmark saliti</span></div>
            <div class="tessera"><b>${giorni.length}</b><span>giornate</span></div>
            <div class="tessera"><b>${st.tracciati}</b><span>tracciati da te</span></div>
          </div>
          <section class="sezione" aria-labelledby="t-grado">
            <h2 id="t-grado">Blocchi fatti per grado</h2>
            ${perGrado.length
              ? `<p class="testo-tenue sottotitolo">fatti / disponibili · la parte piena è quanti ne hai fatti</p>
                 ${colonne(perGrado, 'Blocchi fatti per grado, sui disponibili')}`
              : '<p class="testo-tenue">Ancora nessun blocco.</p>'}
          </section>
          ${benchPerGrado.length ? `<section class="sezione" aria-labelledby="t-bench">
            <h2 id="t-bench">★ Benchmark fatti per grado</h2>
            ${colonne(benchPerGrado, 'Benchmark fatti per grado, sui disponibili')}
          </section>` : ''}`)}

        ${pannello('diario', `<div class="diario">${htmlDiario(giorni, giorniAperti)}</div>`)}

        ${pannello('obiettivi', `
          <section class="sezione" aria-labelledby="t-obiettivi">
            <h2 id="t-obiettivi">Obiettivi (${obiettivi.length})</h2>
            ${obiettivi.length
              ? `<ul class="lista-blocchi" style="padding:0">${obiettivi.map(voceBlocco).join('')}</ul>`
              : '<p class="testo-tenue">Nessun obiettivo. Aggiungi i blocchi che vuoi chiudere dalla loro pagina.</p>'}
          </section>
          ${mieiInApertura.length ? `<section class="sezione" aria-labelledby="t-apertura">
            <h2 id="t-apertura">🚧 I tuoi progetti in apertura (${mieiInApertura.length})</h2>
            <ul class="lista-blocchi" style="padding:0">${mieiInApertura.map(voceBlocco).join('')}</ul>
          </section>` : ''}`)}

        ${pannello('altro', `
          ${me.admin ? `<section class="sezione" aria-labelledby="t-admin">
            <h2 id="t-admin">Admin</h2>
            <p class="testo-tenue">Prese mappate: ${dati.getStato().prese.length}. Per promuovere un blocco a benchmark apri la sua pagina.</p>
            ${senzaPin ? `<p class="avviso">${senzaPin === 1
              ? '1 utente non ha ancora il PIN: non può entrare finché non glielo imposti da Utenti.'
              : `${senzaPin} utenti non hanno ancora il PIN: non possono entrare finché non glielo imposti da Utenti.`}</p>` : ''}
            <div class="riga-azioni"><a class="btn" href="#/utenti">Utenti</a><a class="btn" href="#/mappa">Mappa prese</a></div>
            ${daRivedere.length ? `<h3>Gradi da rivedere</h3>
              <p class="testo-tenue">Dalle salite e dai tentativi di tutti, questi blocchi sembrano più facili o più duri del grado segnato.</p>
              <ul class="lista-rivedere">${daRivedere.map((b) => {
                const stimato = GRADI[Math.min(GRADI.length - 1, Math.max(0, Math.round(b.d)))];
                return `<li><a href="#/blocco/${esc(b.id)}"><span class="${b.nome ? '' : 'senza-nome'}">${esc(nomeBlocco(b))}</span>
                  <span>${esc(b.grado)} → sembra <b>${esc(stimato)}</b></span></a></li>`;
              }).join('')}</ul>` : ''}
          </section>` : ''}
          <section class="sezione" aria-labelledby="t-dati">
            <h2 id="t-dati">Dati</h2>
            <p class="testo-tenue">Ultimo aggiornamento: ${formattaOra(sync.ultima)}${sync.inAttesa ? ` · ${sync.inAttesa} modifiche in attesa di invio` : ''}</p>
            <div class="riga-azioni">
              <button type="button" class="btn" data-azione="aggiorna">Aggiorna ora</button>
              <button type="button" class="btn pericolo" data-azione="esci">Esci</button>
            </div>
            <p class="testo-tenue">L'app si comporta in modo strano o non si aggiorna?
              <button type="button" class="link-testo" data-azione="ricarica-app">Ricaricala da zero</button>
              (resti collegato e non perdi nulla).</p>
            <p class="testo-tenue info-tecniche">Info tecniche: schermo ${screen.width}×${screen.height} ·
              pagina ${document.documentElement.clientWidth}×${document.documentElement.clientHeight} ·
              app ${Math.round(document.body.getBoundingClientRect().height)} ·
              ${navigator.standalone === true ? 'aperta dalla Home' : 'nel browser'}${document.documentElement.classList.contains('fascia-sotto') ? ' (fascia sotto)' : ''} · server ${esc(dati.getStato().versione || '?')}</p>
          </section>
          ${MOCK ? `<section class="sezione" aria-labelledby="t-demo">
            <h2 id="t-demo">Strumenti demo</h2>
            <p class="testo-tenue">Il backend è simulato nel browser (vero Code.gs su un finto Sheet).</p>
            <div class="riga-azioni">
              <button type="button" class="btn" data-azione="offline" aria-pressed="${offlineDemo}">${offlineDemo ? 'Torna online' : 'Simula offline'}</button>
              <button type="button" class="btn pericolo" data-azione="reset-demo">Reimposta dati demo</button>
            </div>
          </section>` : ''}`)}
      </div>`;
  }

  /** Cambia scheda senza ridisegnare tutto (la selezione segue il focus, come nei gruppi di radio). */
  function scegli(id, { focus = false } = {}) {
    scheda = id;
    try { localStorage.setItem(K_SCHEDA, id); } catch (e) { /* niente */ }
    for (const tab of main.querySelectorAll('[role=tab]')) {
      const sel = tab.dataset.scheda === id;
      tab.setAttribute('aria-selected', String(sel));
      tab.tabIndex = sel ? 0 : -1;
      if (sel && focus) tab.focus();
    }
    for (const p of main.querySelectorAll('[role=tabpanel]')) p.hidden = p.id !== `pan-${id}`;
  }

  main.addEventListener('keydown', (e) => {
    const tab = e.target.closest('[role=tab]');
    if (!tab) return;
    const ids = SCHEDE.map(([id]) => id);
    const i = ids.indexOf(tab.dataset.scheda);
    const nuovo = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: ids.length - 1 }[e.key];
    if (nuovo === undefined) return;
    e.preventDefault();
    scegli(ids[(nuovo + ids.length) % ids.length], { focus: true });
  });

  // Giornate del diario aperte/chiuse: le ricorda finché resti nel profilo
  main.addEventListener('toggle', (e) => {
    const g = e.target.closest && e.target.closest('details[data-giorno]');
    if (!g) return;
    if (g.open) giorniAperti.add(g.dataset.giorno);
    else giorniAperti.delete(g.dataset.giorno);
    if (!g.open && giorniAperti.size === 0) giorniAperti.add('-'); // tutte chiuse per scelta: non riaprire la prima
  }, true);

  main.addEventListener('click', async (e) => {
    const tab = e.target.closest('[role=tab]');
    if (tab) { scegli(tab.dataset.scheda); return; }
    const el = e.target.closest('[data-azione]');
    if (!el) return;
    switch (el.dataset.azione) {
      case 'aggiorna':
        await dati.sincronizza();
        render();
        break;
      case 'ricarica-app': {
        // Toglie i file dell'app salvati sul telefono e li riscarica; login e dati restano (localStorage)
        try {
          if (window.caches) await Promise.all((await caches.keys()).map((k) => caches.delete(k)));
          const reg = navigator.serviceWorker && await navigator.serviceWorker.getRegistration();
          if (reg) await reg.unregister();
        } catch (err) { /* si ricarica comunque */ }
        location.reload();
        break;
      }
      case 'esci': {
        const n = dati.getSync().inAttesa;
        if (n && !(await conferma({
          titolo: 'Uscire comunque?',
          testo: `${n} ${n === 1 ? 'modifica non è ancora stata salvata' : 'modifiche non sono ancora state salvate'} sul server: uscendo andranno perse.`,
          ok: 'Esci',
          pericolo: true,
        }))) return;
        dati.logout();
        location.hash = '#/login';
        break;
      }
      case 'offline': {
        const mock = await strumentiMock();
        offlineDemo = !mock.isOffline();
        mock.impostaOffline(offlineDemo);
        toast(offlineDemo ? 'Offline simulato: le modifiche restano in coda.' : 'Di nuovo online.');
        if (!offlineDemo) dati.sincronizza();
        render();
        break;
      }
      case 'reset-demo': {
        if (!(await conferma({ titolo: 'Reimpostare la demo?', testo: 'Tutti i dati demo tornano a quelli iniziali.', ok: 'Reimposta', pericolo: true }))) return;
        const mock = await strumentiMock();
        mock.reimposta();
        dati.logout();
        location.hash = '#/login';
        break;
      }
      default:
    }
  });

  if (MOCK) strumentiMock().then((m) => { offlineDemo = m.isOffline(); render(); });
  render();
  return { aggiorna: render };
}
