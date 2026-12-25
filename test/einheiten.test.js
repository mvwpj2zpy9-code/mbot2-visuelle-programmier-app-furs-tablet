import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import * as P from '../js/protokoll.js';
import { APP, MAX_SKRIPT, lehre, skript } from '../js/protokoll.js';
import { BUNT, programmAus, pythonAus, kurzfassung, tutWas, zaehleSchritte, istLesbar, zieleIn, HORCHE, FAHRE_BIS, SIEHT, LICHT, TON, ZEICHEN, ZIEL, OB } from '../js/programm.js';
import { Platz } from '../js/platz.js';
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
  assert.ok(tutWas(p));
  assert.ok(!tutWas(programmAus(stand(b('warte', { SEKUNDEN: 1 })))));
  assert.ok(tutWas(programmAus(stand(b('immer', {}, b('licht', { FARBE: 'rot' }))))));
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
mb = types.ModuleType("mbot2"); mb.straight = lambda *a: merke("straight", *a); mb.turn = lambda *a: merke("turn", *a); mb.EM_stop = lambda *a: merke("stop", *a)
cy.led = types.SimpleNamespace(on=lambda *a: merke("licht", *a))
cy.audio = types.SimpleNamespace(play_until=lambda t: merke("ton", t), stop=lambda: merke("stumm"))
cy.controller = types.SimpleNamespace(is_press=lambda k: k == "middle" and naechstes(drueckt))
bu = types.ModuleType("mbuild"); bu.ultrasonic2 = types.SimpleNamespace(get=lambda i: naechstes(cms))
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
    return programmAus(stand(b(n('licht'), { FARBE: 'blau' }, null, b(n('ton'), { TON: 'miau' }, null,
      b(n('warte_bis'), { ZEICHEN: 'hand' }, null, b(n('licht'), { FARBE: 'aus' }, null,
        b(n('warte_bis'), { ZEICHEN: 'joystick' }, null, b(n('warte_bis'), { ZEICHEN: 'klatsch1' }, null, b(n('ton'), { TON: 'hallo' })))))))));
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
// Räder und Sensoren reagieren mit etwas Verzug. Gibt [gefunden, gefahren, Motorbefehle].
// live: Die App bringt ihm die Suche erst bei, Befehl für Befehl, wie über Bluetooth.
function suche(ziel, tempo, { mauer = 999, streifen = [], abstand = 10, halt = null, kaputt = false, live = false } = {}) {
  const code = `
import sys, types, json
w = json.loads(sys.argv[1])
uhr = ort = tempo = 0
motor, frueher = [], [0]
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
cy = types.ModuleType("cyberpi")
mb = types.ModuleType("mbot2"); mb.drive_speed = fahre; mb.EM_stop = stopp
bu = types.ModuleType("mbuild"); bu.ultrasonic2 = types.SimpleNamespace(get=weite); bu.quad_rgb_sensor = types.SimpleNamespace(get_color_sta=farbe)
sys.modules.update(time=ti, cyberpi=cy, mbot2=mb, mbuild=bu)
if w["live"]:
    cy.ultrasonic2, cy.quad_rgb_sensor = bu.ultrasonic2, bu.quad_rgb_sensor
    sys.modules["mbuild"] = None
    welt = {"cyberpi": cy}
    for befehl in w["live"]: eval(befehl, welt)
    da = eval('__import__("sys").modules["app"]["fahre_bis"]("${ziel}",${tempo},${abstand},cyberpi)', welt)
else:
    exec(sys.stdin.read())
    da = fahre_bis("${ziel}", ${tempo}, ${abstand})
print(json.dumps([da, ort, motor] + ([sys.modules["app"].get("fehler")] if w["live"] and da is None else [])))`;
  const { stuecke, baue } = lehre(FAHRE_BIS);
  const stopp = live ? `${APP}.update(halt=1)` : 'globals().update(halt=1)';
  return JSON.parse(execFileSync('python3', ['-I', '-c', code, JSON.stringify({ mauer, streifen, halt, kaputt, stopp, live: live && [...stuecke, baue] })], { input: FAHRE_BIS }));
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
  for (const code of [HORCHE, FAHRE_BIS, SIEHT]) {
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
  assert.deepEqual(zieleIn(programmAus(stand(b('immer', {}, b('bild_fahre_bis', { ZIEL: 'rot' }, null, b('wiederhole', { MAL: 2 }, b('bild_fahre_bis', { ZIEL: 'wand' }), b('bild_fahre_bis', { ZIEL: 'rot' }))))))), ['rot', 'wand']);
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
  assert.deepEqual(spurVon(programmAus(stand(b('immer', {}, wenn('wand', b('drehe', { WOHIN: 'rechts', GRAD: 90 }), b('fahre', { WOHIN: 'vor', CM: 20 })))))).slice(0, 5).map((p) => p.map((n) => Math.round(n) + 0)), [[0, 0], [20, 0], [20, 20], [0, 20], [0, 0]]);
});

test('Unbekannte Auswahl wird abgelehnt und kommt nie ins Python', () => {
  for (const [typ, feld, wert] of [['licht', 'FARBE', 'pink'], ['bild_ton', 'TON', '"); import os #'], ['warte_bis', 'ZEICHEN', 'constructor'], ['ton', 'TON', undefined], ['bild_fahre_bis', 'ZIEL', 'mond'], ['wenn', 'OB', 'mond']]) {
    assert.ok(!istLesbar(stand(b(typ, { [feld]: wert, ABSTAND: 30 }))), `${typ} ${wert}`);
  }
  for (const [typ, feld, tabelle] of [['licht', 'FARBE', LICHT], ['ton', 'TON', TON], ['warte_bis', 'ZEICHEN', ZEICHEN], ['bild_fahre_bis', 'ZIEL', ZIEL], ['wenn', 'OB', OB]]) {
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
