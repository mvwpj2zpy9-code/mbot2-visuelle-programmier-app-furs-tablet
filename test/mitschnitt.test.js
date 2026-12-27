// Der Mitschnitt: Steht genug darin, um eine Fahrt ohne Roboter nachzuspielen, und fällt auf, wenn die App etwas anderes schickt?
import test from 'node:test';
import assert from 'node:assert/strict';
import { fahrt } from './zufall.js';
import { lies, spiele } from './abspielen.js';
import { Mitschnitte } from '../js/mitschnitt.js';
import { Roboter } from '../js/roboter.js';

const stand = () => ({ statt: { warteBis: async () => {}, lausche: async () => 0 } }); // wie in zufall.js
const zufall = (r) => () => { r = Math.imul(r ^ r >>> 15, 0x2c1b3c6d) + 0x9e3779b9 | 0; return ((r ^ r >>> 13) >>> 0) / 4294967296; };

// Eine Zufallsfahrt mit Mitschnitt. Die Uhr geht so ungenau wie am iPad.
async function nimmAuf(samen, zittern = 6) {
  const band = new Mitschnitte(), z = zufall(samen);
  await fahrt(samen, { band, spaet: () => z() * zittern });
  return lies(band.auswahl().map((m) => m.text).join(''))[0];
}

// Eine Ablage im Speicher statt im Browser
const ablage = (alte = []) => {
  const da = new Map(alte.map((m) => [m.um, m]));
  return { da, hole: async () => [...da.values()], lege: async (m) => { da.set(m.um, { ...m }); }, wirfWeg: async (um) => { da.delete(um); } };
};

test('Mitschnitt: Zufallsfahrten lassen sich nachspielen, auch wenn die Uhr ungenau geht', async () => {
  const daneben = [];
  let pakete = 0;
  for (let samen = 720001; samen <= 720060; samen++) {
    const { anders, gespielt } = await spiele(await nimmAuf(samen), stand());
    pakete += gespielt;
    if (anders) daneben.push(samen);
  }
  // Fallen eine Antwort und eine Frist auf dieselbe Millisekunde, entscheidet der Zufall. Das ist etwa eine von hundert Fahrten.
  assert.ok(daneben.length <= 2, `anders: ${daneben.join(' ')}`);
  assert.ok(pakete > 5000);
});

test('Mitschnitt: Schickt die App etwas anderes, fällt es auf', async () => {
  let kamVor = false;
  class Weiter extends Roboter { fahre(cm, tempo) { kamVor = true; return super.fahre(cm + Math.sign(cm), tempo); } }
  class Neugierig extends Roboter { async vorne(...was) { kamVor = true; await this.frage('1', 300, 3).catch(() => {}); return super.vorne(...was); } }
  for (const Fahrer of [Weiter, Neugierig]) {
    let mal = 0;
    for (let samen = 720001; samen <= 720030; samen++) {
      kamVor = false;
      const { anders } = await spiele(await nimmAuf(samen), { ...stand(), Fahrer });
      if (kamVor) { mal++; assert.ok(anders, `${Fahrer.name}, ${samen}`); }
    }
    assert.ok(mal > 8, `${Fahrer.name} kam nur ${mal}-mal vor`);
  }
});

test('Mitschnitt: Er bleibt da, bis er gesichert ist, und dann kommt nur das Neue in die Datei', async () => {
  const speicher = ablage(), m = new Mitschnitte({ ablage: speicher });
  await m.geladen;
  m.paket('>', new Uint8Array([1])); // Davor läuft keiner.
  m.beginne({ art: 'programm', programm: [{ tut: 'fahre', id: 'abc', cm: 20 }] });
  m.paket('>', new Uint8Array([243, 1]));
  m.notiz('zwei\nZeilen');
  m.zwischenstand();
  assert.equal(speicher.da.size, 1, 'Geht die App aus, liegt schon etwas da');
  m.schliesse();
  const [eins] = lies(m.auswahl()[0].text);
  assert.deepEqual(eins.kopf.programm, [{ tut: 'fahre', cm: 20 }]);
  assert.deepEqual(eins.zeilen.map((z) => z.art + z.text), ['>8wE=', '#zwei Zeilen']);

  const spaeter = new Mitschnitte({ ablage: ablage([...speicher.da.values()]) });
  await spaeter.geladen;
  assert.equal(spaeter.neue.length, 1);
  spaeter.merkeGesichert(spaeter.auswahl());
  assert.equal(spaeter.neue.length, 0);
  assert.equal(spaeter.auswahl().length, 1, 'noch einmal geht auch');
  spaeter.beginne({ art: 'messfahrt', schritt: 'fahren' });
  spaeter.schliesse();
  assert.deepEqual(spaeter.auswahl().map((e) => e.schritt), ['fahren']);

  const kaputt = new Mitschnitte({ ablage: { hole: async () => { throw new Error('voll'); }, lege: async () => { throw new Error('voll'); }, wirfWeg: async () => {} } });
  await kaputt.geladen;
  kaputt.beginne({});
  kaputt.schliesse();
  assert.equal(kaputt.neue.length, 1, 'Ohne Ablage bleibt er bis zum Neuladen');
});

test('Mitschnitt: Wird es zu viel, geht zuerst, was schon gesichert ist, und eine endlose Fahrt behält Anfang und Ende', async () => {
  const gross = 'x'.repeat(3e6), alte = [[1, false], [2, true], [3, false]].map(([um, gesichert]) => ({ um, gesichert, text: gross }));
  const speicher = ablage(alte), m = new Mitschnitte({ ablage: speicher });
  await m.geladen;
  m.beginne({});
  m.schliesse();
  assert.deepEqual(m.alle.map((e) => e.um).slice(0, 2), [1, 3]);
  assert.ok(!speicher.da.has(2));
  m.beginne({});
  for (let i = 0; i < 100000; i++) m.schreibe('!', i);
  m.schliesse();
  const { zeilen } = lies(m.alle.at(-1).text)[0];
  assert.ok(zeilen.length <= 60001);
  assert.deepEqual([zeilen[0].text, zeilen.at(-1).text], ['0', '99999']);
  assert.ok(zeilen.some((z) => z.text.startsWith('luecke')));
});
