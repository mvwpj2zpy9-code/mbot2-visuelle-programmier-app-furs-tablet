// Stellt den Ordner zusammen, der online geht: node werkzeug/seite.js ZIEL STAND
//
// Jede Datei der App bekommt den Stand an ihre Adresse (app.js?v=STAND). Sonst mischt das iPad nach
// einer neuen Version bis zu zehn Minuten lang neue Dateien mit alten aus seinem Zwischenspeicher.
// Einmal waren so die Blöcke neu und der Rest alt: Es gab „Tempo nach Abstand“ schon zu wählen, aber
// das Programm verstand es nicht, und die Fahrt brach sofort ab.
import { cp, mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HIER = fileURLToPath(new URL('..', import.meta.url));

export async function baue(ziel, stand) {
  if (!/^[\w.-]+$/.test(stand ?? '')) throw new Error(`Das ist kein Stand: ${stand}`);
  await mkdir(ziel, { recursive: true });
  for (const was of ['index.html', 'stil.css', 'js', 'vendor', 'LIZENZEN.md']) await cp(join(HIER, was), join(ziel, was), { recursive: true });
  const stemple = async (datei, suche) => {
    const text = await readFile(join(ziel, datei), 'utf8');
    await writeFile(join(ziel, datei), text.replace(suche, (_, vor, adresse, nach) => `${vor}${adresse}?v=${stand}${nach}`));
  };
  await stemple('index.html', /((?:src|href)=")([\w/-]+\.(?:js|css))(")/g);
  for (const datei of await readdir(join(ziel, 'js'))) await stemple(`js/${datei}`, /( from ')(\.\/[\w-]+\.js)(')/g);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await baue(process.argv[2], process.argv[3]);
