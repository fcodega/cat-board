/** Piccoli aiuti per il DOM: escape, date, toast, dialog, intestazione. */
import { GRADI } from './logica.js';

export const $ = (sel, radice = document) => radice.querySelector(sel);
export const $$ = (sel, radice = document) => [...radice.querySelectorAll(sel)];

const ENTITA = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (v) => String(v === null || v === undefined ? '' : v).replace(/[&<>"']/g, (c) => ENTITA[c]);

const svg = (d, extra = '') => `<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" ${extra}>${d}</svg>`;
export const ICONE = {
  indietro: svg('<path d="M15 5l-7 7 7 7"/>'),
  avanti: svg('<path d="M9 5l7 7-7 7"/>'),
  lista: svg('<path d="M8 6h12M8 12h12M8 18h12"/><circle cx="4" cy="6" r="1" fill="currentColor"/><circle cx="4" cy="12" r="1" fill="currentColor"/><circle cx="4" cy="18" r="1" fill="currentColor"/>'),
  piu: svg('<path d="M12 5v14M5 12h14"/>', 'stroke-width="2.8"'),
  timer: svg('<circle cx="12" cy="13.5" r="7.5"/><path d="M12 9.5v4l2.5 2M9.5 2.5h5M19 6l-1.5 1.5"/>'),
  utente: svg('<circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/>'),
  filtri: svg('<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>'),
  aggiorna: svg('<path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4v7h-7"/>'),
  su: svg('<path d="M6 15l6-6 6 6"/>'),
  x: svg('<path d="M6 6l12 12M18 6L6 18"/>'),
  ok: svg('<path d="M5 12.5l4.5 4.5L19 7"/>'),
  avviso: svg('<path d="M12 4l9 16H3z"/><path d="M12 10v4M12 17v.5"/>'),
};

const MESI = ['gen', 'feb', 'mar', 'apr', 'mag', 'giu', 'lug', 'ago', 'set', 'ott', 'nov', 'dic'];

/** "oggi", "ieri", "12 dic", "12 dic 2025" da AAAA-MM-GG o da un timestamp ISO. */
export function formattaData(v) {
  if (!v) return '';
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
  const d = m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : new Date(v);
  if (Number.isNaN(d.getTime())) return '';
  const oggi = new Date();
  const giorno = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((giorno(oggi) - giorno(d)) / 864e5);
  if (diff === 0) return 'oggi';
  if (diff === 1) return 'ieri';
  return `${d.getDate()} ${MESI[d.getMonth()]}${d.getFullYear() === oggi.getFullYear() ? '' : ` ${d.getFullYear()}`}`;
}

export function formattaOra(ms) {
  if (!ms) return 'mai';
  const d = new Date(ms);
  return `${formattaData(d.toISOString())} alle ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/** Fascia di colore del grado (bordo della pastiglia). */
/** Grado da mostrare: "?" se il tracciatore non l'ha ancora deciso. */
export const testoGrado = (b) => b.grado || '?';
/** Nome da mostrare: i blocchi si possono salvare anche senza nome. */
export const nomeBlocco = (b) => b.nome || 'Senza nome';

/**
 * Festa per una salita: un gatto grande al centro e una pioggia di gattini.
 * Per un benchmark è più potente (vedi festaBenchmark).
 * Con "riduci movimento" solo il gatto che appare e scompare, senza spostamenti.
 */
export function festeggia({ flash = false, benchmark = false } = {}) {
  const ridotto = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const strato = document.createElement('div');
  strato.className = benchmark ? 'festa bench' : 'festa';
  strato.setAttribute('aria-hidden', 'true');
  document.body.append(strato);
  const pezzo = (classe, testo = '') => {
    const el = document.createElement('span');
    el.className = classe;
    el.textContent = testo;
    strato.append(el);
    return el;
  };
  const animazioni = (benchmark ? festaBenchmark : festaSalita)(pezzo, { flash, ridotto });
  Promise.all(animazioni.map((a) => a.finished)).catch(() => {}).finally(() => strato.remove());
}

function festaSalita(pezzo, { flash, ridotto }) {
  const gatto = pezzo('festa-gatto', flash ? '😻' : '😸');
  const animazioni = [];
  if (ridotto) {
    animazioni.push(gatto.animate([{ opacity: 0 }, { opacity: 1, offset: 0.2 }, { opacity: 1, offset: 0.8 }, { opacity: 0 }],
      { duration: 1400, fill: 'forwards' }));
  } else {
    animazioni.push(gatto.animate([
      { transform: 'translate(-50%, -50%) scale(.2) rotate(-25deg)', opacity: 0 },
      { transform: 'translate(-50%, -50%) scale(1.2) rotate(8deg)', opacity: 1, offset: 0.3 },
      { transform: 'translate(-50%, -50%) scale(1) rotate(0deg)', opacity: 1, offset: 0.7 },
      { transform: 'translate(-50%, -90%) scale(.9) rotate(0deg)', opacity: 0 },
    ], { duration: 1700, easing: 'cubic-bezier(.2, .8, .3, 1)', fill: 'forwards' }));
    const emoji = flash ? ['🐱', '⚡', '😺', '✨', '🐾', '😻'] : ['🐱', '😺', '🐾', '✨', '😸'];
    const quanti = flash ? 26 : 18;
    for (let i = 0; i < quanti; i++) {
      const c = pezzo('festa-coriandolo', emoji[i % emoji.length]);
      const angolo = (i / quanti) * Math.PI * 2 + Math.random() * 0.5;
      const dist = 110 + Math.random() * 150;
      const dx = Math.cos(angolo) * dist;
      const dy = Math.sin(angolo) * dist - 60;
      const giro = Math.round(Math.random() * 120 - 60);
      animazioni.push(c.animate([
        { transform: 'translate(-50%, -50%) scale(.3)', opacity: 0 },
        { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(1) rotate(${giro}deg)`, opacity: 1, offset: 0.45 },
        { transform: `translate(calc(-50% + ${dx * 1.15}px), calc(-50% + ${dy + 160}px)) scale(.8) rotate(${giro * 2}deg)`, opacity: 0 },
      ], { duration: 1300 + Math.random() * 500, delay: Math.random() * 150, easing: 'cubic-bezier(.15, .7, .35, 1)', fill: 'forwards' }));
    }
  }
  return animazioni;
}

/**
 * Festa per un benchmark: il gatto con la corona piomba dall'alto e all'atterraggio fa tremare
 * la pagina, con un lampo dorato, due onde d'urto, raggi che girano, una raffica di stelle e
 * gattini e poi una pioggia di stelle dall'alto. Sotto, la scritta "Benchmark".
 * Gatto e corona hanno la stessa durata, così si muovono insieme fino all'uscita.
 */
function festaBenchmark(pezzo, { flash, ridotto }) {
  const DURATA = 2800;
  const ATTERRA = 0.1; // il gatto tocca terra a 280 ms
  const lampo = pezzo('festa-lampo');
  const raggi = pezzo('festa-raggi');
  const onde = [pezzo('festa-onda'), pezzo('festa-onda')];
  const coriandoli = [];
  const stelle = [];
  if (!ridotto) {
    const emoji = ['⭐', '🐾', '✨', '👑', '😺', '🌟', '🐱', '🏆', ...(flash ? ['⚡', '⚡'] : [])];
    for (let i = 0; i < 30; i++) coriandoli.push(pezzo('festa-coriandolo', emoji[i % emoji.length]));
    for (let i = 0; i < 16; i++) stelle.push(pezzo('festa-stella', i % 3 ? '⭐' : '🌟'));
  }
  const gatto = pezzo('festa-gatto', '😼');
  const corona = pezzo('festa-corona', '👑');
  const scritta = pezzo('festa-scritta', flash ? '★ Benchmark flash ⚡' : '★ Benchmark');

  if (ridotto) {
    // Niente spostamenti: il gatto con la corona, la scritta e la luce appaiono e scompaiono
    const appare = [{ opacity: 0 }, { opacity: 1, offset: 0.15 }, { opacity: 1, offset: 0.85 }, { opacity: 0 }];
    return [gatto, corona, scritta, lampo, raggi].map((el) => el.animate(appare, { duration: 2200, fill: 'forwards' }));
  }

  try { navigator.vibrate?.([0, 270, 140]); } catch (e) { /* niente */ }
  const animazioni = [];
  const anima = (el, fotogrammi, opzioni) => animazioni.push(el.animate(fotogrammi, { fill: 'forwards', ...opzioni }));
  const caduta = 'cubic-bezier(.55, 0, 1, .45)'; // accelera come un corpo che cade

  anima(gatto, [
    { transform: 'translate(-50%, calc(-50% - 65vh)) scale(.8)', opacity: 1, easing: caduta },
    { transform: 'translate(-50%, -50%) scale(1.35, .7)', offset: ATTERRA },
    { transform: 'translate(-50%, -50%) scale(.88, 1.14)', offset: 0.17 },
    { transform: 'translate(-50%, -50%) scale(1.05, .96)', offset: 0.23 },
    { transform: 'translate(-50%, -50%) scale(1)', offset: 0.28 },
    { transform: 'translate(-50%, -50%) scale(1)', opacity: 1, offset: 0.84, easing: 'ease-in' },
    { transform: 'translate(-50%, calc(-50% - 30vh)) scale(1)', opacity: 0 },
  ], { duration: DURATA });
  // La corona cade in testa al gatto poco dopo di lui, rimbalza e poi se ne vanno insieme
  const testa = 'calc(-50% - var(--su-corona))';
  anima(corona, [
    { transform: `translate(-50%, calc(${testa} - 60vh)) rotate(-40deg)`, opacity: 0 },
    { transform: `translate(-50%, calc(${testa} - 60vh)) rotate(-40deg)`, opacity: 1, offset: 0.14, easing: caduta },
    { transform: `translate(-50%, ${testa}) rotate(-6deg)`, offset: 0.25, easing: 'ease-out' },
    { transform: `translate(-50%, calc(${testa} - 1.6rem)) rotate(-14deg)`, offset: 0.3, easing: 'ease-in' },
    { transform: `translate(-50%, ${testa}) rotate(-8deg)`, offset: 0.35 },
    { transform: `translate(-50%, ${testa}) rotate(-8deg)`, opacity: 1, offset: 0.84, easing: 'ease-in' },
    { transform: `translate(-50%, calc(${testa} - 30vh)) rotate(-8deg)`, opacity: 0 },
  ], { duration: DURATA });
  anima(scritta, [
    { transform: 'translate(-50%, -50%) scale(.3)', opacity: 0 },
    { transform: 'translate(-50%, -50%) scale(.3)', opacity: 0, offset: 0.3 },
    { transform: 'translate(-50%, -50%) scale(1.15)', opacity: 1, offset: 0.38 },
    { transform: 'translate(-50%, -50%) scale(1)', opacity: 1, offset: 0.44 },
    { transform: 'translate(-50%, -50%) scale(1)', opacity: 1, offset: 0.84 },
    { transform: 'translate(-50%, -50%) scale(.95)', opacity: 0 },
  ], { duration: DURATA });

  const tocco = DURATA * ATTERRA - 10;
  anima(lampo, [{ opacity: 0 }, { opacity: 1, offset: 0.12 }, { opacity: 0 }], { duration: 900, delay: tocco });
  anima(raggi, [
    { transform: 'scale(.3) rotate(0deg)', opacity: 0 },
    { transform: 'scale(1) rotate(25deg)', opacity: 1, offset: 0.18 },
    { transform: 'scale(1.05) rotate(80deg)', opacity: 1, offset: 0.75 },
    { transform: 'scale(1.1) rotate(100deg)', opacity: 0 },
  ], { duration: DURATA - tocco, delay: tocco, easing: 'ease-out' });
  onde.forEach((onda, i) => anima(onda, [
    { transform: 'scale(.25)', opacity: 1 },
    { transform: 'scale(2.8)', opacity: 0 },
  ], { duration: 900, delay: tocco + i * 170, easing: 'cubic-bezier(.1, .7, .3, 1)' }));
  // La pagina sotto trema all'atterraggio
  const vista = document.getElementById('vista');
  if (vista) {
    vista.animate([
      { transform: 'none' }, { transform: 'translate(-7px, 5px)' }, { transform: 'translate(6px, -6px)' },
      { transform: 'translate(-5px, 3px)' }, { transform: 'translate(3px, -2px)' }, { transform: 'none' },
    ], { duration: 420, delay: tocco });
  }

  coriandoli.forEach((c, i) => {
    const angolo = (i / coriandoli.length) * Math.PI * 2 + Math.random() * 0.4;
    const dist = 150 + Math.random() * 190;
    const dx = Math.cos(angolo) * dist;
    const dy = Math.sin(angolo) * dist - 80;
    const giro = Math.round(Math.random() * 160 - 80);
    anima(c, [
      { transform: 'translate(-50%, -50%) scale(.3)', opacity: 0 },
      { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(1.1) rotate(${giro}deg)`, opacity: 1, offset: 0.4 },
      { transform: `translate(calc(-50% + ${dx * 1.2}px), calc(-50% + ${dy + 220}px)) scale(.8) rotate(${giro * 2}deg)`, opacity: 0 },
    ], { duration: 1500 + Math.random() * 600, delay: tocco + Math.random() * 120, easing: 'cubic-bezier(.15, .7, .35, 1)' });
  });
  stelle.forEach((s) => {
    s.style.left = `${4 + Math.random() * 92}%`;
    const giro = Math.round(Math.random() * 360 - 180);
    anima(s, [
      { transform: 'translate(-50%, 0) rotate(0deg)', opacity: 1 },
      { transform: `translate(-50%, calc(100vh + 4rem)) rotate(${giro}deg)`, opacity: 1 },
    ], { duration: 1500 + Math.random() * 600, delay: 400 + Math.random() * 700, easing: 'cubic-bezier(.4, 0, .9, .6)' });
  });
  return animazioni;
}

export function classeGrado(g) {
  const i = GRADI.indexOf(g);
  if (i < 0) return '';
  if (i < 4) return 'g1';   // 4 – 5+
  if (i < 8) return 'g2';   // 6A – 6B+
  if (i < 12) return 'g3';  // 6C – 7A+
  if (i < 16) return 'g4';  // 7B – 7C+
  return 'g5';              // 8A – 8C
}

export function opzioniGradi(etichettaVuota) {
  const vuota = etichettaVuota ? `<option value="">${esc(etichettaVuota)}</option>` : '';
  return vuota + GRADI.map((g) => `<option value="${g}">${g}</option>`).join('');
}

/** Riempie tutte le <select data-gradi="..."> con la scala Font. */
export function preparaSelectGradi() {
  for (const sel of $$('select[data-gradi]')) sel.innerHTML = opzioniGradi(sel.dataset.gradi);
}

/* ---------- Intestazione ---------- */

let destinazioneIndietro = null;
export function impostaHeader({ titolo = 'Cat Climbing', indietro = null, azioni = '' } = {}) {
  $('#titolo').textContent = titolo;
  const btn = $('#btn-indietro');
  btn.hidden = !indietro;
  $('#logo').hidden = !!indietro;
  destinazioneIndietro = indietro;
  $('#azioni-header').innerHTML = azioni;
}
export const getDestinazioneIndietro = () => destinazioneIndietro;

/* ---------- Toast ---------- */

export function toast(testo, { tipo = 'info', durata = 3500, azione = null } = {}) {
  const el = document.createElement('div');
  el.className = `toast ${tipo}`;
  const span = document.createElement('span');
  span.textContent = testo;
  el.append(span);
  const chiudi = () => {
    el.classList.add('esce');
    setTimeout(() => el.remove(), 220);
  };
  if (azione) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'toast-azione';
    b.textContent = azione.testo;
    b.addEventListener('click', () => { chiudi(); azione.fn(); });
    el.append(b);
  }
  const area = $('#toast');
  area.append(el);
  // Al massimo 3 messaggi insieme: i più vecchi lasciano il posto
  const visibili = [...area.children].filter((t) => !t.classList.contains('esce'));
  for (const vecchio of visibili.slice(0, -3)) vecchio.remove();
  if (durata) setTimeout(chiudi, durata);
  return chiudi;
}

/* ---------- Dialog ---------- */

export function conferma({ titolo, testo = '', ok = 'OK', pericolo = false }) {
  const dlg = $('#dlg-conferma');
  $('#dlg-conferma-titolo').textContent = titolo;
  $('#dlg-conferma-testo').textContent = testo;
  const b = $('#dlg-conferma-ok');
  b.textContent = ok;
  b.className = `btn ${pericolo ? 'pericolo-pieno' : 'primario'}`;
  return new Promise((risolvi) => {
    dlg.returnValue = '';
    dlg.addEventListener('close', () => risolvi(dlg.returnValue === 'si'), { once: true });
    dlg.showModal();
  });
}

function leggiValori(form) {
  const v = {};
  for (const el of form.elements) {
    if (!el.name) continue;
    v[el.name] = el.type === 'checkbox' ? el.checked : el.value;
  }
  return v;
}

/**
 * Apre un dialog con <form method="dialog">, precompila i campi e
 * restituisce { azione, valori } alla chiusura. "valida" può tenere aperto il dialog.
 */
export function apriModulo(dlg, { valori = {}, valida = null, prepara = null } = {}) {
  const form = dlg.querySelector('form');
  form.reset();
  for (const [nome, valore] of Object.entries(valori)) {
    const campo = form.elements[nome];
    if (!campo) continue;
    if (campo.type === 'checkbox') campo.checked = !!valore;
    else campo.value = valore === null || valore === undefined ? '' : valore;
  }
  const boxErrori = form.querySelector('.errori');
  if (boxErrori) boxErrori.textContent = '';
  if (prepara) prepara(form);
  return new Promise((risolvi) => {
    const alInvio = (e) => {
      if (!e.submitter || e.submitter.value !== 'ok' || !valida) return;
      const errori = valida(leggiValori(form));
      if (errori.length) {
        e.preventDefault();
        if (boxErrori) boxErrori.textContent = errori.join(' ');
      }
    };
    form.addEventListener('submit', alInvio);
    dlg.returnValue = '';
    dlg.addEventListener('close', () => {
      form.removeEventListener('submit', alInvio);
      const azione = dlg.returnValue || '';
      dlg.returnValue = '';
      risolvi({ azione, valori: leggiValori(form) });
    }, { once: true });
    dlg.showModal();
  });
}

/** Chiude eventuali dialog aperti (es. cambiando pagina con il tasto indietro). */
export function chiudiDialog() {
  for (const d of $$('dialog[open]')) d.close();
}
