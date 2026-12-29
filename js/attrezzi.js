/**
 * Schede degli attrezzi: disegno dei Beastmaker 1000 e 2000 con le prese da usare e del pan Güllich di casa
 * con le mosse dei problemi. Solo dati e funzioni che restituiscono SVG/HTML: niente DOM, si può testare.
 *
 * Beastmaker: posizioni misurate dalle foto ufficiali e confrontate con tre disegni indipendenti
 * (Lesti, gitaaron/boards, app tenso); numeri delle prese ed esercizi dai piani di Ned Feehally (Rock+Run).
 * Pan Güllich: esercizi da Rock Climber's Training Manual, Power Company, Moon, Hörst e Stien et al. 2021.
 */

/* ---------- Beastmaker ---------- */

// Coordinate 0–1 dall'angolo in alto a sinistra, solo metà sinistra: `specchio` crea la presa uguale a destra
// (mano sinistra sulla presa numerata, destra sulla sua copia). Le prese "alto" sono sul bordo superiore.
const BM1000 = {
  nome: 'Beastmaker 1000', forma: 'stadio',
  prese: [
    { id: 'jug', num: 1, nome: 'maniglia', tipo: 'alto', x0: 0, x1: 0.2, specchio: true },
    { id: 'sv35', num: 5, nome: 'svaso 35°', tipo: 'alto', x0: 0.21, x1: 0.37, specchio: true },
    { id: 'sv20', nome: 'svaso 20°', tipo: 'alto', x0: 0.37, x1: 0.63 },
    { id: 'A1', num: 2, nome: 'tacca piccola, 15 mm', tipo: 'tacca', x0: 0.034, x1: 0.176, y0: 0.22, y1: 0.37, specchio: true },
    { id: 'A2', nome: 'tacca a 3 dita, 30 mm', tipo: 'buco', x0: 0.378, x1: 0.482, y0: 0.22, y1: 0.37, specchio: true },
    { id: 'B1', num: 3, nome: 'tacca grande, 45 mm', tipo: 'tacca', x0: 0.025, x1: 0.169, y0: 0.47, y1: 0.62, specchio: true },
    { id: 'B2', num: 6, nome: 'buco a 2 dita profondo, 50 mm', tipo: 'buco', x0: 0.194, x1: 0.268, y0: 0.47, y1: 0.62, specchio: true },
    { id: 'B3', num: 8, nome: 'buco a 3 dita profondo, 45 mm', tipo: 'buco', x0: 0.293, x1: 0.397, y0: 0.47, y1: 0.62, specchio: true },
    { id: 'B4', num: 10, nome: 'tacca molto profonda, 53 mm', tipo: 'tacca', x0: 0.423, x1: 0.577, y0: 0.47, y1: 0.62 },
    { id: 'C1', num: 4, nome: 'tacca media, 20 mm', tipo: 'tacca', x0: 0.104, x1: 0.257, y0: 0.75, y1: 0.91, specchio: true },
    { id: 'C2', num: 7, nome: 'buco a 2 dita basso, 25 mm', tipo: 'buco', x0: 0.283, x1: 0.355, y0: 0.75, y1: 0.91, specchio: true },
    { id: 'C3', num: 9, nome: 'buco a 3 dita basso, 20 mm', tipo: 'buco', x0: 0.382, x1: 0.484, y0: 0.75, y1: 0.91, specchio: true },
  ],
};

const BM2000 = {
  nome: 'Beastmaker 2000', forma: 'binari',
  prese: [
    { id: 'sv45', num: 1, nome: 'svaso 45°', tipo: 'alto', x0: 0, x1: 0.175, specchio: true },
    { id: 'sv35', num: 4, nome: 'svaso 35°', tipo: 'alto', x0: 0.175, x1: 0.35, specchio: true },
    { id: 'sv20', nome: 'svaso 20°', tipo: 'alto', x0: 0.35, x1: 0.65 },
    { id: 'A1', nome: 'buco a 3 dita profondo, 40 mm', tipo: 'buco', x0: 0.378, x1: 0.479, y0: 0.22, y1: 0.37 },
    { id: 'A2', nome: 'buco a 3 dita piccolo, 20 mm', tipo: 'buco', x0: 0.517, x1: 0.62, y0: 0.22, y1: 0.37 },
    { id: 'B1', num: 2, nome: 'tacca grande, 33 mm', tipo: 'tacca', x0: 0.02, x1: 0.156, y0: 0.46, y1: 0.6, specchio: true },
    { id: 'B2', nome: 'monodito profondo', tipo: 'mono', x0: 0.175, x1: 0.211, y0: 0.44, y1: 0.56, specchio: true },
    { id: 'B3', num: 5, nome: 'buco a 2 dita dietro (35/50 mm)', tipo: 'buco', x0: 0.229, x1: 0.306, y0: 0.46, y1: 0.6, specchio: true },
    { id: 'B4', num: 7, nome: 'buco a 2 dita profondo, 30 mm', tipo: 'buco', x0: 0.328, x1: 0.404, y0: 0.46, y1: 0.6, specchio: true },
    { id: 'B5', nome: 'tacca larga e profonda, 52 mm', tipo: 'tacca', x0: 0.427, x1: 0.57, y0: 0.46, y1: 0.6 },
    { id: 'C1', num: 3, nome: 'tacca piccola, 15 mm', tipo: 'tacca', x0: 0.02, x1: 0.156, y0: 0.76, y1: 0.92, specchio: true },
    { id: 'C2', nome: 'monodito basso, 25 mm', tipo: 'mono', x0: 0.176, x1: 0.213, y0: 0.76, y1: 0.92, specchio: true },
    { id: 'C3', num: 6, nome: 'buco a 2 dita basso, 20 mm', tipo: 'buco', x0: 0.23, x1: 0.307, y0: 0.76, y1: 0.92, specchio: true },
    { id: 'C4', num: 8, nome: 'buco a 2 dita svasato', tipo: 'buco', x0: 0.325, x1: 0.397, y0: 0.75, y1: 0.9, specchio: true },
    { id: 'C5', num: 9, nome: 'tacca centrale, 22 mm', tipo: 'tacca', x0: 0.414, x1: 0.584, y0: 0.74, y1: 0.92 },
  ],
};

export const BEASTMAKER = { 1000: BM1000, 2000: BM2000 };

/** Tutte le prese, con le copie a specchio (id + "d"). */
export function preseBeastmaker(modello) {
  const out = [];
  for (const p of BEASTMAKER[modello].prese) {
    out.push({ ...p, lato: p.specchio ? 'sx' : 'centro' });
    if (p.specchio) out.push({ ...p, id: `${p.id}d`, x0: 1 - p.x1, x1: 1 - p.x0, num: p.num, lato: 'dx' });
  }
  return out;
}

const W = 580;
const H = 150;
/**
 * Disegno di un Beastmaker con le prese `accese` (id della metà sinistra: si accende anche la copia).
 * `etichette`: mostra i numeri di Feehally sulle prese.
 */
export function svgBeastmaker(modello, accese = [], { etichette = true, titolo = '' } = {}) {
  const m = BEASTMAKER[modello];
  const on = new Set(accese);
  const acceso = (p) => on.has(p.id) || on.has(p.id.replace(/d$/, ''));
  const forma = m.forma === 'stadio'
    ? `<rect x="2" y="2" width="${W - 4}" height="${H - 4}" rx="${(H - 4) / 2}" class="bm-legno"/>`
    : `<rect x="2" y="2" width="${W - 4}" height="${H - 4}" rx="14" class="bm-legno"/><line x1="8" x2="${W - 8}" y1="${H * 0.65}" y2="${H * 0.65}" class="bm-giunta"/>`;
  const prese = preseBeastmaker(modello).map((p) => {
    const cl = `bm-presa bm-${p.tipo}${acceso(p) ? ' accesa' : ''}`;
    const num = etichette && p.num && p.lato !== 'dx' ? p.num : '';
    if (p.tipo === 'alto') {
      const x = p.x0 * W + 3;
      const w = (p.x1 - p.x0) * W - 6;
      return `<g class="${cl}"><rect x="${x.toFixed(1)}" y="4" width="${w.toFixed(1)}" height="16" rx="6"/>${num ? `<text x="${(x + w / 2).toFixed(1)}" y="16">${num}</text>` : ''}</g>`;
    }
    const x = p.x0 * W;
    const y = p.y0 * H;
    const w = (p.x1 - p.x0) * W;
    const h = (p.y1 - p.y0) * H;
    const rx = p.tipo === 'mono' ? w / 2 : h / 2;
    return `<g class="${cl}"><rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" rx="${rx.toFixed(1)}"/>${num ? `<text x="${(x + w / 2).toFixed(1)}" y="${(y + h / 2 + 5).toFixed(1)}">${num}</text>` : ''}</g>`;
  }).join('');
  return `<svg class="disegno-bm" viewBox="0 0 ${W} ${H}" role="img" aria-label="${titolo || m.nome}">${forma}${prese}</svg>`;
}

/* ---------- Pan Güllich di casa ---------- */

// File 1–5 ogni 20 cm, ognuna divisa in metà sinistra (S) e destra (D); listelli corti centrali (M) a metà
// altezza tra una fila e l'altra (M1 = tra 1 e 2, ... M5 = sopra la 5). Profondità confermate da Francesco
// (28/12/2026): sinistra 3 cm, centrali 2 cm, destra 1 cm (troppo piccoli per lanciare: non si usano).
export const CAMPUS = { file: 5, profondita: { S: 3, D: 1, M: 2 }, confermato: true, passoCm: 20 };

/** Nome leggibile di un listello: "S3", "D1", "M2½". */
export const nomeListello = (id) => (id[0] === 'M' ? `M${id.slice(1)}½` : id);

const CW = 300;
const CH = 330;
const yFila = (n) => CH - 40 - (n - 1) * 60;
const yMezzo = (n) => yFila(n) - 30;
/** Posizione della mano sul listello, per disegnarla. */
function puntoMano(presa, mano) {
  const lato = presa[0];
  const n = Number(presa.slice(1));
  const y = lato === 'M' ? yMezzo(n) : yFila(n);
  const base = { S: [70, 118], D: [182, 230], M: [128, 172] }[lato];
  return { x: mano === 'R' ? base[1] : base[0], y };
}

/**
 * Disegno del pan Güllich con le mosse di un problema: cerchi numerati (blu sinistra, arancio destra),
 * tratteggiati i tocchi. `passi`: [[mano 'B'|'L'|'R', listello, opzioni]].
 */
export function svgCampus(passi = [], { titolo = 'Pan Güllich' } = {}) {
  const pz = CAMPUS.profondita;
  const listelli = [];
  for (let n = 1; n <= CAMPUS.file; n++) {
    const y = yFila(n);
    listelli.push(`<rect x="16" y="${y - 5}" width="132" height="10" rx="3" class="cg-listello cg-S"/>`);
    listelli.push(`<rect x="152" y="${y - 5}" width="132" height="10" rx="3" class="cg-listello cg-D${pz.D < 2 ? ' inutile' : ''}"/>`);
    listelli.push(`<text x="8" y="${y + 4}" class="cg-num">${n}</text>`);
    const ym = yMezzo(n);
    listelli.push(`<rect x="100" y="${ym - 4}" width="100" height="8" rx="3" class="cg-listello cg-M"/>`);
  }
  const testa = `<text x="82" y="14" class="cg-lato">S · ${pz.S} cm</text><text x="218" y="14" class="cg-lato">D · ${pz.D} cm${pz.D < 2 ? ' (no)' : ''}</text>`
    + `<text x="150" y="${CH - 6}" class="cg-lato">M, corti al centro · ${pz.M} cm</text>`;
  let k = 0;
  const segni = [];
  const dove = { L: null, R: null }; // dove sta ogni mano: chi è già sul listello non si ridisegna
  let prima = {};
  for (const [mano, presa, opz = {}] of passi) {
    const mani = mano === 'B' ? ['L', 'R'] : [mano];
    if (!(opz.insieme || (opz.partenza && prima.partenza))) k++;
    prima = opz;
    for (const mm of mani) {
      if (dove[mm] === presa && !opz.tocco) continue;
      if (!opz.tocco) dove[mm] = presa;
      const { x, y } = puntoMano(presa, mm);
      segni.push(`<g class="cg-mano cg-${mm}${opz.tocco ? ' tocco' : ''}${opz.max ? ' max' : ''}"><circle cx="${x}" cy="${y}" r="13"/><text x="${x}" y="${y + 5}">${opz.max ? '↑' : k}</text></g>`);
    }
  }
  return `<svg class="disegno-campus" viewBox="0 0 ${CW} ${CH}" role="img" aria-label="${titolo}">
    <rect x="1" y="1" width="${CW - 2}" height="${CH - 2}" rx="10" class="cg-tavola"/>${testa}${listelli.join('')}${segni.join('')}</svg>`;
}

/** Notazione testuale dei passi: "2 mani S1 → sx S3 → dx S5 → 2 mani S5". */
export function testoPassi(passi) {
  const nomi = { B: '2 mani', L: 'sx', R: 'dx' };
  const parti = [];
  let prima = {};
  for (const [mano, presa, opz = {}] of passi) {
    const t = `${nomi[mano]} ${opz.max ? 'più in alto che puoi' : nomeListello(presa)}${opz.tocco ? ' (tocca e torna)' : ''}`;
    // Partenza sfalsata e scambi: due mani nello stesso passo
    if (parti.length && (opz.insieme || (opz.partenza && prima.partenza))) parti[parti.length - 1] += ` e ${t}`;
    else parti.push(t);
    prima = opz;
  }
  return parti.join(' → ');
}

/**
 * Problemi per il pan Güllich. `protocollo` = protocollo dita dell'app che li sblocca; `minimo` = grado limite
 * minimo (indice nella scala: 7 = 6B+, 10 = 7A, 11 = 7A+, 12 = 7B, 14 = 7C); `serve` = profondità minima dei
 * listelli usati. Partenza a due mani insieme (['B', ...]) o sfalsate (due passi con { partenza: true }).
 */
export const PROBLEMI_CAMPUS = [
  {
    id: 'piedi-gradini', nome: 'Gradini coi piedi', protocollo: 'campus-piedi', minimo: 7, piedi: true,
    passi: [['B', 'S1'], ['L', 'S2'], ['R', 'S2'], ['L', 'S3'], ['R', 'S3'], ['L', 'S4'], ['R', 'S4']],
    scopo: 'Imparare il movimento con meno peso.', dose: '2 salite × 2 serie', riposo: '2–3 min tra le serie',
    note: 'Piedi sulla base. Si accoppia a ogni listello.',
  },
  {
    id: 'piedi-tocchi', nome: 'Tocchi coi piedi', protocollo: 'campus-piedi', minimo: 7, piedi: true,
    passi: [['B', 'S1'], ['L', 'S3', { tocco: true }], ['R', 'S3', { tocco: true }]],
    scopo: 'Precisione e presa rapida.', dose: '5–8 tocchi per mano × 2 serie', riposo: '2–3 min',
    note: 'Piedi sulla base. Si torna su S1 con il braccio piegato, mai disteso.',
  },
  {
    id: 'piedi-doppio', nome: 'Lancio a due mani coi piedi', protocollo: 'campus-piedi', minimo: 7, piedi: true,
    passi: [['B', 'S1'], ['B', 'S2']],
    scopo: 'Coordinazione: le mani arrivano insieme.', dose: '5 lanci', riposo: '1 min tra un lancio e l\'altro',
    note: 'Piedi sulla base.',
  },
  {
    id: 'piedi-1-3-max', nome: '1-3-massimo coi piedi', protocollo: 'campus-piedi', minimo: 7, piedi: true,
    passi: [['B', 'S1'], ['L', 'S3'], ['R', 'S5', { max: true }]],
    scopo: 'Forza di contatto: coi piedi sulla base sali al 3, poi stacchi i piedi e lanci al listello più alto che tieni.', dose: '4–6 prove, alternando le mani', riposo: '2–3 min',
    note: 'Annota il listello più alto tenuto: è il tuo test coi piedi.',
  },
  {
    id: 'gradini', nome: 'Gradini', protocollo: 'campus-3', minimo: 10,
    passi: [['B', 'S1'], ['L', 'S2'], ['R', 'S3'], ['L', 'S4'], ['R', 'S5'], ['B', 'S5']],
    scopo: 'Riscaldamento e coordinazione; fatto veloce, forza di contatto.', dose: '1–2 salite per mano di partenza (e a specchio)', riposo: '1–2 min',
    progressione: 'Più veloce, poi Saltagradini.',
  },
  {
    id: 'saltagradini', nome: 'Saltagradini (1-3-5)', protocollo: 'campus-3', minimo: 10,
    passi: [['B', 'S1'], ['L', 'S3'], ['R', 'S5'], ['B', 'S5']],
    scopo: 'Riscaldamento per le mosse lunghe (40 cm).', dose: '1–2 salite per mano di partenza', riposo: '1–2 min',
    progressione: 'Poi le scale sfalsate e i lanci.',
  },
  {
    id: 'sfalsata-4', nome: 'Scala sfalsata (1-2 → 4)', protocollo: 'campus-3', minimo: 10,
    passi: [['L', 'S1', { partenza: true }], ['R', 'S2', { partenza: true }], ['L', 'S4'], ['R', 'S4']],
    scopo: 'Si parte con le mani già sfalsate: il corpo parte più in alto e la mossa (60 cm) è tutta di contatto. Viene prima delle partenze accoppiate.', dose: '2–3 per mano di partenza', riposo: '2–3 min',
    progressione: 'Poi la Scala sfalsata (1-3 → 5).',
  },
  {
    id: 'sfalsata-5', nome: 'Scala sfalsata (1-3 → 5)', protocollo: 'campus-3', minimo: 11,
    passi: [['L', 'S1', { partenza: true }], ['R', 'S3', { partenza: true }], ['L', 'S5'], ['R', 'S5']],
    scopo: 'Come la (1-2 → 4), più lunga: dal listello 1 al 5 con l\'altra mano già sul 3.', dose: '2–3 per mano di partenza', riposo: '2–3 min',
  },
  {
    id: 'tocchi', nome: 'Tocchi', protocollo: 'campus-3', minimo: 10,
    passi: [['B', 'S1'], ['L', 'S4', { tocco: true }], ['R', 'S4', { tocco: true }]],
    scopo: 'Preparare l\'arrivo, precisione. Da padroneggiare prima di ogni lavoro a due mani.', dose: '5–8 tocchi per serie', riposo: '2–3 min',
    note: 'Si torna su S1 controllando, braccio piegato.',
  },
  {
    id: 'massimo', nome: 'Il massimo', protocollo: 'campus-3', minimo: 10,
    passi: [['B', 'S1'], ['L', 'S5', { max: true }]],
    scopo: 'Partenza esplosiva. È anche il test: annota il listello più alto tenuto 2 s.', dose: '4 prove, alternando le mani', riposo: '2–3 min',
    note: 'Non andare oltre e ricadere a braccio disteso.',
  },
  {
    id: 'due-mosse', nome: 'Due mosse al massimo', protocollo: 'campus-3', minimo: 10,
    passi: [['B', 'S1'], ['L', 'S3'], ['R', 'S5']],
    scopo: 'Potenza.', dose: '6–12 serie, alternando la mano di partenza', riposo: '2–3 min',
    progressione: 'Poi i lanci 1-4-5 (forza) e 1-2-5 (esplosività).',
    note: 'Tirata continua. Dopo due serie che peggiorano, cambia esercizio.',
  },
  {
    id: 'lancio-145', nome: 'Lancio lungo-corto (1-4-5)', protocollo: 'campus-3', minimo: 10,
    passi: [['B', 'S1'], ['L', 'S4'], ['R', 'S5'], ['B', 'S5']],
    scopo: 'Forza: la mossa lunga (60 cm) è la prima, partendo appeso a due mani.', dose: '4–6 serie, alternando la mano di partenza', riposo: '2–3 min',
  },
  {
    id: 'lancio-125', nome: 'Lancio corto-lungo (1-2-5)', protocollo: 'campus-3', minimo: 10,
    passi: [['B', 'S1'], ['L', 'S2'], ['R', 'S5'], ['B', 'S5']],
    scopo: 'Esplosività: una mossa corta per prendere slancio, poi 60 cm in un colpo.', dose: '4–6 serie, alternando la mano di partenza', riposo: '2–3 min',
  },
  {
    id: 'scambi', nome: 'Scambi di mano', protocollo: 'campus-3', minimo: 10,
    passi: [['L', 'S1', { partenza: true }], ['R', 'S2', { partenza: true }], ['L', 'S2'], ['R', 'S1', { insieme: true }]],
    scopo: 'Velocità di presa: le due mani si scambiano di listello nello stesso istante, quando il corpo è leggero.', dose: '3 serie da 4–6 scambi', riposo: '2–3 min',
    note: 'Mano aperta. È l\'unica mossa verso il basso che propongo: 20 cm, senza cadere, nel momento in cui sei senza peso.',
  },
  {
    id: 'botte', nome: 'Botte', protocollo: 'campus-3', minimo: 10,
    passi: [['B', 'S1'], ['L', 'S2'], ['L', 'S3'], ['L', 'S4'], ['R', 'S4']],
    scopo: 'Forza di contatto da allungati: la destra resta su S1, la sinistra sale.', dose: '2 per mano, poi 2–4 sulla mossa più dura', riposo: '2–3 min',
    note: 'Fermati prima che il braccio che sale si distenda del tutto.',
  },
  {
    id: 'doppio', nome: 'Doppio in su', protocollo: 'campus-3', minimo: 12,
    passi: [['B', 'S1'], ['B', 'S2']],
    scopo: 'Potenza e coordinazione.', dose: '3–5 lanci singoli, a inizio seduta', riposo: '3–5 min',
    progressione: 'S1 → S3 dal 7C.',
    note: 'Solo verso l\'alto, solo da S1 a S2. Prima i Tocchi devono venire puliti.',
  },
  {
    id: 'doppio-lungo', nome: 'Doppio lungo', protocollo: 'campus-3', minimo: 14,
    passi: [['B', 'S1'], ['B', 'S3']],
    scopo: 'Potenza: 40 cm a due mani.', dose: '3–5 lanci singoli, a inizio seduta', riposo: '3–5 min',
    note: 'Solo verso l\'alto. Per Hörst i doppi sono da 7C, con almeno 5 anni di arrampicata.',
  },
  {
    id: 'piedi-gradini-fini', nome: 'Gradini fini coi piedi', protocollo: 'campus-2', minimo: 11, piedi: true,
    passi: [['B', 'M1'], ['L', 'M2'], ['R', 'M3'], ['L', 'M4'], ['R', 'M5'], ['B', 'M5']],
    scopo: 'Il primo passo sul 2 cm: lo stesso movimento con meno peso.', dose: '3–4 serie', riposo: '2–3 min',
    note: 'Piedi sulla base.',
  },
  {
    id: 'piedi-tocchi-fini', nome: 'Tocchi fini coi piedi', protocollo: 'campus-2', minimo: 11, piedi: true,
    passi: [['B', 'M1'], ['L', 'M3', { tocco: true }], ['R', 'M3', { tocco: true }]],
    scopo: 'Precisione sul 2 cm.', dose: '5–8 tocchi per mano × 2 serie', riposo: '2–3 min',
    note: 'Piedi sulla base.',
  },
  {
    id: 'gradini-fini', nome: 'Gradini fini', protocollo: 'campus-2', minimo: 11,
    passi: [['B', 'M1'], ['L', 'M2'], ['R', 'M3'], ['L', 'M4'], ['R', 'M5'], ['B', 'M5']],
    scopo: 'Forza di contatto sul listello da 2 cm (quelli corti al centro).', dose: '4 serie', riposo: '2–3 min',
  },
  {
    id: 'saltagradini-fini', nome: 'Saltagradini fini', protocollo: 'campus-2', minimo: 11,
    passi: [['B', 'M1'], ['L', 'M3'], ['R', 'M5'], ['B', 'M5']],
    scopo: 'Mosse lunghe (40 cm) sul 2 cm.', dose: '4 serie', riposo: '2–3 min',
  },
  {
    id: 'mezze-misure', nome: 'Mezze misure', protocollo: 'campus-2', minimo: 11,
    passi: [['B', 'S1'], ['L', 'M2'], ['R', 'S4'], ['L', 'M5'], ['B', 'M5']],
    scopo: 'Mosse da 30 cm alternando 3 cm e 2 cm: il passo intermedio tra Gradini e Saltagradini.', dose: '1–2 salite per mano di partenza', riposo: '1–2 min',
  },
  {
    id: 'cambio', nome: 'Cambio in corsa', protocollo: 'campus-2', minimo: 11,
    passi: [['B', 'S1'], ['L', 'S2'], ['R', 'S3'], ['L', 'M3'], ['R', 'M4'], ['B', 'M4']],
    scopo: 'Si parte sul 3 cm e si finisce sul 2 cm: precisione quando le dita sono già stanche.', dose: '4 serie', riposo: '2–3 min',
  },
  {
    id: 'serpente', nome: 'Il serpente', protocollo: 'campus-2', minimo: 11,
    passi: [['B', 'S1'], ['R', 'M1'], ['L', 'S2'], ['R', 'M2'], ['L', 'S3'], ['R', 'M3'], ['L', 'S4'], ['R', 'M4'], ['L', 'S5'], ['R', 'S5']],
    scopo: 'La sinistra sul 3 cm, la destra sul 2 cm, mani sempre vicine: tante prese di fila, resistenza alla potenza.', dose: '3 serie', riposo: '2–3 min',
    note: 'Movimenti corti: conta la precisione a ogni presa, non la distanza.',
  },
  {
    id: 'massimo-fine', nome: 'Il massimo fine', protocollo: 'campus-2', minimo: 11,
    passi: [['B', 'M1'], ['L', 'M4', { max: true }]],
    scopo: 'Partenza esplosiva sul 2 cm. Test: il listello centrale più alto tenuto 2 s.', dose: '4 prove, alternando le mani', riposo: '2–3 min',
  },
];

/** Esercizi che l'app non propone: si mostrano bloccati, col perché. */
export const CAMPUS_BLOCCATI = [
  {
    nome: 'Su e giù, lanci in discesa', minimo: 14,
    perche: 'Le prese al volo verso il basso caricano di colpo pulegge e spalle. Hörst rimanda già i doppi verso l\'alto al 7C circa, con almeno 5 anni di arrampicata alle spalle, e gli Anderson sconsigliano le discese. Non le propongo.',
  },
  {
    nome: 'I listelli di destra, da 1 cm',
    perche: 'Nessuna fonte usa listelli sotto 1,5 cm per lanciare: si usano come appoggi per i piedi o, per chi è forte, per sospensioni statiche coi piedi a terra.',
  },
];

/** Profondità più piccola usata da un problema. */
function profonditaMin(p) {
  return Math.min(...p.passi.map(([, presa]) => CAMPUS.profondita[presa[0]]));
}

/** Problemi utilizzabili su questo pan Güllich (niente listelli troppo piccoli) per un protocollo e un livello. */
export function problemiCampus(protocollo, limite) {
  return PROBLEMI_CAMPUS.filter((p) => p.protocollo === protocollo && profonditaMin(p) >= (p.serve || 2) && (limite === null || limite === undefined || limite >= p.minimo));
}

// Riscaldamento fisso e gruppi di esercizi principali che si alternano di settimana in settimana
const SEDUTE_CAMPUS = {
  'campus-piedi': { riscaldamento: ['piedi-gradini'], gruppi: [['piedi-tocchi', 'piedi-doppio', 'piedi-1-3-max']] },
  'campus-3': {
    riscaldamento: ['gradini', 'saltagradini'],
    gruppi: [
      ['sfalsata-4', 'tocchi', 'due-mosse', 'doppio'],
      ['massimo', 'lancio-145', 'lancio-125', 'scambi'],
      ['sfalsata-5', 'tocchi', 'botte', 'doppio-lungo', 'doppio'],
    ],
  },
  'campus-2': {
    riscaldamento: ['gradini', 'saltagradini'], // sul 3 cm
    piedi: ['piedi-gradini-fini', 'piedi-tocchi-fini'], // le prime 3 sedute sul 2 cm
    gruppi: [
      ['gradini-fini', 'cambio', 'massimo-fine'],
      ['saltagradini-fini', 'serpente', 'mezze-misure'],
    ],
  },
};

/**
 * Seduta di pan Güllich: 2 esercizi di riscaldamento e 3–4 principali. `indice` = sedute di pan Güllich già
 * fatte (fa ruotare i gruppi di settimana in settimana); `sedute2` = sedute già fatte sul 2 cm (le prime 3
 * sono coi piedi).
 */
export function sedutaCampus(protocollo, limite, { indice = 0, sedute2 = Infinity } = {}) {
  const schema = SEDUTE_CAMPUS[protocollo];
  if (!schema) return [];
  const ok = new Set(problemiCampus(protocollo, limite).map((p) => p.id));
  // Nel 2 cm il riscaldamento resta sul 3 cm (Gradini e Saltagradini)
  const okRisc = protocollo === 'campus-2' ? new Set(problemiCampus('campus-3', limite).map((p) => p.id)) : ok;
  const riscaldamento = schema.riscaldamento.filter((id) => okRisc.has(id));
  let principali;
  if (schema.piedi && sedute2 < 3) principali = schema.piedi.filter((id) => ok.has(id));
  else {
    const gruppo = schema.gruppi[((indice % schema.gruppi.length) + schema.gruppi.length) % schema.gruppi.length];
    principali = gruppo.filter((id) => ok.has(id));
    for (const id of schema.gruppi.flat()) {
      if (principali.length >= 3) break;
      if (ok.has(id) && !principali.includes(id)) principali.push(id);
    }
    principali = principali.slice(0, 4);
  }
  return [...new Set([...riscaldamento, ...principali])];
}

export const problemaCampus = (id) => PROBLEMI_CAMPUS.find((p) => p.id === id) || null;

/* ---------- Schede dei protocolli con i Beastmaker ---------- */

const TEMPI_RIPETUTE = '6 × (7 s appeso, 3 s fermo)';
export const SCHEDE_BM = {
  'test-sosp20': {
    modello: 1000,
    esercizi: [{ prese: ['C1'], titolo: 'Test: 7 secondi a due braccia', presa: 'Tacca media da 20 mm (4), mezza arcuata', tempi: '7 s per prova, 4–8 prove', riposo: '2 min', testo: 'Parti dal peso del corpo e aggiungi zavorra (o togli peso) a ogni prova, al massimo 5 kg alla volta. Annota il carico più alto tenuto 7 s pieni.' }],
    fonte: 'Test standard sul 20 mm (Lattice, Crimpd); qui sul Beastmaker 1000: si confronta solo con te stesso.',
  },
  'bm1000-rip': {
    modello: 1000,
    esercizi: [
      { prese: ['B1', 'C1'], titolo: '4 dita, mano aperta', presa: 'Tacca grande (3) o tacca media (4), pollice libero', tempi: TEMPI_RIPETUTE, riposo: '3 min' },
      { prese: ['B3', 'C3'], titolo: '3 dita, mano aperta', presa: 'Buco a 3 dita profondo (8) o basso (9)', tempi: TEMPI_RIPETUTE, riposo: '3 min' },
      { prese: ['sv35'], titolo: 'Svaso a 4 dita', presa: 'Svaso a 35° (5). Più facile: pollice sotto lo svaso, o indice nella scanalatura tra gli svasi', tempi: TEMPI_RIPETUTE, riposo: '3 min' },
    ],
    giri: 'Da 1 a 3 giri, 10 minuti tra un giro e l\'altro.',
    facile: 'Un piede sul muro, 6 s / 4 s o 5 s / 5 s, prese più grandi.',
    difficile: 'Prese più piccole, 2 minuti di recupero invece di 3, 2 kg in più alla volta.',
    fonte: 'Piano Beastmaker 1000 di Ned Feehally (Rock+Run), fino a circa 6C; provato in uno studio (Hermans 2022: +17% di forza in 10 settimane).',
  },
  'bm1000-max': {
    modello: 1000,
    esercizi: [
      { prese: ['C1'], titolo: 'Sospensioni massime, mezza arcuata', presa: 'Tacca media da 20 mm (4)', tempi: '10 s con un margine di 3 (dovresti poterne tenere 13)', riposo: '3 min', testo: 'Prima 3–4 prove di avvicinamento. Se le dita si muovono la serie è finita: niente riprese.' },
      { prese: ['C1'], titolo: 'Seconda presa: 3 dita davanti, mano aperta', presa: 'Stessa tacca da 20 mm (4): indice, medio e anulare, mano aperta trascinata', tempi: '10 s con un margine di 3', riposo: '3 min', testo: 'Facoltativa, dal secondo ciclo di forza. Con due prese si fanno 2–3 serie per presa invece di 3–4.' },
    ],
    fonte: 'MaxHangs di Eva López (serie 3-4-4 nel ciclo, poi scarico); carico dal tuo test: 85% nel primo ciclo, 90% nel secondo, 2 serie per mantenere nelle altre fasi.',
  },
  'bm2000-rip': {
    modello: 2000,
    esercizi: [
      { prese: ['C3', 'B4', 'C4'], titolo: 'Due dita davanti (indice e medio), mano aperta', presa: 'Buchi a 2 dita: 6, 7 o 8. Mai arcuata, e solo se non fa male', tempi: TEMPI_RIPETUTE, riposo: '2–3 min' },
      { prese: ['C1'], titolo: '4 dita, mano aperta', presa: 'Tacca piccola da 15 mm (3)', tempi: TEMPI_RIPETUTE, riposo: '2–3 min' },
      { prese: ['C3', 'B4', 'C4'], titolo: 'Due dita in mezzo (medio e anulare), mano aperta', presa: 'Buchi a 2 dita: 6, 7 o 8. Mai arcuata, e solo se non fa male', tempi: TEMPI_RIPETUTE, riposo: '2–3 min' },
      { prese: ['sv45', 'sv35'], titolo: 'Svasi a 4 dita, senza pollice', presa: 'Svaso a 45° (1) o a 35° (4)', tempi: TEMPI_RIPETUTE, riposo: '2–3 min' },
      { prese: ['C1', 'B1'], titolo: '3 dita, mano aperta', presa: 'Tacca piccola (3) o grande (2)', tempi: TEMPI_RIPETUTE, riposo: '2–3 min' },
    ],
    braccia: 'Braccia distese. Se ti viene facile puoi cambiare l\'angolo a ogni sospensione (140°, 90°, bloccate) come nel piano originale, ma carica di più gomiti e spalle.',
    giri: '1–2 giri in fondo alle Ripetizioni (3 se stai bene), circa 10 minuti tra un giro e l\'altro.',
    facile: '6 s / 4 s, prese più grandi, un piede sul muro.',
    difficile: 'Tempi e giri restano fissi: quando chiudi tutti i giri senza cedere, la volta dopo passa a prese più piccole o a meno dita.',
    fonte: 'Piano Beastmaker 2000 di Ned Feehally (Rock+Run), da circa 6C+ a 7C; livelli come nella vecchia app Beastmaker (Hermans 2022).',
  },
  abrahangs: {
    modello: 1000,
    esercizi: [
      { prese: ['C1'], titolo: '4 dita, mano aperta', presa: 'Tacca da 20 mm (4), piedi a terra', tempi: '6 × (10 s, 20 s di pausa)' },
      { prese: ['C1'], titolo: '3 dita davanti, mano aperta', presa: 'Stessa tacca', tempi: '6 × (10 s, 20 s di pausa)' },
      { prese: ['C1'], titolo: 'Indice e medio, mano aperta', presa: 'Stessa tacca', tempi: '2 × (10 s, 20 s di pausa)' },
      { prese: ['C1'], titolo: 'Medio e anulare, mano aperta', presa: 'Stessa tacca', tempi: '2 × (10 s, 20 s di pausa)' },
      { prese: ['C1'], titolo: 'Indice e medio, mezza arcuata', presa: 'Stessa tacca', tempi: '2 × (10 s, 20 s di pausa)' },
      { prese: ['C1'], titolo: 'Medio e anulare, mezza arcuata', presa: 'Stessa tacca', tempi: '2 × (10 s, 20 s di pausa)' },
    ],
    giri: 'Un giro, circa 10 minuti. Al massimo 2 volte al giorno, a 6 ore di distanza.',
    fonte: 'Gilmore et al. 2024, sui dati dell\'app Crimpd: da soli +2,5% (non significativo), insieme alle sospensioni massime +5,8%.',
  },
  'trazioni-braccio': {
    modello: 2000,
    esercizi: [{ prese: ['C1'], titolo: 'Tirata a un braccio, piedi a terra', presa: 'Tacca piccola da 15 mm (3), mezza arcuata, braccio dritto', tempi: '5 × 5 s per mano, alternando; 3 serie', riposo: '90 s', testo: 'Sforzo crescente, fino quasi al massimo. La tacca è troppo piccola per staccarti da terra: non ti appendi mai a un braccio solo.' }],
    fonte: 'Tirate di reclutamento di Hooper\'s Beta: un braccio alla volta, più controllabile delle sospensioni a un braccio, che restano roba da élite.',
  },
};
