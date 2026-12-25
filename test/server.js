// Kleiner Webserver zum Ausprobieren: npm start, dann http://localhost:8123
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const ORDNER = fileURLToPath(new URL('..', import.meta.url));
const ART = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.gif': 'image/gif', '.woff2': 'font/woff2' };

export function starte(port = 8123) {
  const server = createServer(async (frage, antwort) => {
    const pfad = normalize(new URL(frage.url, 'http://x').pathname).replace(/\/$/, '/index.html');
    try {
      const inhalt = await readFile(join(ORDNER, pfad));
      antwort.writeHead(200, { 'content-type': ART[extname(pfad)] ?? 'application/octet-stream', 'cache-control': 'no-store' }).end(inhalt);
    } catch { antwort.writeHead(404).end('Nicht gefunden'); }
  });
  return new Promise((ok) => server.listen(port, () => ok(server)));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await starte();
  console.log('http://localhost:8123');
}
