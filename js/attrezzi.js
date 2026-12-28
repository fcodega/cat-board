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
  for (const [mano, presa, opz = {}] of passi) {
    const mani = mano === 'B' ? ['L', 'R'] : [mano];
    k++;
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
  return passi.map(([mano, presa, opz = {}]) => `${nomi[mano]} ${opz.max ? 'più in alto che puoi' : nomeListello(presa)}${opz.tocco ? ' (tocca e torna)' : ''}`).join(' → ');
}

/**
 * Problemi per il pan Güllich. `protocollo` = protocollo dita dell'app che li sblocca; `minimo` = grado limite
 * minimo (indice nella scala: 7 = 6B+, 10 = 7A, 11 = 7A+, 12 = 7B); `serve` = profondità minima dei listelli usati.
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
    id: 'gradini', nome: 'Gradini', protocollo: 'campus-3', minimo: 10,
    passi: [['B', 'S1'], ['L', 'S2'], ['R', 'S3'], ['L', 'S4'], ['R', 'S5'], ['B', 'S5']],
    scopo: 'Riscaldamento e coordinazione; fatto veloce, forza di contatto.', dose: '1–2 salite per mano di partenza (e a specchio)', riposo: '1–2 min',
    progressione: 'Più veloce, poi Saltagradini.',
  },
  {
    id: 'saltagradini', nome: 'Saltagradini (1-3-5)', protocollo: 'campus-3', minimo: 10,
    passi: [['B', 'S1'], ['L', 'S3'], ['R', 'S5'], ['B', 'S5']],
    scopo: 'Riscaldamento per le mosse lunghe (40 cm).', dose: '1–2 salite per mano di partenza', riposo: '1–2 min',
    progressione: 'Poi Due mosse al massimo.',
  },
  {
    id: 'tocchi', nome: 'Tocchi', protocollo: 'campus-3', minimo: 10,
    passi: [['B', 'S1'], ['L', 'S4', { tocco: true }], ['R', 'S4', { tocco: true }]],
    scopo: 'Preparare l\'arrivo, precisione. Da padroneggiare prima di ogni lavoro a due mani.', dose: '5–8 tocchi per serie', riposo: 'almeno 90 s',
    note: 'Si torna su S1 controllando, braccio piegato.',
  },
  {
    id: 'massimo', nome: 'Il massimo', protocollo: 'campus-3', minimo: 10,
    passi: [['B', 'S1'], ['L', 'S5', { max: true }]],
    scopo: 'Partenza esplosiva. È anche il test: annota il listello più alto tenuto 2 s.', dose: '4 prove, alternando le mani', riposo: 'almeno 90 s',
    note: 'Non andare oltre e ricadere a braccio disteso.',
  },
  {
    id: 'due-mosse', nome: 'Due mosse al massimo', protocollo: 'campus-3', minimo: 10,
    passi: [['B', 'S1'], ['L', 'S3'], ['R', 'S5']],
    scopo: 'Potenza.', dose: '6–12 serie, alternando la mano di partenza', riposo: '90 s – 2 min',
    progressione: 'S1-S3-S5, poi S1-S2-S5 (seconda mossa da 60 cm), poi S1-S4 e accoppia.',
    note: 'Tirata continua. Dopo due serie che peggiorano, cambia esercizio.',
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
    scopo: 'Potenza e coordinazione.', dose: 'Lanci singoli, pochi, a inizio seduta; poi S1 → S3', riposo: 'circa 90 s',
    note: 'Solo verso l\'alto. Prima i Tocchi devono venire puliti.',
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
    scopo: 'Partenza esplosiva sul 2 cm. Test: il listello centrale più alto tenuto 2 s.', dose: '4 prove, alternando le mani', riposo: 'almeno 2–3 min',
  },
];

/** Esercizi che l'app non propone: si mostrano bloccati, col perché. */
export const CAMPUS_BLOCCATI = [
  {
    nome: 'Su e giù, lanci in discesa', minimo: 15,
    perche: 'Le prese al volo verso il basso caricano di colpo pulegge e spalle: per Hörst solo dall\'8A circa con 5 anni di campus, Anderson le sconsiglia. Non le propongo.',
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

/** Seduta di pan Güllich: riscaldamento sui gradini, poi lavoro per il livello. */
export function sedutaCampus(protocollo, limite) {
  const ok = problemiCampus(protocollo, limite).map((p) => p.id);
  const ordine = {
    'campus-piedi': ['piedi-gradini', 'piedi-tocchi', 'piedi-doppio'],
    'campus-3': ['gradini', 'saltagradini', 'tocchi', 'massimo', 'due-mosse', 'botte', 'doppio'],
    'campus-2': ['gradini', 'saltagradini', 'mezze-misure', 'gradini-fini', 'cambio', 'saltagradini-fini', 'massimo-fine', 'serpente'],
  }[protocollo] || [];
  // Nel 2 cm il riscaldamento resta sul 3 cm (Gradini e Saltagradini)
  const riscaldamento = protocollo === 'campus-2' ? problemiCampus('campus-3', limite).filter((p) => ['gradini', 'saltagradini'].includes(p.id)).map((p) => p.id) : [];
  return [...new Set(ordine.filter((id) => ok.includes(id) || riscaldamento.includes(id)))];
}

export const problemaCampus = (id) => PROBLEMI_CAMPUS.find((p) => p.id === id) || null;

/* ---------- Schede dei protocolli con i Beastmaker ---------- */

const TEMPI_RIPETUTE = '6 × (7 s appeso, 3 s fermo)';
export const SCHEDE_BM = {
  'test-sosp20': {
    modello: 1000,
    esercizi: [{ prese: ['C1'], titolo: 'Test: 7 secondi a due braccia', presa: 'Tacca media da 20 mm (4), mezza arcuata', tempi: '7 s per prova, 4–8 prove', riposo: '2 min', testo: 'Parti dal peso del corpo e aggiungi zavorra (o togli peso) a ogni prova. Annota il carico più alto tenuto 7 s pieni.' }],
    fonte: 'Test standard sul 20 mm (Lattice); qui sul Beastmaker 1000: si confronta solo con te stesso.',
  },
  'bm1000-rip': {
    modello: 1000,
    esercizi: [
      { prese: ['B1', 'C1'], titolo: '4 dita, mano aperta', presa: 'Tacca grande (3) o tacca media (4), pollice libero', tempi: TEMPI_RIPETUTE, riposo: '3 min' },
      { prese: ['B3', 'C3'], titolo: '3 dita, mano aperta', presa: 'Buco a 3 dita profondo (8) o basso (9)', tempi: TEMPI_RIPETUTE, riposo: '3 min' },
      { prese: ['sv35'], titolo: 'Svaso a 4 dita', presa: 'Svaso a 35° (5). Più facile: pollice sotto lo svaso, o indice nella scanalatura tra gli svasi', tempi: TEMPI_RIPETUTE, riposo: '3 min' },
    ],
    giri: 'Fino a 3 giri, 10 minuti tra un giro e l\'altro.',
    facile: 'Un piede sul muro, 6 s / 4 s o 5 s / 5 s, prese più grandi.',
    difficile: 'Prese più piccole, 2 minuti di recupero invece di 3, 2 kg in più alla volta.',
    fonte: 'Piano Beastmaker 1000 di Ned Feehally (Rock+Run), fino a circa 6C.',
  },
  'bm1000-max': {
    modello: 1000,
    esercizi: [{ prese: ['C1'], titolo: 'Sospensioni massime, mezza arcuata', presa: 'Tacca media da 20 mm (4)', tempi: '10 s con un margine di 3 (dovresti poterne tenere 13); 3–5 serie', riposo: '3 min', testo: 'Se le dita si muovono la serie è finita: niente riprese. Al massimo 2 kg in più alla volta.' }],
    fonte: 'MaxHangs di Eva López; carico di partenza dal tuo test di forza.',
  },
  'bm2000-rip': {
    modello: 2000,
    esercizi: [
      { prese: ['C3', 'B4', 'C4'], titolo: 'Due dita davanti (indice e medio)', presa: 'Buchi a 2 dita: 6, 7 o 8', tempi: TEMPI_RIPETUTE, riposo: '2–3 min' },
      { prese: ['C1'], titolo: '4 dita, mano aperta', presa: 'Tacca piccola da 15 mm (3)', tempi: TEMPI_RIPETUTE, riposo: '2–3 min' },
      { prese: ['C3', 'B4', 'C4'], titolo: 'Due dita in mezzo (medio e anulare)', presa: 'Buchi a 2 dita: 6, 7 o 8', tempi: TEMPI_RIPETUTE, riposo: '2–3 min' },
      { prese: ['sv45', 'sv35'], titolo: 'Svasi a 4 dita, senza pollice', presa: 'Svaso a 45° (1) o a 35° (4)', tempi: TEMPI_RIPETUTE, riposo: '2–3 min' },
      { prese: ['C1', 'B1'], titolo: '3 dita, mano aperta', presa: 'Tacca piccola (3) o grande (2)', tempi: TEMPI_RIPETUTE, riposo: '2–3 min' },
    ],
    braccia: 'A ogni sospensione cambia l\'angolo delle braccia: 140°, 90°, bloccate, poi di nuovo 140°, 90°, bloccate.',
    giri: 'Fino a 3 giri, circa 10 minuti tra un giro e l\'altro.',
    facile: '6 s / 4 s, prese più grandi, un piede sul muro.',
    difficile: 'Più lontano sulla presa, una mano su una presa peggiore (alternando), 2 kg in più alla volta.',
    fonte: 'Piano Beastmaker 2000 di Ned Feehally (Rock+Run), da circa 6C+ a 7C.',
  },
};
