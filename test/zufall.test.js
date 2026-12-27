// Zufallsfahrten am nachgebauten Roboter, siehe zufall.js, und ob der so fährt wie der echte.
import test from 'node:test';
import assert from 'node:assert/strict';
import { beschreibe, fahrt } from './zufall.js';
import { FAHRTEN, TAKTE } from './echt.js';

test('Zufallsfahrten: Er schiebt nie gegen die Wand, hält nach Stopp und kommt ans Ende', async () => {
  const schlecht = [], extrem = [];
  for (let nr = 1; nr <= 3000; nr++) {
    const e = await fahrt(nr);
    if (!e.klagen.length) continue;
    // Mit einem Sensor und einer Firmware wie am echten Roboter darf nichts schiefgehen. Hängt oder fehlt
    // alles auf einmal, geht es nicht immer gut, aber fast.
    (e.f.art === 'gut' && ['gut', 'echt'].includes(e.f.sensor) ? schlecht : extrem).push(beschreibe(e));
  }
  assert.deepEqual(schlecht, []);
  assert.ok(extrem.length <= 5, extrem.join('\n'));
});

// 150 Fahrten mit demselben Programm und Anfang. Gibt zurück, was sie ins Protokoll schreiben.
async function wieEcht(ab, programm, zeile) {
  const zeilen = [];
  for (let nr = 1; nr <= 150; nr++) {
    let erste;
    await fahrt(nr, { protokoll: (t) => { if (!erste && t.includes(`: ${zeile}`)) erste = t; },
      statt: { programm, tiefe: ab, sensor: 'gut', art: 'gut', verliert: 0, traege: 1, kiste: undefined, versuch: false, stoppt: 6000, zappelt: 0 } });
    const [, takt, rest] = erste?.match(/in je (\d+) ms(.*)/) ?? [];
    if (takt) zeilen.push({ takt: Number(takt), werte: (rest.match(/Abstand ([\d. ]+)/)?.[1] ?? '').trim().split(' ').map(Number) });
  }
  assert.ok(zeilen.length > 100, `nur ${zeilen.length} mit „${zeile}“`);
  return zeilen;
}

test('Der nachgebaute Roboter fährt und misst wie der echte', async () => {
  for (const [i, e] of FAHRTEN.entries()) {
    const programm = [{ id: 1, tut: 'tempo', tempo: e.tempo }, ...(e.piept ? [{ id: 2, tut: 'piepser', an: true }] : []), { id: 3, tut: 'fahre_bis', ziel: 'wand', abstand: e.abstand }];
    const kurven = await wieEcht(e.werte[0], programm, 'Flüssig ');
    const bei = ({ takt, werte }, ms) => { const n = ms / takt, a = Math.floor(n); return a + 1 < werte.length ? werte[a] + (n - a) * (werte[a + 1] - werte[a]) : werte.at(-1); };
    e.werte.forEach((echt, n) => {
      if (echt === 300) return;
      const alle = kurven.map((k) => bei(k, n * e.takt)), min = Math.min(...alle), max = Math.max(...alle);
      assert.ok(echt > min - 2 && echt < max + 2, `Fahrt ${i + 1}, nach ${n * e.takt} ms: echt ${echt} cm, nachgebaut ${min.toFixed(1)} bis ${max.toFixed(1)}`);
    });
  }
  for (const { zeile, takt, tut, ab } of TAKTE) {
    const alle = (await wieEcht(ab, [{ id: 1, ...tut }], zeile)).map((k) => k.takt);
    assert.ok(takt > Math.min(...alle) && takt < Math.max(...alle), `${zeile}: echt ${takt} ms, nachgebaut ${Math.min(...alle)} bis ${Math.max(...alle)}`);
  }
});
