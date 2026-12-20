/**
 * Server statico minimale per provare Cat Climbing in locale (niente dipendenze).
 *   node dev/server.mjs            → http://localhost:8080/?mock  (demo con finto backend)
 *   PORT=3000 node dev/server.mjs
 */
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const RADICE = resolve(fileURLToPath(new URL('..', import.meta.url)));
const TIPI = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.gs': 'text/plain; charset=utf-8',
  '.md': 'text/plain; charset=utf-8',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
};

/** sovrascritture: Map percorso → contenuto, per simulare nei test un file cambiato sul server. */
export function avviaServer(porta = 8080, sovrascritture = new Map()) {
  const server = createServer(async (req, res) => {
    try {
      let percorso = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
      if (percorso.endsWith('/')) percorso += 'index.html';
      if (sovrascritture.has(percorso)) {
        res.writeHead(200, { 'Content-Type': TIPI[extname(percorso)] || 'text/plain', 'Cache-Control': 'no-cache' });
        res.end(sovrascritture.get(percorso));
        return;
      }
      const file = resolve(RADICE, `.${percorso}`);
      if (file !== RADICE && !file.startsWith(RADICE + sep)) {
        res.writeHead(403).end();
        return;
      }
      const corpo = await readFile(file);
      res.writeHead(200, { 'Content-Type': TIPI[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
      res.end(corpo);
    } catch (e) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Non trovato');
    }
  });
  return new Promise((ok) => server.listen(porta, '127.0.0.1', () => ok(server)));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const porta = Number(process.env.PORT || 8080);
  await avviaServer(porta);
  console.log(`Cat Climbing in locale: http://localhost:${porta}/?mock  (Ctrl+C per fermare)`);
}
