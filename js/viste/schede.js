/**
 * Schede degli attrezzi: elenco (#/schede) e scheda (#/scheda/<protocollo>) con il disegno del Beastmaker
 * e le prese da usare, o del pan Güllich con le mosse di ogni problema. htmlScheda serve anche alla seduta.
 */
import * as dati from '../dati.js';
import { PROTOCOLLI, protocolliDita, oggiISO, GRADI } from '../logica.js';
import {
  svgBeastmaker, svgCampus, testoPassi, SCHEDE_BM, PROBLEMI_CAMPUS, CAMPUS_BLOCCATI, sedutaCampus, problemaCampus,
} from '../attrezzi.js';
import { esc, impostaHeader } from '../ui.js';

const K_TIMER = 'cb.training';
const K_TIMER_BLOCCHI = 'cb.training.blocchi';
const GRUPPI = [
  ['Beastmaker 1000', ['test-sosp20', 'bm1000-rip', 'bm1000-max', 'abrahangs']],
  ['Beastmaker 2000', ['bm2000-rip', 'trazioni-braccio']],
  ['Allena-pinza', ['pinza']],
  ['Pan Güllich', ['campus-piedi', 'campus-3', 'campus-2']],
];
const nomeGrado = (i) => GRADI[Math.min(GRADI.length - 1, Math.max(0, i))];

/** Imposta il Timer coi tempi del protocollo e lo apre. */
export function apriTimer(id) {
  const pr = PROTOCOLLI[id];
  if (!pr) return;
  try {
    localStorage.setItem(K_TIMER, JSON.stringify(pr.timer));
    localStorage.setItem(K_TIMER_BLOCCHI, '0');
  } catch (e) { /* niente */ }
  location.hash = '#/timer';
}

function htmlProblema(p, limite) {
  const bloccato = limite !== null && limite !== undefined && limite < p.minimo;
  return `<article class="problema${bloccato ? ' bloccato' : ''}" data-problema="${esc(p.id)}">
    <div class="problema-disegno">${svgCampus(p.passi, { titolo: p.nome })}</div>
    <div class="problema-testo">
      <h4>${esc(p.nome)}${p.piedi ? ' <span class="badge">coi piedi</span>' : ''}${bloccato ? ` <span class="badge">dal ${esc(nomeGrado(p.minimo))}</span>` : ''}</h4>
      <p class="passi">${esc(testoPassi(p.passi))}</p>
      <p>${esc(p.scopo)}</p>
      <p class="testo-tenue"><b>${esc(p.dose)}</b> · recupero ${esc(p.riposo)}</p>
      ${p.progressione ? `<p class="testo-tenue">Poi: ${esc(p.progressione)}</p>` : ''}
      ${p.note ? `<p class="testo-tenue">${esc(p.note)}</p>` : ''}
    </div>
  </article>`;
}

/**
 * HTML di una scheda. `limite` = grado limite (indice) di chi guarda; `seduta`: versione per la seduta
 * (problemi del giorno nell'ordine giusto, senza le parti generali).
 */
export function htmlScheda(id, { limite = null, seduta = false, indice = 0, sedute2 = Infinity } = {}) {
  const pr = PROTOCOLLI[id];
  if (!pr) return '';
  const bm = SCHEDE_BM[id];
  let corpo = '';
  if (bm) {
    corpo = `<ol class="esercizi-bm">${bm.esercizi.map((e) => `<li>
        ${svgBeastmaker(bm.modello, e.prese, { titolo: `${pr.attrezzo}: ${e.presa}` })}
        <h4>${esc(e.titolo)}</h4>
        <p>${esc(e.presa)}</p>
        <p class="testo-tenue"><b>${esc(e.tempi)}</b>${e.riposo ? ` · recupero ${esc(e.riposo)}` : ''}</p>
        ${e.testo ? `<p class="testo-tenue">${esc(e.testo)}</p>` : ''}
      </li>`).join('')}</ol>
      ${bm.braccia ? `<p>${esc(bm.braccia)}</p>` : ''}
      ${bm.giri ? `<p><b>${esc(bm.giri)}</b></p>` : ''}
      ${bm.facile ? `<p class="testo-tenue">Più facile: ${esc(bm.facile)}</p>` : ''}
      ${bm.difficile ? `<p class="testo-tenue">Più difficile: ${esc(bm.difficile)}</p>` : ''}
      <p class="testo-tenue piccolo">Mano sinistra sulla presa numerata, destra sulla sua gemella. Fonte: ${esc(bm.fonte)}</p>`;
  } else if (id.startsWith('campus')) {
    const ids = seduta ? sedutaCampus(id, limite, { indice, sedute2 }) : PROBLEMI_CAMPUS.filter((p) => p.protocollo === id).map((p) => p.id);
    const problemi = ids.map(problemaCampus).filter(Boolean);
    corpo = `${seduta && id === 'campus-2' ? '<p class="testo-tenue">Prima Gradini e Saltagradini sul 3 cm per scaldarti, poi il 2 cm.</p>' : ''}
      <div class="problemi">${problemi.map((p) => htmlProblema(p, limite)).join('')}</div>
      <p class="testo-tenue piccolo">Numeri: l'ordine delle prese. Blu la mano sinistra, arancio la destra, tratteggiato = tocca e torna, ↑ = più in alto che puoi. Si parte appesi a due mani.</p>
      ${seduta ? '' : `<h4>Cosa non propongo</h4><ul class="elenco-istruzioni">${CAMPUS_BLOCCATI.map((b) => `<li><b>${esc(b.nome)}</b>: ${esc(b.perche)}</li>`).join('')}</ul>`}`;
  }
  return `<div class="scheda">
    <ul class="elenco-istruzioni">${pr.istruzioni.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
    ${corpo}
  </div>`;
}

export function monta(main, [id]) {
  impostaHeader({ titolo: id ? (PROTOCOLLI[id] ? `${PROTOCOLLI[id].attrezzo}` : 'Scheda') : 'Schede attrezzi', indietro: id ? '#/schede' : '#/training' });

  function render() {
    const stato = dati.getStato();
    const p = protocolliDita({ profilo: stato.profilo, livello: stato.livello, test: stato.test || [], sedute: stato.sedute || [], oggi: oggiISO(), soloRequisiti: true });
    const limite = stato.livello ? Math.round(stato.livello.limite) : null;
    if (id) {
      const pr = PROTOCOLLI[id];
      if (!pr) { main.innerHTML = '<div class="messaggio"><p>Scheda non trovata.</p><a class="btn" href="#/schede">Tutte le schede</a></div>'; return; }
      const req = p.requisiti[id];
      main.innerHTML = `<div class="training schede">
        <section class="sezione">
          <h2>${esc(pr.nome)}</h2>
          ${req && !req.ok ? `<p class="avviso">Non ancora per te: ${esc(req.testo)}.</p>` : ''}
          ${htmlScheda(id, { limite })}
          <div class="riga-azioni"><button type="button" class="btn" data-azione="apri-timer" data-id="${esc(id)}">Apri nel Timer</button></div>
        </section>
      </div>`;
      return;
    }
    main.innerHTML = `<div class="training schede">
      <p class="testo-tenue">Le schede di tutti gli attrezzi, con il disegno di cosa usare. In seduta l'app ti propone quella giusta per oggi.</p>
      ${GRUPPI.map(([nome, ids]) => `<section class="sezione"><h2>${esc(nome)}</h2>
        <ul class="lista-schede">${ids.map((x) => {
          const req = p.requisiti[x];
          return `<li><a href="#/scheda/${x}"><span><b>${esc(PROTOCOLLI[x].nome)}</b>
            <small>${req && req.ok ? (PROTOCOLLI[x].facoltativo ? 'Facoltativi, a casa' : 'Per te') : `Requisito: ${esc(req ? req.testo : '')}`}</small></span><span aria-hidden="true">›</span></a></li>`;
        }).join('')}</ul></section>`).join('')}
    </div>`;
  }

  main.addEventListener('click', (e) => {
    const el = e.target.closest('[data-azione=apri-timer]');
    if (el) apriTimer(el.dataset.id);
  });
  render();
  return { aggiorna: render };
}
