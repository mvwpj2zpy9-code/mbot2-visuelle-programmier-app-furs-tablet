import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import * as P from '../js/protokoll.js';
import { programmAus, pythonAus, kurzfassung, faehrt, zaehleSchritte } from '../js/programm.js';
import { fahreProgramm, Gestoppt } from '../js/fahrt.js';
import { Speicher } from '../js/speicher.js';
import { spurVon, spurbild } from '../js/spurbild.js';

const b = (type, fields = {}, drin, next) => ({ type, id: type, fields, ...(drin && { inputs: { DRIN: { block: drin } } }), ...(next && { next: { block: next } }) });
const stand = (erster) => ({ blocks: { blocks: [b('fahre', { WOHIN: 'vor', CM: 99 }), { ...b('start'), next: { block: erster } }] } });
const quadrat = stand(b('wiederhole', { MAL: 4 }, b('fahre', { WOHIN: 'vor', CM: 30 }, null, b('drehe', { WOHIN: 'links', GRAD: 90 }))));

test('Rahmen stimmen mit bekannten Bytes überein', () => {
  assert.deepEqual([...P.LIVE_MODUS], [0xf3, 0xf6, 0x03, 0x00, 0x0d, 0x00, 0x01, 0x0e, 0xf4]);
  assert.deepEqual([...P.LADE_MODUS], [0xf3, 0xf6, 0x03, 0x00, 0x0d, 0x00, 0x00, 0x0d, 0xf4]);
});

test('Datei wird aufgefüllt und in 80er-Blöcke plus 4 Bytes zerlegt', () => {
  for (const n of [0, 1, 4, 5, 83, 84, 85, 1000]) {
    const daten = P.auffuellen('x'.repeat(n));
    assert.equal(daten.length % 80, 4);
    const teile = P.bloecke(daten);
    assert.equal(teile.at(-1)[1].length, 4);
    assert.deepEqual(teile.flatMap(([, t]) => [...t]), [...daten]);
  }
});

test('Leser setzt zerhackte Rahmen zusammen und trennt Text ab', () => {
  const rahmen = []; let text = '';
  const leser = new P.Leser((r) => rahmen.push([...r]), (t) => { text += new TextDecoder().decode(t); });
  const strom = [...new TextEncoder().encode('PYB: fast reboot\n'), ...P.rahmen([8, 1]), ...P.skript('ä', 1, 0x1f3)];
  for (const byte of strom) leser.fuettern([byte]);
  assert.equal(text, 'PYB: fast reboot\n');
  assert.equal(rahmen.length, 2);
  assert.equal(P.antwort.nr(rahmen[1]), 0x1f3);
});

test('Antworten in JSON und in Python-Schreibweise', () => {
  const a = (t) => P.antwort.wert(P.skript(t, 1, 1).slice(4, -2));
  assert.equal(a('{"ret": 42}'), 42);
  assert.equal(a("{'ret': None}"), null);
  assert.equal(a('{"ret":None}'), null);
  assert.equal(a('Quatsch'), 'Quatsch');
});

test('nur Blöcke unter Start zählen', () => {
  const p = programmAus(quadrat);
  assert.equal(zaehleSchritte(p), 3);
  assert.equal(kurzfassung(p), '4 × (30 cm vor, 90° links)');
  assert.ok(faehrt(p));
  assert.ok(!faehrt(programmAus(stand(b('warte', { SEKUNDEN: 1 })))));
  assert.deepEqual(programmAus({}), []);
});

test('Bilderblöcke: ein Feld sind 20 cm, eine Drehung ist ein Viertel', () => {
  const p = programmAus(stand(b('bild_wiederhole', { MAL: 4 }, b('bild_vor', { FELDER: 2 }, null, b('bild_links')), b('bild_zurueck', { FELDER: 1 }))));
  assert.equal(kurzfassung(p), '4 × (2 Felder vor, links), 1 Feld zurück');
  assert.match(pythonAus(p), /for runde in range\(4\):\n        mbot2\.straight\(40, tempo\)\n        mbot2\.turn\(-90, tempo\)\n    mbot2\.straight\(-20, tempo\)/);
});

// Führt das erzeugte Python mit nachgebauten Robotermodulen wirklich aus.
function python(programm, max = 12) {
  const code = `
import sys, types, json
log = []
class Genug(Exception): pass
def merke(*a):
    log.append(a)
    if len(log) >= ${max}: raise Genug()
knopf = {}
ev = types.ModuleType("event"); ev.start = lambda f: f
ev.is_press = lambda n: (lambda f: knopf.setdefault(n, f))
cy = types.ModuleType("cyberpi"); cy.console = types.SimpleNamespace(println=lambda t: None); cy.stop_other = lambda: None
mb = types.ModuleType("mbot2"); mb.straight = lambda *a: merke("straight", *a); mb.turn = lambda *a: merke("turn", *a); mb.EM_stop = lambda *a: merke("stop", *a)
ti = types.ModuleType("time"); ti.sleep = lambda s: merke("sleep", s) if s != 0.02 else None
sys.modules.update(event=ev, cyberpi=cy, mbot2=mb, time=ti)
exec(sys.stdin.read(), {})
try: knopf["a"]()
except Genug: pass
print(json.dumps(log))`;
  return JSON.parse(execFileSync('python3', ['-I', '-c', code], { input: pythonAus(programm) }));
}

test('Python fährt ein Quadrat und hält an', () => {
  assert.deepEqual(python(programmAus(quadrat)), [
    ...Array(4).fill([['straight', 30, 50], ['turn', -90, 50]]).flat(), ['stop', 'ALL'],
  ]);
});

test('Python: verschachtelte und leere Schleifen, Tempo, Warten, für immer', () => {
  const p = programmAus(stand(
    b('tempo', { TEMPO: 'schnell' }, null,
      b('wiederhole', { MAL: 2 }, null,
        b('wiederhole', { MAL: 2 }, b('wiederhole', { MAL: 2 }, b('fahre', { WOHIN: 'zurueck', CM: 5 })),
          b('immer', {}, b('warte', { SEKUNDEN: 0.5 })))))));
  const log = python(p, 7);
  assert.deepEqual(log.slice(0, 5), [...Array(4).fill(['straight', -5, 80]), ['sleep', 0.5]]);
  assert.equal(log.length, 7);
});

test('Fahrt am Bildschirm tut dasselbe wie das Python', async () => {
  const log = [];
  const platz = { fahre: async (...a) => { log.push(['straight', ...a.slice(0, 2)]); }, drehe: async (...a) => { log.push(['turn', ...a.slice(0, 2)]); } };
  const runden = [];
  await fahreProgramm(programmAus(quadrat), { platz, signal: new AbortController().signal, beiRunde: (r) => runden.push(r.map((x) => `${x.runde}/${x.von}`).join()) });
  assert.deepEqual(log, python(programmAus(quadrat)).slice(0, -1));
  assert.deepEqual(runden, ['1/4', '2/4', '3/4', '4/4', '']);
});

test('leere Endlosschleife lässt sich anhalten', async () => {
  const stopp = new AbortController();
  setTimeout(() => stopp.abort(), 80);
  await assert.rejects(fahreProgramm(programmAus(stand(b('immer'))), { platz: {}, signal: stopp.signal }), Gestoppt);
});

test('Versionen: nur bei Änderung, Zurückholen verliert nichts, voller Speicher stört nicht', () => {
  const lager = new Map();
  const ablage = { getItem: (k) => lager.get(k) ?? null, setItem: (k, v) => lager.set(k, v) };
  let uhr = 1;
  const s = new Speicher({ beispiel: quadrat, ablage, jetzt: () => uhr++ });
  assert.ok(s.version('gestartet'));
  assert.ok(!s.version('gestartet'));
  const neu = stand(b('fahre', { WOHIN: 'vor', CM: 10 }));
  s.merke(neu);
  assert.equal(kurzfassung(programmAus(s.hole(0))), '4 × (30 cm vor, 90° links)');
  assert.deepEqual(s.aktuell.versionen.map((v) => kurzfassung(programmAus(v.stand))), ['10 cm vor', '4 × (30 cm vor, 90° links)']);
  const wieder = new Speicher({ beispiel: quadrat, ablage });
  assert.equal(wieder.aktuell.versionen.length, 2);
  wieder.loesche(wieder.aktuell.id);
  assert.equal(wieder.programme.length, 1);
  const voll = new Speicher({ beispiel: quadrat, ablage: { getItem: () => null, setItem() { throw new Error('voll'); } } });
  assert.ok(voll.gehtNicht);
});

// Ein Gerät mit eigener Uhr und Ablage; neustart() öffnet die App darauf noch einmal.
function geraet({ platz = Infinity } = {}) {
  const lager = new Map();
  const g = {
    lager, zeit: Date.UTC(2026, 0, 5, 12), platz,
    ablage: {
      getItem: (k) => lager.get(k) ?? null,
      setItem(k, v) {
        const voll = [...lager].reduce((n, [a, w]) => n + (a === k ? 0 : w.length), v.length);
        if (voll > g.platz) throw new Error('voll');
        lager.set(k, v);
      },
      removeItem: (k) => lager.delete(k),
    },
    neustart: () => new Speicher({ beispiel: quadrat, ablage: g.ablage, jetzt: () => g.zeit++ }),
    morgen() { g.zeit += 24 * 3600e3; },
  };
  return g;
}
const namen = (s) => s.programme.map((p) => p.name);
const DATEN = 'roboter-fahrschule.v1', KOPIE = 'roboter-fahrschule.kopie', BESCHAEDIGT = 'roboter-fahrschule.beschaedigt';
const strecke = (cm) => stand(b('fahre', { WOHIN: 'vor', CM: cm }));

test('Beschädigter Speicher: Die Kopie vom Vortag springt ein, das Kaputte bleibt aufgehoben', () => {
  const g = geraet();
  const s = g.neustart();
  s.neu('Slalom', strecke(10));
  g.morgen();
  s.neu('Haus', strecke(20)); // die erste Änderung des Tages kopiert den Stand von gestern
  assert.deepEqual(JSON.parse(g.lager.get(KOPIE)).programme.map((p) => p.name), ['Slalom', 'Quadrat']);
  const kaputt = g.lager.get(DATEN).slice(0, -5);
  g.lager.set(DATEN, kaputt);
  const t = g.neustart();
  assert.equal(t.schaden, 'geheilt');
  assert.deepEqual(namen(t), ['Slalom', 'Quadrat']);
  assert.equal(g.lager.get(BESCHAEDIGT), kaputt);
  t.merke(strecke(30)); // auch danach überschreibt nichts die gute Kopie
  assert.deepEqual(JSON.parse(g.lager.get(KOPIE)).programme.map((p) => p.name), ['Slalom', 'Quadrat']);
  assert.equal(g.neustart().schaden, null);
});

test('Ein einzelnes unlesbares Programm nimmt die anderen nicht mit', () => {
  const g = geraet();
  const s = g.neustart();
  s.neu('Slalom', strecke(10));
  s.neu('Haus', strecke(20));
  const daten = JSON.parse(g.lager.get(DATEN));
  daten.programme[1].stand.blocks.blocks[1].next.block.type = 'fliege';
  g.lager.set(DATEN, JSON.stringify(daten));
  const t = g.neustart();
  assert.equal(t.schaden, 'verloren');
  assert.deepEqual(namen(t), ['Haus', 'Quadrat']);
  assert.match(g.lager.get(BESCHAEDIGT), /Slalom/);
  assert.match(t.sicherung(), /fliege/); // die Reste kommen in die Sicherung
});

test('Voller Speicher: Das Programm ist wichtiger als die Kopie', () => {
  const g = geraet();
  const s = g.neustart();
  g.morgen();
  s.merke(strecke(10));
  assert.ok(g.lager.has(KOPIE));
  g.platz = g.lager.get(DATEN).length + 300;
  s.merke(strecke(15));
  assert.ok(!s.gehtNicht && !g.lager.has(KOPIE));
  assert.match(g.lager.get(DATEN), /"CM":15/);
});

test('Sicherung: neues Gerät, nichts doppelt, nichts überschrieben, Fremdes abgelehnt', () => {
  const alt = geraet().neustart();
  alt.neu('Slalom', strecke(10));
  alt.version('gestartet');
  alt.neu('Bild', stand(b('bild_vor', { FELDER: 2 })), 'bilder');
  const datei = alt.sicherung();
  assert.equal(alt.gesichert, null);
  alt.merkeSicherung();
  assert.ok(alt.gesichert);

  const g = geraet();
  const neu = g.neustart();
  assert.deepEqual(neu.stelleWiederHer(datei), { dazu: 3, heil: true }); // das Beispiel hat Platz gemacht
  assert.deepEqual(namen(neu), ['Bild', 'Slalom', 'Quadrat']);
  assert.equal(neu.aktuell.name, 'Bild');
  assert.equal(neu.aktuell.art, 'bilder');
  assert.equal(neu.programme[1].versionen.length, 1);
  assert.deepEqual(namen(g.neustart()), ['Bild', 'Slalom', 'Quadrat']);
  assert.equal(neu.stelleWiederHer(datei).dazu, 0);

  neu.merke(stand(b('bild_links'))); // weitergebaut: beide Stände bleiben
  assert.equal(neu.stelleWiederHer(datei).dazu, 1);
  assert.equal(neu.stelleWiederHer(datei).dazu, 0);
  assert.deepEqual(namen(neu), ['Bild', 'Slalom', 'Quadrat', 'Bild (alt)']);
  assert.equal(kurzfassung(programmAus(neu.aktuell.stand)), 'links');

  const vorher = JSON.stringify(neu.programme);
  for (const [text, grund] of [['Hallo', 'fremd'], ['{}', 'fremd'], ['null', 'fremd'], [datei.replace('"fassung":1', '"fassung":2'), 'neuer']]) {
    assert.throws(() => neu.stelleWiederHer(text), { grund });
  }
  assert.deepEqual(neu.stelleWiederHer(datei.replaceAll('"FELDER":2', '"FELDER":1e9')), { dazu: 0, heil: false });
  assert.equal(JSON.stringify(neu.programme), vorher);
});

test('Spurbild: Quadrat schließt sich, „für immer“ hört irgendwann auf, ein leeres Programm geht auch', () => {
  const spur = spurVon(programmAus(quadrat));
  assert.equal(spur.length, 5);
  assert.ok(Math.hypot(...spur.at(-1)) < 1e-9);
  assert.deepEqual(spur[2].map(Math.round), [-30, -30]); // vor, dann links herum
  const immer = b('immer', {}, b('wiederhole', { MAL: 99 }, b('wiederhole', { MAL: 99 }, b('fahre', { WOHIN: 'vor', CM: 100 }))));
  assert.ok(spurVon(programmAus(stand(immer))).length <= 401);
  for (const bild of [spurbild([]), spurbild(programmAus(stand(immer)))]) assert.doesNotMatch(bild, /NaN|Infinity|undefined/);
});
