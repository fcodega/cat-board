// Logica della sezione Training: fasce, piano della settimana, sedute, dita.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  GRADI, deriva, statoVuoto, applicaOp, segnaRipetizioni, fasciaPerMe, gradiDellaFascia, testoLivello, DELTA_LIMITE,
  pianoOggi, lunediDi, giorniTra, componiSeduta, versioneConsigliata, termometroSolito, protocolliDita, percentualeTest,
  filtraBlocchi, FILTRI_DEFAULT,
} from '../js/logica.js';

const ME = { id: 'u_me', nome: 'Io', admin: false };
const livelloDi = (limite, sd = 0.5) => ({ theta: limite - DELTA_LIMITE, sd, limite, punteggio: Math.round(1000 + 50 * (limite - 16)), provvisorio: false });
const seq = (s) => { let x = s; return () => { x = (x * 16807) % 2147483647; return x / 2147483647; }; };

describe('fasce e livello', () => {
  test('per un limite di 7A+: volume fino al 6B+, duro 6C–7A, limite 7A+–7B', () => {
    const l = livelloDi(11);
    assert.deepEqual(gradiDellaFascia(l, 'volume').slice(-2), ['6B', '6B+']);
    assert.deepEqual(gradiDellaFascia(l, 'duro'), ['6C', '6C+', '7A']);
    assert.deepEqual(gradiDellaFascia(l, 'limite'), ['7A+', '7B']);
    assert.equal(fasciaPerMe(14, l), 'oltre');
    assert.equal(fasciaPerMe(null, l), null);
    assert.equal(fasciaPerMe(5, null), null);
  });

  test('testo del livello: grado arrotondato e margine a mezzi gradi', () => {
    assert.deepEqual(testoLivello(livelloDi(11.2, 0.4)).grado, '7A+');
    assert.equal(testoLivello(livelloDi(11.2, 0.4)).margine, '± ½ grado');
    assert.equal(testoLivello(livelloDi(9, 1.3)).margine, '± 1½ gradi');
    assert.equal(testoLivello(null), null);
    assert.equal(testoLivello(livelloDi(12.5, 0.7)).grado, '7B/7B+', 'a metà tra due gradi si dicono tutti e due');
    assert.equal(testoLivello(livelloDi(12.5, 0.7)).gradoTondo, '7B+');
  });

  test('la lista si filtra per fascia', () => {
    const s = { ...statoVuoto(), utenti: [ME], blocchi: ['6A', '7A', '7B+'].map((g, i) => ({ id: `b${i}`, nome: g, grado: g, tracciatore_id: 'x', prese: [{ id: 'p', tipo: 'top' }], note: '', creato_il: '2026-01-01' })), livello: livelloDi(11) };
    const der = deriva(s, ME);
    assert.deepEqual(filtraBlocchi(der.blocchi, { ...FILTRI_DEFAULT, fascia: 'duro' }).map((b) => b.grado), ['7A']);
  });
});

describe('salite coi tentativi e dati personali in locale', () => {
  test('prima salita: 1 tentativo = flash; la ripetizione si riconosce dal tipo', () => {
    let s = { ...statoVuoto(), blocchi: [{ id: 'b1', prese: [] }] };
    s = applicaOp(s, { action: 'logSend', dati: { salita: { id: 's1', blocco_id: 'b1', data: '2026-12-20', tipo: 'prima', tentativi: 1 } } }, ME);
    s = applicaOp(s, { action: 'logSend', dati: { salita: { id: 's2', blocco_id: 'b1', data: '2026-12-20', tipo: 'ripetizione', tentativi: 3, grado_proposto: '7A' } } }, ME);
    const [a, b] = s.salite;
    assert.deepEqual([a.flash, a.tentativi, a.tipo], [true, 1, 'prima']);
    assert.deepEqual([b.flash, b.grado_proposto], [false, '']);
    const r = segnaRipetizioni(s.salite);
    assert.deepEqual(r.map((x) => [x.id, x.ripetizione]), [['s1', false], ['s2', true]]);
  });

  test('provati, profilo, test e sedute si aggiungono subito e si cancellano', () => {
    let s = statoVuoto();
    s = applicaOp(s, { action: 'logAttempt', dati: { tentativo: { id: 't1', blocco_id: 'b1', data: '2026-12-20', tentativi: 4 } } }, ME);
    s = applicaOp(s, { action: 'saveProfile', dati: { profilo: { peso: 70, sedute_settimana: 3 } } }, ME);
    s = applicaOp(s, { action: 'logTest', dati: { test: { id: 'x1', tipo: 'sosp20', data: '2026-12-20', peso_corpo: 70, zavorra: 14 } } }, ME);
    s = applicaOp(s, { action: 'logSession', dati: { seduta: { id: 'q1', tipo: 'B', data: '2026-12-20' } } }, ME);
    assert.equal(s.provati.length + s.test.length + s.sedute.length, 3);
    assert.equal(s.profilo.sedute_settimana, 3);
    s = applicaOp(s, { action: 'deleteAttempt', dati: { id: 't1' } }, ME);
    s = applicaOp(s, { action: 'deleteSession', dati: { id: 'q1' } }, ME);
    assert.equal(s.provati.length + s.sedute.length, 0);
    assert.equal(percentualeTest(s.test[0]), 120);
  });
});

describe('piano della settimana', () => {
  test('lunedì e giorni', () => {
    assert.equal(lunediDi('2026-12-27'), '2026-12-21'); // domenica → lunedì prima
    assert.equal(lunediDi('2026-12-21'), '2026-12-21');
    assert.equal(giorniTra('2026-12-21', '2026-12-27'), 6);
  });

  test('2 sedute: Progetti poi Ripetizioni; la settimana dopo Sfida al posto delle Ripetizioni', () => {
    const prima = pianoOggi({ profilo: { sedute_settimana: 2 }, sedute: [], oggi: '2026-12-21' });
    assert.equal(prima.tipo, 'B');
    const dopoB = pianoOggi({ profilo: { sedute_settimana: 2 }, sedute: [{ data: '2026-12-21', tipo: 'B' }], oggi: '2026-12-24' });
    assert.deepEqual([dopoB.tipo, dopoB.dita], ['A', true]);
    const sett2 = pianoOggi({ profilo: { sedute_settimana: 2 }, sedute: [{ data: '2026-12-21', tipo: 'B' }, { data: '2026-12-24', tipo: 'A' }, { data: '2026-12-28', tipo: 'B' }], oggi: '2026-12-31' });
    assert.deepEqual([sett2.tipo, sett2.settimanaCiclo], ['C', 2]);
  });

  test('48 ore tra due sedute dure (72 dai 40 anni): intanto ripetizioni leggere', () => {
    const sedute = [{ data: '2026-12-21', tipo: 'B' }, { data: '2026-12-22', tipo: 'A' }];
    const giovane = pianoOggi({ profilo: { sedute_settimana: 3, anno_nascita: 1995 }, sedute, oggi: '2026-12-23' });
    assert.equal(giovane.tipo, 'C', 'dopo 2 giorni si può');
    const adulto = pianoOggi({ profilo: { sedute_settimana: 3, anno_nascita: 1980 }, sedute, oggi: '2026-12-23' });
    assert.deepEqual([adulto.tipo, adulto.rimandata, adulto.dita], ['A', 'C', false]);
    assert.match(adulto.motivo, /72 ore/);
  });

  test('la quarta settimana del ciclo è di scarico; con un infortunio solo ripetizioni, senza dita', () => {
    const sedute = [{ data: '2026-11-30', tipo: 'B' }];
    const scarico = pianoOggi({ profilo: { sedute_settimana: 2 }, sedute, oggi: '2026-12-21' });
    assert.deepEqual([scarico.tipo, scarico.settimanaCiclo, scarico.dita], ['S', 4, false]);
    const ferito = pianoOggi({ profilo: { sedute_settimana: 2, infortunio_attuale: 'puleggia A2' }, sedute: [], oggi: '2026-12-21' });
    assert.deepEqual([ferito.tipo, ferito.dita], ['A', false]);
  });

  test('sedute della settimana finite: ripetizioni leggere facoltative', () => {
    const p = pianoOggi({ profilo: { sedute_settimana: 2 }, sedute: [{ data: '2026-12-21', tipo: 'B' }, { data: '2026-12-23', tipo: 'A' }], oggi: '2026-12-26' });
    assert.equal(p.tipo, 'A');
    assert.match(p.motivo, /già fatto/);
  });
});

describe('composizione della seduta', () => {
  // 40 blocchi dal 5 al 7C; io ho salito tutti quelli fino al 6B
  const blocchi = Array.from({ length: 40 }, (_, i) => {
    const g = GRADI[2 + (i % 13)];
    return { id: `b${i}`, nome: `B${i}`, grado: g, tracciatore_id: 'x', prese: [{ id: 'p', tipo: 'top' }], note: '', creato_il: `2026-01-${String(1 + (i % 28)).padStart(2, '0')}`, benchmark: i % 9 === 0 };
  });
  const salite = blocchi.filter((b) => GRADI.indexOf(b.grado) <= GRADI.indexOf('6B')).map((b, i) => ({ id: `s${i}`, utente_id: ME.id, blocco_id: b.id, data: `2026-0${1 + (i % 9)}-10`, tipo: 'prima' }));
  const s = { ...statoVuoto(), utenti: [ME], prese: [{ id: 'p' }], blocchi, salite, livello: livelloDi(9) }; // limite 6C+
  const der = deriva(s, ME);
  const per = (id) => der.perId.get(id);

  test('Ripetizioni: blocchi già fatti della fascia volume, prima quelli rifatti da più tempo', () => {
    const r = componiSeduta({ tipo: 'A', der, livello: s.livello, caso: seq(1) });
    assert.ok(r.principale.length >= 5);
    assert.ok(r.principale.every((id) => per(id).fascia === 'volume'));
    const fatti = r.principale.filter((id) => per(id).salitoDaMe).map((id) => per(id).ultimaMia);
    assert.deepEqual(fatti, [...fatti].sort());
    assert.ok(r.termometro && per(r.termometro).salitoDaMe);
    assert.ok(!r.principale.includes(r.termometro));
  });

  test('Progetti: solo blocchi nella fascia limite, non ancora chiusi; da stanco meno blocchi', () => {
    const piena = componiSeduta({ tipo: 'B', der, livello: s.livello, caso: seq(2) });
    const stanco = componiSeduta({ tipo: 'B', versione: 'stanco', der, livello: s.livello, caso: seq(2) });
    assert.equal(piena.principale.length, 3);
    assert.equal(stanco.principale.length, 2);
    assert.ok(piena.principale.every((id) => per(id).fascia === 'limite' && !per(id).salitoDaMe));
    assert.ok(piena.riscaldamento.length >= 5, 'riscaldamento lungo');
  });

  test('Sfida: blocchi mai provati, con circa una possibilità su due in 3 tentativi', () => {
    const c = componiSeduta({ tipo: 'C', der, livello: s.livello, caso: seq(3) });
    assert.equal(c.principale.length, 5);
    assert.ok(c.principale.every((id) => !per(id).salitoDaMe));
    assert.ok(c.principale.every((id) => ['duro', 'limite'].includes(per(id).fascia)));
  });

  test('versione dalla forma e dal termometro', () => {
    assert.equal(versioneConsigliata({ forma: 5, termometro: 1, solito: 1 }), 'piena');
    assert.equal(versioneConsigliata({ forma: 2 }), 'stanco');
    assert.equal(versioneConsigliata({ forma: 4, termometro: 3, solito: 1 }), 'stanco');
    assert.equal(versioneConsigliata({ forma: 4, termometro: 2, solito: 1 }), 'esplosivo');
    assert.equal(termometroSolito([{ data: '2026-12-01', termometro: 1 }, { data: '2026-12-05', termometro: 3 }, { data: '2026-12-08', termometro: 2 }]), 2);
  });
});

describe('dita', () => {
  const oggi = '2026-12-27';
  test('sotto il 6B niente trave; dal 6B ripetute e test; il pan Güllich dal 7A con 2 anni', () => {
    assert.deepEqual(protocolliDita({ livello: livelloDi(5), oggi }).proposti, []);
    const da6b = protocolliDita({ livello: livelloDi(6), oggi });
    assert.deepEqual(da6b.proposti, ['test-sosp20', 'bm1000-rip']);
    const forte = protocolliDita({ livello: livelloDi(10.2), profilo: { anni_arrampicata: 3 }, test: [{ tipo: 'sosp20', data: '2026-12-10', peso_corpo: 70, zavorra: 14 }], oggi });
    assert.deepEqual(forte.proposti, ['campus-3', 'bm1000-max', 'bm2000-rip', 'bm1000-rip', 'pinza']);
    assert.equal(forte.percentuale, 120);
    assert.equal(forte.zavorraMax, 1.5, '85% di 84 kg = 71,4 → +1,5 kg sul peso del corpo');
    const novellino = protocolliDita({ livello: livelloDi(10.2), profilo: { anni_arrampicata: 1 }, oggi });
    assert.ok(!novellino.proposti.includes('campus-3'));
  });

  test('al massimo 2 sedute di dita in 7 giorni, 48 ore tra due; pan Güllich una volta a settimana', () => {
    const l = livelloDi(11);
    assert.match(protocolliDita({ livello: l, sedute: [{ data: '2026-12-22', dita: 'bm1000-rip' }, { data: '2026-12-25', dita: 'pinza' }], oggi }).motivo, /2 sedute/);
    assert.match(protocolliDita({ livello: l, sedute: [{ data: '2026-12-26', dita: 'bm1000-rip' }], oggi }).motivo, /48 ore/);
    const dopoCampus = protocolliDita({ livello: l, profilo: { anni_arrampicata: 5 }, sedute: [{ data: '2026-12-23', dita: 'campus-3' }], oggi });
    assert.ok(!dopoCampus.proposti.some((id) => id.startsWith('campus')));
  });

  test('con un infortunio niente dita', () => {
    assert.match(protocolliDita({ livello: livelloDi(11), profilo: { infortunio_attuale: 'gomito' }, oggi }).motivo, /infortunio/);
  });
});
