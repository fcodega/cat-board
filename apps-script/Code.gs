/** @OnlyCurrentDoc */
// ↑ Lo script chiede il permesso solo su QUESTO Sheet, non su tutti i tuoi Fogli Google.
//   Il permesso ampio ("tutti i fogli") dal 2026 viene spesso bloccato da Google ("Questa app è bloccata").

/**
 * Cat Climbing — backend su Google Apps Script
 * =========================================
 *
 * Come si installa (passo passo nel README):
 *  1. Apri lo Sheet "Cat Climbing DB" → Estensioni → Apps Script.
 *  2. Cancella il contenuto di Code.gs, incolla tutto questo file e salva.
 *  3. Scegli la funzione "setup" in alto e premi ▶ Esegui (autorizza quando richiesto).
 *  4. Ricarica lo Sheet: compare il menu "🐱 Cat Climbing" → "Crea utente…" (il primo utente, admin).
 *     Gli altri utenti l'admin li può creare anche dall'app (Profilo → Altro → Utenti).
 *  5. Esegui il deployment → Nuovo deployment → App web
 *     (Esegui come: Me · Chi ha accesso: Chiunque) e copia l'URL in config.js.
 *
 * Il frontend chiama un unico endpoint (doPost) con un campo "action".
 * Tutti i permessi sono verificati qui, non solo nell'interfaccia.
 */

const VERSIONE = '1.4.0';

const SESSIONE_GIORNI = 180;              // durata del login sul telefono
const MAX_TENTATIVI = 5;                  // PIN sbagliati per nome prima del blocco temporaneo
const MAX_TENTATIVI_GLOBALI = 20;         // PIN sbagliati in totale (tutti i nomi) prima del blocco
const BLOCCO_TENTATIVI_SEC = 15 * 60;     // durata del blocco
const CACHE_SESSIONE_SEC = 6 * 60 * 60;   // cache dei token (massimo consentito da CacheService)
const CACHE_OPERAZIONI_SEC = 6 * 60 * 60; // per riconoscere un'operazione già eseguita e ritentata

const GRADI = ['4', '4+', '5', '5+', '6A', '6A+', '6B', '6B+', '6C', '6C+',
  '7A', '7A+', '7B', '7B+', '7C', '7C+', '8A', '8A+', '8B', '8B+', '8C'];
// Niente prese "piede": vale feet follow hands, e i piedini della base valgono sempre senza segnarli.
const TIPI_PRESA = ['partenza', 'mano', 'top'];
const MAX_PARTENZE = 2;
const MAX_TOP = 2;
const MAX_TENTATIVI_SALITA = 5;           // nelle ripetizioni: 5 vuol dire "5 o più"
const RE_ID = /^[A-Za-z][A-Za-z0-9_-]{3,39}$/;

// Schede e intestazioni. "tipi" dice come rileggere i valori dallo Sheet.
const SCHEMI = {
  utenti: { colonne: ['id', 'nome', 'pin_hash', 'salt', 'admin', 'creato_il'], tipi: { admin: 'bool' } },
  sessioni: { colonne: ['token', 'utente_id', 'scadenza'], tipi: {} },
  prese: { colonne: ['id', 'x', 'y'], tipi: { x: 'num', y: 'num' } },
  blocchi: {
    colonne: ['id', 'nome', 'grado', 'tracciatore_id', 'prese_json', 'note', 'benchmark', 'creato_il', 'modificato_il', 'eliminato', 'in_apertura'],
    tipi: { benchmark: 'bool', eliminato: 'bool', in_apertura: 'bool' },
  },
  progetti: { colonne: ['utente_id', 'blocco_id', 'aggiunto_il'], tipi: {} },
  salite: {
    // tentativi: solo nelle ripetizioni (il blocco era già salito), vuoto nella prima salita
    colonne: ['id', 'utente_id', 'blocco_id', 'data', 'flash', 'grado_proposto', 'nota', 'tentativi'],
    tipi: { data: 'data', flash: 'bool', tentativi: 'num' },
  },
};

// Azioni di scrittura (eseguite sotto LockService).
const SCRITTURE = {
  createBlock: createBlock_,
  updateBlock: updateBlock_,
  deleteBlock: deleteBlock_,
  toggleProject: toggleProject_,
  logSend: logSend_,
  deleteSend: deleteSend_,
  saveHolds: saveHolds_,
  setBenchmark: setBenchmark_,
};

// Gestione degli utenti dall'app (solo admin). Non passano mai dal batch: il PIN non deve finire
// nella coda offline salvata sul telefono, quindi l'app le chiama solo online, una alla volta.
const GESTIONE_UTENTI = {
  createUser: createUser_,
  setPin: setPin_,
};

// Cache delle tabelle lette durante UNA richiesta.
let _tabelle = {};

/* ==========================================================================
 * Endpoint
 * ======================================================================== */

/** Aprendo l'URL della Web App nel browser si vede questo: utile per verificare il deployment. */
function doGet() {
  return json_({ ok: true, app: 'Cat Climbing', versione: VERSIONE });
}

/** Unico endpoint dell'app. Corpo: JSON (inviato come text/plain per evitare il preflight CORS). */
function doPost(e) {
  let risposta;
  try {
    _tabelle = {};
    let req;
    try {
      req = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    } catch (err) {
      throw errore_('NON_VALIDO', 'Richiesta non valida.');
    }
    risposta = gestisci_(req || {});
  } catch (err) {
    risposta = rispostaErrore_(err);
  }
  return json_(risposta);
}

function gestisci_(req) {
  const azione = String(req.action || '');
  if (azione === 'login') return login_(req);

  const me = utenteDaToken_(req.token);
  if (azione === 'getAll') return { ok: true, me: me, dati: leggiTutto_(me) };
  if (azione === 'batch') return batch_(req, me);
  if (azione === 'logout') return logout_(req.token);

  const fn = SCRITTURE[azione] || GESTIONE_UTENTI[azione];
  if (!fn) throw errore_('NON_VALIDO', 'Azione sconosciuta: ' + azione);
  const risultato = conLock_(function () { return fn(req, me); });
  const out = Object.assign({ ok: true, me: me }, risultato || {});
  if (req.getAll) out.dati = leggiTutto_(me);
  return out;
}

/**
 * Esegue in ordine più scritture con un solo lock e (se getAll) restituisce i dati aggiornati.
 * Ogni operazione ha il suo esito: un errore di validazione/permesso non blocca le altre.
 * Un errore imprevisto interrompe la sequenza: le operazioni rimaste verranno ritentate dal client.
 * Se un'operazione con lo stesso opId è già stata eseguita (risposta persa e ritentata),
 * si restituisce l'esito di allora senza rieseguirla.
 */
function batch_(req, me) {
  const ops = Array.isArray(req.ops) ? req.ops : [];
  if (ops.length > 100) throw errore_('NON_VALIDO', 'Troppe operazioni in una sola richiesta.');
  const cache = CacheService.getScriptCache();
  const chiaveOp = function (op) {
    return typeof op.opId === 'string' && RE_ID.test(op.opId) ? 'op_' + me.id + '_' + op.opId : null;
  };
  const risultati = [];
  const daRicordare = {};
  if (ops.length) {
    conLock_(function () {
      for (let i = 0; i < ops.length; i++) {
        const op = ops[i] || {};
        const chiave = chiaveOp(op);
        const giaFatta = chiave && cache.get(chiave);
        if (giaFatta) {
          risultati.push(JSON.parse(giaFatta));
          continue;
        }
        const fn = SCRITTURE[op.action];
        try {
          if (!fn) throw errore_('NON_VALIDO', 'Azione sconosciuta: ' + op.action);
          const r = Object.assign({ ok: true }, fn(op, me) || {});
          risultati.push(r);
          if (chiave) daRicordare[chiave] = JSON.stringify(r);
        } catch (err) {
          const r = rispostaErrore_(err);
          risultati.push(r);
          if (r.codice === 'ERRORE_SERVER') {
            _tabelle = {}; // i dati in memoria potrebbero non essere allineati: si rilegge tutto
            break;
          }
          if (chiave) daRicordare[chiave] = JSON.stringify(r);
        }
      }
    });
    // Solo dopo che le scritture sono state salvate (flush nel lock)
    if (Object.keys(daRicordare).length) cache.putAll(daRicordare, CACHE_OPERAZIONI_SEC);
  }
  const out = { ok: true, me: me, risultati: risultati };
  if (req.getAll) out.dati = leggiTutto_(me);
  return out;
}

/* ==========================================================================
 * Accesso
 * ======================================================================== */

function login_(req) {
  const nome = String(req.nome || '').trim();
  const pin = String(req.pin || '').trim();
  if (!nome || !/^\d{4,6}$/.test(pin)) throw errore_('CREDENZIALI', 'Nome o PIN errati.');

  // Tutto sotto lock: i tentativi in parallelo vengono contati uno alla volta.
  const esito = conLock_(function () {
    const cache = CacheService.getScriptCache();
    const chiave = 'tentativi_' + nome.toLowerCase();
    const chiaveGlobale = 'tentativi:globali';
    const tentativi = Number(cache.get(chiave) || 0);
    const globali = Number(cache.get(chiaveGlobale) || 0);
    if (tentativi >= MAX_TENTATIVI || globali >= MAX_TENTATIVI_GLOBALI) {
      throw errore_('TROPPI_TENTATIVI', 'Troppi PIN sbagliati: riprova tra 15 minuti.');
    }
    const u = tabella_('utenti').righe.find(function (r) { return r.nome.toLowerCase() === nome.toLowerCase(); });
    if (!u || !u.salt || hashPin_(pin, u.salt) !== u.pin_hash) {
      cache.putAll({ [chiave]: String(tentativi + 1), [chiaveGlobale]: String(globali + 1) }, BLOCCO_TENTATIVI_SEC);
      return { errato: true };
    }
    cache.remove(chiave);

    const sessioni = tabella_('sessioni');
    const ora = Date.now();
    eliminaTutte_(sessioni, sessioni.righe.filter(function (s) { return !(Date.parse(s.scadenza) > ora); }));
    // Nello Sheet si salva solo l'hash del token: chi legge lo Sheet non può usarlo.
    const token = casuale_() + casuale_();
    const hash = sha256Hex_(token);
    const scadenza = new Date(ora + SESSIONE_GIORNI * 864e5).toISOString();
    sessioni.aggiungi({ token: hash, utente_id: u.id, scadenza: scadenza });
    cache.put('sess_' + hash, JSON.stringify({ utente_id: u.id, scadenza: scadenza }), CACHE_SESSIONE_SEC);
    return { token: token, scadenza: scadenza, me: pubblico_(u) };
  });
  // L'errore si lancia fuori dal lock, così il conteggio dei tentativi resta salvato.
  if (esito.errato) throw errore_('CREDENZIALI', 'Nome o PIN errati.');
  return { ok: true, token: esito.token, scadenza: esito.scadenza, me: esito.me, dati: leggiTutto_(esito.me) };
}

function logout_(token) {
  const hash = sha256Hex_(token);
  conLock_(function () {
    const sessioni = tabella_('sessioni');
    eliminaTutte_(sessioni, sessioni.righe.filter(function (s) { return s.token === hash; }));
  });
  CacheService.getScriptCache().remove('sess_' + hash);
  return { ok: true };
}

/** Restituisce l'utente collegato al token o lancia TOKEN_NON_VALIDO (il frontend torna al login). */
function utenteDaToken_(token) {
  const scaduta = errore_('TOKEN_NON_VALIDO', 'Sessione scaduta: accedi di nuovo.');
  if (typeof token !== 'string' || token.length < 20 || token.length > 200) throw scaduta;
  const hash = sha256Hex_(token);
  const cache = CacheService.getScriptCache();
  let sess = null;
  const inCache = cache.get('sess_' + hash);
  if (inCache) {
    sess = JSON.parse(inCache);
  } else {
    const r = tabella_('sessioni').righe.find(function (s) { return s.token === hash; });
    if (r) {
      sess = { utente_id: r.utente_id, scadenza: r.scadenza };
      cache.put('sess_' + hash, JSON.stringify(sess), CACHE_SESSIONE_SEC);
    }
  }
  if (!sess || !(Date.parse(sess.scadenza) > Date.now())) throw scaduta;
  const u = tabella_('utenti').righe.find(function (x) { return x.id === sess.utente_id; });
  if (!u) throw scaduta;
  return pubblico_(u);
}

function hashPin_(pin, salt) {
  return sha256Hex_(salt + ':' + pin);
}

function sha256Hex_(testo) {
  const bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(testo), Utilities.Charset.UTF_8);
  return bytes.map(function (b) { return ((b + 256) % 256).toString(16).padStart(2, '0'); }).join('');
}

function pubblico_(u) {
  return { id: u.id, nome: u.nome, admin: u.admin === true };
}

/* ==========================================================================
 * Lettura
 * ======================================================================== */

function leggiTutto_(me) {
  const blocchi = tabella_('blocchi').righe.filter(function (b) { return !b.eliminato; });
  const vivi = {};
  blocchi.forEach(function (b) { vivi[b.id] = true; });
  return {
    prese: tabella_('prese').righe.map(function (p) { return { id: p.id, x: p.x, y: p.y }; }),
    blocchi: blocchi.map(function (b) {
      return {
        id: b.id, nome: b.nome, grado: b.grado, tracciatore_id: b.tracciatore_id,
        prese: leggiPrese_(b.prese_json), note: b.note, benchmark: b.benchmark,
        creato_il: b.creato_il, modificato_il: b.modificato_il, in_apertura: b.in_apertura,
      };
    }),
    progetti: tabella_('progetti').righe
      .filter(function (p) { return p.utente_id === me.id && vivi[p.blocco_id]; })
      .map(function (p) { return { utente_id: p.utente_id, blocco_id: p.blocco_id, aggiunto_il: p.aggiunto_il }; }),
    salite: tabella_('salite').righe
      .filter(function (s) { return vivi[s.blocco_id]; })
      .map(function (s) {
        return {
          id: s.id, utente_id: s.utente_id, blocco_id: s.blocco_id, data: s.data,
          flash: s.flash, grado_proposto: s.grado_proposto, nota: s.nota, tentativi: s.tentativi || null,
        };
      }),
    utenti: tabella_('utenti').righe.map(function (u) {
      const p = pubblico_(u);
      if (me.admin && !u.salt) p.senza_pin = true; // l'admin vede chi non può ancora entrare
      return p;
    }),
    versione: VERSIONE, // l'app la usa per sapere cosa accetta il server
  };
}

function leggiPrese_(testo) {
  try {
    const v = JSON.parse(testo || '[]');
    return Array.isArray(v) ? v : [];
  } catch (e) {
    return [];
  }
}

/* ==========================================================================
 * Scritture (tutte idempotenti: il client può ritentarle senza creare doppioni)
 * ======================================================================== */

function createBlock_(req, me) {
  const b = validaBlocco_(req.blocco);
  const blocchi = tabella_('blocchi');
  const esistente = blocchi.righe.find(function (r) { return r.id === b.id; });
  if (esistente) {
    if (esistente.tracciatore_id === me.id) return { id: b.id }; // stessa richiesta ritentata
    throw errore_('NON_VALIDO', 'ID blocco già in uso.');
  }
  const ora = adesso_();
  blocchi.aggiungi({
    id: b.id, nome: b.nome, grado: b.grado, tracciatore_id: me.id,
    prese_json: JSON.stringify(b.prese), note: b.note, benchmark: false,
    creato_il: ora, modificato_il: ora, eliminato: false, in_apertura: b.in_apertura,
  });
  return { id: b.id };
}

function updateBlock_(req, me) {
  const b = validaBlocco_(req.blocco);
  const rec = bloccoVivo_(b.id);
  richiediModifica_(rec, me);
  tabella_('blocchi').aggiorna(rec, {
    nome: b.nome, grado: b.grado, prese_json: JSON.stringify(b.prese), note: b.note, in_apertura: b.in_apertura,
    modificato_il: adesso_(),
  });
  return { id: b.id };
}

function deleteBlock_(req, me) {
  const id = validaId_(req.id, 'blocco');
  const rec = tabella_('blocchi').righe.find(function (r) { return r.id === id; });
  if (!rec || rec.eliminato) return { id: id };
  richiediModifica_(rec, me);
  tabella_('blocchi').aggiorna(rec, { eliminato: true, modificato_il: adesso_() }); // soft-delete
  return { id: id };
}

function setBenchmark_(req, me) {
  richiediAdmin_(me);
  const rec = bloccoVivo_(validaId_(req.id, 'blocco'));
  if (typeof req.benchmark !== 'boolean') throw errore_('NON_VALIDO', 'Parametro "benchmark" mancante.');
  tabella_('blocchi').aggiorna(rec, { benchmark: req.benchmark, modificato_il: adesso_() });
  return { id: rec.id, benchmark: req.benchmark };
}

/** Imposta (attivo=true) o toglie (attivo=false) un blocco dai progetti dell'utente. */
function toggleProject_(req, me) {
  const bloccoId = validaId_(req.blocco_id, 'blocco');
  if (typeof req.attivo !== 'boolean') throw errore_('NON_VALIDO', 'Parametro "attivo" mancante.');
  const progetti = tabella_('progetti');
  const miei = progetti.righe.filter(function (p) { return p.utente_id === me.id && p.blocco_id === bloccoId; });
  if (req.attivo) {
    bloccoVivo_(bloccoId);
    if (!miei.length) progetti.aggiungi({ utente_id: me.id, blocco_id: bloccoId, aggiunto_il: adesso_() });
  } else {
    eliminaTutte_(progetti, miei);
  }
  return { blocco_id: bloccoId, attivo: req.attivo };
}

function logSend_(req, me) {
  const s = req.salita || {};
  const id = validaId_(s.id, 'salita');
  const bloccoId = validaId_(s.blocco_id, 'blocco');
  const data = validaData_(s.data);
  const grado = s.grado_proposto ? String(s.grado_proposto) : '';
  if (grado && GRADI.indexOf(grado) < 0) throw errore_('NON_VALIDO', 'Grado proposto non valido.');
  const nota = testo_(s.nota, 300, 'nota', false);
  const tentativi = validaTentativi_(s.tentativi);

  const salite = tabella_('salite');
  const esistente = salite.righe.find(function (r) { return r.id === id; });
  if (esistente && esistente.utente_id !== me.id) throw errore_('NON_VALIDO', 'ID salita già in uso.');
  if (!esistente) {
    bloccoVivo_(bloccoId);
    salite.aggiungi({
      id: id, utente_id: me.id, blocco_id: bloccoId, data: data,
      // Con i tentativi è una ripetizione: il flash vale solo la prima volta
      flash: s.flash === true && !tentativi, grado_proposto: grado, nota: nota, tentativi: tentativi || '',
    });
  }
  // Segnare una salita toglie il blocco dai progetti attivi (anche se la richiesta è ritentata).
  const progetti = tabella_('progetti');
  eliminaTutte_(progetti, progetti.righe.filter(function (p) { return p.utente_id === me.id && p.blocco_id === bloccoId; }));
  return { id: id };
}

/** Tentativi di una ripetizione: vuoto (prima salita) oppure un intero da 1 a 5 ("5 o più"). */
function validaTentativi_(v) {
  if (v === undefined || v === null || v === '') return 0;
  const n = Number(v);
  if (!(n >= 1 && n <= MAX_TENTATIVI_SALITA && Math.floor(n) === n)) {
    throw errore_('NON_VALIDO', 'Tentativi non validi (da 1 a ' + MAX_TENTATIVI_SALITA + ').');
  }
  return n;
}

function deleteSend_(req, me) {
  const id = validaId_(req.id, 'salita');
  const salite = tabella_('salite');
  const rec = salite.righe.find(function (r) { return r.id === id; });
  if (!rec) return { id: id };
  if (rec.utente_id !== me.id && !me.admin) throw errore_('NON_AUTORIZZATO', 'Puoi cancellare solo le tue salite.');
  salite.elimina(rec);
  return { id: id };
}

/** Sostituisce l'intera mappatura delle prese (solo admin). Lista vuota = azzera mappatura. */
function saveHolds_(req, me) {
  richiediAdmin_(me);
  const lista = req.prese;
  if (!Array.isArray(lista) || lista.length > 1000) throw errore_('NON_VALIDO', 'Elenco prese non valido.');
  const viste = {};
  const prese = lista.map(function (p) {
    const id = validaId_(p && p.id, 'presa');
    if (viste[id]) throw errore_('NON_VALIDO', 'Presa duplicata.');
    viste[id] = true;
    if (typeof p.x !== 'number' || typeof p.y !== 'number' || !isFinite(p.x) || !isFinite(p.y) ||
        p.x < 0 || p.x > 100 || p.y < 0 || p.y > 100) {
      throw errore_('NON_VALIDO', 'Coordinate della presa non valide.');
    }
    return { id: id, x: Math.round(p.x * 100) / 100, y: Math.round(p.y * 100) / 100 };
  });
  tabella_('prese').sostituisci(prese);
  return { n: prese.length };
}

/* ==========================================================================
 * Validazione e permessi
 * ======================================================================== */

function validaBlocco_(b) {
  if (!b || typeof b !== 'object') throw errore_('NON_VALIDO', 'Dati del blocco mancanti.');
  const id = validaId_(b.id, 'blocco');
  // Nome e grado si possono lasciare vuoti (si decidono dopo): '' = senza nome / grado da definire
  const nome = testo_(b.nome, 60, 'nome', false);
  const grado = String(b.grado || '').trim();
  if (grado && GRADI.indexOf(grado) < 0) throw errore_('NON_VALIDO', 'Grado non valido.');
  const note = testo_(b.note, 500, 'note', false);
  if (!Array.isArray(b.prese) || !b.prese.length) throw errore_('NON_VALIDO', 'Seleziona le prese del blocco.');
  if (b.prese.length > 100) throw errore_('NON_VALIDO', 'Troppe prese.');

  const mappate = {};
  tabella_('prese').righe.forEach(function (p) { mappate[p.id] = true; });
  const viste = {};
  const conta = { partenza: 0, mano: 0, top: 0 };
  const prese = b.prese.map(function (p) {
    const pid = p && p.id;
    const tipo = p && p.tipo;
    if (typeof pid !== 'string' || !mappate[pid]) {
      throw errore_('NON_VALIDO', 'Il blocco usa una presa che non è (più) mappata.');
    }
    if (viste[pid]) throw errore_('NON_VALIDO', 'Presa ripetuta nel blocco.');
    if (TIPI_PRESA.indexOf(tipo) < 0) throw errore_('NON_VALIDO', 'Tipo di presa non valido.');
    viste[pid] = true;
    conta[tipo]++;
    return { id: pid, tipo: tipo };
  });
  if (conta.partenza < 1 || conta.partenza > MAX_PARTENZE) throw errore_('NON_VALIDO', 'Servono 1 o 2 prese di partenza.');
  if (conta.top < 1 || conta.top > MAX_TOP) throw errore_('NON_VALIDO', 'Servono 1 o 2 prese di top.');
  // Progetto in via di apertura: scelto dal tracciatore, e comunque finché mancano nome o grado
  const inApertura = b.in_apertura === true || !nome || !grado;
  return { id: id, nome: nome, grado: grado, note: note, prese: prese, in_apertura: inApertura };
}

function validaId_(id, cosa) {
  if (typeof id !== 'string' || !RE_ID.test(id)) throw errore_('NON_VALIDO', 'ID ' + cosa + ' non valido.');
  return id;
}

function validaData_(v) {
  const s = String(v || '');
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) throw errore_('NON_VALIDO', 'Data non valida.');
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  if (d.getUTCMonth() !== Number(m[2]) - 1 || d.getUTCDate() !== Number(m[3]) || Number(m[1]) < 2000) {
    throw errore_('NON_VALIDO', 'Data non valida.');
  }
  if (d.getTime() > Date.now() + 2 * 864e5) throw errore_('NON_VALIDO', 'La data è nel futuro.');
  return s;
}

function testo_(v, max, campo, obbligatorio) {
  const s = (v === null || v === undefined) ? '' : String(v).trim();
  if (obbligatorio && !s) throw errore_('NON_VALIDO', 'Il campo "' + campo + '" è obbligatorio.');
  if (s.length > max) throw errore_('NON_VALIDO', 'Il campo "' + campo + '" è troppo lungo (max ' + max + ' caratteri).');
  return s;
}

function bloccoVivo_(id) {
  const b = tabella_('blocchi').righe.find(function (r) { return r.id === id; });
  if (!b || b.eliminato) throw errore_('NON_TROVATO', 'Il blocco non esiste più.');
  return b;
}

function richiediModifica_(b, me) {
  if (me.admin) return;
  if (b.benchmark) throw errore_('NON_AUTORIZZATO', 'I benchmark può modificarli o cancellarli solo l\'admin.');
  if (b.tracciatore_id !== me.id) throw errore_('NON_AUTORIZZATO', 'Puoi modificare solo i blocchi tracciati da te.');
}

function richiediAdmin_(me) {
  if (!me.admin) throw errore_('NON_AUTORIZZATO', 'Operazione riservata all\'admin.');
}

/* ==========================================================================
 * Utenti: dall'app (solo admin) e dal menu dello Sheet
 * ======================================================================== */

/** Nuovo utente dall'app. Non è mai admin: admin si diventa solo dallo Sheet (colonna admin). */
function createUser_(req, me) {
  richiediAdmin_(me);
  const u = aggiungiUtente_(req.nome, req.pin, false);
  return { utente: pubblico_(u) };
}

/** Nuovo PIN dall'app. L'utente viene scollegato dagli altri telefoni (l'admin che cambia il suo resta dentro). */
function setPin_(req, me) {
  richiediAdmin_(me);
  const id = String(req.utente_id || '');
  const u = tabella_('utenti').righe.find(function (r) { return r.id === id; });
  if (!id || !u) throw errore_('NON_VALIDO', 'Utente non trovato: forse è stato tolto dallo Sheet.');
  impostaPin_(u, req.pin, u.id === me.id ? sha256Hex_(req.token) : null);
  return { utente: pubblico_(u) };
}

function validaNome_(nome) {
  nome = String(nome === null || nome === undefined ? '' : nome).trim().replace(/\s+/g, ' ');
  if (!nome || nome.length > 30) throw errore_('NON_VALIDO', 'Nome non valido (da 1 a 30 caratteri).');
  return nome;
}

function validaPin_(pin) {
  pin = String(pin === null || pin === undefined ? '' : pin).trim();
  if (!/^\d{4,6}$/.test(pin)) throw errore_('NON_VALIDO', 'Il PIN deve avere da 4 a 6 cifre.');
  return pin;
}

/** Da chiamare dentro conLock_. */
function aggiungiUtente_(nome, pin, admin) {
  nome = validaNome_(nome);
  pin = validaPin_(pin);
  const utenti = tabella_('utenti');
  if (utenti.righe.some(function (u) { return u.nome.toLowerCase() === nome.toLowerCase(); })) {
    throw errore_('NON_VALIDO', 'Esiste già un utente "' + nome + '".');
  }
  const salt = casuale_();
  return utenti.aggiungi({
    id: nuovoId_('u'), nome: nome, pin_hash: hashPin_(pin, salt), salt: salt,
    admin: admin === true, creato_il: adesso_(),
  });
}

/**
 * Da chiamare dentro conLock_. Salva il nuovo PIN (con un salt nuovo) e chiude le sessioni
 * dell'utente, tranne quella con hash `tokenDaTenere` (chi cambia il proprio PIN resta dentro).
 */
function impostaPin_(u, pin, tokenDaTenere) {
  pin = validaPin_(pin);
  const salt = casuale_();
  tabella_('utenti').aggiorna(u, { salt: salt, pin_hash: hashPin_(pin, salt) });
  const sessioni = tabella_('sessioni');
  const sue = sessioni.righe.filter(function (s) { return s.utente_id === u.id && s.token !== tokenDaTenere; });
  const cache = CacheService.getScriptCache();
  sue.forEach(function (s) { cache.remove('sess_' + s.token); });
  eliminaTutte_(sessioni, sue);
  cache.remove('tentativi_' + u.nome.toLowerCase());
}

/* ==========================================================================
 * Accesso allo Sheet
 * ======================================================================== */

// Lo script deve essere collegato allo Sheet (Estensioni → Apps Script): con @OnlyCurrentDoc
// può usare solo quello, quindi non c'è un ID di riserva da aprire con openById.
function spreadsheet_() {
  let ss = null;
  try {
    ss = SpreadsheetApp.getActiveSpreadsheet();
  } catch (e) {
    ss = null;
  }
  if (!ss) {
    throw new Error('Lo script non è collegato allo Sheet: crealo da Estensioni → Apps Script dentro lo Sheet.');
  }
  return ss;
}

function tabella_(nome) {
  if (!_tabelle[nome]) _tabelle[nome] = new Tabella(nome);
  return _tabelle[nome];
}

/**
 * Una scheda letta in memoria. Le colonne si trovano per nome d'intestazione,
 * così l'ordine delle colonne nello Sheet non è vincolante.
 */
class Tabella {
  constructor(nome) {
    const schema = SCHEMI[nome];
    const sh = spreadsheet_().getSheetByName(nome);
    if (!sh) throw errore_('CONFIGURAZIONE', 'Manca la scheda "' + nome + '": esegui setup() dall\'editor Apps Script.');
    this.nome = nome;
    this.schema = schema;
    this.sh = sh;

    const ultima = sh.getLastRow();
    const nCol = Math.max(sh.getLastColumn(), schema.colonne.length);
    const valori = ultima > 0 ? sh.getRange(1, 1, ultima, nCol).getValues() : [];
    const intestazioni = valori.length ? valori[0].map(function (v) { return String(v).trim(); }) : [];
    this.pos = {};
    for (let i = 0; i < intestazioni.length; i++) {
      if (intestazioni[i] && !(intestazioni[i] in this.pos)) this.pos[intestazioni[i]] = i;
    }
    let larghezza = 0;
    schema.colonne.forEach(function (c) {
      if (!(c in this.pos)) {
        throw errore_('CONFIGURAZIONE', 'Nella scheda "' + nome + '" manca la colonna "' + c + '": esegui setup().');
      }
      larghezza = Math.max(larghezza, this.pos[c] + 1);
    }, this);
    this.larghezza = larghezza;

    this.righe = [];
    for (let r = 1; r < valori.length; r++) {
      const grezza = valori[r];
      if (grezza.every(function (v) { return v === '' || v === null; })) continue;
      const rec = { _riga: r + 1, _grezza: grezza };
      schema.colonne.forEach(function (c) { rec[c] = normalizza_(grezza[this.pos[c]], schema.tipi[c]); }, this);
      this.righe.push(rec);
    }
    this.ultimaRiga = Math.max(ultima, 1);
  }

  valoriRiga_(rec) {
    const riga = [];
    for (let i = 0; i < this.larghezza; i++) {
      const v = rec._grezza ? rec._grezza[i] : '';
      riga.push(v === null || v === undefined ? '' : v);
    }
    this.schema.colonne.forEach(function (c) { riga[this.pos[c]] = serializza_(rec[c]); }, this);
    return riga;
  }

  scrivi_(riga, valori) {
    const serve = riga + valori.length - 1;
    const max = this.sh.getMaxRows();
    if (serve > max) this.sh.insertRowsAfter(max, serve - max + 100);
    // Formato "testo semplice": lo Sheet non trasforma gradi, date e ID in numeri o date.
    this.sh.getRange(riga, 1, valori.length, this.larghezza).setNumberFormat('@').setValues(valori);
  }

  aggiungi(rec) {
    rec._riga = this.ultimaRiga + 1;
    this.scrivi_(rec._riga, [this.valoriRiga_(rec)]);
    this.ultimaRiga = rec._riga;
    this.righe.push(rec);
    return rec;
  }

  aggiorna(rec, campi) {
    Object.assign(rec, campi);
    this.scrivi_(rec._riga, [this.valoriRiga_(rec)]);
    return rec;
  }

  elimina(rec) {
    const i = this.righe.indexOf(rec);
    if (i < 0) return;
    if (this.sh.getMaxRows() - this.sh.getFrozenRows() <= 1) {
      // Lo Sheet non permette di eliminare l'ultima riga non bloccata: la svuotiamo.
      this.sh.getRange(rec._riga, 1, 1, this.larghezza).clearContent();
    } else {
      this.sh.deleteRow(rec._riga);
      this.righe.forEach(function (r) { if (r._riga > rec._riga) r._riga--; });
    }
    this.righe.splice(i, 1);
    this.ultimaRiga = this.righe.reduce(function (m, r) { return Math.max(m, r._riga); }, 1);
  }

  sostituisci(recs) {
    if (this.ultimaRiga > 1) this.sh.getRange(2, 1, this.ultimaRiga - 1, this.larghezza).clearContent();
    this.righe = [];
    this.ultimaRiga = 1;
    if (!recs.length) return;
    this.scrivi_(2, recs.map(function (r) { return this.valoriRiga_(r); }, this));
    recs.forEach(function (r, i) { r._riga = i + 2; this.righe.push(r); }, this);
    this.ultimaRiga = recs.length + 1;
  }
}

function eliminaTutte_(tabella, recs) {
  recs.slice().sort(function (a, b) { return b._riga - a._riga; }).forEach(function (r) { tabella.elimina(r); });
}

/** Valore letto dallo Sheet → valore JS coerente (lo Sheet può aver convertito numeri, booleani, date). */
function normalizza_(v, tipo) {
  if (tipo === 'bool') return v === true || /^(true|vero|s[iì]|1|x|yes)$/i.test(String(v).trim());
  if (tipo === 'num') {
    if (typeof v === 'number') return v;
    const n = parseFloat(String(v).replace(',', '.'));
    return isFinite(n) ? n : 0;
  }
  if (Object.prototype.toString.call(v) === '[object Date]') {
    if (isNaN(v.getTime())) return '';
    return tipo === 'data' ? Utilities.formatDate(v, Session.getScriptTimeZone(), 'yyyy-MM-dd') : v.toISOString();
  }
  if (v === null || v === undefined) return '';
  return String(v).trim();
}

/** Valore JS → testo da scrivere nello Sheet. */
function serializza_(v) {
  if (v === true) return 'TRUE';
  if (v === false) return 'FALSE';
  if (v === null || v === undefined) return '';
  let s = String(v);
  // Un testo che inizia con = + - @ verrebbe interpretato come formula: lo spazio lo neutralizza
  // (viene tolto in lettura).
  if (/^[=+\-@]/.test(s)) s = ' ' + s;
  return s;
}

/* ==========================================================================
 * Utilità
 * ======================================================================== */

function conLock_(fn) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) throw errore_('OCCUPATO', 'Server occupato: riprovo tra poco.');
  try {
    _tabelle = {}; // dentro il lock si rilegge tutto, così si lavora su dati aggiornati
    return fn();
  } finally {
    SpreadsheetApp.flush();
    lock.releaseLock();
  }
}

function errore_(codice, messaggio) {
  const e = new Error(messaggio);
  e.codice = codice;
  e.app = true;
  return e;
}

function rispostaErrore_(err) {
  if (err && err.app) return { ok: false, codice: err.codice, errore: err.message };
  console.error(err && err.stack ? err.stack : err);
  return { ok: false, codice: 'ERRORE_SERVER', errore: 'Errore del server: ' + (err && err.message ? err.message : err) };
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function adesso_() {
  return new Date().toISOString();
}

function casuale_() {
  return Utilities.getUuid().replace(/-/g, '');
}

function nuovoId_(prefisso) {
  return prefisso + casuale_().slice(0, 12);
}

/* ==========================================================================
 * Amministrazione: da lanciare dall'editor o dal menu "🐱 Cat Climbing" dello Sheet
 * ======================================================================== */

/**
 * Crea le schede con le intestazioni (non tocca quelle che hanno già dati)
 * ed elimina "Foglio1" se è vuoto. Si può rilanciare senza rischi.
 */
function setup() {
  const ss = spreadsheet_();
  const fatto = [];
  Object.keys(SCHEMI).forEach(function (nome) {
    const colonne = SCHEMI[nome].colonne;
    let sh = ss.getSheetByName(nome);
    if (!sh) {
      sh = ss.insertSheet(nome);
      fatto.push('creata "' + nome + '"');
    }
    if (sh.getLastRow() === 0) {
      sh.getRange(1, 1, sh.getMaxRows(), colonne.length).setNumberFormat('@');
      sh.getRange(1, 1, 1, colonne.length).setValues([colonne]).setFontWeight('bold');
      sh.setFrozenRows(1);
      fatto.push('intestazioni in "' + nome + '"');
    } else {
      const presenti = sh.getRange(1, 1, 1, Math.max(sh.getLastColumn(), 1)).getValues()[0].map(String);
      const mancanti = colonne.filter(function (c) { return presenti.indexOf(c) < 0; });
      if (mancanti.length) {
        // Colonne nuove (aggiornamenti dell'app): si aggiungono in fondo, i dati esistenti restano dove sono
        const da = sh.getLastColumn() + 1;
        sh.getRange(1, da, 1, mancanti.length).setValues([mancanti]).setFontWeight('bold');
        sh.getRange(1, da, sh.getMaxRows(), mancanti.length).setNumberFormat('@');
        fatto.push('aggiunte in "' + nome + '" le colonne ' + mancanti.join(', '));
      }
    }
  });
  ['Foglio1', 'Foglio 1', 'Sheet1'].forEach(function (nome) {
    const sh = ss.getSheetByName(nome);
    if (sh && sh.getLastRow() === 0 && sh.getLastColumn() === 0 && ss.getSheets().length > 1) {
      ss.deleteSheet(sh);
      fatto.push('eliminata "' + nome + '"');
    }
  });
  const msg = fatto.length ? fatto.join('\n') : 'Tutto già pronto: nessuna modifica.';
  console.log(msg);
  return msg;
}

/**
 * Crea un utente. Esempio dall'editor: creaUtente('Marco', '1234', false)
 * (più comodo: menu "🐱 Cat Climbing" → "Crea utente…" nello Sheet).
 */
function creaUtente(nome, pin, admin) {
  return conLock_(function () {
    const u = aggiungiUtente_(nome, pin, admin === true);
    console.log('Utente creato: ' + u.nome + (u.admin ? ' (admin)' : ''));
    return u.id;
  });
}

/** Cambia il PIN di un utente e lo scollega da tutti i telefoni. */
function cambiaPin(nome, pin) {
  nome = String(nome || '').trim();
  return conLock_(function () {
    const u = tabella_('utenti').righe.find(function (r) { return r.nome.toLowerCase() === nome.toLowerCase(); });
    if (!u) throw errore_('NON_VALIDO', 'Utente "' + nome + '" non trovato.');
    impostaPin_(u, pin, null);
    return u.id;
  });
}

/** Aggiunge il menu "🐱 Cat Climbing" quando si apre lo Sheet. */
function onOpen() {
  SpreadsheetApp.getUi().createMenu('🐱 Cat Climbing')
    .addItem('Crea utente…', 'menuCreaUtente')
    .addItem('Cambia PIN di un utente…', 'menuCambiaPin')
    .addSeparator()
    .addItem('Prepara le schede (setup)', 'menuSetup')
    .addToUi();
}

function menuCreaUtente() {
  const ui = SpreadsheetApp.getUi();
  const r1 = ui.prompt('Nuovo utente', 'Nome (quello che userà per accedere):', ui.ButtonSet.OK_CANCEL);
  if (r1.getSelectedButton() !== ui.Button.OK) return;
  const r2 = ui.prompt('Nuovo utente', 'PIN di 4-6 cifre:', ui.ButtonSet.OK_CANCEL);
  if (r2.getSelectedButton() !== ui.Button.OK) return;
  const r3 = ui.alert('Nuovo utente',
    'È un admin? (può mappare le prese, gestire i benchmark e modificare i blocchi di tutti)', ui.ButtonSet.YES_NO);
  try {
    creaUtente(r1.getResponseText(), r2.getResponseText(), r3 === ui.Button.YES);
    ui.alert('Utente "' + r1.getResponseText().trim() + '" creato.');
  } catch (e) {
    ui.alert('Errore: ' + e.message);
  }
}

function menuCambiaPin() {
  const ui = SpreadsheetApp.getUi();
  const r1 = ui.prompt('Cambia PIN', 'Nome utente:', ui.ButtonSet.OK_CANCEL);
  if (r1.getSelectedButton() !== ui.Button.OK) return;
  const r2 = ui.prompt('Cambia PIN', 'Nuovo PIN di 4-6 cifre:', ui.ButtonSet.OK_CANCEL);
  if (r2.getSelectedButton() !== ui.Button.OK) return;
  try {
    cambiaPin(r1.getResponseText(), r2.getResponseText());
    ui.alert('PIN cambiato. L\'utente dovrà accedere di nuovo su tutti i suoi dispositivi.');
  } catch (e) {
    ui.alert('Errore: ' + e.message);
  }
}

function menuSetup() {
  SpreadsheetApp.getUi().alert(setup());
}
