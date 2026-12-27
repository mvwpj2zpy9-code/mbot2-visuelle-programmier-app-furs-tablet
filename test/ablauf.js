// Bedient die echte App im Browser, mit einem nachgebauten Roboter statt
// Bluetooth. Er ist streng: falsche Prüfsumme, falsche Blockgröße oder zu langer Befehl,
// keine Antwort.
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { baue } from '../werkzeug/seite.js';
import { falscherRoboter } from './roboter.js';
import { starte } from './server.js';

const playwright = createRequire(import.meta.url)('playwright');
const BROWSER = process.env.BROWSER ?? 'chromium'; // webkit ist die Technik im iPad
const BREMSE = Number(process.env.BREMSE ?? 0); // Chromium so viel Mal langsamer: Auf GitHub ist WebKit oft träge.
const BILDER = process.env.BILDER; // Ordner für Bildschirmfotos
// Geprüft wird genau das, was online geht.
const seiten = await mkdtemp(join(tmpdir(), 'fahrschule-'));
for (const stand of ['geprueft', 'alt', 'neu']) await baue(join(seiten, stand), stand);
const server = await starte(Number(process.env.PORT ?? 8124), () => join(seiten, 'geprueft'));
// Auf GitHub stand WebKit einmal vom Start an still, wohl ohne ein Bild zu malen, und jeder Fall scheiterte.
// Darum erst nachsehen, ob Bilder kommen, sonst einen neuen Browser nehmen.
async function oeffne(versuche = 3) {
  const browser = await playwright[BROWSER].launch(), s = await browser.newPage();
  const malt = await Promise.race([
    s.evaluate(() => new Promise((ok) => { let n = 0; requestAnimationFrame(function bild() { if (++n < 10) requestAnimationFrame(bild); else ok(true); }); })),
    new Promise((ok) => setTimeout(ok, 5000, false)),
  ]);
  if (malt || versuche === 1) { await s.close(); return browser; }
  console.log('Der Browser malt keine Bilder, ein neuer kommt.');
  await Promise.race([browser.close(), new Promise((ok) => setTimeout(ok, 3000))]);
  return oeffne(versuche - 1);
}
const browser = await oeffne();

// Warten, bis etwas nicht mehr hereingleitet, egal wie ausgelastet der Rechner ist.
async function steht(s, was) {
  await s.evaluate(async (was) => {
    // Erst die Bewegungen zu Ende laufen lassen: Unter Last fangen sie verspätet an, und bis
    // dahin steht auch alles still. Was endlos wippt, zählt nicht.
    await new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)));
    const endlich = document.getAnimations().filter((a) => a.effect.getComputedTiming().endTime !== Infinity);
    await Promise.allSettled(endlich.map((a) => a.finished));
    const wo = () => { const r = document.querySelector(was).getBoundingClientRect(); return [r.x, r.y, r.width, r.height].join(); };
    for (let vorher = '', still = 0; still < 7; vorher = wo()) {
      await new Promise((ok) => setTimeout(ok, 50));
      still = wo() === vorher ? still + 1 : 0;
    }
  }, was);
}

// Ein Finger wischt über das wievielte Zahlenrad? Negativ: nach oben, die Zahl wird größer.
async function wische(s, rad, weg) {
  weg += Math.sign(weg) * 15; // So viel zählt der Browser noch nicht als Wischen.
  s.cdp ??= await s.context().newCDPSession(s);
  const r = await s.locator('.rad').nth(rad).boundingBox();
  const x = r.x + r.width / 2, y = r.y + r.height / 2 - weg / 2;
  const finger = (type, ...touchPoints) => s.cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
  await finger('touchStart', { x, y });
  for (let i = 1; i <= 12; i++) { await finger('touchMove', { x, y: y + weg * i / 12 }); await s.waitForTimeout(16); }
  // Kurz stillhalten: Sonst rollt das Rad mit Schwung weiter, je nach Last verschieden weit.
  for (let i = 0; i < 4; i++) { await s.waitForTimeout(30); await finger('touchMove', { x, y: y + weg + (i % 2) }); }
  await finger('touchEnd');
  // Warten, bis das Rad steht und seine Zahl gilt, egal wie ausgelastet der Rechner ist.
  await s.evaluate(async () => {
    const wo = () => document.querySelector('.rad')?.scrollTop;
    for (let vorher = NaN, still = 0; still < 7; vorher = wo()) {
      await new Promise((ok) => setTimeout(ok, 50));
      still = wo() === vorher ? still + 1 : 0;
    }
  });
}

// Ein Programm unterschieben: eine Kette von Blöcken unter „beim Start“
async function mitBloecken(s, ...bloecke) {
  const kette = bloecke.reduceRight((next, b) => ({ ...b, ...(next && { next: { block: next } }) }), null);
  await s.evaluate((block) => {
    const d = JSON.parse(localStorage['roboter-fahrschule.v1']);
    d.programme[0].stand = { blocks: { languageVersion: 0, blocks: [{ type: 'start', id: 'start', x: 40, y: 48, next: { block } }] } };
    addEventListener('pagehide', () => { localStorage['roboter-fahrschule.v1'] = JSON.stringify(d); });
  }, kette);
  await s.reload();
  await s.waitForSelector('.blocklyDraggable');
  await s.waitForTimeout(200);
}

// Wo liegt ein Block im Kasten links? Erst seine Gruppe öffnen und, liegt er zu tief, dorthin rollen.
async function imKasten(s, wort) {
  const block = s.locator('.blocklyFlyout .blocklyDraggable').filter({ hasText: wort }).first();
  for (const reiter of await s.locator('#gruppen button').all()) if (!await block.count()) await reiter.tap();
  const flaeche = await s.locator('.blocklyFlyout').first().boundingBox();
  for (let i = 0; i < 20; i++) {
    const r = await block.boundingBox();
    if (r.y + r.height <= flaeche.y + flaeche.height) return r;
    await s.mouse.move(flaeche.x + 60, flaeche.y + 200);
    await s.mouse.wheel(0, 120);
    await s.waitForTimeout(60);
  }
  throw new Error(`${wort} ist im Kasten nicht zu erreichen`);
}

// nummer: welche Aufgabe, 0: ein leeres Blatt
const neu = async (s, art = 'woerter', nummer = 0) => { await s.tap('#neu'); await s.tap(`#neu-${art}`); await s.locator('#neu-aufgaben button').nth(nummer).tap(); };

// Hochladen hat in der App gerade keinen Knopf. Damit der Weg dorthin nicht verkommt, laden die
// Tests das Programm direkt über js/roboter.js. Gibt zurück, was am Roboter angekommen ist.
const hochgeladen = async (s) => {
  const main = await s.evaluate(async () => {
    const [{ Roboter }, { programmAus, pythonAus }] = await Promise.all(['js/roboter.js', 'js/programm.js'].map((d) => import(new URL(d, document.baseURI).href)));
    const roboter = window.LADER = new Roboter();
    window.ANTEILE = [];
    await roboter.verbinde();
    window.NEU = await roboter.lade(pythonAus(programmAus(Blockly.serialization.workspaces.save(Blockly.getMainWorkspace()))), (n) => ANTEILE.push(n));
    return R.dateien.main;
  });
  assert.equal(await s.evaluate(() => R.falsch), undefined);
  return main;
};

// Was steht oben rechts?
const rechts = (s) => s.evaluate(() => [...document.querySelectorAll('.rechts > *')].filter((e) => !e.hidden).map((e) => e.id));

async function app(art = 'gut', groesse = { width: 1180, height: 820 }, { port } = server.address()) {
  const umgebung = await browser.newContext({ viewport: groesse, hasTouch: true, deviceScaleFactor: 2, locale: 'de-DE' });
  const seite = await umgebung.newPage();
  seite.setDefaultTimeout(10000); // Hängt etwas, soll es schnell auffallen.
  seite.fehler = [];
  seite.on('pageerror', (e) => seite.fehler.push(e.message));
  seite.on('console', (m) => { if (['error', 'warning'].includes(m.type())) seite.fehler.push(m.text()); });
  seite.on('requestfailed', (r) => seite.fehler.push(`fehlt: ${r.url()}`));
  seite.on('response', (r) => { if (r.status() >= 400) seite.fehler.push(`${r.status()} ${r.url()}`); });
  await seite.addInitScript(falscherRoboter, art);
  await seite.goto(`http://localhost:${port}/`);
  await seite.waitForSelector('.blocklyDraggable').catch((e) => { throw new Error(`Die App startet nicht: ${seite.fehler.join(' | ') || e.message}`); });
  if (BREMSE) await (await umgebung.newCDPSession(seite)).send('Emulation.setCPUThrottlingRate', { rate: BREMSE });
  seite.meldung = (muster, ms = 25000) => seite.waitForFunction(([m]) => new RegExp(m).test(document.getElementById('meldung').textContent), [muster], { timeout: ms });
  seite.bild = (name) => BILDER && seite.screenshot({ path: `${BILDER}/${name}.png` });
  seite.ende = async () => {
    assert.deepEqual(seite.fehler, []);
    assert.equal(await seite.evaluate(() => window.R?.ohneEnde), undefined, 'live bewegt er sich nur mit festem Ende');
    assert.equal(await seite.evaluate(() => window.R?.unbekannt), undefined, 'der nachgestellte Roboter kennt jeden Befehl');
    assert.equal(await seite.evaluate(() => window.R?.zuFrueh), undefined, 'keine Fahrt fängt an, bevor die vorige fertig ist');
    await umgebung.close();
  };
  return seite;
}

// Jeder Fall hat sein eigenes Browserfenster. Die meiste Zeit warten sie auf den
// Roboter, darum laufen sechs gleichzeitig, die langen zuerst.
const faelle = [];
const NUR = new RegExp(process.env.NUR ?? ''); // nur Fälle, deren Name passt
const [TEIL, VON] = (process.env.TEIL ?? '1/1').split('/').map(Number); // 2/4: das zweite Viertel aller Fälle
const MAL = Number(process.env.MAL ?? 1); // jeden Fall so oft, um Wackler zu finden
// Echte Fingerbewegungen kann Playwright nur in Chromium nachstellen.
const MIT_FINGERN = /wische\(|zweiFinger|newCDPSession/;
const pruefe = (name, tue) => {
  if (!NUR.test(name)) return;
  if (BROWSER !== 'chromium' && MIT_FINGERN.test(tue)) { console.log(`--   ${name} (nur in Chromium)`); return; }
  for (let i = 0; i < MAL; i++) faelle.push([name, tue]);
};
const LANG = /^(Der |Fahre bis|Wenn |Bilder|Zahlenrad|Stopp hält|Verbinden und live|Probefahrt ohne|Jede Schleife|Fehler wird erklärt: stumm)/;
// Scheitert ein Fall, während er nebenher noch auf etwas wartet, laufen die anderen trotzdem weiter.
process.on('unhandledRejection', (e) => { console.log(`FEHL nebenher: ${e.stack}`); process.exitCode = 1; });
const arbeite = async () => {
  for (let fall; (fall = faelle.shift());) {
    const [name, tue] = fall;
    const start = Date.now();
    try { await tue(); console.log(`ok   ${name} (${((Date.now() - start) / 1000).toFixed(1)} s)`); } catch (e) { console.log(`FEHL ${name}\n     ${e.stack}`); process.exitCode = 1; }
  }
};

pruefe('Probefahrt ohne Roboter: Quadrat endet am Start, Runden werden gezählt', async () => {
  const s = await app('keins');
  await s.bild('1-start');
  await s.tap('#probefahrt');
  await s.meldung('Runde 3 von 4');
  assert.deepEqual(await s.locator('.runde').allTextContents(), ['Runde 3 von 4']);
  await s.bild('2-fahrt');
  assert.ok(!await s.isVisible('#probefahrt'));
  await s.meldung('^Fertig');
  await s.bild('3-fertig');
  await s.ende();
});

pruefe('Verbinden und live fahren: jeder Befehl wartet auf den vorigen', async () => {
  const s = await app();
  // Ein Platz, der Reihe nach: verbinden, Zustand, erst dann losfahren
  assert.deepEqual(await rechts(s), ['verbinden', 'probefahrt']);
  await s.tap('#verbinden');
  await s.meldung('^Verbunden');
  assert.deepEqual(await rechts(s), ['zustand', 'los']);
  assert.equal((await s.textContent('#zustand')).trim(), 'Verbunden');
  await s.tap('#zustand');
  await s.waitForFunction(() => /87 %/.test(document.getElementById('karte-text').textContent));
  await s.waitForTimeout(200);
  await s.bild('4-karte');
  await s.mouse.click(300, 600); // daneben tippen schließt
  assert.ok(!await s.isVisible('#karte'));
  await s.tap('#los');
  await s.meldung('^Fertig gefahren');
  assert.deepEqual(await s.evaluate(() => R.befehle), Array(4).fill(['mbot2.straight(30,50)', 'mbot2.turn(90,50)']).flat());
  assert.ok(await s.evaluate(() => R.groesstes <= 20 && !R.falsch));
  await s.ende();
});

pruefe('Stopp hält sofort an und es geht danach weiter', async () => {
  const s = await app();
  await s.tap('#verbinden');
  await s.meldung('^Verbunden');
  await s.tap('#los');
  await s.meldung('Runde 1');
  await s.waitForTimeout(300);
  await s.evaluate(() => document.getElementById('stopp').addEventListener('pointerdown', () => { R.beruehrtUm = performance.now(); }, { capture: true, once: true }));
  await s.tap('#stopp');
  await s.meldung('^Angehalten', 1000);
  // Die Seite misst selbst, von der Berührung bis zum ersten Stopp. Von außen käme die Last des Rechners dazu.
  const dauer = await s.waitForFunction(() => R.gestoppt >= 1 && R.gestopptUm - R.beruehrtUm).then((h) => h.jsonValue());
  assert.ok(dauer > 0 && dauer < 300, `${dauer} ms`);
  const vorher = await s.evaluate(() => R.befehle.length);
  await s.waitForTimeout(1500);
  assert.equal(await s.evaluate(() => R.befehle.length), vorher);
  await s.tap('#los');
  await s.meldung('^Fertig gefahren');
  await s.ende();
});

for (const art of ['gut', 'traege']) {
  pruefe(`Laden (${art === 'gut' ? 'Roboter startet selbst neu' : 'Neustart muss befohlen werden'}), danach ohne Auswahl neu verbinden`, async () => {
    const s = await app(art);
    assert.match(await hochgeladen(s), /for runde in range\(4\):\n        mbot2\.straight\(30, tempo\)/);
    const [neu, neustarts, anteile] = await s.evaluate(() => [NEU, R.neustarts, ANTEILE]);
    assert.deepEqual([neu, neustarts, anteile.at(-1)], [true, 1, 1]);
    assert.deepEqual(anteile, [...anteile].sort((a, b) => a - b));
    await s.waitForTimeout(300); // Er startet noch neu.
    await s.evaluate(() => LADER.verbinde());
    assert.deepEqual(await s.evaluate(() => [R.auswahl, R.verbindungen]), [1, 2]);
    await s.ende();
  });
}

for (const [art, titel] of [['keins', 'kein Bluetooth'], ['weg', 'antwortet nicht'], ['stumm', 'sagt nichts']]) {
  pruefe(`Fehler wird erklärt: ${art}`, async () => {
    const s = await app(art);
    await s.tap('#verbinden');
    await s.waitForSelector('#hilfe[open]', { timeout: 20000 });
    assert.match(await s.textContent('#hilfe-titel'), new RegExp(titel));
    if (art === 'stumm') await s.bild('5-hilfe');
    await s.tap('#hilfe-zu');
    assert.ok(!(await s.isDisabled('#probefahrt')) && !(await s.isDisabled('#verbinden')));
    await s.ende();
  });
}

pruefe('Abriss während der Fahrt', async () => {
  const s = await app('reisst');
  await s.tap('#verbinden');
  await s.meldung('^Verbunden');
  await s.tap('#los');
  await s.waitForSelector('#hilfe[open]');
  assert.match(await s.textContent('#hilfe-titel'), /abgerissen/);
  await s.tap('#hilfe-zu');
  assert.equal(await s.textContent('#verbinden'), 'Roboter verbinden');
  await s.ende();
});

pruefe('Neue Version: Nach dem Neuladen ist keine alte Datei mehr dabei', async () => {
  // Wie bei GitHub Pages: Der Browser darf sich alles zehn Minuten lang merken.
  let online = 'alt';
  const pages = await starte(0, () => join(seiten, online), 'max-age=600');
  const s = await app('gut', undefined, pages.address());
  const dateien = () => s.evaluate(() => [...new Set(performance.getEntriesByType('resource').map((r) => new URL(r.name)).filter((u) => /\.(js|css)$/.test(u.pathname)).map((u) => u.pathname + u.search))].sort());
  const alt = await dateien();
  assert.ok(alt.length > 15 && alt.every((d) => d.endsWith('?v=alt')), alt.join(' '));
  online = 'neu';
  await s.reload();
  await s.waitForSelector('.blocklyDraggable');
  assert.deepEqual(await dateien(), alt.map((d) => d.replace('?v=alt', '?v=neu')));
  await s.tap('#verbinden');
  await s.meldung('^Verbunden');
  await s.tap('#zustand');
  assert.match(await s.textContent('#karte pre'), /Firmware [^]*\nApp-Stand neu$/);
  await s.ende();
  pages.close();
});

pruefe('Bricht eine Fahrt ab, steht im Protokoll, woran es lag', async () => {
  let s = await verbundenMit('gut', { type: 'drehe', fields: { WOHIN: 'rechts', GRAD: 90 } });
  await s.evaluate(async () => {
    const { Roboter } = await import(performance.getEntriesByType('resource').find((r) => r.name.includes('/roboter.js')).name);
    Roboter.prototype.drehe = async () => { throw new TypeError('gibt es nicht'); };
  });
  await s.tap('#los');
  await s.waitForSelector('#hilfe[open]');
  assert.match(await s.textContent('#hilfe-titel'), /Fehler in der App/);
  assert.match(await s.textContent('#hilfe pre'), /Abgebrochen: TypeError, gibt es nicht/);
  await s.bild('63-fehler-in-der-app');
  await s.ende();
  s = await verbundenMit('gut', { type: 'drehe', fields: { WOHIN: 'rechts', GRAD: 90 } });
  await s.evaluate(async () => {
    const { Roboter } = await import(performance.getEntriesByType('resource').find((r) => r.name.includes('/roboter.js')).name);
    Roboter.prototype.drehe = function () { return this.frage('cyberpi.get_battery()', NaN); };
  });
  await s.tap('#los');
  await s.waitForSelector('#hilfe[open]');
  assert.match(await s.textContent('#hilfe-titel'), /sagt nichts/);
  assert.match(await s.textContent('#hilfe pre'), /Abgebrochen: keine Antwort auf cyberpi\.get_battery\(\)/);
  await s.ende();
});

pruefe('Auswahl abgebrochen ist kein Fehler', async () => {
  const s = await app('abbruch');
  await s.tap('#verbinden');
  await s.meldung('^Kein Roboter ausgewählt');
  await s.ende();
});

pruefe('Block ziehen, Zahl tippen, Version zurückholen, Neuladen behält alles', async () => {
  const s = await app();
  await s.tap('#probefahrt');
  await s.meldung('Runde 1');
  await s.tap('#stopp');
  await s.meldung('^Angehalten');
  await s.waitForTimeout(400); // die Ansicht gleitet zurück
  // "warte" aus dem Kasten unter die Schleife ziehen
  const kasten = await imKasten(s, 'Sekunden');
  const schleife = await s.locator('.blocklyBlockCanvas > .blocklyDraggable').filter({ hasText: 'beim Start' }).last().boundingBox();
  await s.mouse.move(kasten.x + 14, kasten.y + kasten.height / 2);
  await s.mouse.down();
  await s.mouse.move(schleife.x + 60, schleife.y + schleife.height, { steps: 12 });
  await s.mouse.move(schleife.x + 14, schleife.y + schleife.height + kasten.height / 2 + 4, { steps: 8 });
  await s.mouse.up();
  await s.waitForFunction(() => /"warte"/.test(localStorage['roboter-fahrschule.v1']));
  // Zahl an der Schleife ändern
  await s.locator('.blocklyBlockCanvas .blocklyEditableField').filter({ hasText: /^4$/ }).last().tap();
  await s.waitForSelector('.rad');
  await s.waitForTimeout(300);
  await s.bild('6-rad');
  await wische(s, 0, -4 * 46);
  await wische(s, 0, -4 * 46);
  const rad = await s.evaluate(() => [document.querySelector('.rad .mitte')?.textContent, document.querySelector('.rad')?.scrollTop / 46, /"MAL":(\d+)/.exec(localStorage['roboter-fahrschule.v1'])[1]]);
  assert.deepEqual(rad, ['12', 11, '12']);
  await s.mouse.click(900, 700); // daneben tippen schließt
  await s.tap('#probefahrt');
  await s.meldung('Runde 1 von 12');
  await s.tap('#stopp');
  await s.meldung('^Angehalten');
  await s.reload();
  await s.waitForSelector('.blocklyDraggable');
  await s.tap('#ortsschild');
  await s.tap('#zu-versionen');
  assert.deepEqual(await s.locator('#versionen strong').allTextContents(), ['12 × (30 cm vor, 90° rechts), 1 s warten', '4 × (30 cm vor, 90° rechts)']);
  await s.bild('7-versionen');
  assert.notEqual(await s.evaluate(() => getComputedStyle(document.getElementById('frueher-zu')).color), 'rgb(255, 255, 255)');
  await s.locator('#versionen button').last().tap();
  await s.waitForTimeout(400);
  assert.ok(await s.evaluate(() => /alte Version ist wieder da/.test(document.querySelector('#ansage:not(.still)')?.textContent)), 'die Meldung bleibt stehen');
  await s.tap('#probefahrt');
  await s.meldung('Runde 1 von 4');
  await s.tap('#stopp');
  await s.ende();
});

pruefe('Neu und Öffnen als Symbol, Umbenennen und Löschen erst nach Tipp auf den Namen', async () => {
  const s = await app();
  const namen = () => s.evaluate(() => JSON.parse(localStorage['roboter-fahrschule.v1']).programme.map((p) => p.name));
  for (const q of ['#umbenennen', '#loeschen', '#zu-versionen']) assert.ok(!await s.isVisible(q), `${q} ist versteckt`);
  await neu(s);
  assert.equal(await s.textContent('#name'), 'Programm 1');
  await s.meldung('„Quadrat“ ist gespeichert');
  await s.waitForTimeout(400);
  assert.ok(!await s.evaluate(() => document.getElementById('ansage').classList.contains('still')), 'die Meldung bleibt stehen');
  await s.bild('23-neu');
  await neu(s); // ein leeres reicht
  await s.meldung('noch leer');
  assert.deepEqual(await namen(), ['Programm 1', 'Quadrat']);
  // Umbenennen, einmal mit Fertig und einmal mit Tipp daneben
  await s.tap('#ortsschild');
  await s.waitForTimeout(200);
  await s.bild('24-programmkarte');
  await s.tap('#umbenennen');
  assert.ok(await s.evaluate(() => document.activeElement.id === 'neuer-name'));
  await s.fill('#neuer-name', 'Slalom');
  await s.bild('25-umbenennen');
  await s.tap('#namensfeld button');
  assert.equal(await s.textContent('#name'), 'Slalom');
  await s.tap('#ortsschild');
  await s.tap('#umbenennen');
  await s.fill('#neuer-name', 'Kurve');
  await s.mouse.click(700, 600);
  assert.ok(!await s.isVisible('#programmkarte'));
  assert.deepEqual(await namen(), ['Kurve', 'Quadrat']);
  // Öffnen: ein Tipp, und das Programm ist da
  await s.tap('#oeffnen');
  assert.deepEqual(await s.locator('#liste small').allTextContents(), ['noch leer', '4 × (30 cm vor, 90° rechts)']);
  await s.bild('26-oeffnen');
  await s.locator('#liste button', { hasText: 'Quadrat' }).tap();
  assert.ok(!await s.isVisible('#programme'));
  assert.equal(await s.textContent('#name'), 'Quadrat');
  // Löschen fragt nach
  await s.tap('#ortsschild');
  await s.tap('#loeschen');
  await s.bild('27-loeschen');
  await s.tap('#loeschen-nein');
  assert.deepEqual(await namen(), ['Kurve', 'Quadrat']);
  await s.tap('#ortsschild');
  assert.ok(await s.isVisible('#aktionen') && !await s.isVisible('#loeschfrage'));
  await s.tap('#loeschen');
  await s.tap('#loeschen-ja');
  await s.meldung('„Quadrat“ ist gelöscht. Jetzt ist „Kurve“ offen');
  assert.deepEqual(await namen(), ['Kurve']);
  assert.equal(await s.textContent('#name'), 'Kurve');
  await s.ende();
});

pruefe('Sichern und zurückholen: auf ein neues Gerät, über das Teilen-Menü, falsche Datei', async () => {
  const s = await app();
  await neu(s);
  await s.tap('#oeffnen');
  assert.ok(!await s.isVisible('#sichern'), 'für Kinder ist nichts davon zu sehen');
  await s.tap('#eltern summary');
  assert.match(await s.textContent('#sicherungstext'), /noch nie gesichert/);
  await s.bild('34-sichern');
  // Ohne Teilen-Menü wird die Datei geladen.
  await s.evaluate(() => { navigator.canShare = undefined; });
  const [geladen] = await Promise.all([s.waitForEvent('download'), s.tap('#sichern')]);
  assert.match(geladen.suggestedFilename(), /^roboter-fahrschule-\d{4}-\d\d-\d\d\.json$/);
  const pfad = await geladen.path();
  assert.match(await s.textContent('#sicherungstext'), /bei den Downloads/);
  // Mit Teilen-Menü wie auf dem iPad, einmal abgebrochen
  await s.evaluate(() => {
    navigator.canShare = () => true;
    navigator.share = async ({ files }) => {
      if (!window.geteilt) { window.geteilt = 'abgebrochen'; throw new DOMException('', 'AbortError'); }
      window.geteilt = await files[0].text();
    };
  });
  await s.tap('#sichern');
  await s.waitForFunction(() => /abgebrochen/.test(document.getElementById('sicherungstext').textContent));
  await s.tap('#sichern');
  await s.waitForFunction(() => /Zuletzt gesichert/.test(document.getElementById('sicherungstext').textContent));
  assert.equal(await s.evaluate(() => JSON.parse(window.geteilt).programme.length), 2);

  const n = await app(); // ein leeres iPad
  await n.tap('#oeffnen');
  await n.tap('#eltern summary');
  await n.setInputFiles('#sicherungsdatei', { name: 'urlaub.json', mimeType: 'application/json', buffer: Buffer.from('[1]') });
  await n.waitForFunction(() => /keine Sicherung/.test(document.getElementById('sicherungstext').textContent));
  await n.setInputFiles('#sicherungsdatei', pfad);
  await n.meldung('2 Programme sind wieder da');
  assert.ok(!await n.isVisible('#programme'));
  assert.equal(await n.textContent('#name'), 'Programm 1');
  await n.reload();
  await n.waitForSelector('.blocklyDraggable');
  await n.tap('#oeffnen');
  assert.deepEqual(await n.locator('#liste b').allTextContents(), ['Programm 1', 'Quadrat']);
  await n.ende();
  await s.ende();
});

pruefe('Beschädigter Speicher: Die App startet, sagt Bescheid und wirft nichts weg', async () => {
  const s = await app();
  await s.evaluate(() => addEventListener('pagehide', () => { localStorage['roboter-fahrschule.v1'] = '{"programme":[{"name":"Slal'; }));
  await s.reload();
  await s.waitForSelector('.blocklyDraggable');
  await s.waitForSelector('#ansage.fehler:not(.still)');
  await s.meldung('beschädigt');
  await s.bild('35-beschaedigt');
  assert.equal(await s.evaluate(() => localStorage['roboter-fahrschule.beschaedigt']), '{"programme":[{"name":"Slal');
  await s.ende();
});

pruefe('Zahlenrad ohne Fingerbewegung: antippen, rollen lassen, rastet ein (auch in WebKit)', async () => {
  const s = await app();
  const cm = () => s.evaluate(() => Number(/"CM":(\d+)/.exec(localStorage['roboter-fahrschule.v1'])[1]));
  await s.locator('.blocklyBlockCanvas .blocklyEditableField').filter({ hasText: /^30$/ }).last().tap();
  await s.waitForSelector('.rad');
  await s.waitForTimeout(300);
  assert.deepEqual(await s.locator('.rad .mitte').allTextContents(), ['30']);
  await s.locator('.rad div', { hasText: /^35$/ }).tap();
  await s.waitForFunction(() => /"CM":35/.test(localStorage['roboter-fahrschule.v1']));
  await s.locator('.rad').evaluate((e) => e.scrollBy({ top: 46 + 15 })); // zwischen zwei Zahlen losgelassen
  await s.waitForFunction(() => { const e = document.querySelector('.rad'); return e.scrollTop % 46 === 0 && /"CM":40/.test(localStorage['roboter-fahrschule.v1']); });
  await s.locator('.rad').evaluate((e) => e.scrollTo({ top: 99999 }));
  await s.waitForFunction(() => /"CM":100/.test(localStorage['roboter-fahrschule.v1']));
  await s.bild('36-rad-ende');
  await s.mouse.click(900, 700);
  await s.waitForSelector('.rad', { state: 'hidden' });
  assert.equal(await cm(), 100);
  await s.ende();
});

pruefe('Zahlenrad: ein Rad für die ganze Zahl, Enden, Komma, krumme Zahlen, ein Schritt zurück', async () => {
  const s = await app();
  await mitBloecken(s, { type: 'drehe', fields: { WOHIN: 'rechts', GRAD: 90 } }, { type: 'warte', fields: { SEKUNDEN: 1 } }, { type: 'fahre', fields: { WOHIN: 'vor', CM: 37 } });
  const wert = (name) => s.evaluate((n) => Number(new RegExp(`"${n}":([\\d.]+)`).exec(localStorage['roboter-fahrschule.v1'])[1]), name);
  const mitte = () => s.locator('.rad .mitte').allTextContents();
  const oeffne = async (text) => {
    await s.locator('.blocklyBlockCanvas .blocklyEditableField').filter({ hasText: text }).last().tap();
    await s.waitForSelector('.rad');
    await s.waitForTimeout(300);
  };
  const schliesse = async () => {
    await s.mouse.click(900, 700);
    await s.waitForSelector('.rad', { state: 'hidden' });
    await s.waitForTimeout(300);
  };
  await oeffne(/^90$/);
  assert.equal(await s.locator('.rad').count(), 1);
  assert.deepEqual(await mitte(), ['90']);
  await wische(s, 0, 4 * 46); // 85, 80, 75, 72: der Winkel fürs Fünfeck steht zwischen den Fünfern
  assert.equal(await wert('GRAD'), 72);
  await s.bild('6-rad-grad');
  await schliesse();
  await s.tap('#zurueck'); // das ganze Drehen ist ein Schritt
  await s.waitForTimeout(200);
  assert.equal(await wert('GRAD'), 90);
  assert.ok(await s.isDisabled('#zurueck'));
  // Antippen geht auch, und an beiden Enden ist Schluss.
  await oeffne(/^90$/);
  await s.locator('.rad div', { hasText: /^95$/ }).tap();
  await s.waitForTimeout(500);
  assert.equal(await wert('GRAD'), 95);
  for (const [top, ende] of [[99999, 360], [0, 1]]) {
    await s.locator('.rad').evaluate((e, y) => e.scrollTo({ top: y }), top);
    await s.waitForTimeout(400);
    assert.deepEqual([await wert('GRAD'), ...await mitte()], [ende, String(ende)]);
  }
  await schliesse();
  await s.tap('#zurueck');
  await s.waitForTimeout(200);
  await oeffne(/^1$/); // Sekunden
  await wische(s, 0, -46);
  assert.equal(await wert('SEKUNDEN'), 1.5);
  assert.deepEqual(await mitte(), ['1,5']);
  await s.bild('6-rad-komma');
  await schliesse();
  // 37 cm gibt es nur noch in älteren Programmen: Die Zahl bleibt, bis man weiterdreht.
  await oeffne(/^37$/);
  assert.deepEqual(await mitte(), ['37']);
  await schliesse();
  assert.equal(await wert('CM'), 37);
  await oeffne(/^37$/);
  await wische(s, 0, -46);
  assert.equal(await wert('CM'), 40);
  await s.ende();
});

pruefe('Tipp auf einen Block zeigt Kopieren und Löschen als Symbole', async () => {
  const s = await app();
  const tippe = async (text) => { const o = await ort(s, text); await s.touchscreen.tap(o.x + 14, o.y + 22); await s.waitForTimeout(150); };
  const art = () => s.evaluate(() => [...localStorage['roboter-fahrschule.v1'].matchAll(/"type":"(\w+)"/g)].map((m) => m[1]).join(' '));
  const offen = () => s.isVisible('#blockmenue');
  await tippe('drehe');
  assert.ok(await offen());
  await s.bild('28-blockmenue');
  assert.equal((await s.textContent('#blockmenue')).trim(), '', 'nur Symbole');
  for (const k of await s.locator('#blockmenue button').all()) { const r = await k.boundingBox(); assert.ok(r.width >= 44 && r.height >= 44 && await k.getAttribute('aria-label')); }
  await tippe('drehe');
  assert.ok(!await offen(), 'noch ein Tipp schließt');
  await tippe('drehe');
  await s.tap('#blockmenue .kopieren');
  await s.waitForTimeout(350);
  assert.equal(await art(), 'start wiederhole fahre drehe drehe', 'die Kopie hängt darunter');
  assert.ok(!await offen());
  await s.tap('#zurueck');
  await s.waitForTimeout(200);
  assert.equal(await art(), 'start wiederhole fahre drehe');
  await tippe('fahre');
  await s.tap('#blockmenue .loeschen');
  await s.waitForTimeout(200);
  assert.equal(await art(), 'start wiederhole drehe', 'der Rest rückt nach');
  await tippe('drehe');
  await s.touchscreen.tap(900, 650);
  assert.ok(!await offen(), 'Tipp daneben schließt');
  await tippe('beim Start');
  assert.ok(!await offen(), 'der Start bleibt');
  // Langes Drücken: am Block dasselbe, auf leerer Fläche nichts
  const cdp = await s.context().newCDPSession(s);
  const lang = async (x, y) => {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    await s.waitForTimeout(950);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await s.waitForTimeout(200);
  };
  const o = await ort(s, 'wiederhole');
  await lang(o.x + 14, o.y + 22);
  assert.ok(await offen());
  await lang(900, 650);
  assert.ok(!await offen());
  const k = await s.locator('.blocklyFlyout .blocklyDraggable').first().boundingBox();
  await lang(k.x + 10, k.y + 20);
  assert.equal(await s.locator('.blocklyMenu, .blocklyContextMenu').count(), 0, 'kein Textmenü mehr');
  assert.ok(!await offen());
  await s.ende();
});

pruefe('Bilderblöcke: Felder und Vierteldrehung, live am Roboter, bleiben nach dem Neuladen', async () => {
  const s = await app();
  const kasten = () => s.locator('.blocklyFlyout .blocklyDraggable');
  const worte = async () => (await kasten().locator('.wort').allTextContents()).join(' ');
  const zieh = async (wort, x, y) => { // nach dem Wort: Blockly sortiert Gezogenes nach hinten
    const k = await kasten().filter({ hasText: wort }).first().boundingBox();
    await s.mouse.move(k.x + 12, k.y + 20);
    await s.mouse.down();
    await s.mouse.move(x + 12, y + 6, { steps: 10 });
    await s.mouse.move(x + 12, y + 24, { steps: 4 });
    await s.mouse.up();
    await s.waitForTimeout(350);
  };
  const unten = async () => { const r = await s.locator(HAUPT).last().locator('> .blocklyPath').first().boundingBox(); return [r.x, r.y + r.height]; };
  const alle = async () => { // was in den drei Gruppen liegt, danach ist wieder die erste offen
    const l = [];
    for (const i of [1, 2, 0]) { await s.locator('#gruppen button').nth(i).tap(); l[i] = await worte(); }
    return l;
  };
  const ALLE = ['vor zurück links rechts fahre bis Wand bis frei rechts folgen', 'Licht Rot Augen Froh Ton Hallo Piepser an', 'wiederhole warte bis Klatschen'];
  await s.tap('#neu');
  await s.waitForTimeout(150);
  await s.bild('29-neu-wahl');
  await s.tap('#neu-bilder');
  await s.tap('#neu-aufgaben .leer');
  assert.deepEqual(await alle(), ALLE);
  await zieh(/^\s*vor/, ...await unten());
  await zieh('rechts', ...await unten());
  await s.locator('.blocklyBlockCanvas .blocklyEditableField').filter({ hasText: /^1$/ }).last().tap();
  await s.waitForSelector('.rad');
  await s.waitForTimeout(300);
  await wische(s, 0, -2 * 46);
  await s.bild('30-bilder-rad');
  await s.mouse.click(900, 700);
  await s.waitForTimeout(300);
  await s.reload();
  await s.waitForSelector('.blocklyDraggable');
  assert.equal(await s.evaluate(() => getComputedStyle(document.querySelector('.blocklyFlyout .bild')).stroke), 'rgb(23, 51, 45)');
  assert.deepEqual(await alle(), ALLE);
  await s.tap('#probefahrt');
  await s.meldung('Probefahrt');
  await s.waitForTimeout(900);
  await s.bild('31-bilder-fahrt');
  await s.meldung('^Fertig');
  await s.bild('32-bilder-fertig');
  await s.tap('#verbinden');
  await s.meldung('^Verbunden');
  await s.tap('#los');
  await s.meldung('^Fertig gefahren');
  assert.deepEqual(await s.evaluate(() => R.befehle), ['mbot2.straight(60,50)', 'mbot2.turn(90,50)']);
  await s.tap('#oeffnen');
  assert.equal(await s.locator('#liste small').first().textContent(), '3 Felder vor, rechts');
  await s.locator('#liste button', { hasText: 'Quadrat' }).tap();
  assert.equal(await s.locator('.blocklyFlyout .wort').count(), 0, 'Wörter-Programme bleiben, wie sie sind');
  assert.equal(await kasten().count(), 6);
  await s.ende();
});

for (const [name, groesse] of [['hochkant', { width: 820, height: 1180 }], ['handy', { width: 390, height: 844 }]]) {
  pruefe(`Bilderblöcke passen auch ${name}, Runden stehen an der Schleife`, async () => {
    const s = await app('gut', groesse);
    await neu(s, 'bilder');
    const innen = { type: 'bild_wiederhole', fields: { MAL: 2 }, inputs: { DRIN: { block: { type: 'bild_vor', fields: { FELDER: 1 }, next: { block: { type: 'bild_rechts' } } } } } };
    await mitBloecken(s, { type: 'bild_wiederhole', fields: { MAL: 2 }, inputs: { DRIN: { block: { ...innen, next: { block: { type: 'bild_links' } } } } } });
    const palette = await s.locator('.blocklyFlyout .blocklyDraggable').evaluateAll((l) => l.map((e) => e.getBoundingClientRect()).map((r) => [r.right, r.bottom, r.height]));
    assert.equal(palette.length, 7);
    for (const [r, u, h] of palette) assert.ok(r <= groesse.width / 2 && u <= groesse.height - 10 && h >= 44, `Palette: ${JSON.stringify(palette)}`);
    // Das Wort bleibt unter dem Bild und stößt nicht an die Zahl.
    const enge = await s.evaluate(() => [...document.querySelectorAll('.blocklyDraggable')].filter((b) => b.querySelector(':scope > g .wort') && b.querySelector(':scope > .blocklyEditableField')).map((b) => b.querySelector(':scope > .blocklyEditableField').getBoundingClientRect().left - b.querySelector(':scope > g .wort').getBoundingClientRect().right));
    assert.ok(enge.length >= 5 && enge.every((l) => l >= 0), `Abstand Wort zu Zahl: ${enge}`);
    await s.tap('#probefahrt');
    await s.meldung('Schleife darin: Runde 2');
    await s.bild(`33-bilder-${name}`);
    await s.tap('#stopp');
    await s.meldung('^Angehalten');
    await s.ende();
  });
}

pruefe('Bilder und Wörter mischen sich nicht, auch nicht über frühere Versionen', async () => {
  const s = await app();
  const programme = () => s.evaluate(() => JSON.parse(localStorage['roboter-fahrschule.v1']).programme.map((p) => [p.name, p.art ?? 'woerter', p.versionen.length]));
  await neu(s, 'bilder');
  await neu(s, 'woerter'); // noch leer: wechselt nur
  assert.deepEqual((await programme()).map((p) => p.slice(0, 2)), [['Programm 1', 'woerter'], ['Quadrat', 'woerter']]);
  await neu(s, 'bilder');
  assert.deepEqual((await programme())[0].slice(0, 2), ['Programm 1', 'bilder']);
  await mitBloecken(s, { type: 'bild_links' });
  await s.tap('#probefahrt');
  await s.meldung('^Fertig');
  await s.tap('#platz-zu');
  await s.waitForTimeout(500); // Die Blöcke rücken noch zurecht.
  const o = await ort(s, 'links');
  await s.touchscreen.tap(o.x + o.width / 2, o.y + o.height / 2); // mitten aufs Bild
  await s.tap('#blockmenue .loeschen');
  await s.waitForTimeout(300);
  await neu(s, 'woerter'); // leer, hat aber eine Bilder-Version: lieber ein neues
  assert.deepEqual(await programme(), [['Programm 2', 'woerter', 0], ['Programm 1', 'bilder', 1], ['Quadrat', 'woerter', 0]]);
  await s.ende();
});

pruefe('Leeres Programm sagt, was fehlt; loser Block zählt nicht', async () => {
  const s = await app();
  await neu(s);
  await s.tap('#probefahrt');
  await s.meldung('Es fehlt noch ein Block');
  await s.ende();
});

for (const [name, groesse] of [['8-hochkant', { width: 820, height: 1180 }], ['9-handy', { width: 390, height: 844 }], ['10-klein-quer', { width: 1024, height: 700 }]]) {
  pruefe(`${name}: nichts ragt hinaus`, async () => {
    const s = await app('gut', groesse);
    const raus = () => s.evaluate(() => (document.querySelector('.unterwegs') ? ['#platz', '#stopp'] : ['#ortsschild', '#neu', '#oeffnen', '#zurueck', '#vor', ...(document.getElementById('los').hidden ? ['#verbinden', '#probefahrt'] : ['#zustand', '#los'])]).filter((q) => {
      const r = document.querySelector(q).getBoundingClientRect();
      return r.left < 0 || r.right > innerWidth + 0.5 || r.bottom > innerHeight + 0.5 || r.width < 12;
    }));
    assert.deepEqual(await raus(), [], name);
    await s.bild(name);
    await s.tap('#probefahrt');
    await s.waitForSelector('#platz');
    await steht(s, '#platz');
    assert.deepEqual(await raus(), [], `${name} mit Übungsplatz`);
    for (const q of ['header', '.blocklyFlyout']) assert.ok(!await s.isVisible(q), `${q} stört beim Fahren nur`);
    const [stopp, feld] = [await s.locator('#stopp').boundingBox(), await s.locator('#bloecke').boundingBox()];
    assert.ok(stopp.x >= feld.x && stopp.x + stopp.width <= feld.x + feld.width && stopp.y >= feld.y && stopp.y + stopp.height <= feld.y + feld.height, 'Stopp liegt im Programmierfeld');
    await s.bild(`${name}-probefahrt`);
    await s.tap('#stopp');
    await s.meldung('^Angehalten');
    await s.tap('#verbinden');
    await s.waitForSelector('#zustand');
    await s.bild(`${name}-roboter`);
    assert.deepEqual(await raus(), [], `${name} mit Roboter`);
    // Ein langer Name darf keinen Knopf hinausschieben.
    await s.evaluate(() => { document.getElementById('name').textContent = 'Der allerlängste Name 24'; });
    assert.deepEqual(await raus(), [], `${name} mit langem Namen`);
    assert.ok((await s.locator('header').boundingBox()).height <= (groesse.width > 600 ? 66 : 122), 'die Leiste wächst nicht');
    await s.bild(`${name}-langer-name`);
    // Auch am breitesten Block bleiben die Symbole im Bild.
    const o = await ort(s, 'fahre');
    await s.touchscreen.tap(o.x + 10, o.y + o.height / 2);
    await s.waitForSelector('#blockmenue');
    const m = await s.locator('#blockmenue').boundingBox();
    assert.ok(m.x >= 0 && m.x + m.width <= groesse.width && m.y >= 0 && (m.x >= o.x + o.width || m.y + m.height <= o.y + 1 || m.y >= o.y + o.height - 24), `Symbole neben dem Block: ${JSON.stringify([m, o])}`);
    await s.bild(`${name}-blockmenue`);
    await s.ende();
  });
}

pruefe('Tippflächen: jedes Feld und jeder Knopf mindestens 44 Punkte', async () => {
  const s = await app();
  const klein = await s.evaluate(() => [...document.querySelectorAll('.blocklyEditableField, button')].map((e) => {
    const r = e.getBoundingClientRect();
    return [e.id || e.textContent, r.width, r.height];
  }).filter(([, b, h]) => b && (b < 43.9 || h < 43.9)));
  assert.deepEqual(klein, []);
  // Papierkorb: Kontrast zum weißen Grund mindestens 3 (Grafik #888, abgedunkelt)
  assert.ok(!await s.isVisible('.blocklyTrash'), 'Papierkorb nur beim Ziehen');
  const griff = await ort(s, 'drehe');
  await s.mouse.move(griff.x + 12, griff.y + 20);
  await s.mouse.down();
  await s.mouse.move(800, 400, { steps: 6 });
  await s.waitForSelector('.blocklyTrash', { state: 'visible' });
  await s.bild('22-ziehen');
  const korb = await s.evaluate(() => {
    const e = document.querySelector('.blocklyTrash');
    return { deck: Number(getComputedStyle(e.querySelector('image')).opacity), hell: Number(/brightness\(([\d.]+)\)/.exec(getComputedStyle(e).filter)[1]) };
  });
  const c = ((0x88 / 255 * korb.hell + 0.055) / 1.055) ** 2.4;
  await s.mouse.up();
  await s.waitForSelector('.blocklyTrash', { state: 'hidden' });
  await s.waitForFunction(() => getComputedStyle(document.querySelector('.blocklyMainWorkspaceScrollbar')).opacity === '0');
  assert.ok(await s.isEnabled('#zurueck') && await s.isDisabled('#vor'));
  await s.tap('#zurueck');
  await s.waitForFunction(() => document.getElementById('zurueck').disabled && !document.getElementById('vor').disabled);
  assert.equal(korb.deck, 1);
  assert.ok(1.05 / (c + 0.05) >= 3);
  await s.locator('.blocklyBlockCanvas .blocklyDropdownField').filter({ hasText: 'rechts' }).last().tap();
  await s.waitForSelector('.blocklyDropDownDiv .blocklyMenuItem');
  await s.waitForTimeout(300);
  await s.bild('11-auswahl');
  for (const h of await s.evaluate(() => [...document.querySelectorAll('.blocklyDropDownDiv .blocklyMenuItem')].map((e) => e.getBoundingClientRect().height))) assert.ok(h >= 44);
  // Blockly malt diese Schrift von sich aus weiß, wir haben weißen Grund.
  assert.equal(await s.evaluate(() => getComputedStyle(document.querySelector('.blocklyDropDownDiv .blocklyMenuItemContent')).color), 'rgb(23, 51, 45)');
  await s.locator('.blocklyDropDownDiv .blocklyMenuItem', { hasText: 'links' }).tap();
  await s.waitForFunction(() => /"links"/.test(localStorage['roboter-fahrschule.v1']));
  await s.ende();
});

pruefe('Trennen bringt die Probefahrt zurück, schwacher Akku steht oben', async () => {
  const s = await app('schwach');
  await s.tap('#verbinden');
  await s.waitForFunction(() => /Akku nur 12 %/.test(document.getElementById('zustand').textContent));
  await s.bild('4-akku');
  await s.tap('#zustand');
  await s.tap('#trennen');
  await s.meldung('getrennt');
  assert.ok(!await s.isVisible('#karte'));
  assert.deepEqual(await rechts(s), ['verbinden', 'probefahrt']);
  await s.tap('#probefahrt');
  await s.meldung('Runde 1');
  assert.deepEqual(await s.evaluate(() => R.befehle), []);
  await s.tap('#stopp');
  await s.ende();
});

pruefe('Während der Fahrt gesperrt, langes Programm scrollt mit', async () => {
  const s = await app('gut', { width: 1180, height: 745 });
  await s.evaluate(() => {
    const block = (n) => ({ type: 'fahre', fields: { WOHIN: 'vor', CM: 4 }, ...(n && { next: { block: block(n - 1) } }) });
    const d = JSON.parse(localStorage['roboter-fahrschule.v1']);
    d.programme[0].stand = { blocks: { languageVersion: 0, blocks: [{ type: 'start', id: 'start', x: 40, y: 48, next: { block: block(19) } }] } };
    window.neu = JSON.stringify(d);
  });
  await s.addInitScript((d) => { localStorage['roboter-fahrschule.v1'] = d; }, await s.evaluate(() => window.neu));
  await s.reload();
  await s.waitForSelector('.blocklyDraggable');
  await s.tap('#probefahrt');
  await s.waitForSelector('.laeuft');
  // Die Seite schreibt selbst mit: Von außen dauert jedes Nachsehen auf einem vollen Prüfrechner zu lange.
  await s.evaluate(() => {
    window.LAGEN = [];
    setInterval(() => {
      const r = document.querySelector('.laeuft > .blocklyPath')?.getBoundingClientRect();
      if (r) LAGEN.push([r.top, r.bottom]);
    }, 80);
  });
  const vorher = await s.evaluate(() => localStorage['roboter-fahrschule.v1'].length);
  const b = await s.locator('.blocklySvg > .blocklyWorkspace > .blocklyBlockCanvas .blocklyDraggable').nth(3).boundingBox();
  await s.mouse.move(b.x + 10, b.y + 20);
  await s.mouse.down();
  await s.mouse.move(b.x + 200, b.y + 150, { steps: 5 });
  await s.mouse.up();
  await s.meldung('^Erst „Stopp“ drücken', 2000); // Er steht 2,5 Sekunden da.
  await s.bild('12-gesperrt');
  await s.waitForFunction(() => document.getElementById('meldung').textContent.startsWith('Fertig'));
  const lagen = await s.evaluate(() => LAGEN);
  assert.ok(lagen.length > 30, `nur ${lagen.length}-mal nachgesehen`);
  for (const lage of lagen) assert.ok(lage[0] >= -1 && lage[1] <= 746, `Block im Bild: ${lage}`);
  assert.equal(await s.evaluate(() => localStorage['roboter-fahrschule.v1'].length), vorher);
  assert.equal(await s.evaluate(() => document.querySelector('.injectionDiv').inert), false);
  await s.bild('13-gescrollt');
  await s.ende();
});

// Zwei Finger, die sich gleichmäßig von a nach b bewegen: [[x, y], [x, y]]
async function zweiFinger(s, a, b, schritte = 8) {
  const cdp = await s.context().newCDPSession(s);
  const punkte = (t) => a.map(([x, y], i) => ({ x: x + (b[i][0] - x) * t, y: y + (b[i][1] - y) * t, id: i }));
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: punkte(0).slice(0, 1) });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: punkte(0) });
  for (let i = 1; i <= schritte; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: punkte(i / schritte) });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: punkte(1).slice(0, 1) });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}
const HAUPT = '.blocklySvg > .blocklyWorkspace > .blocklyBlockCanvas .blocklyDraggable';
const ort = (s, text) => s.locator(HAUPT).filter({ hasText: text }).last().locator('> .blocklyPath').first().boundingBox();
const nah = (ist, soll, was, spiel = 3) => assert.ok(Math.abs(ist - soll) <= spiel, `${was}: ${ist} statt ${soll}`);

pruefe('Zwei Finger verschieben und zoomen, auch auf Blöcken; danach geht alles weiter', async () => {
  const s = await app();
  assert.equal(await s.locator('#groesser, #kleiner, .blocklyZoom').count(), 0);
  const stand = () => s.evaluate(() => localStorage['roboter-fahrschule.v1']);
  const vorher = await stand();
  const a = await ort(s, 'drehe'), kasten = await s.locator('.blocklyFlyout .blocklyDraggable').first().boundingBox();
  const [x, y] = [a.x + 20, a.y + 20];
  // schieben: beide Finger gleich weit, der eine liegt auf einem Block
  await zweiFinger(s, [[x, y], [x + 120, y]], [[x + 40, y + 60], [x + 160, y + 60]]);
  const b = await ort(s, 'drehe');
  nah(b.x - a.x, 40, 'waagerecht'); nah(b.y - a.y, 60, 'senkrecht'); nah(b.width, a.width, 'Größe');
  // aufziehen: doppelter Abstand, begrenzt auf 1,6; die Mitte bleibt unter den Fingern
  const m = [b.x + 30, b.y + 30];
  await zweiFinger(s, [[m[0] - 50, m[1]], [m[0] + 50, m[1]]], [[m[0] - 75, m[1]], [m[0] + 75, m[1]]]);
  const c = await ort(s, 'drehe');
  nah(c.width / b.width, 1.5, 'Vergrößerung', 0.03);
  nah((m[0] - c.x) / c.width, (m[0] - b.x) / b.width, 'Mitte', 0.02);
  await s.bild('18-aufgezogen');
  // zusammenziehen
  await zweiFinger(s, [[600, 250], [600, 650]], [[600, 350], [600, 550]]);
  nah((await ort(s, 'drehe')).width / b.width, 0.75, 'Verkleinerung', 0.03);
  assert.deepEqual(await s.locator('.blocklyFlyout .blocklyDraggable').first().boundingBox(), kasten, 'Blockauswahl bleibt gleich');
  assert.equal(await stand(), vorher, 'nichts umgebaut');
  assert.equal(await s.locator('.blocklyDropDownDiv .rad, .blocklyMenu').count(), 0);
  // ein Finger geht danach wie vorher: Block aus der Auswahl ziehen, er landet unter dem Finger
  await s.mouse.move(kasten.x + 14, kasten.y + 20);
  await s.mouse.down();
  await s.mouse.move(640, 640, { steps: 10 });
  await s.mouse.up();
  await s.waitForFunction((v) => localStorage['roboter-fahrschule.v1'] !== v, vorher);
  await s.waitForTimeout(350);
  const neu = await s.locator(HAUPT).filter({ hasText: '20' }).last().locator('> .blocklyPath').first().boundingBox();
  assert.ok(neu.x <= 645 && neu.x + neu.width >= 635 && neu.y <= 645 && neu.y + neu.height >= 600, `Block unter dem Finger: ${JSON.stringify(neu)}`);
  // zurück zum Anfang: wieder normale Größe
  await s.tap('#zum-start');
  await s.waitForTimeout(400);
  nah((await ort(s, 'drehe')).width, a.width, 'normale Größe');
  // und eine Zahl lässt sich antippen
  await s.locator('.blocklyBlockCanvas .blocklyEditableField').filter({ hasText: /^90$/ }).last().tap();
  await s.waitForSelector('.rad');
  await s.ende();
});

pruefe('Beim Fahren ist das ganze Programm zu sehen, danach wieder groß an alter Stelle', async () => {
  const s = await app('gut', { width: 1180, height: 745 });
  await s.addInitScript(() => {
    const d = JSON.parse(localStorage['roboter-fahrschule.v1'] || 'null');
    if (!d) return;
    const block = (n) => ({ type: 'fahre', fields: { WOHIN: 'vor', CM: 3 }, ...(n && { next: { block: block(n - 1) } }) });
    d.programme[0].stand = { blocks: { languageVersion: 0, blocks: [{ type: 'start', id: 'start', x: 40, y: 48, next: { block: { type: 'wiederhole', id: 'w', fields: { MAL: 5 }, inputs: { DRIN: { block: block(9) } } } } }] } };
    localStorage['roboter-fahrschule.v1'] = JSON.stringify(d);
  });
  await s.reload();
  await s.waitForSelector('.blocklyDraggable');
  const a = await ort(s, 'beim Start');
  await s.tap('#probefahrt');
  await s.waitForTimeout(400);
  const raus = () => s.evaluate((q) => [...document.querySelectorAll(`${q} > .blocklyPath, .runde`)].filter((e) => {
    const r = e.getBoundingClientRect(), w = document.getElementById('bloecke').getBoundingClientRect();
    const k = document.getElementById('stopp').getBoundingClientRect();
    const schleife = /wiederhole/.test(e.parentNode.textContent) && !e.matches('.runde'); // deren Rahmen ist breiter als das, was man sieht
    return r.top < w.top || r.bottom > w.bottom || r.right > w.right || (!schleife && r.right > k.left && r.bottom > k.top);
  }).length, HAUPT);
  assert.equal(await raus(), 0);
  await s.bild('19-uebersicht');
  // auch gesperrt darf man mit zwei Fingern näher heran, und der Ausschnitt bleibt dann
  const k = await ort(s, 'beim Start');
  await zweiFinger(s, [[400, 200], [500, 200]], [[375, 200], [525, 200]]);
  const g = await ort(s, 'beim Start');
  nah(g.width / k.width, 1.5, 'näher heran', 0.04);
  await s.waitForTimeout(500);
  nah((await ort(s, 'beim Start')).y, g.y, 'Ausschnitt bleibt');
  await s.tap('#stopp');
  await s.meldung('^Angehalten');
  await s.waitForTimeout(400);
  const e = await ort(s, 'beim Start');
  nah(e.width, a.width, 'Größe wie vorher'); nah(e.x, a.x, 'x wie vorher'); nah(e.y, a.y, 'y wie vorher');
  await s.ende();
});

pruefe('Der Übungsplatz ist nur da, wenn man ihn braucht', async () => {
  const s = await app('gut', { width: 1180, height: 745 });
  const breite = () => s.evaluate(() => document.querySelector('.blocklySvg').getBoundingClientRect().width);
  const weit = await breite();
  assert.ok(!await s.isVisible('#platz'));
  // Beim Bauen gehören mindestens zwei Drittel des Bildschirms den eigenen Blöcken.
  const teil = await s.evaluate(() => {
    const f = document.getElementById('bloecke').getBoundingClientRect(), k = document.querySelector('.blocklyFlyout').getBoundingClientRect();
    return (f.width - k.width) * f.height / (innerWidth * innerHeight);
  });
  assert.ok(teil > 0.67, `Baufläche: ${teil}`);
  assert.ok(!await s.isVisible('#stopp') && await s.evaluate(() => document.getElementById('ansage').matches('.still')));
  await s.tap('#probefahrt');
  assert.ok(await s.isVisible('#platz'));
  assert.ok(!await s.isVisible('#platz-zu'), 'nicht schließen, solange er fährt');
  assert.ok(!await s.isVisible('#zum-start'));
  await s.meldung('^Fertig');
  assert.ok(await breite() < weit - 200);
  assert.ok(!await s.isVisible('#stopp'));
  assert.ok(await s.isVisible('#platz'), 'Spur bleibt stehen');
  await s.bild('20-fertig');
  await s.tap('#platz-zu');
  assert.ok(!await s.isVisible('#platz'));
  assert.equal(await breite(), weit);
  await s.ende();
});

pruefe('Weiterbauen schließt den Übungsplatz, aber nicht mitten im Drehen einer Zahl', async () => {
  const s = await app('gut', { width: 1180, height: 745 });
  await s.tap('#probefahrt');
  await s.meldung('Runde 1');
  await s.tap('#stopp');
  await s.meldung('^Angehalten');
  await s.waitForTimeout(400);
  await s.locator('.blocklyBlockCanvas .blocklyEditableField').filter({ hasText: /^30$/ }).last().tap();
  await s.waitForTimeout(300);
  await wische(s, 0, -46);
  await wische(s, 0, -2 * 46);
  await s.waitForTimeout(300);
  assert.ok(await s.isVisible('#platz'));
  await s.mouse.click(500, 700);
  await s.waitForFunction(() => document.getElementById('uebungsplatz').hidden);
  assert.match(await s.evaluate(() => localStorage['roboter-fahrschule.v1']), /"CM":45/);
  await s.ende();
});

pruefe('Der echte Roboter braucht keinen Übungsplatz, Stopp gilt immer', async () => {
  const s = await app('gut', { width: 1180, height: 745 });
  await s.tap('#verbinden');
  await s.meldung('^Verbunden');
  await s.tap('#los');
  await s.meldung('Runde 1');
  assert.ok(!await s.isVisible('#platz'));
  assert.deepEqual(await s.evaluate(() => { const r = document.querySelector('.blocklySvg').getBoundingClientRect(); return [r.width, r.height]; }), [1180, 745], 'der ganze Bildschirm gehört dem Programm');
  await s.waitForTimeout(300);
  await s.bild('21-echt');
  // Stopp gilt auch, wenn schon ein Finger auf den Blöcken liegt.
  const cdp = await s.context().newCDPSession(s);
  const k = await s.locator('#stopp').boundingBox();
  const finger = { x: 300, y: 500, id: 0 }, daumen = { x: k.x + 60, y: k.y + 60, id: 1 };
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [finger] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [finger, daumen] });
  await s.meldung('^Angehalten', 1000);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  // Rollt er noch aus, ist Stopp noch kurz da.
  const gestoppt = await s.evaluate(() => R.gestoppt);
  assert.ok(await s.isVisible('#stopp'));
  await s.tap('#stopp');
  await s.waitForFunction((n) => R.gestoppt > n, gestoppt, { timeout: 500 });
  await s.waitForSelector('#stopp', { state: 'hidden', timeout: 7000 });
  await s.ende();
});

pruefe('Beim Bauen kommt die Stelle ins Bild, an der man baut', async () => {
  const s = await app('gut', { width: 1180, height: 745 });
  const k = await imKasten(s, 'Sekunden');
  await s.mouse.move(k.x + 14, k.y + 20);
  await s.mouse.down();
  await s.mouse.move(420, 715, { steps: 10 });
  await s.mouse.up();
  // Erst wenn nichts mehr gleitet, auf einem langsamen Rechner dauert das länger.
  let w = null, vorher;
  do { vorher = w; await s.waitForTimeout(300); w = await ort(s, 'warte'); } while (vorher?.y !== w.y);
  assert.ok(w.y + w.height <= 745 - 70, `Platz darunter: ${w.y + w.height}`);
  assert.ok(w.y >= 64);
  await s.ende();
});

pruefe('Jede Schleife zeigt ihre Runde, auch Schleifen in Schleifen', async () => {
  for (const [name, groesse] of [['15-runden', { width: 1180, height: 745 }], ['16-runden-hochkant', { width: 820, height: 1180 }], ['17-runden-handy', { width: 390, height: 844 }]]) {
    const s = await app('gut', groesse);
    await s.addInitScript(() => {
      const d = JSON.parse(localStorage['roboter-fahrschule.v1'] || 'null');
      if (!d) return;
      const fahre = { type: 'fahre', fields: { WOHIN: 'vor', CM: 5 } };
      const innen = { type: 'wiederhole', id: 'innen', fields: { MAL: 3 }, inputs: { DRIN: { block: fahre } } };
      const immer = { type: 'wiederhole', id: 'immer', fields: { MAL: 4, WIE: 'immer' }, inputs: { DRIN: { block: fahre } } };
      const aussen = { type: 'wiederhole', id: 'aussen', fields: { MAL: 2 }, inputs: { DRIN: { block: innen } }, next: { block: immer } };
      d.programme[0].stand = { blocks: { languageVersion: 0, blocks: [{ type: 'start', id: 'start', x: 40, y: 48, next: { block: aussen } }] } };
      localStorage['roboter-fahrschule.v1'] = JSON.stringify(d);
    });
    await s.reload();
    await s.waitForSelector('.blocklyDraggable');
    await s.tap('#probefahrt');
    const wort = groesse.width < 450 ? ['2/2', '2/3', '3'] : ['Runde 2 von 2', 'Runde 2 von 3', 'Runde 3'];
    const zeigt = (texte) => s.waitForFunction((t) => JSON.stringify([...document.querySelectorAll('.runde')].map((e) => e.textContent).sort()) === t, JSON.stringify([...texte].sort()), { polling: 30 });
    await zeigt(wort.slice(0, 2));
    await s.waitForTimeout(260);
    // Kein Schild wird von einem Block verdeckt oder ragt aus der Fläche.
    assert.deepEqual(await s.evaluate(() => {
      const rand = document.getElementById('bloecke').getBoundingClientRect();
      return [...document.querySelectorAll('.runde')].filter((e) => {
        const r = e.getBoundingClientRect();
        const deckt = [...document.querySelectorAll('.blocklySvg .blocklyDraggable > .blocklyPath')].some((p) => {
          for (const x of [r.left + 1, r.right - 1]) for (const y of [r.top + 1, r.bottom - 1]) if (p.isPointInFill(new DOMPoint(x, y).matrixTransform(p.getScreenCTM().inverse()))) return true;
          return false;
        });
        const k = document.getElementById('stopp').getBoundingClientRect();
        return deckt || r.right > rand.right || r.left < rand.left || (r.right > k.left && r.bottom > k.top);
      }).map((e) => e.textContent);
    }), [], name);
    await s.bild(name);
    await zeigt(wort.slice(2));
    await s.tap('#stopp');
    await s.meldung('^Angehalten');
    assert.equal(await s.locator('.runde').count(), 0);
    await s.ende();
  }
});

const bunt = (vorne = '') => {
  const [licht, ton] = ['licht', 'ton'].map((n) => vorne + n);
  const warteBis = (zeichen) => (vorne ? { type: 'bild_warte_bis', fields: { ZEICHEN: zeichen } } : { type: 'warte', fields: { SEKUNDEN: 1, WIE: zeichen } });
  const fahre = vorne ? { type: 'bild_vor', fields: { FELDER: 1 } } : { type: 'fahre', fields: { WOHIN: 'vor', CM: 20 } };
  return [
    { type: licht, fields: { FARBE: 'blau' } }, { type: ton, fields: { TON: 'miau' } }, warteBis('klatsch2'), fahre,
    warteBis('hand'), { type: licht, fields: { FARBE: 'rot' } }, warteBis('joystick'), warteBis('klatsch1'),
  ];
};
const BUNT = ['cyberpi.led.on(0,0,255)', 'cyberpi.audio.play_until("meow")', 'mbot2.straight(20,50)', 'cyberpi.led.on(255,0,0)'];
const wartet = (s, text) => s.waitForFunction((t) => { const w = document.getElementById('warten'); return !w.hidden && w.textContent.includes(t); }, text);

for (const [name, groesse, vorne] of [['quer', { width: 1180, height: 745 }, ''], ['hochkant', { width: 820, height: 1180 }, 'bild_'], ['handy', { width: 390, height: 844 }, 'bild_']]) {
  pruefe(`Licht, Ton und „warte bis“ auf dem Übungsplatz: antippen statt klatschen, ${name}`, async () => {
    const s = await app('keins', groesse);
    if (vorne) await neu(s, 'bilder');
    await mitBloecken(s, ...bunt(vorne));
    assert.ok(!await s.isVisible('#warten'));
    await s.tap('#probefahrt');
    await s.waitForTimeout(900);
    await s.bild(`34-${name}-ton`);
    await wartet(s, 'zweimal');
    await steht(s, '#platz');
    await s.waitForTimeout(150);
    await s.bild(`35-${name}-warten`);
    // Die Karte ist groß genug, ganz im Bild und verdeckt weder Roboter noch Stopp.
    const [karte, platz, stopp] = await Promise.all(['#warten', '#platz', '#stopp'].map((q) => s.locator(q).boundingBox()));
    const frei = (x, y) => x < karte.x || x > karte.x + karte.width || y < karte.y || y > karte.y + karte.height;
    assert.ok(karte.height >= 60 && karte.x >= 0 && karte.x + karte.width <= groesse.width && karte.y + karte.height <= groesse.height, JSON.stringify(karte));
    assert.ok(frei(platz.x + platz.width / 2, platz.y + platz.height / 2) && (stopp.x + stopp.width <= karte.x || stopp.y + stopp.height <= karte.y), JSON.stringify([karte, platz, stopp]));
    const tippe = () => s.locator('#warten').tap({ force: true }); // sie wippt
    await tippe();
    assert.equal(await s.locator('#warten .da').count(), 1);
    await s.waitForTimeout(300);
    assert.ok(await s.isVisible('#warten'), 'einmal reicht nicht');
    await tippe();
    await s.waitForSelector('#warten', { state: 'hidden' });
    await wartet(s, 'Hand');
    await tippe();
    await wartet(s, 'Joystick');
    await tippe();
    await wartet(s, 'einmal');
    await s.tap('#stopp'); // Auch beim Warten geht Stopp.
    await s.meldung('^Angehalten', 1000);
    assert.ok(!await s.isVisible('#warten'));
    await s.ende();
  });
}

pruefe('Licht, Ton und „warte bis“ am Roboter: Er wartet wirklich, der Balken zeigt, was er merkt', async () => {
  const s = await app();
  await mitBloecken(s, ...bunt());
  await s.tap('#verbinden');
  await s.meldung('^Verbunden');
  await sagtTrue(s);
  await s.tap('#los');
  await wartet(s, 'zweimal');
  assert.equal(await s.evaluate(() => R.beigebracht), 1, 'Horchen lernt er vor der Fahrt, nicht erst jetzt');
  assert.ok(await s.isDisabled('#warten'), 'hier zählt nur echtes Klatschen');
  const balken = () => s.evaluate(() => document.getElementById('pegel').value);
  await s.evaluate(() => { R.klatscher = 1; R.laut = 30; });
  await s.waitForFunction(() => R.horcht >= 3);
  assert.ok(await balken() > 0.5 && await balken() < 1);
  await s.bild('36-echt-warten');
  assert.equal((await s.evaluate(() => R.befehle)).length, 2, 'er fährt noch nicht');
  await s.evaluate(() => { R.klatscher = 2; });
  await wartet(s, 'Hand');
  await s.evaluate(() => { R.cm = 60; });
  await s.waitForFunction(() => document.getElementById('pegel').value === 0.5);
  await s.evaluate(() => { R.cm = 12; });
  await wartet(s, 'Joystick');
  assert.ok(!await s.isVisible('#pegel'));
  await s.evaluate(() => { R.joystick = true; });
  // War er schon gedrückt, muss er erst los. Sonst gälte ein Druck für zwei Blöcke.
  if (await s.waitForFunction(() => /erst los|einmal/.test(document.getElementById('warten-text').textContent) && document.getElementById('warten-text').textContent).then((h) => h.jsonValue()) !== 'Klatsch einmal!') {
    await s.evaluate(() => { R.joystick = false; });
    await wartet(s, 'Drück');
    await s.waitForTimeout(150);
    await s.evaluate(() => { R.joystick = true; });
  }
  await wartet(s, 'einmal');
  await s.evaluate(() => { R.klatscher = 1; });
  await s.meldung('^Fertig gefahren');
  assert.deepEqual(await s.evaluate(() => R.befehle), BUNT);
  assert.equal(await s.evaluate(() => R.beigebracht), 1, 'nur einmal beibringen');
  assert.ok(!await s.isVisible('#warten'));
  // Das Licht vom letzten Mal geht beim nächsten Start aus. Stopp beendet Ton und Licht.
  await s.evaluate(() => { R.befehle = []; R.cm = 300; R.joystick = false; });
  await s.tap('#los');
  await wartet(s, 'zweimal');
  assert.deepEqual(await s.evaluate(() => R.befehle), ['cyberpi.led.on(0,0,0)', ...BUNT.slice(0, 2)]);
  await s.tap('#stopp');
  await s.meldung('^Angehalten', 1000);
  await s.waitForFunction(() => ['cyberpi.audio.stop()', 'cyberpi.led.on(0,0,0)'].every((c) => R.aus?.includes(c)));
  assert.ok(await s.evaluate(() => R.groesstes <= 20 && !R.falsch));
  await s.ende();
});

pruefe('Steigt der Roboter bei einem Befehl aus, holt die App ihn zurück und fährt weiter', async () => {
  const s = await app('patzt');
  await mitBloecken(s, ...bunt().slice(0, 2), { type: 'fahre', fields: { WOHIN: 'vor', CM: 20 } });
  await s.tap('#verbinden');
  await s.meldung('^Verbunden');
  await s.tap('#los');
  await s.meldung('^Fertig gefahren');
  assert.deepEqual(await s.evaluate(() => R.befehle), BUNT.slice(1, 3));
  await s.ende();
});

pruefe('Kann der Roboter nicht selbst horchen, horcht die App über Bluetooth', async () => {
  const s = await app('dumm');
  await mitBloecken(s, { type: 'warte', fields: { SEKUNDEN: 1, WIE: 'klatsch2' } }, { type: 'licht', fields: { FARBE: 'rot' } });
  await s.tap('#verbinden');
  await s.meldung('^Verbunden');
  await s.tap('#los');
  await wartet(s, 'zweimal');
  for (const laut of [3, 90, 3, 90]) { // jede Lautstärke so lange, bis die App sie sicher gemessen hat
    const bisher = await s.evaluate((l) => { R.laut = l; return R.gemessen ?? 0; }, laut);
    await s.waitForFunction((n) => R.gemessen >= n + 2 || !document.body.matches('.unterwegs'), bisher);
  }
  await s.meldung('^Fertig gefahren');
  assert.deepEqual(await s.evaluate(() => R.befehle), BUNT.slice(3));
  await s.ende();
});

pruefe('Hochladen mit Licht, Ton und „warte bis“', async () => {
  const s = await app();
  await mitBloecken(s, ...bunt());
  assert.match(await hochgeladen(s), /import mbuild\n[\s\S]*    cyberpi\.audio\.play_until\("meow"\)\n    horche\(2\)\n    mbot2\.straight\(20, tempo\)/);
  await s.ende();
});

const bis = (ziel, vorne = '') => ({ type: `${vorne}fahre_bis`, fields: { ZIEL: ziel, ...(!vorne && { ABSTAND: 10 }) } });

for (const [name, groesse, vorne] of [['quer', { width: 1180, height: 745 }, ''], ['hochkant', { width: 820, height: 1180 }, 'bild_'], ['handy', { width: 390, height: 844 }, 'bild_']]) {
  pruefe(`Fahre bis: Der Übungsplatz hat Mauer und Streifen, was fehlt, wird gesagt, ${name}`, async () => {
    const s = await app('keins', groesse);
    if (vorne) await neu(s, 'bilder');
    const rechts = vorne ? { type: 'bild_rechts' } : { type: 'drehe', fields: { WOHIN: 'rechts', GRAD: 90 } };
    await mitBloecken(s, bis('linie', vorne), rechts, bis('wand', vorne));
    // Aus dem Bild gelesen: Gibt es auf dem Platz diese Farbe?
    const gibt = (...rgb) => s.evaluate((soll) => {
      const l = document.getElementById('platz'), kopie = Object.assign(document.createElement('canvas'), { width: l.width, height: l.height }).getContext('2d', { willReadFrequently: true });
      kopie.drawImage(l, 0, 0);
      const d = kopie.getImageData(0, 0, l.width, l.height).data;
      let n = 0;
      for (let i = 0; i < d.length; i += 4) if (soll.every((w, k) => Math.abs(d[i + k] - w) < 4)) n++;
      return n > 300;
    }, rgb);
    await s.tap('#probefahrt');
    await steht(s, '#platz');
    assert.ok(await gibt(251, 250, 244) && await gibt(27, 33, 48) && await gibt(232, 143, 108), 'Papier, Linie und Mauer');
    await s.waitForTimeout(2500);
    await s.bild(`39-${name}-fahre-bis`);
    await s.meldung('^Fertig');
    // Nach außen kommt keine Linie mehr: Er hält nach 2 Metern und sagt es.
    await mitBloecken(s, bis('linie', vorne), bis('linie', vorne));
    await s.tap('#probefahrt');
    await s.meldung('^Keine Linie gefunden. Nach 2 Metern hält der Roboter an');
    assert.ok(!await gibt(232, 143, 108), 'ohne „bis zur Wand“ keine Mauer');
    await s.waitForSelector('#platz-zu', { state: 'visible' });
    await s.bild(`40-${name}-nichts-gefunden`);
    await s.ende();
  });
}

// So viele Zentimeter ist er bisher gefahren.
const gefahren = `R.weg = () => R.befehle.reduce((n, c) => n + Number(c.match(/straight\\((-?\\d+)/)?.[1] ?? 0), 0)`;

pruefe('Fahre bis am Roboter: Er misst und fährt genau bis davor, Stopp beendet die Suche, danach geht es weiter', async () => {
  const s = await app();
  await mitBloecken(s, { type: 'tempo', fields: { TEMPO: 'schnell' } }, { ...bis('wand'), fields: { ZIEL: 'wand', ABSTAND: 25 } }, bis('rot'), { type: 'drehe', fields: { WOHIN: 'rechts', GRAD: 90 } });
  await s.tap('#verbinden');
  await s.meldung('^Verbunden');
  // Bei jedem Start steht die Wand wieder 105 cm vor ihm.
  const neueWand = () => s.evaluate(() => { const los = R.weit(); R.cm = () => Math.round(1050 - 10 * (R.weit() - los)) / 10; });
  await neueWand();
  await s.tap('#los');
  const sucht = (n) => s.waitForFunction((k) => R.befehle.length >= k, n);
  await sucht(2);
  assert.deepEqual((await s.evaluate(() => R.befehle)).slice(0, 2), ['mbot2.straight(60,80)', 'mbot2.straight(20,80)'], 'er hält 25 cm vor der Wand');
  await s.waitForFunction(() => /^Kein Rot gefunden.*hellem Boden/.test(document.getElementById('meldung').textContent), null, { timeout: 30000 });
  await s.waitForFunction(() => !document.getElementById('zustand').hidden && !document.body.matches('.unterwegs'));
  assert.match(await s.locator('#meldung').textContent(), /^Kein Rot gefunden/); // steht auch am Ende noch da
  assert.deepEqual((await s.evaluate(() => R.befehle)).slice(2), ['mbot2.turn(90,80)'], 'die Farbe sucht er beim Fahren');
  await s.evaluate(() => { R.befehle = []; R.gestoppt = 0; });
  await neueWand();
  await s.tap('#los');
  await sucht(1);
  // Ist der Prüfrechner träge, fährt er bis zum Tipp vielleicht schon das zweite Stück.
  await s.evaluate(() => document.getElementById('stopp').addEventListener('click', () => { R.vorStopp = R.befehle.length; }, { capture: true, once: true }));
  await s.tap('#stopp');
  await s.meldung('^Angehalten', 1000);
  await s.waitForFunction(() => R.gestoppt >= 2);
  await s.waitForTimeout(400);
  const [vorher, danach] = await s.evaluate(() => [R.vorStopp, R.befehle.length]);
  assert.equal(danach, vorher, 'nach Stopp fährt er kein Stück mehr');
  await s.evaluate(() => { R.befehle = []; R.tempi = []; });
  await neueWand();
  await s.tap('#los');
  await s.waitForFunction(() => R.tempi.length > 3);
  await s.tap('#stopp');
  await s.meldung('^Angehalten', 1000);
  assert.ok(await s.evaluate(() => R.groesstes <= 20 && !R.falsch));
  await s.ende();
});

// Eine Wand wie die echte: Er kommt nicht durch, die Räder drehen dort nur durch. Der Sensor sagt, was vor
// 150 ms war. Unter 5 cm sagt er 300, und von weiter weg als sicht auch. Nach Stopp rollt er noch ein Stück,
// bei vollem Tempo „schnell“ nachlauf cm.
// Am echten Roboter fuhr er mit Tempo „schnell“ dagegen und schob weiter, als das hier noch nicht nachgestellt war.
// fehlt(n, x, faehrt): ob bei der so vielten Messung das Echo fehlt. haengt: Näher als so viele cm kommt kein neuer Wert
// mehr. irrt: Näher als so viele cm sieht er im Stand etwas, das viel weiter weg ist. mass: So viel cm kommt er je cm wirklich voran, am echten Roboter etwa 0,965. R.druck: wie viel cm er gegen die Wand schiebt.
const vorMauer = (s, wand, { nachlauf = 5, sicht = 300, haengt = 0, irrt = 0, mass = 1, fehlt = () => false } = {}) => s.evaluate(([wand, nachlauf, sicht, haengt, irrt, mass, fehlt]) => {
  const war = [], ohneEcho = (0, eval)(fehlt);
  let n = 0, zuletzt = 300;
  R.nachlauf = nachlauf;
  R.noch = () => Math.max(0, wand - mass * R.weit());
  setInterval(() => { war.push([performance.now(), R.noch()]); R.druck = Math.max(R.druck ?? 0, mass * R.weit() - wand); }, 10);
  R.cm = () => {
    const x = war.findLast(([um]) => um < performance.now() - 150)?.[1] ?? wand;
    if (x < irrt && !R.fahrt) return 116 + Math.random();
    if (x >= haengt) zuletzt = x < 5 || x > sicht || ohneEcho(++n, x, Boolean(R.fahrt)) ? 300 : Math.round(x * 10) / 10;
    return zuletzt;
  };
}, [wand, nachlauf, sicht, haengt, irrt, mass, String(fehlt)]);
const schnell = { type: 'tempo', fields: { TEMPO: 'schnell' } };
const bisZurWand = (cm) => ({ type: 'fahre_bis', fields: { ZIEL: 'wand', ABSTAND: cm } });

pruefe('Fahre bis zur Wand, schnell: Sieht er sie erst spät, hält er trotzdem davor und fährt nicht noch einmal los', async () => {
  const faelle = [];
  for (const wand of [64, 70, 125, 131]) for (const abstand of [20, 10]) faelle.push({ wand, abstand, laut: wand % 5 === 0 });
  const schlecht = [];
  await Promise.all([0, 1, 2, 3].map(async (k) => {
    for (const { wand, abstand, laut } of faelle.filter((_, i) => i % 4 === k)) {
      const s = await verbundenMit('gut', ...(laut ? [an] : []), schnell, bisZurWand(abstand));
      await vorMauer(s, wand, { sicht: 55 });
      await s.tap('#los');
      await s.meldung('^(Fertig gefahren|Keine Wand)', 30000);
      const [noch, druck, wege] = await s.evaluate(() => [Math.round(R.noch()), Math.round(R.druck), R.befehle.filter((c) => c.startsWith('mbot2.straight')).map((c) => c.match(/-?\d+/g)[1]).join(' + ')]);
      const zeile = `Wand nach ${wand} cm, Abstand ${abstand}${laut ? ', piept' : ''}: steht ${noch} cm davor, schiebt ${druck} cm, fährt ${wege}`;
      if (process.env.ZEIG) console.log(zeile);
      if (druck > 0 || noch < abstand - 6 || noch > abstand + 3) schlecht.push(zeile);
      await s.ende();
    }
  }));
  assert.deepEqual(schlecht, []);
});

pruefe('Fahre bis zur Wand, schnell: Hält er davor, fährt er bei falschem Abstand nicht wieder an, auch in der Schleife. Geht das Hindernis weg, schon', async () => {
  const wege = (s) => s.evaluate(() => R.befehle.filter((c) => c.startsWith('mbot2.straight')).map((c) => Number(c.match(/-?\d+/g)[1])));
  const immer = (drin) => ({ type: 'wiederhole', fields: { WIE: 'immer' }, inputs: { DRIN: { block: drin } } });
  await Promise.all([
    // Er sieht sie von weitem und hält 20 cm davor. In der Nähe fehlt dann jedes Echo, oder der Abstand
    // von vorhin bleibt stehen. Am echten Roboter fuhr er dort wieder an und schob gegen die Wand.
    // spaet: Dass er losfährt, erfährt die App erst später.
    ...[{}, { spaet: 600 }, { fehlt: (n, x) => x < 45 }, { haengt: 45 }, { irrt: 45 }].flatMap((fehler) => (fehler.irrt || fehler.spaet ? [false] : [false, true]).map(async (oft) => {
      const s = await verbundenMit('gut', schnell, oft ? immer(bisZurWand(20)) : bisZurWand(20));
      await vorMauer(s, 95, fehler);
      await s.evaluate((ms) => { R.spaet = ms; }, fehler.spaet);
      await s.tap('#los');
      if (oft) { await s.waitForFunction(() => R.weit() > 70, null, { timeout: 15000 }); await s.waitForTimeout(4000); } else await s.meldung('^Fertig gefahren', 20000);
      const [noch, druck] = await s.evaluate(() => [R.noch(), R.druck]), alle = await wege(s);
      assert.ok(druck <= 0 && noch > 16 && noch < 23 && alle[0] === 60 && alle[1] >= 13 && alle[1] <= 17, `${JSON.stringify(fehler)} ${oft}: steht ${noch} cm davor, fährt ${alle}`);
      await s.ende();
    })),
    // Er sieht sie erst ganz spät und rollt weit nach: Danach ist er blind, rückwärts kommt er wieder weg.
    (async () => {
      const s = await verbundenMit('gut', schnell, bisZurWand(20), bisZurWand(20), strecke('zurueck', 30), bisZurWand(20));
      await vorMauer(s, 50, { sicht: 24, nachlauf: 15 });
      await s.tap('#los');
      await s.meldung('^Fertig gefahren', 20000);
      const alle = await wege(s);
      assert.deepEqual(alle.slice(0, 2), [60, -30], 'fährt nicht noch einmal los');
      // Ob er beim ersten Halt schon anstößt, hängt nur am langen Nachrollen. Danach kommt er nicht noch einmal so weit.
      const noch = await s.evaluate(() => R.noch());
      const wieder = alle.slice(2).reduce((summe, cm) => summe + cm, 0); // vielleicht in zwei Stücken
      assert.ok(alle.length > 2 && wieder < 30 && noch > 8, `rechnet mit, wie weit er weg ist: ${alle}, steht ${noch} cm davor`);
      assert.match(await protokoll(s), /Der Sensor sagt 300 cm. Nach der gefahrenen Strecke ist die Wand noch \d+ cm weg, das gilt\./);
      await s.ende();
    })(),
    // Auch „drehe, bis frei ist“ hält blind vor der Wand nicht für frei.
    (async () => {
      const s = await verbundenMit('gut', schnell, bisZurWand(20), bisFrei('rechts'));
      await vorMauer(s, 50, { sicht: 24, nachlauf: 15 });
      await s.tap('#los');
      await s.meldung('^Fertig gefahren', 20000);
      assert.ok(await s.evaluate(() => R.grad()) > 30, 'dreht sich weg');
      await s.ende();
    })(),
    // Nimmt jemand das Hindernis weg, sieht er etwas, das weiter weg ist, und fährt los. Sieht er gar nichts, wartet er.
    (async () => {
      const s = await verbundenMit('gut', schnell, immer(bisZurWand(20)));
      await vorMauer(s, 70);
      await s.tap('#los');
      await s.waitForFunction(() => R.noch() < 23);
      await s.waitForTimeout(1500);
      await s.evaluate(() => { R.cm = 300; R.stand = R.weit(); });
      await s.waitForTimeout(2500);
      assert.equal(await s.evaluate(() => R.weit() - R.stand), 0, 'ohne Echo wartet er');
      await s.evaluate(() => { R.cm = () => 140 + Math.random(); });
      await s.waitForFunction(() => R.weit() > R.stand + 10, null, { timeout: 8000 });
      await s.tap('#stopp');
      await s.meldung('^Angehalten');
      await s.ende();
    })(),
  ]);
});

const wie = (s) => s.evaluate(() => { const t = (x) => (x ? [`${x.type.replace('bild_', '')}`, ...(x.getInput('DRIN') ? [t(x.getInputTargetBlock('DRIN'))] : []), ...t(x.getNextBlock())] : []); return JSON.stringify(Blockly.getMainWorkspace().getTopBlocks(true).map(t)).replaceAll('"', ''); });
// Tippt links auf einen Block, dort, wo kein Feld ist.
const tippe = async (s, typ) => {
  const r = await s.locator(`.blocklyFlyout .blocklyDraggable.${typ} > .blocklyPath`).first().boundingBox();
  const zahl = await s.evaluate(() => Blockly.getMainWorkspace().getAllBlocks().length);
  await s.touchscreen.tap(r.x + 14, r.y + r.height - 12);
  // Blockly meldet den Tipp erst mit dem nächsten Bild. Steht WebKit auf GitHub kurz still, dauert das.
  await s.waitForFunction((n) => Blockly.getMainWorkspace().getAllBlocks().length > n, zahl);
  await s.waitForTimeout(120);
};
const reiter = (s, i) => s.locator('#gruppen button').nth(i).tap();

pruefe('Antippen: Ein Block hängt sich ans Programm, hinter den gewählten und in eine leere Schleife', async () => {
  const s = await app();
  await neu(s, 'bilder');
  await tippe(s, 'bild_vor');
  await tippe(s, 'bild_links');
  assert.equal(await wie(s), '[[start,vor,links]]');
  await s.tap('#zurueck'); // Ein Tipp, ein Schritt zurück
  assert.equal(await wie(s), '[[start,vor]]');
  await s.tap('#vor');
  await reiter(s, 2);
  await tippe(s, 'bild_wiederhole');
  await reiter(s, 0);
  await tippe(s, 'bild_vor');
  await tippe(s, 'bild_rechts');
  assert.equal(await wie(s), '[[start,vor,links,wiederhole,[vor,rechts]]]');
  // Ist nichts gewählt, kommt er ans Ende, sonst hinter den gewählten.
  await s.touchscreen.tap(900, 600);
  await tippe(s, 'bild_folge');
  assert.equal(await wie(s), '[[start,vor,links,wiederhole,[vor,rechts],folge]]');
  const l = await ort(s, 'links');
  await s.touchscreen.tap(l.x + l.width / 2, l.y + l.height / 2);
  await tippe(s, 'bild_zurueck');
  assert.equal(await wie(s), '[[start,vor,links,zurueck,wiederhole,[vor,rechts],folge]]');
  // Auch Zahlen und Auswahl aus dem Kasten kommen mit, und auf ein Feld getippt bleibt der Block liegen.
  await s.locator('.blocklyFlyout .bild_vor .blocklyEditableField').first().tap();
  await s.waitForSelector('.rad');
  assert.equal(await wie(s), '[[start,vor,links,zurueck,wiederhole,[vor,rechts],folge]]');
  await s.touchscreen.tap(900, 700);
  await s.ende();
});

pruefe('Antippen: Nach „für immer“ kommt nichts mehr, der nächste Block landet darin', async () => {
  const s = await app();
  await neu(s);
  await mitBloecken(s, { type: 'wiederhole', fields: { WIE: 'immer' } });
  await tippe(s, 'fahre');
  await s.touchscreen.tap(900, 700);
  await tippe(s, 'drehe');
  assert.equal(await wie(s), '[[start,wiederhole,[fahre,drehe]]]');
  await s.ende();
});

pruefe('Ein Block schnappt auch ein, wenn man ihn nur ungefähr an die Stelle legt', async () => {
  const s = await app();
  await neu(s, 'bilder');
  for (const [dx, dy, dran] of [[45, 10, true], [0, 45, true], [-35, 30, true], [160, 120, false]]) {
    const start = await s.locator('.blocklyBlockCanvas .start > .blocklyPath').first().boundingBox(), k = await s.locator('.blocklyFlyout .bild_vor > .blocklyPath').first().boundingBox();
    await s.mouse.move(k.x + 14, k.y + 14);
    await s.mouse.down();
    await s.mouse.move(k.x + 80, k.y + 14, { steps: 4 });
    await s.mouse.move(start.x + 14 + dx, start.y + start.height + 8 + dy, { steps: 6 });
    await s.mouse.up();
    await s.waitForTimeout(300);
    assert.equal(await wie(s), dran ? '[[start,vor]]' : '[[start],[vor]]', `${dx} daneben, ${dy} darunter`);
    await s.evaluate(() => Blockly.getMainWorkspace().getAllBlocks().find((b) => b.type === 'bild_vor').dispose());
  }
  await s.ende();
});

pruefe('Leeres Programm: Eine Hand macht vor, wie man einen Block zieht, und geht bei jeder Berührung weg', async () => {
  const s = await app();
  const da = () => s.locator('.vormachen').count();
  await s.waitForTimeout(3200);
  assert.equal(await da(), 0, 'Im Beispiel liegen schon Blöcke.');
  await neu(s, 'bilder');
  await s.waitForSelector('.vormachen', { state: 'attached', timeout: 16000 });
  await s.waitForTimeout(1700);
  await s.bild('70-vormachen');
  assert.equal(await s.locator('.vormachen .bild_vor').count(), 1);
  await s.touchscreen.tap(900, 600);
  assert.equal(await da(), 0);
  // Wer ohne Block losfahren will, bekommt es gleich noch einmal gezeigt.
  await s.tap('#probefahrt');
  await s.meldung('^Es fehlt noch ein Block');
  assert.equal(await da(), 1);
  await tippe(s, 'bild_vor');
  assert.equal(await da(), 0);
  assert.equal(await wie(s), '[[start,vor]]');
  await s.ende();
});

pruefe('Aufgaben: Sterne holen, ohne zu lesen, und der Pfeil führt zur nächsten', async () => {
  const s = await app('keins');
  await s.tap('#neu');
  await s.tap('#neu-bilder');
  assert.equal(await s.locator('#neu-aufgaben button').count(), 8);
  await s.bild('71-aufgaben');
  await s.locator('#neu-aufgaben button').nth(1).tap();
  await s.meldung('Hol alle Sterne');
  assert.equal(await s.textContent('#name'), 'Aufgabe 1');
  assert.ok(await s.isVisible('#uebungsplatz'), 'Die Sterne sieht man schon beim Bauen.');
  await tippe(s, 'bild_vor');
  assert.ok(await s.isVisible('#uebungsplatz'), 'auch danach noch');
  await s.tap('#probefahrt');
  await s.meldung('^Noch nicht alle Sterne');
  assert.equal(await s.isVisible('#geschafft'), false);
  await s.bild('72-stern-fehlt');
  await tippe(s, 'bild_vor');
  await tippe(s, 'bild_vor');
  await s.tap('#probefahrt');
  await s.waitForSelector('#geschafft:not([hidden])');
  await s.waitForTimeout(700);
  await s.bild('73-geschafft');
  await s.tap('#naechste');
  assert.equal(await s.textContent('#name'), 'Aufgabe 2');
  assert.equal(await wie(s), '[[start]]');
  assert.equal(await s.isVisible('#geschafft'), false);
  // Zurück zur ersten: Der Stern ist da und das Programm auch, auch nach dem Neuladen.
  await s.reload();
  await s.waitForSelector('.blocklyDraggable');
  assert.ok(await s.isVisible('#uebungsplatz'));
  await s.tap('#neu');
  await s.tap('#neu-bilder');
  assert.deepEqual(await s.locator('#neu-aufgaben button').evaluateAll((l) => l.map((k) => Boolean(k.querySelector('.geschafft')))), [false, true, false, false, false, false, false, false]);
  await s.locator('#neu-aufgaben button').nth(1).tap();
  assert.equal(await wie(s), '[[start,vor,vor,vor]]');
  // Mit Wörtern hat jemand anderes noch nichts geschafft, und eine Aufgabe mehr.
  await s.tap('#neu');
  await s.tap('#neu-woerter');
  assert.equal(await s.locator('#neu-aufgaben button').count(), 9);
  assert.equal(await s.locator('#neu-aufgaben .geschafft').count(), 0);
  await s.locator('#neu-aufgaben .leer').tap();
  assert.equal(await s.isVisible('#uebungsplatz'), false, 'ohne Aufgabe ist der Platz für die Blöcke da');
  await s.ende();
});

pruefe('Aufgaben: Auch „für immer“ hört auf, wenn alle Sterne da sind', async () => {
  const s = await app('keins');
  await neu(s, 'woerter', 6);
  await mitBloecken(s, { type: 'wiederhole', fields: { WIE: 'immer' }, inputs: { DRIN: { block: { ...strecke('vor', 40), next: { block: { type: 'drehe', fields: { WOHIN: 'rechts', GRAD: 90 } } } } } } });
  await s.tap('#probefahrt');
  await s.waitForSelector('#geschafft:not([hidden])', { timeout: 25000 });
  assert.equal(await s.isVisible('#stopp'), false);
  assert.equal(await s.isVisible('#probefahrt'), true);
  await s.ende();
});

pruefe('Aufgaben mit Roboter: Er fährt in echt, und am Bildschirm sammelt er die Sterne ein', async () => {
  const s = await app();
  const baue = async (nummer, ...bloecke) => {
    await neu(s, 'bilder', nummer);
    await mitBloecken(s, ...bloecke);
    await s.tap('#verbinden');
    await s.meldung('^Verbunden');
  };
  await baue(3, { type: 'bild_vor', fields: { FELDER: 2 } }, { type: 'bild_rechts' }, { type: 'bild_vor', fields: { FELDER: 2 } });
  await s.tap('#los');
  await s.waitForTimeout(700);
  assert.ok(await s.isVisible('#uebungsplatz'));
  await s.bild('74-aufgabe-in-echt');
  await s.waitForSelector('#geschafft:not([hidden])', { timeout: 25000 });
  assert.deepEqual(await raeder(s), ['mbot2.straight(40,50)', 'mbot2.turn(90,50)', 'mbot2.straight(40,50)']);
  // Bis zur Wand: Der echte misst, der am Bildschirm sucht mit.
  await baue(7, { type: 'bild_wiederhole', fields: { MAL: 3 }, inputs: { DRIN: { block: { type: 'bild_fahre_bis', fields: { ZIEL: 'wand' }, next: { block: { type: 'bild_rechts' } } } } } });
  await s.evaluate(() => { R.cm = () => Math.max(3, 70 - R.weit() % 60); });
  await s.tap('#los');
  await s.waitForSelector('#geschafft:not([hidden])', { timeout: 40000 });
  await s.bild('75-wand-geschafft');
  await s.ende();
});

pruefe('Messfahrt für Eltern: Schritt für Schritt, Stopp hält ihn an, überspringen, und nach dem Neuladen geht es weiter', async () => {
  const s = await verbundenMit('gut', strecke('vor', 20));
  const starteMessfahrt = async () => {
    await s.tap('#zustand');
    await s.locator('#karte details', { hasText: 'Messfahrt' }).locator('summary').tap();
    await s.tap('#messen');
  };
  const schritt = (n) => s.waitForFunction(([n]) => document.getElementById('messfahrt-titel').textContent === `Messfahrt, Schritt ${n} von 12` && !document.getElementById('messfahrt-weiter').hidden, [n], { timeout: 20000 });
  await s.evaluate(() => {
    R.cm = () => Math.max(3, 40 - R.weit());
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (text) => { window.KOPIERT = text; } } });
  });
  await s.tap('#zustand');
  await s.locator('#karte details', { hasText: 'Messfahrt' }).locator('summary').tap();
  assert.equal(await s.isVisible('#messwerte'), false, 'noch keine da');
  await s.bild('64-messfahrt-karte');
  await s.tap('#messen');
  await schritt(1);
  await s.bild('65-messfahrt-schritt');
  await s.tap('#messfahrt-weiter');
  // Er steht zu nah: Das sagt sie und fährt nicht.
  await s.waitForSelector('#messfahrt-fehlt:not([hidden])', { timeout: 15000 });
  assert.match(await s.textContent('#messfahrt-fehlt'), /40 cm/);
  await s.bild('66-messfahrt-zu-nah');
  assert.equal(await s.evaluate(() => R.weit()), 0);
  await s.evaluate(() => { R.cm = () => Math.max(3, 100 - R.weit()); });
  await s.tap('#messfahrt-weiter');
  await s.waitForFunction(() => R.weit() > 5, null, { timeout: 20000 });
  await s.bild('67-messfahrt-misst');
  assert.equal(await s.isVisible('#messfahrt-zu'), false);
  await s.tap('#messfahrt-stopp');
  // Derselbe Schritt kommt noch einmal.
  await schritt(1);
  assert.match(await s.textContent('#messfahrt-fehlt'), /^Angehalten/);
  await s.waitForTimeout(700);
  const weit = await s.evaluate(() => R.weit());
  await s.waitForTimeout(700);
  assert.equal(await s.evaluate(() => R.weit()), weit, 'er steht');
  // Wechselt jemand die App, hält er genauso an.
  await s.evaluate(() => { const von = R.weit(); R.cm = () => Math.max(3, 100 - R.weit() + von); });
  await s.tap('#messfahrt-weiter');
  await s.waitForFunction(([von]) => R.weit() > von + 5, [weit], { timeout: 20000 });
  await s.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); delete document.hidden; });
  await schritt(1);
  assert.match(await s.textContent('#messfahrt-fehlt'), /^Angehalten/);
  for (let n = 1; n <= 10; n++) { await s.tap('#messfahrt-ueber'); await schritt(n + 1); }
  assert.equal(await s.isVisible('#messfahrt-fehlt'), false);
  await s.tap('#messfahrt-weiter');
  await schritt(12);
  await s.tap('#messfahrt-zu');
  // Die Ergebnisse, und darunter lässt sich der Mitschnitt sichern
  await s.waitForSelector('#messfahrt-ende:not([hidden])');
  assert.match(await s.textContent('#messfahrt pre'), /^Messfahrt, App-Stand .*Firmware 44.*Akku 87 %\nschräg: \d+ Messungen, 0 ohne Antwort$/);
  assert.match(await s.textContent('#messfahrt .sichern'), /^\d Mitschnitte sichern$/);
  await s.bild('68-messwerte');
  await s.tap('#messfahrt .text-kopieren');
  await s.waitForFunction(() => /schräg/.test(window.KOPIERT));
  await s.tap('#messfahrt-zu');
  // Später noch einmal ansehen, und das Protokoll geht genauso. Danach fährt ein Programm wie immer.
  await s.tap('#zustand');
  await s.tap('#messwerte');
  assert.match(await s.textContent('#messfahrt pre'), /schräg/);
  await s.tap('#messfahrt-zu');
  await s.tap('#zustand');
  if (!await s.isVisible('#karte pre')) await s.locator('#karte details', { hasText: 'Protokoll' }).locator('summary').tap();
  await s.locator('#karte .text-kopieren').tap();
  await s.waitForFunction(() => /App-Stand/.test(KOPIERT) && !/Messfahrt,/.test(KOPIERT));
  await s.locator('#karte').evaluate((e) => e.close());
  await s.tap('#los');
  await s.meldung('^Fertig gefahren', 10000);
  assert.equal(await s.evaluate(() => R.ohneEnde), undefined);
  // Nach dem Neuladen kommt der Schritt, der schon da ist, nicht noch einmal.
  await s.reload();
  await s.waitForSelector('.blocklyDraggable');
  await s.tap('#verbinden');
  await s.meldung('^Verbunden');
  await starteMessfahrt();
  for (let n = 1; n <= 9; n++) { await schritt(n); await s.tap('#messfahrt-ueber'); }
  await schritt(10);
  await s.tap('#messfahrt-ueber');
  await schritt(12);
  await s.tap('#messfahrt-zu');
  await s.waitForFunction(() => !document.getElementById('messfahrt').open);
  await s.ende();
});

pruefe('Mitschnitt: Jede echte Fahrt liegt bereit, übersteht das Neuladen, und nachgespielt schickt die App dasselbe', async () => {
  const s = await app(), dabei = '#programme .mitschnitte';
  await mitBloecken(s, bisZurWand(20), { type: 'warte', fields: { SEKUNDEN: 1 } }, strecke('zurueck', 20));
  await s.tap('#oeffnen');
  assert.equal(await s.isVisible(dabei), false, 'Ohne Fahrt gibt es nichts zu sichern.');
  await s.locator('#programme').evaluate((e) => e.close());
  await s.tap('#verbinden');
  await s.meldung('^Verbunden');
  await s.evaluate(() => { R.cm = () => Math.max(3, 90 - R.weit()); });
  await s.tap('#los');
  await s.meldung('^Fertig gefahren');
  await s.tap('#los');
  await s.waitForFunction(() => R.weit() > 60, null, { timeout: 15000 }).catch(() => {});
  if (await s.isVisible('#stopp')) await s.tap('#stopp');
  await s.waitForTimeout(1800);
  await s.reload();
  await s.waitForSelector('.blocklyDraggable');
  await s.tap('#oeffnen');
  await s.waitForSelector(`${dabei}:not([hidden])`);
  await s.locator(`${dabei} summary`).tap();
  assert.equal(await s.textContent(`${dabei} .sichern`), '3 Mitschnitte sichern'); // verbinden und zwei Fahrten
  await s.bild('76-mitschnitte');
  await s.evaluate(() => { navigator.canShare = undefined; });
  const [geladen] = await Promise.all([s.waitForEvent('download'), s.locator(`${dabei} .sichern`).tap()]);
  assert.match(geladen.suggestedFilename(), /^mitschnitt-\d{4}-\d\d-\d\d-\d{4}\.txt$/);
  assert.equal(await s.textContent(`${dabei} .sichern`), 'Noch einmal sichern (3)');
  await s.bild('77-mitschnitte-gesichert');
  // Kommt keine Datei an, geht es mit Kopieren.
  await s.evaluate(() => Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (text) => { window.KOPIERT = text; } } }));
  await s.locator(`${dabei} .kopieren`).tap();
  await s.waitForFunction(() => window.KOPIERT?.startsWith('= {'));
  const text = await readFile(await geladen.path(), 'utf8');
  if (BILDER) await writeFile(`${BILDER}/mitschnitt.txt`, text);
  assert.equal(await s.evaluate(() => KOPIERT), text);
  assert.ok(!text.includes('Programm 1') && !text.includes('Quadrat'), 'Der Name des Programms geht niemanden etwas an.');
  const { stdout } = await promisify(execFile)(process.execPath, [new URL('abspielen.js', import.meta.url).pathname, await geladen.path()]).catch((e) => e);
  assert.equal(stdout.match(/gleich: \d+ Pakete/g)?.length, 2, stdout);
  // Mit Teilen-Menü wie auf dem iPad
  await s.evaluate(() => { navigator.canShare = () => true; navigator.share = async ({ files }) => { window.GETEILT = [files[0].name, files[0].type, files[0].size]; }; });
  await s.locator(`${dabei} .sichern`).tap();
  await s.waitForFunction(() => window.GETEILT);
  assert.match((await s.evaluate(() => GETEILT)).join(' '), /^mitschnitt-.*\.txt text\/plain \d{4,}$/);
  assert.match(await s.textContent(`${dabei} p`), /^Gesichert/);
  assert.equal(await s.isVisible(`${dabei} .kopieren`), false);
  await s.ende();
});

// Der Versuch steht offen auf der Karte unter „Verbunden“ und ist am Anfang aus.
async function mitVersuch(art, ...bloecke) {
  const s = await verbundenMit(art, ...bloecke), schalter = '.schalter:has(#versuch)';
  await s.tap('#zustand');
  assert.equal(await s.locator('.schalter input:checked').count(), 0, 'am Anfang aus');
  await s.tap(schalter);
  assert.equal(await s.isChecked('#versuch'), true);
  assert.ok((await s.locator(schalter).boundingBox()).height >= 44);
  if (art === 'gut') await s.bild('49-versuch');
  await s.keyboard.press('Escape');
  return s;
}

pruefe('Versuch in einem Zug bis zur Wand: Ein Stück ohne Halt, und blind fährt er trotzdem nie weiter als bisher', async () => {
  const immer = (drin) => ({ type: 'wiederhole', fields: { WIE: 'immer' }, inputs: { DRIN: { block: drin } } });
  // [Name, Wand, Störung, wie es ausgehen soll]
  const faelle = [
    ['sieht sie', 97, {}, ([a, ...rest], noch) => a === 77 && !rest.length && noch > 16 && noch < 24.5],
    ['wie am echten Roboter', 97, { mass: 0.965 }, ([a, ...rest], noch) => a === 77 && !rest.length && noch > 16 && noch < 24.5],
    ['weit weg', 170, { mass: 0.965 }, ([a, ...rest], noch) => a === 150 && rest.reduce((x, y) => x + y, 0) <= 6 && noch > 16 && noch < 27],
    ['erst spät zu sehen', 150, { sicht: 100 }, ([a, b], noch) => a === 60 && b > 60 && noch > 14 && noch < 24.5],
    // Ohne brauchbaren Abstand schätzt die App lieber zu kurz, umso mehr, je träger der Browser ist. Aufgeben darf er nicht.
    ['kein Echo', 170, { fehlt: (n, x) => x < 140 }, (alle, noch, text) => alle.length > 1 && noch > 8 && noch < 50 && /lange nichts Passendes/.test(text)],
    ['hängt', 170, { haengt: 140 }, (alle, noch, text) => alle.length > 1 && noch > 8 && noch < 50 && /lange nichts Passendes/.test(text)],
  ];
  const schlecht = [], sieh = async (s, name, gut) => {
    const [noch, druck] = await s.evaluate(() => [R.noch(), R.druck]), text = await protokoll(s);
    const alle = await s.evaluate(() => R.befehle.filter((c) => c.startsWith('mbot2.straight')).map((c) => Number(c.match(/-?\d+/g)[1])));
    const zeile = `${name}: fährt ${alle.join(' + ')}, steht ${noch.toFixed(1)} cm davor, schiebt ${Math.max(0, druck).toFixed(1)}`;
    if (process.env.ZEIG) console.log(zeile);
    if (druck > 0 || !gut(alle, noch, text)) schlecht.push(`${zeile}\n${text}`);
    await s.ende();
  };
  await Promise.all([
    ...faelle.map(async ([name, wand, stoerung, gut]) => {
      const s = await mitVersuch('gut', schnell, bisZurWand(20));
      await vorMauer(s, wand, stoerung);
      await s.tap('#los');
      await s.meldung('^Fertig gefahren', 20000);
      await sieh(s, name, gut);
    }),
    // In der Schleife rückt er danach nicht nach.
    (async () => {
      const s = await mitVersuch('gut', schnell, immer(bisZurWand(20)));
      await vorMauer(s, 97, { mass: 0.965 });
      await s.tap('#los');
      await s.waitForFunction(() => R.noch() < 25);
      await s.waitForTimeout(4000);
      await s.tap('#stopp');
      await s.meldung('^Angehalten');
      await sieh(s, 'für immer', ([a, ...rest]) => a === 77 && !rest.length);
    })(),
    // Unterwegs stellt jemand etwas hin.
    (async () => {
      const s = await mitVersuch('gut', schnell, bisZurWand(20));
      await vorMauer(s, 170);
      await s.tap('#los');
      await s.waitForFunction(() => R.weit() > 35);
      await vorMauer(s, 100);
      await s.meldung('^Fertig gefahren', 20000);
      await sieh(s, 'etwas im Weg', (alle, noch) => alle[0] === 150 && noch > 12 && noch < 24.5);
    })(),
    // Antwortet er beim Fahren nicht, hält die App ihn an, und es geht in Stücken weiter.
    (async () => {
      const s = await mitVersuch('taub', schnell, bisZurWand(20));
      await vorMauer(s, 170);
      await s.tap('#los');
      await s.meldung('^Fertig gefahren', 40000);
      await sieh(s, 'antwortet nicht', (alle, noch, text) => alle.slice(1).every((cm) => cm <= 60) && noch > 5 && /Flüssig klappt nicht/.test(text));
    })(),
    // Ohne den Schalter bleibt es bei 60 cm am Stück. Am echten Roboter rückte er danach noch 3 cm nach, das ist weg.
    (async () => {
      const s = await verbundenMit('gut', schnell, bisZurWand(20));
      await vorMauer(s, 97, { mass: 0.965 });
      await s.tap('#los');
      await s.meldung('^Fertig gefahren', 20000);
      await sieh(s, 'ausgeschaltet', ([a, b, ...rest], noch) => a === 60 && b >= 18 && b <= 20 && !rest.length && noch > 17 && noch < 23);
    })(),
  ]);
  assert.deepEqual(schlecht, []);
});

pruefe('Stopp beim Messen im Stand: Danach fährt und dreht er bei keinem Block mehr los', async () => {
  const immer = (drin) => ({ type: 'wiederhole', fields: { WIE: 'immer' }, inputs: { DRIN: { block: drin } } });
  const vor = { type: 'fahre', fields: { WOHIN: 'vor', CM: 40 } }, sanft = { type: 'tempo', fields: { TEMPO: 'abstand' } };
  // [Name, was der Sensor sagt, Blöcke]. Ohne Echo fragt die App dreimal nach, mit Pausen dazwischen.
  const faelle = [
    ['bis zur Wand', 300, schnell, bisZurWand(20)],
    ['mit Piepser', 300, an, schnell, bisZurWand(20)],
    ['in einem Zug', 150, schnell, bisZurWand(20)],
    ['für immer', 300, schnell, immer(bisZurWand(20))],
    ['Tempo nach Abstand', 300, sanft, vor],
    ['drehe bis frei', 20, bisFrei('rechts')],
    ['folge', 30, { type: 'folge' }],
  ];
  const schlecht = [], alle = faelle.flatMap((f) => [30, 130].map((ms) => [ms, ...f]));
  await Promise.all([0, 1, 2, 3, 4].map(async (k) => {
    for (const [ms, name, cm, ...bloecke] of alle.filter((_, i) => i % 5 === k)) {
      const s = await (name === 'in einem Zug' ? mitVersuch : verbundenMit)('gut', ...bloecke);
      // Stopp kommt so viel ms nach der ersten Messung.
      await s.evaluate(([ms, cm]) => {
        let nr = 0;
        R.cm = () => { if (!nr++) setTimeout(() => { document.getElementById('stopp').click(); R.gedrueckt = true; }, ms); return cm; };
      }, [ms, cm]);
      await s.tap('#los');
      await s.waitForFunction(() => R.gedrueckt);
      await s.meldung('^Angehalten', 6000);
      const wo = () => s.evaluate(() => [R.weit(), R.grad()]);
      await s.waitForTimeout(500);
      const [weit, grad] = await wo();
      await s.waitForTimeout(1200);
      const [weit2, grad2] = await wo();
      if (Math.abs(weit) > 12 || Math.abs(weit2 - weit) > 0.5 || Math.abs(grad2 - grad) > 1) schlecht.push(`${name}, Stopp nach ${ms} ms: ${weit.toFixed(1)}, dann ${weit2.toFixed(1)} cm, ${grad.toFixed(0)}, dann ${grad2.toFixed(0)} Grad`);
      await s.ende();
    }
  }));
  assert.deepEqual(schlecht, []);
});

pruefe('Fahre bis zur Wand mit kaputtem Sensor: Meldet er nichts, ist nach 2 Metern Schluss, hängt er, dort, wo die Wand am Anfang war', async () => {
  await Promise.all([[0], [150], [0, true], [150, true]].map(async ([cm, laut]) => {
    const s = await app();
    await mitBloecken(s, ...(laut ? [{ type: 'piepser', fields: { AN: 'an' } }] : []), bis('wand'));
    await s.tap('#verbinden');
    await s.meldung('^Verbunden');
    await s.evaluate(gefahren);
    await s.evaluate((x) => { R.cm = x; }, cm);
    await s.tap('#los');
    await s.meldung(cm ? '^Fertig gefahren' : '^Keine Wand gefunden', 30000);
    assert.equal(await s.evaluate(() => R.weg()), cm ? 140 : 200, `Sensor zeigt immer ${cm}`);
    await s.ende();
  }));
});

async function verbundenMit(art, ...bloecke) {
  const s = await app(art);
  await mitBloecken(s, ...bloecke);
  await s.tap('#verbinden');
  await s.meldung('^Verbunden');
  return s;
}
// Eine Firmware, die True sagt statt 1: Nur bei der benutzt die App, was sie dem Roboter beibringt.
const sagtTrue = (s) => s.evaluate(() => { R.sagtTrue = true; });
const protokoll = async (s) => { if (!await s.isVisible('#karte')) await s.tap('#zustand'); return s.locator('#karte pre').textContent(); };
const an = { type: 'piepser', fields: { AN: 'an' } };
const raeder = (s) => s.evaluate(() => R.befehle.filter((c) => c.startsWith('mbot2')));

pruefe('Zur Wand: Er fährt am Stück, misst und piept unterwegs, immer schneller', async () => {
  const s = await verbundenMit('gut', an, bis('wand'), { type: 'drehe', fields: { WOHIN: 'rechts', GRAD: 90 } });
  // Wie am echten Roboter fehlt ab und zu ein Wert, dann kommt 300: unterwegs und, wenn er im
  // Stand vor der Wand nachsieht, gleich zweimal. Darum fährt er nicht noch einmal los.
  await s.evaluate(() => {
    let n = 0, fehlt = 2;
    R.cm = () => (R.fahrt ? ++n % 7 === 0 : R.vorher > 50 && fehlt-- > 0) ? 300 : Math.max(3, Math.round(70 - R.weit()));
  });
  await s.tap('#los');
  await s.meldung('^Fertig gefahren');
  const r = await s.evaluate(() => ({ ...R, fahrt: 0, riegel: 0 }));
  assert.deepEqual(await raeder(s), ['mbot2.straight(60,50)', 'mbot2.turn(90,50)'], 'ein Stück mit festem Ende');
  assert.equal(r.befehle.filter((c) => c === 'cyberpi.audio.play_tone(880,0.6)').length, 1, 'an der Wand ein langer Ton');
  const wo = r.unterwegs.map(([, cm]) => cm);
  // Im Schnitt, denn wo gerade ein Wert fehlt, kommt der Piep eine Messung später.
  assert.ok(wo.length >= 6 && (wo[2] - wo[0]) / 2 > 1.4 * ((wo.at(-1) - wo.at(-5)) / 4), `piept schneller, je näher: ${wo}`);
  assert.equal(r.gedraengelt, undefined, 'beim Fahren kommt nichts Normales dazwischen');
  assert.match(await protokoll(s), /Flüssig 60 cm: \d+ Messungen in je \d+ ms, Abstand (6|7)\d .* 1\d( 300)*, \d+ Pieptöne/);
  await s.ende();
});

pruefe('Zur Wand: Etwas steht im Weg, der Sensor hängt, Stopp, und er sagt unterwegs nichts', async () => {
  // Nach 20 cm steht jemand vor ihm.
  let s = await verbundenMit('gut', bis('wand'));
  await s.evaluate(() => { R.cm = () => (R.weit() < 20 ? 100 : 9); });
  await s.tap('#los');
  await s.meldung('^Fertig gefahren');
  assert.ok(await s.evaluate(() => R.weit() < 32), 'er hält früher an');
  assert.match(await protokoll(s), /früher angehalten/);
  await s.keyboard.press('Escape');
  // Stopp mitten im Fahren
  await s.evaluate(() => { R.cm = 100; R.befehle = []; R.gestoppt = 0; R.gedraengelt = undefined; });
  await s.tap('#los');
  await s.waitForFunction(() => R.fahrt);
  await s.waitForTimeout(500);
  await s.tap('#stopp');
  await s.meldung('^Angehalten', 1000);
  await s.waitForFunction(() => R.gestoppt >= 1 && !R.fahrt);
  await s.waitForTimeout(300);
  assert.deepEqual(await s.evaluate(() => [R.befehle, R.gedraengelt]), [['mbot2.straight(60,50)'], undefined]);
  await s.ende();
  // Der Abstand hängt oder fehlt: Das feste Ende gilt trotzdem.
  await Promise.all([0, 150].map(async (cm) => {
    const s = await verbundenMit('gut', an, bis('wand'));
    await s.evaluate((x) => { R.cm = x; }, cm);
    await s.tap('#los');
    await s.meldung(cm ? '^Fertig gefahren' : '^Keine Wand gefunden', 30000);
    assert.equal(await s.evaluate(() => Math.round(R.weit())), cm ? 140 : 200);
    await s.ende();
  }));
  // Antwortet er beim Fahren nicht, fährt er ab da in Stücken und piept dazwischen, am Ziel lang.
  s = await verbundenMit('taub', an, bis('wand'));
  await s.evaluate(() => { R.cm = () => Math.round(95 - R.weit()); });
  await s.tap('#los');
  await s.meldung('^Fertig gefahren');
  assert.deepEqual(await raeder(s), ['mbot2.straight(60,50)', ...Array(2).fill('mbot2.straight(10,50)'), 'mbot2.straight(5,50)']);
  const toene = (await s.evaluate(() => R.befehle)).filter((c) => c.includes('play_tone'));
  assert.ok(toene.length >= 5 && toene.at(-1) === 'cyberpi.audio.play_tone(880,0.6)', toene.join());
  assert.match(await protokoll(s), /Flüssig klappt nicht/);
  await s.ende();
});

// Eine Hand, die sich bewegt: [Sekunden, cm vom Startpunkt des Roboters]. Der Sensor sagt wie der
// echte, was eben noch war, zittert, und ab und zu fehlt ein Wert. Danach ist die Hand weg.
// Ihre Uhr läuft ab der ersten Messung. Sonst ist sie schon außer Sicht, wenn ein langsamer
// Prüfrechner eine Sekunde zu spät losfährt. Und steht der mittendrin still, wartet die Hand mit.
const hand = (s, ...wege) => s.evaluate((w) => {
  let n = 0, uhr = null;
  const alt = [];
  R.hand = () => {
    const t = (uhr ?? 0) / 1000, i = w.findIndex(([bis]) => t < bis);
    if (i < 0) return null;
    if (!i) return w[0][1];
    const [von, a] = w[i - 1], [bis, b] = w[i];
    return a + ((b - a) * (t - von)) / (bis - von);
  };
  R.luecke = [];
  let zuletzt = performance.now(), stau = -1e9;
  setInterval(() => {
    // Steht der Prüfrechner selbst still, kommt das Tempo zu spät, und er hält zu Recht an.
    const jetzt = performance.now(), rollt = R.rollt && jetzt - R.rollt.los < R.rollt.ms;
    if (jetzt - zuletzt > 150) stau = jetzt;
    if (uhr !== null) uhr += Math.min(jetzt - zuletzt, 100);
    zuletzt = jetzt;
    const h = R.hand(), x = h === null ? null : h - R.weit();
    alt.push(x);
    if (x !== null) R.luecke.push([Math.round(x * 10) / 10, rollt || jetzt - stau < 1000 ? R.rollt?.tempo ?? 0 : 0]);
  }, 25);
  R.cm = () => { uhr ??= 0; const x = alt.at(-5); return ++n % 9 && x != null && x >= 5 ? Math.round(x * 10 + (n % 3) - 1) / 10 : 300; };
}, wege);

pruefe('Flüssig der Hand nach: Er fährt durch, je weiter weg, desto schneller, vor und zurück', async () => {
  const s = await verbundenMit('gut', an, { type: 'folge' }, { type: 'drehe', fields: { WOHIN: 'rechts', GRAD: 90 } });
  await hand(s, [1, 18], [4, 58], [5.5, 58], [7.5, 40], [9, 40]);
  await s.evaluate(() => { R.runde = 195; }); // So lange dauerte es am echten Roboter.
  await s.tap('#los');
  await s.waitForFunction(() => R.hand() > 30);
  await s.bild('50-folgt-fluessig');
  await s.meldung('^Fertig gefahren', 20000);
  const { luecke, tempi, unterwegs, befehle } = await s.evaluate(() => ({ ...R, fahrt: 0, rollt: 0, riegel: 0 }));
  assert.deepEqual(await raeder(s), ['mbot2.turn(90,50)'], 'keine einzelnen Stücke');
  const weiten = luecke.map(([x]) => x);
  assert.ok(Math.min(...weiten) > 6 && Math.max(...weiten) < 38, `Abstand ${Math.min(...weiten)} bis ${Math.max(...weiten)}, ${await protokoll(s)}`);
  await s.keyboard.press('Escape');
  // Solange die Hand weggeht, bleibt er kein einziges Mal stehen.
  const vor = luecke.map(([, tempo]) => tempo), los = vor.findIndex((v) => v > 12), halt = vor.findIndex((v, i) => i > los && v <= 0);
  const zeile = await protokoll(s);
  assert.ok(halt - los > 60, `am Stück nur ${halt - los} von ${vor.length} Proben: ${JSON.stringify(luecke.slice(Math.max(0, halt - 8), halt + 4))} ${zeile}`);
  assert.ok(Math.max(...tempi) >= 30 && Math.min(...tempi) <= -20 && Math.max(...tempi) <= 50, tempi.join());
  assert.ok(Math.abs(weiten.at(-1) - 15) < 4, `am Ende ${weiten.at(-1)} cm`);
  assert.ok(befehle.filter((c) => c.includes('play_tone')).length + unterwegs.length > 8, 'piept dabei');
  assert.match(zeile, /Flüssig der Hand nach: \d+ Messungen in je \d+ ms\. Abstand\/Tempo 1\d/);
  await s.ende();
});

pruefe('Flüssig der Hand nach: Ein falscher Wert kurz vor der Hand gibt kein Gas', async () => {
  const s = await verbundenMit('gut', { type: 'folge' });
  // So kam es am echten Roboter: Die Hand war schon fast da, dazwischen sagte der Sensor einmal 29.
  await s.evaluate(() => {
    const kam = [17.2, 17.1, 19.5, 20.8, 24.2, 27.1, 29.1, 31.3, 34.6, 37.5, 31.7, 22.3, 29, 7.5, 6.2, 8.6, 14.8, 15.2];
    R.cm = () => kam.shift() ?? 300;
  });
  await s.tap('#los');
  await s.meldung('^Fertig gefahren', 15000);
  const paare = (await protokoll(s)).match(/Abstand\/Tempo (.*)/)[1].split(' ').map((z) => z.split('/').map(Number));
  const tempo = (x) => paare[paare.findIndex(([y]) => y === x) + 1]?.[1]; // was er nach diesem Wert fuhr
  assert.ok(tempo(34.6) >= 45, `folgt weiter schnell: ${paare.join(' ')}`);
  assert.equal(tempo(22.3), 22, 'bremst sofort');
  assert.equal(tempo(29), 22, 'und wird durch einen einzelnen Wert nicht schneller');
  assert.ok(tempo(7.5) <= 0);
  await s.ende();
});

pruefe('Flüssig der Hand nach: Sensor hängt, Stopp, Verbindung weg, und er kann es nicht', async () => {
  const folgt = { type: 'folge' };
  let s = await verbundenMit('gut', folgt);
  // Los geht es erst, wenn die Hand nah ist. Danach gilt, was cm sagt.
  const folge = async (cm) => {
    await s.evaluate(() => { R.cm = 16; });
    await s.tap('#los');
    await s.meldung('^Der Roboter folgt deiner Hand');
    await s.evaluate(cm);
  };
  // Der Abstand bleibt stehen, obwohl er fährt: Schluss.
  await folge(() => { R.cm = 30; });
  await s.meldung('^Fertig gefahren', 15000);
  assert.ok(await s.evaluate(() => R.weit()) < 30, 'er fährt nicht endlos weiter');
  assert.match(await protokoll(s), /der Abstand hängt/);
  await s.keyboard.press('Escape');
  // Stopp
  await folge(() => { R.cm = () => 28 + Math.random(); });
  await s.waitForFunction(() => R.rollt?.tempo > 20);
  await s.tap('#stopp');
  await s.meldung('^Angehalten', 1000);
  const viele = await s.evaluate(() => [R.weit(), R.tempi.length]);
  await s.waitForTimeout(500);
  assert.deepEqual(await s.evaluate(() => [R.weit(), R.tempi.length]), viele, 'nach Stopp kommt nichts mehr');
  // Verbindung weg: Er rollt höchstens das kurze Stück zu Ende.
  await folge(() => { R.cm = () => 28 + Math.random(); });
  await s.waitForFunction(() => R.rollt?.tempo > 20);
  const da = await s.evaluate(() => { R.trenne(); return R.weit(); });
  await s.waitForTimeout(1200);
  const weit = await s.evaluate(() => R.weit()) - da;
  assert.ok(weit > 0 && weit <= 10.6, `rollt noch ${weit} cm`);
  await s.waitForTimeout(300);
  assert.equal(await s.evaluate(() => R.weit()) - da, weit, 'dann steht er');
  await s.ende();
  // Fahren die Motoren jedes Tempo erst zu Ende, ruckelt es vielleicht, aber er fährt niemanden an.
  s = await verbundenMit('sammelt', folgt);
  await hand(s, [1, 18], [4, 58], [8, 58]);
  await s.tap('#los');
  await s.meldung('^Fertig gefahren', 15000);
  const nah = Math.min(...await s.evaluate(() => R.luecke.map(([x]) => x)));
  assert.ok(nah > 3, `kommt bis auf ${nah} cm heran`);
  await s.ende();
  // Er antwortet unterwegs nicht oder kennt den Befehl nicht: wie bisher in Stücken
  for (const art of ['taub', 'dumm']) {
    s = await verbundenMit(art, folgt);
    await folge(() => { R.cm = () => (R.befehle.length ? 300 : 24 + Math.random() / 10); });
    await s.meldung('^Fertig gefahren', 15000);
    assert.deepEqual(await raeder(s), ['mbot2.straight(9,50)']);
    assert.match(await protokoll(s), art === 'dumm' ? /klappt nicht[^]*Motorbefehl für flüssig fehlt, Antwort: 0/ : /klappt nicht[^]*er antwortet nicht/);
    await s.ende();
  }
});

const nachAbstand = { type: 'tempo', fields: { TEMPO: 'abstand' } };
const strecke = (WOHIN, CM) => ({ type: 'fahre', fields: { WOHIN, CM } });

pruefe('Tempo nach Abstand: Vor der Wand immer langsamer, freie Strecke ganz, zurück nur, wenn etwas nah ist', async () => {
  const dreht = { type: 'drehe', fields: { WOHIN: 'rechts', GRAD: 90 } };
  let s = await verbundenMit('gut', nachAbstand, an, strecke('vor', 100), strecke('zurueck', 100), dreht);
  // Ab und zu fehlt ein Wert, weiter weg auch zweimal hintereinander. So lange fährt er mit dem letzten Tempo weiter.
  await s.evaluate(() => { let n = 0; R.cm = () => { const x = Math.round(700 - 10 * R.weit()) / 10; return ++n > 7 && n % 7 < (x > 35 ? 2 : 1) ? 300 : x; }; });
  await s.tap('#los');
  await s.meldung('^(Tempo nach Abstand|Fertig gefahren)', 20000);
  assert.match(await s.textContent('#meldung'), /Rückwärts/, await protokoll(s));
  const { tempi, weit } = await s.evaluate(() => ({ tempi: R.tempi, weit: R.weit() }));
  assert.ok(weit > 52 && weit < 58, `steht ${70 - weit} cm vor der Wand`);
  assert.deepEqual(await raeder(s), ['mbot2.turn(90,50)'], 'keine einzelnen Stücke');
  const vor = tempi.filter((v, i) => v !== tempi[i - 1]);
  assert.equal(vor[0], 50);
  assert.ok(vor.length > 3 && vor.every((v, i) => !i || v < vor[i - 1]), `wird immer langsamer: ${tempi}`);
  assert.ok(await s.evaluate(() => [...R.befehle, ...R.unterwegs.flat()].filter((c) => String(c).includes('play_tone')).length) > 3, 'piept dabei');
  assert.match(await protokoll(s), /Tempo nach Abstand, 100 cm: \d+ Messungen in je \d+ ms, etwa 5\d cm gefahren, steht davor\. Abstand\/Tempo \d/);
  await s.ende();
  // Nichts im Weg: Er fährt die Strecke, und rückwärts bleibt er stehen.
  s = await verbundenMit('gut', nachAbstand, strecke('zurueck', 40), strecke('vor', 50), { type: 'tempo', fields: { TEMPO: 'langsam' } }, strecke('vor', 15));
  await s.tap('#los');
  await s.waitForFunction(() => R.befehle.length, null, { timeout: 15000 });
  assert.deepEqual(await raeder(s), ['mbot2.straight(15,30)'], 'danach gilt wieder das feste Tempo');
  const frei = await s.evaluate(() => R.vorher);
  assert.ok(frei > 46 && frei < 54, `${frei} statt 50 cm`);
  await s.meldung('^Tempo nach Abstand: Rückwärts', 15000);
  // Etwas steht 5 cm vor ihm: Er weicht aus. Vorwärts bleibt er stehen.
  await mitBloecken(s, nachAbstand, strecke('vor', 30), strecke('zurueck', 60));
  await s.tap('#verbinden');
  await s.meldung('^Verbunden');
  await s.evaluate(() => { R.vorher = 0; R.rollt = R.fahrt = null; let n = 0; R.cm = () => (++n % 4 ? Math.round(70 - 10 * R.weit()) / 10 : 300); });
  await s.tap('#los');
  await s.meldung('^Tempo nach Abstand: 15 cm vor', 15000);
  const zurueck = await s.evaluate(() => R.weit());
  assert.ok(zurueck < -5 && zurueck > -14, `weicht ${zurueck} cm aus`);
  assert.ok(await s.evaluate(() => R.groesstes <= 20 && !R.falsch && !R.zuLang && !R.ohneEnde));
  await s.ende();
});

pruefe('Tempo nach Abstand: Vorwärts und rückwärts in einer Schleife folgen der Hand', async () => {
  const s = await verbundenMit('gut', nachAbstand, { type: 'wiederhole', fields: { WIE: 'immer' }, inputs: { DRIN: { block: { ...strecke('vor', 100), next: { block: strecke('zurueck', 100) } } } } });
  await hand(s, [1, 18], [4, 54], [6, 54], [8, 34], [30, 34]);
  await s.tap('#los');
  await s.waitForFunction(() => R.hand() < 34.1 && R.luecke.length > 400, null, { timeout: 25000 });
  await s.tap('#stopp');
  await s.meldung('^Angehalten', 1000);
  const { luecke, tempi } = await s.evaluate(() => ({ luecke: R.luecke.map(([x]) => x), tempi: R.tempi }));
  assert.ok(Math.min(...luecke) > 5 && Math.max(...luecke) < 40, `Abstand ${Math.min(...luecke)} bis ${Math.max(...luecke)} ${await protokoll(s)} ${luecke.filter((_, i) => i % 6 === 0).join(' ')}`);
  assert.ok(Math.max(...tempi) >= 25 && Math.min(...tempi) <= -15, tempi.join());
  assert.ok(Math.abs(luecke.at(-1) - 15) < 4, `am Ende ${luecke.at(-1)} cm`);
  assert.deepEqual(await raeder(s), []);
  const viele = await s.evaluate(() => [R.weit(), R.tempi.length]);
  await s.waitForTimeout(700);
  assert.deepEqual(await s.evaluate(() => [R.weit(), R.tempi.length]), viele, 'nach Stopp kommt nichts mehr');
  await s.ende();
});

pruefe('Tempo nach Abstand: Bis zur Wand bremst er sanft, hängt der Sensor, ist Schluss, ohne Verbindung steht er', async () => {
  const wand = { ...bis('wand'), fields: { ZIEL: 'wand', ABSTAND: 25 } };
  await Promise.all([async () => {
    const s = await verbundenMit('gut', an, nachAbstand, wand);
    await s.evaluate(() => { R.cm = () => Math.round(900 - 10 * R.weit()) / 10; });
    await s.tap('#los');
    await s.meldung('^Fertig gefahren', 20000);
    const x = await s.evaluate(() => 90 - R.weit());
    assert.ok(x > 24 && x < 28, `hält ${x} cm davor`);
    assert.deepEqual(await raeder(s), []);
    assert.ok(await s.evaluate(() => R.befehle.includes('cyberpi.audio.play_tone(880,0.6)')), 'am Ziel lang');
    await s.ende();
  }, async () => {
    const s = await verbundenMit('gut', nachAbstand, wand);
    await s.evaluate(() => { R.cm = 120; });
    await s.tap('#los');
    await s.meldung('^Keine Wand gefunden', 20000);
    assert.ok(await s.evaluate(() => R.weit()) < 30, 'fährt nicht endlos weiter');
    assert.match(await protokoll(s), /der Abstand hängt/);
    await s.ende();
  }, async () => {
    const s = await verbundenMit('gut', nachAbstand, strecke('vor', 100));
    await s.tap('#los');
    await s.waitForFunction(() => R.rollt?.tempo === 50 && R.weit() > 5);
    const da = await s.evaluate(() => { R.trenne(); return R.weit(); });
    await s.waitForTimeout(1300);
    const weit = await s.evaluate(() => R.weit()) - da;
    assert.ok(weit > 0 && weit <= 10.6, `rollt noch ${weit} cm`);
    await s.waitForTimeout(300);
    assert.equal(await s.evaluate(() => R.weit()) - da, weit, 'dann steht er');
    await s.ende();
  }].map((tue) => tue()));
});

pruefe('Tempo nach Abstand: Kann er das nicht, misst er im Stand und fährt ein Stück', async () => {
  await Promise.all([['dumm', /Motorbefehl für flüssig fehlt/], ['taub', /er antwortet nicht/]].map(async ([art, satz]) => {
    const s = await verbundenMit(art, nachAbstand, strecke('vor', 60), strecke('zurueck', 60));
    await s.evaluate(() => { R.cm = () => Math.round(40 - R.weit()); });
    await s.tap('#los');
    // Antwortet er unterwegs nicht, merkt die App das erst nach dem zweiten Mal. Dann ist er nah und fährt zurück.
    await s.meldung(art === 'taub' ? '^(Fertig gefahren|Tempo nach Abstand)' : '^Tempo nach Abstand: Rückwärts', 20000);
    const x = await s.evaluate(() => 40 - R.weit());
    assert.ok(x > 12 && x < 19, `steht ${x} cm davor`);
    // Bei „taub“ ist er bis dahin schon gerollt. Die App rechnet das mit, oft fehlt dann kein Stück mehr.
    const stuecke = await raeder(s);
    assert.ok(stuecke.length === 1 || art === 'taub' && !stuecke.length, stuecke.join());
    assert.match(await protokoll(s), satz);
    await s.ende();
  }));
});

pruefe('Tempo nach Abstand auf dem Übungsplatz: Vor der Mauer wird er langsamer, der Block hat vier Tempos', async () => {
  const s = await app('keins');
  await mitBloecken(s, nachAbstand, strecke('vor', 100), strecke('zurueck', 20));
  await s.locator(`${HAUPT}.tempo > .blocklyDropdownField`).tap();
  await s.waitForTimeout(300);
  assert.deepEqual(await s.locator('.blocklyDropDownDiv .blocklyMenuItem').allTextContents(), ['langsam', 'normal', 'schnell', 'nach Abstand']);
  await s.bild('60-tempo-nach-abstand');
  await s.locator('.blocklyDropDownDiv .blocklyMenuItem', { hasText: 'nach Abstand' }).tap();
  await s.waitForTimeout(300);
  await s.tap('#probefahrt');
  await s.waitForTimeout(2200);
  await s.bild('61-tempo-probefahrt');
  await s.meldung('^Tempo nach Abstand: Rückwärts fährt er nur', 15000);
  await s.bild('62-tempo-fertig');
  await s.ende();
});

pruefe('Schneller reagieren: Nach Stopp fährt er gleich wieder los, sonst erst nach der Fahrzeit', async () => {
  for (const art of ['dumm', 'gut']) {
    const s = await verbundenMit(art, { type: 'fahre', fields: { WOHIN: 'vor', CM: 60 } });
    await s.evaluate(() => { R.dauer = 3900; });
    await s.tap('#los');
    await s.waitForFunction(() => R.fahrt);
    await s.waitForTimeout(600);
    await s.tap('#stopp');
    await s.meldung('^Angehalten', 1000);
    await s.waitForFunction(() => R.gestoppt);
    const weit = await s.evaluate(() => R.weit());
    await s.evaluate(() => { R.erste = R.fahrt && R.fahrt.los + R.fahrt.dauer; }); // So lange schläft er noch.
    await s.waitForTimeout(300);
    assert.ok(weit > 3 && weit < 30 && await s.evaluate(() => R.weit()) === weit, `Er steht, ${art}`);
    // Die Seite misst selbst, wie lange es bis zur nächsten Fahrt dauert.
    await s.evaluate(() => {
      const viele = R.befehle.length;
      document.getElementById('los').addEventListener('click', () => {
        const los = performance.now(), uhr = setInterval(() => { if (R.befehle.length > viele) { clearInterval(uhr); R.wieder = [performance.now() - los, performance.now() - R.erste]; } }, 10);
      }, { once: true });
    });
    await s.tap('#los');
    const [wieder, danach] = await (await s.waitForFunction(() => R.wieder)).jsonValue();
    // Steht der Prüfrechner still, drückt der Test später. Darum zählt beim ersten nur, ob die alte Fahrzeit um war.
    if (art === 'dumm') assert.ok(wieder > 200 && danach > -20 && danach < 3000, `nach ${Math.round(wieder)} ms, ${Math.round(danach)} ms nach der alten Fahrzeit`);
    else assert.ok(wieder < 1500, `nach ${Math.round(wieder)} ms`);
    await s.meldung('^Fertig gefahren');
    if (art === 'gut') {
      assert.deepEqual(await s.evaluate(() => [R.befehle, R.direkt]), [Array(2).fill('mbot2.straight(60,50)'), 2]);
      assert.ok(Math.abs(await s.evaluate(() => R.weit()) - weit - 60) < 0.1, 'und gleich weit');
    }
    await s.ende();
  }
});

const dreht = { type: 'drehe', fields: { WOHIN: 'rechts', GRAD: 90 } }, vor10 = { type: 'fahre', fields: { WOHIN: 'vor', CM: 10 } };

pruefe('Schneller reagieren: Vor der Wand geht es gleich weiter, ohne Verbindung hält er von selbst', async () => {
  const s = await verbundenMit('gut', an, bis('wand'), dreht, vor10);
  // Nach 20 cm steht jemand vor ihm. 60 cm dauern sonst 3,9 Sekunden.
  await s.evaluate(() => {
    R.cm = () => (R.weit() < 20 ? 100 : 9);
    const uhr = setInterval(() => {
      if (R.gestoppt) R.halt ??= performance.now();
      if (R.befehle.at(-1)?.includes('turn')) { clearInterval(uhr); R.wieder = performance.now() - R.halt; }
    }, 10);
  });
  await s.tap('#los');
  await s.meldung('^Fertig gefahren');
  assert.deepEqual([await raeder(s), await s.evaluate(() => R.direkt)], [['mbot2.straight(60,50)', 'mbot2.turn(90,50)', 'mbot2.straight(10,50)'], 3]);
  assert.ok(await s.evaluate(() => R.wieder) < 1500, `dreht nach ${await s.evaluate(() => R.wieder)} ms`);
  assert.match(await protokoll(s), /früher angehalten[^]*Fahrten gehen gleich an die Motoren/);
  await s.keyboard.press('Escape');
  // Verbindung weg: Die Fahrt endet trotzdem von selbst.
  await s.evaluate(() => { R.cm = 300; R.anfang = R.weit(); });
  await s.tap('#los');
  await s.waitForFunction(() => R.weit() > R.anfang + 5);
  await s.evaluate(() => { R.trenne(); });
  await s.waitForFunction(() => !R.fahrt, null, { timeout: 5000 });
  assert.ok(await s.evaluate(() => R.weit() - R.anfang) < 60.1);
  await s.ende();
});

pruefe('Schneller reagieren: Kann er es nicht, fährt er mit straight und turn', async () => {
  // Der Motorbefehl fehlt, er lehnt ihn ab, oder das Drehen ist geeicht
  for (const [art, soll] of [
    ['dumm', undefined], ['lehntab', undefined], ['geeicht', 1],
  ]) {
    const s = await verbundenMit(art, dreht, vor10);
    await s.tap('#los');
    await s.meldung('^Fertig gefahren');
    assert.deepEqual([await raeder(s), await s.evaluate(() => R.direkt)], [['mbot2.turn(90,50)', 'mbot2.straight(10,50)'], soll], art);
    assert.match(await protokoll(s), { dumm: /Der Motorbefehl fehlt/, lehntab: /Motoren klappt nicht. Ab jetzt[^]*TypeError/, geeicht: /das Drehen nicht/ }[art]);
    await s.ende();
  }
});

// Papier auf dem Boden: [Farbe, von, bis] in cm. Der Sensor sagt, was vor gut einer Zehntelsekunde
// unter ihm lag. Am Rand jedes Papiers sieht er einmal, was gar nicht da ist: genau die gesuchte Farbe.
const papier = (s, ...lagen) => s.evaluate((lagen) => {
  const alt = [], rand = new Set();
  setInterval(() => { alt.push(R.weit()); }, 25);
  R.unten = (code) => {
    const wo = alt.at(-5) ?? 0;
    const falsch = R.rollt && lagen.find(([farbe, von]) => !code.includes(farbe) && wo >= von && !rand.has(von));
    if (falsch) { rand.add(falsch[1]); return 3; }
    const da = lagen.find(([, von, bis]) => wo >= von && wo < bis);
    return da && code.includes(`"${da[0]}"`) ? 4 : 0;
  };
}, lagen);

pruefe('Flüssig bis zur Farbe: Er fährt durch und hält auf dem Papier, nicht auf dem falschen', async () => {
  const s = await verbundenMit('gut', bis('rot'), dreht);
  await s.evaluate(() => { R.runde = 150; });
  await papier(s, ['blue', 20, 32], ['red', 50, 65]);
  await s.tap('#los');
  await s.meldung('^Fertig gefahren', 15000);
  assert.deepEqual(await raeder(s), ['mbot2.turn(90,50)'], 'keine einzelnen Stücke');
  const { weit, tempi } = await s.evaluate(() => ({ weit: R.weit(), tempi: R.tempi }));
  assert.ok(weit > 50 && weit < 60, `hält bei ${weit} cm`);
  assert.ok(tempi.every((v) => v === 50), tempi.join());
  assert.match(await protokoll(s), /Flüssig bis Rot: \d+ Messungen in je \d+ ms, Tempo 50, 5\d cm in [\d.]+ s, kurzer Befehl, steht darauf, 1-mal umsonst angehalten\. Sensoren mit der Farbe 0 [^]*3 \(0\) [^]*4 \(4\)[^]*kurzen Namen für die Farbe sitzen/);
  await s.keyboard.press('Escape');
  // Steht er schon auf Rot, sucht er das nächste. Mit Piepser fährt er langsam und misst auch vorne.
  await s.ende();
  const t = await verbundenMit('gut', an, bis('rot'));
  await papier(t, ['red', -5, 6], ['red', 20, 40]);
  await t.evaluate(() => { R.cm = () => 60 - R.weit(); });
  await t.tap('#los');
  await t.meldung('^Fertig gefahren', 15000);
  const r = await t.evaluate(() => ({ weit: R.weit(), tempi: R.tempi, toene: R.befehle.filter((c) => c.includes('play_tone')).length }));
  assert.ok(r.weit > 20 && r.weit < 28, `hält bei ${r.weit} cm`);
  assert.ok(r.tempi.every((v) => v === 30) && r.toene > 2, `${r.tempi.join()}, ${r.toene} Töne`);
  await t.ende();
});

pruefe('Flüssig bis zur Farbe: Kommt nichts, hält er nach 2 Metern, bei Stopp und ohne Verbindung sofort', async () => {
  const s = await verbundenMit('gut', bis('farbe'));
  // Der Sensor sagt immer dasselbe, weil nichts da liegt oder weil er hängt.
  await s.evaluate(() => { R.unten = () => 0; });
  await s.tap('#los');
  await s.waitForFunction(() => R.rollt?.tempo > 20 && R.weit() > 5);
  await s.tap('#stopp');
  await s.meldung('^Angehalten', 1000);
  const viele = await s.evaluate(() => [R.weit(), R.tempi.length]);
  await s.waitForTimeout(500);
  assert.deepEqual(await s.evaluate(() => [R.weit(), R.tempi.length]), viele, 'nach Stopp kommt nichts mehr');
  await s.tap('#los');
  await s.waitForFunction(() => /^Keine Farbe gefunden/.test(document.getElementById('meldung').textContent), null, { timeout: 30000 });
  await s.waitForFunction(() => !document.body.matches('.unterwegs'));
  const weit = await s.evaluate(() => R.weit()) - viele[0];
  assert.ok(weit > 170 && weit < 215, `fährt ${weit} cm`);
  // Verbindung weg: Er rollt höchstens das kurze Stück zu Ende.
  await s.evaluate(() => { R.start = R.weit(); });
  await s.tap('#los');
  await s.waitForFunction(() => R.weit() > R.start + 5);
  const da = await s.evaluate(() => { R.trenne(); return R.weit(); });
  await s.waitForTimeout(1500);
  const rest = await s.evaluate(() => R.weit()) - da;
  assert.ok(rest >= 0 && rest <= 10.2, `rollt noch ${rest} cm`);
  await s.ende();
});

pruefe('Flüssig bis zur Farbe: Ohne kurzen Namen langsam, sonst in Stücken, die Linie immer in Stücken', async () => {
  let s = await verbundenMit('namenlos', bis('rot'));
  await papier(s, ['red', 15, 30]);
  await s.tap('#los');
  await s.meldung('^Fertig gefahren', 15000);
  assert.deepEqual(await s.evaluate(() => [...new Set(R.tempi)]), [30]);
  const weit = await s.evaluate(() => R.weit());
  assert.ok(weit > 15 && weit < 22, `hält bei ${weit} cm`);
  assert.match(await protokoll(s), /langer Befehl, steht darauf[^]*kurzen Namen für die Farbe klappen nicht/);
  await s.ende();
  for (const [art, ziel] of [['taub', 'rot'], ['dumm', 'rot'], ['gut', 'linie']]) {
    s = await verbundenMit(art, bis(ziel));
    await s.evaluate(() => { R.unten = () => (R.befehle.length >= 2 ? 4 : 0); });
    await s.tap('#los');
    await s.meldung('^Fertig gefahren', 15000);
    assert.deepEqual(await raeder(s), Array(2).fill('mbot2.straight(2,50)'), art);
    if (ziel === 'rot') assert.match(await protokoll(s), art === 'dumm' ? /bis zur Farbe klappt nicht[^]*Motorbefehl für flüssig fehlt/ : /bis zur Farbe klappt nicht[^]*er antwortet nicht/);
    else assert.deepEqual(await s.evaluate(() => R.tempi), []);
    await s.ende();
  }
});

// Was vorne im Weg ist, je nach Richtung. Der Sensor sagt, was vor gut einer Zehntelsekunde da war,
// und nie zweimal genau dasselbe.
const ringsum = (s, abstand) => s.evaluate((abstand) => {
  const alt = [], wie = eval(abstand);
  setInterval(() => { alt.push(R.grad()); }, 25);
  R.cm = () => { const x = wie(alt.at(-5) ?? 0); return x < 300 ? x + Math.random() : 300; };
}, `(${abstand})`);
const bisFrei = (WOHIN) => ({ type: 'drehe_bis', fields: { WOHIN } });

pruefe('Flüssig drehen: In einem Zug an der Wand vorbei, nicht in die enge Lücke, nach links und rechts', async () => {
  const s = await verbundenMit('gut', bisFrei('rechts'), vor10);
  await s.evaluate(() => { R.runde = 190; });
  // Durch die Lücke von 25 Grad passt er nicht. Hinter 170 Grad ist Platz, dort fehlt einmal der Wert.
  await ringsum(s, (g) => (g > 80 && g < 105 || g > 170 ? 300 : 15));
  await s.tap('#los');
  await s.meldung('^Fertig gefahren', 15000);
  assert.deepEqual(await raeder(s), ['mbot2.straight(10,50)'], 'keine einzelnen Schritte');
  const { grad, drehungen, weit } = await s.evaluate(() => ({ grad: R.grad(), drehungen: [...new Set(R.drehungen)], weit: R.weit() }));
  assert.ok(grad > 200 && grad < 250, `steht bei ${grad} Grad`);
  assert.deepEqual([drehungen, Math.round(weit)], [[20], 10]);
  assert.match(await protokoll(s), /Flüssig drehen: \d+ Messungen in je \d+ ms, etwa 2\d\d Grad in [\d.]+ s, vorne ist frei\. Abstand 15[^]* 300 300 300[^]*\(300\)/);
  await s.ende();
  // Nach links. Und ist gleich Platz, bleibt er stehen, auch wenn der Sensor dabei einmal nichts sagt.
  const t = await verbundenMit('gut', bisFrei('links'), bisFrei('links'));
  await ringsum(t, (g) => (Math.abs(g) < 45 ? 12 : 90));
  await t.tap('#los');
  await t.meldung('^Fertig gefahren', 15000);
  const links = await t.evaluate(() => ({ grad: R.grad(), drehungen: [...new Set(R.drehungen)] }));
  assert.ok(links.grad < -80 && links.grad > -125, `steht bei ${links.grad} Grad`);
  assert.deepEqual([links.drehungen, await raeder(t)], [[-20], []]);
  assert.match(await protokoll(t), /Es war schon frei, 9\d/);
  await t.ende();
});

pruefe('Flüssig drehen: Ist nirgends Platz, hört er nach einer Runde auf, bei Stopp und ohne Verbindung sofort', async () => {
  const s = await verbundenMit('gut', bisFrei('rechts'));
  await ringsum(s, () => 20);
  await s.tap('#los');
  await s.waitForFunction(() => R.grad() > 40);
  await s.tap('#stopp');
  await s.meldung('^Angehalten', 1000);
  const viele = await s.evaluate(() => [R.grad(), R.drehungen.length]);
  await s.waitForTimeout(500);
  assert.deepEqual(await s.evaluate(() => [R.grad(), R.drehungen.length]), viele, 'nach Stopp kommt nichts mehr');
  await s.tap('#los');
  await s.waitForFunction(() => /nirgends genug Platz/.test(document.getElementById('meldung').textContent), null, { timeout: 20000 });
  await s.waitForFunction(() => !document.body.matches('.unterwegs'));
  const grad = await s.evaluate(() => R.grad()) - viele[0];
  assert.ok(grad > 360 && grad < 430, `dreht sich ${grad} Grad`);
  assert.deepEqual(await raeder(s), []);
  // Verbindung weg: Er dreht höchstens das kurze Stück zu Ende.
  await s.evaluate(() => { R.start = R.grad(); });
  await s.tap('#los');
  await s.waitForFunction(() => R.grad() > R.start + 20);
  const da = await s.evaluate(() => { R.trenne(); return R.grad(); });
  await s.waitForTimeout(1500);
  const rest = await s.evaluate(() => R.grad()) - da;
  assert.ok(rest >= 0 && rest <= 41, `dreht noch ${rest} Grad`);
  await s.ende();
});

pruefe('Flüssig drehen: Klappt es nicht oder hängt der Sensor, dreht er wie bisher in Schritten', async () => {
  for (const [art, grund] of [['dumm', /Motorbefehl für flüssig fehlt/], ['taub', /er antwortet nicht/], ['gut', /der Abstand hängt/]]) {
    const s = await verbundenMit(art, bisFrei('rechts'));
    // Bei „gut“ hängt der Sensor: genau derselbe Wert, solange er flüssig dreht. Nach zwei Schritten ist vorne Platz.
    await s.evaluate((haengt) => { R.cm = () => (R.befehle.length < 2 ? 15 + (haengt ? 0 : Math.random()) : 60); }, art === 'gut');
    await s.tap('#los');
    await s.meldung('^Fertig gefahren', 15000);
    assert.deepEqual(await raeder(s), Array(3).fill('mbot2.turn(30,30)'), art);
    const text = await protokoll(s);
    assert.match(text, /Flüssig drehen klappt nicht\. Ab jetzt wieder in Schritten/);
    assert.match(text, grund);
    await s.ende();
  }
});

pruefe('Fahre bis: zur Wand am Stück, zur Linie in kleinen Schritten', async () => {
  for (const art of ['stur', 'gut']) {
    const s = await app(art);
    await mitBloecken(s, bis('wand'), bis('linie'));
    await s.tap('#verbinden');
    await s.meldung('^Verbunden');
    // Die Wand steht 27 cm weit weg. Unter ihm liegt am Anfang eine Linie, die nächste nach 6 cm.
    await s.evaluate(() => {
      const weg = (von) => R.befehle.slice(von).reduce((n, c) => n + Number(/straight\((\d+)/.exec(c)?.[1] ?? 0), 0);
      R.cm = () => 27 - weg(0);
      R.unten = (code) => { R.ab ??= R.befehle.length; const w = weg(R.ab); return code.includes('"black"') && (w < 2 || w >= 6) ? 4 : 1; };
    });
    await s.tap('#los');
    await s.meldung('^Fertig gefahren');
    assert.deepEqual(await s.evaluate(() => R.befehle), ['mbot2.straight(17,50)', ...Array(3).fill('mbot2.straight(2,50)')]);
    await s.ende();
  }
});

const radar = (vorne = '') => {
  const mit = (felder) => (vorne ? {} : felder);
  return [
    { type: `${vorne}augen`, fields: { AUGEN: 'schwindlig' } }, { type: `${vorne}piepser`, fields: { AN: 'an' } },
    { type: `${vorne}fahre_bis`, fields: { ZIEL: 'wand', ...mit({ ABSTAND: 10 }) } },
    { type: `${vorne}drehe_bis`, fields: { WOHIN: 'rechts' } }, { type: `${vorne}folge` },
  ];
};

for (const [name, groesse, vorne] of [['quer', { width: 1180, height: 745 }, ''], ['hochkant', { width: 820, height: 1180 }, 'bild_'], ['handy', { width: 390, height: 844 }, 'bild_']]) {
  pruefe(`Augen, Piepser, drehen, bis frei ist, und folgen auf dem Übungsplatz, ${name}`, async () => {
    const s = await app('keins', groesse);
    if (vorne) await neu(s, 'bilder');
    await mitBloecken(s, ...radar(vorne));
    await s.evaluate(() => { // Was das Tablett spielt
      window.toene = [];
      const { stop } = AudioScheduledSourceNode.prototype;
      AudioScheduledSourceNode.prototype.stop = function (ende) { toene.push(Math.round((ende - this.context.currentTime) * 100) / 100); return stop.call(this, ende); };
    });
    await s.tap('#probefahrt');
    const dran = (typ) => s.waitForFunction((t) => document.querySelector(`.laeuft.${t}`), `${vorne}${typ}`);
    const zahl = {};
    for (const typ of ['augen', 'piepser', 'fahre_bis', 'drehe_bis', 'folge']) {
      await dran(typ);
      zahl[typ] = await s.evaluate(() => toene.length);
      await s.waitForTimeout(['augen', 'piepser'].includes(typ) ? 300 : 1000);
      await s.bild(`44-${name}-${typ}`);
    }
    assert.ok(!await s.isVisible('#warten'), 'auf dem Übungsplatz kommt die Hand von selbst');
    await s.meldung('^Fertig');
    const toene = await s.evaluate(() => window.toene);
    assert.deepEqual([zahl.augen, toene.filter((t) => t > 0.5)], [0, [0.6]], 'an der Wand ein langer Ton');
    const { fahre_bis: fahrt, drehe_bis: dreht, folge } = zahl; // Der erste Piep kann schon mitgezählt sein.
    assert.ok(fahrt >= 1 && dreht > fahrt + 2 && folge <= dreht + 1 && toene.length > folge + 3, JSON.stringify([zahl, toene.length]));
    await s.ende();
  });
}

pruefe('Piepser, drehen, bis frei ist, und folgen am Roboter: Er wartet auf die Hand, Stopp beendet es', async () => {
  const s = await app();
  await mitBloecken(s, ...radar(), { type: 'drehe_bis', fields: { WOHIN: 'links' } });
  await s.tap('#verbinden');
  await s.meldung('^Verbunden');
  await s.evaluate(gefahren);
  // Die Wand ist 25 cm weg, nach 60 Grad ist vorne Platz.
  await s.evaluate(() => { R.cm = () => (R.grad() < 60 ? 25 - R.weg() + Math.random() / 5 : 60); });
  await s.tap('#los');
  await wartet(s, 'Hand');
  await s.waitForFunction(() => document.getElementById('pegel').value > 0.4);
  const vorher = await s.evaluate(() => R.befehle);
  assert.deepEqual(vorher.filter((c) => !c.includes('play_tone')), ['cyberpi.ultrasonic2.play("dizzy")', 'mbot2.straight(15,50)']);
  const grad = await s.evaluate(() => R.grad());
  assert.ok(grad > 95 && grad < 140, `dreht sich ${grad} Grad`);
  assert.equal(vorher[1], 'cyberpi.audio.play_tone(880,0.05)', 'beim Einschalten ein Piep');
  assert.equal(vorher.filter((c) => c === 'cyberpi.audio.play_tone(880,0.6)').length, 1, 'an der Wand ein langer');
  await s.waitForTimeout(300);
  assert.equal(await s.evaluate(() => R.befehle.length), vorher.length, 'ohne Hand fährt er nicht');
  await s.evaluate(() => { R.nah = () => 12 + Math.random() / 5; R.cm = R.nah; });
  await s.meldung('^Der Roboter folgt deiner Hand');
  assert.ok(!await s.isVisible('#warten'));
  await s.waitForFunction(() => R.rollt?.tempo < 0);
  await s.bild('45-echt-folgen');
  // Die Hand geht weg, und links ist überall etwas im Weg.
  await s.evaluate(() => { R.cm = () => (document.querySelector('.laeuft.drehe_bis') ? 20 + Math.random() : 300); });
  await s.waitForFunction(() => /nirgends genug Platz/.test(document.getElementById('meldung').textContent), null, { timeout: 15000 });
  const rund = grad - await s.evaluate(() => R.grad());
  assert.ok(rund > 360 && rund < 430, `einmal rundherum: ${rund} Grad`);
  // Stopp mitten im Drehen und mitten im Folgen. Ist die Hand schon da, geht es sofort los.
  for (const i of [3, 4]) {
    await mitBloecken(s, ...radar().slice(i));
    await s.tap('#verbinden');
    await s.meldung('^Verbunden');
    await s.evaluate(() => { R.nah = () => 12 + Math.random() / 5; R.cm = R.nah; });
    await s.tap('#los');
    await s.waitForFunction((dreht) => (dreht ? R.drehungen.length > 2 : R.rollt?.tempo < 0), i === 3);
    await s.tap('#stopp');
    await s.meldung('^Angehalten', 1000);
    await s.waitForFunction(() => R.gestoppt >= 2);
    const viele = await s.evaluate(() => R.befehle.length + R.tempi.length + R.drehungen.length);
    await s.waitForTimeout(500);
    assert.equal(await s.evaluate(() => R.befehle.length + R.tempi.length + R.drehungen.length), viele, 'nach Stopp kommt nichts mehr');
  }
  assert.ok(await s.evaluate(() => R.groesstes <= 20 && !R.falsch && !R.zuLang));
  await s.ende();
});

pruefe('Ein altes Programm mit Blöcken, die es nicht mehr gibt, öffnet sich mit den neuen', async () => {
  const s = await app('keins');
  const dreht = { type: 'drehe_bis', fields: { WOHIN: 'links', FREI: 70 } };
  await mitBloecken(s, { type: 'parke', id: 'alt', fields: { ABSTAND: 25 } }, { type: 'warte_bis', fields: { ZEICHEN: 'hand' } }, { type: 'warte', fields: { SEKUNDEN: 3 } }, { type: 'immer', inputs: { DRIN: { block: dreht } } });
  assert.deepEqual(await s.evaluate(() => Blockly.getMainWorkspace().getTopBlocks()[0].getDescendants(true).map((b) => [b.type, ...['AN', 'ZIEL', 'ABSTAND', 'WOHIN', 'FREI', 'WIE'].map((f) => b.getFieldValue(f)).filter(Boolean)].join(' '))),
    ['start', 'piepser an', 'fahre_bis wand 25', 'piepser aus', 'warte hand', 'warte sekunden', 'wiederhole immer', 'drehe_bis links']);
  await s.bild('46-aus-parken');
  await s.ende();
});

pruefe('Hochladen mit Piepser, drehen, bis frei ist, folgen und Augen', async () => {
  const s = await app();
  await neu(s, 'bilder');
  await mitBloecken(s, ...radar('bild_'));
  assert.match(await hochgeladen(s), /import mbuild\n[\s\S]*    mbuild\.ultrasonic2\.play\("dizzy"\)\n    piepser = True\n    piepse\(0\)\n    fahre_bis\("wall", tempo, 10, piept=piepser\)\n    drehe_bis\(1\)\n    folge\(piept=piepser\)\n    mbot2\.EM_stop/);
  await s.ende();
});

pruefe('Drehen, bis frei ist, und folgen ohne den Motorbefehl für flüssig: in Schritten zur Lücke, dann vor und zurück mit der Hand', async () => {
  const s = await app('dumm');
  await mitBloecken(s, ...radar().slice(3));
  await s.tap('#verbinden');
  await s.meldung('^Verbunden');
  // Vorne ist nach 60 Grad Platz. Dann kommt die Hand auf 19 cm, dann auf 10 und verschwindet.
  await s.evaluate(() => {
    const dreht = () => R.befehle.filter((c) => c.startsWith('mbot2.turn')).length;
    const faehrt = () => R.befehle.filter((c) => c.startsWith('mbot2.straight')).length;
    let mal = 0;
    R.cm = () => (dreht() < 2 ? 15 : mal++ < 2 && dreht() < 4 && !faehrt() ? 300 : [19, 10, 300][faehrt()] ?? 300);
  });
  await s.tap('#los');
  await s.meldung('^Fertig gefahren');
  assert.deepEqual((await s.evaluate(() => R.befehle)).filter((c) => c.startsWith('mbot2')), [...Array(3).fill('mbot2.turn(30,30)'), 'mbot2.straight(4,50)', 'mbot2.straight(-5,50)']);
  await s.ende();
});

pruefe('Beibringen: Der Roboter sagt, dass er übt, und das Protokoll für Eltern, ob es geklappt hat', async () => {
  // Ohne sagtTrue antwortet er wie der echte mit 1. Dann bleibt es bei der Messung aus der Ferne.
  await Promise.all([['gut', /sieht gelernt in \d+ ms/], ['altklug', /sieht gelernt in \d+ ms/], ['stur', /sieht klappt nur aus der Ferne \(Antwort: keine/], ['gut', /sieht klappt nur aus der Ferne \(Antwort: 1\)/]].map(async ([art, satz]) => {
    const s = await app(art);
    await mitBloecken(s, wenn('wand', fahre(5), fahre(6)), bis('wand'));
    await s.tap('#verbinden');
    await s.meldung('^Verbunden');
    if (!satz.source.includes('Antwort: 1')) await sagtTrue(s);
    await s.evaluate(gefahren);
    await s.evaluate(() => { R.cm = () => Math.round(1550 - 10 * R.weit()) / 10; R.vorUndUnter = () => false; });
    await s.tap('#los');
    await s.meldung('^Der Roboter übt noch kurz');
    if (art === 'gut') await s.bild('45-uebt');
    await s.waitForFunction(() => R.befehle.length);
    await s.waitForFunction(() => document.getElementById('ansage').matches('.still')); // weg, sobald er fährt
    await s.meldung('^Fertig gefahren', 15000);
    // Weite Wege fährt er in großen Stücken, denn so weit sieht er nicht sicher.
    assert.deepEqual(await s.evaluate(() => R.befehle), [6, 60, 60, 19].map((cm) => `mbot2.straight(${cm},50)`));
    await s.tap('#zustand');
    await s.locator('#karte summary').first().tap();
    const text = await s.locator('#karte pre').textContent();
    assert.match(text, satz);
    assert.match(text, /Firmware [\d.]+\nApp-Stand geprueft$/, 'das Neueste steht oben');
    if (art === 'stur') await s.bild('46-protokoll');
    assert.equal(await s.evaluate(() => R.zuLang), undefined, 'kein Befehl ist zu lang');
    await s.ende();
  }));
});

pruefe('Fahre bis: Abstand nur bei der Wand, Hochladen', async () => {
  const s = await app();
  await mitBloecken(s, bis('wand'));
  const block = s.locator(`${HAUPT}.fahre_bis`), hoch = async () => (await block.locator('> .blocklyPath').boundingBox()).height;
  const waehle = async (wort) => {
    await block.locator('> .blocklyDropdownField').tap();
    await s.waitForTimeout(300);
    await s.locator('.blocklyDropDownDiv .blocklyMenuItem', { hasText: wort }).tap();
    await s.waitForTimeout(300);
  };
  const mitAbstand = await hoch();
  assert.ok(await block.locator('> .blocklyNumberField').isVisible());
  await waehle('zur Linie');
  assert.ok(!await block.locator('> .blocklyNumberField').isVisible() && await hoch() < mitAbstand - 30);
  await s.reload();
  await s.waitForSelector('.blocklyDraggable');
  assert.ok(!await block.locator('> .blocklyNumberField').isVisible(), 'auch nach dem Neuladen');
  await waehle('zur Wand');
  assert.ok(await block.locator('> .blocklyNumberField').isVisible());
  await s.tap('#zurueck');
  await s.waitForTimeout(300);
  assert.ok(!await block.locator('> .blocklyNumberField').isVisible(), 'und beim Zurücknehmen');
  await s.tap('#vor');
  await s.waitForTimeout(300);
  assert.ok(Math.abs(await hoch() - mitAbstand) < 1);
  assert.match(await hochgeladen(s), /def fahre_bis\([\s\S]*    fahre_bis\("wall", tempo, 10\)\n    mbot2\.EM_stop/);
  await s.ende();
});

// Ein „wenn“ mit zwei Wegen
const wenn = (ob, dann, sonst) => ({ type: 'wenn', fields: { OB: ob, ABSTAND: 30 }, inputs: { ...(dann && { DANN: { block: dann } }), ...(sonst && { SONST: { block: sonst } }) } });
const fahre = (CM) => ({ type: 'fahre', fields: { WOHIN: 'vor', CM } });
const drehe = (WOHIN) => ({ type: 'drehe', fields: { WOHIN, GRAD: 90 } });
const mehrmals = (MAL, drin) => ({ type: 'wiederhole', fields: { MAL }, inputs: { DRIN: { block: drin } } });
// Schreibt mit, welche Schilder „Ja“ und „Nein“ nacheinander erscheinen.
const schreibeMit = (s) => s.evaluate(() => {
  window.antworten = [];
  new MutationObserver((n) => {
    // Bei jeder neuen Runde und Antwort werden alle Schilder neu gemalt, nur frische zählen.
    for (const k of n.flatMap((m) => [...m.addedNodes])) if (k.matches?.('.ja, .nein') && k.querySelector('.neu')) window.antworten.push(k.textContent);
  }).observe(document.body, { childList: true, subtree: true });
});
const antworten = (s) => s.evaluate(() => window.antworten.join(' '));
// Schild und Karte sind nur kurz zu sehen, auf einem langsamen Rechner kommt der Test zu spät.
// Darum misst die Seite selbst, sobald alles da ist und das Erste in der Liste stillsteht.
const misst = (s, ...auswahl) => s.waitForFunction((auswahl) => {
  const lage = auswahl.map((was) => document.querySelector(was)?.getBoundingClientRect().toJSON());
  const gleitet = document.getAnimations().some((a) => a.effect.getComputedTiming().endTime !== Infinity && a.playState === 'running');
  const jetzt = JSON.stringify(lage[0]);
  window.ruht = jetzt === window.zuvor && !gleitet ? (window.ruht ?? 0) + 1 : 0;
  window.zuvor = jetzt;
  return window.ruht >= 3 && lage.every((r) => r?.width) && lage;
}, auswahl).then((h) => h.jsonValue());
// Und sie tippt selbst: bei der ersten Karte plan[0]-mal, bei der zweiten plan[1]-mal …
const tippt = (s, ...plan) => s.evaluate((plan) => {
  const karte = document.getElementById('warten');
  new MutationObserver(() => { if (!karte.hidden) for (let i = plan.shift() ?? 0; i > 0; i--) setTimeout(() => karte.click(), 200 * i); }).observe(karte, { attributeFilter: ['hidden'] });
}, plan);

for (const [name, groesse] of [['quer', { width: 1180, height: 745 }], ['hochkant', { width: 820, height: 1180 }], ['handy', { width: 390, height: 844 }]]) {
  pruefe(`Wenn … sonst: Er weicht der Mauer aus, am Block steht Ja oder Nein, ${name}`, async () => {
    const s = await app('keins', groesse);
    await mitBloecken(s, mehrmals(3, wenn('wand', drehe('rechts'), fahre(20))));
    await schreibeMit(s);
    const ja = s.waitForSelector('.runde.ja').then(() => s.bild(`42-${name}-wenn-ja`));
    await s.tap('#probefahrt');
    // Das Schild steht neben dem Block, ganz im Bild und nicht unter Stopp.
    const [schild, stopp, flaeche] = await misst(s, '.runde.nein', '#stopp', '#bloecke');
    assert.ok(schild.right <= flaeche.right && schild.left >= 0 && (schild.right <= stopp.left || schild.bottom <= stopp.top), JSON.stringify([schild, stopp, flaeche]));
    await ja;
    await s.meldung('^Fertig');
    assert.equal(await antworten(s), 'Nein Nein Ja');
    assert.equal(await s.locator('.runde').count(), 0);
    await s.ende();
  });

  pruefe(`Wenn es klatscht: 1-mal links, 2-mal rechts, sonst weiter, ${name}`, async () => {
    const s = await app('keins', groesse);
    await mitBloecken(s, mehrmals(3, wenn('klatsch1', drehe('links'), wenn('klatsch2', drehe('rechts'), fahre(10)))));
    await schreibeMit(s);
    await tippt(s, 0, 1, 2); // Erst nichts tun: Nach 3 Sekunden geht es von selbst weiter.
    await s.tap('#probefahrt');
    // Karte: ganz im Bild, verdeckt weder den Roboter in der Mitte noch Stopp
    const [platz, karte, stopp] = await misst(s, '#platz', '#warten', '#stopp');
    await s.bild(`43-${name}-wenn-klatscht`);
    assert.ok(karte.top > platz.top + platz.height / 2 + 18 && karte.right <= groesse.width && karte.bottom <= groesse.height, JSON.stringify([platz, karte]));
    assert.ok(karte.left > stopp.right || karte.top > stopp.bottom, JSON.stringify([karte, stopp]));
    assert.match(await s.locator('#warten-text').textContent(), /1-mal oder 2-mal/);
    await s.meldung('^Fertig');
    assert.equal(await antworten(s), 'Nein Nein Ja Nein Ja');
    await s.ende();
  });
}

for (const [name, groesse, vorne] of [['quer', { width: 1180, height: 745 }, ''], ['hochkant', { width: 820, height: 1180 }, 'bild_'], ['handy', { width: 390, height: 844 }, 'bild_']]) {
  pruefe(`Fahre bis zu einer Farbe: Auf dem Übungsplatz ist jede Seite anders, ${name}`, async () => {
    const s = await app('keins', groesse);
    if (vorne) await neu(s, 'bilder');
    // Mit Wörtern entscheidet die Farbe, mit Bildern geht es im Kreis.
    const danach = vorne ? { type: 'bild_rechts' } : wenn('rot', drehe('links'), wenn('blau', drehe('rechts')));
    await mitBloecken(s, { type: `${vorne}wiederhole`, fields: { MAL: 3 }, inputs: { DRIN: { block: { ...bis('farbe', vorne), next: { block: danach } } } } });
    await schreibeMit(s);
    await s.waitForTimeout(300);
    await s.bild(`46-${name}-farbe-bloecke`);
    await s.tap('#probefahrt');
    await steht(s, '#platz');
    await s.bild(`47-${name}-farbe-platz`);
    await s.meldung('^Fertig');
    await s.bild(`48-${name}-farbe-fertig`);
    if (!vorne) assert.equal(await antworten(s), 'Ja Nein Ja Nein Ja', 'Rot, dann Blau, dann weiter draußen wieder Blau');
    await s.ende();
  });
}

pruefe('Fahre bis zu einer Farbe am Roboter, danach fragt „wenn“ nach der Farbe', async () => {
  const kette = [bis('farbe'), wenn('rot', drehe('links'), drehe('rechts'))];
  let s = await app();
  await mitBloecken(s, ...kette);
  await s.tap('#verbinden');
  await s.meldung('^Verbunden');
  await sagtTrue(s);
  // Nach 10 cm liegt Rot.
  await s.evaluate(() => { R.unten = () => (R.weit() > 10 ? 4 : 0); R.vorUndUnter = (was) => was === 'red'; });
  await s.tap('#los');
  await s.meldung('^Fertig gefahren');
  assert.deepEqual(await s.evaluate(() => [R.befehle, R.gefragt]), [['mbot2.turn(-90,50)'], ['sieht("red",30)']]);
  await s.evaluate(() => { R.unten = () => 0; });
  await s.tap('#los');
  await s.waitForFunction(() => /^Keine Farbe gefunden/.test(document.getElementById('meldung').textContent), null, { timeout: 30000 });
  await s.waitForFunction(() => !document.body.matches('.unterwegs'));
  await s.tap('#zustand');
  await s.tap('#trennen');
  await s.meldung('^Der Roboter ist getrennt');
  assert.match(await hochgeladen(s), /    fahre_bis\("color", tempo\)\n    if sieht\("red"\):/);
  await s.ende();
  s = await app('dumm');
  await mitBloecken(s, ...kette);
  await s.tap('#verbinden');
  await s.meldung('^Verbunden');
  // Nach 4 cm liegt Blau.
  await s.evaluate(() => { R.unten = (code) => (R.befehle.length >= 2 && /blue|"red", "yellow", "green", "blue"/.test(code) ? 4 : 0); });
  await s.tap('#los');
  await s.meldung('^Fertig gefahren');
  assert.deepEqual(await s.evaluate(() => R.befehle), ['mbot2.straight(2,50)', 'mbot2.straight(2,50)', 'mbot2.turn(90,50)']);
  await s.ende();
});

pruefe('Wenn am Roboter: Er misst selbst, zählt das Klatschen, Stopp gilt auch beim Horchen', async () => {
  const s = await app();
  await mitBloecken(s, mehrmals(2, wenn('rot', drehe('rechts'), wenn('wand', drehe('links'), fahre(20)))), wenn('klatsch2', fahre(5), wenn('klatsch1', fahre(6), fahre(7))));
  await s.tap('#verbinden');
  await s.meldung('^Verbunden');
  await sagtTrue(s);
  await s.evaluate(() => { let n = 0; R.vorUndUnter = () => [false, true, true][n++] ?? false; R.plan = [1, 0]; });
  await s.tap('#los');
  await s.meldung('^Fertig gefahren');
  assert.deepEqual(await s.evaluate(() => [R.gefragt, R.befehle, R.beigebracht]), [
    ['sieht("red",30)', 'sieht("wall",30)', 'sieht("red",30)'], ['mbot2.turn(-90,50)', 'mbot2.turn(90,50)', 'mbot2.straight(6,50)'], 2]);
  // Ohne Klatschen geht es nach gut 3 Sekunden mit „sonst“ weiter. In echt zählt kein Tipp.
  await s.evaluate(() => { R.befehle = []; });
  await s.tap('#los');
  await s.waitForFunction(() => {
    const karte = document.getElementById('warten');
    return !karte.hidden && karte.disabled && !document.getElementById('pegel').hidden && /1-mal oder 2-mal/.test(karte.textContent);
  });
  await s.bild('44-echt-wenn-klatscht');
  await s.meldung('^Fertig gefahren');
  assert.deepEqual(await s.evaluate(() => R.befehle), ['mbot2.straight(20,50)', 'mbot2.straight(20,50)', 'mbot2.straight(7,50)']);
  await s.evaluate(() => { R.befehle = []; });
  await s.tap('#los');
  await s.waitForFunction(() => {
    if (document.getElementById('warten').hidden) return false;
    document.getElementById('stopp').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, isPrimary: true }));
    return true;
  });
  await s.meldung('^Angehalten', 3000);
  assert.ok(!await s.isVisible('#warten') && await s.locator('.runde').count() === 0);
  await s.waitForTimeout(500);
  assert.equal(await s.evaluate(() => R.befehle.length), 2, 'nach Stopp fährt er nicht weiter');
  assert.ok(await s.evaluate(() => R.groesstes <= 20 && !R.falsch && R.beigebracht === 2));
  await s.ende();
});

pruefe('Wenn aus der Ferne: Lernt der Roboter nichts oder fällt ein Sensor aus, misst die App', async () => {
  for (const art of ['dumm', 'gut']) {
    const s = await app(art);
    await mitBloecken(s, wenn('wand', fahre(5), fahre(6)), wenn('gruen', fahre(7), fahre(8)), wenn('wand', fahre(9)));
    await s.tap('#verbinden');
    await s.meldung('^Verbunden');
    await s.evaluate(() => { R.cm = 29; R.unten = (code) => (code.includes('"green"') ? 1 : 4); });
    await s.tap('#los');
    await s.meldung('^Fertig gefahren');
    assert.deepEqual(await s.evaluate(() => R.befehle), [5, 8, 9].map((cm) => `mbot2.straight(${cm},50)`));
    await s.ende();
  }
});

pruefe('Wenn … sonst: Abstand nur bei der Wand, aus dem Kasten ziehen, Hochladen', async () => {
  const s = await app();
  await mitBloecken(s, wenn('wand', drehe('rechts'), fahre(20)), wenn('klatsch1', fahre(5)));
  const block = s.locator(`${HAUPT}.wenn`).first(), abstand = block.locator('> .blocklyNumberField');
  assert.ok(await abstand.isVisible());
  await block.locator('> .blocklyDropdownField').tap();
  await s.waitForTimeout(300);
  assert.equal(await s.locator('.blocklyDropDownDiv .blocklyMenuItem').count(), 8);
  await s.bild('45-wenn-auswahl');
  await s.locator('.blocklyDropDownDiv .blocklyMenuItem', { hasText: 'Blau unten ist' }).tap();
  await s.waitForTimeout(300);
  assert.ok(!await abstand.isVisible());
  await s.tap('#zurueck');
  await s.waitForTimeout(300);
  assert.ok(await abstand.isVisible());
  assert.match(await hochgeladen(s), /def sieht\([\s\S]*def horche\([\s\S]*    if sieht\("wall", 30\):\n        mbot2\.turn\(90, tempo\)\n    else:\n        mbot2\.straight\(20, tempo\)\n    gehoert = horche\(1, 3000\)\[0\]\n    if gehoert == 1:\n        mbot2\.straight\(5, tempo\)\n    mbot2\.EM_stop/);
  // Im Kasten liegt er unter „Ablauf“ und lässt sich herausziehen.
  await neu(s);
  const r2 = await imKasten(s, 'sonst');
  await s.mouse.move(r2.x + 14, r2.y + 20);
  await s.mouse.down();
  await s.mouse.move(520, 380, { steps: 12 });
  await s.mouse.up();
  await s.waitForSelector(`${HAUPT}.wenn`);
  await s.ende();
});

pruefe('Kacheln: Farbe, Ton, Zeichen und Ziel mit einem Tipp, groß genug, ein Schritt zurück', async () => {
  const s = await app();
  const stand = (feld) => s.evaluate((f) => new RegExp(`"${f}":"(\\w+)"`).exec(localStorage['roboter-fahrschule.v1'])?.[1], feld);
  for (const [art, bloecke] of [['woerter', bunt().slice(0, 1)], ['bilder', [...bunt('bild_').slice(0, 3), bis('linie', 'bild_'), ...[0, 3, 1].map((i) => radar('bild_')[i])]]]) {
    if (art === 'bilder') await neu(s, 'bilder');
    await mitBloecken(s, ...bloecke);
    const wahl = [['FARBE', 'lila', 'blau', 8], ['TON', 'laser', 'miau', 8], ['ZEICHEN', 'hand', 'klatsch2', 4], ['ZIEL', 'farbe', 'linie', 7], ['AUGEN', 'froh', 'schwindlig', 5], ['WOHIN', 'links', 'rechts', 2], ['AN', 'aus', 'an', 2]].slice(0, bloecke.length);
    for (const [i, [name, neuer, alter, anzahl]] of wahl.entries()) {
      // Blockly sortiert zuletzt Angefasstes nach hinten, darum nach dem Block suchen.
      const f = s.locator(`${HAUPT}.${bloecke[i].type} > .blocklyEditableField`);
      await f.tap();
      await s.waitForSelector('.kacheln');
      await s.waitForTimeout(300);
      const kacheln = await s.locator('.kacheln button').evaluateAll((l) => l.map((e) => e.getBoundingClientRect()).map((r) => [r.left, r.right, r.bottom, r.width, r.height]));
      assert.equal(kacheln.length, anzahl);
      for (const [l, r, u, b, h] of kacheln) assert.ok(l >= 0 && r <= 1180 && u <= 820 && b >= 44 && h >= 44, JSON.stringify(kacheln));
      assert.equal(await s.locator('.kacheln [aria-pressed=true]').getAttribute('data-wert'), alter);
      await s.bild(`37-kacheln-${art}-${name}`);
      await s.tap(`.kacheln [data-wert=${neuer}]`);
      await s.waitForSelector('.kacheln', { state: 'hidden' });
      await s.waitForFunction(([n, w]) => localStorage['roboter-fahrschule.v1'].includes(`"${n}":"${w}"`), [name, neuer]);
      await s.tap('#zurueck');
      await s.waitForFunction(([n, w]) => localStorage['roboter-fahrschule.v1'].includes(`"${n}":"${w}"`), [name, alter]);
    }
  }
  assert.equal(await stand('FARBE'), 'blau');
  await s.ende();
});

for (const art of ['woerter', 'bilder']) {
  pruefe(`Blockliste mit dem Finger rollen und den untersten Block herausziehen: ${art}`, async () => {
    const s = await app('gut', { width: 1180, height: 480 }); // so niedrig, dass nicht alles passt
    if (art === 'bilder') await neu(s, 'bilder');
    else await s.locator('#gruppen button').nth(2).tap();
    s.cdp = await s.context().newCDPSession(s);
    const finger = async (...weg) => {
      await s.cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [weg[0]] });
      for (const [i, ziel] of weg.slice(1).entries()) {
        for (let k = 1; k <= 10; k++) {
          await s.cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: weg[i].x + (ziel.x - weg[i].x) * k / 10, y: weg[i].y + (ziel.y - weg[i].y) * k / 10 }] });
          await s.waitForTimeout(16);
        }
      }
      await s.cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await s.waitForTimeout(250);
    };
    const anzahl = await s.locator(HAUPT).count();
    const unten = s.locator(`.blocklyFlyout .blocklyDraggable.${art === 'bilder' ? 'bild_folge' : 'warte'}`);
    assert.ok((await unten.boundingBox()).y > 470);
    const griff = await s.locator('.blocklyFlyout .blocklyDraggable').nth(1).boundingBox(); // der Finger liegt auf einem Block
    await finger({ x: griff.x + 20, y: griff.y + 24 }, { x: griff.x + 30, y: 150 });
    for (let mal = 0; mal < 5 && (await unten.boundingBox()).y > 390; mal++) await finger({ x: griff.x + 20, y: 400 }, { x: griff.x + 20, y: 200 });
    assert.equal(await s.locator(HAUPT).count(), anzahl, 'Rollen zieht keinen Block heraus');
    const r = await unten.boundingBox();
    assert.ok(r.y + r.height <= 470, `nach dem Rollen ganz zu sehen: ${JSON.stringify(r)}`);
    await s.bild(`38-gerollt-${art}`);
    await finger({ x: r.x + 14, y: r.y + r.height / 2 }, { x: r.x + 200, y: r.y + r.height / 2 }, { x: 640, y: 380 });
    assert.equal(await s.locator(HAUPT).count(), anzahl + 1);
    assert.ok((await unten.boundingBox()).y > 0 && !await s.isVisible('#blockmenue'));
    await s.ende();
  });
}

pruefe('Reiter: Jede Gruppe passt ganz in den Kasten, und das Programm bleibt beim Umschalten stehen', async () => {
  for (const [name, groesse] of [['quer', { width: 1180, height: 745 }], ['hochkant', { width: 820, height: 1105 }], ['handy', { width: 390, height: 760 }]]) {
    const s = await app('keins', groesse);
    for (const [art, anzahl] of [['woerter', [6, 4, 3]], ['bilder', [7, 4, 2]]]) {
      if (art === 'bilder') await neu(s, 'bilder');
      const start = await s.locator(`${HAUPT}.start`).boundingBox();
      for (const [i, viele] of anzahl.entries()) {
        const reiter = s.locator('#gruppen button').nth(i), r = await reiter.boundingBox();
        assert.ok(r.width >= 44 && r.height >= 44, JSON.stringify(r));
        await reiter.tap();
        assert.deepEqual(await s.locator('#gruppen button').evaluateAll((l) => l.map((k) => k.getAttribute('aria-pressed'))), [0, 1, 2].map((k) => String(k === i)));
        const bloecke = await s.locator('.blocklyFlyout .blocklyDraggable').evaluateAll((l) => l.map((e) => e.getBoundingClientRect()).map((b) => [b.left, b.top, b.right, b.bottom]));
        const kasten = await s.locator('.blocklyFlyout').first().boundingBox();
        assert.equal(bloecke.length, viele);
        for (const [n, [l, o, re, u]] of bloecke.entries()) {
          assert.ok(l >= 10 && o >= r.y + r.height && re <= kasten.x + kasten.width && u <= groesse.height - 10, `${name} ${art} ${i}: ${bloecke[n]}`);
          assert.ok(!bloecke.some(([l2, o2, re2, u2], m) => m !== n && l < re2 && l2 < re && o < u2 - 6 && o2 < u - 6), 'kein Block liegt auf einem anderen');
        }
        assert.deepEqual(await s.locator(`${HAUPT}.start`).boundingBox(), start);
        await s.bild(`47-gruppe-${name}-${art}-${i}`);
      }
    }
    await s.ende();
  }
});

pruefe('Wiederhole „für immer“ und warte „bis …“: Auswahl statt Zahl, danach geht nichts weiter, ein Schritt zurück', async () => {
  const s = await app('keins');
  await mitBloecken(s, { type: 'wiederhole', id: 'w', fields: { MAL: 7 }, inputs: { DRIN: { block: fahre(5) } } }, { type: 'warte', id: 'x', fields: { SEKUNDEN: 2 } });
  const waehle = async (block, text) => {
    await s.locator(`${HAUPT}.${block} > .blocklyDropdownField`).tap();
    await s.waitForTimeout(300);
    await s.locator('.blocklyDropDownDiv .blocklyMenuItem', { hasText: text }).tap();
    await s.waitForTimeout(300);
  };
  // Blockly graut lose Blöcke erst einen Augenblick später aus.
  const lage = async () => { await s.waitForTimeout(250); return s.evaluate(() => { const [w, x] = ['w', 'x'].map((id) => Blockly.getMainWorkspace().getBlockById(id)); return [w.getFieldValue('WIE'), w.getField('MAL').isVisible(), w.getNextBlock() === x, Boolean(w.nextConnection), x.isEnabled(), x.getFieldValue('WIE'), x.getField('SEKUNDEN').isVisible()]; }); };
  assert.deepEqual(await lage(), ['mal', true, true, true, true, 'sekunden', true]);
  await waehle('wiederhole', 'für immer');
  assert.deepEqual(await lage(), ['immer', false, false, false, false, 'sekunden', true]);
  await s.bild('48-fuer-immer');
  await s.tap('#zurueck');
  assert.deepEqual(await lage(), ['mal', true, true, true, true, 'sekunden', true]);
  await s.tap('#vor');
  await s.tap('#zurueck');
  await waehle('warte', 'bis eine Hand kommt');
  assert.deepEqual(await lage(), ['mal', true, true, true, true, 'hand', false]);
  await waehle('wiederhole', 'für immer');
  await s.reload();
  await s.waitForSelector('.blocklyDraggable');
  assert.deepEqual(await lage(), ['immer', false, false, false, false, 'hand', false]);
  await waehle('wiederhole', 'mal');
  assert.equal(await s.evaluate(() => Blockly.getMainWorkspace().getBlockById('w').getFieldValue('MAL')), 7, 'die Zahl von vorher ist noch da');
  await s.ende();
});

pruefe('Fehlermeldung verschwindet, sobald man weiterbaut', async () => {
  const s = await app();
  await neu(s);
  await s.tap('#probefahrt');
  await s.waitForSelector('#ansage.fehler:not(.still)');
  await s.bild('14-leer');
  const k = await s.locator('.blocklyFlyout .blocklyDraggable').first().boundingBox();
  await s.mouse.move(k.x + 10, k.y + 20);
  await s.mouse.down();
  await s.mouse.move(k.x + 420, k.y + 260, { steps: 10 });
  await s.mouse.up();
  await s.waitForSelector('#ansage.still', { state: 'attached' });
  await s.ende();
});

faelle.sort(([a], [b]) => LANG.test(b) - LANG.test(a));
faelle.splice(0, Infinity, ...faelle.filter((_, i) => i % VON === TEIL - 1));
assert.ok(faelle.length, 'kein Fall passt');
// Mit WebKit steht der Prüfrechner bei sechs auf einmal öfter kurz still, dann stimmen die Zeiten nicht mehr.
await Promise.all(Array.from({ length: BROWSER === 'webkit' ? 4 : 6 }, arbeite));
await browser.close();
server.close();
await rm(seiten, { recursive: true });
