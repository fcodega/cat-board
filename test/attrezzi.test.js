// Schede degli attrezzi: disegni dei Beastmaker e problemi del pan Güllich.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  BEASTMAKER, preseBeastmaker, svgBeastmaker, SCHEDE_BM, CAMPUS, PROBLEMI_CAMPUS, problemiCampus, sedutaCampus, svgCampus,
  testoPassi, nomeListello,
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
    for (const id of ['test-sosp20', 'bm1000-rip', 'bm1000-max', 'bm2000-rip']) assert.ok(SCHEDE_BM[id], id);
  });

  test('il test e le sospensioni massime usano la tacca da 20 mm del 1000 (presa 4)', () => {
    const c1 = BEASTMAKER[1000].prese.find((p) => p.id === 'C1');
    assert.equal(c1.num, 4);
    assert.match(c1.nome, /20 mm/);
    assert.deepEqual(SCHEDE_BM['test-sosp20'].esercizi[0].prese, ['C1']);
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
      assert.equal(p.passi[0][0], 'B', `${p.id} parte a due mani`);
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

  test('i problemi si sbloccano col livello; il doppio dal 7B', () => {
    assert.equal(problemiCampus('campus-3', 9).length, 0);
    const a7a = problemiCampus('campus-3', 10).map((p) => p.id);
    assert.ok(a7a.includes('gradini') && !a7a.includes('doppio'));
    assert.ok(problemiCampus('campus-3', 12).some((p) => p.id === 'doppio'));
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
