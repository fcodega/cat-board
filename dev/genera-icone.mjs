/**
 * Rigenera le icone in icons/ usando strumenti/genera-icone.html in un Edge/Chrome headless.
 *   node dev/genera-icone.mjs            → sfondo predefinito
 *   node dev/genera-icone.mjs "#7c3aed"  → sfondo a scelta
 * (Senza Node: apri strumenti/genera-icone.html nel browser e scarica i file.)
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { avviaBrowser } from './cdp.mjs';

const sfondo = process.argv[2] || '#1e293b';
const radice = fileURLToPath(new URL('..', import.meta.url));
const pagina = pathToFileURL(`${radice}strumenti/genera-icone.html`).href;

const browser = await avviaBrowser();
try {
  const p = await browser.nuovaPagina();
  await p.vai(pagina);
  const icone = await p.valuta(`generaIcone(${JSON.stringify(sfondo)})`);
  mkdirSync(`${radice}icons`, { recursive: true });
  for (const [nome, dataUrl] of Object.entries(icone)) {
    const buf = Buffer.from(dataUrl.split(',')[1], 'base64');
    writeFileSync(`${radice}icons/${nome}`, buf);
    console.log(`icons/${nome}  ${buf.length} byte`);
  }
} finally {
  await browser.chiudi();
}
