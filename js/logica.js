/**
 * Logica pura di Cat Climbing (niente DOM, niente rete): regole del pannello,
 * aggiornamenti ottimistici, dati derivati, filtri e statistiche.
 * La usano sia l'app sia i test Node (test/logica.test.js).
 * Le regole qui devono restare allineate a quelle di apps-script/Code.gs.
 */

export const GRADI = ['4', '4+', '5', '5+', '6A', '6A+', '6B', '6B+', '6C', '6C+',
  '7A', '7A+', '7B', '7B+', '7C', '7C+', '8A', '8A+', '8B', '8B+', '8C'];
// Niente prese "piede": vale sempre feet follow hands (piedi sulle prese segnate del blocco),
// e i piedini della base valgono sempre per tutti i blocchi, senza segnarli né mapparli.
export const TIPI = ['partenza', 'mano', 'top'];
export const NOMI_TIPO = { partenza: 'Partenza', mano: 'Mano', top: 'Top' };
export const MAX_PARTENZE = 2;
export const MAX_TOP = 2;
export const MAX_NOME = 60;
export const MAX_NOTE = 500;
export const MAX_NOTA_SALITA = 300;

export const indiceGrado = (g) => GRADI.indexOf(g);

/** Colore della fascia di un grado ('' se il grado manca): bianco fino a 6A, poi verde, giallo, rosso, nero. */
export function fasciaGrado(g) {
  const i = indiceGrado(g);
  if (i < 0) return '';
  if (i <= indiceGrado('6A')) return 'bianco';
  if (i <= indiceGrado('6B+')) return 'verde';
  if (i <= indiceGrado('7A+')) return 'giallo';
  if (i <= indiceGrado('7C')) return 'rosso';
  return 'nero';
}

/** ID corto e casuale con prefisso alfabetico (lo Sheet non lo scambia per un numero). */
export function nuovoId(prefisso) {
  const alfabeto = 'abcdefghijklmnopqrstuvwxyz0123456789';
  let s = prefisso;
  for (const x of crypto.getRandomValues(new Uint8Array(12))) s += alfabeto[x % 36];
  return s;
}

/** Data locale in formato AAAA-MM-GG. */
export function oggiISO(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** Il vecchio tipo "piede" (bozze o dati di versioni precedenti) vale come "mano". */
export const tipoPresa = (tipo) => (tipo === 'piede' ? 'mano' : tipo);

export function contaTipi(prese) {
  const c = { partenza: 0, mano: 0, top: 0 };
  for (const p of prese) {
    const t = tipoPresa(p.tipo);
    if (t in c) c[t]++;
  }
  return c;
}

/**
 * Tipo successivo al tocco: nessuno → partenza → mano → top → nessuno.
 * Salta partenza/top se ce ne sono già 2.
 */
export function prossimoTipo(attuale, conteggi) {
  const ciclo = [null, 'partenza', 'mano', 'top'];
  let i = ciclo.indexOf(tipoPresa(attuale) || null);
  for (let passi = 0; passi < ciclo.length; passi++) {
    i = (i + 1) % ciclo.length;
    const t = ciclo[i];
    if (t === 'partenza' && t !== attuale && conteggi.partenza >= MAX_PARTENZE) continue;
    if (t === 'top' && t !== attuale && conteggi.top >= MAX_TOP) continue;
    return t;
  }
  return null;
}

/** Errori sulle prese scelte (lista vuota = tutto ok). */
export function erroriPrese(prese) {
  const c = contaTipi(prese);
  const errori = [];
  if (c.partenza < 1) errori.push('Segna almeno una presa di partenza (verde).');
  if (c.partenza > MAX_PARTENZE) errori.push(`Al massimo ${MAX_PARTENZE} prese di partenza.`);
  if (c.top < 1) errori.push('Segna almeno una presa di top (rossa).');
  if (c.top > MAX_TOP) errori.push(`Al massimo ${MAX_TOP} prese di top.`);
  return errori;
}

/** Dalla versione 1.2.0 il server accetta blocchi senza nome e senza grado (da decidere dopo). */
export const VERSIONE_NOME_GRADO_FACOLTATIVI = '1.2.0';
/** Dalla versione 1.3.0 l'admin crea gli utenti e cambia i PIN dall'app. */
export const VERSIONE_GESTIONE_UTENTI = '1.3.0';
/** Dalla versione 1.4.0 il server salva in quanti tentativi è stata fatta una ripetizione. */
export const VERSIONE_TENTATIVI = '1.4.0';

/* ---------- Ripetizioni (blocco già salito, rifatto un altro giorno) ---------- */

/** Scelte dei tentativi: 5 vuol dire "5 o più". */
export const TENTATIVI = [1, 2, 3, 4, 5];
export function testoTentativi(t) {
  const n = Number(t);
  if (n === 1) return 'al primo colpo';
  if (n >= 5) return '5+ tentativi';
  return n > 1 ? `${n} tentativi` : '';
}

/* ---------- Utenti (le stesse regole del server) ---------- */

export const MAX_NOME_UTENTE = 30;
export const nomeUtentePulito = (nome) => String(nome || '').trim().replace(/\s+/g, ' ');

export function erroriPin(pin) {
  return /^\d{4,6}$/.test(String(pin || '').trim()) ? [] : ['Il PIN deve avere da 4 a 6 cifre.'];
}

export function erroriNuovoUtente({ nome, pin }, utenti) {
  const n = nomeUtentePulito(nome);
  const errori = [];
  if (!n) errori.push('Scrivi il nome.');
  else if (n.length > MAX_NOME_UTENTE) errori.push(`Il nome può avere al massimo ${MAX_NOME_UTENTE} caratteri.`);
  else if (utenti.some((u) => u.nome.toLowerCase() === n.toLowerCase())) errori.push(`Esiste già un utente "${n}".`);
  return [...errori, ...erroriPin(pin)];
}

/** Messaggio da mandare a chi riceve l'accesso (nuovo) o un PIN nuovo: link, come installare, nome e PIN. */
export function testoInvito({ nome, pin, url, nuovo = true }) {
  const accesso = `Entra con:\nNome: ${nome}\nPIN: ${pin}`;
  if (!nuovo) return `Ciao ${nome}! Il tuo PIN di Cat Climbing è cambiato. ${accesso}\n\n${url}`;
  return `Ciao ${nome}! 🐱 Ti ho dato l'accesso a Cat Climbing, l'app del pannello: ci trovi i blocchi, segni le salite e vedi come migliori.

Installala dal link qui sotto:
• iPhone: aprilo con Safari → Condividi → Aggiungi alla schermata Home
• Android: aprilo con Chrome → ⋮ in alto a destra → Installa app

${url}

Poi apri Cat Climbing dall'icona del gatto. ${accesso}`;
}

/** true se la versione v (es. "1.10.0") è almeno min. Versione mancante = server vecchio. */
export function versioneAlmeno(v, min) {
  if (!v) return false;
  const a = String(v).split('.').map(Number);
  const b = String(min).split('.').map(Number);
  for (let i = 0; i < 3; i++) {
    if ((a[i] || 0) !== (b[i] || 0)) return (a[i] || 0) > (b[i] || 0);
  }
  return true;
}

/**
 * Errori di un blocco (lista vuota = tutto ok). Nome e grado sono facoltativi
 * ("senza nome", "grado da definire"), tranne con un server vecchio che li richiede.
 */
export function erroriBlocco({ nome, grado, note, prese }, { nomeGradoFacoltativi = true } = {}) {
  const errori = [];
  const n = String(nome || '').trim();
  if (!n && !nomeGradoFacoltativi) errori.push('Dai un nome al blocco.');
  if (n.length > MAX_NOME) errori.push(`Il nome può avere al massimo ${MAX_NOME} caratteri.`);
  if (grado ? !GRADI.includes(grado) : !nomeGradoFacoltativi) errori.push('Scegli il grado.');
  if (String(note || '').length > MAX_NOTE) errori.push(`Le note possono avere al massimo ${MAX_NOTE} caratteri.`);
  return errori.concat(erroriPrese(prese));
}

/** Progetto in via di apertura: scelto dal tracciatore, e comunque finché mancano nome o grado (come sul server). */
export const inApertura = (b) => b.in_apertura === true || !String(b.nome || '').trim() || !b.grado;

export function puoModificare(blocco, me) {
  return !!me && (me.admin === true || (!blocco.benchmark && blocco.tracciatore_id === me.id));
}

export function statoVuoto() {
  return { prese: [], blocchi: [], progetti: [], salite: [], utenti: [] };
}

/**
 * Applica in locale un'operazione in coda (aggiornamento ottimistico).
 * Rispecchia la semantica del server; se il server poi rifiuta, i dati
 * del server sostituiscono quelli locali alla sincronizzazione successiva.
 */
export function applicaOp(s, op, me, ora = new Date().toISOString()) {
  const d = op.dati || {};
  switch (op.action) {
    case 'createBlock': {
      const b = d.blocco;
      if (s.blocchi.some((x) => x.id === b.id)) return s;
      return {
        ...s,
        blocchi: [...s.blocchi, {
          id: b.id, nome: b.nome, grado: b.grado, tracciatore_id: me.id, prese: b.prese,
          note: b.note || '', benchmark: false, creato_il: ora, modificato_il: ora, in_apertura: inApertura(b),
        }],
      };
    }
    case 'updateBlock': {
      const b = d.blocco;
      return {
        ...s,
        blocchi: s.blocchi.map((x) => (x.id === b.id && puoModificare(x, me)
          ? { ...x, nome: b.nome, grado: b.grado, prese: b.prese, note: b.note || '', in_apertura: inApertura(b), modificato_il: ora }
          : x)),
      };
    }
    case 'deleteBlock': {
      const x = s.blocchi.find((b) => b.id === d.id);
      if (!x || !puoModificare(x, me)) return s;
      return {
        ...s,
        blocchi: s.blocchi.filter((b) => b.id !== d.id),
        progetti: s.progetti.filter((p) => p.blocco_id !== d.id),
        salite: s.salite.filter((sl) => sl.blocco_id !== d.id),
      };
    }
    case 'setBenchmark':
      if (!me.admin) return s;
      return { ...s, blocchi: s.blocchi.map((b) => (b.id === d.id ? { ...b, benchmark: d.benchmark } : b)) };
    case 'toggleProject': {
      const mio = (p) => p.utente_id === me.id && p.blocco_id === d.blocco_id;
      if (d.attivo) {
        if (s.progetti.some(mio) || !s.blocchi.some((b) => b.id === d.blocco_id)) return s;
        return { ...s, progetti: [...s.progetti, { utente_id: me.id, blocco_id: d.blocco_id, aggiunto_il: ora }] };
      }
      return { ...s, progetti: s.progetti.filter((p) => !mio(p)) };
    }
    case 'logSend': {
      const sl = d.salita;
      const senzaProgetto = s.progetti.filter((p) => !(p.utente_id === me.id && p.blocco_id === sl.blocco_id));
      if (s.salite.some((x) => x.id === sl.id)) return { ...s, progetti: senzaProgetto };
      return {
        ...s,
        salite: [...s.salite, {
          id: sl.id, utente_id: me.id, blocco_id: sl.blocco_id, data: sl.data,
          flash: sl.flash === true && !sl.tentativi, grado_proposto: sl.grado_proposto || '', nota: sl.nota || '',
          tentativi: Number(sl.tentativi) || null,
        }],
        progetti: senzaProgetto,
      };
    }
    case 'deleteSend':
      return { ...s, salite: s.salite.filter((x) => !(x.id === d.id && (x.utente_id === me.id || me.admin))) };
    case 'saveHolds':
      if (!me.admin) return s;
      return { ...s, prese: d.prese.map((p) => ({ id: p.id, x: p.x, y: p.y })) };
    default:
      return s;
  }
}

const perDataDesc = (a, b) => String(b.data).localeCompare(String(a.data)) || String(b.id).localeCompare(String(a.id));

/**
 * Grado medio proposto: una proposta per utente (la più recente); null se le proposte sono
 * meno di `minimo` (2 di solito; 1 per i blocchi senza grado, dove propone chi lo sale).
 */
export function gradoMedioProposto(salite, minimo = 2) {
  const perUtente = new Map();
  for (const sl of [...salite].sort(perDataDesc).reverse()) {
    if (GRADI.includes(sl.grado_proposto)) perUtente.set(sl.utente_id, sl.grado_proposto);
  }
  if (perUtente.size < minimo || perUtente.size === 0) return null;
  let somma = 0;
  for (const g of perUtente.values()) somma += indiceGrado(g);
  return { grado: GRADI[Math.round(somma / perUtente.size)], n: perUtente.size };
}

/**
 * Copia delle salite di un blocco con `ripetizione: true` su tutte tranne la prima di ogni utente.
 * La prima è la più vecchia; a parità di giorno, una con i tentativi è sempre una ripetizione.
 */
export function segnaRipetizioni(salite) {
  const ordine = (a, b) => String(a.data).localeCompare(String(b.data))
    || (a.tentativi ? 1 : 0) - (b.tentativi ? 1 : 0) || String(a.id).localeCompare(String(b.id));
  const visti = new Set();
  return [...salite].sort(ordine).map((sl) => {
    const ripetizione = visti.has(sl.utente_id);
    visti.add(sl.utente_id);
    return { ...sl, ripetizione };
  });
}

/** Dati pronti per le viste: nomi, conteggi, badge. */
export function deriva(s, me) {
  const utenti = new Map(s.utenti.map((u) => [u.id, u]));
  const prese = new Map(s.prese.map((p) => [p.id, p]));
  const salitePerBlocco = new Map();
  for (const sl of s.salite) {
    if (!salitePerBlocco.has(sl.blocco_id)) salitePerBlocco.set(sl.blocco_id, []);
    salitePerBlocco.get(sl.blocco_id).push(sl);
  }
  const mieiProgetti = new Set(s.progetti.filter((p) => me && p.utente_id === me.id).map((p) => p.blocco_id));
  const blocchi = s.blocchi.map((b) => {
    const salite = segnaRipetizioni(salitePerBlocco.get(b.id) || []).sort(perDataDesc);
    const scalatori = new Set(salite.map((x) => x.utente_id));
    const gradoProposto = b.benchmark ? null : gradoMedioProposto(salite, b.grado ? 2 : 1);
    // Senza grado del tracciatore vale quello proposto da chi l'ha salito (per ordinare, filtrare, statistiche)
    const gradoEffettivo = b.grado || (gradoProposto && gradoProposto.grado) || '';
    return {
      ...b,
      prese: b.prese.map((p) => (p.tipo === 'piede' ? { ...p, tipo: 'mano' } : p)),
      nomeTracciatore: (utenti.get(b.tracciatore_id) || {}).nome || 'Ex utente',
      salite,
      nSalite: scalatori.size,
      salitoDaMe: !!me && scalatori.has(me.id),
      progetto: mieiProgetti.has(b.id),
      gradoProposto,
      preseMancanti: b.prese.filter((p) => !prese.has(p.id)).length,
      gradoEffettivo,
      idxGrado: indiceGrado(gradoEffettivo),
    };
  });
  return { utenti, prese, blocchi, perId: new Map(blocchi.map((b) => [b.id, b])) };
}

export const FILTRI_DEFAULT = Object.freeze({
  testo: '', gradoMin: '', gradoMax: '', tracciatore: '', stato: 'tutti', soloBenchmark: false, ordina: 'data',
});

export const ORDINAMENTI = {
  data: 'Più recenti',
  'grado-su': 'Grado crescente',
  'grado-giu': 'Grado decrescente',
  salite: 'Più salite',
};

const normalizzaTesto = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();

export function filtraBlocchi(blocchi, f) {
  const testo = normalizzaTesto(f.testo);
  const min = f.gradoMin ? indiceGrado(f.gradoMin) : -Infinity;
  const max = f.gradoMax ? indiceGrado(f.gradoMax) : Infinity;
  const conIntervallo = !!(f.gradoMin || f.gradoMax);
  const out = blocchi.filter((b) => {
    if (testo && !normalizzaTesto(b.nome).includes(testo)) return false;
    if (conIntervallo && b.idxGrado < 0) return false; // grado da definire: fuori da ogni intervallo
    if (b.idxGrado < min || b.idxGrado > max) return false;
    if (f.tracciatore && b.tracciatore_id !== f.tracciatore) return false;
    if (f.soloBenchmark && !b.benchmark) return false;
    // I progetti in via di apertura hanno la loro sezione; negli obiettivi personali restano visibili
    if (f.stato === 'in-apertura') { if (!b.in_apertura) return false; } else if (b.in_apertura && f.stato !== 'obiettivi') return false;
    if (f.stato === 'obiettivi' && !b.progetto) return false;
    if (f.stato === 'da-fare' && b.salitoDaMe) return false;
    if (f.stato === 'saliti' && !b.salitoDaMe) return false;
    return true;
  });
  const perData = (a, b) => String(b.creato_il).localeCompare(String(a.creato_il));
  const senzaGradoInFondo = (a, b) => (a.idxGrado < 0) - (b.idxGrado < 0);
  const confronti = {
    data: perData,
    'grado-su': (a, b) => senzaGradoInFondo(a, b) || a.idxGrado - b.idxGrado || perData(a, b),
    'grado-giu': (a, b) => senzaGradoInFondo(a, b) || b.idxGrado - a.idxGrado || perData(a, b),
    salite: (a, b) => b.nSalite - a.nSalite || perData(a, b),
  };
  return out.sort(confronti[f.ordina] || perData);
}

/** Quanti filtri "avanzati" (grado, tracciatore) sono attivi. */
export function contaFiltriAvanzati(f) {
  return (f.gradoMin ? 1 : 0) + (f.gradoMax ? 1 : 0) + (f.tracciatore ? 1 : 0);
}

/** Statistiche di un utente: storico, blocchi saliti per grado, benchmark per grado. */
export function statisticheUtente(der, utenteId) {
  const salite = [];
  for (const b of der.blocchi) for (const sl of b.salite) if (sl.utente_id === utenteId) salite.push({ ...sl, blocco: b });
  salite.sort(perDataDesc);

  const saliti = new Map();
  for (const sl of salite) {
    const x = saliti.get(sl.blocco_id) || { blocco: sl.blocco, flash: false };
    x.flash = x.flash || sl.flash === true;
    saliti.set(sl.blocco_id, x);
  }
  const perGrado = GRADI.map((grado) => ({ grado, n: 0, flash: 0, benchmark: 0 }));
  let gradoMax = -1;
  for (const { blocco, flash } of saliti.values()) {
    const i = blocco.idxGrado;
    if (i < 0) continue;
    perGrado[i].n++;
    if (flash) perGrado[i].flash++;
    if (blocco.benchmark) perGrado[i].benchmark++;
    gradoMax = Math.max(gradoMax, i);
  }
  const valori = [...saliti.values()];
  return {
    salite,
    nBlocchi: saliti.size,
    nFlash: valori.filter((x) => x.flash).length,
    nBenchmark: valori.filter((x) => x.blocco.benchmark).length,
    gradoMax: gradoMax >= 0 ? GRADI[gradoMax] : null,
    perGrado: perGrado.filter((x) => x.n > 0),
    benchmarkPerGrado: perGrado.filter((x) => x.benchmark > 0),
    tracciati: der.blocchi.filter((b) => b.tracciatore_id === utenteId).length,
  };
}

/**
 * Per ogni grado con blocchi disponibili: quanti ne ha fatti l'utente su quanti ce ne sono
 * (es. 6A: 10/15). I progetti in apertura non contano: non sono ancora blocchi finiti.
 * Con `soloBenchmark` conta solo i benchmark. Gradi in ordine crescente, senza buchi vuoti.
 */
export function progressoPerGrado(der, utenteId, { soloBenchmark = false } = {}) {
  const perGrado = new Map();
  for (const b of der.blocchi) {
    if (b.in_apertura || b.idxGrado < 0 || (soloBenchmark && !b.benchmark)) continue;
    const r = perGrado.get(b.idxGrado) || { grado: GRADI[b.idxGrado], fatti: 0, disponibili: 0 };
    r.disponibili++;
    if (b.salite.some((s) => s.utente_id === utenteId)) r.fatti++;
    perGrado.set(b.idxGrado, r);
  }
  return [...perGrado.keys()].sort((a, b) => a - b).map((i) => perGrado.get(i));
}

/* ---------- Training (tabata impostabile) ---------- */

export const TABATA_DEFAULT = Object.freeze({ lavoro: 20, riposo: 10, round: 8, preparazione: 10 });
export const TABATA_LIMITI = Object.freeze({
  lavoro: [5, 600], riposo: [0, 600], round: [1, 50], preparazione: [0, 60],
});

/** Impostazioni lette (da localStorage o da un modulo) riportate a numeri interi nei limiti. */
export function normalizzaTabata(v = {}) {
  const out = {};
  for (const [k, [min, max]] of Object.entries(TABATA_LIMITI)) {
    const n = Math.round(Number(v[k]));
    out[k] = Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : TABATA_DEFAULT[k];
  }
  return out;
}

/**
 * Sequenza delle fasi: preparazione (se > 0), poi per ogni round lavoro e riposo;
 * niente riposo dopo l'ultimo round né riposi da 0 secondi.
 */
export function fasiTabata(imp) {
  const t = normalizzaTabata(imp);
  const fasi = [];
  if (t.preparazione > 0) fasi.push({ tipo: 'preparazione', durata: t.preparazione, round: 0 });
  for (let r = 1; r <= t.round; r++) {
    fasi.push({ tipo: 'lavoro', durata: t.lavoro, round: r });
    if (r < t.round && t.riposo > 0) fasi.push({ tipo: 'riposo', durata: t.riposo, round: r });
  }
  return fasi;
}

export const durataTabata = (imp) => fasiTabata(imp).reduce((s, f) => s + f.durata, 0);

/**
 * Blocchi da proporre per il training: intorno a 2 gradi sotto il tuo massimo, così si tiene il ritmo.
 * Punteggio (più basso = meglio): distanza da quel grado, +3 se è al tuo massimo o sopra, -0,5 se l'hai
 * già fatto (lo conosci), più un pizzico di caso per avere proposte diverse. Niente progetti in apertura.
 * Senza salite si parte dal grado più comune. `caso` serve ai test.
 */
export function proponiTraining(der, utenteId, quanti = 4, caso = Math.random) {
  const candidati = der.blocchi.filter((b) => !b.in_apertura && b.idxGrado >= 0 && b.prese.length);
  if (!candidati.length) return { blocchi: [], riferimento: null };
  const fatto = (b) => b.salite.some((s) => s.utente_id === utenteId);
  const fatti = candidati.filter(fatto);
  let base;
  if (fatti.length) base = Math.max(...fatti.map((b) => b.idxGrado));
  else {
    const conta = new Map();
    for (const b of candidati) conta.set(b.idxGrado, (conta.get(b.idxGrado) || 0) + 1);
    base = [...conta.entries()].sort((x, y) => y[1] - x[1] || x[0] - y[0])[0][0] + 2;
  }
  const obiettivo = base - 2;
  const punteggio = (b) => Math.abs(b.idxGrado - obiettivo) + (b.idxGrado >= base ? 3 : 0) - (fatto(b) ? 0.5 : 0) + caso() * 0.9;
  const blocchi = candidati.map((b) => [punteggio(b), b]).sort((x, y) => x[0] - y[0]).slice(0, quanti).map(([, b]) => b);
  return { blocchi, riferimento: GRADI[Math.min(Math.max(base, 0), GRADI.length - 1)] };
}
