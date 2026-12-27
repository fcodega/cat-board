import * as dati from '../dati.js';
import { FILTRI_DEFAULT, ORDINAMENTI, filtraBlocchi, contaFiltriAvanzati, indiceGrado } from '../logica.js';
import {
  $, esc, formattaData, classeGrado, impostaHeader, apriModulo, ICONE, testoGrado, nomeBlocco,
} from '../ui.js';

const K_FILTRI = 'cb.filtri';
// 'obiettivi' = la tua lista personale (prima si chiamava "progetti");
// 'in-apertura' = i progetti: blocchi in via di apertura, non ancora decisi del tutto.
const STATI = [['tutti', 'Tutti'], ['da-fare', 'Da fare'], ['obiettivi', 'Obiettivi'], ['saliti', 'Saliti']];

function leggiFiltri() {
  try {
    const f = JSON.parse(localStorage.getItem(K_FILTRI)) || {};
    if (f.stato === 'progetti') f.stato = 'obiettivi'; // nome vecchio
    return f;
  } catch (e) {
    return {};
  }
}
function salvaFiltri() {
  const { testo, ...daSalvare } = filtri;
  try { localStorage.setItem(K_FILTRI, JSON.stringify(daSalvare)); } catch (e) { /* niente */ }
}

const filtri = { ...FILTRI_DEFAULT, ...leggiFiltri(), testo: '' };
let scrollSalvato = 0;

/** Ordine dei blocchi come li mostra la lista (stessi filtri e ordinamento): serve allo swipe. */
export function ordineBlocchi() {
  return filtraBlocchi(dati.getDerivato().blocchi, filtri).map((b) => b.id);
}

/** Riga della lista (usata anche nel profilo). */
export function voceBlocco(b) {
  const proposto = b.gradoProposto && b.gradoProposto.grado !== b.grado
    ? `<small title="Grado proposto da chi l'ha salito">≈${esc(b.gradoProposto.grado)}</small>` : '';
  const stato = b.salitoDaMe
    ? '<span class="badge salito">✓ Salito</span>'
    : b.in_apertura ? '<span class="badge apertura">🚧 In apertura</span>'
      : b.progetto ? '<span class="badge progetto">Obiettivo</span>' : '';
  return `<li><a class="voce" href="#/blocco/${esc(b.id)}">
    <span class="grado ${classeGrado(b.grado)}">${esc(testoGrado(b))}${proposto}</span>
    <span class="voce-corpo">
      <span class="voce-nome">${b.benchmark ? '<span class="badge bench" title="Benchmark">★ B</span>' : ''}<span class="${b.nome ? '' : 'senza-nome'}">${esc(nomeBlocco(b))}</span></span>
      <span class="voce-meta">${esc(b.nomeTracciatore)} · ${formattaData(b.creato_il)} · ${b.nSalite} ${b.nSalite === 1 ? 'salita' : 'salite'}</span>
    </span>
    <span class="voce-stato">${stato}</span>
  </a></li>`;
}

export function monta(main) {
  impostaHeader({
    titolo: 'Cat Climbing',
    azioni: `<button type="button" class="btn-icona" id="btn-aggiorna" aria-label="Aggiorna i dati">${ICONE.aggiorna}</button>`,
  });
  main.innerHTML = `
    <div class="lista-top">
      <div class="riga-cerca">
        <input type="search" id="cerca" placeholder="Cerca un blocco per nome" aria-label="Cerca per nome"
          enterkeyhint="search" autocomplete="off">
        <button type="button" class="btn-icona" id="btn-filtri" aria-label="Filtri per grado e tracciatore, ordinamento">
          ${ICONE.filtri}<span class="pallino" hidden></span>
        </button>
      </div>
      <div class="chips" role="group" aria-label="Mostra">
        ${STATI.map(([v, t]) => `<button type="button" class="chip" data-stato="${v}" aria-pressed="false">${t}</button>`).join('')}
        <button type="button" class="chip" data-bench aria-pressed="false">★ Benchmark</button>
        <button type="button" class="chip" data-stato="in-apertura" aria-pressed="false">🚧 Progetti<span class="conta-chip"></span></button>
      </div>
    </div>
    <div id="avvisi"></div>
    <p class="conteggio" id="conteggio"></p>
    <ul class="lista-blocchi" id="lista"></ul>`;

  const cerca = $('#cerca', main);
  cerca.value = filtri.testo;

  function render() {
    const me = dati.getMe();
    const der = dati.getDerivato();
    const pronti = dati.haDati();
    const elenco = filtraBlocchi(der.blocchi, filtri);

    let avvisi = '';
    if (!pronti) avvisi = '<p class="caricamento">Caricamento dei blocchi…</p>';
    else if (!dati.getStato().prese.length) {
      avvisi = me && me.admin
        ? `<div class="messaggio"><p>Prima di tutto mappa le prese sulla foto del pannello.</p>
           <a class="btn primario" href="#/mappa">Mappa le prese</a></div>`
        : '<div class="messaggio"><p>L\'admin non ha ancora mappato le prese del pannello.</p></div>';
    }
    $('#avvisi', main).innerHTML = avvisi;
    $('#conteggio', main).textContent = pronti
      ? `${elenco.length} ${elenco.length === 1 ? 'blocco' : 'blocchi'} · ${ORDINAMENTI[filtri.ordina] || ''}` : '';

    let righe = elenco.map(voceBlocco).join('');
    if (!righe && pronti && filtri.stato === 'in-apertura') {
      righe = `<li class="vuoto"><span class="emoji" aria-hidden="true">🚧</span><p>Nessun progetto in apertura.<br>
        Quando tracci un blocco e non hai ancora deciso tutto (prese, nome, grado), salvalo come progetto.</p>
        <a class="btn primario" href="#/nuovo">Nuovo blocco</a></li>`;
    } else if (!righe && pronti && dati.getStato().prese.length) {
      righe = der.blocchi.length
        ? `<li class="vuoto"><span class="emoji" aria-hidden="true">🔍</span><p>Nessun blocco con questi filtri.</p>
           <button type="button" class="btn" data-azzera>Azzera filtri</button></li>`
        : `<li class="vuoto"><span class="emoji" aria-hidden="true">🧗</span><p>Ancora nessun blocco. Traccia il primo!</p>
           <a class="btn primario" href="#/nuovo">Nuovo blocco</a></li>`;
    }
    $('#lista', main).innerHTML = righe;

    for (const c of main.querySelectorAll('[data-stato]')) c.setAttribute('aria-pressed', String(c.dataset.stato === filtri.stato));
    main.querySelector('[data-bench]').setAttribute('aria-pressed', String(filtri.soloBenchmark));
    const nApertura = der.blocchi.filter((b) => b.in_apertura).length;
    $('.conta-chip', main).textContent = nApertura ? ` ${nApertura}` : '';
    $('#btn-filtri .pallino', main).hidden = contaFiltriAvanzati(filtri) === 0;
  }

  async function apriFiltri() {
    const der = dati.getDerivato();
    const dlg = $('#dlg-filtri');
    const nomi = new Map();
    for (const b of der.blocchi) nomi.set(b.tracciatore_id, b.nomeTracciatore);
    const tracciatori = [...nomi].sort((a, b) => a[1].localeCompare(b[1], 'it'));
    dlg.querySelector('[name=tracciatore]').innerHTML = '<option value="">Tutti</option>'
      + tracciatori.map(([id, nome]) => `<option value="${esc(id)}">${esc(nome)}</option>`).join('');
    dlg.querySelector('[name=ordina]').innerHTML = Object.entries(ORDINAMENTI)
      .map(([v, t]) => `<option value="${v}">${t}</option>`).join('');
    const { azione, valori } = await apriModulo(dlg, {
      valori: { gradoMin: filtri.gradoMin, gradoMax: filtri.gradoMax, tracciatore: filtri.tracciatore, ordina: filtri.ordina, fascia: filtri.fascia || '' },
      // Le fasce ci sono solo quando il server ha calcolato il tuo livello
      prepara: (form) => { form.querySelector('[data-campo=fascia]').hidden = !dati.getStato().livello; },
    });
    if (azione === 'ok') {
      let { gradoMin, gradoMax } = valori;
      if (gradoMin && gradoMax && indiceGrado(gradoMin) > indiceGrado(gradoMax)) [gradoMin, gradoMax] = [gradoMax, gradoMin];
      Object.assign(filtri, { gradoMin, gradoMax, tracciatore: valori.tracciatore, ordina: valori.ordina, fascia: dati.getStato().livello ? valori.fascia : '' });
    } else if (azione === 'azzera') {
      Object.assign(filtri, { gradoMin: '', gradoMax: '', tracciatore: '', ordina: 'data', fascia: '' });
    } else {
      return;
    }
    salvaFiltri();
    render();
  }

  cerca.addEventListener('input', () => {
    filtri.testo = cerca.value;
    render();
  });
  main.addEventListener('click', (e) => {
    const chip = e.target.closest('[data-stato]');
    if (chip) { filtri.stato = chip.dataset.stato; salvaFiltri(); render(); return; }
    if (e.target.closest('[data-bench]')) { filtri.soloBenchmark = !filtri.soloBenchmark; salvaFiltri(); render(); return; }
    if (e.target.closest('#btn-filtri')) { apriFiltri(); return; }
    if (e.target.closest('[data-azzera]')) {
      Object.assign(filtri, { ...FILTRI_DEFAULT });
      cerca.value = '';
      salvaFiltri();
      render();
    }
  });
  $('#btn-aggiorna').addEventListener('click', () => dati.sincronizza());

  render();
  main.scrollTop = scrollSalvato;
  return {
    aggiorna: render,
    smonta() { scrollSalvato = main.scrollTop; },
  };
}
