// Test del VERO apps-script/Code.gs eseguito sul finto ambiente Apps Script (dev/gas-shim.js).
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { creaAmbienteGas, caricaCodice, chiamaDoPost, sha256 } from '../dev/gas-shim.js';
import { GRADI } from '../js/logica.js';

const CODICE = readFileSync(new URL('../apps-script/Code.gs', import.meta.url), 'utf8');

function nuovoBackend() {
  const amb = creaAmbienteGas();
  const gas = caricaCodice(CODICE, amb.globali);
  gas.setup();
  gas.creaUtente('Francesco', '1234', true);
  gas.creaUtente('Marco', '5678', false);
  gas.creaUtente('Giulia', '000000', false);
  const post = (corpo) => chiamaDoPost(gas, corpo);
  const login = (nome, pin) => {
    const r = post({ action: 'login', nome, pin });
    assert.equal(r.ok, true, r.errore);
    return r.token;
  };
  const tok = { admin: login('Francesco', '1234'), marco: login('Marco', '5678'), giulia: login('Giulia', '000000') };
  const ok = (corpo) => {
    const r = post(corpo);
    assert.equal(r.ok, true, `${corpo.action}: ${r.errore}`);
    return r;
  };
  const ko = (corpo, codice) => {
    const r = post(corpo);
    assert.equal(r.ok, false, `${corpo.action} doveva fallire`);
    if (codice) assert.equal(r.codice, codice, r.errore);
    return r;
  };
  const tutto = (token) => ok({ action: 'getAll', token }).dati;
  const foglio = (nome) => amb.ss.getSheetByName(nome);
  return { amb, gas, post, ok, ko, tok, tutto, foglio };
}

const PRESE = Array.from({ length: 12 }, (_, i) => ({ id: `pr${String(i).padStart(3, '0')}`, x: 10 + i * 5, y: 90 - i * 6 }));

function conPrese() {
  const b = nuovoBackend();
  b.ok({ action: 'saveHolds', token: b.tok.admin, prese: PRESE });
  return b;
}

const blocco = (id, extra = {}) => ({
  id, nome: 'Il gatto', grado: '6A', note: '',
  prese: [{ id: 'pr000', tipo: 'partenza' }, { id: 'pr003', tipo: 'mano' }, { id: 'pr005', tipo: 'mano' }, { id: 'pr009', tipo: 'top' }],
  ...extra,
});

describe('ambiente di test', () => {
  test('lo SHA-256 del finto ambiente coincide con quello di Node', () => {
    for (const s of ['', 'abc', 'salt:1234', 'à€😺'.repeat(50), 'x'.repeat(1000)]) {
      const atteso = createHash('sha256').update(s, 'utf8').digest('hex');
      const ottenuto = Buffer.from(sha256(new TextEncoder().encode(s))).toString('hex');
      assert.equal(ottenuto, atteso, `input ${JSON.stringify(s.slice(0, 10))}`);
    }
  });

  test('la scala gradi del backend è identica a quella del frontend', () => {
    const amb = creaAmbienteGas();
    assert.deepEqual([...caricaCodice(CODICE, amb.globali).GRADI], GRADI);
  });
});

describe('setup e utenti', () => {
  test('setup crea le schede con le intestazioni ed elimina Foglio1 vuoto', () => {
    const { foglio, amb } = nuovoBackend();
    assert.equal(foglio('Foglio1'), null);
    const nomi = amb.ss.getSheets().map((f) => f.getName()).sort();
    assert.deepEqual(nomi, ['blocchi', 'prese', 'profili', 'progetti', 'provati', 'salite', 'sedute', 'sessioni', 'test_forza', 'utenti']);
    assert.deepEqual(foglio('salite').getRange(1, 1, 1, 7).getValues()[0],
      ['id', 'utente_id', 'blocco_id', 'data', 'flash', 'grado_proposto', 'nota']);
    assert.equal(foglio('blocchi').getFrozenRows(), 1);
  });

  test('setup rilanciato non tocca le schede con dati', () => {
    const { gas, foglio } = nuovoBackend();
    const prima = foglio('utenti').getLastRow();
    gas.setup();
    assert.equal(foglio('utenti').getLastRow(), prima);
  });

  test('il PIN è salvato come hash con salt, mai in chiaro', () => {
    const { foglio, gas } = nuovoBackend();
    const righe = foglio('utenti').getDataRange().getValues();
    const [id, nome, hash, salt, admin] = righe[1];
    assert.match(id, /^u[0-9a-f]{12}$/);
    assert.equal(nome, 'Francesco');
    assert.match(hash, /^[0-9a-f]{64}$/);
    assert.match(salt, /^[0-9a-f]{32}$/);
    assert.equal(admin, 'TRUE');
    assert.equal(hash, gas.hashPin_('1234', salt));
    assert.ok(!righe.flat().includes('1234'));
    const salti = righe.slice(1).map((r) => r[3]);
    assert.equal(new Set(salti).size, salti.length, 'ogni utente ha il suo salt');
  });

  test('creaUtente rifiuta nomi doppi e PIN non validi', () => {
    const { gas } = nuovoBackend();
    assert.throws(() => gas.creaUtente('marco', '1111'), /Esiste già/);
    assert.throws(() => gas.creaUtente('Luca', '12'), /PIN/);
    assert.throws(() => gas.creaUtente('Luca', '12ab'), /PIN/);
    assert.throws(() => gas.creaUtente('', '1234'), /Nome/);
  });
});

describe('login e sessioni', () => {
  test('login restituisce token, utente e tutti i dati, senza hash', () => {
    const { post } = nuovoBackend();
    const r = post({ action: 'login', nome: '  francesco ', pin: '1234' });
    assert.equal(r.ok, true);
    assert.match(r.token, /^[0-9a-f]{64}$/);
    assert.deepEqual({ nome: r.me.nome, admin: r.me.admin }, { nome: 'Francesco', admin: true });
    assert.equal(r.dati.utenti.length, 3);
    const testo = JSON.stringify(r);
    assert.ok(!/pin_hash|salt/.test(testo), 'nessun hash o salt nella risposta');
  });

  test('PIN sbagliato o utente inesistente danno lo stesso errore', () => {
    const { ko } = nuovoBackend();
    const a = ko({ action: 'login', nome: 'Marco', pin: '0000' }, 'CREDENZIALI');
    const b = ko({ action: 'login', nome: 'Nessuno', pin: '0000' }, 'CREDENZIALI');
    assert.equal(a.errore, b.errore);
  });

  test('dopo 5 PIN sbagliati il login è bloccato anche col PIN giusto', () => {
    const { ko } = nuovoBackend();
    for (let i = 0; i < 5; i++) ko({ action: 'login', nome: 'Marco', pin: '9999' }, 'CREDENZIALI');
    ko({ action: 'login', nome: 'Marco', pin: '5678' }, 'TROPPI_TENTATIVI');
  });

  test('token mancante, inventato o scaduto → TOKEN_NON_VALIDO', () => {
    const { ko, tok, foglio, amb } = nuovoBackend();
    ko({ action: 'getAll' }, 'TOKEN_NON_VALIDO');
    ko({ action: 'getAll', token: 'x'.repeat(64) }, 'TOKEN_NON_VALIDO');
    // Faccio scadere la sessione di Marco direttamente nello Sheet (lì c'è l'hash del token)
    const sh = foglio('sessioni');
    const righe = sh.getDataRange().getValues();
    const r = righe.findIndex((x) => x[0] === createHash('sha256').update(tok.marco).digest('hex'));
    assert.ok(r > 0, 'sessione trovata tramite hash');
    sh.getRange(r + 1, 3).setValues([['2020-01-01T00:00:00.000Z']]);
    amb.svuotaCache();
    ko({ action: 'getAll', token: tok.marco }, 'TOKEN_NON_VALIDO');
  });

  test('nello Sheet le sessioni hanno solo l\'hash del token', () => {
    const { foglio, tok } = nuovoBackend();
    const celle = foglio('sessioni').getDataRange().getValues().flat();
    for (const t of Object.values(tok)) {
      assert.ok(!celle.includes(t), 'token in chiaro nello Sheet');
      assert.ok(celle.includes(createHash('sha256').update(t).digest('hex')));
    }
  });

  test('tetto globale: 20 PIN sbagliati su nomi diversi bloccano tutti i login per 15 minuti', () => {
    const { ko } = nuovoBackend();
    for (let i = 0; i < 20; i++) ko({ action: 'login', nome: `nessuno${i}`, pin: '0000' }, 'CREDENZIALI');
    ko({ action: 'login', nome: 'Giulia', pin: '000000' }, 'TROPPI_TENTATIVI');
  });

  test('logout invalida il token', () => {
    const { ok, ko, tok } = nuovoBackend();
    ok({ action: 'logout', token: tok.giulia });
    ko({ action: 'getAll', token: tok.giulia }, 'TOKEN_NON_VALIDO');
  });

  test('cambiaPin scollega l\'utente e il nuovo PIN funziona', () => {
    const { gas, ko, post, tok } = nuovoBackend();
    gas.cambiaPin('Marco', '4321');
    ko({ action: 'getAll', token: tok.marco }, 'TOKEN_NON_VALIDO');
    ko({ action: 'login', nome: 'Marco', pin: '5678' }, 'CREDENZIALI');
    assert.equal(post({ action: 'login', nome: 'Marco', pin: '4321' }).ok, true);
  });

  test('cambiaPin dal menu rifiuta utenti inesistenti e PIN non validi', () => {
    const { gas } = nuovoBackend();
    assert.throws(() => gas.cambiaPin('Nessuno', '1234'), /non trovato/);
    assert.throws(() => gas.cambiaPin('Marco', '12'), /PIN/);
  });

  test('richieste malformate', () => {
    const { gas, ko, tok } = nuovoBackend();
    const r = JSON.parse(gas.doPost({ postData: { contents: '{non json' } }).getContent());
    assert.equal(r.codice, 'NON_VALIDO');
    ko({ action: 'boh', token: tok.admin }, 'NON_VALIDO');
    assert.equal(JSON.parse(gas.doGet().getContent()).app, 'Cat Climbing');
  });
});

describe('utenti dall\'app (admin)', () => {
  const senzaPin = (foglio, id, nome) => {
    const sh = foglio('utenti');
    sh.getRange(sh.getLastRow() + 1, 1, 1, 6).setValues([[id, nome, '', '', 'FALSE', '2026-12-21T10:00:00.000Z']]);
  };

  test('solo l\'admin crea utenti e cambia PIN', () => {
    const { ko, tok, tutto } = nuovoBackend();
    ko({ action: 'createUser', token: tok.marco, nome: 'Luca', pin: '123456' }, 'NON_AUTORIZZATO');
    const giulia = tutto(tok.marco).utenti.find((u) => u.nome === 'Giulia');
    ko({ action: 'setPin', token: tok.marco, utente_id: giulia.id, pin: '123456' }, 'NON_AUTORIZZATO');
    assert.ok(!tutto(tok.admin).utenti.some((u) => u.nome === 'Luca'));
  });

  test('l\'utente creato dall\'app entra col suo PIN, non è admin e nello Sheet c\'è solo l\'hash', () => {
    const { ok, post, tok, foglio } = nuovoBackend();
    const r = ok({ action: 'createUser', token: tok.admin, nome: '  Luca   Rossi ', pin: '246810', admin: true, getAll: true });
    assert.deepEqual(Object.keys(r.utente).sort(), ['admin', 'id', 'nome']);
    assert.equal(r.utente.nome, 'Luca Rossi');
    assert.equal(r.utente.admin, false, 'admin si diventa solo dallo Sheet');
    assert.ok(r.dati.utenti.some((u) => u.id === r.utente.id), 'la risposta porta i dati aggiornati');
    assert.ok(!/pin_hash|salt|246810/.test(JSON.stringify(r)));
    assert.ok(!foglio('utenti').getDataRange().getValues().flat().includes('246810'));
    const login = post({ action: 'login', nome: 'luca rossi', pin: '246810' });
    assert.equal(login.ok, true, login.errore);
    assert.equal(login.me.admin, false);
  });

  test('createUser rifiuta nomi doppi (maiuscole comprese), vuoti o lunghi e PIN non validi', () => {
    const { ko, tok, tutto } = nuovoBackend();
    const n = tutto(tok.admin).utenti.length;
    ko({ action: 'createUser', token: tok.admin, nome: 'MARCO', pin: '123456' }, 'NON_VALIDO');
    ko({ action: 'createUser', token: tok.admin, nome: '   ', pin: '123456' }, 'NON_VALIDO');
    ko({ action: 'createUser', token: tok.admin, nome: 'x'.repeat(31), pin: '123456' }, 'NON_VALIDO');
    for (const pin of ['123', '1234567', '12a4', '', null, 1234.5]) {
      ko({ action: 'createUser', token: tok.admin, nome: 'Luca', pin }, 'NON_VALIDO');
    }
    assert.equal(tutto(tok.admin).utenti.length, n);
  });

  test('setPin: l\'utente viene scollegato, il PIN vecchio non vale più, quello nuovo sì', () => {
    const { ok, ko, post, tok, tutto } = nuovoBackend();
    const marco = tutto(tok.admin).utenti.find((u) => u.nome === 'Marco');
    ok({ action: 'setPin', token: tok.admin, utente_id: marco.id, pin: '975310' });
    ko({ action: 'getAll', token: tok.marco }, 'TOKEN_NON_VALIDO');
    ko({ action: 'login', nome: 'Marco', pin: '5678' }, 'CREDENZIALI');
    assert.equal(post({ action: 'login', nome: 'Marco', pin: '975310' }).ok, true);
    ok({ action: 'getAll', token: tok.giulia }); // gli altri restano dentro
  });

  test('setPin sul proprio utente: l\'admin resta collegato su questo telefono, gli altri si chiudono', () => {
    const { ok, ko, post, tok, tutto } = nuovoBackend();
    const altro = post({ action: 'login', nome: 'Francesco', pin: '1234' }).token;
    const io = tutto(tok.admin).utenti.find((u) => u.nome === 'Francesco');
    ok({ action: 'setPin', token: tok.admin, utente_id: io.id, pin: '864200' });
    ok({ action: 'getAll', token: tok.admin });
    ko({ action: 'getAll', token: altro }, 'TOKEN_NON_VALIDO');
    assert.equal(post({ action: 'login', nome: 'Francesco', pin: '864200' }).ok, true);
  });

  test('setPin rifiuta utenti inesistenti e PIN non validi', () => {
    const { ko, tok, tutto } = nuovoBackend();
    const marco = tutto(tok.admin).utenti.find((u) => u.nome === 'Marco');
    ko({ action: 'setPin', token: tok.admin, utente_id: 'u000000000000', pin: '123456' }, 'NON_VALIDO');
    ko({ action: 'setPin', token: tok.admin, pin: '123456' }, 'NON_VALIDO');
    ko({ action: 'setPin', token: tok.admin, utente_id: marco.id, pin: '12' }, 'NON_VALIDO');
  });

  test('chi è nello Sheet senza PIN: solo l\'admin lo vede, e col PIN impostato dall\'app entra', () => {
    const { ok, post, tok, tutto, foglio } = nuovoBackend();
    senzaPin(foglio, 'u0123456789ab', 'Gipo');
    assert.equal(post({ action: 'login', nome: 'Gipo', pin: '666000' }).ok, false);
    assert.equal(tutto(tok.admin).utenti.find((u) => u.nome === 'Gipo').senza_pin, true);
    assert.ok(tutto(tok.marco).utenti.every((u) => !('senza_pin' in u)), 'gli altri non lo vedono');
    assert.ok(tutto(tok.admin).utenti.filter((u) => u.senza_pin).length === 1, 'chi ha il PIN non è segnato');
    ok({ action: 'setPin', token: tok.admin, utente_id: 'u0123456789ab', pin: '666000' });
    assert.ok(!('senza_pin' in tutto(tok.admin).utenti.find((u) => u.nome === 'Gipo')));
    // il blocco temporaneo per i tentativi sbagliati di prima non resta
    assert.equal(post({ action: 'login', nome: 'Gipo', pin: '666000' }).ok, true);
  });

  test('creare utenti e cambiare PIN non passa dal batch (il PIN non entra nella coda offline)', () => {
    const { post, tok, tutto } = nuovoBackend();
    const marco = tutto(tok.admin).utenti.find((u) => u.nome === 'Marco');
    const r = post({
      action: 'batch', token: tok.admin,
      ops: [{ action: 'createUser', nome: 'Luca', pin: '123456' }, { action: 'setPin', utente_id: marco.id, pin: '111111' }],
    });
    assert.deepEqual(r.risultati.map((x) => x.codice), ['NON_VALIDO', 'NON_VALIDO']);
    assert.ok(!tutto(tok.admin).utenti.some((u) => u.nome === 'Luca'));
    assert.equal(post({ action: 'login', nome: 'Marco', pin: '5678' }).ok, true);
  });
});

describe('prese', () => {
  test('solo l\'admin può salvare la mappatura', () => {
    const { ok, ko, tok, tutto } = nuovoBackend();
    ko({ action: 'saveHolds', token: tok.marco, prese: PRESE }, 'NON_AUTORIZZATO');
    ok({ action: 'saveHolds', token: tok.admin, prese: PRESE });
    assert.deepEqual(tutto(tok.marco).prese, PRESE);
  });

  test('coordinate fuori 0-100, ID non validi o doppi sono rifiutati', () => {
    const { ko, tok } = nuovoBackend();
    ko({ action: 'saveHolds', token: tok.admin, prese: [{ id: 'pr001', x: 120, y: 3 }] }, 'NON_VALIDO');
    ko({ action: 'saveHolds', token: tok.admin, prese: [{ id: '1', x: 1, y: 3 }] }, 'NON_VALIDO');
    ko({ action: 'saveHolds', token: tok.admin, prese: [{ id: 'pr001', x: '5', y: 3 }] }, 'NON_VALIDO');
    ko({ action: 'saveHolds', token: tok.admin, prese: [{ id: 'pr001', x: 1, y: 1 }, { id: 'pr001', x: 2, y: 2 }] }, 'NON_VALIDO');
  });

  test('salvare meno prese di prima non lascia righe vecchie; lista vuota azzera', () => {
    const { ok, tok, tutto, foglio } = conPrese();
    ok({ action: 'saveHolds', token: tok.admin, prese: PRESE.slice(0, 3) });
    assert.equal(tutto(tok.admin).prese.length, 3);
    assert.equal(foglio('prese').getLastRow(), 4);
    ok({ action: 'saveHolds', token: tok.admin, prese: [] });
    assert.equal(tutto(tok.admin).prese.length, 0);
  });

  test('le coordinate vengono arrotondate a 2 decimali', () => {
    const { ok, tok, tutto } = nuovoBackend();
    ok({ action: 'saveHolds', token: tok.admin, prese: [{ id: 'pr001', x: 12.345678, y: 99.999 }] });
    assert.deepEqual(tutto(tok.admin).prese, [{ id: 'pr001', x: 12.35, y: 100 }]);
  });
});

describe('blocchi', () => {
  test('creazione con tracciatore = utente collegato, benchmark falso', () => {
    const { ok, tok, tutto, foglio } = conPrese();
    ok({ action: 'createBlock', token: tok.marco, blocco: { ...blocco('b_uno'), tracciatore_id: 'falso', benchmark: true } });
    const [b] = tutto(tok.giulia).blocchi;
    const marco = tutto(tok.giulia).utenti.find((u) => u.nome === 'Marco');
    assert.equal(b.tracciatore_id, marco.id);
    assert.equal(b.benchmark, false);
    assert.equal(b.grado, '6A');
    assert.deepEqual(b.prese, blocco('b_uno').prese);
    assert.match(b.creato_il, /^\d{4}-\d{2}-\d{2}T/);
    assert.equal(foglio('blocchi').getLastRow(), 2);
  });

  test('validazione: partenze, top, prese, grado, nome', () => {
    const { ko, tok } = conPrese();
    const prova = (extra) => ko({ action: 'createBlock', token: tok.marco, blocco: blocco('b_val', extra) }, 'NON_VALIDO');
    prova({ prese: [{ id: 'pr000', tipo: 'mano' }, { id: 'pr009', tipo: 'top' }] });
    prova({ prese: [{ id: 'pr000', tipo: 'partenza' }, { id: 'pr009', tipo: 'mano' }] });
    prova({ prese: ['pr000', 'pr001', 'pr002'].map((id) => ({ id, tipo: 'partenza' })).concat([{ id: 'pr009', tipo: 'top' }]) });
    prova({ prese: [{ id: 'pr000', tipo: 'partenza' }, { id: 'pr007', tipo: 'top' }, { id: 'pr008', tipo: 'top' }, { id: 'pr009', tipo: 'top' }] });
    prova({ prese: [{ id: 'pr000', tipo: 'partenza' }, { id: 'pr000', tipo: 'top' }] });
    prova({ prese: [{ id: 'pr000', tipo: 'partenza' }, { id: 'zz999', tipo: 'top' }] });
    prova({ prese: [{ id: 'pr000', tipo: 'partenza' }, { id: 'pr009', tipo: 'boh' }] });
    // niente prese "piede": feet follow hands, e i piedini della base valgono sempre senza segnarli
    prova({ prese: [{ id: 'pr000', tipo: 'partenza' }, { id: 'pr005', tipo: 'piede' }, { id: 'pr009', tipo: 'top' }] });
    prova({ grado: '9A' });
    prova({ grado: '6Z' });
    prova({ nome: 'x'.repeat(61) });
    prova({ note: 'x'.repeat(501) });
  });

  test('nome e grado si possono lasciare vuoti e decidere dopo', () => {
    const { ok, tok, tutto } = conPrese();
    ok({ action: 'createBlock', token: tok.marco, blocco: blocco('b_bozza', { nome: '   ', grado: '' }) });
    let [b] = tutto(tok.marco).blocchi;
    assert.equal(b.nome, '');
    assert.equal(b.grado, '');
    ok({ action: 'updateBlock', token: tok.marco, blocco: blocco('b_bozza', { nome: 'Umido', grado: '6C' }) });
    [b] = tutto(tok.marco).blocchi;
    assert.equal(b.nome, 'Umido');
    assert.equal(b.grado, '6C');
  });

  test('progetti in apertura: scelti dal tracciatore, e sempre finché mancano nome o grado', () => {
    const { ok, tok, tutto } = conPrese();
    ok({ action: 'createBlock', token: tok.marco, blocco: blocco('b_aa1', { in_apertura: true }) });
    ok({ action: 'createBlock', token: tok.marco, blocco: blocco('b_bb1') });
    ok({ action: 'createBlock', token: tok.marco, blocco: blocco('b_cc1', { grado: '', in_apertura: false }) });
    const stato = () => Object.fromEntries(tutto(tok.marco).blocchi.map((b) => [b.id, b.in_apertura]));
    assert.deepEqual(stato(), { b_aa1: true, b_bb1: false, b_cc1: true });
    // concluso: nome e grado decisi, tolto il segno
    ok({ action: 'updateBlock', token: tok.marco, blocco: blocco('b_aa1', { in_apertura: false }) });
    ok({ action: 'updateBlock', token: tok.marco, blocco: blocco('b_cc1', { grado: '6B', in_apertura: false }) });
    assert.deepEqual(stato(), { b_aa1: false, b_bb1: false, b_cc1: false });
  });

  test('setup aggiunge in fondo le colonne nuove senza toccare i dati', () => {
    const { gas, ok, tok, tutto, foglio } = conPrese();
    ok({ action: 'createBlock', token: tok.marco, blocco: blocco('b_vecchio') });
    const sh = foglio('blocchi');
    // Come uno Sheet creato prima che esistesse la colonna in_apertura
    sh.getRange(1, 11, sh.getLastRow(), 1).clearContent();
    assert.equal(sh.getLastColumn(), 10);
    gas.setup();
    assert.equal(sh.getRange(1, 11).getValues()[0][0], 'in_apertura');
    const [b] = tutto(tok.marco).blocchi;
    assert.equal(b.nome, 'Il gatto');
    assert.equal(b.in_apertura, false);
  });

  test('i dati dicono la versione del server (l\'app la usa per sapere cosa può salvare)', () => {
    const { tok, tutto } = conPrese();
    assert.match(tutto(tok.marco).versione, /^\d+\.\d+\.\d+$/);
  });

  test('ripetere la stessa creazione (retry) non crea doppioni', () => {
    const { ok, ko, tok, tutto } = conPrese();
    ok({ action: 'createBlock', token: tok.marco, blocco: blocco('b_retry') });
    ok({ action: 'createBlock', token: tok.marco, blocco: blocco('b_retry') });
    assert.equal(tutto(tok.marco).blocchi.length, 1);
    ko({ action: 'createBlock', token: tok.giulia, blocco: blocco('b_retry') }, 'NON_VALIDO');
  });

  test('modifica: tracciatore sì, altri no, admin sì', () => {
    const { ok, ko, tok, tutto } = conPrese();
    ok({ action: 'createBlock', token: tok.marco, blocco: blocco('b_mod') });
    ok({ action: 'updateBlock', token: tok.marco, blocco: blocco('b_mod', { nome: 'Nuovo nome', grado: '7A' }) });
    ko({ action: 'updateBlock', token: tok.giulia, blocco: blocco('b_mod', { nome: 'Hack' }) }, 'NON_AUTORIZZATO');
    ok({ action: 'updateBlock', token: tok.admin, blocco: blocco('b_mod', { note: 'Sistemato dall\'admin' }) });
    const [b] = tutto(tok.marco).blocchi;
    assert.equal(b.nome, 'Il gatto');
    assert.equal(b.note, 'Sistemato dall\'admin');
    ko({ action: 'updateBlock', token: tok.marco, blocco: blocco('b_inesistente') }, 'NON_TROVATO');
  });

  test('cancellazione = soft-delete, idempotente, con permessi', () => {
    const { ok, ko, tok, tutto, foglio } = conPrese();
    ok({ action: 'createBlock', token: tok.marco, blocco: blocco('b_del') });
    ko({ action: 'deleteBlock', token: tok.giulia, id: 'b_del' }, 'NON_AUTORIZZATO');
    ok({ action: 'deleteBlock', token: tok.marco, id: 'b_del' });
    ok({ action: 'deleteBlock', token: tok.marco, id: 'b_del' });
    assert.equal(tutto(tok.marco).blocchi.length, 0);
    const riga = foglio('blocchi').getRange(2, 1, 1, 10).getValues()[0];
    assert.equal(riga[0], 'b_del');
    assert.equal(riga[9], 'TRUE', 'la riga resta con eliminato=TRUE');
    ko({ action: 'logSend', token: tok.giulia, salita: { id: 's_del1', blocco_id: 'b_del', data: '2026-01-10' } }, 'NON_TROVATO');
  });

  test('benchmark: solo admin lo imposta; poi il tracciatore non può più modificarlo né cancellarlo', () => {
    const { ok, ko, tok, tutto } = conPrese();
    ok({ action: 'createBlock', token: tok.marco, blocco: blocco('b_bench') });
    ko({ action: 'setBenchmark', token: tok.marco, id: 'b_bench', benchmark: true }, 'NON_AUTORIZZATO');
    ok({ action: 'setBenchmark', token: tok.admin, id: 'b_bench', benchmark: true });
    assert.equal(tutto(tok.marco).blocchi[0].benchmark, true);
    ko({ action: 'updateBlock', token: tok.marco, blocco: blocco('b_bench', { grado: '8A' }) }, 'NON_AUTORIZZATO');
    ko({ action: 'deleteBlock', token: tok.marco, id: 'b_bench' }, 'NON_AUTORIZZATO');
    ok({ action: 'updateBlock', token: tok.admin, blocco: blocco('b_bench', { grado: '6A+' }) });
    ok({ action: 'setBenchmark', token: tok.admin, id: 'b_bench', benchmark: false });
    ok({ action: 'deleteBlock', token: tok.marco, id: 'b_bench' });
  });

  test('un nome che inizia con "=" non diventa una formula nello Sheet', () => {
    const { ok, tok, tutto, amb } = conPrese();
    const nome = '=IMPORTXML("http://x.example","//a")';
    ok({ action: 'createBlock', token: tok.marco, blocco: blocco('b_formula', { nome, note: '+39 - @gatto' }) });
    assert.deepEqual(amb.formuleScritte, []);
    const [b] = tutto(tok.marco).blocchi;
    assert.equal(b.nome, nome);
    assert.equal(b.note, '+39 - @gatto');
  });

  test('valori convertiti a mano dallo Sheet (numeri, booleani, date) vengono riletti correttamente', () => {
    const { ok, tok, tutto, foglio } = conPrese();
    ok({ action: 'createBlock', token: tok.marco, blocco: blocco('b_conv', { grado: '5' }) });
    ok({ action: 'logSend', token: tok.giulia, salita: { id: 's_conv', blocco_id: 'b_conv', data: '2026-03-04', flash: true } });
    // Simulo qualcuno che riscrive le celle nello Sheet con formato automatico
    const sh = foglio('blocchi');
    sh.getRange(2, 3).setNumberFormat('').setValues([['5']]);
    sh.getRange(2, 7).setNumberFormat('').setValues([['true']]);
    const sal = foglio('salite');
    sal.getRange(2, 4).setNumberFormat('').setValues([['2026-03-04']]);
    assert.equal(typeof sh.getRange(2, 3).getValues()[0][0], 'number', 'il finto Sheet ha convertito');
    const d = tutto(tok.marco);
    assert.equal(d.blocchi[0].grado, '5');
    assert.equal(d.blocchi[0].benchmark, true);
    assert.equal(d.salite[0].data, '2026-03-04');
    assert.equal(d.salite[0].flash, true);
  });
});

describe('progetti e salite', () => {
  test('progetti: aggiunta idempotente, rimozione, visibili solo al proprietario', () => {
    const { ok, tok, tutto, foglio } = conPrese();
    ok({ action: 'createBlock', token: tok.marco, blocco: blocco('b_proj') });
    ok({ action: 'toggleProject', token: tok.giulia, blocco_id: 'b_proj', attivo: true });
    ok({ action: 'toggleProject', token: tok.giulia, blocco_id: 'b_proj', attivo: true });
    assert.equal(foglio('progetti').getLastRow(), 2, 'una sola riga anche se ripetuto');
    assert.equal(tutto(tok.giulia).progetti.length, 1);
    assert.equal(tutto(tok.marco).progetti.length, 0);
    ok({ action: 'toggleProject', token: tok.giulia, blocco_id: 'b_proj', attivo: false });
    ok({ action: 'toggleProject', token: tok.giulia, blocco_id: 'b_proj', attivo: false });
    assert.equal(tutto(tok.giulia).progetti.length, 0);
  });

  test('segnare una salita toglie il blocco dai progetti', () => {
    const { ok, tok, tutto } = conPrese();
    ok({ action: 'createBlock', token: tok.marco, blocco: blocco('b_send') });
    ok({ action: 'toggleProject', token: tok.giulia, blocco_id: 'b_send', attivo: true });
    ok({ action: 'logSend', token: tok.giulia, salita: { id: 's_uno', blocco_id: 'b_send', data: '2026-05-01', flash: false, grado_proposto: '6A+', nota: 'Bello' } });
    const d = tutto(tok.giulia);
    assert.equal(d.progetti.length, 0);
    assert.equal(d.salite.length, 1);
    assert.equal(d.salite[0].grado_proposto, '6A+');
    assert.equal(d.salite[0].flash, false);
  });

  test('salita: validazione di data, grado e retry', () => {
    const { ok, ko, tok, tutto } = conPrese();
    ok({ action: 'createBlock', token: tok.marco, blocco: blocco('b_s2') });
    const s = (extra) => ({ action: 'logSend', token: tok.giulia, salita: { id: 's_val', blocco_id: 'b_s2', data: '2026-05-01', ...extra } });
    ko(s({ data: '2026-02-30' }), 'NON_VALIDO');
    ko(s({ data: '01/05/2026' }), 'NON_VALIDO');
    ko(s({ data: '2999-01-01' }), 'NON_VALIDO');
    ko(s({ grado_proposto: '9C' }), 'NON_VALIDO');
    ko(s({ nota: 'x'.repeat(301) }), 'NON_VALIDO');
    ok(s({}));
    ok(s({}));
    assert.equal(tutto(tok.giulia).salite.length, 1);
    ko({ action: 'logSend', token: tok.marco, salita: { id: 's_val', blocco_id: 'b_s2', data: '2026-05-01' } }, 'NON_VALIDO');
  });

  test('ripetizioni: più salite dello stesso blocco, con i tentativi (da 1 a 5 = "5 o più")', () => {
    const { ok, ko, tok, tutto, foglio } = conPrese();
    ok({ action: 'createBlock', token: tok.marco, blocco: blocco('b_rip2') });
    const s = (id, extra) => ({ action: 'logSend', token: tok.giulia, salita: { id, blocco_id: 'b_rip2', data: '2026-05-01', ...extra } });
    ok(s('s_prima', { flash: true }));
    for (const tentativi of [0, 6, 2.5, 'tre', -1]) ko(s('s_ko', { tentativi }), 'NON_VALIDO');
    ok(s('s_rip1', { data: '2026-06-01', tentativi: 3 }));
    ok(s('s_rip2', { data: '2026-06-02', tentativi: '5', flash: true }));
    const mie = tutto(tok.giulia).salite.filter((x) => x.blocco_id === 'b_rip2').sort((a, b) => a.data.localeCompare(b.data));
    assert.deepEqual(mie.map((x) => [x.id, x.tentativi, x.flash]), [
      ['s_prima', null, true],
      ['s_rip1', 3, false],
      ['s_rip2', 5, false], // con i tentativi non è un flash
    ]);
    const intestazioni = foglio('salite').getRange(1, 1, 1, 8).getValues()[0];
    assert.equal(intestazioni[7], 'tentativi');
  });

  test('cancellare una salita: proprietario e admin sì, altri no', () => {
    const { ok, ko, tok, tutto } = conPrese();
    ok({ action: 'createBlock', token: tok.marco, blocco: blocco('b_ds') });
    ok({ action: 'logSend', token: tok.giulia, salita: { id: 's_ds1', blocco_id: 'b_ds', data: '2026-05-01' } });
    ok({ action: 'logSend', token: tok.giulia, salita: { id: 's_ds2', blocco_id: 'b_ds', data: '2026-05-02' } });
    ko({ action: 'deleteSend', token: tok.marco, id: 's_ds1' }, 'NON_AUTORIZZATO');
    ok({ action: 'deleteSend', token: tok.giulia, id: 's_ds1' });
    ok({ action: 'deleteSend', token: tok.giulia, id: 's_ds1' });
    ok({ action: 'deleteSend', token: tok.admin, id: 's_ds2' });
    assert.equal(tutto(tok.giulia).salite.length, 0);
  });

  test('eliminare l\'ultima riga di un foglio con una sola riga libera non va in errore', () => {
    const { ok, tok, tutto, foglio } = conPrese();
    ok({ action: 'createBlock', token: tok.marco, blocco: blocco('b_row') });
    foglio('progetti').maxRighe = 2; // intestazione + 1 riga
    ok({ action: 'toggleProject', token: tok.giulia, blocco_id: 'b_row', attivo: true });
    ok({ action: 'toggleProject', token: tok.giulia, blocco_id: 'b_row', attivo: false });
    ok({ action: 'toggleProject', token: tok.giulia, blocco_id: 'b_row', attivo: true });
    assert.equal(tutto(tok.giulia).progetti.length, 1);
  });
});

describe('batch', () => {
  test('esegue in ordine, riporta l\'esito di ogni operazione e restituisce i dati', () => {
    const { post, tok } = conPrese();
    const r = post({
      action: 'batch', token: tok.marco, getAll: true,
      ops: [
        { action: 'createBlock', blocco: blocco('b_batch') },
        { action: 'logSend', salita: { id: 's_batch', blocco_id: 'b_batch', data: '2026-06-01', flash: true } },
        { action: 'saveHolds', prese: [] },
        { action: 'toggleProject', blocco_id: 'b_batch', attivo: true },
        { action: 'boh' },
      ],
    });
    assert.equal(r.ok, true);
    assert.deepEqual(r.risultati.map((x) => x.ok), [true, true, false, true, false]);
    assert.equal(r.risultati[2].codice, 'NON_AUTORIZZATO');
    assert.equal(r.dati.blocchi.length, 1);
    assert.equal(r.dati.salite.length, 1);
    assert.equal(r.dati.prese.length, PRESE.length, 'la mappatura non è stata toccata');
    assert.equal(r.dati.progetti.length, 1);
  });

  test('risposta persa e coda rinviata: stesso risultato, nessun progetto "resuscitato"', () => {
    const { post, ok, tok, tutto } = conPrese();
    ok({ action: 'createBlock', token: tok.marco, blocco: blocco('b_rip') });
    const ops = [
      { action: 'toggleProject', blocco_id: 'b_rip', attivo: true, opId: 'o_rip_1' },
      { action: 'logSend', salita: { id: 's_rip', blocco_id: 'b_rip', data: '2026-06-01' }, opId: 'o_rip_2' },
    ];
    post({ action: 'batch', token: tok.giulia, ops });
    const r = post({ action: 'batch', token: tok.giulia, ops, getAll: true }); // il client ritenta
    assert.deepEqual(r.risultati.map((x) => x.ok), [true, true]);
    assert.equal(r.dati.progetti.length, 0);
    assert.equal(r.dati.salite.length, 1);
    // anche senza opId (cache del server svuotata) rifare la salita toglie il progetto
    const opsSenzaId = ops.map(({ opId, ...o }) => o);
    post({ action: 'batch', token: tok.giulia, ops: opsSenzaId });
    assert.equal(tutto(tok.giulia).progetti.length, 0);
  });

  test('ritentare [modifica, elimina] già eseguite non dà falsi errori', () => {
    const { post, ok, tok } = conPrese();
    ok({ action: 'createBlock', token: tok.marco, blocco: blocco('b_rip2') });
    const ops = [
      { action: 'updateBlock', blocco: blocco('b_rip2', { nome: 'Rinominato' }), opId: 'o_rip_3' },
      { action: 'deleteBlock', id: 'b_rip2', opId: 'o_rip_4' },
    ];
    post({ action: 'batch', token: tok.marco, ops });
    const r = post({ action: 'batch', token: tok.marco, ops });
    assert.deepEqual(r.risultati.map((x) => x.ok), [true, true]);
  });

  test('un opId di un altro utente non viene riconosciuto come già eseguito', () => {
    const { post, ok, tok, tutto } = conPrese();
    ok({ action: 'createBlock', token: tok.marco, blocco: blocco('b_op') });
    post({ action: 'batch', token: tok.marco, ops: [{ action: 'toggleProject', blocco_id: 'b_op', attivo: true, opId: 'o_stesso' }] });
    post({ action: 'batch', token: tok.giulia, ops: [{ action: 'toggleProject', blocco_id: 'b_op', attivo: true, opId: 'o_stesso' }] });
    assert.equal(tutto(tok.giulia).progetti.length, 1);
  });

  test('il foglio cresce oltre le 1000 righe iniziali', () => {
    const { post, ok, tok, tutto, foglio } = conPrese();
    ok({ action: 'createBlock', token: tok.marco, blocco: blocco('b_tante') });
    let n = 0;
    for (let lotto = 0; lotto < 11; lotto++) {
      const ops = Array.from({ length: 100 }, () => ({
        action: 'logSend', salita: { id: `s_${String(n++).padStart(5, '0')}`, blocco_id: 'b_tante', data: '2026-01-01' },
      }));
      const r = post({ action: 'batch', token: tok.giulia, ops });
      assert.ok(r.risultati.every((x) => x.ok), JSON.stringify(r.risultati.find((x) => !x.ok)));
    }
    assert.equal(tutto(tok.giulia).salite.length, 1100);
    assert.ok(foglio('salite').getMaxRows() > 1000);
  });
});
