// Schede degli attrezzi: disegni dei Beastmaker e problemi del pan Güllich.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  BEASTMAKER, preseBeastmaker, svgBeastmaker, SCHEDE_BM, CAMPUS, PROBLEMI_CAMPUS, problemiCampus, sedutaCampus, svgCampus,
  testoPassi, nomeListello, CAMPUS_BLOCCATI, problemaCampus,
} from '../js/attrezzi.js';
import { PROTOCOLLI } from '../js/logica.js';

describe('Beastmaker', () => {
  for (const modello of [1000, 2000]) {
    test(`${modello}: prese dentro la tavola, id unici, copie a specchio simmetriche`, () => {
      const prese = preseBeastmaker(modello);
      assert.equal(new Set(prese.map((p) => p.id)).size, prese.length);
      for (const p of prese) {
        assert.ok(p.x0 >= 0 && p.x1 <= 1 && p.x0 < p.x1, `${p.id} x`);
        if (p.tipo !== 'alto') assert.ok(p.y0 > 0 && p.y1 < 1 && p.y0 < p.y1, `${p.id} y`);
      }
      for (const p of prese.filter((x) => x.lato === 'dx')) {
        const sx = prese.find((x) => x.id === p.id.slice(0, -1));
        assert.ok(Math.abs(p.x0 - (1 - sx.x1)) < 1e-9 && Math.abs(p.x1 - (1 - sx.x0)) < 1e-9);
      }
    });
  }

  test('numeri di Feehally: 1000 da 1 a 10, 2000 da 1 a 9, ognuno una volta sola', () => {
    const numeri = (m) => BEASTMAKER[m].prese.filter((p) => p.num).map((p) => p.num).sort((a, b) => a - b);
    assert.deepEqual(numeri(1000), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    assert.deepEqual(numeri(2000), [1, 2, 3, 4, 5, 6, 7, 8, 9]);
  });

  test('ogni scheda usa prese che esistono su quel Beastmaker, e ogni protocollo ha la sua scheda', () => {
    for (const [id, scheda] of Object.entries(SCHEDE_BM)) {
      assert.ok(PROTOCOLLI[id], id);
      const ids = new Set(BEASTMAKER[scheda.modello].prese.map((p) => p.id));
      for (const e of scheda.esercizi) for (const presa of e.prese) assert.ok(ids.has(presa), `${id}: ${presa}`);
    }
    for (const id of ['test-sosp20', 'bm1000-rip', 'bm1000-max', 'bm2000-rip', 'abrahangs', 'trazioni-braccio']) assert.ok(SCHEDE_BM[id], id);
  });

  test('il test e le sospensioni massime usano la tacca da 20 mm del 1000 (presa 4)', () => {
    const c1 = BEASTMAKER[1000].prese.find((p) => p.id === 'C1');
    assert.equal(c1.num, 4);
    assert.match(c1.nome, /20 mm/);
    assert.deepEqual(SCHEDE_BM['test-sosp20'].esercizi[0].prese, ['C1']);
  });

  test('sospensioni massime: seconda presa a 3 dita aperte sullo stesso 20 mm', () => {
    const es = SCHEDE_BM['bm1000-max'].esercizi;
    assert.equal(es.length, 2);
    assert.deepEqual(es[1].prese, ['C1']);
    assert.match(es[1].titolo, /3 dita/);
    assert.match(PROTOCOLLI['bm1000-max'].istruzioni.join(' '), /avvicinamento/);
    assert.match(PROTOCOLLI['bm1000-max'].istruzioni.join(' '), /un quarto/, 'regola di stop di López');
  });

  test('ripetute del 2000 a braccia distese, bidita a mano aperta, livelli a tempi fissi', () => {
    const s2 = SCHEDE_BM['bm2000-rip'];
    assert.match(s2.braccia, /^Braccia distese/);
    assert.ok(s2.esercizi.filter((e) => /Due dita/.test(e.titolo)).every((e) => /aperta/.test(e.titolo)));
    assert.match(s2.difficile, /senza cedere/);
  });

  test('schede nuove: Abrahangs (facoltativi) e tirate a un braccio sul 15 mm del 2000', () => {
    assert.equal(PROTOCOLLI.abrahangs.facoltativo, true);
    assert.equal(SCHEDE_BM.abrahangs.modello, 1000);
    assert.match(PROTOCOLLI.abrahangs.istruzioni.join(' '), /6 ore/);
    assert.equal(SCHEDE_BM['trazioni-braccio'].modello, 2000);
    assert.deepEqual(SCHEDE_BM['trazioni-braccio'].esercizi[0].prese, ['C1']);
    assert.match(BEASTMAKER[2000].prese.find((x) => x.id === 'C1').nome, /15 mm/);
  });

  test('nel disegno si accendono la presa e la sua gemella', () => {
    const svg = svgBeastmaker(1000, ['C1']);
    assert.equal((svg.match(/accesa/g) || []).length, 2);
    assert.equal((svgBeastmaker(1000, ['B4']).match(/accesa/g) || []).length, 1, 'la presa centrale è una sola');
  });
});

describe('pan Güllich', () => {
  const valido = /^[SDM][1-5]$/;
  test('profondità confermate: sinistra 3, centrali 2, destra 1 cm', () => {
    assert.deepEqual(CAMPUS.profondita, { S: 3, D: 1, M: 2 });
  });

  test('i problemi usano listelli che esistono e partono a due mani', () => {
    for (const p of PROBLEMI_CAMPUS) {
      const sfalsata = p.passi[0][2]?.partenza && p.passi[1][2]?.partenza && p.passi[0][0] !== p.passi[1][0];
      assert.ok(p.passi[0][0] === 'B' || sfalsata, `${p.id} parte a due mani, insieme o sfalsate`);
      for (const [mano, presa] of p.passi) {
        assert.ok(['B', 'L', 'R'].includes(mano), p.id);
        assert.match(presa, valido, `${p.id}: ${presa}`);
      }
      assert.ok(PROTOCOLLI[p.protocollo], p.id);
    }
  });

  test('mai sui listelli da 1 cm; il 3 cm solo a sinistra, il 2 cm sui centrali', () => {
    for (const prot of ['campus-piedi', 'campus-3', 'campus-2']) {
      for (const p of problemiCampus(prot, 20)) {
        assert.ok(p.passi.every(([, presa]) => presa[0] !== 'D'), `${p.id} usa la destra da 1 cm`);
        if (prot !== 'campus-2') assert.ok(p.passi.every(([, presa]) => presa[0] === 'S'), `${p.id} deve stare sul 3 cm`);
      }
    }
    assert.ok(problemiCampus('campus-2', 20).some((p) => p.passi.some(([, presa]) => presa[0] === 'M')));
  });

  test('i problemi si sbloccano col livello; il doppio corto dal 7B, quello lungo dal 7C', () => {
    assert.equal(problemiCampus('campus-3', 9).length, 0);
    const a7a = problemiCampus('campus-3', 10).map((p) => p.id);
    assert.ok(a7a.includes('gradini') && !a7a.includes('doppio'));
    assert.ok(problemiCampus('campus-3', 12).some((p) => p.id === 'doppio'));
    assert.deepEqual(problemaCampus('doppio').passi.map(([, l]) => l), ['S1', 'S2'], 'dal 7B solo S1 → S2');
    assert.ok(!problemiCampus('campus-3', 13).some((p) => p.id === 'doppio-lungo'));
    assert.deepEqual(problemaCampus('doppio-lungo').passi.map(([, l]) => l), ['S1', 'S3']);
    assert.equal(problemaCampus('doppio-lungo').minimo, 14);
  });

  test('esercizi di oggi: scale sfalsate, lanci 1-4-5 e 1-2-5, scambi, 1-3-massimo e il 2 cm coi piedi', () => {
    for (const id of ['sfalsata-4', 'sfalsata-5', 'lancio-145', 'lancio-125', 'scambi', 'piedi-1-3-max', 'piedi-gradini-fini', 'piedi-tocchi-fini']) assert.ok(problemaCampus(id), id);
    assert.deepEqual(problemaCampus('lancio-145').passi.map(([, l]) => l), ['S1', 'S4', 'S5', 'S5']);
    assert.deepEqual(problemaCampus('lancio-125').passi.map(([, l]) => l), ['S1', 'S2', 'S5', 'S5']);
    assert.notEqual(problemaCampus('scambi').nome, problemaCampus('cambio').nome);
    assert.equal(problemaCampus('piedi-1-3-max').protocollo, 'campus-piedi');
    assert.ok(problemaCampus('piedi-gradini-fini').piedi && problemaCampus('piedi-gradini-fini').protocollo === 'campus-2');
  });

  test('recuperi lunghi: 2–3 minuti per massimo, tocchi e lanci; 3–5 per i doppi', () => {
    for (const id of ['tocchi', 'massimo', 'due-mosse', 'lancio-145', 'lancio-125']) assert.equal(problemaCampus(id).riposo, '2–3 min', id);
    assert.equal(problemaCampus('doppio').riposo, '3–5 min');
    assert.equal(problemaCampus('doppio-lungo').riposo, '3–5 min');
  });

  test('seduta: 2 esercizi di riscaldamento e 3–4 principali, che cambiano di settimana in settimana', () => {
    for (const indice of [0, 1, 2]) {
      const s = sedutaCampus('campus-3', 10, { indice });
      assert.deepEqual(s.slice(0, 2), ['gradini', 'saltagradini']);
      assert.ok(s.length >= 5 && s.length <= 6, `settimana ${indice}: ${s.join(', ')}`);
    }
    assert.notDeepEqual(sedutaCampus('campus-3', 12, { indice: 0 }), sedutaCampus('campus-3', 12, { indice: 1 }));
  });

  test('sul 2 cm le prime 3 sedute sono coi piedi', () => {
    const prime = sedutaCampus('campus-2', 11, { sedute2: 0 }).slice(2).map(problemaCampus);
    assert.ok(prime.length >= 2 && prime.every((p) => p.piedi), prime.map((p) => p.id).join(', '));
    assert.ok(sedutaCampus('campus-2', 11, { sedute2: 3 }).slice(2).map(problemaCampus).some((p) => !p.piedi));
  });

  test('discese: la soglia di Hörst è il 7C con 5 anni di arrampicata, non dall\'8A', () => {
    const t = CAMPUS_BLOCCATI[0].perche;
    assert.match(t, /7C/);
    assert.match(t, /anni di arrampicata/);
    assert.doesNotMatch(t, /8A/);
  });

  test('scala sfalsata: si parte con le mani su due listelli', () => {
    assert.equal(testoPassi(problemaCampus('sfalsata-4').passi), 'sx S1 e dx S2 → sx S4 → dx S4');
    const svg = svgCampus(problemaCampus('sfalsata-4').passi);
    const numeriMani = [...svg.matchAll(/class="cg-mano[^"]*"><circle[^>]*\/><text[^>]*>([^<]*)<\/text>/g)].map((m) => m[1]);
    assert.deepEqual(numeriMani, ['1', '1', '2', '3'], 'le due mani di partenza hanno lo stesso numero');
  });

  test('seduta sul 2 cm: prima i gradini sul 3 cm per scaldarsi', () => {
    const s = sedutaCampus('campus-2', 11);
    assert.deepEqual(s.slice(0, 2), ['gradini', 'saltagradini']);
    assert.ok(s.includes('gradini-fini'));
  });

  test('disegno e testo delle mosse', () => {
    const p = PROBLEMI_CAMPUS.find((x) => x.id === 'saltagradini');
    const svg = svgCampus(p.passi);
    assert.equal((svg.match(/class="cg-mano/g) || []).length, 5, '2 mani in partenza, sx su S3, dx su S5, sx che accoppia (la dx è già lì)');
    assert.equal(testoPassi(p.passi), '2 mani S1 → sx S3 → dx S5 → 2 mani S5');
    assert.equal(nomeListello('M2'), 'M2½');
  });
});
