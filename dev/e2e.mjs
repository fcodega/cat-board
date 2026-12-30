/**
 * Test end-to-end di Cat Climbing in modalità demo (?mock), su Edge/Chrome headless
 * in emulazione smartphone (390×844, touch). Usa tocchi veri sul pannello.
 *
 *   node dev/e2e.mjs [cartella-screenshot]
 */
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { avviaServer } from './server.mjs';
import { avviaBrowser } from './cdp.mjs';
import { fasciaGrado } from '../js/logica.js';

const CARTELLA = process.argv[2] || 'dev/e2e-screenshot';
mkdirSync(CARTELLA, { recursive: true });
const PRESE = JSON.parse(readFileSync(new URL('./prese-segnaposto.json', import.meta.url), 'utf8'));
const pausa = (ms) => new Promise((r) => setTimeout(r, ms));

const sovrascritture = new Map();
const CONFIG_ORIGINALE = readFileSync(new URL('../config.js', import.meta.url), 'utf8');
const server = await avviaServer(0, sovrascritture);
const BASE = `http://127.0.0.1:${server.address().port}`;
const browser = await avviaBrowser();
let p;
let passi = 0;

async function attendi(espressione, { timeout = 8000, messaggio = espressione } = {}) {
  const fine = Date.now() + timeout;
  for (;;) {
    const v = await p.valuta(espressione).catch(() => null);
    if (v) return v;
    if (Date.now() > fine) throw new Error(`Timeout: ${messaggio}`);
    await pausa(80);
  }
}
async function touch(type, punti) {
  await p.cmd('Input.dispatchTouchEvent', { type, touchPoints: punti.map((pt, i) => ({ x: pt.x, y: pt.y, id: i + 1, radiusX: 4, radiusY: 4 })) });
}
async function tocca(pt) {
  await touch('touchStart', [pt]);
  await pausa(30);
  await touch('touchEnd', []);
  await pausa(90);
}
const clic = (sel) => p.valuta(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); if (!el) throw new Error('manca ${sel.replace(/'/g, '')}'); el.click(); return true; })()`);
const testo = (sel) => p.valuta(`document.querySelector(${JSON.stringify(sel)})?.textContent?.trim() ?? null`);
const conta = (sel) => p.valuta(`document.querySelectorAll(${JSON.stringify(sel)}).length`);
const imposta = (sel, valore) => p.valuta(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); el.value = ${JSON.stringify(valore)}; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); return true; })()`);
const posPresa = (presa) => p.valuta(`(() => { const r = document.querySelector('.pannello-stage img').getBoundingClientRect(); return { x: r.left + ${presa.x} / 100 * r.width, y: r.top + ${presa.y} / 100 * r.height }; })()`);
const vai = (hash) => p.valuta(`location.hash = ${JSON.stringify(hash)}; true`);
const riapri = async (hash) => { await vai(hash); await pausa(50); await p.ricarica(); };
const codaVuota = () => attendi(`(() => { const c = JSON.parse(localStorage.getItem('cb.coda') || '{"ops":[]}'); return c.ops.length === 0 && document.getElementById('indicatore-sync').hidden; })()`, { timeout: 10000, messaggio: 'coda sincronizzata' });
const dbMock = () => p.valuta(`JSON.parse(localStorage.getItem('cb.mock.db'))`);
const righe = (db, nome) => db.fogli.find((f) => f.nome === nome).celle.slice(1).filter((r) => r && r.some((v) => v !== ''));

async function passo(nome, fn) {
  passi++;
  const etichetta = `${String(passi).padStart(2, '0')}-${nome}`.replace(/[^\w.-]+/g, '_');
  try {
    await fn();
    console.log(`✔ ${nome}`);
  } catch (e) {
    await p.screenshot(join(CARTELLA, `ERRORE-${etichetta}.png`)).catch(() => {});
    console.log(`✖ ${nome}\n   ${e.message}`);
    console.log(p.console.slice(-15).join('\n'));
    throw e;
  }
}
const scatta = (nome) => p.screenshot(join(CARTELLA, `${nome}.png`));

async function nuovaPaginaTelefono() {
  p = await browser.nuovaPagina();
  await p.cmd('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await p.cmd('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
}

try {
  await nuovaPaginaTelefono();
  await p.vai(`${BASE}/?mock&nosw#/login`);

  await passo('login con PIN sbagliato mostra errore', async () => {
    await attendi(`!!document.querySelector('#f-login')`);
    await scatta('01-login');
    await imposta('#login-nome', 'Francesco');
    await imposta('#login-pin', '9999');
    await clic('#login-invia');
    await attendi(`document.querySelector('#login-errore').textContent.includes('errati')`);
  });

  await passo('login admin e lista dei blocchi demo', async () => {
    await imposta('#login-pin', '1234');
    await clic('#login-invia');
    await attendi(`document.querySelectorAll('.lista-blocchi .voce').length === 5`);
    assert.equal(await testo('#conteggio'), '5 blocchi · Più recenti');
    assert.equal(await conta('.lista-blocchi .badge.bench'), 2);
    await scatta('02-lista');
  });

  await passo('filtri: benchmark, ricerca, grado', async () => {
    await clic('[data-bench]');
    assert.equal(await conta('.lista-blocchi .voce'), 2);
    await clic('[data-bench]');
    await imposta('#cerca', 'gatto');
    assert.equal(await conta('.lista-blocchi .voce'), 2);
    await imposta('#cerca', '');
    await clic('#btn-filtri');
    await attendi(`document.querySelector('#dlg-filtri').open`);
    assert.equal(await p.valuta(`document.activeElement === document.querySelector('#dlg-filtri button[value=ok]')`), true,
      'all\'apertura il focus è su Applica, non sul primo menu');
    await imposta('#dlg-filtri [name=gradoMin]', '6C');
    await imposta('#dlg-filtri [name=ordina]', 'grado-giu');
    await clic('#dlg-filtri button[value=ok]');
    await attendi(`document.querySelectorAll('.lista-blocchi .voce').length === 3`);
    assert.match(await testo('.lista-blocchi .voce .grado'), /^7B/);
    await clic('#btn-filtri');
    await clic('#dlg-filtri button[value=azzera]');
    await attendi(`document.querySelectorAll('.lista-blocchi .voce').length === 5`);
  });

  await passo('vista blocco con le prese evidenziate', async () => {
    await vai('#/blocco/bdemo3');
    await attendi(`document.querySelectorAll('.g-anelli circle').length > 3`);
    await attendi(`document.querySelector('.pannello-stage img').complete`);
    assert.equal(await testo('#titolo'), 'Fusa sul tetto');
    assert.equal(await conta('.g-anelli .c-partenza'), 1);
    assert.equal(await conta('.g-anelli .c-top'), 1);
    assert.ok((await testo('.info-testa h2')).includes('Benchmark'));
    await pausa(200);
    await scatta('03-blocco');
  });

  await passo('admin: benchmark con un tocco accanto al nome', async () => {
    assert.equal(await p.valuta(`document.querySelector('.btn-bench')?.getAttribute('aria-pressed')`), 'true', 'bdemo3 è benchmark');
    await vai('#/blocco/bdemo4');
    await attendi(`document.querySelector('.btn-bench')?.getAttribute('aria-pressed') === 'false'`);
    await clic('.btn-bench');
    await attendi(`document.querySelector('.btn-bench')?.getAttribute('aria-pressed') === 'true' && !!document.querySelector('.info-testa .badge.bench')`,
      { messaggio: 'diventato benchmark' });
    await clic('.btn-bench');
    await attendi(`document.querySelector('.btn-bench')?.getAttribute('aria-pressed') === 'false'`, { messaggio: 'tolto dai benchmark' });
    await codaVuota();
    await vai('#/blocco/bdemo3');
    await attendi(`document.querySelector('.btn-bench')`);
  });

  await passo('pinch-zoom con due dita e pulsante "adatta"', async () => {
    const r = await p.valuta(`(() => { const r = document.querySelector('.pannello').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
    await touch('touchStart', [{ x: r.x - 30, y: r.y }, { x: r.x + 30, y: r.y }]);
    for (let i = 1; i <= 10; i++) {
      await touch('touchMove', [{ x: r.x - 30 - i * 10, y: r.y - i * 3 }, { x: r.x + 30 + i * 10, y: r.y + i * 3 }]);
      await pausa(16);
    }
    await touch('touchEnd', []);
    await pausa(100);
    const scala = await p.valuta(`Number(/scale\\(([\\d.]+)\\)/.exec(document.querySelector('.pannello-stage').style.transform)[1])`);
    assert.ok(scala > 3, `scala dopo il pinch: ${scala}`);
    // spostamento con un dito
    const prima = await p.valuta(`document.querySelector('.pannello-stage').style.transform`);
    await touch('touchStart', [{ x: r.x, y: r.y }]);
    for (let i = 1; i <= 5; i++) { await touch('touchMove', [{ x: r.x + i * 15, y: r.y + i * 10 }]); await pausa(16); }
    await touch('touchEnd', []);
    await pausa(60);
    assert.notEqual(await p.valuta(`document.querySelector('.pannello-stage').style.transform`), prima);
    await scatta('04-zoom');
    await clic('[data-zoom=reset]');
    await pausa(350);
    const dopo = await p.valuta(`Number(/scale\\(([\\d.]+)\\)/.exec(document.querySelector('.pannello-stage').style.transform)[1])`);
    assert.equal(dopo, 1);
  });

  await passo('swipe tra i blocchi nell\'ordine della lista', async () => {
    await vai('#/blocchi');
    await attendi(`document.querySelectorAll('.lista-blocchi .voce').length === 5`);
    const ordine = await p.valuta(`[...document.querySelectorAll('.lista-blocchi .voce')].map((a) => a.getAttribute('href').split('/')[2])`);
    await vai(`#/blocco/${ordine[0]}`);
    await attendi(`document.querySelector('.pos-blocco')?.textContent === '1/${ordine.length}'`);
    const titolo0 = await testo('#titolo');
    // verso = 1: dito da destra verso sinistra (blocco successivo)
    const swipe = async (sel, verso) => {
      const r = await p.valuta(`(() => { const r = document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + Math.min(r.height / 2, 60) }; })()`);
      const da = r.x + verso * 120;
      const a = r.x - verso * 120;
      await touch('touchStart', [{ x: da, y: r.y }]);
      for (let i = 1; i <= 6; i++) { await touch('touchMove', [{ x: da + ((a - da) * i) / 6, y: r.y + i }]); await pausa(16); }
      await touch('touchEnd', []);
      await pausa(450); // animazione
    };
    await swipe('.pannello', 1);
    await attendi(`location.hash === '#/blocco/${ordine[1]}'`, { messaggio: 'swipe sulla foto → blocco successivo' });
    assert.equal(await testo('.pos-blocco'), `2/${ordine.length}`);
    assert.notEqual(await testo('#titolo'), titolo0);
    await scatta('03b-swipe');
    await swipe('#info', -1);
    await attendi(`location.hash === '#/blocco/${ordine[0]}'`, { messaggio: 'swipe sotto la foto → blocco precedente' });
    assert.ok(!(await p.valuta(`document.querySelector('#dlg-salita').open`)), 'lo swipe non preme i pulsanti');
    await swipe('#info', -1);
    assert.equal(await p.valuta('location.hash'), `#/blocco/${ordine[0]}`, 'prima del primo non si va');
    assert.ok(await p.valuta(`document.querySelector('[data-scorri=indietro]').disabled`));
    await clic('[data-scorri=avanti]');
    await attendi(`location.hash === '#/blocco/${ordine[1]}'`, { messaggio: 'freccia in alto' });
    await clic('#btn-indietro');
    await attendi(`location.hash === '#/blocchi'`, { messaggio: 'indietro torna alla lista' });
  });

  let nuovoId;
  await passo('creazione blocco toccando le prese', async () => {
    await vai('#/nuovo');
    await attendi(`document.querySelectorAll('.g-libere circle').length > 90`);
    await attendi(`document.querySelector('.pannello-stage img').complete`);
    await pausa(150);
    const muro = PRESE.filter((x) => x.y < 88 && x.x > 30 && x.x < 70).sort((a, b) => b.y - a.y);
    const partenza = muro[0];
    const mani = [muro[5], muro[10], muro[15], muro[20]];
    const top = muro[muro.length - 1];
    const toccaN = async (presa, n) => { const pt = await posPresa(presa); for (let i = 0; i < n; i++) await tocca(pt); };
    await toccaN(partenza, 1);
    for (const m of mani) await toccaN(m, 2);
    await toccaN(top, 3);
    const cont = await testo('#contatori');
    assert.match(cont, /Partenza 1\/2/);
    assert.match(cont, /Mani 4/);
    assert.doesNotMatch(cont, /Piedi/);
    assert.match(cont, /Top 1\/2/);
    // un tocco in più sulla partenza la trasforma in mano
    await toccaN(partenza, 1);
    assert.match(await testo('#contatori'), /Partenza 0\/2/);
    assert.ok(!(await p.valuta(`[...document.querySelectorAll('.toast')].some((t) => /partenz|top/i.test(t.textContent))`)),
      'nessun avviso mentre si toccano le prese');
    await clic('#avanti');
    await attendi(`document.querySelector('.toast.errore')?.textContent.includes('partenza')`, { messaggio: 'l\'avviso arriva su Avanti' });
    await toccaN(partenza, 3); // mano → top → nessuna → partenza
    assert.match(await testo('#contatori'), /Partenza 1\/2/);
    await scatta('05-editor');
    await clic('#avanti');
    await attendi(`document.querySelector('#dlg-blocco').open`);
    // senza nome e grado sarebbe per forza un progetto in apertura
    const spunta = () => p.valuta(`(() => { const s = document.querySelector('#dlg-blocco [name=in_apertura]'); return { on: s.checked, bloccata: s.disabled }; })()`);
    assert.deepEqual(await spunta(), { on: true, bloccata: true });
    await imposta('#dlg-blocco [name=nome]', 'Test E2E');
    await imposta('#dlg-blocco [name=grado]', '6B');
    assert.deepEqual(await spunta(), { on: false, bloccata: false }, 'con nome e grado torna una scelta');
    await imposta('#dlg-blocco [name=note]', 'Creato dal test');
    await scatta('06-dettagli');
    await clic('#dlg-blocco button[value=ok]');
    await attendi(`location.hash.startsWith('#/blocco/b')`);
    nuovoId = (await p.valuta('location.hash')).split('/')[2];
    assert.equal(await testo('#titolo'), 'Test E2E');
    assert.equal(await conta('.g-anelli circle'), 6);
    await codaVuota();
    const db = await dbMock();
    const riga = righe(db, 'blocchi').find((x) => x[0] === nuovoId);
    assert.ok(riga, 'il blocco è nello Sheet finto');
    assert.equal(riga[2], '6B');
    assert.equal(JSON.parse(riga[4]).length, 6);
  });

  await passo('obiettivo e segna salita (che lo toglie dagli obiettivi), con la festa dei gatti', async () => {
    assert.match(await testo('[data-azione=progetto]'), /obiettivi/);
    await clic('[data-azione=progetto]');
    await attendi(`document.querySelector('[data-azione=progetto]').getAttribute('aria-pressed') === 'true'`);
    await clic('[data-azione=salita]');
    await attendi(`document.querySelector('#dlg-salita').open`);
    assert.equal(await p.valuta(`document.querySelector('#dlg-salita [name=data]').value.length`), 10);
    // Il focus non va sulla data: su iPhone aprirebbe subito il calendario sopra la spunta Flash
    assert.equal(await p.valuta(`document.activeElement === document.querySelector('#dlg-salita button[value=ok]')`), true,
      'all\'apertura il focus è su Salva salita');
    assert.equal(await p.valuta(`document.querySelector('#dlg-salita [name=grado_proposto]').value`), '6B', 'grado proposto = quello del blocco');
    assert.ok(await p.valuta(`document.querySelector('#dlg-salita [data-campo=flash]').hidden && !document.querySelector('#dlg-salita [data-campo=tentativi]').hidden`),
      'server 1.5.0: la tendina dei tentativi al posto della spunta Flash');
    await imposta('#dlg-salita [name=grado_proposto]', '6B+');
    await clic('#dlg-salita button[value=ok]');
    assert.equal(await testo('#dlg-salita .errori'), 'Scegli in quanti tentativi.');
    await imposta('#dlg-salita [name=tentativi]', '1');
    await clic('#dlg-salita button[value=ok]');
    await attendi(`document.querySelector('.festa .festa-gatto')?.textContent === '😻'`, { timeout: 1500, messaggio: 'festa (flash)' });
    await scatta('07a-festa');
    await attendi(`!document.querySelector('.festa')`, { timeout: 4000, messaggio: 'la festa sparisce da sola' });
    // già salito: niente più "Segna salita", c'è "Completato" che apre le salite
    await attendi(`document.querySelector('[data-azione=mie-salite]')?.textContent.includes('Completato')`, { messaggio: 'Completato' });
    assert.equal(await conta('[data-azione=salita]'), 0);
    await attendi(`document.querySelectorAll('.elenco-salite li').length === 1`);
    assert.equal(await p.valuta(`document.querySelector('[data-azione=progetto]').getAttribute('aria-pressed')`), 'false');
    await codaVuota();
    const db = await dbMock();
    assert.equal(righe(db, 'salite').filter((x) => x[2] === nuovoId).length, 1);
    assert.equal(righe(db, 'progetti').filter((x) => x[1] === nuovoId).length, 0);
    await clic('[data-azione=mie-salite]');
    await attendi(`document.querySelector('#info').classList.contains('aperto')`, { messaggio: 'Completato apre le salite' });
    await pausa(300);
    await scatta('07-blocco-salito');
  });

  await passo('ripetizione: 🔁 Rifatto con i tentativi, e nel diario', async () => {
    await attendi(`!!document.querySelector('[data-azione=rifatto]')`, { messaggio: 'pulsante Rifatto sul blocco già salito' });
    await clic('[data-azione=rifatto]');
    await attendi(`document.querySelector('#dlg-rifatto').open`);
    assert.equal(await p.valuta(`document.activeElement === document.querySelector('#dlg-rifatto button[value=ok]')`), true, 'focus su Salva');
    assert.equal(await conta('#dlg-rifatto [name=flash]'), 0, 'niente flash nelle ripetizioni');
    assert.equal(await p.valuta(`document.querySelector('#dlg-rifatto [data-campo=tentativi]').hidden`), false, 'server 1.4.0: tentativi');
    assert.deepEqual(await p.valuta(`[...document.querySelectorAll('#dlg-rifatto [name=tentativi] option')].map((o) => o.textContent)`),
      ['Scegli…', '1 · al primo colpo', '2', '3', '4', '5 o più']);
    await clic('#dlg-rifatto button[value=ok]');
    assert.equal(await testo('#dlg-rifatto .errori'), 'Scegli in quanti tentativi.');
    await imposta('#dlg-rifatto [name=tentativi]', '3');
    await scatta('07b-rifatto');
    await clic('#dlg-rifatto button[value=ok]');
    await attendi(`[...document.querySelectorAll('.toast')].some((t) => t.textContent.includes('Rifatto 3 tentativi'))`, { messaggio: 'toast Rifatto' });
    await attendi(`document.querySelectorAll('.elenco-salite li').length === 2`);
    assert.equal(await testo('.elenco-salite .badge.rifatto'), '🔁 3 tentativi');
    await codaVuota();
    const mie = righe(await dbMock(), 'salite').filter((x) => x[2] === nuovoId);
    assert.deepEqual(mie.map((x) => [x[4], x[7] || '']).sort(), [['FALSE', '3'], ['TRUE', '1']], 'la prima resta flash (1 tentativo), la ripetizione ha i suoi tentativi');
    await pausa(200);
    await scatta('07c-blocco-rifatto');
    // Nel diario: la ripetizione di oggi, segnata 🔁, e il conteggio nella giornata
    await vai('#/profilo');
    await attendi(`document.querySelector('.profilo')`);
    await clic('#tab-diario');
    await attendi(`!!document.querySelector('#pan-diario details.giorno[open] .rifatto')`, { messaggio: 'ripetizione nel diario' });
    assert.match(await testo('#pan-diario details.giorno[open] .rifatto'), /🔁 3 tentativi/);
    assert.match(await testo('#pan-diario details.giorno[open] summary'), /1 🔁/);
    await scatta('07c2-diario-rifatto');
    await clic('#tab-riepilogo');
  });

  await passo('benchmark salito: festa più potente, col gatto incoronato', async () => {
    // Windows con le animazioni disattivate fa dire al browser "riduci movimento": qui le voglio
    const movimento = (value) => p.cmd('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value }] });
    await movimento('no-preference');
    await vai('#/blocco/bdemo3');
    await attendi(`!!document.querySelector('[data-azione=salita]')`, { messaggio: 'Segna salita su bdemo3' });
    await clic('[data-azione=salita]');
    await attendi(`document.querySelector('#dlg-salita').open`);
    await imposta('#dlg-salita [name=tentativi]', '2');
    await clic('#dlg-salita button[value=ok]');
    await attendi(`!!document.querySelector('.festa.bench .festa-corona')`, { timeout: 1500, messaggio: 'festa del benchmark' });
    assert.equal(await testo('.festa.bench .festa-gatto'), '😼');
    assert.equal(await testo('.festa.bench .festa-scritta'), '★ Benchmark');
    assert.ok(await conta('.festa.bench .festa-stella') >= 10, 'pioggia di stelle');
    assert.ok(await conta('.festa.bench .festa-onda') === 2, 'onde d\'urto');
    await pausa(250);
    await scatta('07a2-festa-benchmark-atterra');
    await pausa(800);
    await scatta('07a3-festa-benchmark');
    await attendi(`document.querySelector('.toast-area')?.textContent.includes('Benchmark salito')`, { messaggio: 'toast del benchmark' });
    await attendi(`!document.querySelector('.festa')`, { timeout: 5000, messaggio: 'la festa sparisce da sola' });
    // Con "riduci movimento": gatto, corona e scritta fermi che appaiono e scompaiono, niente pioggia
    await movimento('reduce');
    await p.valuta(`import('./js/ui.js').then((m) => { m.festeggia({ benchmark: true, flash: true }); return true; })`);
    await attendi(`!!document.querySelector('.festa.bench .festa-corona')`, { timeout: 1500 });
    assert.equal(await conta('.festa.bench .festa-stella'), 0);
    assert.equal(await testo('.festa.bench .festa-scritta'), '★ Benchmark flash ⚡');
    assert.ok(await p.valuta(`document.querySelector('.festa-scritta').getBoundingClientRect().width < innerWidth - 32`), 'la scritta sta nello schermo');
    await pausa(700);
    await scatta('07a4-festa-benchmark-ridotta');
    await attendi(`!document.querySelector('.festa')`, { timeout: 4000, messaggio: 'la festa ridotta sparisce da sola' });
    await p.cmd('Emulation.setEmulatedMedia', { features: [] });
    // Pulizia: cancello la salita, così i passi seguenti trovano le salite di prima
    await clic('[data-azione=mie-salite]');
    await attendi(`!!document.querySelector('[data-azione=cancella-salita]:not([data-id=sdemo07])')`);
    await clic('[data-azione=cancella-salita]:not([data-id=sdemo07])');
    await attendi(`document.querySelector('#dlg-conferma').open`);
    await clic('#dlg-conferma-ok');
    await attendi(`!!document.querySelector('[data-azione=salita]')`, { messaggio: 'salita cancellata' });
    await codaVuota();
    assert.equal(righe(await dbMock(), 'salite').filter((x) => x[2] === 'bdemo3').length, 1);
  });

  await passo('progetto in apertura: senza nome né grado, sezione 🚧 Progetti, poi concluso', async () => {
    await vai('#/nuovo');
    await attendi(`document.querySelectorAll('.g-libere circle').length > 90`);
    await attendi(`document.querySelector('.pannello-stage img').complete`);
    await pausa(150);
    const muro = PRESE.filter((x) => x.y < 88 && x.x < 30).sort((a, b) => b.y - a.y);
    const toccaN = async (presa, n) => { const pt = await posPresa(presa); for (let i = 0; i < n; i++) await tocca(pt); };
    const spunta = () => p.valuta(`(() => { const s = document.querySelector('#dlg-blocco [name=in_apertura]'); return { on: s.checked, bloccata: s.disabled }; })()`);
    await toccaN(muro[0], 1); // partenza
    await toccaN(muro[muro.length - 1], 3); // top
    await clic('#avanti');
    await attendi(`document.querySelector('#dlg-blocco').open`);
    assert.ok(!(await p.valuta(`document.querySelector('#dlg-blocco [data-campo=nota-apertura]').hidden`)));
    await clic('#dlg-blocco button[value=ok]');
    await attendi(`location.hash.startsWith('#/blocco/b')`);
    const id = (await p.valuta('location.hash')).split('/')[2];
    assert.equal(await testo('#titolo'), 'Senza nome');
    assert.equal(await testo('.info-testa .grado'), '?');
    assert.ok(await p.valuta(`!!document.querySelector('.info-testa .apertura')`));
    await scatta('07b-progetto');
    await codaVuota();
    // Nella lista sta solo nella sezione 🚧 Progetti
    await vai('#/blocchi');
    await attendi(`document.querySelectorAll('.lista-blocchi .voce').length > 0`);
    assert.ok(!(await p.valuta(`!!document.querySelector('.lista-blocchi a[href="#/blocco/${id}"]')`)), 'non sta tra i blocchi');
    assert.match(await testo('[data-stato=in-apertura]'), /Progetti 1/);
    await clic('[data-stato=in-apertura]');
    await attendi(`!!document.querySelector('.lista-blocchi a[href="#/blocco/${id}"]')`, { messaggio: 'sta tra i progetti' });
    await scatta('07c-sezione-progetti');
    await clic('[data-stato=tutti]');
    // Da Modifica: la spunta «progetto» bloccata dice cosa manca. Gli do solo il nome (resta un progetto)
    await vai(`#/modifica/${id}`);
    await attendi(`document.querySelector('#avanti')`);
    await clic('#avanti');
    await attendi(`document.querySelector('#dlg-blocco').open`);
    const notaApertura = () => testo('#dlg-blocco [data-campo=nota-apertura]');
    assert.match(await notaApertura(), /^Manca il nome e il grado: .*scrivi il nome e scegli il grado/);
    await imposta('#dlg-blocco [name=nome]', 'Dio E2E');
    assert.deepEqual(await spunta(), { on: true, bloccata: true });
    assert.match(await notaApertura(), /^Manca il grado: .*scegli il grado, poi togli la spunta/);
    await imposta('#dlg-blocco [name=grado]', '5+');
    assert.deepEqual(await spunta(), { on: true, bloccata: false }, 'resta un progetto finché non si toglie la spunta');
    await clic('#dlg-blocco [name=in_apertura]');
    assert.deepEqual(await spunta(), { on: false, bloccata: false });
    await imposta('#dlg-blocco [name=grado]', '');
    assert.deepEqual(await spunta(), { on: true, bloccata: true }, 'senza grado torna progetto per forza');
    await clic('#dlg-blocco button[value=ok]');
    await attendi(`location.hash === '#/blocco/${id}' && document.querySelector('#titolo').textContent === 'Dio E2E'`);
    assert.ok(await p.valuta(`!!document.querySelector('.info-testa .apertura')`), 'ancora un progetto');
    // Lo salgo proponendo 6C+ (come Dio Geomag il 21 dicembre)
    await clic('[data-azione=salita]');
    await attendi(`document.querySelector('#dlg-salita').open`);
    await imposta('#dlg-salita [name=grado_proposto]', '6C+');
    await imposta('#dlg-salita [name=tentativi]', '3');
    await clic('#dlg-salita button[value=ok]');
    await attendi(`!!document.querySelector('[data-azione=mie-salite]')`, { messaggio: 'salita segnata' });
    // Concludi: un passo solo, col nome e col grado proposto già pronti
    await attendi(`document.querySelector('[data-azione=concludi]')`);
    await clic('[data-azione=concludi]');
    await attendi(`document.querySelector('#dlg-concludi').open`);
    assert.equal(await p.valuta(`location.hash`), `#/blocco/${id}`, 'resta sulla pagina del blocco');
    assert.equal(await p.valuta(`document.querySelector('#dlg-concludi [name=nome]').value`), 'Dio E2E');
    assert.equal(await p.valuta(`document.querySelector('#dlg-concludi [name=grado]').value`), '6C+', 'grado proposto da chi l\'ha salito');
    assert.match(await testo('#dlg-concludi [data-campo=proposto]'), /6C\+ \(1 voto\)/);
    await pausa(300);
    await scatta('07d-concludi-progetto');
    await imposta('#dlg-concludi [name=nome]', ' ');
    await clic('#dlg-concludi button[value=ok]');
    assert.equal(await testo('#dlg-concludi .errori'), 'Scrivi il nome.');
    assert.ok(await p.valuta(`document.querySelector('#dlg-concludi').open`), 'senza nome resta aperto');
    await imposta('#dlg-concludi [name=nome]', 'Concluso E2E');
    await clic('#dlg-concludi button[value=ok]');
    await attendi(`!document.querySelector('.info-testa .apertura') && document.querySelector('#titolo').textContent === 'Concluso E2E'`,
      { messaggio: 'concluso: non è più in apertura' });
    assert.equal(await testo('.info-testa .grado'), '6C+');
    await codaVuota();
    const riga = righe(await dbMock(), 'blocchi').find((x) => x[0] === id);
    assert.equal(riga[2], '6C+');
    assert.equal(String(riga[10]).toLowerCase(), 'false', 'nello Sheet non è più in apertura');
    // Pulizia: lo elimino, così i passi seguenti contano gli stessi blocchi di prima
    await clic('[data-azione=espandi]');
    await clic('[data-azione=elimina]');
    await attendi(`document.querySelector('#dlg-conferma').open`);
    await clic('#dlg-conferma-ok');
    await attendi(`location.hash === '#/blocchi'`);
    await codaVuota();
  });

  await passo('offline: la modifica resta in coda e parte al ritorno online', async () => {
    await p.valuta(`import('./dev/mock-backend.js').then((m) => m.impostaOffline(true))`);
    await vai('#/blocco/bdemo2');
    await attendi(`document.querySelector('[data-azione=progetto]')`);
    await clic('[data-azione=progetto]');
    await attendi(`document.querySelector('#indicatore-sync').dataset.fase === 'errore'`, { timeout: 6000 });
    assert.match(await testo('#indicatore-sync'), /Offline · 1 in attesa/);
    assert.equal(await p.valuta(`document.querySelector('[data-azione=progetto]').getAttribute('aria-pressed')`), 'true');
    await scatta('08-offline');
    // ricaricando la pagina la modifica in coda non si perde
    await riapri('#/blocco/bdemo2');
    await attendi(`document.querySelector('[data-azione=progetto]')?.getAttribute('aria-pressed') === 'true'`);
    await p.valuta(`import('./dev/mock-backend.js').then((m) => m.impostaOffline(false))`);
    await clic('#indicatore-sync');
    await codaVuota();
    const db = await dbMock();
    assert.equal(righe(db, 'progetti').filter((x) => x[1] === 'bdemo2').length, 1);
  });

  await passo('avvio istantaneo dalla cache', async () => {
    await riapri('#/blocchi');
    // il finto server risponde dopo ≥350 ms: la lista deve esserci prima
    const subito = await attendi(`document.querySelectorAll('.lista-blocchi .voce').length`, { timeout: 300 });
    assert.equal(subito, 6);
  });

  await passo('mappatura: aggiunta, selezione, trascinamento, annulla', async () => {
    await vai('#/mappa');
    await attendi(`document.querySelectorAll('.g-anelli .c-mappa').length > 90`);
    await attendi(`document.querySelector('.pannello-stage img').complete`);
    await pausa(150);
    const n0 = PRESE.length;
    assert.equal(await testo('#titolo'), `Mappa prese (${n0})`);
    // punto della foto più lontano da tutte le prese
    let vuoto = null;
    for (let x = 5; x <= 95; x += 2.5) {
      for (let y = 5; y <= 85; y += 2.5) {
        const d = Math.min(...PRESE.map((q) => Math.hypot((q.x - x) * 3, (q.y - y) * 4)));
        if (!vuoto || d > vuoto.d) vuoto = { x, y, d };
      }
    }
    await tocca(await posPresa(vuoto));
    assert.equal(await testo('#titolo'), `Mappa prese (${n0 + 1})`);
    const presa = PRESE[20];
    const pt = await posPresa(presa);
    await tocca(pt);
    assert.equal(await conta('.g-sel .c-sel'), 1);
    const cx0 = Number(await p.valuta(`document.querySelector('.g-sel .c-sel').getAttribute('cx')`));
    await touch('touchStart', [pt]);
    for (let i = 1; i <= 6; i++) { await touch('touchMove', [{ x: pt.x + i * 6, y: pt.y }]); await pausa(16); }
    await touch('touchEnd', []);
    await pausa(80);
    const cx1 = Number(await p.valuta(`document.querySelector('.g-sel .c-sel').getAttribute('cx')`));
    assert.ok(cx1 - cx0 > 5, `presa spostata di ${cx1 - cx0}%`);
    await scatta('09-mappa');
    await clic('#annulla');
    const cx2 = Number(await p.valuta(`document.querySelector('.g-sel .c-sel').getAttribute('cx')`));
    assert.ok(Math.abs(cx2 - cx0) < 0.01, 'annulla riporta la presa al suo posto');
    await clic('#annulla');
    assert.equal(await testo('#titolo'), `Mappa prese (${n0})`);
    await vai('#/profilo');
    await codaVuota();
    assert.equal(righe(await dbMock(), 'prese').length, n0);
  });

  await passo('profilo con statistiche', async () => {
    await attendi(`document.querySelector('.profilo')`);
    assert.match(await testo('.tessere'), /blocchi saliti/);
    assert.equal(await conta('[role=tab]'), 4);
    assert.equal(await p.valuta(`document.querySelector('[role=tab][aria-selected=true]').textContent.trim()`), 'Riepilogo');
    assert.ok(await conta('.colonne li') >= 3);
    assert.match(await p.valuta(`document.querySelector('.colonne li').getAttribute('aria-label')`), /^\S+: \d+ su \d+/);
    await scatta('10-profilo');
    // Diario: le giornate con i blocchi fatti
    await clic('#tab-diario');
    await attendi(`!document.querySelector('#pan-diario').hidden && document.querySelector('#pan-riepilogo').hidden`);
    assert.ok(await conta('#pan-diario details.giorno') >= 1);
    assert.ok(await p.valuta(`document.querySelector('#pan-diario details.giorno').open`), 'la giornata più recente è aperta');
    assert.ok(await conta('#pan-diario details.giorno[open] li a[href^="#/blocco/"]') >= 1);
    await scatta('10b-diario');
    // tastiera: freccia a destra passa alla scheda dopo
    await p.valuta(`document.querySelector('#tab-diario').focus(); document.querySelector('#tab-diario').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true })); true`);
    assert.equal(await p.valuta(`document.activeElement.id`), 'tab-obiettivi');
    await clic('#tab-riepilogo');
  });

  await passo('colori dei gradi: bianco, verde, giallo, rosso, nero', async () => {
    await vai('#/blocchi');
    await attendi(`document.querySelectorAll('.lista-blocchi .voce').length >= 5`);
    const badge = await p.valuta(`[...document.querySelectorAll('.lista-blocchi .voce .grado')]
      .map((el) => [el.firstChild.textContent.trim(), el.className])`);
    for (const [grado, classe] of badge) {
      const fascia = fasciaGrado(grado);
      if (fascia) assert.ok(classe.includes(`g-${fascia}`), `${grado}: ${classe}`);
    }
    // Una fila con tutte le fasce, per vederle (e il nero deve staccarsi dallo sfondo scuro)
    const colori = await p.valuta(`(() => {
      const fila = document.createElement('div');
      fila.id = 'fila-gradi';
      fila.style.cssText = 'position:fixed;left:12px;right:12px;top:120px;z-index:50;display:flex;gap:10px;padding:14px;background:var(--sup);border-radius:14px';
      fila.innerHTML = ['5+', '6B', '7A', '7B+', '8A'].map((g) => '<span class="grado ' + ${JSON.stringify(Object.fromEntries(['5+', '6B', '7A', '7B+', '8A'].map((g) => [g, `g-${fasciaGrado(g)}`])))}[g] + '">' + g + '</span>').join('');
      document.body.append(fila);
      return [...fila.children].map((el) => { const s = getComputedStyle(el); return [el.textContent, s.borderBottomColor, s.backgroundColor, s.boxShadow]; });
    })()`);
    assert.deepEqual(colori.map((c) => c[1]), ['rgb(241, 245, 249)', 'rgb(34, 197, 94)', 'rgb(250, 204, 21)', 'rgb(239, 68, 68)', 'rgb(0, 0, 0)']);
    assert.equal(colori[4][2], 'rgb(0, 0, 0)', 'il nero è tutto il riquadro');
    assert.notEqual(colori[4][3], 'none', 'col filo chiaro attorno');
    await scatta('10c-colori-gradi');
    await p.valuta(`document.getElementById('fila-gradi').remove(); true`);
  });

  await passo('admin: Utenti — crea un utente con l\'invito, PIN nuovo, chi non ha il PIN', async () => {
    await vai('#/profilo');
    await attendi(`document.querySelector('.profilo')`);
    await clic('#tab-altro');
    await clic('a[href="#/utenti"]');
    await attendi(`document.querySelectorAll('.lista-utenti li').length === 3`);
    assert.equal(await conta('[data-campo=vecchio]'), 0, 'server aggiornato: niente avviso');
    assert.match(await testo('.lista-utenti'), /Francesco\s*\(tu\)/);
    // Nuovo utente: prima con errori (nome già usato, PIN corto), il modulo resta aperto
    await clic('[data-azione=nuovo]');
    await attendi(`document.querySelector('#dlg-utente').open`);
    assert.equal(await p.valuta(`document.activeElement === document.querySelector('#dlg-utente [name=nome]')`), true, 'focus sul nome');
    assert.equal(await p.valuta(`document.querySelector('#dlg-utente [name=pin]').inputMode`), 'numeric');
    await imposta('#dlg-utente [name=nome]', 'marco');
    await imposta('#dlg-utente [name=pin]', '12');
    await clic('#dlg-utente button[value=ok]');
    assert.equal(await testo('#dlg-utente .errori'), 'Esiste già un utente "marco". Il PIN deve avere da 4 a 6 cifre.');
    assert.equal(await p.valuta(`document.querySelector('#dlg-utente').open`), true);
    await imposta('#dlg-utente [name=nome]', '  Luca ');
    await imposta('#dlg-utente [name=pin]', '246810');
    await scatta('10d-nuovo-utente');
    await clic('#dlg-utente button[value=ok]');
    await attendi(`document.querySelector('#dlg-invito').open`, { messaggio: 'messaggio da mandare' });
    assert.equal(await testo('#dlg-invito-titolo'), 'Luca può entrare');
    const invito = await testo('#dlg-invito [data-campo=testo]');
    for (const pezzo of [`${BASE}/`, 'Safari', 'Chrome', 'Nome: Luca', 'PIN: 246810']) assert.ok(invito.includes(pezzo), pezzo);
    assert.ok(!invito.includes('mock'), 'il link è quello dell\'app, senza ?mock');
    await scatta('10e-invito');
    await p.valuta(`navigator.share = async (d) => { window.__condiviso = d.text; }; true`);
    await clic('#dlg-invito [data-azione=invia]');
    await attendi(`!document.querySelector('#dlg-invito').open`);
    assert.equal(await p.valuta(`window.__condiviso`), invito);
    await attendi(`document.querySelectorAll('.lista-utenti li').length === 4`);
    // Il PIN non resta sul telefono (né in coda né nei dati) e nello Sheet c'è solo l'hash
    assert.equal(await p.valuta(`Object.keys(localStorage).filter((k) => k !== 'cb.mock.db').some((k) => localStorage.getItem(k).includes('246810'))`), false);
    const db = await dbMock();
    const luca = righe(db, 'utenti').find((r) => r[1] === 'Luca');
    assert.ok(luca && /^[0-9a-f]{64}$/.test(luca[2]) && luca[4] === 'FALSE', 'Luca con hash, non admin');
    assert.ok(!JSON.stringify(db).includes('246810'));
    const login = (nome, pin) => p.valuta(`import('./dev/mock-backend.js').then((m) => m.chiama({ action: 'login', nome: ${JSON.stringify(nome)}, pin: ${JSON.stringify(pin)} })).then((r) => r.ok)`);
    assert.equal(await login('luca', '246810'), true, 'Luca entra');
    // Cambia PIN di Luca
    await clic('[data-utente] [aria-label="Cambia il PIN di Luca"]');
    await attendi(`document.querySelector('#dlg-pin').open`);
    assert.equal(await testo('#dlg-pin-titolo'), 'Nuovo PIN di Luca');
    assert.match(await testo('#dlg-pin [data-campo=chi]'), /scollegato/);
    await imposta('#dlg-pin [name=pin]', '975310');
    await clic('#dlg-pin button[value=ok]');
    await attendi(`document.querySelector('#dlg-invito').open`);
    assert.equal(await testo('#dlg-invito-titolo'), 'PIN di Luca cambiato');
    assert.match(await testo('#dlg-invito [data-campo=testo]'), /è cambiato[\s\S]*PIN: 975310/);
    await clic('#dlg-invito button[value=chiudi]');
    assert.equal(await login('Luca', '246810'), false, 'il PIN vecchio non vale più');
    assert.equal(await login('Luca', '975310'), true, 'quello nuovo sì');
    // Qualcuno scritto nello Sheet senza PIN: l'admin lo vede e glielo imposta
    await p.valuta(`(() => { const db = JSON.parse(localStorage.getItem('cb.mock.db')); const f = db.fogli.find((x) => x.nome === 'utenti');
      f.celle.push(['u0123456789ab', 'Gipo', '', '', 'FALSE', '2026-12-21T10:00:00.000Z']); localStorage.setItem('cb.mock.db', JSON.stringify(db)); return true; })()`);
    await p.ricarica();
    await attendi(`document.querySelectorAll('.lista-utenti li').length === 5 && !!document.querySelector('.badge.senza-pin')`, { timeout: 10000, messaggio: 'Gipo senza PIN' });
    assert.match(await testo('.utenti-testa'), /5 utenti · 1 senza PIN/);
    await scatta('10f-utenti');
    await vai('#/profilo');
    await attendi(`document.querySelector('#pan-altro .avviso')`);
    assert.match(await testo('#pan-altro .avviso'), /1 utente non ha ancora il PIN/);
    await vai('#/utenti');
    await attendi(`!!document.querySelector('[aria-label="Imposta il PIN di Gipo"]')`);
    await clic('[aria-label="Imposta il PIN di Gipo"]');
    await attendi(`document.querySelector('#dlg-pin').open`);
    assert.equal(await testo('#dlg-pin-titolo'), 'PIN di Gipo');
    await imposta('#dlg-pin [name=pin]', '135790');
    await clic('#dlg-pin button[value=ok]');
    await attendi(`document.querySelector('#dlg-invito').open`);
    assert.equal(await testo('#dlg-invito-titolo'), 'Gipo può entrare');
    assert.match(await testo('#dlg-invito [data-campo=testo]'), /Safari[\s\S]*PIN: 135790/);
    await clic('#dlg-invito button[value=chiudi]');
    await attendi(`!document.querySelector('.badge.senza-pin')`);
    assert.equal(await login('Gipo', '135790'), true);
    await vai('#/profilo');
  });

  await passo('training: profilo atleta, livello, seduta con la forma (senza termometro), blocchi segnati, progetti 🚧, dita nel Timer', async () => {
    await vai('#/training');
    await attendi(`!!document.querySelector('.training')`);
    assert.equal(await p.valuta(`document.querySelector('#barra-tab a[aria-current=page]').dataset.tab`), 'training');
    assert.ok(await p.valuta(`!!document.querySelector('.livello-card .livello-grado')`), 'livello calcolato dal server');
    await scatta('11a-training');
    // Profilo atleta: privato, si salva subito
    await clic('[data-azione=atleta]');
    await attendi(`document.querySelector('#dlg-atleta').open`);
    assert.equal(await p.valuta(`document.querySelector('#dlg-atleta [name=grado_dichiarato]').options.length > 10`), true);
    await imposta('#dlg-atleta [name=anno_nascita]', '1990');
    await imposta('#dlg-atleta [name=peso]', '70');
    await imposta('#dlg-atleta [name=anni_arrampicata]', '6');
    await imposta('#dlg-atleta [name=sedute_settimana]', '3');
    await imposta('#dlg-atleta [name=grado_dichiarato]', '7A');
    await clic('#dlg-atleta button[value=ok]');
    await attendi(`document.querySelector('#t-atleta') && document.querySelector('#t-atleta').parentElement.textContent.includes('70 kg')`, { messaggio: 'profilo salvato' });
    // Test di forza
    await clic('[data-azione=nuovo-test]');
    await attendi(`document.querySelector('#dlg-test').open`);
    assert.equal(await p.valuta(`document.querySelector('#dlg-test [name=peso_corpo]').value`), '70', 'peso dal profilo');
    await imposta('#dlg-test [name=zavorra]', '14');
    await clic('#dlg-test button[value=ok]');
    await attendi(`[...document.querySelectorAll('.lista-sedute li')].some((li) => li.textContent.includes('120%'))`, { messaggio: 'test salvato: 120%' });
    // Seduta: si parte dalla proposta del giorno, qui Ripetizioni
    await clic('[data-azione=inizia][data-tipo=A]');
    await attendi(`!!document.querySelector('.seduta')`);
    assert.ok(await conta('.seduta .lista-seduta li') >= 1, 'riscaldamento');
    // Il salvataggio si vede da subito, in cima, e resta in vista scorrendo
    assert.match(await testo('.seduta-testa [data-azione=fine-seduta]'), /Salva/);
    assert.equal(await p.valuta(`getComputedStyle(document.querySelector('.seduta-testa')).position`), 'sticky');
    const altezzaTesta = await p.valuta(`document.querySelector('.seduta-testa').getBoundingClientRect().height`);
    assert.ok(altezzaTesta < 80, `in cima occupa una riga sola, non copre la seduta (${altezzaTesta}px)`);
    // Pre-riscaldamento a terra: 7 voci con la spunta, che resta
    assert.equal(await conta('.pre-riscaldamento [data-azione=pre]'), 7, 'pre-riscaldamento');
    await clic('.pre-riscaldamento [data-azione=pre][data-id=trazioni]');
    await attendi(`document.querySelector('.pre-riscaldamento [data-id=trazioni]').getAttribute('aria-pressed') === 'true'`, { messaggio: 'spunta del pre-riscaldamento' });
    // Spuntando un blocco del riscaldamento parte da solo il recupero, col blocco dopo
    const nRisc = await conta('.seduta [data-azione=riscaldato]');
    // Come su iPhone (Audio Session API): "playback" = il bip suona anche col silenzioso
    await p.valuta(`navigator.audioSession = navigator.audioSession || { type: 'auto' }; true`);
    await clic('.seduta [data-azione=riscaldato]');
    await attendi(`!!document.querySelector('.conto-recupero')`, { messaggio: 'parte il recupero' });
    assert.equal(await p.valuta(`navigator.audioSession.type`), 'playback', 'il bip del recupero suona anche in silenzioso');
    assert.match(await testo('.conto-recupero'), nRisc > 1 ? /poi:/ : /parte principale/);
    const secondi = `(() => { const [m, s] = document.querySelector('.conto-recupero [data-campo=tempo]').textContent.split(':').map(Number); return m * 60 + s; })()`;
    const all0 = await p.valuta(secondi);
    assert.ok([45, 90, 150, 240].some((x) => x - all0 >= 0 && x - all0 <= 3), `durata del recupero (${all0} s)`);
    await clic('.conto-recupero [data-azione=recupero-piu]');
    await attendi(`${secondi} >= ${all0 + 25}`, { messaggio: '+30 s' });
    await scatta('11a2-recupero');
    const altezzaConto = await p.valuta(`document.querySelector('.seduta-testa').getBoundingClientRect().height`);
    assert.ok(altezzaConto < 130, `col recupero l'intestazione resta bassa (${altezzaConto}px)`);
    const fuori = await p.valuta(`(() => { const t = document.querySelector('.seduta-testa').getBoundingClientRect(); const b = document.querySelector('.conto-recupero [data-azione=recupero-salta]').getBoundingClientRect(); return Math.round(b.right - t.right); })()`);
    assert.ok(fuori <= 0, `"Salta" sta dentro l'intestazione (${fuori}px fuori)`);
    // Aprendo un'altra pagina e tornando il conto continua da dov'era
    const fineConto = await p.valuta(`JSON.parse(localStorage.getItem('cb.seduta')).recupero.fine`);
    await vai('#/timer');
    await attendi(`location.hash === '#/timer' && document.querySelectorAll('.campo-num').length === 4`);
    await vai('#/training');
    await attendi(`!!document.querySelector('.conto-recupero')`, { messaggio: 'il conto continua' });
    assert.equal(await p.valuta(`JSON.parse(localStorage.getItem('cb.seduta')).recupero.fine`), fineConto);
    await clic('.conto-recupero [data-azione=recupero-salta]');
    await attendi(`!document.querySelector('.conto-recupero') && !JSON.parse(localStorage.getItem('cb.seduta')).recupero`, { messaggio: 'salta il recupero' });
    assert.equal(await p.valuta(`navigator.audioSession.type`), 'auto', 'finito il recupero l\'audio si libera: la musica può ripartire');
    // A zero: "Via!", poi la barra sparisce e il recupero non resta salvato
    await p.valuta(`(() => { const s = JSON.parse(localStorage.getItem('cb.seduta')); s.recupero = { fine: Date.now() + 2500, dopo: 'principale' }; localStorage.setItem('cb.seduta', JSON.stringify(s)); return true; })()`);
    await vai('#/timer');
    await attendi(`location.hash === '#/timer' && document.querySelectorAll('.campo-num').length === 4`);
    await vai('#/training');
    await attendi(`/Via!/.test(document.querySelector('.conto-recupero.via')?.textContent || '')`, { messaggio: 'Via! a fine recupero' });
    await attendi(`!document.querySelector('.conto-recupero') && !JSON.parse(localStorage.getItem('cb.seduta')).recupero`, { messaggio: 'finito il recupero la barra sparisce' });
    // Togliendo la spunta il conto si ferma
    await clic('.seduta [data-azione=riscaldato]'); // tolta
    await clic('.seduta [data-azione=riscaldato]'); // rimessa: riparte
    await attendi(`!!document.querySelector('.conto-recupero')`);
    await clic('.seduta [data-azione=riscaldato]'); // tolta: si ferma
    await attendi(`!document.querySelector('.conto-recupero') && !JSON.parse(localStorage.getItem('cb.seduta')).recupero`, { messaggio: 'togliendo la spunta il conto si ferma' });
    await clic('[data-azione=vai-termometro]');
    await attendi(`!!document.querySelector('.forma')`);
    assert.equal(await conta('.seduta select'), 0, 'finito il riscaldamento non si chiedono tentativi su nessun blocco');
    await clic('[data-azione=forma][data-valore="2"]');
    await attendi(`document.querySelector('input[name=versione][value=stanco]')?.checked`, { messaggio: 'forma 2 → versione "stanco" consigliata' });
    await scatta('11b-termometro');
    await clic('[data-azione=vai-principale]');
    await attendi(`document.querySelectorAll('.lista-seduta.principale li').length >= 1`, { messaggio: 'parte principale' });
    const primo = await p.valuta(`document.querySelector('.lista-seduta.principale [data-azione=esito]').dataset.id`);
    await imposta(`[data-tentativi="${primo}"]`, '2');
    await clic(`[data-azione=esito][data-ok="1"][data-id="${primo}"]`);
    await attendi(`!!document.querySelector('.lista-seduta.principale .esito.ok')`, { messaggio: 'blocco segnato' });
    // Dita: il protocollo si apre nel Timer con i suoi tempi, e si torna alla seduta
    await attendi(`!!document.querySelector('.dita-card')`);
    await scatta('11c-seduta');
    if (await conta('[data-azione=apri-timer]')) {
      assert.ok(await conta('.dita-card .disegno-bm, .dita-card .disegno-campus, .dita-card .elenco-istruzioni'), 'scheda dell\'attrezzo nella seduta');
      // Fase di forza, prima settimana, test a 120%: sospensioni massime, 3 serie, carico dall'85% del test
      assert.match(await testo('.dita-card .dose-oggi'), /Oggi: 3 serie da 10 s, carico \+1,5 kg/);
      await clic('[data-azione=apri-timer]');
      await attendi(`location.hash === '#/timer' && document.querySelectorAll('.campo-num').length === 4`);
      const imp = await p.valuta(`JSON.parse(localStorage.getItem('cb.training'))`);
      assert.equal(imp.lavoro, 10, `tempi delle sospensioni massime nel Timer: ${JSON.stringify(imp)}`);
      assert.equal(imp.round, 3, 'le serie di oggi');
      await vai('#/training');
      await attendi(`!!document.querySelector('.seduta .dita-card')`, { messaggio: 'la seduta è ancora lì' });
      await clic('[data-azione=dita-fatta]');
    }
    await clic('[data-azione=fine-seduta]');
    await attendi(`!document.querySelector('.seduta') && document.querySelectorAll('.lista-sedute li').length >= 2`, { messaggio: 'seduta salvata' });
    await codaVuota();
    const db = await dbMock();
    const sedute = righe(db, 'sedute');
    assert.equal(sedute.length, 1);
    assert.equal(sedute[0][3], 'A');
    assert.equal(sedute[0][4], 'stanco');
    assert.equal(righe(db, 'profili').length, 1);
    assert.equal(righe(db, 'test_forza').length, 1);
    // L'ultima su quel blocco: i passi prima possono averne segnate altre sullo stesso blocco (scelto a caso)
    const salitaRip = righe(db, 'salite').filter((x) => x[2] === primo && x[8]).at(-1);
    assert.ok(salitaRip && ['prima', 'ripetizione'].includes(salitaRip[8]) && salitaRip[7] === '2', 'salita segnata coi tentativi e il tipo');
    // Progetti: oltre ai blocchi al limite ci sono tutti i progetti 🚧 in apertura, anche senza grado
    await p.valuta(`import(new URL('js/dati.js', location.href).href).then((d) => {
      const prese = d.getStato().prese.slice(0, 3).map((x, i) => ({ id: x.id, tipo: i === 0 ? 'partenza' : i === 2 ? 'top' : 'mano' }));
      d.esegui('createBlock', { blocco: { id: 'b_e2e_gen', nome: '', grado: '', prese, note: 'generato' } });
      return true;
    })`);
    await clic('[data-azione=inizia][data-tipo=B]');
    await attendi(`!!document.querySelector('.seduta')`);
    await clic('[data-azione=vai-termometro]');
    await clic('[data-azione=forma][data-valore="4"]');
    await clic('[data-azione=vai-principale]');
    await attendi(`!!document.querySelector('.lista-seduta.progetti [data-tentativi="b_e2e_gen"]')`, { messaggio: 'il progetto senza grado è nella seduta Progetti' });
    const larghezzaNome = await p.valuta(`document.querySelector('.lista-seduta.progetti .riga-blocco .senza-nome').getBoundingClientRect().width`);
    assert.ok(larghezzaNome > 80, `il nome sta su una riga, non in colonna (${larghezzaNome}px)`);
    // Il recupero dei Progetti usa lo stesso conto, in cima
    await clic('[data-azione=recupero]');
    await attendi(`/^[34]:/.test(document.querySelector('.conto-recupero [data-campo=tempo]')?.textContent || '')`, { messaggio: 'recupero di 4 minuti in cima' });
    await clic('.conto-recupero [data-azione=recupero-salta]');
    await attendi(`!document.querySelector('.conto-recupero')`);
    await scatta('11d-progetti');
    // Una seduta Progetti già aperta prima della correzione (senza l'elenco dei 🚧) li mostra lo stesso
    await p.valuta(`(() => { const s = JSON.parse(localStorage.getItem('cb.seduta')); delete s.composizione.progetti; localStorage.setItem('cb.seduta', JSON.stringify(s)); return true; })()`);
    await vai('#/timer');
    await attendi(`location.hash === '#/timer' && document.querySelectorAll('.campo-num').length === 4`);
    await vai('#/training');
    await attendi(`!!document.querySelector('.lista-seduta.progetti [data-tentativi="b_e2e_gen"]')`, { messaggio: 'anche la seduta già aperta ha i 🚧' });
    // Oggi c'è già una seduta salvata: prima di salvarne un'altra lo chiede
    await clic('.seduta-testa [data-azione=fine-seduta]');
    await attendi(`document.querySelector('#dlg-conferma').open`);
    assert.match(await testo('#dlg-conferma-titolo'), /già salvato una seduta/);
    await clic('#dlg-conferma button[value=no]');
    await attendi(`!document.querySelector('#dlg-conferma').open && !!document.querySelector('.seduta')`, { messaggio: 'non salvata, ancora aperta' });
    await clic('[data-azione=annulla-seduta]');
    await attendi(`document.querySelector('#dlg-conferma').open`);
    await clic('#dlg-conferma-ok');
    await attendi(`!document.querySelector('.seduta')`);
    // Una seduta rimasta aperta fino al giorno dopo si salva da sola (con la sua data), non si perde
    await p.valuta(`import(new URL('js/dati.js', location.href).href).then((d) => {
      const ieri = new Date(Date.now() - 864e5);
      const data = ieri.getFullYear() + '-' + String(ieri.getMonth() + 1).padStart(2, '0') + '-' + String(ieri.getDate()).padStart(2, '0');
      localStorage.setItem('cb.seduta', JSON.stringify({
        id: 'q_e2e_ieri', utente_id: d.getMe().id, data, inizio: Date.now() - 864e5, tipo: 'B', fase: 'principale',
        composizione: { riscaldamento: [], principale: ['${primo}'], progetti: [] }, riscaldati: [], esiti: { '${primo}': { ok: false, tentativi: 4 } },
        forma: 3, termometro: null, versione: 'piena', versioneScelta: 'piena', dita: '', ditaFatta: false,
      }));
      return true;
    })`);
    await vai('#/timer');
    await attendi(`location.hash === '#/timer' && document.querySelectorAll('.campo-num').length === 4`);
    await vai('#/training');
    await attendi(`[...document.querySelectorAll('.toast')].some((t) => /rimasta aperta/.test(t.textContent))`, { messaggio: 'avvisa che l\'ha salvata' });
    assert.equal(await conta('.seduta'), 0, 'e non è più aperta');
    await codaVuota();
    const salvataDaSola = righe(await dbMock(), 'sedute').find((x) => x[0] === 'q_e2e_ieri');
    assert.ok(salvataDaSola, 'seduta di ieri salvata');
    assert.deepEqual([salvataDaSola[3], String(salvataDaSola[8]), String(salvataDaSola[9])], ['B', '1', ''], 'tipo, blocchi segnati, niente durata');
    await p.valuta(`localStorage.removeItem('cb.training'); localStorage.removeItem('cb.training.blocchi'); true`);
  });

  await passo('provato e non chiuso: dalla pagina del blocco, privato, nel diario', async () => {
    // un blocco che non ho ancora salito
    await vai('#/blocchi');
    await attendi(`document.querySelectorAll('.lista-blocchi .voce').length >= 1`);
    const libero = await p.valuta(`(() => { const v = [...document.querySelectorAll('.lista-blocchi .voce')].find((x) => !x.textContent.includes('Salito')); return v ? v.getAttribute('href') : null; })()`);
    assert.ok(libero, 'serve un blocco non salito');
    await vai(libero);
    await attendi(`!!document.querySelector('[data-azione=provato]')`, { messaggio: 'pulsante provato' });
    await clic('[data-azione=provato]');
    await attendi(`document.querySelector('#dlg-provato').open`);
    await imposta('#dlg-provato [name=tentativi]', '4');
    await imposta('#dlg-provato [name=nota]', 'il lancio no');
    await clic('#dlg-provato button[value=ok]');
    await attendi(`!document.querySelector('#dlg-provato').open`);
    await clic('[data-azione=espandi]');
    await attendi(`!!document.querySelector('.badge.provato')`, { messaggio: 'i miei tentativi nei dettagli' });
    assert.match(await testo('.badge.provato'), /4 tentativi/);
    await vai('#/profilo');
    await attendi(`document.querySelector('.profilo')`);
    assert.ok(await p.valuta(`!!document.querySelector('.riga-livello')`), 'livello nel riepilogo');
    await clic('#tab-diario');
    await attendi(`!!document.querySelector('#pan-diario li.provato')`, { messaggio: 'provato nel diario' });
    await scatta('11d-diario-provato');
    await clic('#tab-riepilogo');
  });

  await passo('schede attrezzi: Beastmaker disegnato con le prese, pan Güllich con le mosse', async () => {
    await vai('#/schede');
    await attendi(`document.querySelectorAll('.lista-schede li').length === 10`, { messaggio: '10 schede' });
    await vai('#/scheda/bm1000-rip');
    await attendi(`document.querySelectorAll('.disegno-bm').length === 3`, { messaggio: '3 esercizi col disegno' });
    assert.equal(await conta('.esercizi-bm li:first-child .bm-presa.accesa'), 4, 'tacca grande e media, a sinistra e a destra');
    await scatta('12a-scheda-bm1000');
    await vai('#/scheda/bm2000-rip');
    await attendi(`document.querySelectorAll('.disegno-bm').length === 5`);
    await scatta('12b-scheda-bm2000');
    await vai('#/scheda/campus-3');
    await attendi(`document.querySelectorAll('.disegno-campus').length >= 5`, { messaggio: 'problemi sul 3 cm' });
    await scatta('12c-scheda-campus3');
    await vai('#/scheda/campus-2');
    await attendi(`document.querySelectorAll('.disegno-campus').length >= 5`);
    assert.match(await testo('.scheda'), /1 cm/, 'spiega perché la destra non si usa');
    await scatta('12d-scheda-campus2');
  });

  await passo('timer: tabata impostabile, solo timer di base, blocchi a scelta, timer fino alla fine', async () => {
    await vai('#/timer');
    await attendi(`document.querySelectorAll('.campo-num').length === 4`);
    assert.equal(await p.valuta(`document.querySelector('#barra-tab a[aria-current=page]').dataset.tab`), 'timer');
    assert.equal(await p.valuta(`document.querySelector('#tb-blocchi').checked`), false, 'di base niente blocchi');
    assert.equal(await conta('.proposti li'), 0, 'nessun blocco proposto finché l\'interruttore è spento');
    assert.match(await testo('#durata'), /4:00/, 'di base 20"/10" × 8 + 10" di preparazione');
    await clic('[data-passo="round:1"]');
    assert.equal(await p.valuta(`document.querySelector('#tb-round').value`), '9');
    for (const [k, v] of [['lavoro', '5'], ['riposo', '0'], ['round', '2'], ['preparazione', '0']]) await imposta(`#tb-${k}`, v);
    assert.match(await testo('#durata'), /0:10/);
    assert.equal(await p.valuta(`JSON.parse(localStorage.getItem('cb.training')).lavoro`), 5, 'impostazioni ricordate');
    await scatta('10c-training');

    // Solo timer. navigator.audioSession c'è solo su Safari: qui lo si simula per vedere che lo usa
    await p.valuta(`Object.defineProperty(navigator, 'audioSession', { value: { type: 'auto' }, configurable: true }); true`);
    await clic('[data-azione=inizia]');
    await attendi(`document.querySelector('#dlg-timer').open && document.querySelector('.timer').dataset.fase === 'lavoro'`, { messaggio: 'timer partito' });
    assert.equal(await p.valuta(`navigator.audioSession.type`), 'playback', 'bip anche col silenzioso');
    assert.ok(await p.valuta(`document.querySelector('.timer').classList.contains('solo') && document.querySelector('.timer-pannello').hidden`), 'solo il timer, senza foto');
    await scatta('10d-timer-solo');
    await clic('[data-timer=stop]');
    await attendi(`!document.querySelector('#dlg-timer').open`);
    // l'evento "close" del dialog arriva un attimo dopo che "open" è diventato falso
    await attendi(`navigator.audioSession.type === 'auto'`, { timeout: 2000, messaggio: 'audio liberato alla chiusura' });

    // Con i blocchi
    await clic('#tb-blocchi');
    await attendi(`document.querySelectorAll('.proposti li').length >= 1`, { messaggio: 'blocchi proposti' });
    assert.equal(await p.valuta(`localStorage.getItem('cb.training.blocchi')`), '1', 'scelta ricordata');
    assert.equal(await p.valuta(`document.activeElement.id`), 'tb-blocchi', 'il punto resta sull\'interruttore');
    await scatta('10e-training-blocchi');
    await clic('[data-azione=inizia]');
    await attendi(`document.querySelector('#dlg-timer').open && document.querySelector('.timer').dataset.fase === 'lavoro'`, { messaggio: 'timer partito' });
    assert.match(await testo('.timer-round'), /Round 1 di 2/);
    assert.ok(await p.valuta(`!document.querySelector('.timer').classList.contains('solo') && !document.querySelector('.timer-pannello').hidden && document.querySelectorAll('#timer-pannello .g-anelli circle').length > 0`), 'prese del blocco nel timer');
    await scatta('10f-timer-blocchi');
    await attendi(`document.querySelector('.timer').dataset.fase === 'fine'`, { timeout: 15000, messaggio: 'training finito' });
    await attendi(`!!document.querySelector('.festa')`, { timeout: 1500 });
    await clic('[data-timer=stop]');
    await attendi(`!document.querySelector('#dlg-timer').open`);
    // rimette le impostazioni di base per non influenzare altro
    await p.valuta(`localStorage.removeItem('cb.training'); localStorage.removeItem('cb.training.blocchi'); delete navigator.audioSession; true`);
  });

  await passo('permessi lato interfaccia per un utente normale', async () => {
    await p.valuta(`['cb.sessione', 'cb.server', 'cb.coda'].forEach((k) => localStorage.removeItem(k)); true`);
    await riapri('#/login');
    await attendi(`!!document.querySelector('#f-login')`);
    await imposta('#login-nome', 'marco');
    await imposta('#login-pin', '1111');
    await clic('#login-invia');
    await attendi(`document.querySelectorAll('.lista-blocchi .voce').length === 6`);
    await vai('#/blocco/bdemo3');
    await attendi(`document.querySelector('.info-testa')`);
    assert.equal(await conta('a[href^="#/modifica"]'), 0, 'niente Modifica sui blocchi altrui');
    assert.equal(await conta('[data-azione=benchmark]'), 0);
    await vai('#/blocco/bdemo1');
    await attendi(`document.querySelector('.info-testa')`);
    assert.equal(await conta('a[href^="#/modifica"]'), 0, 'niente Modifica sul proprio benchmark');
    assert.match(await testo('.info-dettagli'), /solo l'admin/);
    await vai('#/modifica/bdemo1');
    await attendi(`document.querySelector('.messaggio')`);
    assert.match(await testo('.messaggio'), /benchmark/);
    await vai('#/mappa');
    await attendi(`document.querySelector('.messaggio')`);
    assert.match(await testo('.messaggio'), /Solo l'admin/);
    await vai('#/blocco/bdemo4');
    await attendi(`document.querySelector('.info-testa')`);
    assert.equal(await conta('a[href^="#/modifica"]'), 1, 'Modifica sul proprio blocco');
  });

  await passo('sessione scaduta: si torna al login', async () => {
    await p.valuta(`(() => { const s = JSON.parse(localStorage.getItem('cb.sessione')); s.token = 'f'.repeat(64); localStorage.setItem('cb.sessione', JSON.stringify(s)); return true; })()`);
    await riapri('#/blocchi');
    await attendi(`location.hash === '#/login' && document.querySelector('#login-errore').textContent.includes('Sessione scaduta')`);
    assert.equal(await p.valuta(`document.querySelector('#login-nome').value`), 'Marco');
  });

  await passo('nessun errore JavaScript in console', async () => {
    const errori = p.console.filter((r) => r.startsWith('[eccezione]') || r.startsWith('[error]'));
    assert.deepEqual(errori, []);
  });

  await passo('iPhone dalla Home: con la fascia fuori pagina la barra in basso non le lascia altro spazio', async () => {
    p = await browser.nuovaPagina();
    // Come un iPhone 13 con l'app aperta dalla Home: schermo alto 844 punti, pagina solo 797
    const metriche = (altezza) => p.cmd('Emulation.setDeviceMetricsOverride', {
      width: 390, height: altezza, deviceScaleFactor: 2, mobile: true, screenWidth: 390, screenHeight: 844,
    });
    await metriche(797);
    await p.cmd('Page.addScriptToEvaluateOnNewDocument', { source: `Object.defineProperty(Navigator.prototype, 'standalone', { get: () => true, configurable: true });` });
    await p.vai(`${BASE}/?mock&nosw#/login`);
    await attendi(`!!window.__catAvviata`);
    assert.ok(await p.valuta(`document.documentElement.classList.contains('fascia-sotto')`), 'fascia sotto la pagina riconosciuta');
    assert.equal(await p.valuta(`getComputedStyle(document.documentElement).getPropertyValue('--sotto').trim()`), '0px');
    // Se iOS un giorno allunga la pagina fino in fondo: niente fascia, torna lo spazio per la linea
    await metriche(844);
    await attendi(`!document.documentElement.classList.contains('fascia-sotto')`, { messaggio: 'pagina intera: niente fascia' });
  });

  // --- Service worker: dopo la prima visita l'app si apre anche offline ---
  await nuovaPaginaTelefono();
  await passo('service worker: una versione nuova si applica da sola all\'apertura', async () => {
    await p.vai(`${BASE}/?mock#/login`);
    await attendi(`navigator.serviceWorker.controller !== null`, { timeout: 10000, messaggio: 'service worker attivo' });
    await imposta('#login-nome', 'Giulia');
    await imposta('#login-pin', '2222');
    await clic('#login-invia');
    await attendi(`document.querySelectorAll('.lista-blocchi .voce').length === 6`);
    await pausa(300);
    // Sul server arriva una versione nuova di config.js: la prima apertura usa ancora la cache,
    // poi l'app se ne accorge e si ricarica da sola.
    sovrascritture.set('/config.js', `${CONFIG_ORIGINALE}\nself.CATBOARD_CONFIG.VERSIONE_TEST = 2;\n`);
    await p.ricarica();
    await attendi(`self.CATBOARD_CONFIG.VERSIONE_TEST === 2`, { timeout: 12000, messaggio: 'ricaricata con la versione nuova' });
    assert.ok(await p.valuta(`!!sessionStorage.getItem('cb.ricarica')`), 'ricarica automatica');
    await attendi(`document.querySelectorAll('.lista-blocchi .voce').length === 6`);
    // Ritorno in primo piano: la pagina chiede un controllo. Appena ricaricata non si ricarica
    // di nuovo, mostra il pulsante Aggiorna.
    sovrascritture.set('/config.js', `${CONFIG_ORIGINALE}\nself.CATBOARD_CONFIG.VERSIONE_TEST = 3;\n`);
    await p.valuta(`navigator.serviceWorker.controller.postMessage({ tipo: 'controlla' }); true`);
    await attendi(`[...document.querySelectorAll('.toast')].some((t) => t.textContent.includes('nuova versione'))`, { timeout: 8000, messaggio: 'avviso di nuova versione' });
    assert.equal(await p.valuta(`self.CATBOARD_CONFIG.VERSIONE_TEST`), 2, 'niente seconda ricarica automatica');
    // Pulizia per il passo successivo: si esce (config.js resta alla versione 3, già in cache)
    await p.valuta(`localStorage.removeItem('cb.sessione'); true`);
    await p.vai('about:blank');
  });

  await passo('service worker: se cambia un file dell\'app si aggiornano tutti insieme', async () => {
    // Caso più comune: cambia solo un file JS (non sw.js né config.js)
    await p.vai(`${BASE}/?mock#/login`);
    await attendi(`navigator.serviceWorker.controller !== null`, { timeout: 10000 });
    await p.valuta(`sessionStorage.removeItem('cb.ricarica'); true`);
    const ui = readFileSync(new URL('../js/ui.js', import.meta.url), 'utf8');
    sovrascritture.set('/js/ui.js', `${ui}\n// marcatore-e2e\n`);
    await p.ricarica();
    await attendi(`caches.open('catboard-v2').then((c) => c.match('js/ui.js')).then((r) => r.text()).then((t) => t.includes('marcatore-e2e'))`,
      { timeout: 10000, messaggio: 'il file nuovo è in cache' });
    await attendi(`!!window.__catAvviata`, { messaggio: 'l\'app è partita' });
    // (l'override resta: così il passo dopo non vede altri cambi)
    await p.vai('about:blank');
  });
  await passo('service worker: l\'app si apre offline dalla cache', async () => {
    await p.vai(`${BASE}/?mock#/login`);
    await attendi(`navigator.serviceWorker.controller !== null`, { timeout: 10000, messaggio: 'service worker attivo' });
    // la pagina può ricaricarsi da sola se il service worker trova file nuovi: si aspetta il modulo pronto
    await pausa(1500);
    // Il passo prima toglie la sessione da localStorage alle spalle dell'app: se nel frattempo finisce
    // una sincronizzazione, l'app la riscrive dalla memoria e qui si riparte già dentro. Va bene uguale.
    await attendi(`!!window.__catAvviata && (!!document.querySelector('#login-nome') || document.querySelectorAll('.lista-blocchi .voce').length === 6)`,
      { timeout: 10000, messaggio: 'app pronta (accesso o lista)' });
    if (await p.valuta(`!!document.querySelector('#login-nome')`)) {
      await imposta('#login-nome', 'Giulia');
      await imposta('#login-pin', '2222');
      await clic('#login-invia');
    }
    await attendi(`document.querySelectorAll('.lista-blocchi .voce').length === 6`);
    await vai('#/blocco/bdemo2');
    await attendi(`document.querySelector('.pannello-stage img')?.naturalWidth > 0`);
    await pausa(500);
    // Spengo il server: da qui in poi la rete non risponde più
    server.closeAllConnections();
    server.close();
    await riapri('#/blocchi');
    await attendi(`document.querySelectorAll('.lista-blocchi .voce').length === 6`, { messaggio: 'lista dalla cache offline' });
    await vai('#/blocco/bdemo2');
    await attendi(`document.querySelector('.pannello-stage img')?.naturalWidth > 0`, { messaggio: 'foto dalla cache offline' });
    await attendi(`document.querySelector('#indicatore-sync').dataset.fase === 'errore'`, { timeout: 6000 });
    await scatta('11-offline-sw');
  });

  console.log(`\nTutti i ${passi} passi superati. Screenshot in ${CARTELLA}`);
} finally {
  await browser.chiudi();
  server.close();
}
