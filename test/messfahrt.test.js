// Die Messfahrt für Eltern, ohne Browser und mit vorgespulter Zeit
import test from 'node:test';
import assert from 'node:assert/strict';
import { spuleVor, normaleZeit, lauf } from './zufall.js';
import { falscherRoboter } from './roboter.js';
import { gespraech, lies, spiele } from './abspielen.js';
import { Roboter } from '../js/roboter.js';
import { Mitschnitte } from '../js/mitschnitt.js';
import { Messung, SCHRITTE } from '../js/messfahrt.js';

const nur = (...namen) => SCHRITTE.filter((s) => namen.includes(s.name));

// Verbindet, richtet mit stelle(R) alles ein und macht die Schritte. Gibt zurück, was dabei herauskam.
// sagt(text, R): Mitten im Schritt gibt es etwas zu tun.
async function messe(art, stelle, schritte = SCHRITTE, { stopp = 0, sagt = () => {}, davor = () => {} } = {}) {
  globalThis.window = globalThis;
  spuleVor();
  try {
    falscherRoboter(art);
    const { R } = globalThis, band = new Mitschnitte();
    const roboter = new Roboter({ beiPaket: (wohin, b) => band.paket(wohin, b), beiZustand: (z) => band.marke(`zustand ${z}`) }), abbruch = new AbortController();
    let da = false, fertig = false, bis = 0;
    roboter.verbinde().then(() => { da = true; });
    await lauf(() => da, 20000);
    stelle(R);
    const m = new Messung(roboter, { notiere: (z) => band.notiz(z), sage: (text) => sagt(text, R) }), saetze = [];
    (async () => {
      for (const s of schritte) {
        davor(R);
        band.beginne({ art: 'messfahrt', schritt: s.name, roboter: roboter.stand() });
        const lief = m.mache(s, abbruch.signal);
        if (s.name === 'aus und an') sagt('', R);
        saetze.push(await lief);
        band.beende('fertig');
      }
    })().finally(() => { fertig = true; });
    if (stopp) { await lauf(() => fertig, stopp); abbruch.abort(); band.marke('stopp'); roboter.stoppe(); bis = R.weit(); }
    await lauf(() => fertig, 2e6);
    await lauf(() => false, 2000);
    return { R, m, saetze, datei: band.auswahl().map((e) => e.text).join(''), rollte: R.weit() - bis };
  } finally { normaleZeit(); }
}

// Eine Wand am Ende, und jemand schaltet ihn aus und wieder an, wenn die App darum bittet.
const zimmer = (r) => { r.cm = () => Math.round(10 * Math.max(3, 100 - r.weit())) / 10; r.motor = 90; r.nachlauf = 5; r.halb = 'sucht'; };
const sagt = (text, R) => { if (!text) setTimeout(R.schalteAus, 3000); if (/wieder ein/.test(text)) setTimeout(R.schalteAn, 4000); };

test('Messfahrt: Alle Schritte gelingen, jede Bewegung hat ein festes Ende, und der Mitschnitt hat alles', async () => {
  const { R, m, saetze, datei } = await messe('gut', zimmer, SCHRITTE, { sagt });
  assert.deepEqual(saetze, SCHRITTE.map(() => ''));
  assert.deepEqual([R.ohneEnde, R.zuFrueh, R.unbekannt, R.zuLang, R.falsch], [undefined, undefined, undefined, undefined, undefined]);
  const teile = lies(datei);
  assert.deepEqual(teile.map((t) => t.kopf.schritt), SCHRITTE.map((s) => s.name));
  for (const t of teile) {
    const fragen = gespraech(t);
    assert.ok(fragen.length > (t.kopf.schritt === 'aus und an' ? 1 : 5), t.kopf.schritt);
    // Nur die Fragen, die nie eine Antwort bekommen, bleiben offen: Stopp, Halt und die halben Pakete.
    if (t.kopf.schritt !== 'halbes Paket') assert.deepEqual(fragen.filter((f) => !('dauer' in f) && !/EM_stop/.test(f.frage)).map((f) => f.frage), [], t.kopf.schritt);
  }
  const text = m.ergebnisse.join('\n');
  assert.match(text, /^Fahren: \d+ Messungen, 0 ohne Antwort, danach -?0(,\d)? cm neben dem Start$/m);
  for (const tempo of [30, 50, 80]) assert.match(text, new RegExp(`Tempo ${tempo} rollt nach dem Halt noch (\\d+(,\\d)?( / )?){3} cm`));
  assert.match(text, /^Fragen nah: 200 lange, 0 ohne Antwort, davon 0 nie angekommen\. Meist \d+ ms/m);
  assert.match(text, /^Halbes Paket: Er antwortet wieder auf Frage ( ?[1-3]){10}$/m);
  assert.match(text, /^Abreißen: Von 60 cm fuhr er (59,\d|60), neu verbunden nach/m);
  assert.match(text, /^Aus: gemerkt nach 3(,\d)? s$/m);
  assert.match(text, /^An: Verbinden hing 1[5-7](,\d)? s, 4(,\d)? s nach der Bitte zum Einschalten$/m);
  assert.ok(text.length < 1500, 'passt gut in eine Nachricht');
});

test('Messfahrt: Ohne sicheren Abstand fährt er nicht, und sie sagt warum', async () => {
  const faelle = [[(r) => { r.cm = 40; }, /40 cm/], [(r) => { r.cm = 300; }, /keine Wand/], [(r) => { r.cm = 0; }, /keine Wand/]];
  for (const schritt of nur('fahren', 'bremsen', 'abreißen', 'hochheben beim Fahren')) {
    for (const [stelle, satz] of faelle) {
      const { R, saetze } = await messe('gut', stelle, [schritt]);
      assert.match(saetze[0], satz, schritt.name);
      assert.equal(R.weit(), 0, schritt.name);
    }
    // Auf die lange Messung kommt gar nichts: Früher fuhr er dann trotzdem los.
    const { R, saetze } = await messe('gut', (r) => { let seit = 0; r.cm = 40; r.verschluckt = () => ++seit > 4 && seit < 80; }, [schritt]);
    assert.match(saetze[0], /keine Messwerte|ging verloren/, schritt.name);
    assert.equal(R.weit(), 0, schritt.name);
  }
  // Der Abstand stimmt am Anfang, dann ist auf einmal etwas da.
  let weitester = 0;
  await messe('gut', (r) => { r.cm = () => { weitester = Math.max(weitester, r.weit()); return Math.max(3, r.weit() > 5 ? 40 - r.weit() : 100); }; }, nur('fahren'));
  assert.ok(weitester > 25 && weitester < 45, `fuhr ${weitester} cm`);
});

test('Messfahrt: Geht die Antwort auf einen Fahrbefehl verloren, hält er, und nur dieser Schritt kommt noch einmal', async () => {
  let schluckt = false, start = 0;
  const { saetze, m, R } = await messe('gut', (r) => { zimmer(r); r.cm = () => 100 - (r.weit() - start); r.verschluckt = () => { const weg = !schluckt && r.fahrt && r.direkt === 3; schluckt ||= weg; return weg; }; },
    [...nur('fahren'), ...nur('fahren'), ...nur('hochheben im Stand')], { davor: (r) => { start = r.weit(); } });
  assert.match(saetze[0], /ging verloren/);
  assert.deepEqual(saetze.slice(1), ['', '']);
  assert.equal(m.ergebnisse.length, 2, 'der missglückte Anlauf zählt nicht');
  assert.equal(R.zuFrueh, undefined);
});

test('Messfahrt: Sie zählt, was unterwegs verloren geht, der Befehl oder nur die Antwort', async () => {
  let n = 0;
  const nurAntwort = await messe('gut', (r) => { r.verschluckt = () => ++n > 10 && n % 20 === 0; }, nur('fragen nah'));
  assert.match(nurAntwort.m.ergebnisse[0], /200 kurze, (9|10|11) ohne Antwort, davon 0 nie angekommen/);
  for (const halb of ['sucht', 'wirft']) {
    let p = 0;
    const befehl = await messe('gut', (r) => { r.halb = halb; r.paketWeg = () => ++p > 30 && p % 60 === 0; }, nur('fragen nah'));
    const [, ohne, nie] = befehl.m.ergebnisse[0].match(/(\d+) ohne Antwort, davon (\d+) nie/).map(Number);
    assert.ok(ohne >= 8 && nie === ohne, `${halb}: ${befehl.m.ergebnisse[0]}`);
  }
});

test('Messfahrt: Stopp hält ihn an, und einen Roboter ohne diese Befehle rührt sie nicht an', async () => {
  for (const schritt of nur('fahren', 'bremsen')) {
    const { saetze, rollte } = await messe('gut', zimmer, [schritt], { stopp: schritt.name === 'fahren' ? 6500 : 2500 });
    assert.match(saetze[0], /^Angehalten/);
    assert.ok(Math.abs(rollte) < 8, `rollt noch ${rollte} cm`);
  }
  const wartend = await messe('gut', zimmer, nur('aus und an'), { stopp: 9000, sagt: (text, R) => { if (!text) setTimeout(R.schalteAus, 1000); } });
  assert.match(wartend.saetze[0], /^Angehalten/);
  const dumm = await messe('dumm', () => {});
  assert.ok(dumm.saetze.every((s) => /kennt die Befehle nicht/.test(s)));
  assert.equal(dumm.R.weit(), 0);
});

test('Messfahrt: Jeder Schritt lässt sich aus dem Mitschnitt nachspielen', async () => {
  const { datei } = await messe('gut', zimmer, SCHRITTE.slice(0, -1));
  for (const m of lies(datei).filter((x) => x.kopf.schritt !== 'abreißen')) {
    const { anders, gespielt } = await spiele(m);
    assert.equal(anders, null, `${m.kopf.schritt}: ${JSON.stringify(anders)}`);
    assert.ok(gespielt > 30);
  }
});
