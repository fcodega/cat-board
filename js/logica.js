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
  return {
    prese: [], blocchi: [], progetti: [], salite: [], utenti: [],
    // dati personali (solo i miei) e livello, dalla versione 1.5.0 del server
    provati: [], profilo: null, test: [], sedute: [], livello: null, difficolta: {},
  };
}

/** Flash di una salita come lo salva il server: nella prima salita coi tentativi 1 = flash. */
function flashDi(sl) {
  if (sl.tipo === 'prima') return sl.tentativi ? Number(sl.tentativi) === 1 : sl.flash === true;
  if (sl.tipo === 'ripetizione') return false;
  return sl.flash === true && !sl.tentativi;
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
          flash: flashDi(sl), grado_proposto: sl.tipo === 'ripetizione' ? '' : sl.grado_proposto || '', nota: sl.nota || '',
          tentativi: Number(sl.tentativi) || null, tipo: sl.tipo || '',
        }],
        progetti: senzaProgetto,
      };
    }
    case 'logAttempt': {
      const t = d.tentativo;
      const provati = s.provati || [];
      if (provati.some((x) => x.id === t.id)) return s;
      return { ...s, provati: [...provati, { id: t.id, utente_id: me.id, blocco_id: t.blocco_id, data: t.data, tentativi: Number(t.tentativi), nota: t.nota || '' }] };
    }
    case 'deleteAttempt':
      return { ...s, provati: (s.provati || []).filter((x) => x.id !== d.id) };
    case 'saveProfile':
      return { ...s, profilo: { ...(s.profilo || {}), ...d.profilo } };
    case 'logTest': {
      const test = s.test || [];
      if (test.some((x) => x.id === d.test.id)) return s;
      return { ...s, test: [...test, { ...d.test }] };
    }
    case 'deleteTest':
      return { ...s, test: (s.test || []).filter((x) => x.id !== d.id) };
    case 'logSession': {
      const sedute = s.sedute || [];
      if (sedute.some((x) => x.id === d.seduta.id)) return s;
      return { ...s, sedute: [...sedute, { ...d.seduta }] };
    }
    case 'deleteSession':
      return { ...s, sedute: (s.sedute || []).filter((x) => x.id !== d.id) };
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
 * Dalla 1.5.0 lo dice la salita stessa (tipo). Per quelle di prima: la prima è la più vecchia e, a parità
 * di giorno, una con i tentativi è sempre una ripetizione (nella 1.4.0 li avevano solo le ripetizioni).
 */
export function segnaRipetizioni(salite) {
  const eRip = (sl) => (sl.tipo ? sl.tipo === 'ripetizione' : !!sl.tentativi);
  const ordine = (a, b) => String(a.data).localeCompare(String(b.data))
    || (eRip(a) ? 1 : 0) - (eRip(b) ? 1 : 0) || String(a.id).localeCompare(String(b.id));
  const visti = new Set();
  return [...salite].sort(ordine).map((sl) => {
    const ripetizione = sl.tipo ? sl.tipo === 'ripetizione' : visti.has(sl.utente_id);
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
  const provatiPerBlocco = new Map();
  for (const t of s.provati || []) {
    if (!me || t.utente_id !== me.id) continue;
    if (!provatiPerBlocco.has(t.blocco_id)) provatiPerBlocco.set(t.blocco_id, []);
    provatiPerBlocco.get(t.blocco_id).push(t);
  }
  const difficolta = s.difficolta || {};
  const livello = s.livello || null;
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
  }).map((b) => {
    // Difficoltà vera stimata dal server (se c'è) e fascia per me; le mie salite e i miei tentativi.
    // Senza nessun grado (né del tracciatore né proposto) la stima del server è solo il punto di partenza
    // (6C ± 3 gradi), non una misura: un progetto così, se fosse facile, l'avresti già chiuso. Per te è oltre,
    // e non entra mai nel riscaldamento né nella parte principale (resta tra i progetti 🚧).
    const senzaGrado = b.idxGrado < 0;
    const stima = senzaGrado ? null : difficolta[b.id];
    const d = senzaGrado ? null : (stima ? stima[0] : b.idxGrado);
    const mie = me ? b.salite.filter((x) => x.utente_id === me.id) : [];
    return {
      ...b,
      d,
      dSd: stima ? stima[1] : null,
      fascia: senzaGrado ? (livello ? 'oltre' : null) : fasciaPerMe(d, livello),
      provatiMiei: (provatiPerBlocco.get(b.id) || []).sort(perDataDesc),
      ultimaMia: mie.length ? mie[0].data : '',
      volteMie: mie.length,
    };
  });
  return { utenti, prese, blocchi, perId: new Map(blocchi.map((b) => [b.id, b])) };
}

/* ---------- Livello (stesso modello del server: vedi calcolaLivelli_ in Code.gs) ---------- */

export const VERSIONE_TRAINING = '1.5.0';
// Ogni grado in più divide per 3 le quote di chiudere al primo tentativo (fino a dicembre 2026 era 0,7)
export const PENDENZA = Math.log(3);
const P_TENTATIVO_LIMITE = 1 - 0.5 ** (1 / 5);
/** Limite = θ + Δ: il grado che chiudi una volta su due in 5 buoni tentativi. */
export const DELTA_LIMITE = Math.log((1 - P_TENTATIVO_LIMITE) / P_TENTATIVO_LIMITE) / PENDENZA;
const sigmoide = (z) => 1 / (1 + Math.exp(-z));
export const pFlash = (theta, d) => sigmoide(PENDENZA * (theta - d));
export const pChiudi = (theta, d, n) => 1 - (1 - pFlash(theta, d)) ** n;
export const NOMI_FASCE = { volume: 'Volume', duro: 'Duro', limite: 'Limite', oltre: 'Oltre' };
// Confini delle fasce in distanza θ − d: flash ≥ 70% (volume), ≥ 20% (duro), chiuso in 5 tentativi ≥ 20% (limite)
const CONFINE_VOLUME = Math.log(0.7 / 0.3) / PENDENZA;
const CONFINE_DURO = Math.log(0.2 / 0.8) / PENDENZA;
const CONFINE_LIMITE = Math.log((1 - 0.8 ** (1 / 5)) / 0.8 ** (1 / 5)) / PENDENZA;

/** Fascia di un blocco di difficoltà d per chi ha questo livello (null se manca qualcosa). */
export function fasciaPerMe(d, livello) {
  if (!livello || d === null || d === undefined) return null;
  const x = livello.theta - d;
  if (x >= CONFINE_VOLUME) return 'volume';
  if (x >= CONFINE_DURO) return 'duro';
  if (x >= CONFINE_LIMITE) return 'limite';
  return 'oltre';
}

/** Gradi (etichette) che cadono in una fascia, per mostrarli. */
export function gradiDellaFascia(livello, fascia) {
  if (!livello) return [];
  return GRADI.filter((g, i) => fasciaPerMe(i, livello) === fascia);
}

/** "7A+" e "± ½ grado" dal livello. */
export function testoLivello(livello) {
  if (!livello) return null;
  const tondo = (x) => Math.min(GRADI.length - 1, Math.max(0, x));
  const i = tondo(Math.round(livello.limite));
  // A metà tra due gradi si dicono tutti e due ("7B/7B+"): arrotondare darebbe una precisione che non c'è
  const frazione = livello.limite - Math.floor(livello.limite);
  const grado = frazione >= 0.35 && frazione <= 0.65
    ? `${GRADI[tondo(Math.floor(livello.limite))]}/${GRADI[tondo(Math.floor(livello.limite) + 1)]}` : GRADI[i];
  const m = Math.max(0.5, Math.round(livello.sd * 2) / 2);
  const margine = m === 0.5 ? '½' : (Number.isInteger(m) ? String(m) : `${Math.floor(m)}½`);
  return { grado, gradoTondo: GRADI[i], margine: `± ${margine} ${m <= 1 ? 'grado' : 'gradi'}`, punteggio: livello.punteggio, provvisorio: !!livello.provvisorio };
}

/* ---------- Piano della settimana ---------- */

const msGiorno = 864e5;
const daISO = (iso) => { const [a, m, g] = iso.split('-').map(Number); return Date.UTC(a, m - 1, g); };
export const giorniTra = (da, a) => Math.round((daISO(a) - daISO(da)) / msGiorno);
export function lunediDi(iso) {
  const t = daISO(iso);
  const dow = (new Date(t).getUTCDay() + 6) % 7; // 0 = lunedì
  return new Date(t - dow * msGiorno).toISOString().slice(0, 10);
}
export const NOMI_SEDUTA = { A: 'Ripetizioni', B: 'Progetti', C: 'Sfida', S: 'Scarico' };
const fmtGiorno = new Intl.DateTimeFormat('it-IT', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
/** "sab 27 dic" da "2026-12-27". */
export function formattaGiorno(iso) {
  try { return fmtGiorno.format(new Date(daISO(String(iso)))).replace(/\./g, ''); } catch (e) { return String(iso); }
}
export const etaDa = (profilo, oggi) => (profilo && profilo.anno_nascita ? Number(oggi.slice(0, 4)) - Number(profilo.anno_nascita) : null);

/* ---------- Cicli: 16 settimane di forza, potenza e resistenza ---------- */

// Ogni ciclo dura 4 settimane (3 di carico e 1 di scarico). Quattro cicli fanno un blocco di 16 settimane:
// 8 di forza (sospensioni massime), 4 di potenza (pan Güllich, sospensioni ridotte), 4 di resistenza (ripetute
// in fondo alle Ripetizioni), poi il test e si ricomincia. Così ogni metodo ha un inizio e una fine.
export const FASI = ['forza', 'forza', 'potenza', 'resistenza'];
export const NOMI_FASE = {
  forza: { nome: 'Forza', testo: 'sospensioni massime prima del pannello' },
  potenza: { nome: 'Potenza', testo: 'pan Güllich prima delle Ripetizioni, sospensioni ridotte' },
  resistenza: { nome: 'Resistenza', testo: 'ripetute in fondo alle Ripetizioni, sospensioni ridotte' },
};

/** Dove sei nel blocco di 16 settimane, contando dal lunedì della prima seduta. */
export function cicloDi(sedute = [], oggi) {
  const date = sedute.map((s) => String(s.data || '')).filter(Boolean).sort();
  const lunOggi = lunediDi(oggi);
  const primo = date.length ? lunediDi(date[0]) : lunOggi;
  const settimana = Math.max(0, Math.floor(giorniTra(primo, lunOggi) / 7));
  const ciclo = Math.floor(settimana / 4);
  const macro = Math.floor(ciclo / FASI.length);
  const fase = FASI[ciclo % FASI.length];
  return {
    settimana,
    settimanaCiclo: (settimana % 4) + 1,
    scarico: settimana % 4 === 3,
    ciclo,
    macro,
    fase,
    cicloInFase: (ciclo % FASI.length) - FASI.indexOf(fase),
    inizioMacro: new Date(daISO(primo) + macro * FASI.length * 4 * 7 * msGiorno).toISOString().slice(0, 10),
  };
}

/**
 * Dita in una seduta di questo tipo: sempre prima di Ripetizioni e Sfida; con 2 sedute a settimana (o meno)
 * anche prima dei Progetti, ma facoltative e solo nella fase di forza, perché se no entrerebbero una volta sola.
 */
export function ditaPerSeduta({ tipo, profilo = null, fase = 'forza' }) {
  if (profilo && profilo.infortunio_attuale) return { dita: false, facoltative: false };
  const n = Number(profilo && profilo.sedute_settimana) || 2;
  if (tipo === 'A' || tipo === 'C') return { dita: true, facoltative: false };
  if (tipo === 'B' && n <= 2 && fase === 'forza') return { dita: true, facoltative: true };
  return { dita: false, facoltative: false };
}

/**
 * Che seduta fare oggi. 2 a settimana: Progetti + Ripetizioni (a settimane alterne Sfida al posto delle
 * Ripetizioni); 3 o più: Progetti, Ripetizioni, Sfida. Cicli di 4 settimane con l'ultima di scarico;
 * 48 ore (72 dai 40 anni) tra due sedute dure; con un infortunio in corso solo ripetizioni facili.
 */
export function pianoOggi({ profilo = null, sedute = [], oggi }) {
  const n = Math.min(7, Math.max(1, Number(profilo && profilo.sedute_settimana) || 2));
  const ordinate = [...sedute].sort((a, b) => String(a.data).localeCompare(String(b.data)));
  const lunOggi = lunediDi(oggi);
  const { settimana, settimanaCiclo, scarico, ciclo, fase } = cicloDi(ordinate, oggi);
  const fatte = ordinate.filter((s) => s.data >= lunOggi && s.data <= oggi);
  const oggiFatta = fatte.some((s) => s.data === oggi);
  let sequenza;
  if (n <= 1) sequenza = ['B'];
  else if (n === 2) sequenza = settimana % 2 === 0 ? ['B', 'A'] : ['B', 'C'];
  else sequenza = ['B', 'A', 'C', ...Array(n - 3).fill('A')];
  const resto = [...sequenza];
  for (const s of fatte) {
    const i = resto.indexOf(s.tipo);
    if (i >= 0) resto.splice(i, 1);
  }
  const eta = etaDa(profilo, oggi);
  const recupero = eta !== null && eta >= 40 ? 3 : 2; // giorni
  const dure = ordinate.filter((s) => (s.tipo === 'B' || s.tipo === 'C' || s.dita) && s.data <= oggi);
  const ultimaDura = dure.length ? dure[dure.length - 1].data : null;
  const giorniDallaDura = ultimaDura ? giorniTra(ultimaDura, oggi) : Infinity;
  const base = { settimanaCiclo, scarico, ciclo, fase, sequenza, fatte: fatte.map((s) => s.tipo), oggiFatta, recupero, ditaFacoltative: false };

  if (profilo && profilo.infortunio_attuale) {
    return { ...base, tipo: 'A', dita: false, motivo: 'Hai un infortunio in corso: solo ripetizioni facili, niente trave né pan Güllich. Se fa male, senti un fisioterapista.' };
  }
  if (scarico) {
    return { ...base, tipo: 'S', dita: false, motivo: 'Settimana di scarico (4 di 4): stessa intensità, metà volume. Il corpo si adatta adesso.' };
  }
  if (!resto.length) {
    return { ...base, tipo: 'A', dita: false, motivo: 'Hai già fatto le sedute della settimana: se vuoi, ripetizioni leggere.' };
  }
  const tipo = resto[0];
  if ((tipo === 'B' || tipo === 'C') && giorniDallaDura < recupero) {
    const dopo = recupero - giorniDallaDura;
    const motivo = `Seduta dura ${giorniDallaDura === 0 ? 'oggi' : giorniDallaDura === 1 ? 'ieri' : `${giorniDallaDura} giorni fa`}: `
      + `servono ${recupero * 24} ore. ${NOMI_SEDUTA[tipo]} tra ${dopo} ${dopo === 1 ? 'giorno' : 'giorni'}; oggi, se vuoi, ripetizioni leggere.`;
    return { ...base, tipo: 'A', dita: false, motivo, rimandata: tipo };
  }
  const d = ditaPerSeduta({ tipo, profilo, fase });
  return { ...base, tipo, dita: d.dita, ditaFacoltative: d.facoltative, motivo: '' };
}

/* ---------- La seduta: riscaldamento, termometro, parte principale ---------- */

export const SEDUTE_INFO = {
  A: { titolo: 'Ripetizioni', sotto: 'Volume e tecnica', regola: 'Al massimo 2 tentativi per blocco, uno ogni 3–4 minuti.' },
  B: { titolo: 'Progetti', sotto: 'Riscaldamento lungo e limite', regola: '4–5 tentativi buoni per blocco, 3–5 minuti tra uno e l\'altro, 5–10 tra un blocco e l\'altro. Smetti quando i tentativi peggiorano.' },
  C: { titolo: 'Sfida', sotto: 'Blocchi nuovi per te', regola: 'Tre tentativi buoni per blocco, poi segna com\'è andata.' },
  S: { titolo: 'Scarico', sotto: 'Metà volume, niente di duro', regola: 'Solo blocchi che chiudi al primo colpo, con calma.' },
};
const QUANTI = {
  A: { piena: 15, stanco: 10, esplosivo: 15 },
  S: { piena: 8, stanco: 6, esplosivo: 8 },
  B: { piena: 3, stanco: 2, esplosivo: 2 },
  C: { piena: 5, stanco: 3, esplosivo: 4 },
};

/** Versione della seduta dalla forma (1–5) e dal termometro (tentativi) rispetto al solito. */
export function versioneConsigliata({ forma, termometro, solito }) {
  const peggio = termometro && solito ? termometro - solito : 0;
  if ((forma && forma <= 2) || peggio >= 2) return 'stanco';
  if (forma === 3 || peggio === 1) return 'esplosivo';
  return 'piena';
}
export const VERSIONI = {
  piena: { nome: 'In forma', testo: 'La seduta prevista.' },
  stanco: { nome: 'Stanco', testo: 'Un terzo di volume in meno.' },
  esplosivo: { nome: 'Poco esplosivo', testo: 'Stessa durata, un grado in meno al massimo.' },
};

/** Tentativi abituali sul termometro: la mediana delle ultime 5 sedute che lo hanno. */
export function termometroSolito(sedute) {
  const v = [...sedute].filter((s) => s.termometro).sort((a, b) => String(b.data).localeCompare(String(a.data))).slice(0, 5).map((s) => Number(s.termometro)).sort((a, b) => a - b);
  return v.length ? v[Math.floor(v.length / 2)] : null;
}

function mescola(arr, caso) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(caso() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

/**
 * Compone la seduta per chi ha questo livello. Restituisce gli id dei blocchi del riscaldamento, della
 * parte principale e (Progetti) di tutti i progetti 🚧 in apertura. Senza livello parte da un limite di 6B.
 */
export function componiSeduta({ tipo, versione = 'piena', der, livello, caso = Math.random }) {
  const theta = livello ? livello.theta : 6 - DELTA_LIMITE;
  const utili = der.blocchi.filter((b) => b.prese.length && !b.preseMancanti && b.d !== null);
  const pf = (b) => pFlash(theta, b.d);
  const facili = utili.filter((b) => pf(b) >= 0.85).sort((a, b) => a.d - b.d || (b.salitoDaMe ? 1 : 0) - (a.salitoDaMe ? 1 : 0));
  // Riscaldamento: 5 blocchi facili a gradini, poi (Progetti e Sfida) 2 un po' più seri
  const riscaldamento = [];
  if (facili.length) {
    const passi = Math.min(5, facili.length);
    for (let i = 0; i < passi; i++) riscaldamento.push(facili[Math.round((i * (facili.length - 1)) / Math.max(1, passi - 1))].id);
  }
  if (tipo === 'B' || tipo === 'C') {
    const medi = mescola(utili.filter((b) => pf(b) >= 0.6 && pf(b) < 0.85 && !riscaldamento.includes(b.id)), caso).sort((a, b) => a.d - b.d);
    riscaldamento.push(...medi.slice(0, 2).map((b) => b.id));
  }
  const unici = [...new Set(riscaldamento)];

  const n = (QUANTI[tipo] || QUANTI.A)[versione] || QUANTI[tipo].piena;
  let principale = [];
  let progetti = [];
  if (tipo === 'A' || tipo === 'S') {
    // Prima i blocchi che non hai fatto nel riscaldamento; quelli del riscaldamento si rifanno solo in fondo,
    // se ne mancano (con pochi blocchi il riscaldamento non deve sparire, né la parte principale)
    const soglia = tipo === 'S' ? 0.8 : (versione === 'esplosivo' ? 0.8 : 0.7);
    const fuori = new Set(unici);
    const adatti = utili.filter((b) => !b.in_apertura && pf(b) >= soglia);
    const fatti = mescola(adatti.filter((b) => b.salitoDaMe && !fuori.has(b.id)), caso)
      .sort((a, b) => String(a.ultimaMia).localeCompare(String(b.ultimaMia)));
    const nuovi = mescola(adatti.filter((b) => !b.salitoDaMe && !fuori.has(b.id)), caso);
    const rifatti = unici.filter((id) => adatti.some((b) => b.id === id)).map((id) => ({ id }));
    principale = [...fatti, ...nuovi, ...rifatti].slice(0, n).map((b) => b.id);
  } else if (tipo === 'B') {
    const nelLimite = utili.filter((b) => !b.in_apertura && !b.salitoDaMe && pf(b) < 0.2 && pChiudi(theta, b.d, 5) >= 0.2);
    const priorita = (b) => (b.progetto ? 0 : b.provatiMiei.length ? 1 : 2);
    let scelti = mescola(nelLimite, caso).sort((a, b) => priorita(a) - priorita(b));
    if (versione === 'esplosivo') scelti = scelti.filter((b) => pChiudi(theta, b.d, 5) >= 0.35).concat(scelti.filter((b) => pChiudi(theta, b.d, 5) < 0.35));
    principale = scelti.slice(0, n).map((b) => b.id);
    // I progetti 🚧 in apertura ci sono tutti, col grado o senza: i più nuovi in cima
    progetti = der.blocchi.filter((b) => b.in_apertura && !b.salitoDaMe && b.prese.length && !b.preseMancanti)
      .sort((a, b) => String(b.creato_il).localeCompare(String(a.creato_il))).map((b) => b.id);
  } else if (tipo === 'C') {
    const mai = utili.filter((b) => !b.salitoDaMe && !b.provatiMiei.length);
    const bersaglio = versione === 'esplosivo' ? 0.6 : 0.5;
    const scelti = mescola(mai, caso).sort((a, b) => Math.abs(pChiudi(theta, a.d, 3) - bersaglio) - Math.abs(pChiudi(theta, b.d, 3) - bersaglio));
    principale = scelti.slice(0, n).sort((a, b) => a.d - b.d).map((b) => b.id);
  }
  const ripetizioni = tipo === 'A' || tipo === 'S';
  return { riscaldamento: unici.filter((id) => (ripetizioni || !principale.includes(id)) && !progetti.includes(id)), principale, progetti };
}

/**
 * La riga da salvare per una seduta. `fine` = quando la chiudi tu (Date.now()); null = rimasta aperta fino al
 * giorno dopo: si salva lo stesso, senza durata, ma solo se hai fatto qualcosa.
 */
export function sedutaDaSalvare(s, fine) {
  const blocchi = Object.keys(s.esiti || {}).length;
  if (fine === null && !blocchi && !s.ditaFatta && !(s.riscaldati || []).length) return null;
  return {
    id: s.id, data: s.data, tipo: s.tipo, versione: s.versione || '', forma: s.forma || '', termometro: s.termometro || '',
    dita: s.ditaFatta ? (s.dita || '') : '', blocchi,
    durata_min: fine === null ? '' : Math.min(600, Math.max(1, Math.round((fine - s.inizio) / 60000))), note: '',
  };
}

/** Prima del pannello, a terra: 8–10 minuti. Trazioni e scapole sui maniglioni del Beastmaker 1000 (niente sbarra). */
export const PRE_RISCALDAMENTO = Object.freeze([
  { id: 'saltelli', testo: 'Saltelli o corda', dose: '2 minuti' },
  { id: 'mobilita', testo: 'Giri di braccia, spalle e polsi; apri e chiudi le mani', dose: '20 volte' },
  { id: 'elastico', testo: 'Elastico: aperture a braccia tese e rotazioni esterne', dose: '15 + 10 per braccio' },
  { id: 'scapole', testo: 'Scapole ai maniglioni del Beastmaker: braccia tese, solo le spalle', dose: '2 × 5' },
  { id: 'trazioni', testo: 'Trazioni ai maniglioni del Beastmaker, facili e lente', dose: '2 × 3–5' },
  { id: 'piegamenti', testo: 'Piegamenti', dose: '10' },
  { id: 'dita', testo: 'Dita: tacca grande del Beastmaker, piedi a terra, ogni volta più carico', dose: '4–5 × 10 s' },
].map(Object.freeze));

/** Recupero dopo l'ultimo blocco del riscaldamento, prima della parte principale (secondi). */
export const RECUPERO_FINE_RISCALDAMENTO = 240;

/**
 * Recupero (secondi) dopo un blocco del riscaldamento: più è facile per te, meno serve. Probabilità di
 * flash ≥ 95% → 45 s; ≥ 85% → 90 s; meno (i blocchi più seri di Progetti e Sfida) → 150 s. Senza grado 90 s.
 * Senza livello si parte da un limite di 6B, come in componiSeduta.
 */
export function recuperoRiscaldamento({ b, livello }) {
  if (!b || b.d === null || b.d === undefined) return 90;
  const p = pFlash(livello ? livello.theta : 6 - DELTA_LIMITE, b.d);
  return p >= 0.95 ? 45 : p >= 0.85 ? 90 : 150;
}

/** Il prossimo blocco del riscaldamento: il primo non fatto dopo `id`, poi da capo; null se sono tutti fatti. */
export function prossimoRiscaldamento(ordine, riscaldati, id) {
  const i = ordine.indexOf(id);
  const giro = [...ordine.slice(i + 1), ...ordine.slice(0, i + 1)];
  return giro.find((x) => !riscaldati.includes(x)) ?? null;
}

/* ---------- Dita: trave, pinza, pan Güllich ---------- */

export const percentualeTest = (t) => (t && t.peso_corpo ? Math.round(((Number(t.peso_corpo) + Number(t.zavorra || 0)) / Number(t.peso_corpo)) * 100) : null);

export const PROTOCOLLI = {
  'test-sosp20': {
    attrezzo: 'Beastmaker 1000', nome: 'Test di forza', tipoTest: 'sosp20',
    istruzioni: [
      'Da riposato: lo propongo nella prima seduta dopo la settimana di scarico, all\'inizio di ogni blocco di 16 settimane.',
      'Tacca da 20 mm, mezza arcuata, due braccia: 7 secondi appeso.',
      'Parti dal peso del corpo e aggiungi zavorra (o togli peso) a ogni prova, al massimo 5 kg alla volta: 4–8 prove, 2 minuti di recupero.',
      'Annota il carico più alto che tieni per 7 secondi pieni: da lì vengono i carichi delle sospensioni massime.',
    ],
    timer: { lavoro: 7, riposo: 120, round: 6, preparazione: 10 },
  },
  'bm1000-rip': {
    attrezzo: 'Beastmaker 1000', nome: 'Ripetute 7:3',
    istruzioni: ['La scheda d\'ingresso, fino al 6C circa: tacca grande, buchi da 3 profondi, svaso; 6 × (7 secondi appeso, 3 fermo) per presa.', '3 minuti tra una presa e l\'altra, da 1 a 3 giri.', 'Se è troppo, tieni un piede sul muro.'],
    timer: { lavoro: 7, riposo: 3, round: 6, preparazione: 10 },
  },
  'bm1000-max': {
    attrezzo: 'Beastmaker 1000', nome: 'Sospensioni massime',
    istruzioni: [
      'Prima 3–4 prove di avvicinamento da 5 secondi, a carico crescente fino a quello di lavoro.',
      'Tacca da 20 mm, mezza arcuata: 10 secondi con un margine di 3 (dovresti poterne tenere 13); 3 minuti tra le serie.',
      'Sali di carico solo quando tutte le serie arrivano a 10 secondi puliti: al massimo 2 kg alla volta.',
      'Giornata storta: se per tenere 10 secondi devi togliere più di un quarto della zavorra della volta prima, smetti e riprova tra 1–2 giorni.',
      'Se le dita si muovono la serie è finita: niente riprese.',
    ],
    timer: { lavoro: 10, riposo: 180, round: 4, preparazione: 10 },
  },
  'bm2000-rip': {
    attrezzo: 'Beastmaker 2000', nome: 'Ripetute 7:3',
    istruzioni: [
      'In fondo alla seduta di Ripetizioni, dopo i blocchi: 6 × (7 secondi appeso, 3 fermo) per presa.',
      'Braccia distese; i bidita solo a mano aperta e senza dolore.',
      '2–3 minuti tra una presa e l\'altra; 1–2 giri, 3 se stai bene.',
      'Tempi e giri restano fissi: quando chiudi tutto senza cedere, la volta dopo passa a prese più piccole o a meno dita.',
    ],
    timer: { lavoro: 7, riposo: 3, round: 6, preparazione: 10 },
  },
  pinza: {
    attrezzo: 'Allena-pinza', nome: 'Pinza', tipoTest: 'pinza',
    istruzioni: ['Una volta ogni tanto il test: il carico più alto che sollevi per 7 secondi, per braccio.', 'Allenamento: 5 × 10 secondi al 90% di quel carico per braccio, alternando le braccia; 3 minuti tra le serie.', 'Braccio dritto, si spinge con le gambe.'],
    timer: { lavoro: 10, riposo: 30, round: 10, preparazione: 10 },
  },
  abrahangs: {
    attrezzo: 'Beastmaker 1000', nome: 'Abrahangs', facoltativo: true,
    istruzioni: [
      'Facoltativi, a casa: le prove sono deboli (un solo studio, sui dati di un\'app, con l\'inventore tra gli autori). Non sostituiscono le sospensioni massime.',
      'Tacca da 20 mm, piedi a terra: tira solo quanto basta a sentire una piccola tensione negli avambracci, circa il 40% del massimo.',
      '10 secondi di tirata e 20 di pausa, nell\'ordine della scheda: circa 10 minuti in tutto.',
      'Almeno 6 ore lontano dal pannello e dal pan Güllich. Non contano nelle 2 sedute di dita a settimana.',
    ],
    timer: { lavoro: 10, riposo: 20, round: 20, preparazione: 10 },
  },
  'trazioni-braccio': {
    attrezzo: 'Beastmaker 2000', nome: 'Tirate a un braccio',
    istruzioni: [
      'Piedi a terra sotto la tavola, braccio dritto: mezza arcuata sulla tacca da 15 mm, che è troppo piccola per staccarti da terra.',
      '5 tirate di 5 secondi per mano, alternando le mani, con sforzo crescente fino quasi al massimo: lavori un braccio alla volta senza appenderti a un braccio solo.',
      '3 serie, 90 secondi di recupero.',
    ],
    timer: { lavoro: 5, riposo: 5, round: 10, preparazione: 10 },
  },
  'campus-piedi': {
    attrezzo: 'Pan Güllich', nome: 'Coi piedi, listelli da 3 cm',
    istruzioni: ['Prima almeno 20 minuti di arrampicata.', 'Piedi sulla base, listelli di sinistra (3 cm), mano aperta o semiarcuata, mai arcuata.', '20–30 minuti al massimo, 2–3 minuti tra le serie, 4 tra un esercizio e l\'altro.', 'Dopo, 72 ore senza dita.'],
    timer: { lavoro: 10, riposo: 150, round: 6, preparazione: 10 },
  },
  'campus-3': {
    attrezzo: 'Pan Güllich', nome: 'Listelli da 3 cm',
    istruzioni: [
      'Prima di cominciare: almeno 10 trazioni appeso ai listelli da 3 cm, e nessun infortunio a dita, gomiti o spalle negli ultimi 6 mesi.',
      'Solo nelle settimane di potenza, prima delle Ripetizioni: mai prima della Sfida o dei Progetti. Prima almeno 20 minuti di arrampicata.',
      'Listelli di sinistra (3 cm), mano aperta o semiarcuata, mai arcuata; niente discese.',
      '2 esercizi di riscaldamento e 3–4 principali, che cambiano di settimana in settimana. 2–3 minuti tra le serie, 3–5 per i doppi.',
      'Al massimo 40 minuti e circa 15 serie per mano di partenza. Smetti dopo due serie che peggiorano.',
      'Dopo, 72 ore senza dita.',
    ],
    timer: { lavoro: 10, riposo: 150, round: 8, preparazione: 10 },
  },
  'campus-2': {
    attrezzo: 'Pan Güllich', nome: 'Listelli centrali da 2 cm',
    istruzioni: [
      'Solo dopo almeno 4 sedute sul 3 cm. Le prime 3 sedute sul 2 cm sono coi piedi.',
      'Riscaldamento sul 3 cm, poi i listelli corti al centro (2 cm): mai mano arcuata, niente discese.',
      '4 serie per esercizio, 2–3 minuti di recupero, al massimo 40 minuti.',
      'Dopo, 72 ore senza dita. I listelli di destra (1 cm) non si usano per lanciare.',
    ],
    timer: { lavoro: 10, riposo: 150, round: 8, preparazione: 10 },
  },
};

const CAMPUS_IDS = ['campus-2', 'campus-3', 'campus-piedi'];
const eCampus = (id) => String(id || '').startsWith('campus');
const arrotonda05 = (x) => Math.round(x * 2) / 2;

/**
 * Serie e carico delle sospensioni massime: nella fase di forza 3-4-4 serie (López, con lo scarico alla quarta
 * settimana), all'85% del test nel primo ciclo e al 90% nel secondo; nelle altre fasi 2 serie per mantenere;
 * prima dei Progetti 2–3 serie corte.
 */
function doseSospensioni({ fase, settimanaCiclo, cicloInFase, tipo, sosp }) {
  const percentuale = fase === 'forza' && cicloInFase === 0 ? 85 : 90;
  let serie;
  if (tipo === 'B') serie = settimanaCiclo === 1 ? 2 : 3;
  else if (fase !== 'forza') serie = 2;
  else serie = [3, 4, 4][settimanaCiclo - 1] || 3;
  const zavorra = sosp && sosp.peso_corpo
    ? arrotonda05((percentuale / 100) * (Number(sosp.peso_corpo) + Number(sosp.zavorra || 0)) - Number(sosp.peso_corpo)) : null;
  return { serie, percentuale, zavorra, mantenimento: fase !== 'forza' || tipo === 'B' };
}

/**
 * Protocolli per le dita proponibili oggi in una seduta di questo tipo, con i requisiti (grado limite, test,
 * anni, età) e i limiti di frequenza: al massimo 2 sedute di dita a settimana, 48 ore tra due (72 dopo il pan
 * Güllich), pan Güllich una volta a settimana. La fase del blocco decide cosa: forza → sospensioni massime;
 * potenza → pan Güllich prima delle Ripetizioni; resistenza → ripetute in fondo alle Ripetizioni (momento
 * "dopo"). Prima della Sfida e dei Progetti mai il pan Güllich.
 */
export function protocolliDita({ profilo = null, livello = null, test = [], sedute = [], oggi, tipo = 'A', soloRequisiti = false }) {
  if (profilo && profilo.infortunio_attuale && !soloRequisiti) return { proposti: [], bloccati: [], motivo: 'Con un infortunio in corso niente dita.', momento: 'prima', dose: null };
  const L = livello ? Math.round(livello.limite) : null;
  const anni = Number(profilo && profilo.anni_arrampicata) || 0;
  const eta = etaDa(profilo, oggi);
  const adulto = eta === null || eta >= 18;
  const ciclo = cicloDi(sedute, oggi);
  const conDita = sedute.filter((s) => s.dita && s.data <= oggi);
  const ultimi7 = conDita.filter((s) => giorniTra(s.data, oggi) < 7);
  const ultima = conDita.length ? conDita.map((s) => s.data).sort().pop() : null;
  const campusDate = conDita.filter((s) => eCampus(s.dita)).map((s) => s.data).sort();
  const ultimoCampus = campusDate.length ? campusDate[campusDate.length - 1] : null;
  const campusSett = ultimi7.filter((s) => eCampus(s.dita)).length;
  const sedute3 = conDita.filter((s) => s.dita === 'campus-3').length;
  const sedute2 = conDita.filter((s) => s.dita === 'campus-2').length;
  const sosp = test.filter((t) => t.tipo === 'sosp20').sort((a, b) => String(b.data).localeCompare(String(a.data)))[0];
  const perc = percentualeTest(sosp);
  // Il test si rifà all'inizio di ogni blocco di 16 settimane (se quello che c'è ha più di 4 settimane)
  const testScaduto = !sosp || (String(sosp.data) < ciclo.inizioMacro && giorniTra(sosp.data, oggi) > 28);
  let motivo = '';
  if (ultimi7.length >= 2) motivo = 'Hai già fatto 2 sedute di dita negli ultimi 7 giorni.';
  else if (ultimoCampus && giorniTra(ultimoCampus, oggi) < 3) motivo = 'Dopo il pan Güllich servono 72 ore prima di altre dita.';
  else if (ultima && giorniTra(ultima, oggi) < 2) motivo = 'Servono 48 ore tra due sedute di dita.';
  if (motivo && !soloRequisiti) return { proposti: [], bloccati: [], motivo, momento: 'prima', dose: null, fase: ciclo.fase };

  const campusLibero = campusSett === 0 && (!ultimoCampus || giorniTra(ultimoCampus, oggi) >= 3);
  const req = {
    'test-sosp20': [L !== null && L >= 6, 'dal 6B'],
    'bm1000-rip': [L !== null && L >= 6, 'dal 6B'],
    'bm1000-max': [perc !== null && perc >= 100, 'dopo un test in cui tieni 7 s a peso corporeo sul 20 mm'],
    'bm2000-rip': [L !== null && L >= 9, 'dal 6C+'],
    pinza: [L !== null && L >= 7, 'dal 6B+'],
    abrahangs: [L !== null && L >= 6, 'dal 6B'],
    'trazioni-braccio': [L !== null && L >= 9, 'dal 6C+'],
    'campus-piedi': [L !== null && L >= 7 && anni >= 1 && adulto && campusLibero, 'dal 6B+, con almeno un anno di arrampicata e 18 anni, una volta a settimana'],
    'campus-3': [L !== null && L >= 10 && anni >= 2 && adulto && campusLibero, 'dal 7A, con almeno 2 anni di arrampicata e 18 anni, una volta a settimana'],
    'campus-2': [L !== null && L >= 11 && anni >= 2 && adulto && sedute3 >= 4 && campusLibero, 'dal 7A+, dopo 4 sedute sul 3 cm'],
  };
  const ok = (id) => req[id][0];
  const forza = ok('bm1000-max') ? 'bm1000-max' : 'bm1000-rip';
  const campus = CAMPUS_IDS.find(ok) || null;
  let momento = 'prima';
  let lista;
  if (tipo === 'B') lista = ['bm1000-max'];
  else if (tipo === 'A' && ciclo.fase === 'potenza' && campus) lista = [campus, forza, 'pinza'];
  else if (tipo === 'A' && ciclo.fase === 'resistenza') { momento = 'dopo'; lista = ['bm2000-rip', 'bm1000-rip']; }
  else lista = [forza, 'pinza'];
  if (testScaduto && momento === 'prima') lista.unshift('test-sosp20');
  const proposti = [...new Set(lista)].filter(ok);

  const bloccati = Object.keys(PROTOCOLLI).filter((id) => !ok(id)).map((id) => ({ id, requisito: req[id][1] }));
  const dose = proposti.includes('bm1000-max') ? doseSospensioni({ ...ciclo, tipo, sosp }) : null;
  const zavorra = sosp && perc !== null ? arrotonda05(0.85 * (Number(sosp.peso_corpo) + Number(sosp.zavorra || 0)) - Number(sosp.peso_corpo)) : null;
  // soloRequisiti: per l'elenco delle schede (cosa è sbloccato per il tuo livello, a prescindere da oggi)
  const requisiti = Object.fromEntries(Object.entries(req).map(([id, [si, testo]]) => [id, { ok: si, testo }]));
  return {
    proposti, bloccati, motivo, momento, fase: ciclo.fase, testScaduto, percentuale: perc, zavorraMax: zavorra, dose, requisiti,
    campusFatte: campusDate.length, sedute2,
  };
}

export const FILTRI_DEFAULT = Object.freeze({
  testo: '', gradoMin: '', gradoMax: '', tracciatore: '', stato: 'tutti', soloBenchmark: false, ordina: 'data', fascia: '',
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
  // Filtro per fascia solo se il livello c'è (se no nessun blocco ha una fascia e sparirebbe tutto)
  const conFasce = !!f.fascia && blocchi.some((b) => b.fascia);
  const out = blocchi.filter((b) => {
    if (testo && !normalizzaTesto(b.nome).includes(testo)) return false;
    if (conIntervallo && b.idxGrado < 0) return false; // grado da definire: fuori da ogni intervallo
    if (b.idxGrado < min || b.idxGrado > max) return false;
    if (f.tracciatore && b.tracciatore_id !== f.tracciatore) return false;
    if (conFasce && b.fascia !== f.fascia) return false;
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
  return (f.gradoMin ? 1 : 0) + (f.gradoMax ? 1 : 0) + (f.tracciatore ? 1 : 0) + (f.fascia ? 1 : 0);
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
