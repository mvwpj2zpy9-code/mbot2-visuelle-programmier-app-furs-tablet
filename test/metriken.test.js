// Das Messwerkzeug selbst: Zählt es richtig, und meldet es nur, was es soll? Läuft in weniger als einer Sekunde.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { falscheRichtung, funktionen, importe, kreise, mutanten, SCHICHTEN, vergleiche, verstreut, zerlege } from '../werkzeug/metriken.js';

const JS = new URL('../js/', import.meta.url), dateien = readdirSync(JS).filter((d) => d.endsWith('.js'));
const last = (text) => funktionen(text).map((f) => [f.name, f.last]);

test('Kognitive Last: so gezählt wie in der Beschreibung', () => {
  // Verzweigungen kosten 1, tiefer drin je Ebene 1 mehr. else und else if kosten 1, egal wie tief.
  assert.deepEqual(last('function a(x) { if (x) { for (const y of x) if (y) b(); } else if (c) d(); else e(); }'), [['a', 1 + 2 + 3 + 1 + 1]]);
  // Eine Kette aus lauter && kostet 1, jeder Wechsel 1 dazu.
  assert.deepEqual(last('const a = (b, c, d) => b && c && d;'), [['a', 1]]);
  assert.deepEqual(last('const a = (b, c, d) => b && c || d;'), [['a', 2]]);
  // Funktionen in Funktionen sind eine Ebene tiefer, catch und ?: zählen, try nicht.
  assert.deepEqual(last('class K { static async #m() { try { await x; } catch { return y ? 1 : 2; } } get n() { return 1; } }'), [['K.#m', 1 + 2], ['K.n', 0]]);
  assert.deepEqual(last('function a() { return b.map((x) => { while (x) x--; }); }'), [['a', 1 + 1]]);
});

test('Texte, Muster und Kommentare bringen das Zählen nicht durcheinander', () => {
  assert.deepEqual(last("const a = `${b ? `}` : '{'} if (x) {`; // if (y) {\nconst c = /[/{]if/.test(d) / 2; /* while (1) { */"), [['a', 1], ['c', 0]]);
  assert.deepEqual(zerlege("a / b / /c/g").map((t) => t.art), ['wort', 'zeichen', 'wort', 'zeichen', 'muster']);
  assert.deepEqual(last("function a() { return { class: 'x', if: 1, b() { return c ? 1 : 2; } }; }"), [['a', 2]]);
});

test('Es kommt durch jede Datei der App, und jede steht in einer Schicht', () => {
  const kanten = {};
  for (const d of dateien) {
    const text = readFileSync(new URL(d, JS), 'utf8');
    let tiefe = 0;
    for (const t of zerlege(text)) if (t.art === 'zeichen') tiefe += { '{': 1, '${': 1, '(': 1, '[': 1, '}': -1, ')': -1, ']': -1 }[t.wert] ?? 0;
    assert.equal(tiefe, 0, `${d}: Klammern gehen auf`);
    assert.ok(funktionen(text).length > 0, d);
    kanten[d] = importe(text);
  }
  assert.ok(kanten['roboter.js'].includes('protokoll.js'));
  assert.deepEqual([kreise(kanten), falscheRichtung(kanten)], [[], []]);
  assert.deepEqual(SCHICHTEN.flat().filter((d) => !dateien.includes(d)), [], 'gibt es nicht mehr');
});

test('Kreise und falsche Richtung fallen auf', () => {
  assert.deepEqual(kreise({ a: ['b'], b: ['c'], c: ['a'], d: ['a'] }), ['a → b → c → a']);
  assert.deepEqual(kreise({ a: ['b', 'c'], b: ['c'], c: [] }), []);
  assert.deepEqual(falscheRichtung({ a: ['b'], b: ['a'], neu: [] }, [['a'], ['b']]), ['a benutzt b', 'neu steht in keiner Schicht']);
});

test('Zustand, der nicht im Konstruktor steht oder von außen kommt', () => {
  const roboter = 'class Roboter { constructor() { this.a = 1; this.b = this.c = 2; } los() { this.a = 2; this.d = 3; if (this.e === 4) this.f ??= 5; } }';
  const { felder, spaeter, aussen } = verstreut(roboter, { 'app.js': 'x();\nroboter.b = 3; if (roboter.a === 1) y();' });
  assert.deepEqual([felder, spaeter, aussen], [['b', 'd', 'f'], ['d', 'f'], [{ feld: 'b', ort: 'js/app.js:2' }]]);
});

test('Eingebaute Fehler: nur im Code, nie in Texten, und das Hochladen bleibt außen vor', () => {
  const text = "const a = (b) => b < 10 && b - 1 > -2; // 5 < 6\nconst c = '1 < 2';\nfunction pruefsumme(x) { return x + 1; }";
  assert.deepEqual(mutanten(text).map((m) => `${m.alt} ${m.neu}`), ['< >=', '10 20', '&& ||', '- +', '1 2', '> <=', '2 4']);
});

test('Urteile: hart nur mit Grenze, sonst ein Hinweis, und kleine Schwankungen zählen nicht', () => {
  const m = (id, wert, mehr = {}) => ({ id, wert, richtung: 'kleiner', ...mehr }), vorher = { a: { wert: 5 }, b: { wert: 5 } };
  const urteile = (...l) => vergleiche(l, vorher).map((x) => x.urteil);
  assert.deepEqual(urteile(m('a', 6), m('a', 5), m('a', 4)), ['schlechter als bisher, sieh hin', 'wie bisher', 'besser']);
  assert.deepEqual(urteile(m('a', 6, { spiel: 1 }), m('b', 4, { richtung: 'größer' })), ['wie bisher', 'schlechter als bisher, sieh hin']);
  assert.deepEqual(urteile(m('a', 1, { hart: true, grenze: 0 }), m('neu', 1), m('a', null)), ['FEHLER', 'neu', 'nicht gemessen']);
});
