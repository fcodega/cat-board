/**
 * Training: tabata impostabile (lavoro, riposo, round, preparazione). Il timer gira a tutto
 * schermo in un <dialog>, suona negli ultimi 3 secondi e a ogni cambio di fase (anche col telefono
 * in silenzioso) e tiene lo schermo acceso (Screen Wake Lock, dove c'è).
 * A scelta (interruttore, spento di base) propone un blocco per round in base al livello e il
 * timer mostra la foto con le prese del blocco del round.
 */
import * as dati from '../dati.js';
import { Pannello } from '../pannello.js';
import {
  TABATA_DEFAULT, TABATA_LIMITI, normalizzaTabata, fasiTabata, durataTabata, proponiTraining,
} from '../logica.js';
import {
  $, esc, impostaHeader, classeGrado, testoGrado, nomeBlocco, festeggia, ICONE,
} from '../ui.js';

const CONFIG = self.CATBOARD_CONFIG;
const K_IMPOSTAZIONI = 'cb.training';
const K_CON_BLOCCHI = 'cb.training.blocchi'; // '1' = mostra un blocco per round nel timer
// Interruttore nativo (input switch) solo su Safari; altrove resta una casella normale
const SWITCH_NATIVO = 'switch' in HTMLInputElement.prototype;
const CAMPI = [
  ['lavoro', 'Lavoro', 'secondi', 5],
  ['riposo', 'Riposo', 'secondi', 5],
  ['round', 'Round', '', 1],
  ['preparazione', 'Preparazione', 'secondi', 5],
];
const RAPIDI = [
  ['Classico', { lavoro: 20, riposo: 10, round: 8 }],
  ['Resistenza', { lavoro: 40, riposo: 20, round: 6 }],
  ['Forza', { lavoro: 10, riposo: 50, round: 6 }],
];
const NOMI_FASE = { preparazione: 'Preparati', lavoro: 'Lavoro', riposo: 'Riposo' };

let propostaIds = null; // resta la stessa tornando sulla pagina, finché non chiedi "Altri"

function leggiImpostazioni() {
  try {
    return normalizzaTabata({ ...TABATA_DEFAULT, ...JSON.parse(localStorage.getItem(K_IMPOSTAZIONI) || '{}') });
  } catch (e) {
    return { ...TABATA_DEFAULT };
  }
}
function salvaImpostazioni(imp) {
  try { localStorage.setItem(K_IMPOSTAZIONI, JSON.stringify(imp)); } catch (e) { /* niente */ }
}
function leggiConBlocchi() {
  try { return localStorage.getItem(K_CON_BLOCCHI) === '1'; } catch (e) { return false; }
}
function salvaConBlocchi(si) {
  try { localStorage.setItem(K_CON_BLOCCHI, si ? '1' : '0'); } catch (e) { /* niente */ }
}
const mmss = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

export function monta(main) {
  impostaHeader({ titolo: 'Training' });
  let imp = leggiImpostazioni();

  function proposta() {
    const der = dati.getDerivato();
    const me = dati.getMe();
    const quanti = Math.min(imp.round, 4);
    if (propostaIds) {
      const blocchi = propostaIds.map((id) => der.perId.get(id)).filter(Boolean);
      if (blocchi.length === Math.min(quanti, propostaIds.length) && blocchi.length) {
        return { blocchi: blocchi.slice(0, quanti), riferimento: proponiTraining(der, me.id, 0).riferimento };
      }
    }
    const p = proponiTraining(der, me.id, quanti);
    propostaIds = p.blocchi.map((b) => b.id);
    return p;
  }

  function render() {
    if (!dati.getMe()) return;
    const conBlocchi = leggiConBlocchi();
    const p = conBlocchi && dati.haDati() ? proposta() : { blocchi: [], riferimento: null };
    const durata = durataTabata(imp);
    main.innerHTML = `
      <div class="training">
        <section class="sezione scheda-training" aria-labelledby="t-tabata">
          <h2 id="t-tabata">Tabata</h2>
          <div class="rapidi" role="group" aria-label="Impostazioni rapide">
            ${RAPIDI.map(([nome, v]) => `<button type="button" class="chip" data-rapido="${esc(nome)}">${esc(nome)} ${v.lavoro}"/${v.riposo}" × ${v.round}</button>`).join('')}
          </div>
          <div class="campi-tabata">
            ${CAMPI.map(([k, etichetta, unita, passo]) => `
              <div class="campo-num">
                <label for="tb-${k}">${etichetta}${unita ? ` <small>(${unita})</small>` : ''}</label>
                <div class="stepper">
                  <button type="button" class="btn-icona" data-passo="${k}:-${passo}" aria-label="${etichetta}: meno ${passo}">−</button>
                  <input id="tb-${k}" name="${k}" type="number" inputmode="numeric" min="${TABATA_LIMITI[k][0]}" max="${TABATA_LIMITI[k][1]}" step="1" value="${imp[k]}">
                  <button type="button" class="btn-icona" data-passo="${k}:${passo}" aria-label="${etichetta}: più ${passo}">+</button>
                </div>
              </div>`).join('')}
          </div>
          <p class="durata-tabata" id="durata">Durata totale: <b>${mmss(durata)}</b></p>
        </section>

        <section class="sezione" aria-labelledby="t-proposti">
          <div class="riga-titolo">
            <h2 id="t-proposti">Blocchi</h2>
            ${p.blocchi.length ? `<button type="button" class="btn" data-azione="altri">${ICONE.aggiorna}<span>Altri</span></button>` : ''}
          </div>
          <label class="spunta interruttore${SWITCH_NATIVO ? ' nativo' : ''}">
            <span>Mostra un blocco per round nel timer
              <small>Con la foto e le prese. Spento: vedi solo il timer.</small></span>
            <input id="tb-blocchi" type="checkbox" switch${conBlocchi ? ' checked' : ''}>
          </label>
          ${!conBlocchi ? '' : p.blocchi.length ? `
            <p class="testo-tenue">Intorno a due gradi sotto il tuo massimo${p.riferimento ? ` (${esc(p.riferimento)})` : ''}, così tieni il ritmo.
              ${imp.round > p.blocchi.length ? 'Si ripetono a giro, un blocco per round.' : 'Uno per round.'}</p>
            <ol class="proposti">${p.blocchi.map((b, i) => `<li><a href="#/blocco/${esc(b.id)}">
              <span class="num-round">${i + 1}</span>
              <span class="grado mini ${classeGrado(b.grado)}">${esc(testoGrado(b))}</span>
              <span class="${b.nome ? '' : 'senza-nome'}">${esc(nomeBlocco(b))}</span></a></li>`).join('')}</ol>`
            : `<p class="testo-tenue">${dati.haDati() ? 'Ancora nessun blocco da proporre: il timer funziona lo stesso.' : 'Caricamento…'}</p>`}
        </section>

        <button type="button" class="btn primario grande" data-azione="inizia">▶ Inizia</button>
        <p class="testo-tenue piccolo">I bip suonano anche col telefono in silenzioso: il volume è quello dei tasti laterali. Lo schermo resta acceso durante il training.</p>
      </div>`;
  }

  function aggiornaDurata() {
    const el = $('#durata', main);
    if (el) el.innerHTML = `Durata totale: <b>${mmss(durataTabata(imp))}</b>`;
  }
  function imposta(nuove, { ridisegna = false } = {}) {
    const primaRound = imp.round;
    imp = normalizzaTabata({ ...imp, ...nuove });
    salvaImpostazioni(imp);
    for (const [k] of CAMPI) {
      const input = main.querySelector(`[name=${k}]`);
      if (input && document.activeElement !== input) input.value = imp[k];
    }
    aggiornaDurata();
    if (ridisegna || Math.min(primaRound, 4) !== Math.min(imp.round, 4)) { propostaIds = null; render(); }
  }

  main.addEventListener('click', (e) => {
    const passo = e.target.closest('[data-passo]');
    if (passo) {
      const [k, d] = passo.dataset.passo.split(':');
      imposta({ [k]: imp[k] + Number(d) });
      return;
    }
    const rapido = e.target.closest('[data-rapido]');
    if (rapido) {
      imposta(RAPIDI.find(([n]) => n === rapido.dataset.rapido)[1]);
      return;
    }
    const az = e.target.closest('[data-azione]');
    if (!az) return;
    if (az.dataset.azione === 'altri') { propostaIds = null; render(); }
    if (az.dataset.azione === 'inizia') avviaTimer(imp, leggiConBlocchi() && dati.haDati() ? proposta().blocchi : []);
  });
  main.addEventListener('change', (e) => {
    if (e.target.matches('.campo-num input')) imposta({ [e.target.name]: e.target.value });
    if (e.target.id === 'tb-blocchi') {
      salvaConBlocchi(e.target.checked);
      render();
      $('#tb-blocchi', main)?.focus(); // il ridisegno non deve far perdere il punto a chi usa la tastiera
    }
  });

  render();
  return {
    aggiorna() {
      // i dati nuovi non devono cancellare un numero che stai scrivendo
      if (!main.contains(document.activeElement) || document.activeElement === document.body) render();
    },
  };
}

/* ---------- Timer a tutto schermo ---------- */

/*
 * Bip: onda quadra a volume quasi pieno e costante (non sfumato), tra 1 e 2 kHz, dove l'altoparlante
 * del telefono rende di più. Misurati in Edge con un filtro che imita l'altoparlante: da 15 a 31 dB
 * sopra i bip di prima (sinusoidi sfumate, quella del riposo a 440 Hz si sentiva appena). Picco 0,8: niente
 * distorsione, purché due bip non si sovrappongano (vedi tick).
 */
const VOLUME = 0.85;
const BIP = {
  conto: [1500, 0.15], // 3, 2, 1
  lavoro: [2000, 0.5],
  riposo: [1000, 0.5],
};
let audio = null;
function preparaAudio() {
  // iPhone: col tipo "playback" i suoni partono anche con l'interruttore del silenzioso (iOS 16.4+).
  // Va impostato prima di far partire l'audio.
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) { /* niente */ }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  try {
    audio = audio || new AC();
    riprendiAudio();
  } catch (e) { audio = null; }
}
// iOS sospende l'audio se l'app va in secondo piano o arriva una chiamata ("interrupted")
function riprendiAudio() {
  if (audio && audio.state !== 'running') audio.resume().catch(() => {});
}
function chiudiAudio() {
  try { if (audio && audio.state === 'running') audio.suspend().catch(() => {}); } catch (e) { /* niente */ }
  try { if (navigator.audioSession) navigator.audioSession.type = 'auto'; } catch (e) { /* niente */ }
}
function bip([freq, durata]) {
  if (!audio) return;
  try {
    const t = audio.currentTime + 0.005;
    const osc = audio.createOscillator();
    const g = audio.createGain();
    osc.type = 'square';
    osc.frequency.value = freq;
    // attacco e rilascio di pochi millisecondi: niente "clic", il resto a volume pieno
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(VOLUME, t + 0.005);
    g.gain.setValueAtTime(VOLUME, t + durata - 0.03);
    g.gain.linearRampToValueAtTime(0, t + durata);
    osc.connect(g).connect(audio.destination);
    osc.start(t);
    osc.stop(t + durata + 0.02);
  } catch (e) { /* niente */ }
}

function avviaTimer(imp, blocchi) {
  const dlg = $('#dlg-timer');
  const fasi = fasiTabata(imp);
  if (!fasi.length || dlg.open) return;
  preparaAudio(); // qui siamo dentro il tocco su "Inizia": iOS permette l'audio solo così

  const box = $('.timer', dlg);
  const el = (c) => box.querySelector(`[data-campo=${c}]`);
  const stato = dati.getStato();
  const bloccoDelRound = (r) => (blocchi.length ? blocchi[(Math.max(r, 1) - 1) % blocchi.length] : null);
  let pannello = null;
  const contPannello = $('#timer-pannello', dlg);
  contPannello.innerHTML = '';
  if (blocchi.length) {
    pannello = new Pannello(contPannello, { src: CONFIG.FOTO_PANNELLO, raggio: CONFIG.RAGGIO_PRESA, modalita: 'vista' });
    pannello.setPrese(stato.prese);
  }
  contPannello.parentElement.hidden = !blocchi.length;
  box.classList.toggle('solo', !blocchi.length); // solo il timer, a cifre più grandi

  let inizio = performance.now();
  let pausaDa = null;
  let indice = -1;
  let ultimoSecondo = null;
  let intervallo = 0;
  let sveglia = null;
  let finito = false;

  async function tieniAcceso() {
    try { if ('wakeLock' in navigator) sveglia = await navigator.wakeLock.request('screen'); } catch (e) { sveglia = null; }
  }
  function lasciaSpegnere() {
    try { if (sveglia) sveglia.release(); } catch (e) { /* niente */ }
    sveglia = null;
  }
  const alRitorno = () => {
    if (document.visibilityState !== 'visible' || finito) return;
    riprendiAudio();
    if (!pausaDa) tieniAcceso();
  };

  function mostraBlocco(f) {
    const r = f.tipo === 'riposo' ? f.round + 1 : f.round;
    const b = bloccoDelRound(r);
    el('blocco').innerHTML = b
      ? `${f.tipo === 'lavoro' ? '' : `<span class="testo-tenue">${f.tipo === 'riposo' ? 'Prossimo' : 'Primo'}:</span> `}<span class="grado mini ${classeGrado(b.grado)}">${esc(testoGrado(b))}</span> <b>${esc(nomeBlocco(b))}</b>`
      : '';
    if (pannello && b) pannello.setStati(new Map(b.prese.map((p) => [p.id, p.tipo])));
  }

  function cambiaFase(f) {
    box.dataset.fase = f.tipo;
    el('fase').textContent = NOMI_FASE[f.tipo];
    el('round').textContent = f.round ? `Round ${f.round} di ${imp.round}` : `${imp.round} round`;
    el('annuncio').textContent = `${NOMI_FASE[f.tipo]}${f.round ? `, round ${f.round} di ${imp.round}` : ''}`;
    mostraBlocco(f);
    if (f.tipo === 'lavoro') { bip(BIP.lavoro); navigator.vibrate?.(250); } else if (f.tipo === 'riposo') { bip(BIP.riposo); navigator.vibrate?.([100, 80, 100]); }
  }

  function fine() {
    finito = true;
    clearInterval(intervallo);
    lasciaSpegnere();
    box.dataset.fase = 'fine';
    el('fase').textContent = 'Finito!';
    el('round').textContent = `${imp.round} round · ${mmss(durataTabata(imp))}`;
    el('tempo').textContent = '🎉';
    el('avanzamento').style.width = '100%';
    el('annuncio').textContent = 'Training finito';
    el('blocco').textContent = '';
    $('[data-timer=pausa]', dlg).hidden = true;
    $('[data-timer=stop]', dlg).textContent = 'Chiudi';
    bip(BIP.conto); setTimeout(() => bip(BIP.conto), 220); setTimeout(() => bip([BIP.lavoro[0], 0.6]), 440);
    navigator.vibrate?.([200, 100, 200, 100, 400]);
    festeggia();
  }

  function tick() {
    if (pausaDa || finito) return;
    const t = (performance.now() - inizio) / 1000;
    let prima = 0;
    let i = 0;
    for (; i < fasi.length && t >= prima + fasi[i].durata; i++) prima += fasi[i].durata;
    if (i >= fasi.length) { fine(); return; }
    const f = fasi[i];
    const nuova = i !== indice;
    if (nuova) { indice = i; ultimoSecondo = null; cambiaFase(f); }
    const resto = Math.max(1, Math.ceil(prima + f.durata - t));
    if (resto !== ultimoSecondo) {
      ultimoSecondo = resto;
      el('tempo').textContent = mmss(resto);
      // in una fase di 3 secondi o meno il bip del cambio fase vale già come "3": due insieme distorcono
      const haGiaSuonato = nuova && f.tipo !== 'preparazione';
      if (resto <= 3 && !haGiaSuonato) bip(BIP.conto);
    }
    el('avanzamento').style.width = `${Math.min(100, ((t - prima) / f.durata) * 100)}%`;
  }

  function pausa() {
    const btn = $('[data-timer=pausa]', dlg);
    if (pausaDa) {
      inizio += performance.now() - pausaDa;
      pausaDa = null;
      btn.textContent = 'Pausa';
      box.classList.remove('in-pausa');
      riprendiAudio(); // il tocco su "Riprendi" permette a iOS di ripartire se l'aveva sospeso
      tieniAcceso();
    } else {
      pausaDa = performance.now();
      btn.textContent = 'Riprendi';
      box.classList.add('in-pausa');
      lasciaSpegnere();
    }
  }

  function alClick(e) {
    const b = e.target.closest('[data-timer]');
    if (!b) return;
    if (b.dataset.timer === 'pausa') pausa();
    else dlg.close();
  }
  function allaChiusura() {
    finito = true;
    clearInterval(intervallo);
    lasciaSpegnere();
    chiudiAudio(); // libera l'audio: la musica di altre app può ripartire
    document.removeEventListener('visibilitychange', alRitorno);
    dlg.removeEventListener('click', alClick);
    if (pannello) pannello.distruggi();
    contPannello.innerHTML = '';
    box.classList.remove('in-pausa');
  }

  // stato iniziale
  $('[data-timer=pausa]', dlg).hidden = false;
  $('[data-timer=pausa]', dlg).textContent = 'Pausa';
  $('[data-timer=stop]', dlg).textContent = 'Stop';
  dlg.addEventListener('click', alClick);
  dlg.addEventListener('close', allaChiusura, { once: true });
  document.addEventListener('visibilitychange', alRitorno);
  dlg.showModal();
  tieniAcceso();
  inizio = performance.now();
  tick();
  intervallo = setInterval(tick, 200);
}
