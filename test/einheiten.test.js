import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import * as P from '../js/protokoll.js';
import { APP, MAX_SKRIPT, lehre, skript } from '../js/protokoll.js';
import { BUNT, programmAus, pythonAus, kurzfassung, tutWas, zaehleSchritte, istLesbar, zieleIn, erneuere, HORCHE, PIEPSE, FAHRE_BIS, DREHE_BIS, FOLGE, SIEHT, AUGEN, RICHTUNG, SCHALTER, LICHT, TON, ZEICHEN, ZIEL, OB } from '../js/programm.js';
import * as S from '../js/schleife.js';
import { Platz } from '../js/platz.js';
import { fahreProgramm, Gestoppt } from '../js/fahrt.js';
import { Speicher } from '../js/speicher.js';
import { spurVon, spurbild } from '../js/spurbild.js';

const b = (type, fields = {}, drin, next) => ({ type, id: type, fields, ...(drin && { inputs: { DRIN: { block: drin } } }), ...(next && { next: { block: next } }) });
const stand = (erster) => ({ blocks: { blocks: [b('fahre', { WOHIN: 'vor', CM: 99 }), { ...b('start'), next: { block: erster } }] } });
const immer = (drin, next) => b('wiederhole', { MAL: 4, WIE: 'immer' }, drin, next);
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
  assert.ok(tutWas(p));
  assert.ok(!tutWas(programmAus(stand(b('warte', { SEKUNDEN: 1 })))));
  assert.ok(tutWas(programmAus(stand(immer(b('licht', { FARBE: 'rot' }))))));
  assert.deepEqual(programmAus({}), []);
});

test('Bilderblöcke: ein Feld sind 20 cm, eine Drehung ist ein Viertel', () => {
  const p = programmAus(stand(b('bild_wiederhole', { MAL: 4 }, b('bild_vor', { FELDER: 2 }, null, b('bild_links')), b('bild_zurueck', { FELDER: 1 }))));
  assert.equal(kurzfassung(p), '4 × (2 Felder vor, links), 1 Feld zurück');
  assert.match(pythonAus(p), /for runde in range\(4\):\n        mbot2\.straight\(40, tempo\)\n        mbot2\.turn\(-90, tempo\)\n    mbot2\.straight\(-20, tempo\)/);
});

// Führt das erzeugte Python mit nachgebauten Robotermodulen wirklich aus.
// klaenge: [von, bis, wie laut] in Millisekunden. cm und joystick: was die Sensoren
// der Reihe nach melden, das letzte bleibt. boden: dasselbe für die Farbe unter ihm.
const NACHBAU = `
import sys, types, json
uhr = 0
klaenge = json.loads(sys.argv[1])
def schlafe(s):
    global uhr
    uhr += s * 1000
ti = types.ModuleType("time"); ti.sleep = schlafe
ti.ticks_ms = lambda: int(uhr); ti.ticks_diff = lambda a, b: a - b
cy = types.ModuleType("cyberpi")
cy.get_loudness = lambda art: max([3] + [laut for von, bis, laut in klaenge if von <= uhr < bis])
sys.modules.update(time=ti, cyberpi=cy)
`;
function python(programm, max = 12, { klaenge = [], cm = [300], joystick = [false], boden = ['white'] } = {}) {
  const code = `
${NACHBAU}
log = []
cms, drueckt, boden = [json.loads(x) for x in sys.argv[2:5]]
naechstes = lambda liste: liste.pop(0) if len(liste) > 1 else liste[0]
class Genug(Exception): pass
def merke(*a):
    log.append(a)
    if len(log) >= ${max}: raise Genug()
knopf = {}
ev = types.ModuleType("event"); ev.start = lambda f: f
ev.is_press = lambda n: (lambda f: knopf.setdefault(n, f))
cy.console = types.SimpleNamespace(println=lambda t: None); cy.stop_other = lambda: None
mb = types.ModuleType("mbot2"); mb.straight = lambda *a: merke("straight", *a); mb.turn = lambda *a: merke("turn", *a); mb.EM_stop = lambda *a: merke("stop", *a); mb.drive_speed = lambda *a: merke("räder", *a)
cy.led = types.SimpleNamespace(on=lambda *a: merke("licht", *a))
cy.audio = types.SimpleNamespace(play_until=lambda t: merke("ton", t), stop=lambda: merke("stumm"), play_tone=lambda *a: merke("piep", *a))
cy.controller = types.SimpleNamespace(is_press=lambda k: k == "middle" and naechstes(drueckt))
bu = types.ModuleType("mbuild"); bu.ultrasonic2 = types.SimpleNamespace(get=lambda i: naechstes(cms), play=lambda t: merke("augen", t))
bu.quad_rgb_sensor = types.SimpleNamespace(get_color_sta=lambda k, i: naechstes(boden))
ti.sleep = lambda s: (schlafe(s), merke("sleep", s) if s >= 0.5 else None)
sys.modules.update(event=ev, mbot2=mb, mbuild=bu)
exec(sys.stdin.read(), {})
try: knopf["a"]()
except Genug: pass
print(json.dumps(log))`;
  const werte = [klaenge, cm, joystick, boden].map((w) => JSON.stringify(w));
  return JSON.parse(execFileSync('python3', ['-I', '-c', code, ...werte], { input: pythonAus(programm) }));
}

test('Licht, Ton und „warte bis“ im Python: mit Wörtern und Bildern dasselbe', () => {
  const kette = (bild) => {
    const n = (name) => `${bild ? 'bild_' : ''}${name}`;
    const warteBis = (zeichen, next) => (bild ? b('bild_warte_bis', { ZEICHEN: zeichen }, null, next) : b('warte', { SEKUNDEN: 1, WIE: zeichen }, null, next));
    return programmAus(stand(b(n('licht'), { FARBE: 'blau' }, null, b(n('ton'), { TON: 'miau' }, null,
      warteBis('hand', b(n('licht'), { FARBE: 'aus' }, null,
        warteBis('joystick', warteBis('klatsch1', b(n('ton'), { TON: 'hallo' })))))))));
  };
  // Die Hand ist schon da: Erst weg, dann zählt sie. Der Joystick wird kurz gehalten.
  const sinne = { cm: [12, 300, 300, 12], joystick: [true, false, false, true], klaenge: [[2000, 2030, 90]] };
  for (const bild of [false, true]) {
    assert.deepEqual(python(kette(bild), 20, sinne), [
      ['licht', 0, 0, 0], ['licht', 0, 0, 255], ['ton', 'meow'], ['licht', 0, 0, 0], ['ton', 'hello'], ['stop', 'ALL'],
    ]);
    assert.equal(kurzfassung(kette(bild)), 'Licht blau, Ton Miau, warten auf Hand, Licht aus, warten auf Joystick, warten auf Klatschen, Ton Hallo');
  }
  assert.doesNotMatch(pythonAus(programmAus(quadrat)), /led|audio|mbuild|horche|warte_bis/); // nur, was man braucht
});

// Was hört der Roboter? Gibt [Klatscher, lautester Wert, Ruhe, Uhrzeit].
function horche(klaenge, mal, ms) {
  const code = `${NACHBAU}
exec(sys.stdin.read())
print(json.dumps(horche(${mal}, ${ms}) + [int(uhr)]))`;
  return JSON.parse(execFileSync('python3', ['-I', '-c', code, JSON.stringify(klaenge)], { input: HORCHE }));
}

test('Klatschen: einmal, zweimal, Nachhall, Reden, Motoren, zu langsam', () => {
  const klatsch = (t) => [[t, t + 30, 88], [t + 30, t + 110, 55]]; // laut, dann hallt es nach
  assert.deepEqual(horche(klatsch(1000), 1, 3000).slice(0, 1), [1]);
  assert.ok(horche(klatsch(1000), 1, 3000)[3] < 1050, 'sofort, nicht erst am Ende');
  assert.equal(horche([...klatsch(1000), ...klatsch(1300)], 2, 3000)[0], 2);
  assert.equal(horche([...klatsch(1000), ...klatsch(1180)], 2, 3000)[0], 2);
  assert.equal(horche(klatsch(1000), 2, 3000)[0], 0); // ein Klatschen ist keine zwei, auch nicht mit Nachhall
  assert.equal(horche([...klatsch(1000), ...klatsch(3000)], 2, 5000)[0], 0); // zu weit auseinander
  assert.equal(horche([...klatsch(1550), ...klatsch(1900)], 2, 1200)[0], 2); // das Fenster endet nicht dazwischen
  assert.equal(horche([[500, 2500, 21]], 1, 3000)[0], 0); // Reden
  assert.equal(horche([[0, 250, 95]], 1, 2000)[0], 0); // die eigenen Motoren klingen aus
  assert.equal(horche([[0, 9000, 30], ...klatsch(1500)], 1, 3000)[0], 1); // lauter Raum
  assert.deepEqual(horche([[600, 700, 40]], 1, 1000).slice(0, 3), [0, 40, 3]); // für den Balken
});

// Lässt den Roboter auf einer geraden Strecke suchen. mauer: so weit steht sie vorne.
// streifen: [von, bis, Farbe, wie viele der vier Sensoren sie sehen]. halt: wann Stopp kommt.
// Räder und Sensoren reagieren mit etwas Verzug. Gibt [gefunden, gefahren, Motorbefehle, Töne [ms, Dauer]].
// live: Die App bringt ihm die Suche erst bei, Befehl für Befehl, wie über Bluetooth.
function suche(ziel, tempo, { mauer = 999, streifen = [], abstand = 10, halt = null, kaputt = false, live = false, piept = false, stumm = false, dauert = 0 } = {}) {
  const code = `
import sys, types, json
w = json.loads(sys.argv[1])
uhr = ort = tempo = 0
motor, frueher, toene = [], [0], []
def schlafe(s):
    global uhr, ort
    for i in range(max(1, round(s * 1000))):
        uhr += 1
        ort += 0.34 * tempo / 1000
        frueher.append(ort)
        if uhr == w["halt"]:
            eval(w["stopp"])
            stopp("ALL")
def fahre(l, r):
    global tempo
    assert l == -r
    motor.append(l)
    tempo = l
def stopp(was):
    global tempo
    motor.append("stopp")
    tempo = 0
vorhin = lambda ms: frueher[max(0, len(frueher) - 1 - ms)]
def weite(i):
    schlafe(0.001)
    d = w["mauer"] - vorhin(40)
    return d if d >= 5 else 300
def farbe(k, i):
    if w["kaputt"]: raise RuntimeError("maximum recursion depth exceeded")
    schlafe(0.002)
    for von, bis, name, viele in w["streifen"]:
        if von <= vorhin(10) <= bis and ("L1", "R1", "L2", "R2").index(k) < viele: return name
    return "white"
ti = types.ModuleType("time"); ti.sleep = schlafe
ti.ticks_ms = lambda: uhr; ti.ticks_diff = lambda a, b: a - b
def ton(hoehe, dauer):
    if ${stumm ? 'True' : 'False'}: raise RuntimeError("kein Lautsprecher")
    toene.append([uhr, dauer])
    schlafe(dauer + ${dauert})
cy = types.ModuleType("cyberpi"); cy.audio = types.SimpleNamespace(play_tone=ton)
mb = types.ModuleType("mbot2"); mb.drive_speed = fahre; mb.EM_stop = stopp
bu = types.ModuleType("mbuild"); bu.ultrasonic2 = types.SimpleNamespace(get=weite); bu.quad_rgb_sensor = types.SimpleNamespace(get_color_sta=farbe)
sys.modules.update(time=ti, cyberpi=cy, mbot2=mb, mbuild=bu)
if w["live"]:
    cy.ultrasonic2, cy.quad_rgb_sensor = bu.ultrasonic2, bu.quad_rgb_sensor
    sys.modules["mbuild"] = None
    welt = {"cyberpi": cy}
    for befehl in w["live"]: eval(befehl, welt)
    da = eval('__import__("sys").modules["app"]["fahre_bis"]("${ziel}",${tempo},${abstand},cyberpi${piept ? ',True' : ''})', welt)
else:
    exec(sys.stdin.read())
    da = fahre_bis("${ziel}", ${tempo}, ${abstand}${piept ? ', piept=True' : ''})
print(json.dumps([da, ort, motor] + ([toene] if ${piept ? 'True' : 'toene'} else []) + ([(sys.modules["app"] if w["live"] else globals())["stumm"]] if ${stumm ? 'True' : 'False'} else []) + ([sys.modules["app"].get("fehler")] if w["live"] and da is None else [])))`;
  const quellen = [...(piept ? [PIEPSE] : []), FAHRE_BIS], befehle = quellen.flatMap((q) => { const { stuecke, baue } = lehre(q); return [...stuecke, baue]; });
  const stopp = live ? `${APP}.update(halt=1)` : 'globals().update(halt=1)';
  return JSON.parse(execFileSync('python3', ['-I', '-c', code, JSON.stringify({ mauer, streifen, halt, kaputt, stopp, live: live && befehle })], { input: quellen.join('\n') }));
}
const nahe = (ist, soll, wieviel) => assert.ok(Math.abs(ist - soll) <= wieviel, `${ist} statt ${soll}`);

test('Fahre bis zur Wand: hält bei jedem Tempo im Abstand an, fährt nicht los, wenn sie schon da ist', () => {
  for (const tempo of [30, 50, 80]) {
    for (const abstand of [10, 30]) {
      const [da, weg, motor] = suche('wall', tempo, { mauer: 100, abstand });
      assert.equal(da, true);
      nahe(weg, 100 - abstand, 2.5);
      assert.deepEqual(motor, [tempo, 'stopp']);
    }
  }
  assert.deepEqual(suche('wall', 50, { mauer: 9 }), [true, 0, ['stopp']]);
  const [da, weg] = suche('wall', 80);
  assert.equal(da, false);
  nahe(weg, 200, 3);
});

test('Piepser: Zur Wand hin piept es immer schneller und am Ende lang, der Abstand stimmt trotzdem', () => {
  for (const [tempo, abstand, live] of [[30, 10, false], [50, 30, false], [80, 10, false], [50, 10, true]]) {
    const [da, weg, motor, toene] = suche('wall', tempo, { mauer: 150, abstand, live, piept: true });
    assert.equal(da, true);
    nahe(weg, 150 - abstand, 2.5);
    assert.deepEqual(motor, [tempo, 'stopp']);
    assert.equal(toene.at(-1)[1], 0.6);
    const pausen = toene.slice(0, -1).map(([um], i, alle) => um - alle[i - 1]?.[0]).slice(1);
    assert.ok(pausen.length > 4 && pausen.every((p, i) => !i || p <= pausen[i - 1] + 25), pausen.join());
    assert.ok(pausen[0] > 400 && pausen.at(-1) < 260, pausen.join());
    assert.ok(toene[0][0] > ((150 - abstand - 90) / (0.34 * tempo)) * 900, 'weit weg ist es still');
  }
  // Keine Wand: kein langer Ton. Ohne Piepser: gar keiner.
  const [da, , , toene] = suche('wall', 30, { mauer: 300, piept: true });
  assert.deepEqual([da, toene], [false, []]);
  assert.equal(suche('wall', 50, { mauer: 100 }).length, 3);
});

test('Piepser: Geht der Ton nicht, fährt er trotzdem, und der Grund steht bereit', () => {
  for (const live of [false, true]) {
    const [da, weg, motor, toene, stumm] = suche('wall', 50, { mauer: 100, piept: true, stumm: true, live });
    assert.deepEqual([da, motor, toene], [true, [50, 'stopp'], []]);
    nahe(weg, 90, 1.5);
    assert.match(stumm, /kein Lautsprecher/);
  }
});

test('Piepser: Auch wenn ein Ton viel länger dauert als gedacht, hält er rechtzeitig', () => {
  for (const [tempo, dauert] of [[50, 0.2], [80, 0.2], [50, 0.5]]) {
    const [da, weg, , toene] = suche('wall', tempo, { mauer: 150, piept: true, dauert });
    assert.equal(da, true);
    nahe(weg, 140, 3);
    assert.ok(toene.length > 4);
  }
  // Eine Linie würde er dabei überfahren. Dann sucht er lieber still.
  const [da, weg, , toene] = suche('black', 50, { mauer: 100, streifen: [[60, 62, 'black', 4]], piept: true, dauert: 0.2 });
  assert.deepEqual([da, toene.length], [true, 1]);
  nahe(weg, 61, 1.5);
});

test('Piepser: Vor einer Wand übersieht er weder Linie noch Farbe', () => {
  for (let ab = 60; ab < 70; ab++) {
    const [da, weg, motor, toene] = suche('black', 80, { mauer: 100, streifen: [[ab, ab + 2, 'black', 4]], piept: true, dauert: 0.03 });
    assert.equal(da, true, `Linie bei ${ab} cm`);
    nahe(weg, ab + 1, 1.5);
    assert.deepEqual(motor, [30, 'stopp']); // langsam, denn beim Piepen sieht er nichts
    assert.ok(toene.length > 5 && toene.every(([, dauer]) => dauer === 0.05), 'an der Linie kein langer Ton');
  }
  assert.equal(suche('color', 50, { mauer: 100, streifen: [[60, 65, 'red', 4]], piept: true, live: true })[0], true);
});

// Führt „drehe, bis frei“ oder „folge meiner Hand“ aus. sicht: Python für das, was der Sensor
// vorne misst, aus der Uhr (ms), der Richtung (Grad) und dem Weg (cm). Unter 5 cm misst er
// nichts, wie der echte, und bei -1 fällt er aus. Gibt [Antwort, Grad, cm, Motorbefehle [links, rechts], Uhr, Abstände, Töne [ms, Dauer]].
function vorne(aufruf, sicht, { halt = null, live = false, piept = false } = {}) {
  const quellen = [...(piept ? [PIEPSE] : []), aufruf.startsWith('folge') ? FOLGE : DREHE_BIS];
  const befehle = quellen.flatMap((q) => { const { stuecke, baue } = lehre(q); return [...stuecke, baue]; });
  const code = `
import sys, types, json, math
w = json.loads(sys.argv[1])
uhr = grad = ort = l = r = 0
motor, frueher, abstaende, toene = [], [300], [], []
sicht = eval("lambda uhr, grad, ort: " + w["sicht"])
def schlafe(s):
    global uhr, grad, ort
    for i in range(max(1, round(s * 1000))):
        uhr += 1
        ort += 0.34 * (l - r) / 2 / 1000
        grad += math.degrees(0.34 * (l + r) / 11.7) / 1000
        d = sicht(uhr, grad, ort)
        abstaende.append(d)
        frueher.append(d if d >= 5 or d < 0 else 300)
        if uhr == w["halt"]:
            eval(w["stopp"])
            stopp("ALL")
def fahre(a, b):
    global l, r
    motor.append([a, b])
    l, r = a, b
def stopp(was): fahre(0, 0)
def weite(i):
    schlafe(0.001)
    d = frueher[max(0, len(frueher) - 41)]
    if d < 0: raise RuntimeError("kein Sensor")
    return d
ti = types.ModuleType("time"); ti.sleep = schlafe
ti.ticks_ms = lambda: uhr; ti.ticks_diff = lambda a, b: a - b
cy = types.ModuleType("cyberpi"); cy.ultrasonic2 = types.SimpleNamespace(get=weite)
def ton(hoehe, dauer):
    toene.append([uhr, dauer])
    schlafe(dauer)
cy.audio = types.SimpleNamespace(play_tone=ton)
mb = types.ModuleType("mbot2"); mb.drive_speed = fahre; mb.EM_stop = stopp
sys.modules.update(time=ti, cyberpi=cy, mbot2=mb, mbuild=None if w["live"] else cy)
if w["live"]:
    welt = {"cyberpi": cy}
    for befehl in w["live"]: eval(befehl, welt)
    da = eval('__import__("sys").modules["app"]["%s"](%s,cyberpi${piept ? ',True' : ''})' % tuple(w["aufruf"][:-1].split("(")), welt)
else:
    exec(sys.stdin.read())
    da = eval(w["aufruf"])
print(json.dumps([da, grad, ort, motor, uhr, abstaende[::50], toene]))`;
  const stopp = live ? `${APP}.update(halt=1)` : 'globals().update(halt=1)';
  return JSON.parse(execFileSync('python3', ['-I', '-c', code, JSON.stringify({ aufruf, sicht, halt, stopp, live: live && befehle })], { input: quellen.join('\n'), timeout: 20000 }));
}

test('Drehe, bis frei ist: an der Wand vorbei, in beide Richtungen, nicht in enge Lücken, höchstens einmal herum', () => {
  // Vorne ist eine Wand. Ab 45 Grad ist sie zu schräg, dann kommt kein Echo mehr.
  const wand = '20 / math.cos(math.radians(grad)) - 10 if abs(grad) < 45 else 300';
  for (const live of [false, true]) {
    const [da, grad, cm, motor] = vorne('drehe_bis(1)', wand, { live });
    assert.deepEqual([da, cm, motor], [true, 0, [[20, 20], [0, 0]]]);
    nahe(grad, 88, 6); // an der Wand entlang, nicht schräg hinein
  }
  nahe(vorne('drehe_bis(-1)', wand)[1], -88, 6);
  assert.deepEqual(vorne('drehe_bis(1)', '45').slice(0, 4), [true, 0, 0, [[0, 0]]]); // schon frei
  assert.deepEqual(vorne('drehe_bis(1)', '12 if 200 < uhr < 240 else 300').slice(0, 2), [true, 0]); // nur eine Störung
  const [da, grad] = vorne('drehe_bis(1)', '30');
  assert.equal(da, false);
  nahe(grad, 400, 8);
  // Durch die Lücke bei 90 Grad passt er nicht, erst hinter 180 Grad ist Platz.
  nahe(vorne('drehe_bis(1)', '300 if 80 < grad < 105 or grad > 180 else 15')[1], 223, 6);
  // Der Platz wächst langsam: Ab 40 cm zählt er, dann dreht er noch das Stück für seine Breite.
  nahe(vorne('drehe_bis(1)', '15 + grad')[1], 25 + 40, 6);
});

test('Drehe, bis frei ist: Stopp hält ihn an, ein Sensorfehler lässt ihn stehen', () => {
  for (const live of [false, true]) {
    const [da, grad, , motor, uhr] = vorne('drehe_bis(1)', '15', { halt: 1000, live });
    assert.equal(da, false);
    assert.ok(grad < 60 && uhr < 1300 && motor.at(-1).join() === '0,0', `${grad} Grad, ${uhr} ms`);
    assert.deepEqual(vorne('drehe_bis(1)', '-1 if uhr > 900 else 15', { live })[0], null);
  }
});

test('Folge meiner Hand: vor und zurück im gleichen Abstand, bis sie weg ist', () => {
  // Die Hand ist erst da, geht 60 cm weg, wartet, kommt 30 cm zurück und verschwindet nach 14 Sekunden.
  const hand = '15 + min(60, max(0, uhr - 1000) * 0.012) - min(30, max(0, uhr - 8000) * 0.012) - ort if uhr < 14000 else 300';
  for (const live of [false, true]) {
    const [da, grad, cm, motor, uhr, abstaende] = vorne(live ? 'folge(3000)' : 'folge()', hand, { live });
    assert.deepEqual([da, grad], [true, 0]);
    nahe(cm, 30, 4);
    assert.ok(uhr > 15000 && uhr < 16000, `${uhr} ms`);
    const dabei = abstaende.filter((d) => d < 300);
    assert.ok(Math.min(...dabei) > 7 && Math.max(...dabei) < 28, `${Math.min(...dabei)} bis ${Math.max(...dabei)} cm`);
    assert.ok(motor.some(([l]) => l > 0) && motor.some(([l]) => l < 0) && motor.every(([l, r]) => l === -r && Math.abs(l) <= 80));
  }
});

test('Folge meiner Hand: zu nah, Aussetzer, keine Hand, Wand statt Hand, Stopp', () => {
  // Die Hand kommt schnell bis auf 3 cm heran: Da misst der Sensor nichts mehr, er weicht trotzdem zurück.
  const [, , zurueck, , , abstaende] = vorne('folge()', 'max(3, 15 - uhr * 0.03) - ort if uhr < 4000 else 300');
  assert.ok(zurueck < -6, `${zurueck} cm`);
  assert.ok(abstaende[60] > 9, `${abstaende[60]} cm`);
  // Alle 300 ms fehlt für 100 ms das Echo: Er fährt trotzdem ohne Halt.
  const [, , cm, motor] = vorne('folge()', '(300 if uhr % 300 < 100 else 30 + uhr * 0.01 - ort) if uhr < 4000 else 300');
  assert.ok(cm > 35, `${cm} cm`);
  assert.equal(motor.filter(([l]) => l === 0).length, 2); // einmal, wenn sie weg ist, und das EM_stop am Ende
  // Keine Hand: live fragt die App nach 3 Sekunden wieder, hochgeladen wartet er, bis eine kommt.
  const [da, , weg, , uhr] = vorne('folge(3000)', '300');
  assert.deepEqual([da, weg], [false, 0]);
  nahe(uhr, 3200, 100);
  assert.equal(vorne('folge()', '15 - ort if 9000 < uhr < 9500 else 300')[0], true);
  // Eine Wand geht nie weg: nach einer Minute ist Schluss.
  nahe(vorne('folge()', '20 - ort')[4], 60300, 400);
  const [, , , halt, um] = vorne('folge()', '35 + uhr * 0.02 - ort', { halt: 1500 });
  assert.ok(um < 1800 && halt.at(-1).join() === '0,0');
  assert.equal(vorne('folge()', '-1')[0], null);
});

test('Folge meiner Hand mit Piepser: schneller, je näher sie ist, und er bleibt trotzdem dran', () => {
  // Die Hand geht mit 20 cm in der Sekunde 40 cm weg und bleibt dann stehen.
  const hand = '15 + min(40, max(0, uhr - 1000) * 0.02) - ort if uhr < 6000 else 300';
  const hoechstens = (abstaende) => Math.max(...abstaende.filter((d) => d < 300)), [, , , , , ohne, still] = vorne('folge()', hand);
  assert.deepEqual(still, []);
  for (const live of [false, true]) {
    const [da, , cm, , , abstaende, toene] = vorne(live ? 'folge(3000)' : 'folge(piept=True)', hand, { live, piept: true });
    assert.equal(da, true);
    nahe(cm, 40, 4);
    nahe(hoechstens(abstaende), hoechstens(ohne), 1);
    const um = (von, bis) => toene.filter(([t]) => t >= von && t < bis).length;
    assert.ok(um(0, 1000) > um(1500, 2500) && um(1500, 2500) > 1, `${um(0, 1000)} und ${um(1500, 2500)} Töne`);
    assert.equal(um(6200, 9000), 0, 'ohne Hand ist es still');
  }
});

// Live: Was macht der Roboter mit einem Plan aus js/schleife.js? MICROPYTHON=pfad prüft es in 1.11.
const TAKT = 8;
function selbst(plan, sicht = '300', { halt = 0, streifen = [], kaputt = false, tonlast = 7, paare = S.VIELE } = {}) {
  const befehle = [...Object.entries({ ...S.messer(paare), ...plan.merke }).map(([name, wert]) => S.merke(name, wert)), S.setze(plan.start), plan.lauf];
  for (const c of befehle) assert.ok(Buffer.byteLength(c) <= S.MAX_BEFEHL && !/import|exec/.test(c), c);
  const welt = JSON.stringify({ befehle, sicht, halt, streifen, kaputt, tonlast, stopp: ['mbot2.EM_stop("ALL")', S.HALT] });
  const datei = new URL('schleife.py', import.meta.url).pathname, micro = process.env.MICROPYTHON;
  const e = JSON.parse(execFileSync(micro ?? 'python3', [...(micro ? ['-X', 'heapsize=64m'] : ['-I']), datei], { input: welt, encoding: 'utf8' }));
  return { ...e, da: e.runde !== null && e.runde < plan.runden - 1, fahrt: e.motor.map(([l, r]) => `${l},${r}`) };
}
const zurWand = (mehr) => S.bisZiel({ tempo: 50, abstand: 10, takt: TAKT, ton: 57, ...mehr });

test('Live zur Wand: fährt in einem Zug durch, auch mit Piepser, und hält im richtigen Abstand', () => {
  for (const tempo of [30, 50, 80]) {
    for (const [piept, abstand, ton] of [[false, 10, 57], [true, 10, 57], [true, 30, 57], [true, 10, 300]]) {
      const { da, cm, fahrt, toene } = selbst(zurWand({ tempo, piept, abstand, ton }), '130 - ort', { tonlast: ton - 50 });
      assert.equal(da, true);
      nahe(cm, 130 - abstand, 3);
      assert.deepEqual(fahrt, [`${tempo},-${tempo}`, '0,0'], 'kein Halt unterwegs');
      if (!piept) { assert.deepEqual(toene, []); continue; }
      const pausen = toene.map(([um], i) => um - toene[i - 1]?.[0]).slice(1);
      assert.ok(pausen.length > 3 && pausen.every((p, i) => !i || p <= pausen[i - 1] + 40), pausen.join());
      assert.ok(toene[0][0] > (130 - abstand - 95) / (0.34 * tempo) * 1000, 'weit weg ist es still');
    }
  }
  // Misst der Sensor so langsam, dass es nur für ein Paar je Runde reicht, hält er auch.
  const wenig = selbst(zurWand({ takt: 2, piept: true }), '130 - ort', { paare: S.WENIGE });
  assert.ok(wenig.da && wenig.fahrt.length === 2);
  nahe(wenig.cm, 120, 3);
  const schonDa = selbst(zurWand({ piept: true }), '9');
  assert.ok(schonDa.da && schonDa.cm < 1);
  assert.equal(selbst(zurWand({ tempo: 80 })).da, false); // nichts da: hält trotzdem irgendwann an
  const halt = selbst(zurWand({ piept: true }), '130 - ort', { halt: 1000 });
  assert.ok(halt.cm < 18 && halt.uhr < 1100 && halt.fahrt.at(-1) === '0,0' && halt.fahrt.filter((f) => f !== '0,0').length === 1);
  const aus = selbst(zurWand({}), '-1');
  assert.deepEqual([aus.fahrt, aus.fehler], [[], 'kein Sensor']); // ohne Sensor fährt er gar nicht erst los
});

test('Live zur Linie oder Farbe: auch schmal, nicht auf der alten, nicht bei Störungen', () => {
  const linie = [40, 42, 'black', 4], zu = (sieht, streifen, mehr) => selbst(zurWand({ sieht, takt: TAKT, ...mehr }), '90 - ort', { streifen });
  for (const [tempo, piept] of [[30, true], [30, false], [50, false]]) {
    const { da, cm, fahrt, toene } = zu('black', [linie], { tempo, piept });
    assert.ok(da && cm >= 40 && cm <= 42.5, `hält auf der Linie: ${cm}`);
    assert.deepEqual(fahrt, [`${tempo},-${tempo}`, '0,0']);
    assert.equal(toene.length > 3, piept);
  }
  nahe(zu('black', [[-1, 1, 'black', 4], linie]).cm, 41, 1.5); // Er steht schon auf einer.
  nahe(zu('color', [[-1, 4, 'red', 4], [20, 22, 'black', 4], [30, 36, 'purple', 4], [40, 45, 'blue', 4]]).cm, 41, 1.5);
  for (const streifen of [[[30, 60, 'red', 1]], [[30, 30.05, 'red', 4]], [[-10, 999, 'red', 4]]]) assert.equal(zu('red', streifen).da, false);
  const aus = selbst(zurWand({ sieht: 'red' }), '300', { kaputt: true });
  assert.deepEqual([aus.fahrt, aus.fehler], [[], 'maximum recursion depth exceeded']);
});

test('Live drehen, bis frei ist: an der Wand vorbei, höchstens einmal herum, Stopp', () => {
  const wand = '15 if abs(grad) < 45 else 300';
  for (const sinn of [1, -1]) {
    const { da, grad, fahrt } = selbst(S.bisFrei({ sinn, takt: TAKT }), wand);
    assert.equal(da, true);
    nahe(grad, 85 * sinn, 8);
    assert.deepEqual(fahrt, [`${20 * sinn},${20 * sinn}`, '0,0']);
  }
  const eng = selbst(S.bisFrei({ sinn: 1, takt: TAKT }), '30');
  assert.equal(eng.da, false);
  nahe(eng.grad, 400, 8);
  const halt = selbst(S.bisFrei({ sinn: 1, takt: TAKT }), '15', { halt: 1000 });
  assert.ok(halt.grad < 70 && halt.uhr < 1100 && halt.fahrt.at(-1) === '0,0');
});

test('Live der Hand nach: gleitet ohne Ruckeln, auch mit Piepser und wenn das Echo kurz fehlt', () => {
  for (const piept of [false, true]) {
    const plan = S.derHandNach({ piept, takt: TAKT });
    for (const aus of ['0', 'uhr % 900 < 300']) {
      for (const v of [3, 8, 15]) {
        const { da, cm, motor, toene, abstaende } = selbst(plan, `(300 if ${aus} else 15 + max(0, uhr - 500) * ${v / 1000} - ort) if uhr < 6000 else 300`);
        assert.equal(da, true);
        nahe(cm, 5.5 * v, 2 + v / 2);
        const dabei = motor.filter(([, , um]) => um > 2000 && um < 6000).map(([l]) => l), was = `${v} cm/s: ${dabei}`;
        assert.ok(dabei.every((l) => l > 0), `hält nicht an, ${was}`);
        assert.ok(motor.every(([l, r], i) => l === -r && Math.abs(l) <= 80 && (!i || i === motor.length - 1 || Math.abs(l - motor[i - 1][0]) <= 2)), `nie sprunghaft, ${was}`);
        assert.ok(Math.max(...abstaende.filter((d) => d < 300)) < 35);
        assert.equal(toene.length > 6, piept, `${toene.length} Töne`);
        const pausen = toene.map(([um], i) => um - toene[i - 1]?.[0]).slice(1);
        assert.ok(pausen.every((p) => p >= 120), `keine Doppeltöne: ${pausen}`);
      }
    }
    // Zu nah: Die Hand kommt schnell bis auf 3 cm heran, er weicht zurück. Eine Wand geht nie
    // weg: nach etwa einer Minute ist Schluss. Steht die Hand still, steht auch er.
    assert.ok(selbst(plan, 'max(3, 15 - uhr * 0.03) - ort if uhr < 4000 else 300').cm < -6);
    const still = selbst(plan, '20 - ort');
    assert.ok(still.uhr > 55000 && still.uhr < 90000, `${still.uhr} ms`);
    assert.ok(still.motor.filter(([, , um]) => um > 3000).length <= 2, `zittert nicht: ${JSON.stringify(still.motor.slice(-8))}`);
    const halt = selbst(plan, '35 + uhr * 0.02 - ort', { halt: 1500 });
    assert.ok(halt.uhr < 1600 && halt.fahrt.at(-1) === '0,0');
  }
});

test('Fahre bis zur Linie oder Farbe: auch schmal und schnell, nicht auf der alten, nicht bei Störungen', () => {
  const linie = [40, 42, 'black', 4];
  for (const tempo of [30, 50, 80]) {
    const [da, weg, motor] = suche('black', tempo, { streifen: [linie] });
    assert.equal(da, true);
    assert.ok(weg >= 40 && weg <= 42.5, `hält auf der Linie: ${weg}`);
    assert.deepEqual(motor, [Math.min(tempo, 50), 'stopp']);
  }
  nahe(suche('black', 50, { streifen: [[-1, 1, 'black', 4], linie] })[1], 41, 1.5); // Er steht schon auf einer.
  nahe(suche('red', 50, { streifen: [linie, [60, 66, 'red', 4]] })[1], 61, 1.5); // andere Farben zählen nicht
  assert.equal(suche('red', 50, { streifen: [[30, 60, 'red', 1]] })[0], false); // nur ein Sensor am Rand
  assert.equal(suche('blue', 50, { streifen: [[30, 30.05, 'blue', 4]] })[0], false); // ein Flackern
  assert.equal(suche('black', 50, { streifen: [[-10, 999, 'black', 4]] })[0], false); // dunkler Boden
});

test('Fahre bis zu einer Farbe: Die nächste der vier, Schwarz und Weiß zählen nicht', () => {
  for (const farbe of ['red', 'yellow', 'green', 'blue']) {
    const [da, weg, motor] = suche('color', 80, { streifen: [[20, 22, 'black', 4], [30, 36, 'purple', 4], [40, 45, farbe, 4]] });
    assert.equal(da, true);
    assert.ok(weg >= 40 && weg <= 43, `hält gut darauf: ${weg}`);
    assert.deepEqual(motor, [50, 'stopp']);
  }
  nahe(suche('color', 50, { streifen: [[-1, 4, 'red', 4], [40, 45, 'blue', 4]] })[1], 41, 1.5); // Auf Rot steht er schon.
  assert.equal(suche('color', 50, { streifen: [[30, 60, 'red', 1]] })[0], false);
  assert.equal(suche('color', 50, { streifen: [[30, 30.05, 'blue', 4]] })[0], false);
  assert.deepEqual(suche('color', 50, { kaputt: true }), [null, 0, ['stopp']]);
});

test('Fahre bis: Stopp beendet die Suche, ein Sensorfehler lässt ihn stehen', () => {
  const [da, weg, motor] = suche('wall', 50, { halt: 1000 });
  assert.equal(da, false);
  nahe(weg, 17, 1);
  assert.equal(motor.filter((m) => m !== 'stopp').length, 1, 'danach fährt er nicht wieder los');
  assert.deepEqual(suche('black', 50, { kaputt: true }), [null, 0, ['stopp']]);
});

test('Beibringen: Jeder Befehl ist kurz genug für den Roboter, danach sucht er live wie im hochgeladenen Programm', () => {
  for (const code of [HORCHE, PIEPSE, FAHRE_BIS, DREHE_BIS, FOLGE, SIEHT]) {
    const { stuecke, baue } = lehre(code);
    for (const befehl of [...stuecke, baue]) assert.ok(Buffer.byteLength(befehl) <= MAX_SKRIPT, befehl);
    assert.ok(stuecke.length <= 10, `${stuecke.length} Stücke`);
  }
  assert.throws(() => skript('x'.repeat(MAX_SKRIPT + 1)), /Zu lang/); // sonst verschwände er spurlos
  assert.equal(skript('x'.repeat(MAX_SKRIPT)).length, MAX_SKRIPT + 12);
  assert.deepEqual(suche('wall', 50, { mauer: 100, live: true }), suche('wall', 50, { mauer: 100 }));
  const bunt = { streifen: [[-1, 4, 'red', 4], [40, 45, 'blue', 4]] };
  assert.deepEqual(suche('color', 50, { ...bunt, live: true }), suche('color', 50, bunt));
  assert.deepEqual(suche('wall', 50, { halt: 1000, live: true }), suche('wall', 50, { halt: 1000 }));
  const [da, weg, , fehler] = suche('black', 50, { kaputt: true, live: true });
  assert.deepEqual([da, weg], [null, 0]);
  assert.match(fehler, /maximum recursion depth/); // steht dann im Protokoll
});

test('Fahre bis im Programm: mit Wörtern und Bildern dasselbe, nur was man braucht', () => {
  const kette = (vorne, abstand) => programmAus(stand(b(`${vorne}fahre_bis`, { ZIEL: 'wand', ...abstand }, null, b(`${vorne}fahre_bis`, { ZIEL: 'linie', ...abstand }, null, b(`${vorne}fahre_bis`, { ZIEL: 'rot', ...abstand })))));
  for (const p of [kette('', { ABSTAND: 10 }), kette('bild_')]) {
    assert.ok(tutWas(p));
    assert.equal(kurzfassung(p), 'bis zur Wand, bis zur Linie, bis Rot');
    assert.match(pythonAus(p), /\n    fahre_bis\("wall", tempo, 10\)\n    fahre_bis\("black", tempo\)\n    fahre_bis\("red", tempo\)\n/);
    assert.doesNotMatch(pythonAus(p), /horche|warte_bis|\nimport mbuild/);
  }
  assert.match(pythonAus(kette('', { ABSTAND: 35 })), /fahre_bis\("wall", tempo, 35\)/);
  assert.doesNotMatch(pythonAus(programmAus(quadrat)), /fahre_bis/);
  assert.deepEqual(zieleIn(programmAus(stand(immer(b('bild_fahre_bis', { ZIEL: 'rot' }, null, b('wiederhole', { MAL: 2 }, b('bild_fahre_bis', { ZIEL: 'wand' }), b('bild_fahre_bis', { ZIEL: 'rot' }))))))), ['rot', 'wand']);
});

test('Fahre bis zu einer Farbe im Programm: mit Wörtern und Bildern dasselbe', () => {
  for (const [typ, mehr] of [['fahre_bis', { ABSTAND: 10 }], ['bild_fahre_bis', {}]]) {
    const p = programmAus(stand(b(typ, { ZIEL: 'farbe', ...mehr })));
    assert.equal(kurzfassung(p), 'bis zu einer Farbe');
    assert.match(pythonAus(p), /\n    fahre_bis\("color", tempo\)\n/);
    assert.deepEqual(zieleIn(p), ['farbe']);
  }
  assert.ok(BUNT.every((z) => Object.hasOwn(OB, z)), 'Nach jeder dieser Farben kann „wenn“ fragen.');
});

test('Übungsplatz mit bunten Seiten: Beim Abbiegen kommt eine andere Farbe, „wenn“ erkennt sie', async () => {
  const signal = new AbortController().signal;
  const platz = Object.assign(Object.create(Platz.prototype), { zeichne() {}, bewege: async (_, __, setze) => setze(1) });
  const worauf = async () => {
    const da = [];
    for (const z of BUNT) if (await platz.sieht(z, 30, signal)) da.push(z);
    return da.join();
  };
  // biege: { Farbe: Grad }. Gibt zurück, was er nacheinander findet.
  const fahrt = async (programm, biege, n) => {
    platz.stelleAuf(programm);
    const gefunden = [];
    for (let i = 0; i < n; i++) {
      if (!await platz.fahreBis('farbe', 50, 10, signal)) { gefunden.push('nichts'); break; }
      gefunden.push(await worauf());
      assert.ok([platz.x, platz.y].every((w) => Math.abs(w / 20 - Math.round(w / 20)) < 1e-6), 'mitten in einem Feld');
      await platz.drehe(biege[gefunden.at(-1)] ?? biege.sonst ?? 0, 50, signal);
    }
    return gefunden.join(' ');
  };
  const bis = { tut: 'fahre_bis', ziel: 'farbe' }, frage = (ob) => ({ tut: 'wenn', ob, dann: [], sonst: [] });
  assert.equal(await fahrt([bis], { sonst: 90 }, 6), 'rot gelb gruen gelb rot gelb'); // immer im Kreis
  assert.equal(platz.streifen.length, 4);
  assert.ok(platz.rand < 70, 'am Anfang ist nur das erste Viereck im Bild');
  assert.match(await fahrt([bis, frage('blau'), frage('gruen')], { blau: 90, gruen: -90 }, 5), /^blau gruen /);
  assert.match(await fahrt([bis, frage('rot'), frage('blau')], { rot: -90, blau: 90 }, 5), /^rot blau blau /);
  assert.equal(await fahrt([bis], {}, 9), 'rot gelb gruen blau nichts'); // geradeaus jede einmal
  // Mit Linie und Wand steht alles beieinander.
  platz.stelleAuf([bis, { tut: 'fahre_bis', ziel: 'linie' }, { tut: 'fahre_bis', ziel: 'wand' }]);
  assert.deepEqual([platz.streifen.map((s) => s.innen), platz.mauer, platz.rand], [[48, 68, 88], 120, 127]);
  assert.ok(await platz.fahreBis('linie', 50, 10, signal) && await platz.fahreBis('farbe', 50, 10, signal) && await platz.fahreBis('wand', 50, 10, signal));
  assert.equal(platz.y, -100);
});

test('Übungsplatz: Der Roboter findet Wand und Streifen, hält mitten im Feld und stößt an', async () => {
  const signal = new AbortController().signal;
  const platz = Object.assign(Object.create(Platz.prototype), { zeichne() {}, bewege: async (_, __, setze) => setze(1) });
  const wo = () => [platz.x, platz.y].map((n) => Math.round(n) + 0);
  const bis = (ziel, abstand = 10) => platz.fahreBis(ziel, 50, abstand, signal);
  const baue = (...ziele) => platz.stelleAuf(ziele.map((ziel) => ({ tut: 'fahre_bis', ziel })));
  baue('wand');
  assert.ok(await bis('wand'));
  assert.deepEqual(wo(), [0, -40]);
  await platz.drehe(90, 50, signal);
  assert.ok(await bis('wand', 30));
  assert.deepEqual(wo(), [20, -40]);
  await platz.fahre(100, 50, signal); // Durch die Mauer kommt er nicht, auch nicht rückwärts.
  assert.deepEqual(wo(), [50, -40]);
  await platz.fahre(-200, 50, signal);
  assert.deepEqual(wo(), [-50, -40]);
  baue('rot', 'linie', 'wand');
  assert.ok(await bis('rot'));
  assert.deepEqual(wo(), [0, -40]);
  assert.ok(await bis('linie'));
  assert.deepEqual(wo(), [0, -60]);
  assert.ok(await bis('wand'));
  assert.deepEqual(wo(), [0, -80]);
  assert.ok(!await bis('rot'), 'nach außen kommt kein Rot mehr');
  baue('linie');
  assert.ok(await bis('linie'));
  await platz.drehe(135, 50, signal);
  assert.ok(await bis('linie'), 'von der Linie weg findet er die nächste');
  assert.ok(!await bis('linie'));
  assert.ok(Math.hypot(...wo()) > 100, 'ohne Mauer fährt er einfach weiter');
});

test('Drehe bis frei, Piepser, folgen und Augen im Programm: mit Wörtern und Bildern dasselbe', () => {
  const kette = (bild) => {
    const n = (name) => `${bild ? 'bild_' : ''}${name}`, mit = (felder) => (bild ? {} : felder);
    return programmAus(stand(b(n('augen'), { AUGEN: 'froh' }, null, b(n('piepser'), { AN: 'an' }, null, b(n('fahre_bis'), { ZIEL: 'wand', ...mit({ ABSTAND: 10 }) }, null,
      b(n('drehe_bis'), { WOHIN: 'links' }, null, b(n('folge'))))))));
  };
  assert.deepEqual(kette(true).map(({ id, ...s }) => s), kette(false).map(({ id, ...s }) => s));
  // Etwas ist immer 8 cm vor ihm: Er ist schon da, findet beim Drehen nichts und weicht dann zurück.
  // Beim Einschalten piept er einmal, vor der Hand viele Male. Hier steht nur das erste.
  assert.deepEqual(python(kette(true), 2000, { cm: [8] }).filter((z, i, alle) => z[2] !== 0.05 || alle[i - 1][2] !== 0.05), [
    ['augen', 'happy'], ['piep', 880, 0.05], ['stop', 'ALL'], ['piep', 880, 0.6], ['räder', -20, -20], ['stop', 'ALL'], ['räder', -42, 42], ['piep', 880, 0.05], ['stop', 'ALL'], ['stop', 'ALL'],
  ]);
  assert.ok(tutWas(kette(true)));
  assert.equal(kurzfassung(kette(true)), 'Augen Froh, Piepser an, bis zur Wand, links, bis frei ist, der Hand folgen');
  assert.match(pythonAus(kette(false)), /\nimport mbuild\n[^]*\n    piepser = False\n    mbuild[^]*\n    piepser = True\n    piepse\(0\)\n    fahre_bis\("wall", tempo, 10, piept=piepser\)\n    drehe_bis\(-1\)\n    folge\(piept=piepser\)\n[^]*cyberpi\.audio\.stop\(\)/);
  assert.doesNotMatch(pythonAus(programmAus(stand(b('fahre_bis', { ZIEL: 'wand', ABSTAND: 10 })))), /def (drehe_bis|folge|piepse)|piept=piepser|audio\.stop/);
  assert.deepEqual(zieleIn(kette(true)), ['wand']);
  assert.deepEqual(spurVon(kette(true)).map((p) => p.map((x) => Math.round(x) + 0)), [[0, 0], [0, -40], [-40, -40]]);
});

test('Piepser im Programm: Er gilt, bis man ihn umlegt, auch in Schleifen, und allein ist er noch kein Programm', () => {
  const wand = (next) => b('fahre_bis', { ZIEL: 'wand', ABSTAND: 20 }, null, next), piepser = (AN, next) => b('piepser', { AN }, null, next);
  const p = programmAus(stand(piepser('an', b('wiederhole', { MAL: 2 }, wand(piepser('aus', wenn('wand', b('fahre_bis', { ZIEL: 'rot', ABSTAND: 10 }))))))));
  assert.match(pythonAus(p), /\n    piepser = False\n    piepser = True\n    piepse\(0\)\n    for runde in range\(2\):\n        fahre_bis\("wall", tempo, 20, piept=piepser\)\n        piepser = False\n        if sieht\("wall", 30\):\n            fahre_bis\("red", tempo, piept=piepser\)\n/);
  assert.ok(!tutWas(programmAus(stand(piepser('an')))) && tutWas(p));
  // Zweimal steht er schon an der Wand. Der lange Ton kommt nur beim ersten Mal.
  assert.deepEqual(python(programmAus(stand(piepser('an', wand(piepser('aus', wand()))))), 20, { cm: [8] }), [
    ['piep', 880, 0.05], ['stop', 'ALL'], ['piep', 880, 0.6], ['stop', 'ALL'], ['stop', 'ALL'],
  ]);
});

test('Aus „parke ein“ wird Piepser an, fahre bis zur Wand, Piepser aus, auch in Schleifen und losen Blöcken', () => {
  for (const [v, felder] of [['', { ABSTAND: 25 }], ['bild_', {}]]) {
    const alt = stand(b(`${v}parke`, felder, null, b(`${v}wiederhole`, { MAL: 2 }, b(`${v}parke`, felder), b(`${v}folge`))));
    alt.blocks.blocks.push({ ...b(`${v}parke`, felder), id: 'lose', x: 300, y: 90 });
    assert.ok(!istLesbar(alt));
    const vorher = JSON.stringify(alt), neu = erneuere(alt);
    assert.equal(JSON.stringify(alt), vorher, 'der alte Stand bleibt, wie er ist');
    assert.ok(istLesbar(neu));
    assert.equal(kurzfassung(programmAus(neu)), 'Piepser an, bis zur Wand, Piepser aus, 2 × (Piepser an, bis zur Wand, Piepser aus), der Hand folgen');
    assert.equal(programmAus(neu)[1].abstand, v ? 10 : 25);
    const lose = neu.blocks.blocks.at(-1);
    assert.deepEqual([lose.type, lose.id, lose.x, lose.y], [`${v}piepser`, 'lose', 300, 90]);
    // So kommt es auch aus dem Speicher, mit den früheren Versionen, und nichts gilt als beschädigt.
    const ablage = new Map([['roboter-fahrschule.v1', JSON.stringify({ aktuell: 'p1', programme: [{ id: 'p1', name: 'Garage', art: v ? 'bilder' : 'woerter', stand: alt, versionen: [{ zeit: 1, anlass: 'gestartet', stand: alt }] }] })]]);
    const speicher = new Speicher({ beispiel: quadrat, ablage: { getItem: (k) => ablage.get(k) ?? null, setItem: (k, w) => ablage.set(k, w) } });
    assert.deepEqual([speicher.schaden, speicher.aktuell.name, speicher.aktuell.stand, speicher.aktuell.versionen[0].stand], [null, 'Garage', neu, neu]);
  }
  const heil = stand(b('folge'));
  assert.equal(erneuere(heil), heil);
  assert.equal(erneuere(undefined), undefined);
  for (const type of ['parke', 'warte_bis', 'immer']) assert.doesNotThrow(() => erneuere({ blocks: { blocks: [null, `"type":"${type}"`, { type }] } }));
});

test('Alte Blöcke „für immer“, „warte, bis“ und „drehe, bis … cm frei“ werden zu den neuen und tun dasselbe', () => {
  const alt = stand(b('warte_bis', { ZEICHEN: 'klatsch2' }, null, b('warte', { SEKUNDEN: 3 }, null, b('wiederhole', { MAL: 7 }, b('drehe_bis', { WOHIN: 'links', FREI: 70 }),
    wenn('wand', b('warte_bis', { ZEICHEN: 'hand' }), null, b('immer', {}, b('immer', {}, b('fahre', { WOHIN: 'vor', CM: 20 }))))))));
  alt.blocks.blocks.push({ ...b('immer', {}, b('warte_bis', { ZEICHEN: 'joystick' })), id: 'lose', x: 300, y: 90 });
  assert.ok(!istLesbar(alt));
  const vorher = JSON.stringify(alt), neu = erneuere(alt);
  assert.equal(JSON.stringify(alt), vorher);
  assert.doesNotMatch(JSON.stringify(neu), /"type":"(immer|warte_bis)"|FREI/);
  assert.ok(istLesbar(neu));
  assert.equal(kurzfassung(programmAus(neu)), 'warten auf 2 × Klatschen, 3 s warten, 7 × (links, bis frei ist), wenn Wand (warten auf Hand), immer (immer (20 cm vor))');
  const lose = neu.blocks.blocks.at(-1);
  assert.deepEqual([lose.type, lose.id, lose.x, lose.y, lose.fields.WIE, lose.inputs.DRIN.block.fields.WIE], ['wiederhole', 'lose', 300, 90, 'immer', 'joystick']);
  assert.deepEqual(erneuere(neu), neu);
  // Aus dem Speicher, aus einer früheren Version und aus einer Sicherung
  const daten = JSON.stringify({ app: 'roboter-fahrschule', fassung: 1, aktuell: 'p1', programme: [{ id: 'p1', name: 'Alt', art: 'woerter', geaendert: 1, stand: alt, versionen: [{ zeit: 1, anlass: 'gestartet', stand: alt }] }] });
  const mit = (start) => { const lager = new Map(start ? [['roboter-fahrschule.v1', start]] : []); return new Speicher({ beispiel: quadrat, ablage: { getItem: (k) => lager.get(k) ?? null, setItem: (k, w) => lager.set(k, w) } }); };
  const speicher = mit(daten), anderes = mit();
  assert.deepEqual([speicher.schaden, speicher.aktuell.stand, speicher.hole(0)], [null, neu, neu]);
  assert.deepEqual([anderes.stelleWiederHer(daten), anderes.aktuell.stand], [{ dazu: 1, heil: true }, neu]);
});

test('Übungsplatz: drehen, bis frei ist, mit Piepser zur Wand und der Hand folgen', async () => {
  const signal = new AbortController().signal;
  const platz = Object.assign(Object.create(Platz.prototype), { zeichne() {}, bewege: async (_, __, setze) => { for (let t = 0; t <= 20; t++) setze(t / 20); } });
  const wo = () => [platz.x, platz.y, platz.grad].map((n) => Math.round(n) + 0);
  platz.stelleAuf([{ tut: 'drehe_bis' }]);
  assert.ok(await platz.dreheBis(1, signal));
  assert.deepEqual(wo(), [0, 0, 0]); // am Start ist Platz
  assert.ok(await platz.fahreBis('wand', 30, 10, signal, true));
  assert.deepEqual([...wo(), platz.piept], [0, -40, 0, null]);
  assert.ok(await platz.dreheBis(1, signal));
  const [, , grad] = wo();
  assert.ok(grad > 100 && grad < 115, `${grad} Grad`); // an der Mauer vorbei und noch ein Stück
  assert.ok(platz.vorne() > 40);
  await platz.fahre(200, 50, signal);
  assert.ok(await platz.dreheBis(-1, signal));
  assert.ok(platz.grad < grad && platz.vorne() > 40);
  platz.zurueck();
  platz.mauer = 30;
  assert.ok(!await platz.dreheBis(1, signal), 'zwischen engen Mauern ist nirgends Platz');
  // Die Hand geht zwei Felder weg und kommt eins zurück. Vor der Mauer bleibt weniger.
  platz.stelleAuf([{ tut: 'folge' }]);
  await platz.folge(signal);
  assert.deepEqual([...wo(), platz.hand], [0, -20, 0, null]);
  await platz.folge(signal, true); // piept unterwegs und danach nicht mehr
  assert.equal(platz.piept, null);
  platz.zurueck();
  await platz.folge(signal);
  assert.deepEqual(platz.spur.map((p) => p.map((n) => Math.round(n) + 0)), [[0, 0], [0, -40], [0, -20]]);
  platz.stelleAuf([{ tut: 'drehe_bis' }]);
  await platz.fahre(200, 50, signal);
  await platz.folge(signal);
  assert.deepEqual(wo(), [0, -50, 0]);
});

// Ein „wenn“ mit zwei Wegen
const wenn = (ob, dann, sonst, next, ABSTAND = 30) => ({ ...b('wenn', { OB: ob, ABSTAND }, null, next), inputs: { ...(dann && { DANN: { block: dann } }), ...(sonst && { SONST: { block: sonst } }) } });
const licht = (FARBE, next) => b('licht', { FARBE }, null, next);

test('Klatschen zählen: keins, eins, zwei', () => {
  const klatsch = (t) => [[t, t + 30, 88], [t + 30, t + 110, 55]];
  assert.equal(horche([], 0, 3000)[0], 0);
  const [eins, , , uhr] = horche(klatsch(1000), 0, 3000);
  assert.equal(eins, 1);
  assert.ok(uhr > 1850 && uhr < 2000, 'wartet kurz auf ein zweites');
  assert.equal(horche([...klatsch(1000), ...klatsch(1600)], 0, 3000)[0], 2);
  assert.equal(horche(klatsch(3300), 0, 3000)[0], 1, 'auch kurz vor Schluss');
  assert.equal(horche([...klatsch(3200), ...klatsch(3700)], 0, 3000)[0], 2);
});

test('Sieht er das? Zwei von drei Messungen, zwei von vier Sensoren, ein Ausfall ist kein Ja', () => {
  const sieht = (was, werte, abstand = 30) => JSON.parse(execFileSync('python3', ['-I', '-c', `
import sys, types, json
werte = json.loads(sys.argv[1])
def lies(*a):
    if not werte: raise RuntimeError("maximum recursion depth exceeded")
    return werte.pop(0)
ti = types.ModuleType("time"); ti.sleep = lambda s: None
cy = types.ModuleType("cyberpi"); cy.ultrasonic2 = types.SimpleNamespace(get=lies); cy.quad_rgb_sensor = types.SimpleNamespace(get_color_sta=lies)
sys.modules.update(time=ti, cyberpi=cy, mbuild=None)
exec(sys.stdin.read())
print(json.dumps(sieht("${was}", ${abstand}, cy)))`, JSON.stringify(werte)], { input: SIEHT }));
  assert.equal(sieht('wall', [12, 300, 14]), true);
  assert.equal(sieht('wall', [12, 300, 300]), false);
  assert.equal(sieht('wall', [30, 30, 30]), false);
  assert.equal(sieht('wall', [30, 30, 30], 35), true);
  assert.equal(sieht('wall', [0, 0, 0]), false);
  const boden = (...farben) => farben.flatMap((f) => [f, f, 'white', 'white']);
  assert.equal(sieht('red', boden('red', 'red', 'red')), true);
  assert.equal(sieht('red', boden('red', 'blue', 'blue')), false);
  assert.equal(sieht('red', Array(3).fill(['white', 'red', 'white', 'white']).flat()), false); // nur einer am Rand
  assert.equal(sieht('red', ['red', 'red']), null);
});

test('Wenn … sonst im Python: Wand mit Abstand, Farbe, leere Wege, in Schleifen', () => {
  const p = programmAus(stand(wenn('wand', licht('rot'), licht('blau'), null, 25)));
  assert.equal(kurzfassung(p), 'wenn Wand (Licht rot) sonst (Licht blau)');
  assert.equal(zaehleSchritte(p), 3);
  assert.deepEqual(python(p, 9, { cm: [24] })[1], ['licht', 255, 0, 0]);
  assert.deepEqual(python(p, 9, { cm: [26] })[1], ['licht', 0, 0, 255]);
  // Bei jeder Runde neu gefragt: dreimal Rot, dann nicht mehr
  const q = programmAus(stand(b('wiederhole', { MAL: 2 }, wenn('rot', b('drehe', { WOHIN: 'rechts', GRAD: 90 }), null, b('fahre', { WOHIN: 'vor', CM: 5 })))));
  assert.equal(kurzfassung(q), '2 × (wenn Rot (90° rechts), 5 cm vor)');
  assert.deepEqual(python(q, 9, { boden: [...Array(12).fill('red'), 'white'] }), [['turn', 90, 50], ['straight', 5, 50], ['straight', 5, 50], ['stop', 'ALL']]);
  const leer = programmAus(stand(wenn('linie', null, licht('rot'))));
  assert.equal(kurzfassung(leer), 'wenn Linie (nichts) sonst (Licht rot)');
  assert.deepEqual(python(leer, 9, { boden: ['black'] }), [['licht', 0, 0, 0], ['stop', 'ALL']]);
  assert.match(pythonAus(leer), /def sieht\(/);
  assert.doesNotMatch(pythonAus(leer), /horche|fahre_bis|warte_bis/);
  assert.ok(!tutWas(programmAus(stand(wenn('wand')))) && tutWas(p) && tutWas(leer));
  assert.deepEqual(zieleIn(programmAus(stand(wenn('rot', b('fahre_bis', { ZIEL: 'wand', ABSTAND: 10 }), wenn('klatsch1', null, wenn('blau')))))), ['rot', 'wand', 'blau']);
  assert.ok(istLesbar(stand(wenn('wand', licht('rot')))) && !istLesbar(stand(wenn('mond', licht('rot')))) && !istLesbar(stand(wenn('wand', licht('mond')))));
});

test('Wenn es klatscht: 1-mal und 2-mal nacheinander oder im „sonst“ hören dasselbe Klatschen', () => {
  const einmal = [[1000, 1030, 88]], zweimal = [...einmal, [1400, 1430, 88]];
  const lauf = (programm, klaenge) => python(programm, 20, { klaenge }).filter(([was, ...rgb]) => was === 'licht' && rgb.some(Boolean)).map(([, r, g]) => (r ? 'rot' : g ? 'gruen' : 'blau'));
  const drin = programmAus(stand(wenn('klatsch1', licht('rot'), wenn('klatsch2', licht('blau'), licht('gruen')))));
  const danach = programmAus(stand(wenn('klatsch2', licht('blau'), null, wenn('klatsch1', licht('rot'), null))));
  for (const p of [drin, danach]) {
    assert.deepEqual(lauf(p, einmal), ['rot']);
    assert.deepEqual(lauf(p, zweimal), ['blau']);
    assert.equal(pythonAus(p).match(/= horche\(/g).length, 1);
  }
  assert.deepEqual(lauf(drin, []), ['gruen']);
  assert.deepEqual(lauf(danach, []), []);
  // Allein gefragt, geht es beim ersten Klatschen sofort los. Zweimal dieselbe Frage heißt zweimal horchen.
  const horcht = (p) => { const n = []; JSON.stringify(p, (k, w) => { if (k === 'horcht') n.push(w); return w; }); return n; };
  assert.deepEqual(horcht(programmAus(stand(wenn('klatsch1', licht('rot'), null, wenn('klatsch1', licht('rot')))))), [1, 1]);
  assert.deepEqual(horcht(programmAus(stand(wenn('klatsch1', licht('rot'), null, licht('blau', wenn('klatsch2', licht('rot'))))))), [1, 2]);
  assert.deepEqual(horcht(drin), [null, 0]);
  // Hat das „sonst“ das Klatschen schon verbraucht, hört das nächste „wenn“ neu hin.
  const drei = programmAus(stand(wenn('klatsch1', null, wenn('klatsch2', licht('rot')), wenn('klatsch2', licht('blau')))));
  assert.deepEqual([drei[0].horcht, drei[0].sonst[0].horcht, drei[1].horcht], [0, null, 2]);
});

test('Wenn am Bildschirm: Der Roboter weicht der Mauer aus und dreht auf dem Streifen', async () => {
  const platz = Object.assign(Object.create(Platz.prototype), { zeichne() {}, bewege: async (_, __, setze) => setze(1) });
  const fahre = async (ob, runden, cm, klatscher = []) => {
    const programm = programmAus(stand(b('wiederhole', { MAL: runden }, wenn(ob, b('drehe', { WOHIN: 'rechts', GRAD: 90 }), b('fahre', { WOHIN: 'vor', CM: cm })))));
    platz.stelleAuf(programm);
    const antworten = [];
    await fahreProgramm(programm, { platz, signal: new AbortController().signal, lausche: async (n) => { assert.equal(n, 1); return klatscher.shift(); }, beiRunde: (r) => { if (r.at(-1)?.ja !== undefined) antworten.push(r.at(-1).ja ? 'j' : 'n'); } });
    return [antworten.join(''), Math.round(platz.x), Math.round(platz.y) + 0, platz.grad];
  };
  assert.deepEqual(await fahre('wand', 4, 20), ['nnjn', 20, -40, 90]);
  assert.deepEqual(await fahre('rot', 4, 20), ['nnjn', 20, -40, 90]);
  assert.deepEqual(await fahre('klatsch1', 3, 20, [0, 1, 0]), ['njn', 20, -20, 90]);
  // Das Bild der Spur zeigt beide Wege.
  assert.deepEqual(spurVon(programmAus(stand(immer(wenn('wand', b('drehe', { WOHIN: 'rechts', GRAD: 90 }), b('fahre', { WOHIN: 'vor', CM: 20 })))))).slice(0, 5).map((p) => p.map((n) => Math.round(n) + 0)), [[0, 0], [20, 0], [20, 20], [0, 20], [0, 0]]);
});

test('Unbekannte Auswahl wird abgelehnt und kommt nie ins Python', () => {
  for (const [typ, feld, wert] of [['licht', 'FARBE', 'pink'], ['bild_ton', 'TON', '"); import os #'], ['warte', 'WIE', 'constructor'], ['ton', 'TON', undefined], ['bild_fahre_bis', 'ZIEL', 'mond'], ['wenn', 'OB', 'mond'], ['augen', 'AUGEN', 'böse'], ['bild_drehe_bis', 'WOHIN', 'hoch'], ['piepser', 'AN', 'laut']]) {
    assert.ok(!istLesbar(stand(b(typ, { [feld]: wert, ABSTAND: 30 }))), `${typ} ${wert}`);
  }
  for (const [typ, feld, tabelle] of [['licht', 'FARBE', LICHT], ['ton', 'TON', TON], ['warte', 'WIE', ZEICHEN], ['bild_warte_bis', 'ZEICHEN', ZEICHEN], ['bild_fahre_bis', 'ZIEL', ZIEL], ['wenn', 'OB', OB], ['augen', 'AUGEN', AUGEN], ['drehe_bis', 'WOHIN', RICHTUNG], ['bild_piepser', 'AN', SCHALTER]]) {
    for (const wert of Object.keys(tabelle)) assert.ok(istLesbar(stand(b(typ, { [feld]: wert, ABSTAND: 30 }))));
  }
});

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
          immer(b('warte', { SEKUNDEN: 0.5 })))))));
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
  await assert.rejects(fahreProgramm(programmAus(stand(immer())), { platz: {}, signal: stopp.signal }), Gestoppt);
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
  const ewig = immer(b('wiederhole', { MAL: 99 }, b('wiederhole', { MAL: 99 }, b('fahre', { WOHIN: 'vor', CM: 100 }))));
  assert.ok(spurVon(programmAus(stand(ewig))).length <= 401);
  for (const bild of [spurbild([]), spurbild(programmAus(stand(ewig)))]) assert.doesNotMatch(bild, /NaN|Infinity|undefined/);
});
