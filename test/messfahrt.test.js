// Die Messfahrt für Eltern, ohne Browser und mit vorgespulter Zeit
import test from 'node:test';
import assert from 'node:assert/strict';
import { spuleVor, normaleZeit, lauf } from './zufall.js';
import { falscherRoboter } from './roboter.js';
import { Roboter } from '../js/roboter.js';
import { Messung, SCHRITTE } from '../js/messfahrt.js';

// Verbindet, richtet mit stelle(R) alles ein und macht die Schritte. Gibt zurück, was dasteht.
async function messe(art, stelle, schritte = SCHRITTE, stopp = 0) {
  globalThis.window = globalThis;
  spuleVor();
  try {
    falscherRoboter(art);
    const { R } = globalThis, roboter = new Roboter({}), abbruch = new AbortController();
    stelle(R);
    let da = false, ende = null, bis = 0;
    roboter.verbinde().then(() => { da = true; });
    await lauf(() => da, 20000);
    const m = new Messung(roboter, abbruch.signal), saetze = [];
    (async () => {
      if (!await m.bereit()) return 'kann nicht';
      for (const s of schritte) saetze.push(await s.tue(m));
      return 'fertig';
    })().then((e) => { ende = e; }, (e) => { ende = e.grund ?? e.stack; });
    if (stopp) { await lauf(() => ende, stopp); abbruch.abort(); roboter.stoppe(); bis = R.weit(); }
    await lauf(() => ende, 200000);
    return { R, ende, saetze, zeilen: m.zeilen, rollte: R.weit() - bis };
  } finally { normaleZeit(); }
}

test('Messfahrt: Alle Schritte schreiben etwas auf, und jede Bewegung hat ein festes Ende', async () => {
  const { R, ende, saetze, zeilen } = await messe('gut', (r) => { r.cm = () => Math.max(3, 100 - r.weit()); r.motor = 90; });
  assert.equal(ende, 'fertig');
  assert.ok(saetze.every((s) => typeof s !== 'string'), saetze.join());
  assert.deepEqual([R.ohneEnde, R.zuFrueh, R.unbekannt, R.zuLang], [undefined, undefined, undefined, undefined]);
  const teile = zeilen.join('\n').split('# ').slice(1);
  assert.equal(teile.length, 18);
  for (const t of teile.filter((x) => !x.startsWith('Piep'))) {
    assert.ok(t.split('\n').filter((z) => /^\d+ \d+: [-\d. ]+$/.test(z)).length >= 5, t.slice(0, 200));
    assert.ok(!t.includes('?') && !t.includes('keine Antwort'), t.slice(0, 200));
  }
  assert.ok(zeilen.join('\n').length < 20000, 'passt noch in eine Nachricht');
});

test('Messfahrt: Steht er falsch, sagt sie es und fährt nicht. Kommt er der Wand zu nah, hält er', async () => {
  for (const [cm, satz] of [[40, /40 cm/], [300, /keine Wand/]]) {
    const { R, saetze } = await messe('gut', (r) => { r.cm = cm; }, SCHRITTE.slice(0, 1));
    assert.match(saetze[0], satz);
    assert.equal(R.weit(), 0);
  }
  // Der Abstand stimmt am Anfang, dann ist auf einmal etwas da.
  let weitester = 0;
  await messe('gut', (r) => { r.cm = () => { weitester = Math.max(weitester, r.weit()); return Math.max(3, r.weit() > 5 ? 40 - r.weit() : 100); }; }, SCHRITTE.slice(0, 1));
  assert.ok(weitester > 25 && weitester < 45, `fuhr ${weitester} cm`);
});

test('Messfahrt: Stopp hält ihn an, und einen Roboter ohne diese Befehle rührt sie nicht an', async () => {
  const { ende, rollte } = await messe('gut', (r) => { r.cm = () => Math.max(3, 100 - r.weit()); }, SCHRITTE, 6500);
  assert.equal(ende, 'gestoppt');
  assert.ok(Math.abs(rollte) < 8, `rollt noch ${rollte} cm`);
  const dumm = await messe('dumm', () => {});
  assert.equal(dumm.ende, 'kann nicht');
  assert.equal(dumm.R.weit(), 0);
});
