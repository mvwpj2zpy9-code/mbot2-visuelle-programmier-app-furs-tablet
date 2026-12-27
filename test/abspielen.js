// Spielt einen Mitschnitt vom Roboter nach, ohne Roboter und mit vorgespulter Zeit: Die App bekommt
// dieselben Antworten im selben Abstand wie damals, und jedes Paket, das sie schickt, muss dasselbe sein.
// Schickt sie etwas anderes, fährt der Roboter anders als vorher.
//   node test/abspielen.js DATEI        spielt alles ab, was in der Datei ist
//   ZEIGE=1 node test/abspielen.js DATEI   zeigt auch, was gefragt und geantwortet wurde
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { spuleVor, normaleZeit, lauf } from './zufall.js';
import { Roboter, STUECK_PAUSE } from '../js/roboter.js';
import { Leser, antwort } from '../js/protokoll.js';
import { fahreProgramm } from '../js/fahrt.js';
import { LAUSCHEN } from '../js/programm.js';
import { Messung, SCHRITTE } from '../js/messfahrt.js';

const bytes = (b64) => Uint8Array.from(Buffer.from(b64, 'base64'));
const b64 = (b) => Buffer.from(b).toString('base64');
// Was in einem einzelnen Paket an Text steht, ohne den Rahmen darum
const lesbar = (b) => /[ -~]*$/.exec(Buffer.from(b[0] === 0xf3 ? b.slice(10) : b).toString('latin1').replace(/.\xf4$/s, ''))[0];

// Macht aus der Datei wieder Mitschnitte: { kopf, zeilen: [{ t, art, text }] }
export function lies(datei) {
  return datei.split(/^(?== )/m).filter((teil) => teil.startsWith('= ')).map((teil) => {
    const [kopf, ...rest] = teil.trimEnd().split('\n');
    return { kopf: JSON.parse(kopf.slice(2)), zeilen: rest.map((z) => { const [, t, art, text] = /^(\d+)([<>=#!])(.*)$/.exec(z); return { t: Number(t), art, text }; }) };
  });
}

// Was gefragt wurde und was der Roboter dazu sagte: { t, frage, dauer, wert }, ohne Antwort fehlt der Wert.
export function gespraech({ zeilen }) {
  const alle = [], offen = new Map();
  let t = 0;
  const hinaus = new Leser((b) => {
    if (!antwort.istSkript(b)) return;
    const f = { t, frage: new TextDecoder().decode(b.slice(6)) };
    alle.push(f);
    if (antwort.nr(b)) offen.set(antwort.nr(b), f);
  }, () => {});
  const herein = new Leser((b) => {
    const f = antwort.istSkript(b) && offen.get(antwort.nr(b));
    if (f) Object.assign(f, { dauer: t - f.t, wert: antwort.fehler(b) ?? antwort.wert(b) });
  }, () => {});
  for (const z of zeilen) { t = z.t; if (z.art === '>') hinaus.fuettern(bytes(z.text)); if (z.art === '<') herein.fuettern(bytes(z.text)); }
  return alle;
}

// Die Uhr am iPad geht nie ganz genau: Eine Pause von 20 ms dauert mal 20, mal 24. Steht im Mitschnitt, dass die App
// gleich nach einer Pause etwas tat, dauert sie auch beim Abspielen genau so lange. Kam vorher eine Antwort, dann nicht.
const UNGENAU = 40;

const SPAETER = 15; // ms

// Gibt { anders, gespielt, ende } zurück. anders: die erste Stelle, an der die App etwas anderes schickt
// statt: was dabei anders ist als in der App, siehe zufall.js
export async function spiele(mitschnitt, dazu) {
  // Enden zwei Pausen fast gleichzeitig oder kommt gerade da eine Antwort, steht im Mitschnitt nicht, was zuerst war.
  // Passt es nicht, darf eine der letzten Pausen darum ein klein wenig länger gewesen sein. An dem, was die App schickt,
  // ändert das nichts: Schickt sie etwas anderes, hilft auch keine andere Pause.
  const laenger = new Map();
  let bisher = await einmal(mitschnitt, dazu, laenger);
  while (bisher.anders && laenger.size < 20) {
    let besser = null;
    for (const { nr, um } of bisher.pausen.filter((p) => p.um > bisher.anders.um - 700 && !laenger.has(p.nr)).reverse()) {
      const kam = mitschnitt.zeilen.find((z) => z.t > um && '<>='.includes(z.art))?.t - um;
      for (const ms of [1, ...kam < SPAETER ? [kam + 1] : []]) {
        const neu = await einmal(mitschnitt, dazu, new Map([...laenger, [nr, ms]]));
        if (!neu.anders || neu.gespielt > (besser?.neu ?? bisher).gespielt) besser = { neu, nr, ms };
        if (!neu.anders) break;
      }
      if (besser && !besser.neu.anders) break;
    }
    if (!besser) break;
    laenger.set(besser.nr, besser.ms);
    bisher = besser.neu;
  }
  return { ...bisher, geschoben: laenger.size };
}

async function einmal({ kopf, zeilen }, { Fahrer = Roboter, statt } = {}, laenger = new Map()) {
  const pakete = zeilen.filter((z) => '<>='.includes(z.art)), bisEnde = zeilen.findIndex((z) => z.text.startsWith('ende')), ende = zeilen[bisEnde]?.t ?? Infinity;
  spuleVor();
  try {
    const beginn = Date.now(), jetzt = () => Date.now() - beginn, stelle = globalThis.setTimeout, weg = globalThis.clearTimeout;
    let i = 0, anders = null, fertig = false, wie = 'fertig';
    let wo = 0;
    const naechstes = () => { while (zeilen[wo]?.t < jetzt()) wo++; return '>=#'.includes(zeilen[wo]?.art) ? zeilen[wo].t : NaN; };
    const uhren = new Map();
    const pausen = [];
    let zahl = 0;
    globalThis.setTimeout = (tue, ms = 0, ...werte) => {
      const nr = ++zahl;
      let erste = 0;
      const jetztTue = () => { pausen.push({ nr, um: jetzt() }); uhren.delete(erste); tue(...werte); };
      const nochmal = (dazu, dann) => { if (dazu > 0) uhren.set(erste, stelle(dann, dazu)); else dann(); };
      erste = stelle(() => {
        const t = naechstes() - jetzt();
        nochmal(t <= UNGENAU ? t : 0, () => nochmal(laenger.get(nr), jetztTue));
      }, ms);
      uhren.set(erste, erste);
      return erste;
    };
    globalThis.clearTimeout = (nr) => { weg(uhren.get(nr) ?? nr); uhren.delete(nr); };

    const roboter = new Fahrer({ beiPaket: (wohin) => { if (wohin === '=' && pakete[i]?.art === '=') { i++; gib(jetzt()); } } });
    const leser = new Leser((b) => roboter.rahmenDa(b), (b) => roboter.textDa(b));
    Object.assign(roboter, structuredClone(kopf.roboter), { zustand: 'bereit', firmware: kopf.firmware });
    const abbruch = new AbortController();
    const gib = (von) => {
      for (; pakete[i]?.art === '<'; i++) { const { t, text } = pakete[i]; stelle(() => leser.fuettern(bytes(text)), Math.max(0, t - von)); }
    };
    gib(0);
    roboter.kanal = { writeValueWithoutResponse: async (b) => {
      if (anders) return new Promise(() => {}); // Ab hier passen die Antworten nicht mehr.
      const soll = pakete[i];
      if (soll?.text !== b64(b)) {
        const stueck = lesbar(b);
        anders = { nach: i, von: pakete.length, um: jetzt(), geschickt: roboter.gefragt?.includes(stueck) ? roboter.gefragt : stueck,
          soll: soll ? gespraech({ zeilen: pakete.slice(0, i + 15) }).findLast((f) => f.t <= soll.t)?.frage : 'nichts mehr' };
        return new Promise(() => {});
      }
      i++;
      if (soll.t > jetzt()) await new Promise((ok) => stelle(ok, soll.t - jetzt()));
      gib(soll.t);
      // So lange, dass es nach der Pause in sende() genau wie damals weitergeht
      const danach = pakete.slice(i, i + 40).find((p) => p.art !== '<')?.t - STUECK_PAUSE - jetzt();
      if (danach > 0 && danach <= UNGENAU) await new Promise((ok) => stelle(ok, danach));
    } };
    // Ein Tipp auf Stopp zählt in der App doppelt, beim Berühren und beim Loslassen.
    const stopps = zeilen.filter((z) => z.art === '!' && z.text === 'stopp');
    for (const { t } of stopps) stelle(() => { abbruch.abort(); roboter.stoppe().catch(() => {}); }, t);

    const { signal } = abbruch, nichts = async () => {}, platz = new Proxy({}, { get: () => nichts });
    const tue = async () => {
      if (kopf.art === 'messfahrt') return new Messung(roboter).mache(SCHRITTE.find((s) => s.name === kopf.schritt), signal);
      if (!statt) await roboter.bereite(kopf.programm);
      return fahreProgramm(kopf.programm, { platz, roboter, signal,
        warteBis: (zeichen, folgt) => roboter.warteBis(zeichen, signal, () => {}, folgt),
        lausche: (horcht) => roboter.horche(horcht, signal, () => {}, LAUSCHEN), ...statt });
    };
    tue().then((satz) => { fertig = true; wie = satz || wie; }, (e) => { fertig = true; wie = e.grund ?? e.constructor.name; });
    await lauf(() => fertig || anders, (zeilen.at(-1)?.t ?? 0) + 30000);
    await lauf(() => anders || i >= pakete.length, 400); // Mitten im Stopp geht oft noch ein Befehl zu Ende hinaus.
    // Was erst am Ende kam, gehört nicht mehr dazu, zum Beispiel ein zweites Stopp.
    const rest = pakete.slice(i).filter((p) => p.art === '>' && p.t < Math.min(ende - 50, stopps[0]?.t ?? Infinity)).length;
    if (!anders && rest) anders = { nach: i, von: pakete.length, um: jetzt(), geschickt: 'nichts mehr', soll: gespraech({ zeilen: pakete.slice(i) })[0]?.frage };
    return { anders, gespielt: i, ende: wie, pausen };
  } finally { normaleZeit(); }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  for (const m of lies(readFileSync(process.argv[2], 'utf8'))) {
    const { kopf, zeilen } = m, was = kopf.schritt ? `Messfahrt, ${kopf.schritt}` : kopf.art === 'programm' ? kopf.programm.map((s) => Object.values(s).filter((w) => typeof w !== 'object').join(' ')).join(', ') : kopf.art;
    console.log(`\n${new Date(kopf.um).toLocaleString('de-DE')}  ${was}  (${((zeilen.at(-1)?.t ?? 0) / 1000).toFixed(1)} s, App ${kopf.app}, Firmware ${kopf.firmware})`);
    if (process.env.ZEIGE) for (const f of gespraech(m)) console.log(`  ${String(f.t).padStart(7)}  ${f.frage}  →  ${'dauer' in f ? `${JSON.stringify(f.wert)} nach ${f.dauer} ms` : 'keine Antwort'}`);
    for (const z of zeilen) if (z.art === '#' || z.art === '!') console.log(`  ${String(z.t).padStart(7)}${z.art} ${z.text}`);
    if (kopf.art === 'verbinden' || kopf.schritt === 'aus und an' || kopf.schritt === 'abreißen') continue; // Dabei gibt es nichts nachzufahren.
    const { anders, gespielt, ende } = await spiele(m);
    console.log(anders ? `  ANDERS nach ${anders.nach} von ${anders.von} Paketen, ${anders.um} ms\n    damals: ${anders.soll}\n    heute:  ${anders.geschickt}` : `  gleich: ${gespielt} Pakete, ${ende}`);
    process.exitCode ||= anders ? 1 : 0;
  }
}
