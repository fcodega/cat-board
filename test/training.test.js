// Logica della sezione Training: fasce, piano della settimana, sedute, dita.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  GRADI, deriva, statoVuoto, applicaOp, segnaRipetizioni, fasciaPerMe, gradiDellaFascia, testoLivello, DELTA_LIMITE,
  pianoOggi, lunediDi, giorniTra, componiSeduta, versioneConsigliata, termometroSolito, protocolliDita, percentualeTest,
  filtraBlocchi, FILTRI_DEFAULT, cicloDi, PENDENZA, sedutaDaSalvare,
  PRE_RISCALDAMENTO, RECUPERO_FINE_RISCALDAMENTO, recuperoRiscaldamento, prossimoRiscaldamento,
} from '../js/logica.js';

const ME = { id: 'u_me', nome: 'Io', admin: false };
const livelloDi = (limite, sd = 0.5) => ({ theta: limite - DELTA_LIMITE, sd, limite, punteggio: Math.round(1000 + 50 * (limite - 16)), provvisorio: false });
const seq = (s) => { let x = s; return () => { x = (x * 16807) % 2147483647; return x / 2147483647; }; };

describe('fasce e livello', () => {
  test('pendenza 1,1: ogni grado in più divide per 3 le quote di chiudere al primo tentativo', () => {
    assert.ok(Math.abs(Math.exp(PENDENZA) - 3) < 1e-9, `pendenza ${PENDENZA}`);
  });

  test('per un limite di 7A+: volume fino al 6C, duro 6C+–7A, limite 7A+–7B', () => {
    const l = livelloDi(11);
    assert.deepEqual(gradiDellaFascia(l, 'volume').slice(-2), ['6B+', '6C']);
    assert.deepEqual(gradiDellaFascia(l, 'duro'), ['6C+', '7A']);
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
    const fatti = r.principale.filter((id) => per(id).salitoDaMe && !r.riscaldamento.includes(id)).map((id) => per(id).ultimaMia);
    assert.deepEqual(fatti, [...fatti].sort());
  });

  test('Ripetizioni con pochi blocchi: il riscaldamento resta; i suoi blocchi si rifanno solo in fondo, se ne mancano', () => {
    for (const quanti of [8, 3]) {
      const pochi = blocchi.filter((b) => GRADI.indexOf(b.grado) <= GRADI.indexOf('5+')).slice(0, quanti);
      const d3 = deriva({ ...s, blocchi: pochi, salite: salite.filter((x) => pochi.some((b) => b.id === x.blocco_id)) }, ME);
      const r = componiSeduta({ tipo: 'A', der: d3, livello: s.livello, caso: seq(5) });
      assert.equal(r.riscaldamento.length, Math.min(5, pochi.length), `${quanti} blocchi, riscaldamento: ${r.riscaldamento}`);
      assert.ok(r.principale.length >= 1, `${quanti} blocchi: parte principale vuota`);
      const primoRifatto = r.principale.findIndex((id) => r.riscaldamento.includes(id));
      assert.ok(primoRifatto === -1 || r.principale.slice(primoRifatto).every((id) => r.riscaldamento.includes(id)), `${quanti} blocchi: prima quelli nuovi`);
      if (quanti === 8) assert.ok(primoRifatto > 0, 'con 8 blocchi ce ne sono di nuovi da fare prima');
    }
  });

  test('niente termometro: finito il riscaldamento non si rifà nessun blocco', () => {
    // Era il blocco rifatto più volte, a parità il più facile: quasi sempre il primo del riscaldamento
    for (const tipo of ['A', 'B', 'C']) assert.ok(!('termometro' in componiSeduta({ tipo, der, livello: s.livello, caso: seq(4) })), tipo);
  });

  test('Progetti: anche tutti i progetti 🚧 in apertura, coi più nuovi in cima; non quelli già chiusi né senza prese', () => {
    const pr = (id, extra) => ({ id, nome: '', grado: '', tracciatore_id: 'x', prese: [{ id: 'p', tipo: 'top' }], note: '', creato_il: '2026-12-01T10:00:00Z', benchmark: false, in_apertura: true, ...extra });
    const conProgetti = {
      ...s,
      blocchi: [...blocchi, pr('gen1', { creato_il: '2026-12-20T10:00:00Z' }), pr('gen2', { creato_il: '2026-12-21T10:00:00Z' }), pr('aperto6c', { nome: 'Aperto', grado: '6C' }), pr('senza-prese', { prese: [] }), pr('chiuso')],
      salite: [...salite, { id: 'sx', utente_id: ME.id, blocco_id: 'chiuso', data: '2026-12-22', tipo: 'prima' }],
    };
    const d2 = deriva(conProgetti, ME);
    for (const versione of ['piena', 'stanco']) {
      const r = componiSeduta({ tipo: 'B', versione, der: d2, livello: s.livello, caso: seq(2) });
      assert.deepEqual(r.progetti, ['gen2', 'gen1', 'aperto6c'], versione);
      assert.ok(r.principale.length && r.principale.every((id) => !d2.perId.get(id).in_apertura), 'i blocchi al limite restano, senza doppioni');
    }
    assert.deepEqual(componiSeduta({ tipo: 'A', der: d2, livello: s.livello, caso: seq(2) }).progetti, []);
  });

  test('progetti senza grado: per te sono oltre, anche se il server li stima 6C (è solo il punto di partenza)', () => {
    // Se fossero facili li avresti già chiusi: mai fascia volume, mai nel riscaldamento né nella parte principale
    const pr = (id, extra) => ({ id, nome: '', grado: '', tracciatore_id: 'x', prese: [{ id: 'p', tipo: 'top' }], note: '', creato_il: '2026-12-01T10:00:00Z', benchmark: false, in_apertura: true, ...extra });
    const altro = { id: 'u_altro', nome: 'Altro', admin: false };
    const st = {
      ...s,
      utenti: [ME, altro],
      livello: livelloDi(11), // limite 7A+: un 6C per lui è volume
      blocchi: [...blocchi, pr('gen1'), pr('gen2', { nome: 'Gen 2' }), pr('votato')],
      salite: [...salite, { id: 'sv', utente_id: altro.id, blocco_id: 'votato', data: '2026-12-22', tipo: 'prima', grado_proposto: '7A' }],
      difficolta: { gen1: [8, 3], gen2: [8, 3] },
    };
    const d2 = deriva(st, ME);
    assert.deepEqual(['gen1', 'gen2'].map((id) => d2.perId.get(id).fascia), ['oltre', 'oltre']);
    assert.equal(d2.perId.get('votato').fascia, 'duro', 'col grado proposto da chi l\'ha salito vale quello');
    assert.equal(deriva({ ...st, livello: null }, ME).perId.get('gen1').fascia, null, 'senza livello nessuna fascia, come gli altri');
    for (const tipo of ['A', 'B', 'C', 'S']) {
      for (let seme = 1; seme <= 8; seme++) {
        const r = componiSeduta({ tipo, der: d2, livello: st.livello, caso: seq(seme) });
        const dentro = [...r.riscaldamento, ...r.principale].filter((id) => id.startsWith('gen'));
        assert.deepEqual(dentro, [], `${tipo}, seme ${seme}`);
        if (tipo === 'B') assert.ok(r.progetti.includes('gen1') && r.progetti.includes('gen2'), 'restano tra i progetti 🚧');
      }
    }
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

// Storia di sedute che comincia n settimane prima del lunedì di oggi (domenica 27/12/2026, lunedì 21/12)
const lunediFa = (n) => new Date(Date.UTC(2026, 11, 21) - n * 7 * 864e5).toISOString().slice(0, 10);
const storia = (n) => [{ data: lunediFa(n), tipo: 'B', dita: '' }];

describe('cicli di 16 settimane: forza, potenza, resistenza', () => {
  const oggi = '2026-12-27';
  test('8 settimane di forza, 4 di potenza, 4 di resistenza, poi di nuovo forza col test', () => {
    assert.equal(cicloDi(storia(0), oggi).fase, 'forza');
    assert.equal(cicloDi(storia(7), oggi).fase, 'forza');
    assert.equal(cicloDi(storia(5), oggi).cicloInFase, 1, 'secondo ciclo di forza');
    assert.equal(cicloDi(storia(8), oggi).fase, 'potenza');
    assert.equal(cicloDi(storia(12), oggi).fase, 'resistenza');
    const nuovo = cicloDi(storia(16), oggi);
    assert.equal(nuovo.fase, 'forza');
    assert.equal(nuovo.inizioMacro, '2026-12-21');
    assert.equal(cicloDi([], oggi).settimanaCiclo, 1);
    assert.equal(cicloDi(storia(11), oggi).scarico, true, 'l\'ultima settimana di ogni ciclo è di scarico');
  });

  test('il piano dice la fase; con 2 sedute le dita prima dei Progetti sono facoltative, solo nella forza', () => {
    const due = pianoOggi({ profilo: { sedute_settimana: 2 }, sedute: [], oggi: '2026-12-21' });
    assert.equal(due.tipo, 'B');
    assert.equal(due.fase, 'forza');
    assert.equal(due.dita, true);
    assert.equal(due.ditaFacoltative, true);
    const tre = pianoOggi({ profilo: { sedute_settimana: 3 }, sedute: [], oggi: '2026-12-21' });
    assert.equal(tre.dita, false, 'con 3 sedute le dita ci sono già alle Ripetizioni e alla Sfida');
    const potenza = pianoOggi({ profilo: { sedute_settimana: 2 }, sedute: [{ data: '2026-10-19', tipo: 'A' }], oggi: '2026-12-21' });
    assert.equal(potenza.fase, 'potenza');
    assert.equal(potenza.dita, false);
  });
});

describe('dita', () => {
  const oggi = '2026-12-27';
  const testForte = [{ tipo: 'sosp20', data: '2026-12-10', peso_corpo: 70, zavorra: 14 }];
  const atleta = { anni_arrampicata: 3 };
  test('sotto il 6B niente trave; dal 6B ripetute e test; il pan Güllich dal 7A con 2 anni', () => {
    assert.deepEqual(protocolliDita({ livello: livelloDi(5), oggi }).proposti, []);
    const da6b = protocolliDita({ livello: livelloDi(6), oggi, tipo: 'A' });
    assert.deepEqual(da6b.proposti, ['test-sosp20', 'bm1000-rip']);
    const forte = protocolliDita({ livello: livelloDi(10.2), profilo: atleta, test: testForte, oggi, tipo: 'A', soloRequisiti: true });
    assert.equal(forte.requisiti['campus-3'].ok, true);
    assert.equal(forte.percentuale, 120);
    assert.equal(forte.zavorraMax, 1.5, '85% di 84 kg = 71,4 → +1,5 kg sul peso del corpo');
    const novellino = protocolliDita({ livello: livelloDi(10.2), profilo: { anni_arrampicata: 1 }, oggi, soloRequisiti: true });
    assert.equal(novellino.requisiti['campus-3'].ok, false);
    const ragazzo = protocolliDita({ livello: livelloDi(11), profilo: { anni_arrampicata: 3, anno_nascita: 2010 }, oggi, soloRequisiti: true });
    assert.equal(ragazzo.requisiti['campus-3'].ok, false, 'pan Güllich solo da adulti');
  });

  test('forza: sospensioni massime prima di Ripetizioni e Sfida, mai il pan Güllich anche se è sbloccato', () => {
    for (const tipo of ['A', 'C']) {
      const p = protocolliDita({ livello: livelloDi(11), profilo: atleta, test: testForte, sedute: storia(1), oggi, tipo });
      assert.equal(p.proposti[0], 'bm1000-max', tipo);
      assert.equal(p.momento, 'prima');
      assert.ok(!p.proposti.some((id) => id.startsWith('campus')), tipo);
    }
  });

  test('sospensioni massime: serie 3-4-4 nel ciclo, carico 85% nel primo ciclo e 90% nel secondo', () => {
    const dose = (n) => protocolliDita({ livello: livelloDi(11), profilo: atleta, test: testForte, sedute: storia(n), oggi, tipo: 'C' }).dose;
    assert.equal(dose(0).serie, 3);
    assert.equal(dose(1).serie, 4);
    assert.equal(dose(2).serie, 4);
    assert.equal(dose(1).percentuale, 85);
    assert.equal(dose(1).zavorra, 1.5);
    assert.equal(dose(5).percentuale, 90);
    assert.equal(dose(5).zavorra, 5.5, '90% di 84 kg = 75,6 → +5,5 kg');
  });

  test('potenza: pan Güllich prima delle Ripetizioni, mai prima della Sfida; lì sospensioni ridotte a 2 serie', () => {
    const a = protocolliDita({ livello: livelloDi(11), profilo: atleta, test: testForte, sedute: storia(8), oggi, tipo: 'A' });
    assert.equal(a.proposti[0], 'campus-3');
    const c = protocolliDita({ livello: livelloDi(11), profilo: atleta, test: testForte, sedute: storia(8), oggi, tipo: 'C' });
    assert.equal(c.proposti[0], 'bm1000-max');
    assert.ok(!c.proposti.some((id) => id.startsWith('campus')));
    assert.equal(c.dose.serie, 2);
    assert.equal(protocolliDita({ livello: livelloDi(9), profilo: atleta, test: testForte, sedute: storia(8), oggi, tipo: 'A' }).proposti[0], 'campus-piedi', 'al 6C+ il pan Güllich coi piedi');
    const senzaCampus = protocolliDita({ livello: livelloDi(9), profilo: { anni_arrampicata: 0 }, test: testForte, sedute: storia(8), oggi, tipo: 'A' });
    assert.equal(senzaCampus.proposti[0], 'bm1000-max', 'senza pan Güllich si continua con la forza');
  });

  test('resistenza: ripetute del Beastmaker 2000 in fondo alle Ripetizioni; prima della Sfida sospensioni ridotte', () => {
    const a = protocolliDita({ livello: livelloDi(11), profilo: atleta, test: testForte, sedute: storia(12), oggi, tipo: 'A' });
    assert.equal(a.momento, 'dopo');
    assert.equal(a.proposti[0], 'bm2000-rip');
    assert.ok(!a.proposti.includes('bm1000-max'), 'mai forza e ripetute che pompano nello stesso giorno');
    const facile = protocolliDita({ livello: livelloDi(8), test: [{ tipo: 'sosp20', data: '2026-12-10', peso_corpo: 70, zavorra: 0 }], sedute: storia(12), oggi, tipo: 'A' });
    assert.deepEqual(facile.proposti, ['bm1000-rip']);
    const c = protocolliDita({ livello: livelloDi(11), profilo: atleta, test: testForte, sedute: storia(12), oggi, tipo: 'C' });
    assert.equal(c.momento, 'prima');
    assert.equal(c.dose.serie, 2);
  });

  test('prima dei Progetti (2 sedute): solo sospensioni massime, 2–3 serie', () => {
    const b = protocolliDita({ livello: livelloDi(11), profilo: atleta, test: testForte, sedute: storia(0), oggi, tipo: 'B' });
    assert.deepEqual(b.proposti, ['bm1000-max']);
    assert.equal(b.dose.serie, 2);
    assert.equal(protocolliDita({ livello: livelloDi(11), profilo: atleta, test: testForte, sedute: storia(1), oggi, tipo: 'B' }).dose.serie, 3);
    assert.deepEqual(protocolliDita({ livello: livelloDi(11), test: [{ tipo: 'sosp20', data: '2026-12-10', peso_corpo: 70, zavorra: -5 }], sedute: storia(1), oggi, tipo: 'B' }).proposti, [], 'senza sospensioni massime niente dita prima dei Progetti');
  });

  test('il test si rifà all\'inizio di ogni ciclo di 16 settimane', () => {
    const vecchio = [{ tipo: 'sosp20', data: '2026-11-01', peso_corpo: 70, zavorra: 14 }];
    assert.equal(protocolliDita({ livello: livelloDi(11), test: vecchio, sedute: storia(16), oggi, tipo: 'A' }).proposti[0], 'test-sosp20');
    assert.equal(protocolliDita({ livello: livelloDi(11), test: vecchio, sedute: storia(10), oggi, tipo: 'C' }).proposti[0], 'bm1000-max', 'a metà ciclo no');
    const fatto = [{ tipo: 'sosp20', data: '2026-12-21', peso_corpo: 70, zavorra: 14 }];
    assert.equal(protocolliDita({ livello: livelloDi(11), test: fatto, sedute: storia(16), oggi, tipo: 'A' }).proposti[0], 'bm1000-max');
  });

  test('al massimo 2 sedute di dita in 7 giorni, 48 ore tra due; dopo il pan Güllich 72 ore', () => {
    const l = livelloDi(11);
    assert.match(protocolliDita({ livello: l, sedute: [{ data: '2026-12-22', dita: 'bm1000-rip' }, { data: '2026-12-25', dita: 'pinza' }], oggi }).motivo, /2 sedute/);
    assert.match(protocolliDita({ livello: l, sedute: [{ data: '2026-12-26', dita: 'bm1000-rip' }], oggi }).motivo, /48 ore/);
    assert.match(protocolliDita({ livello: l, sedute: [{ data: '2026-12-25', dita: 'campus-3' }], oggi }).motivo, /72 ore/);
    const dopoCampus = protocolliDita({ livello: l, profilo: { anni_arrampicata: 5 }, sedute: [...storia(8), { data: '2026-12-23', dita: 'campus-3' }], oggi, tipo: 'A' });
    assert.equal(dopoCampus.motivo, '');
    assert.ok(!dopoCampus.proposti.some((id) => id.startsWith('campus')), 'pan Güllich una volta a settimana');
  });

  test('con un infortunio niente dita', () => {
    assert.match(protocolliDita({ livello: livelloDi(11), profilo: { infortunio_attuale: 'gomito' }, oggi }).motivo, /infortunio/);
  });
});

describe('riscaldamento: recupero tra i blocchi e pre-riscaldamento', () => {
  const blocco = (g) => ({ id: g, d: GRADI.indexOf(g) });

  test('il recupero cresce con la difficoltà del blocco appena fatto, per chi ha limite 7A+', () => {
    const l = livelloDi(11);
    assert.equal(recuperoRiscaldamento({ b: blocco('6A'), livello: l }), 45);
    assert.equal(recuperoRiscaldamento({ b: blocco('6B+'), livello: l }), 90);
    assert.equal(recuperoRiscaldamento({ b: blocco('6C'), livello: l }), 150);
  });

  test('senza grado 90 s; senza livello si parte da un limite di 6B, come nella seduta', () => {
    assert.equal(recuperoRiscaldamento({ b: { id: 'x', d: null }, livello: livelloDi(11) }), 90);
    assert.equal(recuperoRiscaldamento({ b: blocco('4+'), livello: null }), 45);
    assert.equal(recuperoRiscaldamento({ b: blocco('5'), livello: null }), 90);
    assert.equal(recuperoRiscaldamento({ b: blocco('6A+'), livello: null }), 150);
    assert.equal(RECUPERO_FINE_RISCALDAMENTO, 240);
  });

  test('il prossimo è il primo non fatto dopo questo, poi da capo; nessuno se sono tutti fatti', () => {
    assert.equal(prossimoRiscaldamento(['a', 'b', 'c'], ['a'], 'a'), 'b');
    assert.equal(prossimoRiscaldamento(['a', 'b', 'c'], ['a', 'c'], 'c'), 'b');
    assert.equal(prossimoRiscaldamento(['a', 'b', 'c'], ['b'], 'b'), 'c');
    assert.equal(prossimoRiscaldamento(['a'], ['a'], 'a'), null);
  });

  test('pre-riscaldamento: 7 voci, trazioni e scapole ai maniglioni del Beastmaker, elastico', () => {
    assert.deepEqual(PRE_RISCALDAMENTO.map((x) => x.id), ['saltelli', 'mobilita', 'elastico', 'scapole', 'trazioni', 'piegamenti', 'dita']);
    const per = (id) => PRE_RISCALDAMENTO.find((x) => x.id === id);
    assert.match(per('trazioni').testo, /maniglioni/);
    assert.match(per('scapole').testo, /maniglioni/);
    assert.match(per('elastico').testo, /[Ee]lastico/);
    assert.ok(PRE_RISCALDAMENTO.every((x) => x.testo && x.dose), 'ognuna ha testo e dose');
  });
});

describe('salvataggio della seduta', () => {
  const base = {
    id: 'q1', utente_id: 'u_me', data: '2026-12-29', inizio: Date.parse('2026-12-29T17:00:00Z'), tipo: 'B', versione: 'piena',
    forma: 4, termometro: null, riscaldati: [], esiti: {}, dita: 'bm1000-max', ditaFatta: false,
  };

  test('a fine seduta: blocchi segnati, dita solo se fatte, durata da quando è iniziata', () => {
    const fine = Date.parse('2026-12-29T18:30:00Z');
    assert.deepEqual(sedutaDaSalvare({ ...base, esiti: { b1: { ok: true, tentativi: 3 }, b2: { ok: false, tentativi: 5 } } }, fine), {
      id: 'q1', data: '2026-12-29', tipo: 'B', versione: 'piena', forma: 4, termometro: '', dita: '', blocchi: 2, durata_min: 90, note: '',
    });
    assert.equal(sedutaDaSalvare({ ...base, ditaFatta: true }, fine).dita, 'bm1000-max');
    assert.equal(sedutaDaSalvare(base, fine).blocchi, 0, 'anche senza blocchi, se la chiudi tu');
  });

  test('rimasta aperta fino al giorno dopo: si salva senza durata se hai fatto qualcosa, altrimenti niente', () => {
    assert.equal(sedutaDaSalvare(base, null), null);
    const r = sedutaDaSalvare({ ...base, riscaldati: ['b1'] }, null);
    assert.equal(r.data, '2026-12-29');
    assert.equal(r.durata_min, '');
    assert.equal(sedutaDaSalvare({ ...base, ditaFatta: true }, null).dita, 'bm1000-max');
    assert.equal(sedutaDaSalvare({ ...base, esiti: { b1: { ok: true, tentativi: 1 } } }, null).blocchi, 1);
  });
});
