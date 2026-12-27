// Kennzahlen, die zeigen, ob der Code besser oder schlechter wird. Ohne npm-Pakete, geht also auch auf GitHub sofort.
//   node werkzeug/metriken.js            die schnellen (etwa 5 Sekunden)
//   node werkzeug/metriken.js alles      dazu Testabdeckung und eingebaute Fehler (etwa 2 Minuten)
//   node werkzeug/metriken.js … json     als JSON statt als Tabelle
//   node werkzeug/metriken.js … merke    die Werte von heute als Ausgangswerte aufheben (metriken-ausgang.json)
//
// Sie sind Hinweise, keine Noten. Hart sind nur drei Regeln: keine Kreise, keine falsche Richtung zwischen den Dateien, und
// die Zufallsfahrten mit gutem oder echtem Sensor klappen alle. Alles andere sagt nur „schlechter als bisher, sieh hin“.
// Wird eine Zahl zum Ziel, taugt sie nicht mehr: Nie etwas nur für die Zahl ändern.
import { execFile, execFileSync, spawn } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HIER = fileURLToPath(new URL('..', import.meta.url));
const AUSGANG = join(HIER, 'werkzeug/metriken-ausgang.json');
// Der Teil, an dem der echte Roboter hängt
export const KERN = ['roboter.js', 'protokoll.js', 'fahrt.js', 'messfahrt.js'];
const NEBENEINANDER = 4;
const SCHWER = 25; // SonarSource schlägt höchstens 15 vor, für C 25. Hier gilt die mildere Grenze.

// --- Wer benutzt wen -------------------------------------------------------------------------

// Von unten nach oben. Benutzen darf eine Datei nur, was in ihrer oder einer tieferen Schicht liegt. Wer in keiner
// steht, fällt auf: Neue Dateien hier eintragen, dabei überlegt man sich, wohin sie gehören.
export const SCHICHTEN = [
  ['protokoll.js', 'programm.js', 'bilder.js'], // reine Rechnung und Tabellen
  ['roboter.js', 'piep.js', 'aufgaben.js', 'speicher.js', 'mitschnitt.js'], // Geräte und Speicher
  ['fahrt.js', 'messfahrt.js', 'teppich.js', 'spurbild.js'], // Abläufe und Zeichnen
  ['platz.js', 'ansicht.js', 'bildfeld.js', 'kachelfeld.js', 'zahlenrad.js', 'kasten.js', 'blockmenue.js', 'vormachen.js'], // Teile der Oberfläche
  ['bloecke.js'],
  ['app.js'],
];

const dateien = () => readdirSync(join(HIER, 'js')).filter((d) => d.endsWith('.js')).sort();
const lies = (datei) => readFileSync(join(HIER, 'js', datei), 'utf8');

export const importe = (text) => [...text.matchAll(/^(?:import|export)[^;]*? from '\.\/([\w-]+\.js)'/gm)].map((t) => t[1]);

// kanten: { datei: [benutzt, …] }. Gibt jeden Kreis einmal zurück.
export function kreise(kanten) {
  const alle = [], fertig = new Set();
  const geh = (d, weg) => {
    if (weg.includes(d)) { alle.push([...weg.slice(weg.indexOf(d)), d].join(' → ')); return; }
    if (fertig.has(d)) return;
    for (const n of kanten[d] ?? []) geh(n, [...weg, d]);
    fertig.add(d);
  };
  for (const d of Object.keys(kanten)) geh(d, []);
  return alle;
}

export function falscheRichtung(kanten, schichten = SCHICHTEN) {
  const hoehe = (d) => schichten.findIndex((s) => s.includes(d));
  return Object.entries(kanten).flatMap(([d, benutzt]) => (hoehe(d) < 0 ? [`${d} steht in keiner Schicht`]
    : benutzt.filter((n) => hoehe(n) > hoehe(d)).map((n) => `${d} benutzt ${n}`)));
}

// --- Den Text in Teile zerlegen ----------------------------------------------------------------

const ZEICHEN = ['>>>=', '...', '===', '!==', '**=', '<<=', '>>=', '>>>', '&&=', '||=', '??=', '=>', '==', '!=', '<=', '>=', '&&', '||', '??', '?.', '++', '--', '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=', '**', '<<', '>>'];

// Teile mit { art: wort | zahl | text | muster | zeichen, wert, ab }. In Texten mit ${…} kommt auch das Innere mit.
export function zerlege(text) {
  const teile = [];
  let i = 0;
  const dazu = (art, wert) => { teile.push({ art, wert, ab: i }); i += wert.length; };
  // Beginnt hier ein Muster oder wird geteilt? Das sagt, was davor steht.
  const nachWert = () => { const t = teile.at(-1); return t && (t.art === 'zahl' || t.art === 'text' || t.art === 'muster' || t.art === 'wort' && !/^(return|typeof|case|in|of|delete|void|throw|new|else|do|await|yield)$/.test(t.wert) || t.art === 'zeichen' && [')', ']', '}'].includes(t.wert)); };
  const lauf = (bisKlammer) => {
    for (let tiefe = 0; i < text.length;) {
      const rest = text.slice(i, i + 200), z = text[i];
      if (/\s/.test(z)) i++;
      else if (rest.startsWith('//')) { while (i < text.length && text[i] !== '\n') i++; } else if (rest.startsWith('/*')) i = text.indexOf('*/', i) + 2;
      else if (z === "'" || z === '"') { let e = i + 1; while (text[e] !== z) e += text[e] === '\\' ? 2 : 1; dazu('text', text.slice(i, e + 1)); } else if (z === '`') {
        dazu('text', '`');
        while (text[i] !== '`') {
          if (text[i] === '\\') i += 2;
          else if (text.startsWith('${', i)) { dazu('zeichen', '${'); lauf(true); dazu('zeichen', '}'); } else i++;
        }
        i++;
      } else if (/[\w$#]/.test(z) || z > '\x7f') dazu(/\d/.test(z) ? 'zahl' : 'wort', (/\d/.test(z) ? /^[\w.]+/ : /^[\w$#\u0080-\uffff]+/).exec(rest)[0]); else if (z === '/' && !nachWert()) {
        let e = i + 1;
        for (let klasse = false; klasse || text[e] !== '/'; e++) { if (text[e] === '\\') e++; else if (text[e] === '[') klasse = true; else if (text[e] === ']') klasse = false; }
        while (/[a-z]/.test(text[e + 1] ?? '')) e++;
        dazu('muster', text.slice(i, e + 1));
      } else {
        if (bisKlammer && z === '}' && !tiefe) return;
        if (z === '{') tiefe++;
        if (z === '}') tiefe--;
        // „?.5“ gibt es hier nicht, „?.“ ist also immer eins.
        dazu('zeichen', ZEICHEN.find((x) => rest.startsWith(x)) ?? z);
      }
    }
  };
  lauf(false);
  return teile;
}

// --- Wie schwer ist eine Funktion zu verstehen? --------------------------------------------------

// Zählt wie „Cognitive Complexity“ (SonarSource 2017): 1 für jede Verzweigung und jede Schleife und 1 dazu für jede Ebene, in
// der sie steckt. else, else if, Sprünge zu einem Namen und jeder Wechsel zwischen && und || zählen 1. Eine Funktion in
// einer Funktion ist eine Ebene tiefer. Gibt für jede Funktion ganz außen und jede Methode { name, last, tiefe, von, bis }.
export function funktionen(text) {
  const t = zerlege(text), gefunden = [];
  let i = 0, last = 0, tief = 0;
  const ist = (w, n = i) => t[n]?.wert === w && t[n].art !== 'text' && t[n].art !== 'muster';
  const zaehle = (ebene) => { last += 1 + ebene; tief = Math.max(tief, ebene + 1); };
  const kopf = (ebene) => { if (ist('(')) { i++; ausdruck(ebene, [')']); i++; } };
  // Liest bis zu einem der Zeichen in bis, das zu keiner Klammer darin gehört.
  function ausdruck(ebene, bis) {
    let zuletzt = '';
    while (i < t.length && !(t[i].art === 'zeichen' && bis.includes(t[i].wert))) {
      const { art, wert } = t[i];
      if (art === 'wort' && wert === 'class' && !ist('.', i - 1) && !ist(':', i + 1)) { klasse(); continue; }
      if (art !== 'zeichen') { i++; continue; }
      if (wert === '?') zaehle(ebene);
      if (['&&', '||', '??'].includes(wert)) { if (wert !== zuletzt) last++; zuletzt = wert; }
      if (wert === '=>') { i++; if (ist('{')) block(ebene + 1); else ausdruck(ebene + 1, [',', ')', ']', '}', ';', ...bis]); continue; }
      if (wert === '{' && ist(')', i - 1)) { block(ebene + 1); continue; } // eine Methode oder „function () {“
      i++;
      const zu = { '(': ')', '[': ']', '{': '}', '${': '}' }[wert];
      if (zu) { while (i < t.length && !ist(zu)) { const davor = i; ausdruck(ebene, [zu]); if (i === davor) i++; } i++; }
    }
  }
  function block(ebene) { i++; while (i < t.length && !ist('}')) anweisung(ebene); i++; }
  function klasse() {
    const wo = t[i + 1].wert;
    while (!ist('{')) i++;
    for (i++; i < t.length && !ist('}');) {
      while (['static', 'async', 'get', 'set', '*'].includes(t[i].wert) && !ist('(', i + 1)) i++;
      const von = i, name = t[i].wert;
      i++;
      if (ist('(')) merke(`${wo}.${name}`, von, () => { kopf(0); block(0); }); else { ausdruck(0, [';']); i++; }
    }
    i++;
  }
  function anweisung(ebene) {
    const { wert, art } = t[i];
    if (art === 'zeichen' && wert === '{') { block(ebene); return; }
    if (art === 'zeichen' && wert === ';') { i++; return; }
    if (art === 'wort' && !ist(':', i + 1)) {
      switch (wert) {
        case 'if': wenn(ebene); return;
        case 'for': case 'while': case 'with': zaehle(ebene); i++; if (ist('await')) i++; kopf(ebene); anweisung(ebene + 1); return;
        case 'do': zaehle(ebene); i++; anweisung(ebene + 1); i++; kopf(ebene); if (ist(';')) i++; return;
        case 'switch':
          zaehle(ebene); i++; kopf(ebene); i++;
          while (!ist('}')) { if (ist('case') || ist('default')) { ausdruck(ebene + 1, [':']); i++; } else anweisung(ebene + 1); }
          i++; return;
        case 'try':
          i++; block(ebene);
          if (ist('catch')) { zaehle(ebene); i++; kopf(ebene); block(ebene + 1); }
          if (ist('finally')) { i++; block(ebene); }
          return;
        case 'break': case 'continue': if (t[i + 1]?.art === 'wort') last++; break;
        case 'export': i++; if (ist('default')) i++; anweisung(ebene); return;
        case 'class': klasse(); return;
        case 'async': case 'function': {
          if (wert === 'async' && !ist('function', i + 1)) break;
          while (!ist('(')) i++;
          kopf(ebene); block(ebene + 1); return;
        }
        default:
      }
    } else if (art === 'wort') { i += 2; anweisung(ebene); return; } // ein Name vor einer Schleife
    ausdruck(ebene, [';', '}']);
    if (ist(';')) i++;
  }
  function wenn(ebene, sonst = false) {
    if (sonst) last++; else zaehle(ebene);
    i++; kopf(ebene); anweisung(ebene + 1);
    if (!ist('else')) return;
    i++;
    if (ist('if')) wenn(ebene, true); else { last++; anweisung(ebene + 1); }
  }
  const merke = (name, von, tue) => {
    const [vorher, vorherTief] = [last, tief];
    last = tief = 0;
    tue();
    gefunden.push({ name, last, tiefe: tief, von: t[von].ab, bis: t[i - 1].ab + 1 });
    [last, tief] = [vorher, vorherTief];
  };
  const rest = () => { // was ganz außen steht
    let n = i;
    while (['export', 'default', 'async'].includes(t[n].wert)) n++;
    if (ist('function', n)) { const von = n; i = n; while (!ist('(')) i++; merke(t[i - 1].wert, von, () => { kopf(0); block(0); }); return; }
    if (['const', 'let'].includes(t[n].wert) && t[n + 1]?.art === 'wort') { i = n; merke(t[n + 1].wert, n, () => anweisung(0)); return; }
    anweisung(0);
  };
  while (i < t.length) rest();
  if (last) gefunden.push({ name: '(ganz außen)', last, tiefe: tief, von: 0, bis: 0 });
  return gefunden;
}

const zeileBei = (text, ab) => text.slice(0, ab).split('\n').length;

// --- Was sich oft ändert und schwer zu verstehen ist -----------------------------------------------

const git = (...was) => { try { return execFileSync('git', ['-C', HIER, ...was], { encoding: 'utf8', maxBuffer: 1e8, stdio: ['ignore', 'pipe', 'ignore'] }); } catch { return ''; } };

// Alle Funktionen mit punkte = last × Zahl der Commits, aus denen ihre heutigen Zeilen stammen. Ohne Geschichte (GitHub holt nur den
// letzten Commit) bleibt commits leer.
function brennpunkte() {
  const ganz = git('rev-parse', '--is-shallow-repository').trim() === 'false';
  return dateien().flatMap((datei) => {
    const text = lies(datei);
    const wer = ganz ? git('blame', '-s', '-l', `js/${datei}`).split('\n').map((z) => z.slice(0, 40)) : [];
    return funktionen(text).filter((f) => f.last).map((f) => {
      const von = zeileBei(text, f.von), bis = zeileBei(text, f.bis);
      const commits = ganz && f.bis ? new Set(wer.slice(von - 1, bis)).size : null;
      return { ort: `js/${datei}:${von}`, datei, name: f.name, zeilen: bis - von + 1, last: f.last, tiefe: f.tiefe, commits, punkte: commits && commits * f.last };
    });
  });
}

// --- Zustand, den man leicht übersieht -----------------------------------------------------------------

// Felder der Klasse Roboter, die nicht im Konstruktor stehen oder die jemand von außen setzt. Bei ihnen weiß man beim
// Lesen nicht, was gilt, wenn die Verbindung neu ist oder jemand Stopp drückt.
export function verstreut(roboter, andere) {
  const gesetzt = (text) => new Set([...text.matchAll(/this\.(\w+)(?= (?:\|\||\?\?)?= )/g)].map((m) => m[1]));
  const k = funktionen(roboter).find((f) => f.name === 'Roboter.constructor'), innen = gesetzt(roboter.slice(k.von, k.bis));
  const spaeter = [...gesetzt(roboter)].filter((f) => !innen.has(f)), aussen = [];
  for (const [datei, text] of Object.entries(andere)) for (const m of text.matchAll(/\broboter\.(\w+) = /g)) aussen.push({ feld: m[1], ort: `js/${datei}:${zeileBei(text, m.index)}` });
  return { felder: [...new Set([...spaeter, ...aussen.map((x) => x.feld)])].sort(), spaeter, aussen };
}

// --- Fahren im nachgebauten Roboter ----------------------------------------------------------------

// Welche Fahrwege gibt es, und von welchen liegt in test/echt.js ein Protokoll vom echten Roboter mit Messwerten?
const FAHRWEGE = {
  'bis zur Wand, langsam': (e) => e.FAHRTEN.some((f) => f.tempo === 30),
  'bis zur Wand, normal': (e) => e.FAHRTEN.some((f) => f.tempo === 50),
  'bis zur Wand, schnell': (e) => e.FAHRTEN.some((f) => f.tempo === 80),
  'bis zur Wand in einem Zug': (e) => e.FAHRTEN.some((f) => f.zug),
  'Tempo nach Abstand': (e) => e.FAHRTEN.some((f) => f.nachAbstand),
  'der Hand nach': (e) => e.FAHRTEN.some((f) => f.folgt),
  'drehen, bis frei ist': (e) => e.FAHRTEN.some((f) => f.dreht),
  'bis zu einer Farbe': (e) => e.FAHRTEN.some((f) => f.farbe),
  'feste Strecke, an den Rädern gemessen': (e) => Boolean(e.STRECKEN?.length),
  'feste Drehung, an den Rädern gemessen': (e) => Boolean(e.DREHUNGEN?.length),
};

// Je echter Fahrt 60 nachgebaute. abweichung: Zentimeter zwischen dem echten Wert und dem mittleren nachgebauten
async function naehe() {
  const echt = await import('../test/echt.js'), { fahrt } = await import('../test/zufall.js');
  const abweichungen = [];
  for (const e of echt.FAHRTEN) {
    const programm = [{ id: 1, tut: 'tempo', tempo: e.tempo }, ...(e.piept ? [{ id: 2, tut: 'piepser', an: true }] : []), { id: 3, tut: 'fahre_bis', ziel: 'wand', abstand: e.abstand }], kurven = [];
    for (let nr = 1; nr <= 60; nr++) {
      let erste;
      await fahrt(nr, { protokoll: (z) => { if (z.includes(': Flüssig ')) erste ??= z; }, statt: { programm, tiefe: e.werte[0], sensor: 'gut', art: 'gut', verliert: 0, traege: 1, kiste: undefined, versuch: false, stoppt: 6000, zappelt: 0 } });
      const [, takt, liste] = erste?.match(/in je (\d+) ms, Abstand ([\d. ]+)/) ?? [];
      if (takt) kurven.push({ takt: Number(takt), werte: liste.trim().split(' ').map(Number) });
    }
    const bei = ({ takt, werte }, ms) => { const n = ms / takt, a = Math.floor(n); return a + 1 < werte.length ? werte[a] + (n - a) * (werte[a + 1] - werte[a]) : werte.at(-1); };
    e.werte.forEach((x, n) => { if (x < 300) abweichungen.push(Math.abs(x - kurven.map((k) => bei(k, n * e.takt)).sort((a, b) => a - b)[kurven.length >> 1])); });
  }
  const fehlt = Object.entries(FAHRWEGE).filter(([, da]) => !da(echt)).map(([name]) => name);
  return { abweichung: abweichungen.reduce((a, b) => a + b, 0) / abweichungen.length, groesste: Math.max(...abweichungen), werte: abweichungen.length, wege: Object.keys(FAHRWEGE).length - fehlt.length, von: Object.keys(FAHRWEGE).length, fehlt };
}

// Zufallsfahrten ab bis ab + zahl. gut: mit gutem oder echtem Sensor und guter Firmware
async function zufallsfahrten(zahl, ab) {
  const { fahrt, beschreibe } = await import('../test/zufall.js');
  const e = { gut: 0, gutSchlecht: [], rest: 0, restSchlecht: [] };
  for (let nr = ab; nr < ab + zahl; nr++) {
    const f = await fahrt(nr), gut = f.f.art === 'gut' && ['gut', 'echt'].includes(f.f.sensor);
    e[gut ? 'gut' : 'rest']++;
    if (f.klagen.length) e[gut ? 'gutSchlecht' : 'restSchlecht'].push(beschreibe(f).split('\n')[0]);
  }
  return e;
}

// --- Mutationen: Merken die Tests, wenn in den Fahrregeln etwas falsch ist? ----------------------------

const TAUSCH = { '<': '>=', '>': '<=', '<=': '>', '>=': '<', '===': '!==', '!==': '===', '&&': '||', '||': '&&', '*': '/', true: 'false', false: 'true', min: 'max', max: 'min' };
// Hochladen ist zurückgestellt und wird hier nicht mitgemessen.
const HOCHLADEN = /^Roboter\.(bitte|bereiteVor|wartetAufNeustart|lade)$|^(VORBEREITEN|NEUSTART|pruefsumme|datei|dateiKopf|dateiBlock|auffuellen|bloecke)$/;

// Alle Stellen, an denen sich eine Kleinigkeit falsch machen lässt: Vergleich umdrehen, plus statt minus, Zahl ändern
export function mutanten(text) {
  const raus = funktionen(text).filter((f) => HOCHLADEN.test(f.name)), t = zerlege(text);
  return t.flatMap(({ art, wert, ab }, n) => {
    if (raus.some((f) => ab >= f.von && ab < f.bis)) return [];
    const vor = t[n - 1], binaer = vor && (['zahl', 'wort'].includes(vor.art) && vor.wert !== 'return' || [')', ']'].includes(vor.wert));
    const neu = art === 'text' || art === 'muster' ? null
      : ['min', 'max'].includes(wert) && vor?.wert !== '.' ? null
        : Object.hasOwn(TAUSCH, wert) ? TAUSCH[wert]
          : wert === '+' && binaer ? '-' : wert === '-' && binaer ? '+'
            : art === 'zahl' ? (/^0x/.test(wert) ? null : Number(wert) === 0 ? '1' : String(Number(wert) * 2)) : null;
    return neu === null ? [] : [{ ab, alt: wert, neu }];
  });
}

const wuerfel = (samen) => () => { samen = samen + 0x6d2b79f5 | 0; let x = Math.imul(samen ^ samen >>> 15, 1 | samen); x = x + Math.imul(x ^ x >>> 7, 61 | x) ^ x; return ((x ^ x >>> 14) >>> 0) / 4294967296; };

function starte(args, ordner, ms) {
  return new Promise((ok) => {
    const p = spawn(process.execPath, args, { cwd: ordner, stdio: ['ignore', 'pipe', 'ignore'] });
    let text = '', gehaengt = false;
    p.stdout.on('data', (d) => { text += d; });
    const uhr = setTimeout(() => { gehaengt = true; p.kill('SIGKILL'); }, ms);
    p.on('close', (code) => { clearTimeout(uhr); ok({ code, text, gehaengt }); });
  });
}

// Prüft einen Stand in etwa zwei Sekunden: Nachrichten, Messfahrt und 300 Zufallsfahrten. Hängt etwas, gilt das als bemerkt.
async function besteht(ordner) {
  for (const args of [['--test-name-pattern=^(Rahmen|Leser|Antworten|Eine Strecke)', 'test/einheiten.test.js'], ['test/messfahrt.test.js']]) if ((await starte(args, ordner, 10000)).code !== 0) return false;
  const { code, text } = await starte(['werkzeug/metriken.js', 'fahrten', '300', '1'], ordner, 15000);
  if (code !== 0) return false;
  const e = JSON.parse(text);
  return !e.gutSchlecht.length && e.restSchlecht.length <= 1;
}

const reihum = async (aufgaben, tue) => { await Promise.all(Array.from({ length: NEBENEINANDER }, async (_, i) => { for (let a; (a = aufgaben.shift());) await tue(a, i); })); };

// Eine Stichprobe mit festem Anfang, damit zwei Messungen vergleichbar sind. Der Code hier bleibt dabei unberührt.
async function mutationen(zahl = 100, samen = 1) {
  const z = wuerfel(samen);
  const alle = KERN.flatMap((datei) => mutanten(lies(datei)).map((m) => ({ ...m, datei })));
  const wahl = Array.from({ length: Math.min(zahl, alle.length) }, () => alle.splice(Math.floor(z() * alle.length), 1)[0]);
  const wurzel = mkdtempSync(join(tmpdir(), 'metriken-')), e = { zahl: wahl.length, moeglich: wahl.length + alle.length, bemerkt: 0, ueberlebt: [] };
  try {
    const ordner = Array.from({ length: NEBENEINANDER }, (_, i) => join(wurzel, String(i)));
    for (const o of ordner) for (const was of ['js', 'test', 'werkzeug', 'package.json']) cpSync(join(HIER, was), join(o, was), { recursive: true });
    if (!await besteht(ordner[0])) throw new Error('Ohne Fehler muss die Probe bestehen');
    await reihum(wahl, async (m, i) => {
      const text = lies(m.datei), pfad = join(ordner[i], 'js', m.datei);
      writeFileSync(pfad, text.slice(0, m.ab) + m.neu + text.slice(m.ab + m.alt.length));
      const da = await besteht(ordner[i]);
      writeFileSync(pfad, text);
      if (da) e.ueberlebt.push(`js/${m.datei}:${zeileBei(text, m.ab)} „${m.alt}“ → „${m.neu}“`); else e.bemerkt++;
    });
  } finally { rmSync(wurzel, { recursive: true, force: true }); }
  e.ueberlebt.sort();
  return e;
}

// --- Testabdeckung ohne Browser ------------------------------------------------------------------------

// Zeilen und nicht Zweige: Eine Funktion, die nie läuft, zählt Node als einen einzigen Zweig, egal wie viele darin stecken.
function abdeckung() {
  const args = ['--test', '--experimental-test-coverage', '--test-reporter=lcov', ...KERN.map((d) => `--test-coverage-include=js/${d}`), 'test/einheiten.test.js', 'test/messfahrt.test.js', 'test/zufall.test.js'];
  return new Promise((ok) => execFile(process.execPath, args, { cwd: HIER, maxBuffer: 1e8 }, (_, text) => {
    const je = {};
    for (const teil of text.split('end_of_record')) {
      const datei = /SF:.*?([\w-]+\.js)$/m.exec(teil)?.[1], zahl = (was) => Number(new RegExp(`^${was}:(\\d+)`, 'm').exec(teil)?.[1] ?? 0);
      if (datei) je[datei] = { zeilen: zahl('LF'), zeilenDavon: zahl('LH') };
    }
    const summe = (was) => Object.values(je).reduce((n, d) => n + d[was], 0);
    ok({ je, zeilen: 100 * summe('zeilenDavon') / summe('zeilen') });
  }));
}

// --- Vergleichen und zeigen ------------------------------------------------------------------------------

// richtung: „kleiner“ oder „größer“ ist besser. spiel: So viel darf es schlechter werden, ohne dass etwas dasteht.
// hart: Über (oder unter) der grenze ist es ein Fehler, egal wie es vorher war.
export function vergleiche(metriken, ausgang = {}) {
  return metriken.map((m) => {
    const vorher = ausgang[m.id]?.wert ?? null, kleiner = m.richtung === 'kleiner';
    if (m.wert === null) return { ...m, vorher, urteil: 'nicht gemessen' };
    if (m.hart && (kleiner ? m.wert > m.grenze : m.wert < m.grenze)) return { ...m, vorher, urteil: 'FEHLER' };
    if (vorher === null) return { ...m, vorher, urteil: 'neu' };
    const schlechter = kleiner ? m.wert - vorher : vorher - m.wert;
    return { ...m, vorher, urteil: schlechter > (m.spiel ?? 0) ? 'schlechter als bisher, sieh hin' : schlechter < 0 ? 'besser' : 'wie bisher' };
  });
}

const rund = (x, stellen = 1) => (x === null ? null : Math.round(x * 10 ** stellen) / 10 ** stellen);

async function miss(alles) {
  const liste = [];
  const mit = async (tue) => { const los = performance.now(), neu = await tue(); for (const m of neu) liste.push({ ...m, dauer_s: rund((performance.now() - los) / 1000) }); };
  await mit(async () => {
    const kanten = Object.fromEntries(dateien().map((d) => [d, importe(lies(d))])), falsch = [...kreise(kanten).map((k) => `Kreis: ${k}`), ...falscheRichtung(kanten)];
    const { felder, spaeter, aussen } = verstreut(lies('roboter.js'), Object.fromEntries(dateien().filter((d) => d !== 'roboter.js').map((d) => [d, lies(d)])));
    return [
      { id: 'richtung', name: 'Dateien im Kreis oder in der falschen Richtung', wert: falsch.length, einheit: `Stellen (von ${Object.values(kanten).flat().length} Verbindungen)`, richtung: 'kleiner', grenze: 0, hart: true, dabei: falsch },
      { id: 'verstreut', name: 'Leicht zu übersehender Zustand des Roboters', wert: felder.length, einheit: 'Felder', richtung: 'kleiner', dabei: [`nicht im Konstruktor: ${spaeter.join(', ')}`, `von außen gesetzt: ${aussen.map((x) => `${x.feld} (${x.ort})`).join(', ')}`] },
    ];
  });
  await mit(async () => {
    const kern = brennpunkte().filter((f) => KERN.includes(f.datei)), ueber = kern.filter((f) => f.last > SCHWER);
    // Obenan steht, was schwer ist und sich oft geändert hat. Da lohnt sich Aufräumen zuerst.
    return [{ id: 'last', name: `Kognitive Last über ${SCHWER} im Hardware-Kern, zusammen`, wert: ueber.reduce((n, f) => n + f.last - SCHWER, 0), einheit: `Punkte (${ueber.length} Funktionen)`, richtung: 'kleiner', spiel: 3,
      dabei: ueber.sort((a, b) => (b.punkte ?? b.last) - (a.punkte ?? a.last)).map((f) => `${f.name} (${f.ort}): Last ${f.last}, ${f.zeilen} Zeilen${f.commits ? `, Zeilen aus ${f.commits} Commits, zusammen ${f.punkte}` : ''}`) }];
  });
  await mit(async () => {
    const teile = await Promise.all(Array.from({ length: NEBENEINANDER }, (_, i) => starte(['werkzeug/metriken.js', 'fahrten', '1000', String(500001 + 1000 * i)], HIER, 120000).then(({ text }) => JSON.parse(text))));
    const s = (was) => teile.reduce((n, t) => n + t[was], 0), l = (was) => teile.flatMap((t) => t[was]);
    return [
      { id: 'fahrten_gut', name: 'Zufallsfahrten mit Klage, Sensor gut oder echt', wert: l('gutSchlecht').length, einheit: `von ${s('gut')}`, richtung: 'kleiner', grenze: 0, hart: true, dabei: l('gutSchlecht') },
      { id: 'fahrten_rest', name: 'Zufallsfahrten mit Klage, Sensor oder Firmware schlecht', wert: rund(1000 * l('restSchlecht').length / s('rest'), 2), einheit: `je 1000 (von ${s('rest')})`, richtung: 'kleiner', spiel: 1, dabei: l('restSchlecht') },
    ];
  });
  await mit(async () => {
    const n = await naehe();
    return [
      { id: 'abweichung', name: 'Nachgebauter gegen echten Roboter, bis zur Wand', wert: rund(n.abweichung, 2), einheit: `cm im Mittel (größte ${rund(n.groesste)} cm, ${n.werte} Werte)`, richtung: 'kleiner', spiel: 0.3 },
      { id: 'wege', name: 'Fahrwege mit Messwerten vom echten Roboter', wert: n.wege, einheit: `von ${n.von}`, richtung: 'größer', dabei: n.fehlt.map((f) => `fehlt: ${f}`) },
    ];
  });
  if (alles) {
    await mit(async () => {
      const a = await abdeckung();
      return [{ id: 'abdeckung', name: 'Zeilen im Hardware-Kern, die ohne Browser laufen', wert: rund(a.zeilen), einheit: '%', richtung: 'größer', spiel: 2, dabei: Object.entries(a.je).map(([d, x]) => `js/${d}: ${rund(100 * x.zeilenDavon / x.zeilen)} %`) }];
    });
    await mit(async () => {
      const m = await mutationen();
      return [{ id: 'mutationen', name: 'Eingebaute Fehler im Hardware-Kern, die schon den schnellen Tests auffallen', wert: rund(100 * m.bemerkt / m.zahl, 0), einheit: `% (${m.bemerkt} von ${m.zahl}, möglich ${m.moeglich})`, richtung: 'größer', spiel: 8, dabei: m.ueberlebt.map((u) => `nicht bemerkt: ${u}`) }];
    });
  }
  return liste;
}

function zeige(liste) {
  const breit = Math.max(...liste.map((m) => m.name.length));
  for (const m of liste) {
    console.log(`${m.name.padEnd(breit)}  ${String(m.wert ?? '–').padStart(6)} ${m.einheit}${m.vorher !== null && m.vorher !== m.wert ? `, vorher ${m.vorher}` : ''}  [${m.urteil}, ${m.dauer_s} s]`);
    for (const d of (m.dabei ?? []).filter(Boolean).slice(0, 12)) console.log(`${' '.repeat(6)}${d}`);
  }
  const fehler = liste.filter((m) => m.urteil === 'FEHLER').length, hinweise = liste.filter((m) => m.urteil.startsWith('schlechter')).length;
  console.log(`\n${fehler} Fehler, ${hinweise} Hinweise`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [, , befehl, ...rest] = process.argv, will = (w) => process.argv.slice(2).includes(w);
  if (befehl === 'fahrten') console.log(JSON.stringify(await zufallsfahrten(...rest.map(Number))));
  else {
    const ausgang = existsSync(AUSGANG) ? JSON.parse(readFileSync(AUSGANG, 'utf8')) : { werte: {} };
    const liste = vergleiche(await miss(will('alles')), ausgang.werte);
    if (will('json')) console.log(JSON.stringify(liste, null, 1)); else zeige(liste);
    if (will('merke')) {
      const neu = Object.fromEntries(liste.filter((m) => m.wert !== null).map(({ id, name, wert, einheit, dauer_s }) => [id, { name, wert, einheit, dauer_s }]));
      writeFileSync(AUSGANG, `${JSON.stringify({ stand: git('log', '-1', '--format=%h').trim(), werte: { ...ausgang.werte, ...neu } }, null, 1)}\n`);
    }
    process.exitCode = liste.some((m) => m.urteil === 'FEHLER') ? 1 : 0;
  }
}
