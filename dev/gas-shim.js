/**
 * Finto ambiente Google Apps Script (SpreadsheetApp, LockService, CacheService,
 * ContentService, Utilities, Session) per eseguire il VERO apps-script/Code.gs in locale:
 *  - nei test Node (test/backend.test.js)
 *  - nel browser in modalità demo (?mock), tramite dev/mock-backend.js
 *
 * Imita anche alcuni comportamenti dello Sheet che causano bug reali:
 * conversione automatica di numeri/booleani/date nelle celle non in formato testo,
 * formule per i testi che iniziano con "=", limite di righe del foglio.
 */

/* ---------- SHA-256 sincrono (Utilities.computeDigest è sincrono, crypto.subtle no) ---------- */

const K = new Uint32Array(64);
const H0 = new Uint32Array(8);
(() => {
  const primi = [];
  for (let n = 2; primi.length < 64; n++) if (primi.every((p) => n % p)) primi.push(n);
  const frazione = (x) => ((x - Math.floor(x)) * 0x100000000) >>> 0;
  primi.forEach((p, i) => {
    K[i] = frazione(Math.cbrt(p));
    if (i < 8) H0[i] = frazione(Math.sqrt(p));
  });
})();
const ror = (x, n) => (x >>> n) | (x << (32 - n));

export function sha256(dati) {
  const l = dati.length;
  const buf = new Uint8Array(((l + 9 + 63) >> 6) * 64);
  buf.set(dati);
  buf[l] = 0x80;
  const dv = new DataView(buf.buffer);
  dv.setUint32(buf.length - 4, (l * 8) >>> 0);
  dv.setUint32(buf.length - 8, Math.floor((l * 8) / 0x100000000));
  const H = H0.slice();
  const W = new Uint32Array(64);
  for (let blocco = 0; blocco < buf.length; blocco += 64) {
    for (let i = 0; i < 16; i++) W[i] = dv.getUint32(blocco + i * 4);
    for (let i = 16; i < 64; i++) {
      const w15 = W[i - 15];
      const w2 = W[i - 2];
      const s0 = ror(w15, 7) ^ ror(w15, 18) ^ (w15 >>> 3);
      const s1 = ror(w2, 17) ^ ror(w2, 19) ^ (w2 >>> 10);
      W[i] = (W[i - 16] + s0 + W[i - 7] + s1) >>> 0;
    }
    let [a, b, c, d, e, f, g, h] = H;
    for (let i = 0; i < 64; i++) {
      const S1 = ror(e, 6) ^ ror(e, 11) ^ ror(e, 25);
      const ch = (e & f) ^ (~e & g);
      const t1 = (h + S1 + ch + K[i] + W[i]) >>> 0;
      const S0 = ror(a, 2) ^ ror(a, 13) ^ ror(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const t2 = (S0 + maj) >>> 0;
      h = g; g = f; f = e; e = (d + t1) >>> 0;
      d = c; c = b; b = a; a = (t1 + t2) >>> 0;
    }
    H[0] += a; H[1] += b; H[2] += c; H[3] += d;
    H[4] += e; H[5] += f; H[6] += g; H[7] += h;
  }
  const out = new Uint8Array(32);
  const dvo = new DataView(out.buffer);
  H.forEach((v, i) => dvo.setUint32(i * 4, v));
  return out;
}

function uuid() {
  if (globalThis.crypto && globalThis.crypto.randomUUID) return globalThis.crypto.randomUUID();
  const b = globalThis.crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

function formatDate(data, fuso, formato) {
  const p = {};
  new Intl.DateTimeFormat('en-GB', {
    timeZone: fuso, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
  }).formatToParts(data).forEach((x) => { p[x.type] = x.value; });
  const mappa = { yyyy: p.year, MM: p.month, dd: p.day, HH: p.hour, mm: p.minute, ss: p.second };
  return formato.replace(/'([^']*)'|yyyy|MM|dd|HH|mm|ss/g, (m, letterale) => (letterale !== undefined ? letterale : mappa[m]));
}

/* ---------- Ambiente ---------- */

/**
 * @param {object} [opz]
 * @param {object} [opz.stato]  stato salvato con esporta() (per la persistenza in localStorage)
 * @param {string} [opz.fusoOrario]
 */
export function creaAmbienteGas({ stato = null, fusoOrario = 'Europe/Rome' } = {}) {
  const formuleScritte = [];
  const erroriLog = [];

  const vuota = (v) => v === '' || v === null || v === undefined;

  function converti(v, formato) {
    if (v === null || v === undefined) return '';
    if (typeof v === 'string') {
      if (v.startsWith('=')) {
        formuleScritte.push(v);
        return { formula: v };
      }
      if (formato === '@') return v;
      // Conversioni automatiche dello Sheet sulle celle in formato "Automatico"
      if (/^-?\d+(\.\d+)?$/.test(v)) return Number(v);
      if (/^(true|false)$/i.test(v)) return v.toLowerCase() === 'true';
      if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return new Date(`${v}T12:00:00Z`);
      return v;
    }
    if (typeof v === 'number' || typeof v === 'boolean' || v instanceof Date) return v;
    return String(v);
  }

  class Intervallo {
    constructor(foglio, r, c, nr, nc) {
      if (r < 1 || c < 1 || nr < 1 || nc < 1 || r + nr - 1 > foglio.maxRighe || c + nc - 1 > foglio.maxColonne) {
        throw new Error('Le coordinate dell\'intervallo sono al di fuori delle dimensioni del foglio.');
      }
      Object.assign(this, { foglio, r, c, nr, nc });
    }
    getValues() {
      const out = [];
      for (let i = 0; i < this.nr; i++) {
        const riga = [];
        for (let j = 0; j < this.nc; j++) {
          const v = (this.foglio.celle[this.r - 1 + i] || [])[this.c - 1 + j];
          if (v && typeof v === 'object' && 'formula' in v) riga.push('#FORMULA');
          else if (v instanceof Date) riga.push(new Date(v.getTime()));
          else riga.push(vuota(v) ? '' : v);
        }
        out.push(riga);
      }
      return out;
    }
    setValues(valori) {
      if (!Array.isArray(valori) || valori.length !== this.nr || valori.some((r) => !Array.isArray(r) || r.length !== this.nc)) {
        throw new Error(`Le dimensioni dei dati (${valori.length}x${valori[0] && valori[0].length}) non corrispondono all'intervallo (${this.nr}x${this.nc}).`);
      }
      for (let i = 0; i < this.nr; i++) {
        const ri = this.r - 1 + i;
        this.foglio.celle[ri] = this.foglio.celle[ri] || [];
        for (let j = 0; j < this.nc; j++) {
          const cj = this.c - 1 + j;
          const formato = (this.foglio.formati[ri] || [])[cj];
          this.foglio.celle[ri][cj] = converti(valori[i][j], formato);
        }
      }
      return this;
    }
    setNumberFormat(formato) {
      for (let i = 0; i < this.nr; i++) {
        const ri = this.r - 1 + i;
        this.foglio.formati[ri] = this.foglio.formati[ri] || [];
        for (let j = 0; j < this.nc; j++) this.foglio.formati[ri][this.c - 1 + j] = formato;
      }
      return this;
    }
    clearContent() {
      for (let i = 0; i < this.nr; i++) {
        const riga = this.foglio.celle[this.r - 1 + i];
        if (riga) for (let j = 0; j < this.nc; j++) riga[this.c - 1 + j] = '';
      }
      return this;
    }
    setFontWeight() { return this; }
  }

  class Foglio {
    constructor(nome) {
      this.nome = nome;
      this.celle = [];
      this.formati = [];
      this.congelate = 0;
      this.maxRighe = 1000;
      this.maxColonne = 26;
    }
    getName() { return this.nome; }
    getLastRow() {
      for (let i = this.celle.length - 1; i >= 0; i--) {
        if ((this.celle[i] || []).some((v) => !vuota(v))) return i + 1;
      }
      return 0;
    }
    getLastColumn() {
      let max = 0;
      this.celle.forEach((riga) => (riga || []).forEach((v, j) => { if (!vuota(v)) max = Math.max(max, j + 1); }));
      return max;
    }
    getMaxRows() { return this.maxRighe; }
    getFrozenRows() { return this.congelate; }
    setFrozenRows(n) { this.congelate = n; return this; }
    getRange(r, c, nr = 1, nc = 1) { return new Intervallo(this, r, c, nr, nc); }
    getDataRange() { return new Intervallo(this, 1, 1, Math.max(this.getLastRow(), 1), Math.max(this.getLastColumn(), 1)); }
    insertRowsAfter(dopo, n) {
      this.celle.splice(dopo, 0, ...Array.from({ length: n }, () => []));
      this.formati.splice(dopo, 0, ...Array.from({ length: n }, () => []));
      this.maxRighe += n;
      return this;
    }
    deleteRow(r) {
      if (this.maxRighe - this.congelate <= 1) {
        throw new Error('Non è possibile eliminare tutte le righe non bloccate.');
      }
      if (r < 1 || r > this.maxRighe) throw new Error('Riga fuori dai limiti.');
      this.celle.splice(r - 1, 1);
      this.formati.splice(r - 1, 1);
      this.maxRighe -= 1;
      return this;
    }
  }

  class Spreadsheet {
    constructor() { this.fogli = []; }
    getId() { return 'finto-spreadsheet'; }
    getSheetByName(nome) { return this.fogli.find((f) => f.nome === nome) || null; }
    getSheets() { return this.fogli.slice(); }
    insertSheet(nome) {
      if (this.getSheetByName(nome)) throw new Error(`Esiste già un foglio "${nome}".`);
      const f = new Foglio(nome);
      this.fogli.push(f);
      return f;
    }
    deleteSheet(foglio) { this.fogli = this.fogli.filter((f) => f !== foglio); }
  }

  const ss = new Spreadsheet();
  if (stato && Array.isArray(stato.fogli)) {
    for (const s of stato.fogli) {
      const f = new Foglio(s.nome);
      f.celle = s.celle.map((r) => (r || []).map((v) => (v && typeof v === 'object' && '__data' in v ? new Date(v.__data) : v)));
      f.formati = s.formati || [];
      f.congelate = s.congelate || 0;
      f.maxRighe = s.maxRighe || 1000;
      ss.fogli.push(f);
    }
  } else {
    ss.insertSheet('Foglio1'); // come uno Sheet appena creato
  }

  const cache = new Map();
  const CacheService = {
    getScriptCache: () => ({
      get(k) {
        const v = cache.get(k);
        if (!v) return null;
        if (v.scade < Date.now()) { cache.delete(k); return null; }
        return v.valore;
      },
      put(k, valore, sec = 600) { cache.set(k, { valore: String(valore), scade: Date.now() + sec * 1000 }); },
      putAll(valori, sec = 600) {
        for (const [k, v] of Object.entries(valori)) cache.set(k, { valore: String(v), scade: Date.now() + sec * 1000 });
      },
      remove(k) { cache.delete(k); },
    }),
  };

  const globali = {
    SpreadsheetApp: {
      getActiveSpreadsheet: () => ss,
      openById: () => ss,
      flush: () => {},
      getUi: () => { throw new Error('getUi non disponibile nel finto ambiente'); },
    },
    LockService: {
      getScriptLock: () => ({ tryLock: () => true, waitLock: () => {}, releaseLock: () => {}, hasLock: () => true }),
    },
    CacheService,
    ContentService: {
      MimeType: { JSON: 'application/json', TEXT: 'text/plain' },
      createTextOutput: (contenuto) => ({
        contenuto,
        tipo: 'text/plain',
        setMimeType(t) { this.tipo = t; return this; },
        getContent() { return this.contenuto; },
        getMimeType() { return this.tipo; },
      }),
    },
    Utilities: {
      DigestAlgorithm: { SHA_256: 'SHA_256' },
      Charset: { UTF_8: 'UTF_8' },
      getUuid: uuid,
      computeDigest: (_alg, testo) => Array.from(sha256(new TextEncoder().encode(String(testo))), (b) => (b > 127 ? b - 256 : b)),
      formatDate,
    },
    Session: { getScriptTimeZone: () => fusoOrario },
    console: { log: () => {}, warn: () => {}, error: (...a) => erroriLog.push(a.join(' ')) },
  };

  function esporta() {
    return {
      fogli: ss.fogli.map((f) => ({
        nome: f.nome,
        celle: f.celle.map((r) => (r || []).map((v) => (v instanceof Date ? { __data: v.toISOString() } : v))),
        formati: f.formati,
        congelate: f.congelate,
        maxRighe: f.maxRighe,
      })),
    };
  }

  return { globali, ss, esporta, formuleScritte, erroriLog, svuotaCache: () => cache.clear(), nuovo: !stato };
}

const ESPORTATE = ['doPost', 'doGet', 'setup', 'creaUtente', 'cambiaPin', 'hashPin_', 'GRADI', 'SCHEMI', 'calcolaLivelli_', 'MODELLO'];

/** Esegue il codice di Code.gs con i globali finti e restituisce le funzioni principali. */
export function caricaCodice(codice, globali) {
  const nomi = Object.keys(globali);
  const ritorno = ESPORTATE.map((n) => `${JSON.stringify(n)}: typeof ${n} === 'undefined' ? undefined : ${n}`).join(',');
  // eslint-disable-next-line no-new-func
  const fn = new Function(...nomi, `${codice}\n;return {${ritorno}};`);
  return fn(...nomi.map((n) => globali[n]));
}

/** Chiama doPost come farebbe la Web App e restituisce il JSON della risposta. */
export function chiamaDoPost(gas, corpo) {
  const out = gas.doPost({ postData: { contents: JSON.stringify(corpo), type: 'text/plain' } });
  return JSON.parse(out.getContent());
}
