/**
 * Finto backend per la demo (?mock): esegue il VERO apps-script/Code.gs nel browser
 * su un finto Sheet salvato in localStorage, con un ritardo simile ad Apps Script.
 * Serve per provare l'app senza Google e per i test end-to-end.
 */
import { creaAmbienteGas, caricaCodice, chiamaDoPost } from './gas-shim.js';

const K_DB = 'cb.mock.db';
const K_OFFLINE = 'cb.mock.offline';
let pronto = null;

export const isOffline = () => localStorage.getItem(K_OFFLINE) === '1';
export function impostaOffline(v) {
  if (v) localStorage.setItem(K_OFFLINE, '1');
  else localStorage.removeItem(K_OFFLINE);
}
export function reimposta() {
  localStorage.removeItem(K_DB);
  pronto = null;
}

const giorniFa = (n) => {
  const d = new Date(Date.now() - n * 864e5);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** Sceglie prese lungo una "linea" verticale della foto segnaposto. */
function linea(prese, xCentro, banda, { mani = 4, piedi = 2, partenze = 1, top = 1 } = {}) {
  const muro = prese.filter((p) => p.y < 88 && Math.abs(p.x - xCentro) < banda).sort((a, b) => b.y - a.y);
  const kick = prese.filter((p) => p.y >= 88).sort((a, b) => Math.abs(a.x - xCentro) - Math.abs(b.x - xCentro));
  const scelte = [];
  muro.slice(0, partenze).forEach((p) => scelte.push({ id: p.id, tipo: 'partenza' }));
  const centrali = muro.slice(partenze, muro.length - top);
  const passo = Math.max(1, Math.floor(centrali.length / mani));
  for (let i = 0; i < centrali.length && scelte.length < partenze + mani; i += passo) scelte.push({ id: centrali[i].id, tipo: 'mano' });
  muro.slice(muro.length - top).forEach((p) => scelte.push({ id: p.id, tipo: 'top' }));
  kick.slice(0, piedi).forEach((p) => scelte.push({ id: p.id, tipo: 'piede' }));
  return scelte;
}

async function semina(gas) {
  gas.setup();
  gas.creaUtente('Francesco', '1234', true);
  gas.creaUtente('Marco', '1111', false);
  gas.creaUtente('Giulia', '2222', false);
  const post = (corpo) => {
    const r = chiamaDoPost(gas, corpo);
    if (!r.ok) throw new Error(`Seme demo: ${r.errore}`);
    return r;
  };
  const tok = {
    f: post({ action: 'login', nome: 'Francesco', pin: '1234' }).token,
    m: post({ action: 'login', nome: 'Marco', pin: '1111' }).token,
    g: post({ action: 'login', nome: 'Giulia', pin: '2222' }).token,
  };
  const prese = await (await fetch(new URL('./prese-segnaposto.json', import.meta.url))).json();
  post({ action: 'saveHolds', token: tok.f, prese });

  const blocchi = [
    { id: 'bdemo1', chi: 'm', nome: 'Il gatto con gli stivali', grado: '6A', x: 15, opz: { mani: 4 } },
    { id: 'bdemo2', chi: 'g', nome: 'Miagolio', grado: '6C+', x: 50, opz: { mani: 3, partenze: 2 } },
    { id: 'bdemo3', chi: 'f', nome: 'Fusa sul tetto', grado: '7A', x: 82, opz: { mani: 3 }, note: 'Partenza seduta. Niente spigolo a destra.' },
    { id: 'bdemo4', chi: 'm', nome: 'Coda di paglia', grado: '5+', x: 34, opz: { mani: 5 } },
    { id: 'bdemo5', chi: 'f', nome: 'Gatto nero', grado: '7B', x: 66, opz: { mani: 2, top: 2 } },
  ];
  for (const b of blocchi) {
    post({
      action: 'createBlock', token: tok[b.chi],
      blocco: { id: b.id, nome: b.nome, grado: b.grado, note: b.note || '', prese: linea(prese, b.x, 13, b.opz) },
    });
  }
  post({ action: 'setBenchmark', token: tok.f, id: 'bdemo1', benchmark: true });
  post({ action: 'setBenchmark', token: tok.f, id: 'bdemo3', benchmark: true });
  const salita = (t, id, blocco, giorni, extra = {}) => post({
    action: 'logSend', token: tok[t], salita: { id, blocco_id: blocco, data: giorniFa(giorni), flash: false, grado_proposto: '', nota: '', ...extra },
  });
  salita('g', 'sdemo01', 'bdemo1', 20, { flash: true });
  salita('f', 'sdemo02', 'bdemo1', 18);
  salita('m', 'sdemo03', 'bdemo2', 9, { grado_proposto: '6C' });
  salita('f', 'sdemo04', 'bdemo2', 7, { grado_proposto: '7A', nota: 'Il lancio finale è duro!' });
  salita('f', 'sdemo05', 'bdemo4', 3, { flash: true, grado_proposto: '5+' });
  salita('g', 'sdemo06', 'bdemo4', 2, { grado_proposto: '6A' });
  salita('g', 'sdemo07', 'bdemo3', 1, { nota: 'Finalmente!' });
  post({ action: 'toggleProject', token: tok.m, blocco_id: 'bdemo3', attivo: true });
  post({ action: 'toggleProject', token: tok.f, blocco_id: 'bdemo5', attivo: true });
}

async function prepara() {
  const codice = await (await fetch(new URL('../apps-script/Code.gs', import.meta.url), { cache: 'no-store' })).text();
  let salvato = null;
  try { salvato = JSON.parse(localStorage.getItem(K_DB)); } catch (e) { salvato = null; }
  const amb = creaAmbienteGas({ stato: salvato });
  const gas = caricaCodice(codice, amb.globali);
  const salva = () => localStorage.setItem(K_DB, JSON.stringify(amb.esporta()));
  if (!salvato) {
    await semina(gas);
    salva();
  }
  return { gas, salva };
}

/** Come una chiamata HTTP alla Web App: JSON in, JSON out, con ritardo e offline simulati. */
export async function chiama(corpo) {
  if (!pronto) pronto = prepara();
  const { gas, salva } = await pronto;
  await new Promise((r) => setTimeout(r, 350 + Math.random() * 650));
  if (isOffline()) throw new Error('Offline (simulato)');
  const risposta = chiamaDoPost(gas, JSON.parse(JSON.stringify(corpo)));
  salva();
  return risposta;
}
