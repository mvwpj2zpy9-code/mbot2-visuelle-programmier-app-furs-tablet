// Zufallsfahrten ohne Browser und mit vorgespulter Zeit: Hunderte Fahrten in Sekunden.
// Der Sensor ist dabei so unzuverlässig wie der echte oder schlimmer: Echos fehlen, Werte bleiben hängen
// oder kommen spät, Antworten auch. Jede Fahrt hat eine Nummer und läuft damit immer gleich ab.
//   node test/zufall.js 500          Fahrten 1 bis 500
//   node test/zufall.js 500 1000     Fahrten 1000 bis 1499
//   NR=123 node test/zufall.js       nur diese eine, mit Protokoll
import { pathToFileURL } from 'node:url';
import { falscherRoboter } from './roboter.js';
import { Roboter } from '../js/roboter.js';
import { fahreProgramm, Gestoppt } from '../js/fahrt.js';

// --- Zeit, die nur vergeht, wenn alle warten ------------------------------------------------

const echt = { setTimeout, clearTimeout, setInterval, clearInterval, setImmediate, jetzt: Date.now, leistung: performance.now };
let um = 0, nr = 0, uhren = [];

function stelle(tue, ms = 0, werte = [], alle = 0) {
  const u = { nr: ++nr, um: um + Math.max(ms, 0), tue, werte, alle };
  let i = uhren.length;
  while (i && uhren[i - 1].um > u.um) i--;
  uhren.splice(i, 0, u);
  return u.nr;
}
const stopp = (n) => { uhren = uhren.filter((u) => u.nr !== n); };

// spaet: um wie viele ms eine Uhr jedes Mal zu spät kommt, wie am iPad
export function spuleVor(spaet = () => 0) {
  um = 1e6; uhren = [];
  globalThis.setTimeout = (tue, ms = 0, ...werte) => stelle(tue, ms + spaet(), werte);
  globalThis.setInterval = (tue, ms, ...werte) => stelle(tue, ms, werte, ms);
  globalThis.clearTimeout = globalThis.clearInterval = stopp;
  Date.now = () => Math.round(um);
  performance.now = () => um;
}
export function normaleZeit() {
  Object.assign(globalThis, { setTimeout: echt.setTimeout, setInterval: echt.setInterval, clearTimeout: echt.clearTimeout, clearInterval: echt.clearInterval });
  Date.now = echt.jetzt; performance.now = echt.leistung;
}
// Läuft, bis fertig() stimmt oder die Zeit um ist. Zwischen zwei Uhren kommen alle Versprechen dran.
export async function lauf(fertig, hoechstens) {
  const ende = um + hoechstens;
  while (true) {
    await new Promise((ok) => echt.setImmediate(ok));
    if (fertig()) return true;
    const u = uhren.shift();
    if (!u || u.um > ende) { if (u) uhren.unshift(u); um = ende; return false; }
    um = u.um;
    if (u.alle) { stelle(u.tue, u.alle, u.werte, u.alle); uhren.find((v) => v.nr === nr).nr = u.nr; }
    u.tue(...u.werte);
  }
}

// --- Eine Fahrt ---------------------------------------------------------------------------

const wuerfel = (samen) => { // mulberry32
  let a = samen * 0x9e3779b1 | 0;
  return () => { a = a + 0x6d2b79f5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
};

function plane(samen) {
  const z = wuerfel(samen), zwischen = (a, b) => a + (b - a) * z(), ganz = (a, b) => Math.floor(zwischen(a, b + 1)), aus = (...w) => w[ganz(0, w.length - 1)], ja = (p) => z() < p;
  let id = 0;
  const wand = () => ({ id: ++id, tut: 'fahre_bis', ziel: 'wand', abstand: aus(5, 10, 10, 20, 20, 30, 50) });
  const tempo = () => aus({ tempo: 30 }, { tempo: 50 }, { tempo: 80 }, { tempo: 80 }, { tempo: 50, nachAbstand: true });
  const block = () => aus(wand, wand, wand, () => ({ id: ++id, tut: 'fahre', cm: aus(-40, -20, -10, 20) }), () => ({ id: ++id, tut: 'drehe', grad: aus(90, -90, 180) }),
    () => ({ id: ++id, tut: 'drehe_bis', sinn: aus(1, -1) }), () => ({ id: ++id, tut: 'folge' }), () => ({ id: ++id, tut: 'tempo', ...tempo() }),
    () => ({ id: ++id, tut: 'wenn', ob: 'wand', abstand: aus(20, 40), horcht: null, drin: true, dann: [{ id: ++id, tut: 'fahre', cm: -20 }], sonst: [] }))();
  const bloecke = [{ id: ++id, tut: 'tempo', ...tempo() }];
  if (ja(0.25)) bloecke.push({ id: ++id, tut: 'piepser', an: true });
  if (ja(0.6)) bloecke.push(wand()); else for (let i = ganz(1, 3); i--;) bloecke.push(block());
  const drin = bloecke.filter((b) => b.tut !== 'piepser');
  const programm = ja(0.3) ? [{ id: ++id, drin, mal: ja(0.5) ? null : ganz(2, 3) }] : bloecke;
  const f = { z, zwischen, ja, programm, versuch: ja(0.5), tiefe: zwischen(25, 280), breite: zwischen(120, 300),
    stoppt: programm[0].mal === null ? zwischen(8000, 25000) : ja(0.35) ? zwischen(50, 6000) : 0,
    // Wie schlecht der Sensor ist. Am echten Roboter: etwa alle 100 ms ein Wert, ab und zu fehlt einer, kaum zwei hintereinander.
    sensor: aus('gut', 'gut', 'echt', 'echt', 'echt', 'lücken', 'hängt', 'im Stand blind', 'beides'),
    verzug: zwischen(60, 200), mass: zwischen(0.94, 1.03), nachlauf: zwischen(2, 8), antwort: zwischen(60, 160), traege: ja(0.15) ? 3 : 1, los: ja(0.2) ? zwischen(100, 350) : 0,
    // Manche Firmware kennt den Motorbefehl nicht oder schweigt beim Fahren. Und selten geht eine Antwort verloren.
    art: aus(...Array(8).fill('gut'), 'dumm', 'taub'), verliert: ja(0.2) ? 0.02 : 0 };
  f.ton = zwischen(50, 250); // So lange lässt ihn ein Piep nicht antworten. Das passt zum Protokoll in echt.js.
  f.motor = zwischen(40, 200); // So viel länger dauert eine Messung, die zugleich ein Tempo schickt.
  f.zappelt = aus(0, 0, 0.1, 0.4); // Am echten Roboter kam im Stand meist genau derselbe Wert.
  // Jemand hält etwas davor und nimmt es wieder weg, oft in einem Zimmer, in dem dahinter kein Echo mehr kommt.
  if (ja(0.12)) {
    const sanft = ja(0.5), soll = sanft ? 15 : aus(10, 20, 30);
    f.kiste = { bei: zwischen(25, 120), bis: zwischen(7000, 14000), soll };
    f.tiefe = aus(zwischen(220, 280), 600);
    if (f.tiefe > 300) f.breite = 700;
    f.art = 'gut'; f.sensor = aus('gut', 'echt'); f.stoppt = f.kiste.bis + 12000;
    f.programm = [{ id: ++id, mal: null, drin: [{ id: ++id, tut: 'tempo', ...(sanft ? { tempo: 50, nachAbstand: true } : { tempo: aus(30, 50, 80) }) },
      ...(sanft && ja(0.5) ? [{ id: ++id, tut: 'fahre', cm: 100 }, ...(ja(0.5) ? [{ id: ++id, tut: 'fahre', cm: -100 }] : [])] : [{ id: ++id, tut: 'fahre_bis', ziel: 'wand', abstand: soll }])] }];
  }
  return f;
}

// band: ein Mitschnitt, der alles mithört. spaet: siehe spuleVor()
export async function fahrt(samen, { sag = () => {}, protokoll = () => {}, statt = {}, band, spaet } = {}) {
  const f = { ...plane(samen), ...statt }, { z, ja, zwischen } = f, klagen = [], klage = (was) => { if (!klagen.includes(was)) klagen.push(was); };
  spuleVor(spaet);
  globalThis.window = globalThis;
  try {
    falscherRoboter(f.art);
    const { R } = globalThis;
    let los = um;
    // Ein rechteckiges Zimmer. Der Roboter ist sein Sensor: ein Punkt, der nach vorne schaut.
    const ort = { x: 0, y: f.breite / 2 }, frei = () => {
      const g = R.grad() * Math.PI / 180, dx = Math.cos(g), dy = Math.sin(g);
      const tiefe = f.kiste && um - los < f.kiste.bis ? Math.min(f.tiefe, f.kiste.bei) : f.tiefe;
      return Math.min(dx > 1e-6 ? (tiefe - ort.x) / dx : dx < -1e-6 ? (300 + ort.x) / -dx : Infinity, dy > 1e-6 ? (f.breite - ort.y) / dy : dy < -1e-6 ? ort.y / -dy : Infinity);
    };
    let schritt = null, gefahren = 0, war = 0, drueckt = 0, nase = false, zuvor = 'drehe', gesehen = false, stoerung = null, bis = 0, wert = 300, ruhtSeit = 0, blick = 0;
    const verlauf = [], gut = ['gut', 'echt'].includes(f.sensor), streng = f.art === 'gut'; // Andere Firmware sieht unterwegs wenig oder nichts, da genügt „nicht richtig dagegen“.
    const nimm = () => {
      const weit = R.weit(), weg = f.mass * (weit - war), g = R.grad() * Math.PI / 180;
      war = weit; gefahren += Math.abs(weg);
      if (weg || g !== blick) ruhtSeit = um;
      blick = g;
      const geht = weg > 0 ? Math.min(weg, Math.max(0, frei())) : weg;
      if (weg > 0 && weg - geht > 1e-6 && gesehen && !nase && (['fahre_bis', 'folge'].includes(schritt?.tut) || schritt?.sanft)) drueckt += weg - geht;
      ort.x += geht * Math.cos(g); ort.y += geht * Math.sin(g);
      verlauf.push([um, frei()]);
      if (verlauf.length > 100) verlauf.shift();
    };
    setInterval(nimm, 10);
    setInterval(() => {
      if (um >= bis) {
        const steht = !R.fahrt && !R.rollt, art = f.sensor === 'beides' ? (ja(0.5) ? 'lücken' : 'hängt') : f.sensor;
        stoerung = null; bis = um;
        if (art === 'echt' && ja(0.05)) { stoerung = 'fehlt'; bis = um + 90; }
        if (art === 'lücken' && ja(0.12)) { stoerung = 'fehlt'; bis = um + zwischen(90, 700); }
        if (art === 'hängt' && ja(0.12)) { stoerung = 'hängt'; bis = um + zwischen(90, 1200); }
        if (art === 'im Stand blind' && steht && ja(0.6)) { stoerung = 'fehlt'; bis = um + zwischen(90, 900); }
      }
      if (stoerung === 'hängt') return;
      const da = verlauf.findLast(([t]) => t <= um - f.verzug)?.[1] ?? frei();
      wert = stoerung === 'fehlt' || da < 5 || da > 300 ? 300 : Math.round(10 * (da + zwischen(-f.zappelt, f.zappelt))) / 10;
    }, 100);
    R.cm = () => { if (wert < 300) gesehen = true; return wert; };
    R.nachlauf = f.nachlauf; R.spaet = f.los; R.ton = f.ton; R.motor = f.motor;
    const dauert = () => f.antwort * zwischen(0.8, 1.2) * (f.traege > 1 && ja(0.1) ? f.traege : 1);
    R.dauert = (vor, wieweit, tempo) => 300 + 1000 * Math.abs(wieweit) / (vor ? 0.34 * tempo : 6 * tempo * 64.5 / 115);
    let weg = 0; // Drei hintereinander wäre keine schlechte Verbindung, sondern gar keine.
    R.verschluckt = () => { weg = ja(f.verliert) && weg < 2 ? weg + 1 : 0; return weg > 0; };
    Object.defineProperty(R, 'traege', { get: dauert }); Object.defineProperty(R, 'normal', { get: dauert });

    const roboter = new Roboter({ beiPaket: (wohin, b) => band?.paket(wohin, b), protokolliere: (t) => protokoll(`${((um - 1e6) / 1000).toFixed(1)} s, ${frei().toFixed(1)} cm frei: ${t}`) });
    let fertig = false, fehler = null;
    const verbunden = roboter.verbinde().then(() => { fertig = true; }, (e) => { fehler = e; fertig = true; });
    await lauf(() => fertig, 20000); await verbunden;
    if (fehler) return { samen, klagen: [`verbindet nicht: ${fehler.message}`], f };
    roboter.versuch = f.versuch;

    const abbruch = new AbortController(), nichts = async () => {}, platz = new Proxy({}, { get: () => nichts });
    const alleSchritte = new Map(), sammle = (l, sanft = false) => { for (const s of l) { if (s.tut === 'tempo') sanft = Boolean(s.nachAbstand); alleSchritte.set(s.id, { ...s, sanft: sanft && s.tut === 'fahre' }); for (const d of [s.drin, s.dann, s.sonst]) if (Array.isArray(d)) sanft = sammle(d, sanft); } return sanft; };
    sammle(f.programm);
    fertig = false;
    let anfangs = 0;
    band?.beginne({ art: 'programm', programm: f.programm, roboter: roboter.stand() });
    // Nach „fahre bis zur Wand“ soll er da stehen, wo er soll. Bei schlechtem Sensor darf er weiter weg sein, aber nicht zu nah.
    const pruefe = () => {
      if (schritt?.tut !== 'fahre_bis' || abbruch.signal.aborted) return;
      nimm();
      const noch = frei(), soll = schritt.abstand;
      if (anfangs < soll - 2 || !streng) return;
      // Fast davor los und dabei nichts gesehen: Da kann er nicht rechtzeitig halten.
      if (!gut && anfangs < soll + 30) return;
      if (gesehen && soll > 5 && f.traege === 1 && !f.verliert && noch < soll * 0.45) klage(`zu nah: ${noch.toFixed(1)} statt ${soll} cm`);
      if (gut && !f.kiste && anfangs < 185 && noch > soll + 6) klage(`zu weit weg: ${noch.toFixed(1)} statt ${soll} cm`);
    };
    los = um;
    if (f.kiste) setTimeout(() => {
      nimm();
      // Nimmt sie jemand weg, während er noch rollt oder ganz dicht davor steht, darf er stehen bleiben: Das könnte auch eine schräge Wand sein.
      const da = ort.x;
      if (um - ruhtSeit < 4000 || f.kiste.bei - ort.x < 8 || f.verliert) return; // Mit verlorenen Antworten dauert es länger.
      setTimeout(() => { nimm(); if (!fertig && ort.x - da < 20) klage(`fährt nicht weiter, wenn das Hindernis weg ist: ${(ort.x - da).toFixed(0)} cm in 11 s`); }, 11000);
    }, f.kiste.bis);
    fahreProgramm(f.programm, { platz, roboter, signal: abbruch.signal, warteBis: nichts, lausche: async () => 0,
      beiSchritt: (id) => {
        pruefe(); schritt = alleSchritte.get(id); anfangs = frei();
        // Bekannte Grenze: Steht er gleich nach einer Drehung mit der Nase an einer Wand, hört er sie nicht und weiß nichts von ihr.
        if (['fahre', 'fahre_bis', 'folge', 'drehe', 'drehe_bis'].includes(schritt.tut)) { nase = zuvor.startsWith('drehe') && anfangs < 5; zuvor = schritt.tut; }
      } })
      .then(() => { pruefe(); fertig = true; }, (e) => { fehler = e; fertig = true; }).finally(() => band?.beende('fertig'));
    if (f.stoppt) {
      if (!await lauf(() => fertig, f.stoppt)) {
        nimm();
        const vorher = gefahren, grad = R.grad();
        band?.marke('stopp');
        abbruch.abort(); roboter.stoppe().catch(() => {});
        await lauf(() => false, 700); nimm();
        const rollte = gefahren - vorher, dann = gefahren, wo = R.grad();
        if (rollte > 13) klage(`rollt nach Stopp ${rollte.toFixed(1)} cm`);
        if (Math.abs(wo - grad) > (streng ? 25 : 45)) klage(`dreht nach Stopp ${(wo - grad).toFixed(0)} Grad`);
        await lauf(() => false, 5000); nimm();
        if (gefahren - dann > 0.5 || Math.abs(R.grad() - wo) > 1) klage(`fährt nach Stopp wieder los: ${(gefahren - dann).toFixed(1)} cm, ${(R.grad() - wo).toFixed(0)} Grad`);
        if (!fertig) klage('das Programm endet nach Stopp nicht');
      }
    } else if (!await lauf(() => fertig, 400000) && ![...alleSchritte.values()].some((s) => s.tut === 'folge')) klage('kommt nicht ans Ende'); // Einer Wand folgt er ewig.
    // Mit straight() und turn() wartet er auf die eine Antwort am Ende. Geht die verloren, bricht er mit einer Meldung ab.
    if (fehler && !(fehler instanceof Gestoppt) && fehler.grund !== 'gestoppt' && !(f.art === 'dumm' && f.verliert)) klage(`bricht ab: ${fehler.grund ?? fehler.stack}`);
    if (drueckt > (streng ? 1.5 : gut ? 8 : Infinity)) klage(`schiebt ${drueckt.toFixed(1)} cm gegen die Wand`);
    if (R.ohneEnde) klage(`Bewegung ohne Ende: ${R.ohneEnde}`);
    if (R.zuFrueh) klage(`fährt los, bevor die vorige Fahrt fertig ist: ${R.zuFrueh}`);
    if (R.unbekannt) klage(`unbekannter Befehl: ${R.unbekannt}`);
    sag((um - los) / 1000);
    return { samen, klagen, f, dauer: (um - los) / 1000 };
  } finally { normaleZeit(); }
}

const kurz = (l) => l.map((s) => (s.drin && s.tut !== 'wenn' ? `${s.mal ?? 'immer'}×[${kurz(s.drin)}]` : [s.tut, s.nachAbstand ? 'nach Abstand' : s.tempo ?? s.abstand ?? s.cm ?? s.grad ?? s.sinn ?? ''].join(' ').trim())).join(', ');
export const beschreibe = ({ samen, klagen, f }) => `Fahrt ${samen}: ${klagen.join('; ')}\n     ${kurz(f.programm)} | Wand ${f.tiefe.toFixed(0)} cm, Sensor ${f.sensor}, Verzug ${f.verzug.toFixed(0)} ms, Maß ${f.mass.toFixed(2)}, rollt ${f.nachlauf.toFixed(0)}${f.art === 'gut' ? '' : `, Firmware ${f.art}`}${f.verliert ? ', verliert Antworten' : ''}${f.versuch ? ', in einem Zug' : ''}${f.kiste ? `, Kiste bei ${f.kiste.bei.toFixed(0)} cm für ${(f.kiste.bis / 1000).toFixed(0)} s` : ''}${f.stoppt ? `, Stopp nach ${(f.stoppt / 1000).toFixed(1)} s` : ''}`;

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const eine = Number(process.env.NR ?? 0), wieViele = eine ? 1 : Number(process.argv[2] ?? 500), ab = eine || Number(process.argv[3] ?? 1), beginn = echt.leistung.call(performance);
  let schlecht = 0, zeit = 0;
  for (let i = ab; i < ab + wieViele; i++) {
    const e = await fahrt(i, eine ? { protokoll: console.log } : {});
    zeit += e.dauer ?? 0;
    if (e.klagen.length || eine) { schlecht += e.klagen.length ? 1 : 0; console.log(beschreibe(e)); }
  }
  console.log(`${wieViele} Fahrten, ${schlecht} mit Fehlern, ${(zeit / 60).toFixed(0)} Minuten Fahrt in ${((echt.leistung.call(performance) - beginn) / 1000).toFixed(1)} s`);
  process.exitCode = schlecht ? 1 : 0;
}
