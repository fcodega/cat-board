/**
 * Mini client Chrome DevTools Protocol, senza dipendenze (usa il WebSocket integrato di Node ≥ 22).
 * Avvia Edge/Chrome headless con un profilo temporaneo: serve per generare le icone
 * e per i test end-to-end (dev/e2e.mjs).
 */
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const PERCORSI = [
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
];

export function trovaBrowser() {
  const p = process.env.BROWSER_PATH || PERCORSI.find((x) => existsSync(x));
  if (!p) throw new Error('Nessun Edge/Chrome trovato: imposta BROWSER_PATH.');
  return p;
}

export async function avviaBrowser() {
  const profilo = mkdtempSync(join(tmpdir(), 'catboard-cdp-'));
  const proc = spawn(trovaBrowser(), [
    '--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profilo}`,
    '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--hide-scrollbars',
    '--disable-features=Translate,msEdgeSidebarV2', 'about:blank',
  ], { stdio: ['ignore', 'ignore', 'pipe'] });

  const wsUrl = await new Promise((ok, ko) => {
    let buf = '';
    const t = setTimeout(() => ko(new Error('Il browser non si è avviato in tempo.')), 30000);
    proc.stderr.on('data', (d) => {
      buf += d;
      const m = buf.match(/DevTools listening on (ws:\/\/\S+)/);
      if (m) { clearTimeout(t); ok(m[1]); }
    });
    proc.on('exit', (c) => { clearTimeout(t); ko(new Error(`Il browser è uscito (codice ${c}).`)); });
  });

  const ws = new WebSocket(wsUrl);
  await new Promise((ok, ko) => { ws.onopen = ok; ws.onerror = () => ko(new Error('WebSocket CDP non raggiungibile')); });
  let ultimoId = 0;
  const attese = new Map();
  const ascoltatori = new Set();
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && attese.has(m.id)) {
      const { ok, ko } = attese.get(m.id);
      attese.delete(m.id);
      if (m.error) ko(new Error(`${m.error.message} ${m.error.data || ''}`)); else ok(m.result);
    } else {
      for (const f of ascoltatori) f(m);
    }
  };
  const invia = (method, params = {}, sessionId = undefined) => new Promise((ok, ko) => {
    const id = ++ultimoId;
    attese.set(id, { ok, ko });
    ws.send(JSON.stringify({ id, method, params, sessionId }));
  });

  async function nuovaPagina() {
    const { targetId } = await invia('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await invia('Target.attachToTarget', { targetId, flatten: true });
    const cmd = (m, p) => invia(m, p, sessionId);
    const console = [];
    const attendiEvento = (nome, ms = 20000) => new Promise((ok, ko) => {
      const t = setTimeout(() => { ascoltatori.delete(f); ko(new Error(`Timeout in attesa di ${nome}`)); }, ms);
      function f(m) {
        if (m.sessionId === sessionId && m.method === nome) { clearTimeout(t); ascoltatori.delete(f); ok(m.params); }
      }
      ascoltatori.add(f);
    });
    ascoltatori.add((m) => {
      if (m.sessionId !== sessionId) return;
      if (m.method === 'Runtime.consoleAPICalled') console.push(`[${m.params.type}] ${m.params.args.map((a) => a.value ?? a.description).join(' ')}`);
      if (m.method === 'Runtime.exceptionThrown') console.push(`[eccezione] ${m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text}`);
    });
    await cmd('Page.enable');
    await cmd('Runtime.enable');
    return {
      cmd,
      console,
      attendiEvento,
      async vai(url) {
        const caricata = attendiEvento('Page.loadEventFired');
        await cmd('Page.navigate', { url });
        await caricata;
      },
      async ricarica() {
        const caricata = attendiEvento('Page.loadEventFired');
        await cmd('Page.reload', { ignoreCache: false });
        await caricata;
      },
      async valuta(espressione) {
        const r = await cmd('Runtime.evaluate', { expression: espressione, awaitPromise: true, returnByValue: true });
        if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
        return r.result.value;
      },
      async screenshot(file) {
        const { data } = await cmd('Page.captureScreenshot', { format: 'png' });
        writeFileSync(file, Buffer.from(data, 'base64'));
      },
    };
  }

  async function chiudi() {
    try { await invia('Browser.close'); } catch { /* già chiuso */ }
    ws.close();
    await new Promise((r) => setTimeout(r, 400));
    proc.kill();
    try { rmSync(profilo, { recursive: true, force: true }); } catch { /* file ancora bloccati su Windows */ }
  }

  return { nuovaPagina, chiudi };
}
