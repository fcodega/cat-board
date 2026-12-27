import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  GRADI, prossimoTipo, contaTipi, erroriPrese, erroriBlocco, applicaOp, deriva, filtraBlocchi, versioneAlmeno,
  gradoMedioProposto, statisticheUtente, progressoPerGrado, fasiTabata, durataTabata, normalizzaTabata, proponiTraining, statoVuoto, nuovoId, oggiISO, FILTRI_DEFAULT, puoModificare,
  fasciaGrado, erroriPin, erroriNuovoUtente, nomeUtentePulito, testoInvito, segnaRipetizioni, testoTentativi,
} from '../js/logica.js';

const ME = { id: 'u_marco', nome: 'Marco', admin: false };
const ADMIN = { id: 'u_admin', nome: 'Francesco', admin: true };

describe('colori dei gradi', () => {
  test('bianco fino a 6A, verde 6A+–6B+, giallo 6C–7A+, rosso 7B–7C, nero da 7C+', () => {
    const fasce = Object.fromEntries(GRADI.map((g) => [g, fasciaGrado(g)]));
    assert.deepEqual(fasce, {
      4: 'bianco', '4+': 'bianco', 5: 'bianco', '5+': 'bianco', '6A': 'bianco',
      '6A+': 'verde', '6B': 'verde', '6B+': 'verde',
      '6C': 'giallo', '6C+': 'giallo', '7A': 'giallo', '7A+': 'giallo',
      '7B': 'rosso', '7B+': 'rosso', '7C': 'rosso',
      '7C+': 'nero', '8A': 'nero', '8A+': 'nero', '8B': 'nero', '8B+': 'nero', '8C': 'nero',
    });
    assert.equal(fasciaGrado(''), '');
    assert.equal(fasciaGrado('9A'), '');
  });
});

describe('utenti', () => {
  const UTENTI = [{ id: 'u1', nome: 'Franci' }, { id: 'u2', nome: 'Gioele' }];

  test('PIN: da 4 a 6 cifre, solo cifre', () => {
    for (const pin of ['1234', '123456', ' 246810 ']) assert.deepEqual(erroriPin(pin), [], pin);
    for (const pin of ['', '123', '1234567', '12a4', '12 34', undefined]) assert.equal(erroriPin(pin).length, 1, String(pin));
  });

  test('nuovo utente: nome obbligatorio, non doppio (maiuscole comprese), al massimo 30 caratteri', () => {
    assert.deepEqual(erroriNuovoUtente({ nome: ' Luca ', pin: '246810' }, UTENTI), []);
    assert.deepEqual(erroriNuovoUtente({ nome: 'gioele', pin: '123456' }, UTENTI), ['Esiste già un utente "gioele".']);
    assert.deepEqual(erroriNuovoUtente({ nome: '  ', pin: '1' }, UTENTI), ['Scrivi il nome.', 'Il PIN deve avere da 4 a 6 cifre.']);
    assert.equal(erroriNuovoUtente({ nome: 'x'.repeat(31), pin: '1234' }, UTENTI).length, 1);
    assert.equal(nomeUtentePulito('  Luca   Rossi '), 'Luca Rossi');
  });

  test('invito: link, come installare su iPhone e Android, nome e PIN', () => {
    const t = testoInvito({ nome: 'Luca', pin: '246810', url: 'https://esempio.it/cat-board/' });
    for (const pezzo of ['Ciao Luca', 'https://esempio.it/cat-board/', 'Safari', 'Chrome', 'Nome: Luca', 'PIN: 246810']) {
      assert.ok(t.includes(pezzo), pezzo);
    }
    const cambio = testoInvito({ nome: 'Gioele', pin: '135790', url: 'https://esempio.it/', nuovo: false });
    assert.match(cambio, /PIN di Cat Climbing è cambiato/);
    assert.ok(cambio.includes('PIN: 135790') && !cambio.includes('Safari'));
  });
});

describe('ciclo delle prese', () => {
  test('nessuno → partenza → mano → top → nessuno (niente piedi: feet follow hands)', () => {
    const zero = { partenza: 0, mano: 0, top: 0 };
    const seq = [];
    let t = null;
    for (let i = 0; i < 4; i++) { t = prossimoTipo(t, zero); seq.push(t); }
    assert.deepEqual(seq, ['partenza', 'mano', 'top', null]);
  });

  test('salta partenza e top quando ce ne sono già 2', () => {
    const pieno = { partenza: 2, mano: 0, top: 2 };
    assert.equal(prossimoTipo(null, pieno), 'mano');
    assert.equal(prossimoTipo('mano', pieno), null);
    assert.equal(prossimoTipo('partenza', pieno), 'mano');
  });

  test('il vecchio tipo "piede" vale come mano', () => {
    assert.deepEqual(contaTipi([{ id: 'p1', tipo: 'piede' }, { id: 'p2', tipo: 'mano' }]), { partenza: 0, mano: 2, top: 0 });
    assert.equal(prossimoTipo('piede', { partenza: 0, mano: 0, top: 0 }), 'top');
    const s = { ...statoVuoto(), blocchi: [{ id: 'bx', nome: 'x', grado: '6A', tracciatore_id: 'u_marco', benchmark: false,
      prese: [{ id: 'p1', tipo: 'partenza' }, { id: 'p2', tipo: 'piede' }, { id: 'p3', tipo: 'top' }] }] };
    assert.deepEqual(deriva(s, ME).perId.get('bx').prese.map((p) => p.tipo), ['partenza', 'mano', 'top']);
  });

  test('validazione prese', () => {
    const p = (...tipi) => tipi.map((tipo, i) => ({ id: `p${i}`, tipo }));
    assert.equal(erroriPrese(p('partenza', 'top')).length, 0);
    assert.equal(erroriPrese(p('partenza', 'partenza', 'top', 'top', 'mano', 'mano')).length, 0);
    assert.equal(erroriPrese(p('mano', 'top')).length, 1);
    assert.equal(erroriPrese(p('partenza')).length, 1);
    assert.equal(erroriPrese(p('partenza', 'partenza', 'partenza', 'top')).length, 1);
    assert.deepEqual(contaTipi(p('mano', 'mano', 'top')), { partenza: 0, mano: 2, top: 1 });
    assert.ok(erroriBlocco({ nome: 'x', grado: '9A', prese: p('partenza', 'top') }).length === 1);
  });

  test('nome e grado facoltativi (si decidono dopo), obbligatori solo con un server vecchio', () => {
    const p = (...tipi) => tipi.map((tipo, i) => ({ id: `p${i}`, tipo }));
    assert.deepEqual(erroriBlocco({ nome: '', grado: '', prese: p('partenza', 'top') }), []);
    assert.equal(erroriBlocco({ nome: '', grado: '', prese: p('partenza', 'top') }, { nomeGradoFacoltativi: false }).length, 2);
    assert.equal(erroriBlocco({ nome: '', grado: '', prese: p('mano') }).length, 2, 'le prese restano obbligatorie');
    assert.ok(versioneAlmeno('1.2.0', '1.2.0'));
    assert.ok(versioneAlmeno('1.10.0', '1.2.0'));
    assert.ok(!versioneAlmeno('1.1.0', '1.2.0'));
    assert.ok(!versioneAlmeno(undefined, '1.2.0'), 'versione mancante = server vecchio');
  });

  test('ID e date', () => {
    const id = nuovoId('b');
    assert.match(id, /^b[a-z0-9]{12}$/);
    assert.notEqual(nuovoId('b'), id);
    assert.equal(oggiISO(new Date(2026, 0, 5, 23, 59)), '2026-01-05');
  });
});

function statoDemo() {
  return {
    ...statoVuoto(),
    utenti: [ME, ADMIN, { id: 'u_giulia', nome: 'Giulia', admin: false }],
    prese: [{ id: 'p1', x: 1, y: 1 }, { id: 'p2', x: 2, y: 2 }],
    blocchi: [
      { id: 'b1', nome: 'Gattopardo', grado: '6B', tracciatore_id: 'u_marco', prese: [{ id: 'p1', tipo: 'partenza' }, { id: 'p2', tipo: 'top' }], note: '', benchmark: false, creato_il: '2026-01-01T10:00:00Z' },
      { id: 'b2', nome: 'Micio Bench', grado: '7A', tracciatore_id: 'u_admin', prese: [{ id: 'p1', tipo: 'partenza' }, { id: 'p9', tipo: 'top' }], note: '', benchmark: true, creato_il: '2026-02-01T10:00:00Z' },
      { id: 'b3', nome: 'Fusa', grado: '5+', tracciatore_id: 'u_giulia', prese: [], note: '', benchmark: false, creato_il: '2026-03-01T10:00:00Z' },
    ],
    salite: [
      { id: 's1', utente_id: 'u_giulia', blocco_id: 'b1', data: '2026-01-02', flash: true, grado_proposto: '6B+', nota: '' },
      { id: 's2', utente_id: 'u_admin', blocco_id: 'b1', data: '2026-01-03', flash: false, grado_proposto: '6C', nota: '' },
      { id: 's3', utente_id: 'u_marco', blocco_id: 'b2', data: '2026-02-05', flash: false, grado_proposto: '6C', nota: '' },
      { id: 's4', utente_id: 'u_admin', blocco_id: 'b2', data: '2026-02-06', flash: false, grado_proposto: '6C', nota: '' },
    ],
    progetti: [{ utente_id: 'u_marco', blocco_id: 'b3', aggiunto_il: '2026-03-02' }],
  };
}

describe('aggiornamenti ottimistici', () => {
  const ora = '2026-12-19T10:00:00.000Z';
  const op = (action, dati) => ({ opId: 'o1', action, dati });

  test('createBlock aggiunge il blocco con me come tracciatore', () => {
    const s = applicaOp(statoDemo(), op('createBlock', { blocco: { id: 'bn', nome: 'Nuovo', grado: '6A', prese: [], note: '' } }), ME, ora);
    const b = s.blocchi.find((x) => x.id === 'bn');
    assert.equal(b.tracciatore_id, ME.id);
    assert.equal(b.creato_il, ora);
  });

  test('non muta lo stato di partenza', () => {
    const s0 = statoDemo();
    const copia = JSON.stringify(s0);
    applicaOp(s0, op('logSend', { salita: { id: 'sx', blocco_id: 'b3', data: '2026-12-19' } }), ME, ora);
    applicaOp(s0, op('deleteBlock', { id: 'b1' }), ME, ora);
    assert.equal(JSON.stringify(s0), copia);
  });

  test('logSend aggiunge la salita e toglie il progetto', () => {
    const s = applicaOp(statoDemo(), op('logSend', { salita: { id: 'sx', blocco_id: 'b3', data: '2026-12-19', flash: true } }), ME, ora);
    assert.equal(s.progetti.length, 0);
    assert.equal(s.salite.at(-1).utente_id, ME.id);
  });

  test('logSend ripetuto (salita già presente) toglie comunque il progetto', () => {
    let s = statoDemo();
    s = applicaOp(s, op('toggleProject', { blocco_id: 'b1', attivo: true }), ME, ora);
    s = applicaOp(s, op('logSend', { salita: { id: 's1', blocco_id: 'b1', data: '2026-01-02' } }), ME, ora);
    assert.equal(s.progetti.filter((p) => p.blocco_id === 'b1').length, 0);
    assert.equal(s.salite.filter((x) => x.id === 's1').length, 1);
  });

  test('permessi rispettati anche in locale', () => {
    const s0 = statoDemo();
    assert.equal(applicaOp(s0, op('deleteBlock', { id: 'b2' }), ME, ora), s0, 'benchmark altrui');
    assert.equal(applicaOp(s0, op('deleteBlock', { id: 'b3' }), ME, ora), s0, 'blocco altrui');
    assert.equal(applicaOp(s0, op('saveHolds', { prese: [] }), ME, ora), s0);
    assert.equal(applicaOp(s0, op('setBenchmark', { id: 'b1', benchmark: true }), ME, ora), s0);
    assert.equal(applicaOp(s0, op('deleteBlock', { id: 'b2' }), ADMIN, ora).blocchi.length, 2);
    assert.ok(puoModificare(s0.blocchi[0], ME));
    assert.ok(!puoModificare(s0.blocchi[1], ME));
    assert.ok(puoModificare(s0.blocchi[1], ADMIN));
  });

  test('toggleProject è idempotente', () => {
    let s = statoDemo();
    s = applicaOp(s, op('toggleProject', { blocco_id: 'b1', attivo: true }), ME, ora);
    s = applicaOp(s, op('toggleProject', { blocco_id: 'b1', attivo: true }), ME, ora);
    assert.equal(s.progetti.filter((p) => p.blocco_id === 'b1').length, 1);
    s = applicaOp(s, op('toggleProject', { blocco_id: 'b1', attivo: false }), ME, ora);
    assert.equal(s.progetti.filter((p) => p.blocco_id === 'b1').length, 0);
  });
});

describe('dati derivati', () => {
  test('conteggi, badge e grado proposto', () => {
    const der = deriva(statoDemo(), ME);
    const b1 = der.perId.get('b1');
    assert.equal(b1.nSalite, 2);
    assert.equal(b1.salitoDaMe, false);
    assert.equal(b1.nomeTracciatore, 'Marco');
    assert.deepEqual(b1.gradoProposto, { grado: '6C', n: 2 }, 'media di 6B+ e 6C arrotondata');
    const b2 = der.perId.get('b2');
    assert.equal(b2.gradoProposto, null, 'mai per i benchmark');
    assert.equal(b2.salitoDaMe, true);
    assert.equal(b2.preseMancanti, 1);
    assert.equal(der.perId.get('b3').progetto, true);
  });

  test('grado proposto: serve almeno 2 utenti, conta l\'ultima proposta di ognuno', () => {
    assert.equal(gradoMedioProposto([{ utente_id: 'a', data: '2026-01-01', grado_proposto: '6A' }]), null);
    const r = gradoMedioProposto([
      { id: '1', utente_id: 'a', data: '2026-01-01', grado_proposto: '8A' },
      { id: '2', utente_id: 'a', data: '2026-02-01', grado_proposto: '6A' },
      { id: '3', utente_id: 'b', data: '2026-01-05', grado_proposto: '6A' },
      { id: '4', utente_id: 'c', data: '2026-01-05', grado_proposto: '' },
    ]);
    assert.deepEqual(r, { grado: '6A', n: 2 });
  });

  test('filtri e ordinamenti', () => {
    const der = deriva(statoDemo(), ME);
    const nomi = (f) => filtraBlocchi(der.blocchi, { ...FILTRI_DEFAULT, ...f }).map((b) => b.id);
    assert.deepEqual(nomi({}), ['b3', 'b2', 'b1']);
    assert.deepEqual(nomi({ ordina: 'grado-su' }), ['b3', 'b1', 'b2']);
    assert.deepEqual(nomi({ ordina: 'grado-giu' }), ['b2', 'b1', 'b3']);
    assert.deepEqual(nomi({ testo: 'MICIO' }), ['b2']);
    assert.deepEqual(nomi({ testo: 'gàtto' }), ['b1']);
    assert.deepEqual(nomi({ gradoMin: '6A', gradoMax: '6C+' }), ['b1']);
    assert.deepEqual(nomi({ tracciatore: 'u_giulia' }), ['b3']);
    assert.deepEqual(nomi({ soloBenchmark: true }), ['b2']);
    assert.deepEqual(nomi({ stato: 'obiettivi' }), ['b3']);
    assert.deepEqual(nomi({ stato: 'saliti' }), ['b2']);
    assert.deepEqual(nomi({ stato: 'da-fare' }), ['b3', 'b1']);
    assert.deepEqual(nomi({ ordina: 'salite' }), ['b2', 'b1', 'b3']);
  });

  test('blocco senza grado: vale il grado proposto da chi lo sale (anche uno solo), in fondo se nessuno', () => {
    const s = statoDemo();
    s.blocchi.push(
      { id: 'b4', nome: '', grado: '', tracciatore_id: 'u_marco', prese: [], note: '', benchmark: false, creato_il: '2026-04-01T10:00:00Z' },
      { id: 'b5', nome: 'Nuovo', grado: '', tracciatore_id: 'u_marco', prese: [], note: '', benchmark: false, creato_il: '2026-05-01T10:00:00Z' },
    );
    s.salite.push({ id: 's9', utente_id: 'u_giulia', blocco_id: 'b5', data: '2026-05-02', flash: false, grado_proposto: '7A+', nota: '' });
    const der = deriva(s, ME);
    assert.equal(der.perId.get('b4').idxGrado, -1);
    assert.deepEqual(der.perId.get('b5').gradoProposto, { grado: '7A+', n: 1 });
    assert.equal(der.perId.get('b5').gradoEffettivo, '7A+');
    const ids = (f) => filtraBlocchi(der.blocchi, { ...FILTRI_DEFAULT, ...f }).map((b) => b.id);
    assert.deepEqual(ids({ ordina: 'grado-giu' }), ['b5', 'b2', 'b1', 'b3', 'b4'], 'senza grado in fondo');
    assert.deepEqual(ids({ ordina: 'grado-su' }), ['b3', 'b1', 'b2', 'b5', 'b4']);
    assert.ok(!ids({ gradoMax: '8C' }).includes('b4'), 'con un intervallo di gradi i "da definire" restano fuori');
    assert.ok(ids({}).includes('b4'));
  });

  test('progetti in apertura: hanno la loro sezione, negli obiettivi personali restano', () => {
    const s = statoDemo();
    s.blocchi.push({ id: 'b6', nome: '', grado: '', tracciatore_id: 'u_marco', prese: [], note: '', benchmark: false, in_apertura: true, creato_il: '2026-06-01T10:00:00Z' });
    s.progetti.push({ utente_id: 'u_marco', blocco_id: 'b6', aggiunto_il: '2026-06-02' });
    const der = deriva(s, ME);
    const ids = (f) => filtraBlocchi(der.blocchi, { ...FILTRI_DEFAULT, ...f }).map((b) => b.id);
    assert.ok(!ids({}).includes('b6'));
    assert.ok(!ids({ stato: 'da-fare' }).includes('b6'));
    assert.deepEqual(ids({ stato: 'in-apertura' }), ['b6']);
    assert.ok(ids({ stato: 'obiettivi' }).includes('b6'));
    const crea = (blocco) => applicaOp(statoDemo(), { opId: 'o1', action: 'createBlock', dati: { blocco } }, ME, '2026-12-20T10:00:00Z').blocchi.at(-1);
    assert.equal(crea({ id: 'bn1', nome: 'X', grado: '', prese: [] }).in_apertura, true, 'senza grado è per forza un progetto');
    assert.equal(crea({ id: 'bn2', nome: '', grado: '6A', prese: [] }).in_apertura, true, 'senza nome anche');
    assert.equal(crea({ id: 'bn3', nome: 'X', grado: '6A', prese: [], in_apertura: true }).in_apertura, true);
    assert.equal(crea({ id: 'bn4', nome: 'X', grado: '6A', prese: [] }).in_apertura, false);
  });

  test('progresso per grado: fatti sui disponibili, senza progetti in apertura', () => {
    const s = statoDemo();
    s.blocchi.push(
      { id: 'b7', nome: 'Altro 6B', grado: '6B', tracciatore_id: 'u_marco', prese: [], note: '', benchmark: false, creato_il: '2026-06-01T10:00:00Z' },
      { id: 'b8', nome: '', grado: '', tracciatore_id: 'u_marco', prese: [], note: '', benchmark: false, in_apertura: true, creato_il: '2026-06-02T10:00:00Z' },
      { id: 'b9', nome: 'Aperto', grado: '6B', tracciatore_id: 'u_marco', prese: [], note: '', benchmark: false, in_apertura: true, creato_il: '2026-06-03T10:00:00Z' },
    );
    const der = deriva(s, ADMIN);
    assert.deepEqual(progressoPerGrado(der, 'u_admin'), [
      { grado: '5+', fatti: 0, disponibili: 1 },
      { grado: '6B', fatti: 1, disponibili: 2 },
      { grado: '7A', fatti: 1, disponibili: 1 },
    ]);
    assert.deepEqual(progressoPerGrado(der, 'u_admin', { soloBenchmark: true }), [{ grado: '7A', fatti: 1, disponibili: 1 }]);
  });

  test('statistiche utente', () => {
    const der = deriva(statoDemo(), ADMIN);
    const st = statisticheUtente(der, 'u_admin');
    assert.equal(st.nBlocchi, 2);
    assert.equal(st.nBenchmark, 1);
    assert.equal(st.gradoMax, '7A');
    assert.deepEqual(st.perGrado.map((x) => [x.grado, x.n]), [['6B', 1], ['7A', 1]]);
    assert.deepEqual(st.benchmarkPerGrado.map((x) => [x.grado, x.benchmark]), [['7A', 1]]);
    assert.equal(st.salite[0].id, 's4', 'storico dal più recente');
    assert.equal(st.tracciati, 1);
    assert.equal(GRADI.length, 21);
  });
});

describe('ripetizioni', () => {
  test('la prima salita di ognuno non è una ripetizione, le altre sì; a parità di giorno lo è quella coi tentativi', () => {
    const r = segnaRipetizioni([
      { id: 'zz', utente_id: 'a', data: '2026-03-01', tentativi: 2 },
      { id: 'aa', utente_id: 'a', data: '2026-03-01', flash: true },
      { id: 'bb', utente_id: 'b', data: '2026-02-01' },
      { id: 'cc', utente_id: 'a', data: '2026-04-01', tentativi: 5 },
      { id: 'dd', utente_id: 'b', data: '2026-01-15' },
    ]);
    assert.deepEqual(Object.fromEntries(r.map((x) => [x.id, x.ripetizione])), { dd: false, bb: true, aa: false, zz: true, cc: true });
  });

  test('statistiche: ogni blocco conta una volta (flash dalla prima), il diario vede tutte le salite', () => {
    const s = statoDemo();
    s.salite.push(
      { id: 's5', utente_id: 'u_giulia', blocco_id: 'b1', data: '2026-05-01', flash: false, grado_proposto: '', nota: '', tentativi: 3 },
      { id: 's6', utente_id: 'u_giulia', blocco_id: 'b1', data: '2026-06-01', flash: false, grado_proposto: '', nota: '', tentativi: 1 },
    );
    const der = deriva(s, ME);
    const b1 = der.perId.get('b1');
    assert.equal(b1.nSalite, 2, 'chi l\'ha salito: persone, non salite');
    assert.deepEqual(b1.gradoProposto, { grado: '6C', n: 2 }, 'le ripetizioni senza proposta non cambiano il voto');
    const st = statisticheUtente(der, 'u_giulia');
    assert.equal(st.nBlocchi, 1);
    assert.equal(st.nFlash, 1);
    assert.deepEqual(st.salite.map((x) => [x.id, x.ripetizione]), [['s6', true], ['s5', true], ['s1', false]]);
  });

  test('segnare una ripetizione in locale: tentativi salvati, niente flash', () => {
    const op = { opId: 'o1', action: 'logSend', dati: { salita: { id: 'sr', blocco_id: 'b1', data: '2026-06-01', flash: true, tentativi: '4' } } };
    const sl = applicaOp(statoDemo(), op, { id: 'u_giulia', nome: 'Giulia', admin: false }, '2026-06-01T10:00:00Z').salite.find((x) => x.id === 'sr');
    assert.equal(sl.tentativi, 4);
    assert.equal(sl.flash, false);
  });

  test('testo dei tentativi', () => {
    assert.deepEqual([1, 2, 4, 5, null].map(testoTentativi), ['al primo colpo', '2 tentativi', '4 tentativi', '5+ tentativi', '']);
  });
});

describe('training', () => {
  test("fasi del tabata: preparazione, lavoro/riposo, niente riposo dopo l'ultimo round", () => {
    const f = fasiTabata({ lavoro: 30, riposo: 15, round: 3, preparazione: 5 });
    assert.deepEqual(f.map((x) => `${x.tipo}:${x.durata}:${x.round}`), [
      'preparazione:5:0', 'lavoro:30:1', 'riposo:15:1', 'lavoro:30:2', 'riposo:15:2', 'lavoro:30:3',
    ]);
    assert.equal(durataTabata({ lavoro: 20, riposo: 10, round: 8, preparazione: 10 }), 240);
    assert.deepEqual(fasiTabata({ lavoro: 10, riposo: 0, round: 2, preparazione: 0 }).map((x) => x.tipo), ['lavoro', 'lavoro']);
  });

  test('impostazioni fuori dai limiti o non numeriche vengono corrette', () => {
    assert.deepEqual(normalizzaTabata({ lavoro: 2, riposo: -5, round: 999, preparazione: 'x' }), { lavoro: 5, riposo: 0, round: 50, preparazione: 10 });
  });

  test("proposta: un po' sotto il tuo massimo, prima i blocchi che conosci", () => {
    const s = statoDemo();
    const mk = (id, grado, extra = {}) => ({ id, nome: id, grado, tracciatore_id: 'u_marco', prese: [{ id: 'p1', tipo: 'partenza' }], note: '', benchmark: false, creato_il: '2026-01-01T00:00:00Z', ...extra });
    s.blocchi = [mk('a6A', '6A'), mk('a6B', '6B'), mk('a6C', '6C'), mk('a7A', '7A'), mk('a7B', '7B'), mk('aperto', '6B', { in_apertura: true })];
    s.salite = [{ id: 's1', utente_id: 'u_marco', blocco_id: 'a7A', data: '2026-01-02', flash: false, grado_proposto: '' },
      { id: 's2', utente_id: 'u_marco', blocco_id: 'a6B', data: '2026-01-02', flash: false, grado_proposto: '' }];
    const der = deriva(s, ME);
    const { blocchi, riferimento } = proponiTraining(der, 'u_marco', 2, () => 0.5);
    assert.equal(riferimento, '7A');
    assert.deepEqual(blocchi.map((b) => b.id).sort(), ['a6B', 'a6C'], 'intorno a 2 gradi sotto il massimo (6C) e il 6B già fatto; niente 7A né progetti');
    // senza salite: si parte dal grado più comune
    const nessuno = proponiTraining(der, 'u_giulia', 3, () => 0.5);
    assert.equal(nessuno.blocchi.length, 3);
    assert.ok(nessuno.blocchi.every((b) => !b.in_apertura));
  });
});
