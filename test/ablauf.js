// Bedient die echte App im Browser, mit einem nachgebauten Roboter statt
// Bluetooth. Er ist streng: falsche Prüfsumme oder Blockgröße, keine Antwort.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { starte } from './server.js';

const { chromium } = createRequire(import.meta.url)('playwright');
const BILDER = process.env.BILDER; // Ordner für Bildschirmfotos
const server = await starte(8124);
const browser = await chromium.launch();

function falscherRoboter(art) {
  const R = window.R = { befehle: [], dateien: {}, neustarts: 0, verbindungen: 0, auswahl: 0, gestoppt: 0, groesstes: 0, fertig: 0 };
  let puffer = [], melde = null, verbunden = false, datei = null, warteschlange = Promise.resolve();
  const geraet = new EventTarget();
  const summe = (a) => a.reduce((x, y) => x + y, 0) & 255;
  const sag = (inhalt) => {
    if (!verbunden || art === 'stumm') return;
    const n = inhalt.length, r = [0xf3, (0xf3 + (n & 255) + (n >> 8)) & 255, n & 255, n >> 8, ...inhalt, summe(inhalt), 0xf4];
    for (let i = 0; i < r.length; i += 20) melde(r.slice(i, i + 20));
  };
  const trenne = () => { if (verbunden) { verbunden = false; geraet.dispatchEvent(new Event('gattserverdisconnected')); } };
  const neustart = () => {
    R.neustarts++;
    if (datei) { R.dateien.main = new TextDecoder().decode(Uint8Array.from(datei.daten)); datei = null; }
    for (const z of new TextEncoder().encode('PYB: fast reboot\r\n')) melde([z]);
    setTimeout(trenne, 30);
  };
  const rahmen = (b) => {
    if (b[0] === 0x0d) { sag(b); return; }
    if (b[0] === 0x28) {
      const code = new TextDecoder().decode(Uint8Array.from(b.slice(6)));
      const antwort = (wert) => { const t = [...new TextEncoder().encode(`{"ret":${wert}}`)]; sag([0x28, b[1], b[2], b[3], t.length, 0, ...t]); };
      if (code.length > 200) return;
      if (code.includes('machine.reset')) { neustart(); return; }
      if (code.startsWith('mbot2.EM_stop')) { R.gestoppt++; return; }
      const fahrt = code.match(/^mbot2\.(straight|turn)\((-?\d+),(\d+)\)$/);
      if (fahrt) {
        R.befehle.push(code);
        if (art === 'reisst') { setTimeout(trenne, 200); return; }
        warteschlange = warteschlange.then(() => new Promise((ok) => setTimeout(() => { R.fertig++; antwort('None'); ok(); }, 250)));
        return;
      }
      antwort(code.includes('firmware') ? '"44.01.013"' : code.includes('battery') ? 87 : 'None');
      if (code.includes('write_config') && datei?.voll && art !== 'traege') setTimeout(neustart, 100);
      return;
    }
    if (b[0] === 1 && b[2] === 0x5e) {
      const d = b.slice(6), u32 = (i) => (d[i] | d[i + 1] << 8 | d[i + 2] << 16 | d[i + 3] << 24) >>> 0;
      if (b[3] === 1) datei = { laenge: u32(1), pruef: u32(5), pfad: String.fromCharCode(...d.slice(9)), daten: [] };
      else {
        if (u32(0) !== datei.daten.length || d.length - 4 > 80) { R.falsch = 'Block'; return; }
        datei.daten.push(...d.slice(4));
        if (datei.daten.length === datei.laenge) {
          let x = 0; for (let i = 0; i < datei.laenge; i += 4) x ^= datei.daten[i] | datei.daten[i + 1] << 8 | datei.daten[i + 2] << 16 | datei.daten[i + 3] << 24;
          if ((x >>> 0) !== datei.pruef || datei.laenge % 80 !== 4 || datei.pfad !== '/flash/_xx_main.py') { R.falsch = 'Datei'; return; }
          datei.voll = true;
        }
      }
      sag([1, 0, 0x5e, b[3], 1, 0, 0]);
    }
  };
  const schreibe = async (v) => {
    if (!verbunden) throw new Error('GATT weg');
    R.groesstes = Math.max(R.groesstes, v.length);
    puffer.push(...v);
    while (puffer.length >= 4 && puffer.length >= (puffer[2] | puffer[3] << 8) + 6) {
      const n = puffer[2] | puffer[3] << 8, r = puffer.splice(0, n + 6), inhalt = r.slice(4, 4 + n);
      if (r[0] !== 0xf3 || r[4 + n] !== summe(inhalt)) { R.falsch = 'Rahmen'; return; }
      setTimeout(() => rahmen(inhalt), 5);
    }
  };
  const lesen = Object.assign(new EventTarget(), { startNotifications: async () => {} });
  melde = (bytes) => { const e = new Event('characteristicvaluechanged'); lesen.value = new DataView(Uint8Array.from(bytes).buffer); lesen.dispatchEvent(e); };
  const kanaele = { ffe2: lesen, ffe3: { writeValueWithoutResponse: schreibe, writeValue: schreibe } };
  geraet.name = 'Makeblock_LE_test';
  geraet.gatt = {
    async connect() {
      if (art === 'weg') throw new Error('nicht da');
      if (verbunden) throw new Error('schon verbunden');
      verbunden = true; puffer = []; R.verbindungen++;
      return { getPrimaryService: async () => ({ getCharacteristic: async (id) => kanaele[id.slice(4, 8)] }) };
    },
    disconnect: trenne,
  };
  if (art === 'keins') { Object.defineProperty(navigator, 'bluetooth', { value: undefined, configurable: true }); return; }
  Object.defineProperty(navigator, 'bluetooth', { configurable: true, value: { requestDevice: async () => {
    R.auswahl++;
    if (art === 'abbruch') throw new Error('User cancelled');
    return geraet;
  } } });
}

async function app(art = 'gut', groesse = { width: 1180, height: 820 }) {
  const umgebung = await browser.newContext({ viewport: groesse, hasTouch: true, deviceScaleFactor: 2, locale: 'de-DE' });
  const seite = await umgebung.newPage();
  seite.fehler = [];
  seite.on('pageerror', (e) => seite.fehler.push(e.message));
  seite.on('console', (m) => { if (['error', 'warning'].includes(m.type())) seite.fehler.push(m.text()); });
  seite.on('requestfailed', (r) => seite.fehler.push(`fehlt: ${r.url()}`));
  seite.on('response', (r) => { if (r.status() >= 400) seite.fehler.push(`${r.status()} ${r.url()}`); });
  await seite.addInitScript(falscherRoboter, art);
  await seite.goto('http://localhost:8124/');
  await seite.waitForSelector('.blocklyDraggable');
  seite.meldung = (muster, ms = 25000) => seite.waitForFunction(([m]) => new RegExp(m).test(document.getElementById('meldung').textContent), [muster], { timeout: ms });
  seite.bild = (name) => BILDER && seite.screenshot({ path: `${BILDER}/${name}.png` });
  seite.ende = async () => { assert.deepEqual(seite.fehler, []); await umgebung.close(); };
  return seite;
}

// Jeder Fall hat sein eigenes Browserfenster, darum laufen vier gleichzeitig.
const faelle = [];
const pruefe = (name, tue) => faelle.push([name, tue]);
const arbeite = async () => {
  for (let fall; (fall = faelle.shift());) {
    const [name, tue] = fall;
    try { await tue(); console.log(`ok   ${name}`); } catch (e) { console.log(`FEHL ${name}\n     ${e.stack}`); process.exitCode = 1; }
  }
};

pruefe('Probefahrt ohne Roboter: Quadrat endet am Start, Runden werden gezählt', async () => {
  const s = await app('keins');
  await s.bild('1-start');
  await s.tap('#start');
  await s.meldung('Runde 3 von 4');
  await s.bild('2-fahrt');
  assert.ok(await s.isDisabled('#start'));
  await s.meldung('^Fertig');
  await s.bild('3-fertig');
  await s.ende();
});

pruefe('Verbinden und live fahren: jeder Befehl wartet auf den vorigen', async () => {
  const s = await app();
  assert.ok(await s.isDisabled('#laden'));
  await s.tap('#verbinden');
  await s.meldung('^Verbunden');
  await s.waitForFunction(() => /87 %/.test(document.getElementById('zustand').textContent));
  await s.tap('#start');
  await s.meldung('^Fertig gefahren');
  assert.deepEqual(await s.evaluate(() => R.befehle), Array(4).fill(['mbot2.straight(30,50)', 'mbot2.turn(90,50)']).flat());
  assert.ok(await s.evaluate(() => R.groesstes <= 20 && !R.falsch));
  await s.ende();
});

pruefe('Stopp hält sofort an und es geht danach weiter', async () => {
  const s = await app();
  await s.tap('#verbinden');
  await s.meldung('^Verbunden');
  await s.tap('#start');
  await s.meldung('Runde 1');
  await s.waitForTimeout(300);
  await s.tap('#stopp');
  await s.meldung('^Angehalten', 1000);
  await s.waitForFunction(() => R.gestoppt >= 2, null, { timeout: 300 });
  const vorher = await s.evaluate(() => R.befehle.length);
  await s.waitForTimeout(1500);
  assert.equal(await s.evaluate(() => R.befehle.length), vorher);
  await s.tap('#start');
  await s.meldung('^Fertig gefahren');
  await s.ende();
});

for (const art of ['gut', 'traege']) {
  pruefe(`Laden (${art === 'gut' ? 'Roboter startet selbst neu' : 'Neustart muss befohlen werden'}), danach ohne Auswahl neu verbinden`, async () => {
    const s = await app(art);
    await s.tap('#verbinden');
    await s.meldung('^Verbunden');
    await s.tap('#laden');
    await s.waitForSelector('#fortschritt:not([hidden])');
    await s.waitForTimeout(400);
    if (art === 'gut') await s.bild('4-laden');
    await s.meldung('^Geladen! Drück am Roboter A');
    const r = await s.evaluate(() => R);
    assert.equal(r.falsch, undefined);
    assert.equal(r.neustarts, 1);
    assert.match(r.dateien.main, /for runde in range\(4\):\n        mbot2\.straight\(30, tempo\)/);
    await s.tap('#verbinden');
    await s.meldung('^Verbunden');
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
    assert.ok(!(await s.isDisabled('#start')) && !(await s.isDisabled('#verbinden')));
    await s.ende();
  });
}

pruefe('Abriss während der Fahrt', async () => {
  const s = await app('reisst');
  await s.tap('#verbinden');
  await s.meldung('^Verbunden');
  await s.tap('#start');
  await s.waitForSelector('#hilfe[open]');
  assert.match(await s.textContent('#hilfe-titel'), /abgerissen/);
  await s.tap('#hilfe-zu');
  assert.equal(await s.textContent('#verbinden'), 'Verbinden');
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
  await s.tap('#start');
  await s.meldung('Runde 1');
  await s.tap('#stopp');
  await s.meldung('^Angehalten');
  // "warte" aus dem Kasten unter die Schleife ziehen
  const kasten = await s.locator('.blocklyFlyout .blocklyDraggable').filter({ hasText: 'warte' }).boundingBox();
  const schleife = await s.locator('.blocklyBlockCanvas > .blocklyDraggable').filter({ hasText: 'wenn Start' }).last().boundingBox();
  await s.mouse.move(kasten.x + 14, kasten.y + kasten.height / 2);
  await s.mouse.down();
  await s.mouse.move(schleife.x + 60, schleife.y + schleife.height, { steps: 12 });
  await s.mouse.move(schleife.x + 14, schleife.y + schleife.height + kasten.height / 2 + 4, { steps: 8 });
  await s.mouse.up();
  await s.waitForFunction(() => /"warte"/.test(localStorage['roboter-fahrschule.v1']));
  // Zahl an der Schleife ändern
  await s.locator('.blocklyBlockCanvas .blocklyEditableField').filter({ hasText: /^4$/ }).last().tap();
  await s.waitForSelector('.tasten');
  await s.waitForTimeout(300);
  await s.bild('6-tasten');
  assert.ok(await s.evaluate(() => {
    const r = document.querySelector('.blocklyDropDownDiv').getBoundingClientRect();
    return [...document.querySelectorAll('.tasten button')].every((k) => { const t = k.getBoundingClientRect(); return t.bottom <= r.bottom && t.right <= r.right; });
  }), 'Tasten bleiben im Rahmen');
  await s.locator('.tasten button', { hasText: /^1$/ }).first().tap();
  await s.locator('.tasten button', { hasText: /^2$/ }).last().tap();
  await s.locator('.tasten .ok').tap();
  await s.tap('#start');
  await s.meldung('Runde 1 von 12');
  await s.tap('#stopp');
  await s.meldung('^Angehalten');
  await s.reload();
  await s.waitForSelector('.blocklyDraggable');
  await s.tap('#ortsschild');
  assert.deepEqual(await s.locator('#versionen strong').allTextContents(), ['12 × (30 cm vor, 90° rechts), 1 s warten', '4 × (30 cm vor, 90° rechts)']);
  await s.bild('7-programme');
  assert.notEqual(await s.evaluate(() => getComputedStyle(document.getElementById('programme-zu')).color), 'rgb(255, 255, 255)');
  await s.locator('#versionen button').last().tap();
  await s.tap('#start');
  await s.meldung('Runde 1 von 4');
  await s.tap('#stopp');
  await s.ende();
});

pruefe('Leeres Programm sagt, was fehlt; loser Block zählt nicht', async () => {
  const s = await app();
  await s.tap('#ortsschild');
  await s.tap('#neu');
  await s.tap('#programme-zu');
  await s.tap('#start');
  await s.meldung('Es fehlt noch ein Block');
  await s.ende();
});

pruefe('Hochkant und Handy: nichts ragt hinaus', async () => {
  for (const [name, groesse] of [['8-hochkant', { width: 820, height: 1180 }], ['9-handy', { width: 390, height: 844 }], ['10-klein-quer', { width: 1024, height: 700 }]]) {
    const s = await app('gut', groesse);
    const raus = await s.evaluate(() => ['#start', '#stopp', '#laden', '#verbinden', '#ortsschild', '#platz'].filter((q) => {
      const r = document.querySelector(q).getBoundingClientRect();
      return r.left < 0 || r.right > innerWidth + 0.5 || r.bottom > innerHeight + 0.5 || r.width < 40;
    }));
    assert.deepEqual(raus, [], name);
    await s.bild(name);
    await s.ende();
  }
});

await Promise.all([1, 2, 3, 4].map(arbeite));
await browser.close();
server.close();
