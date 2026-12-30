// Backend 1.5.0: tentativi sulla prima salita, dati personali privati, schede create da sole, livello.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { creaAmbienteGas, caricaCodice, chiamaDoPost } from '../dev/gas-shim.js';
import { PENDENZA } from '../js/logica.js';

const CODICE = readFileSync(new URL('../apps-script/Code.gs', import.meta.url), 'utf8');
const PRESE = Array.from({ length: 12 }, (_, i) => ({ id: `pr${String(i).padStart(3, '0')}`, x: 10 + i * 5, y: 90 - i * 6 }));
const blocco = (id, extra = {}) => ({
  id, nome: 'Il gatto', grado: '6A', note: '',
  prese: [{ id: 'pr000', tipo: 'partenza' }, { id: 'pr003', tipo: 'mano' }, { id: 'pr005', tipo: 'mano' }, { id: 'pr009', tipo: 'top' }],
  ...extra,
});

function backend() {
  const amb = creaAmbienteGas();
  const gas = caricaCodice(CODICE, amb.globali);
  gas.setup();
  gas.creaUtente('Francesco', '1234', true);
  gas.creaUtente('Marco', '5678', false);
  gas.creaUtente('Giulia', '000000', false);
  const post = (corpo) => chiamaDoPost(gas, corpo);
  const login = (nome, pin) => post({ action: 'login', nome, pin }).token;
  const tok = { admin: login('Francesco', '1234'), marco: login('Marco', '5678'), giulia: login('Giulia', '000000') };
  const ok = (corpo) => { const r = post(corpo); assert.equal(r.ok, true, `${corpo.action}: ${r.errore}`); return r; };
  const ko = (corpo, codice) => {
    const r = post(corpo);
    assert.equal(r.ok, false, `${corpo.action} doveva fallire`);
    if (codice) assert.equal(r.codice, codice, r.errore);
    return r;
  };
  const tutto = (token) => ok({ action: 'getAll', token }).dati;
  const foglio = (nome) => amb.ss.getSheetByName(nome);
  ok({ action: 'saveHolds', token: tok.admin, prese: PRESE });
  return { amb, gas, ok, ko, tok, tutto, foglio };
}

describe('salite e dati personali (1.5.0)', () => {
  test('prima salita coi tentativi: 1 = flash; ripetizione senza flash né voto di grado', () => {
    const b = backend();
    b.ok({ action: 'createBlock', token: b.tok.marco, blocco: blocco('b_t1') });
    b.ok({ action: 'createBlock', token: b.tok.marco, blocco: blocco('b_t2') });
    const s = (id, bloccoId, extra) => ({ action: 'logSend', token: b.tok.giulia, salita: { id: `s_x${id}`, blocco_id: bloccoId, data: '2026-05-01', ...extra } });
    b.ok(s('s_f', 'b_t1', { tipo: 'prima', tentativi: 1 }));
    b.ok(s('s_3', 'b_t2', { tipo: 'prima', tentativi: 3, flash: true, grado_proposto: '6B' }));
    b.ok(s('s_r', 'b_t2', { tipo: 'ripetizione', tentativi: 2, flash: true, grado_proposto: '7A' }));
    b.ko(s('s_ko', 'b_t2', { tipo: 'prima', tentativi: 7 }), 'NON_VALIDO');
    const per = Object.fromEntries(b.tutto(b.tok.giulia).salite.map((x) => [x.id.replace('s_x', ''), x]));
    assert.deepEqual([per.s_f.tipo, per.s_f.flash, per.s_f.tentativi], ['prima', true, 1]);
    assert.deepEqual([per.s_3.flash, per.s_3.tentativi, per.s_3.grado_proposto], [false, 3, '6B']);
    assert.deepEqual([per.s_r.tipo, per.s_r.flash, per.s_r.grado_proposto], ['ripetizione', false, '']);
  });

  test('provato e non chiuso: lo vede e lo cancella solo chi l\'ha segnato (l\'admin no)', () => {
    const b = backend();
    b.ok({ action: 'createBlock', token: b.tok.marco, blocco: blocco('b_pr') });
    const t = { id: 't_001', blocco_id: 'b_pr', data: '2026-05-02', tentativi: 4, nota: 'il lancio no' };
    b.ok({ action: 'logAttempt', token: b.tok.giulia, tentativo: t });
    b.ok({ action: 'logAttempt', token: b.tok.giulia, tentativo: t }); // ritentata: niente doppioni
    b.ko({ action: 'logAttempt', token: b.tok.giulia, tentativo: { ...t, id: 't_002', tentativi: 0 } }, 'NON_VALIDO');
    assert.equal(b.tutto(b.tok.giulia).provati.length, 1);
    assert.deepEqual(b.tutto(b.tok.marco).provati, []);
    assert.deepEqual(b.tutto(b.tok.admin).provati, []);
    b.ko({ action: 'deleteAttempt', token: b.tok.admin, id: 't_001' }, 'NON_AUTORIZZATO');
    b.ok({ action: 'deleteAttempt', token: b.tok.giulia, id: 't_001' });
    assert.deepEqual(b.tutto(b.tok.giulia).provati, []);
  });

  test('profilo atleta: si sovrascrive, è valido, e nessun altro lo vede', () => {
    const b = backend();
    const profilo = { anno_nascita: 1985, sesso: 'M', peso: '72,5', sedute_settimana: 3, infortunio_attuale: '', grado_dichiarato: '7A' };
    b.ok({ action: 'saveProfile', token: b.tok.marco, profilo });
    b.ok({ action: 'saveProfile', token: b.tok.marco, profilo: { ...profilo, peso: 73 } });
    const p = b.tutto(b.tok.marco).profilo;
    assert.equal(p.peso, 73);
    assert.equal(p.anno_nascita, 1985);
    assert.equal(p.grado_dichiarato, '7A');
    assert.equal(b.foglio('profili').getLastRow(), 2, 'una riga sola per utente');
    assert.equal(b.tutto(b.tok.admin).profilo, null, 'nemmeno l\'admin vede il profilo degli altri');
    for (const errato of [{ sesso: 'X' }, { peso: 400 }, { anno_nascita: 1985.5 }, { grado_dichiarato: '9Z' }, { obiettivo: 'x'.repeat(121) }]) {
      b.ko({ action: 'saveProfile', token: b.tok.marco, profilo: { ...profilo, ...errato } }, 'NON_VALIDO');
    }
  });

  test('test di forza e sedute: solo i propri, validati', () => {
    const b = backend();
    b.ok({ action: 'logTest', token: b.tok.giulia, test: { id: 'tf_1', data: '2026-06-01', tipo: 'sosp20', peso_corpo: 60, zavorra: 12 } });
    b.ko({ action: 'logTest', token: b.tok.giulia, test: { id: 'tf_2', data: '2026-06-01', tipo: 'campus', peso_corpo: 60, zavorra: 0 } }, 'NON_VALIDO');
    b.ko({ action: 'logTest', token: b.tok.giulia, test: { id: 'tf_3', data: '2026-06-01', tipo: 'sosp20', zavorra: 0 } }, 'NON_VALIDO');
    b.ok({ action: 'logSession', token: b.tok.giulia, seduta: { id: 'sd_1', data: '2026-06-01', tipo: 'B', versione: 'stanco', forma: 2, termometro: 3, dita: 'bm1000-max', blocchi: 3, durata_min: 75 } });
    b.ko({ action: 'logSession', token: b.tok.giulia, seduta: { id: 'sd_2', data: '2026-06-01', tipo: 'Z' } }, 'NON_VALIDO');
    b.ko({ action: 'logSession', token: b.tok.giulia, seduta: { id: 'sd_3', data: '2026-06-01', tipo: 'A', forma: 9 } }, 'NON_VALIDO');
    const mio = b.tutto(b.tok.giulia);
    assert.deepEqual(mio.test.map((x) => [x.tipo, x.peso_corpo, x.zavorra]), [['sosp20', 60, 12]]);
    assert.deepEqual(mio.sedute.map((x) => [x.tipo, x.versione, x.forma, x.dita]), [['B', 'stanco', 2, 'bm1000-max']]);
    const altro = b.tutto(b.tok.admin);
    assert.deepEqual([altro.test, altro.sedute], [[], []]);
    b.ko({ action: 'deleteSession', token: b.tok.marco, id: 'sd_1' }, 'NON_AUTORIZZATO');
    b.ok({ action: 'deleteTest', token: b.tok.giulia, id: 'tf_1' });
    assert.deepEqual(b.tutto(b.tok.giulia).test, []);
  });

  test('dopo l\'aggiornamento crea da solo le schede e le colonne che mancano', () => {
    const b = backend();
    b.amb.ss.deleteSheet(b.foglio('sedute'));
    b.foglio('salite').getRange(1, 9, 1, 1).setValues([['']]); // come uno Sheet della 1.4.0: senza "tipo"
    const dati = b.tutto(b.tok.marco);
    assert.deepEqual(dati.sedute, []);
    assert.ok(b.foglio('sedute'), 'scheda sedute ricreata');
    assert.ok(b.foglio('salite').getRange(1, 1, 1, 12).getValues()[0].includes('tipo'), 'colonna tipo aggiunta');
  });

  test('livello: chi chiude i blocchi duri al primo colpo sta sopra chi fallisce; ognuno vede solo il suo', () => {
    const b = backend();
    const gradi = ['6A', '6B', '6C', '6C+', '7A', '7A+'];
    const ids = gradi.map((g, i) => {
      b.ok({ action: 'createBlock', token: b.tok.admin, blocco: blocco(`b_liv${i}`, { nome: `L${i}`, grado: g }) });
      return `b_liv${i}`;
    });
    let n = 0;
    const sale = (tok, id, extra) => b.ok({ action: 'logSend', token: tok, salita: { id: `sl_${n++}`, blocco_id: id, data: '2026-12-01', tipo: 'prima', ...extra } });
    ids.forEach((id) => sale(b.tok.marco, id, { tentativi: 1 }));
    sale(b.tok.giulia, ids[0], { tentativi: 3 });
    sale(b.tok.giulia, ids[1], { tentativi: 5 });
    ids.slice(2).forEach((id, i) => b.ok({ action: 'logAttempt', token: b.tok.giulia, tentativo: { id: `tt_x${i}`, blocco_id: id, data: '2026-12-01', tentativi: 5 } }));
    const marco = b.tutto(b.tok.marco);
    const giulia = b.tutto(b.tok.giulia);
    assert.ok(marco.livello.limite > giulia.livello.limite + 2, `${marco.livello.limite} vs ${giulia.livello.limite}`);
    assert.ok(marco.livello.limite >= 11, `flash fino al 7A+: limite ${marco.livello.limite}`);
    // Il punteggio viene dal limite non arrotondato; il limite che arriva è arrotondato al centesimo (±0,25 punti)
    assert.ok(Math.abs(marco.livello.punteggio - (1000 + 50 * (marco.livello.limite - 16))) <= 0.75, `punteggio ${marco.livello.punteggio}, limite ${marco.livello.limite}`);
    assert.equal(Object.keys(marco.difficolta).length, 6, 'difficoltà di tutti i blocchi');
    assert.deepEqual(marco.difficolta, giulia.difficolta, 'la difficoltà è uguale per tutti');
    assert.notDeepEqual(marco.livello, giulia.livello);
    assert.equal(b.tutto(b.tok.admin).livello, null, 'senza salite né profilo nessun livello');
  });
});

describe('modello del livello (calcolaLivelli_)', () => {
  const { gas } = backend();
  const blocchi = ['6A', '6B', '6C', '7A', '7B'].map((g, i) => ({ id: `m${i}`, g, bench: i % 2 === 0 }));
  const ev = (u, b, p, extra = {}) => ({ u, b, d: '2026-12-01', rip: false, p, voto: '', ...extra });
  const calcola = (eventi, dichiarati = {}) => gas.calcolaLivelli_({ blocchi, eventi, dichiarati }, '2026-12-27');

  test('più tentativi = livello più basso; i fallimenti abbassano', () => {
    const base = blocchi.slice(0, 4).map((b) => ev('a', b.id, { e: 'ok', n: 1 }));
    const flash = calcola(base).utenti.a.limite;
    const lenti = calcola(blocchi.slice(0, 4).map((b) => ev('a', b.id, { e: 'ok5' }))).utenti.a.limite;
    const conFallimenti = calcola([...base, ev('a', 'm4', { e: 'ko', n: 5 }), ev('a', 'm4', { e: 'ko', n: 5 })]).utenti.a.limite;
    assert.ok(flash > lenti, `${flash} > ${lenti}`);
    assert.ok(conFallimenti < flash, `${conFallimenti} < ${flash}`);
  });

  test('un blocco che nessuno chiude risulta più duro del grado segnato', () => {
    const eventi = [];
    for (const u of ['a', 'b', 'c', 'd']) {
      eventi.push(ev(u, 'm0', { e: 'ok', n: 1 }), ev(u, 'm1', { e: 'ok', n: 1 }), ev(u, 'm2', { e: 'ok', n: 2 }));
      eventi.push(ev(u, 'm3', { e: 'ko', n: 5 }));
    }
    const out = calcola(eventi);
    assert.ok(out.blocchi.m3[0] > 10, `difficoltà stimata del 7A: ${out.blocchi.m3[0]}`);
    assert.ok(out.blocchi.m0[0] < out.blocchi.m2[0]);
  });

  test('il grado dichiarato aiuta a partire ma resta vicino a quello che hai chiuso', () => {
    const eventi = [ev('a', 'm1', { e: 'ok', n: 1 })];
    const senza = calcola(eventi).utenti.a.limite;
    const esagerato = calcola(eventi, { a: '8C' }).utenti.a.limite;
    assert.ok(esagerato > senza && esagerato < senza + 3, `${senza} → ${esagerato}`);
  });

  test('le salite vecchie contano meno: dopo un anno di stop il livello è più incerto', () => {
    const recente = calcola(blocchi.slice(0, 4).map((b) => ev('a', b.id, { e: 'ok', n: 1 }))).utenti.a;
    const vecchio = calcola(blocchi.slice(0, 4).map((b) => ev('a', b.id, { e: 'ok', n: 1 }, { d: '2025-06-01' }))).utenti.a;
    assert.ok(vecchio.salite < recente.salite);
    assert.ok(vecchio.sd >= recente.sd);
  });
});

describe('livello: salite vecchie e grado flash (1.5.1)', () => {
  const { gas } = backend();
  const G = ['6A', '6A+', '6B', '6B+', '6C', '6C+', '7A', '7A+'];
  const blocchi = G.flatMap((g, i) => [0, 1, 2].map((k) => ({ id: `v${i}_${k}`, g, bench: false })));
  const vecchia = (u, b) => ({ u, b, d: '2026-10-01', rip: false, p: { e: 'okS' }, voto: '' });

  test('"non flash" senza tentativi (salite di prima) non abbassa chi ha chiuso tutto fino al 7A+', () => {
    const eventi = blocchi.map((b) => vecchia('a', b.id));
    const l = gas.calcolaLivelli_({ blocchi, eventi, dichiarati: {}, flash: {} }, '2026-12-28').utenti.a;
    assert.ok(l.limite >= 10.5, `limite ${l.limite}: chi ha chiuso tutti i 7A+ non sta sotto il 7A/7A+`);
  });

  test('il grado flash del profilo tiene il livello: flash quasi sempre fino al 6C → limite intorno al 7A/7A+ (1.6.0)', () => {
    const solo = gas.calcolaLivelli_({ blocchi, eventi: [], dichiarati: {}, flash: { a: '6C' } }, '2026-12-28').utenti.a;
    assert.ok(Math.abs(solo.limite - 10.5) < 0.5, `limite ${solo.limite}`);
    assert.equal(solo.salite, 0, 'le prove "virtuali" del profilo non contano come salite');
    const conSalite = gas.calcolaLivelli_({ blocchi, eventi: blocchi.map((b) => vecchia('a', b.id)), dichiarati: { a: '7C' }, flash: { a: '6C' } }, '2026-12-28').utenti.a;
    assert.ok(conSalite.limite > 10 && conSalite.limite < 12, `limite ${conSalite.limite}`);
  });

  test('app e server usano la stessa pendenza', () => {
    assert.equal(gas.MODELLO.s, PENDENZA);
  });

  test('il profilo salva il grado flash', () => {
    const b = backend();
    b.ok({ action: 'saveProfile', token: b.tok.marco, profilo: { grado_flash: '6C', sedute_settimana: 2 } });
    assert.equal(b.tutto(b.tok.marco).profilo.grado_flash, '6C');
    b.ko({ action: 'saveProfile', token: b.tok.marco, profilo: { grado_flash: '9X' } }, 'NON_VALIDO');
  });
});
