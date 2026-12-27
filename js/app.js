// Verbindet alles: Blöcke, Übungsplatz, Roboter und gespeicherte Programme.

import { richteEin, lade, speichere, hebeHervor, zeigeRunden, sperre, BEISPIEL, LEER } from './bloecke.js';
import { programmAus, kurzfassung, tutWas, hatPiepser, kommtVor, ZEICHEN, ZIEL, HANDWEIT, EINZELN, LAUSCHEN } from './programm.js';
import { fahreProgramm, Gestoppt, schlafe } from './fahrt.js';
import { Messung, SCHRITTE } from './messfahrt.js';
import { Mitschnitte } from './mitschnitt.js';
import { weckePiepser, stillePiepser } from './piep.js';
import { Platz } from './platz.js';
import { Roboter } from './roboter.js';
import { Speicher } from './speicher.js';
import { spurbild } from './spurbild.js';
import { AUFGABEN, aufgabe, aufgabenbild } from './aufgaben.js';
import { BILDER } from './bilder.js';
import { Vormachen } from './vormachen.js';
import { zeichnung } from './kachelfeld.js';

const $ = (id) => document.getElementById(id);

// Blockly misst die Texte beim Zeichnen: Die Schrift muss vorher da sein.
await Promise.race([
  Promise.all([document.fonts.load('600 17px Fredoka'), document.fonts.load('500 17px Fredoka')]),
  new Promise((ok) => setTimeout(ok, 1500)),
]).catch(() => {});

const speicher = new Speicher({ beispiel: BEISPIEL });
const flaeche = richteEin($('bloecke'));
const platz = new Platz($('platz'));
const STAND = new URL(import.meta.url).searchParams.get('v') ?? 'ohne Nummer'; // kommt beim Veröffentlichen dazu, siehe werkzeug/seite.js
const protokoll = [];
// Nur wenn sonst nichts los ist
const vormachen = new Vormachen(flaeche, () => !abbruch && !document.querySelector('dialog[open]'));
const mitschnitte = new Mitschnitte({ beiAenderung: zeigeMitschnitte });
const roboter = new Roboter({
  beiZustand(z) { mitschnitte.marke(`zustand ${z}`); zeigeZustand(); },
  protokolliere: notiere,
  beiPaket: (wohin, bytes) => mitschnitte.paket(wohin, bytes),
});

function notiere(zeile) {
  mitschnitte.notiz(zeile);
  protokoll.push(`${new Date().toLocaleTimeString('de-DE')} ${zeile}`);
  protokoll.splice(0, protokoll.length - 60);
}

let abbruch = null; // läuft gerade eine Fahrt?
let hinweisBis = 0; // so lange bleibt ein Hinweis stehen
let ansageUhr = 0, stoppUhr = 0;
let wirdGezeigt = false; // Blockly meldet auch beim Öffnen lauter neue Blöcke

// --- Meldungen -------------------------------------------------------------

// Meldungen liegen kurz über den Blöcken und verschwinden von selbst.
// bleibt: erst weg, wenn man sie antippt oder weiterbaut. still: steht schon im
// Bild (Runden an den Schleifen), nur die Sprachausgabe liest sie vor.
function melde(text, { fehler = false, bleibt = fehler, still = false } = {}) {
  clearTimeout(ansageUhr);
  $('meldung').textContent = text;
  $('ansage').classList.toggle('fehler', fehler);
  $('ansage').classList.toggle('still', still);
  if (!bleibt && !still) ansageUhr = setTimeout(schweige, 6000);
}

const schweige = () => $('ansage').classList.add('still');

const AKKU_SCHWACH = 20; // Prozent

const HILFE = {
  'kein-bluetooth': ['Dieser Browser kann kein Bluetooth', [
    'Öffne die Seite auf dem iPad in der App „Bluefy“. Safari kann keine Roboter verbinden.',
    'Auf dem Übungsplatz am Bildschirm kannst du auch ohne Roboter fahren.',
  ]],
  'nicht-gefunden': ['Der Roboter antwortet nicht auf Bluetooth', [
    'Schalte den Roboter aus und wieder ein.',
    'Schließe andere Apps und Seiten, die mit ihm verbunden sind. Er kann nur eine Verbindung.',
    'Tipp noch einmal auf „Roboter verbinden“.',
  ]],
  'keine-antwort': ['Verbunden, aber der Roboter sagt nichts', [
    'Ist der Schalter am Akku an? Nur mit USB-Kabel hört er zu, antwortet aber nicht.',
    'Schalte ihn aus und wieder ein und tipp dann auf „Roboter verbinden“.',
  ]],
  getrennt: ['Die Verbindung ist abgerissen', [
    'Geh mit dem iPad näher an den Roboter.',
    'Tipp auf „Roboter verbinden“ und versuch es noch einmal.',
  ]],
  app: ['Das war ein Fehler in der App', [
    'Der Roboter kann nichts dafür. Lade die Seite neu und versuch es noch einmal.',
    'Kommt das wieder, hilft das Protokoll hier unten beim Suchen.',
  ]],
};

// Das Neueste oben, damit es auf ein Bildschirmfoto passt
function zeigeProtokoll() {
  for (const e of document.querySelectorAll('details pre')) e.textContent = [...protokoll.length ? [...protokoll].reverse() : ['Noch keine Einträge'], `App-Stand ${STAND}`].join('\n');
}

function hilf(grund) {
  const [titel, schritte] = HILFE[grund] ?? HILFE.app;
  $('hilfe-titel').textContent = titel;
  $('hilfe-schritte').replaceChildren(...schritte.map((s) => element('li', s)));
  zeigeProtokoll();
  $('hilfe').showModal();
}

function element(art, text, klasse = '') {
  const e = document.createElement(art);
  e.textContent = text;
  if (klasse) e.className = klasse;
  return e;
}

// --- Zustand der Knöpfe ----------------------------------------------------

// Zu sehen ist nur, was gerade geht. Es gibt immer nur einen Startknopf: ohne
// Roboter „Probefahrt“, mit Roboter „Roboter los!“.
function zeigeZustand() {
  const z = roboter.zustand;
  const da = z === 'bereit', sucht = z === 'verbinde';
  const schwach = da && roboter.akkuStand > 0 && roboter.akkuStand <= AKKU_SCHWACH;
  $('zustand').dataset.zustand = z;
  $('zustand').classList.toggle('schwach', schwach);
  $('zustand').hidden = !da;
  // Der Akku steht nur oben, wenn er bald leer ist, sonst auf der Karte.
  $('zustand-text').textContent = schwach ? `Akku nur ${roboter.akkuStand} %` : 'Verbunden';
  $('karte-text').textContent = `Der Roboter ist verbunden.${roboter.akkuStand ? ` Sein Akku hat ${roboter.akkuStand} %.` : ''}${schwach ? ' Lade ihn bald auf.' : ''}`;
  $('verbinden').hidden = da;
  $('verbinden').disabled = sucht;
  $('verbinden').textContent = sucht ? 'Suche Roboter …' : 'Roboter verbinden';
  $('los').hidden = !da;
  $('probefahrt').hidden = da;
  $('probefahrt').disabled = sucht;
  for (const id of ['ortsschild', 'neu', 'oeffnen']) $(id).disabled = sucht;
  if (!da) $('karte').close();
  $('platz-zu').hidden = Boolean(abbruch);
  sperre(flaeche, Boolean(abbruch));
}

// --- Bauen oder fahren -----------------------------------------------------

// Beim Bauen: Kopfzeile, Blockauswahl und Blöcke. Beim Fahren: das Programm,
// Stopp und bei der Probefahrt der Übungsplatz, sonst nichts.
const ordne = ({ platz: offen, faehrt: unterwegs }) => () => {
  $('uebungsplatz').hidden = !offen;
  document.body.classList.toggle('unterwegs', unterwegs);
  flaeche.getFlyout().zeige(!unterwegs);
};
const schliessePlatz = () => flaeche.ansicht.umbau(ordne({ platz: false, faehrt: false }));

function zeigeStopp(an) {
  clearTimeout(stoppUhr);
  $('stopp').hidden = !an;
}

// Wer weiterbaut, ist mit der Probefahrt fertig. Ein offenes Zahlenrad würde
// dabei zugehen, darum erst danach.
function raeumePlatz() {
  if (abbruch || $('uebungsplatz').hidden) return;
  // Bei einer Aufgabe muss man beim Bauen sehen, wo die Sterne liegen. Der Roboter steht wieder am Start.
  if (platz.aufgabe) { $('geschafft').hidden = true; platz.zurueck(); return; }
  if (globalThis.Blockly.DropDownDiv.isVisible()) setTimeout(raeumePlatz, 250);
  else schliessePlatz();
}

// --- Fahren ----------------------------------------------------------------

function programmZumFahren() {
  const programm = programmAus(speichere(flaeche));
  if (tutWas(programm)) return programm;
  melde('Es fehlt noch ein Block. Zieh einen von links an den grünen Block.', { fehler: true });
  vormachen.zeige();
  return null;
}

// „warte bis“: Die Karte zeigt, worauf der Roboter wartet. Bei der Probefahrt tippt
// man sie an, statt zu klatschen. In echt zeigt ein Balken, was der Sensor merkt.
// folgt: Danach läuft er der Hand hinterher.
async function warteBis(zeichen, echt, signal, folgt) {
  const { bitte, erst, mal = 1 } = ZEICHEN[zeichen];
  const balken = $('pegel');
  balken.value = 0;
  balken.hidden = !echt || zeichen === 'joystick';
  await mitKarte(zeichen, mal, bitte, echt, signal, (getippt) => (echt
    ? echt.warteBis(zeichen, signal, (anteil, schon) => {
      balken.value = anteil;
      $('warten-text').textContent = schon ? erst : bitte;
    }, folgt)
    : getippt()));
  if (folgt) melde('Der Roboter folgt deiner Hand. Nimm sie weg, dann geht es weiter.');
}

// „wenn es klatscht“: Er horcht nur kurz, der Balken zeigt, wie lange noch. Gibt zurück,
// wie oft es geklatscht hat. horcht wie in programm.js
async function lausche(horcht, echt, signal) {
  const balken = $('pegel'), anfang = Date.now();
  const zeige = () => { balken.value = Math.max(0, 1 - (Date.now() - anfang) / LAUSCHEN); };
  zeige();
  balken.hidden = false;
  const uhr = setInterval(zeige, 60);
  try {
    return await mitKarte('klatsch1', horcht || 2, ['Klatscht es 1-mal oder 2-mal?', 'Klatscht es?', 'Klatscht es 2-mal?'][horcht], echt, signal,
      (getippt) => (echt ? echt.horche(horcht, signal, () => {}, LAUSCHEN) : getippt(LAUSCHEN)));
  } finally { clearInterval(uhr); }
}

// Zeigt die Karte mit mal Bildern, solange tue läuft. getippt(ms) wartet, bis alle Bilder
// angetippt sind, und gibt zurück, wie viele. Mit ms ist Schluss, wenn so lange nichts
// kommt oder nach einem Tipp kein zweiter.
async function mitKarte(zeichen, mal, text, echt, signal, tue) {
  const karte = $('warten'), bilder = $('warten-bilder');
  bilder.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${zeichnung(zeichen, { ...ZEICHEN[zeichen], mal: 1 })}</svg>`.repeat(mal);
  $('warten-text').textContent = text;
  karte.disabled = Boolean(echt);
  karte.hidden = false;
  melde(`Der Roboter wartet: ${text}`, { still: true });
  const getippt = (ms) => new Promise((ok, nein) => {
    let zahl = 0, uhr = ms && setTimeout(ok, ms, 0);
    karte.onclick = () => {
      bilder.children[zahl++]?.classList.add('da');
      clearTimeout(uhr);
      if (zahl >= mal) ok(zahl);
      else if (ms) uhr = setTimeout(ok, EINZELN, zahl);
    };
    signal.addEventListener('abort', () => nein(new Gestoppt()), { once: true });
  });
  try { return await tue(getippt); } finally {
    karte.hidden = true;
    karte.onclick = null;
  }
}

// echt: null für die Probefahrt am Bildschirm, sonst der verbundene Roboter
async function starte(echt) {
  if (abbruch) return;
  const programm = programmZumFahren();
  if (!programm) return;
  const { aufgabe: spielt } = platz;
  if (spielt || (!echt && hatPiepser(programm))) weckePiepser();
  $('geschafft').hidden = true;
  merke();
  speicher.version('gestartet');
  const wo = echt ? 'Der Roboter fährt.' : 'Probefahrt.';
  let angehalten = false, vermisst = '', geschafft = false;
  abbruch = new AbortController();
  zeigeZustand();
  zeigeStopp(true);
  // Mit Roboter fährt der am Bildschirm bei einer Aufgabe mit und holt die Sterne.
  const zeigtPlatz = !echt || Boolean(spielt);
  flaeche.ansicht.beginneFahrt(ordne({ platz: zeigtPlatz, faehrt: true }), $('stopp'));
  platz.stelleAuf(programm);
  // Mit „für immer“ wäre die Fahrt sonst nie geschafft.
  platz.beiStern = () => {
    if (platz.fehlen || !kommtVor(programm, (s) => s.drin && !s.mal)) return;
    geschafft = true;
    const diese = abbruch;
    setTimeout(() => { if (abbruch === diese) stoppe(); }, 700);
  };
  melde(wo, { still: true });
  const { signal } = abbruch;
  if (echt) schneideMit({ art: 'programm', programm });
  let wie = 'fertig';
  try {
    await echt?.bereite(programm, () => melde('Der Roboter übt noch kurz …', { bleibt: true }));
    melde(wo, { still: true });
    await fahreProgramm(programm, {
      platz,
      roboter: echt,
      signal,
      warteBis: (zeichen, folgt) => warteBis(zeichen, echt, signal, folgt),
      lausche: (horcht) => lausche(horcht, echt, signal),
      beiSchritt: (id) => hebeHervor(flaeche, id),
      beiNichts({ tut, ziel, cm }) {
        // Erst am Ende: In einer Schleife „vorwärts, rückwärts“ ist Stehenbleiben ganz normal.
        if (tut === 'fahre') { vermisst ||= cm > 0 ? `Tempo nach Abstand: ${HANDWEIT} cm vor einem Hindernis bleibt er stehen.` : `Tempo nach Abstand: Rückwärts fährt er nur, wenn vorne etwas näher als ${HANDWEIT} cm ist.`; return; }
        vermisst = !ziel ? 'Hier ist nirgends genug Platz. Der Roboter hat sich einmal rundherum gedreht.' : `${ZIEL[ziel].fehlt} gefunden. Nach 2 Metern hält der Roboter an.${echt && ZIEL[ziel].sieht ? ' Farben und Linien sieht er am besten auf hellem Boden.' : ''}`;
        hinweisBis = Date.now() + 5000;
        melde(vermisst);
      },
      beiRunde(runden) {
        zeigeRunden(flaeche, runden);
        if (Date.now() < hinweisBis) return;
        melde([wo, ...runden.map((r, i) => (r.ja !== undefined ? `Antwort: ${r.ja ? 'ja' : 'nein'}.` :
          `${i ? 'Schleife darin: ' : ''}Runde ${r.runde}${r.von ? ` von ${r.von}` : ''}.`))].join(' '), { still: true });
      },
    });
    if (spielt) {
      geschafft = !platz.fehlen;
      await schlafe(500, signal); // damit man den letzten Stern noch fliegen sieht und hört
    }
    if (geschafft) feiere();
    else if (vermisst) melde(vermisst);
    else if (spielt) { melde('Noch nicht alle Sterne. Bau dein Programm um und versuch es noch einmal!'); platz.rufe(); }
    else if (echt) melde('Fertig gefahren!');
    else melde('Fertig! Zum echten Fahren tippst du oben auf „Roboter verbinden“.');
  } catch (fehler) {
    angehalten = true;
    wie = fehler.grund ?? fehler.name;
    if (fehler instanceof Gestoppt || fehler.grund === 'gestoppt') {
      if (geschafft) feiere(); else melde('Angehalten.');
    } else {
      abbruch.abort();
      roboter.stoppe().catch(() => {});
      // Ohne Zeile im Protokoll ließe sich von außen nicht finden, woran es lag.
      notiere(`Abgebrochen: ${fehler.grund === 'keine-antwort' ? `keine Antwort auf ${roboter.gefragt.slice(0, 80)}` : fehler.grund ?? `${fehler.name}, ${fehler.message}`}`);
      melde('Die Fahrt ist abgebrochen.', { fehler: true });
      hilf(fehler.grund);
    }
  } finally {
    abbruch = null;
    if (echt) mitschnitte.beende(wie);
    stillePiepser();
    hebeHervor(flaeche);
    zeigeRunden(flaeche);
    flaeche.ansicht.beendeFahrt(ordne({ platz: zeigtPlatz, faehrt: false }));
    zeigeZustand();
    // Rollt der echte Roboter noch aus, kann man noch einmal auf Stopp drücken.
    zeigeStopp(Boolean(echt && angehalten && roboter.verbunden));
    stoppUhr = setTimeout(zeigeStopp, 6000, false);
  }
}

// Alle Sterne geholt: Es gibt einen großen, und ein Pfeil führt zur nächsten Aufgabe.
function feiere() {
  const p = speicher.aktuell;
  p.geschafft = true;
  merke();
  schweige();
  $('naechste').hidden = !aufgabe(p.aufgabe + 1, p.art);
  $('geschafft').hidden = false;
}

function stoppe() {
  mitschnitte.marke('stopp');
  abbruch?.abort();
  roboter.stoppe().catch(() => {});
}

// --- Verbinden -------------------------------------------------------------

async function verbinde() {
  schneideMit({ art: 'verbinden' });
  try {
    await roboter.verbinde();
    melde('Verbunden! Stell den Roboter auf den Boden. „Roboter los!“ fährt in echt.');
    await leseAkku();
    mitschnitte.beende('fertig');
  } catch (fehler) {
    mitschnitte.beende(fehler.grund);
    if (fehler.grund === 'abgebrochen') melde('Kein Roboter ausgewählt.');
    else { notiere(`Verbinden geht nicht: ${fehler.grund}`); melde('Verbinden hat nicht geklappt.', { fehler: true }); hilf(fehler.grund); }
  }
}

async function leseAkku() {
  roboter.akkuStand = await roboter.akku().then((n) => Math.round(n) || null, () => null);
  zeigeZustand();
}

// Klappt eine Karte unter ihrem Knopf auf. Ein Tipp daneben schließt sie.
function stelleUnter(karte, knopf) {
  const { left, bottom } = knopf.getBoundingClientRect();
  karte.style.margin = `${bottom + 8}px auto auto ${Math.max(12, Math.min(left, innerWidth - karte.offsetWidth - 12))}px`;
}

function klappeAuf(karte, knopf) {
  karte.showModal();
  stelleUnter(karte, knopf);
}

async function trenne() {
  await roboter.stoppe().catch(() => {});
  roboter.schliesse();
  melde('Der Roboter ist getrennt.');
}

// --- Programme und Versionen -----------------------------------------------

function merke() {
  speicher.merke(speichere(flaeche));
  if (speicher.gehtNicht) melde('Achtung: Dieses Gerät kann nichts speichern. Beim Schließen ist das Programm weg.', { fehler: true });
}

function zeigeProgramm() {
  $('name').textContent = speicher.aktuell.name;
  wirdGezeigt = true;
  const { stand, art } = speicher.aktuell;
  platz.inFeldern = art === 'bilder';
  platz.aufgabe = aufgabe(speicher.aktuell.aufgabe, art);
  platz.felder = platz.inFeldern || Boolean(platz.aufgabe);
  document.body.classList.toggle('bilder', platz.inFeldern);
  lade(flaeche, stand, art);
  platz.stelleAuf([]);
  $('geschafft').hidden = true;
  flaeche.ansicht.umbau(ordne({ platz: Boolean(platz.aufgabe), faehrt: false }));
  merke();
  vormachen.warte();
}

const zeitpunkt = (ms) => new Date(ms).toLocaleString('de-DE', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
// „geladen“ steht in Versionen aus der Zeit, als es Hochladen gab.
const ANLASS = { gestartet: 'gestartet', geladen: 'hochgeladen', ersetzt: 'vor dem Zurückholen' };

// Erst Bilder oder Wörter, dann ein leeres Blatt oder eine Aufgabe. Ein Stern: schon geschafft.
function zeigeAufgaben(art) {
  const blatt = document.createElement('button');
  blatt.type = 'button';
  blatt.className = 'leer';
  blatt.innerHTML = `${$('neu').innerHTML}Leer`;
  blatt.addEventListener('click', () => neuesProgramm(art));
  $('neu-aufgaben').replaceChildren(blatt, ...AUFGABEN.flatMap((_, i) => {
    const a = aufgabe(i + 1, art);
    if (!a) return [];
    const knopf = document.createElement('button');
    knopf.type = 'button';
    const fertig = speicher.programme.some((p) => p.geschafft && p.aufgabe === i + 1 && p.art === art);
    knopf.setAttribute('aria-label', `Aufgabe ${i + 1}${fertig ? ', geschafft' : ''}`);
    knopf.innerHTML = `${aufgabenbild(a)}${i + 1}${fertig ? `<svg class="geschafft" viewBox="0 0 24 24" aria-hidden="true"><path d="${BILDER.stern}"/></svg>` : ''}`;
    knopf.addEventListener('click', () => neuesProgramm(art, i + 1));
    return [knopf];
  }));
  $('neu-art').hidden = true;
  $('neu-aufgaben').hidden = false;
  stelleUnter($('neukarte'), $('neu'));
}

const freierName = () => {
  const namen = speicher.programme.map((p) => p.name);
  let nummer = 1;
  while (namen.includes(`Programm ${nummer}`)) nummer++;
  return `Programm ${nummer}`;
};

// art: woerter | bilder. nummer: die Aufgabe, 0: keine
function neuesProgramm(art, nummer = 0) {
  $('neukarte').close();
  const p = speicher.aktuell, alt = p.name;
  merke();
  const da = nummer && speicher.programme.find((q) => q.aufgabe === nummer && q.art === art);
  if (da) { // Hier war man schon: Da geht es weiter.
    if (da !== p) { speicher.oeffne(da.id); zeigeProgramm(); }
    melde('Hol alle Sterne!');
    return;
  }
  const gleich = p.art === art && (p.aufgabe || 0) === nummer;
  // Ein leeres reicht. Es darf Blöcke und Aufgabe wechseln, solange es keine früheren Versionen hat.
  if (flaeche.getAllBlocks(false).length === 1 && (gleich || !p.versionen.length)) {
    if ((p.aufgabe || 0) !== nummer && /^(Programm|Aufgabe) \d+$/.test(alt)) p.name = nummer ? `Aufgabe ${nummer}` : freierName();
    Object.assign(p, { art, aufgabe: nummer });
    zeigeProgramm();
    melde(nummer ? 'Hol alle Sterne!' : 'Dieses Programm ist noch leer. Zieh Blöcke von links an den grünen Block.');
    return;
  }
  speicher.neu(nummer ? `Aufgabe ${nummer}` : freierName(), LEER, art, nummer);
  zeigeProgramm();
  melde(nummer ? 'Hol alle Sterne!' : `Ein neues Programm! „${alt}“ ist gespeichert, du findest es oben im Ordner.`);
}

function zeigeListe() {
  merke();
  $('liste').replaceChildren(...speicher.programme.map((p) => {
    const zeile = document.createElement('li');
    const programm = programmAus(p.stand);
    const knopf = element('button', '');
    knopf.innerHTML = spurbild(programm);
    knopf.append(element('b', p.name), element('small', kurzfassung(programm)));
    if (p === speicher.aktuell) knopf.setAttribute('aria-current', 'true');
    knopf.addEventListener('click', () => {
      $('programme').close();
      if (p === speicher.aktuell) return;
      speicher.oeffne(p.id);
      zeigeProgramm();
    });
    zeile.append(knopf);
    return zeile;
  }));
  $('eltern').open = false;
  zeigeSicherung();
  $('programme').showModal();
}

// --- Sicherung für Eltern --------------------------------------------------

function zeigeSicherung(text) {
  $('sicherungstext').textContent = text ?? `Die Programme liegen nur auf diesem Gerät. ${speicher.gesichert
    ? `Zuletzt gesichert: ${zeitpunkt(speicher.gesichert)}.` : 'Sie sind noch nie gesichert.'}`;
}

// Das iPad fragt beim Teilen, wohin die Datei soll. Wo es das nicht gibt, wird sie geladen.
// Gibt zurück, wie es ausging: geteilt | abgebrochen | geladen
async function gibHinaus(text, name, type) {
  const datei = new File([text], name, { type });
  if (navigator.canShare?.({ files: [datei] })) {
    try { await navigator.share({ files: [datei] }); return 'geteilt'; } catch (fehler) {
      if (fehler.name === 'AbortError') return 'abgebrochen';
    }
  }
  const link = document.createElement('a');
  link.href = URL.createObjectURL(datei);
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60000);
  return 'geladen';
}

async function sichere() {
  const name = `roboter-fahrschule-${new Date().toLocaleDateString('sv-SE')}.json`;
  const wie = await gibHinaus(speicher.sicherung(), name, 'application/json');
  if (wie !== 'abgebrochen') speicher.merkeSicherung();
  zeigeSicherung({ abgebrochen: 'Nicht gesichert: Du hast abgebrochen.', geladen: `Schau nach, ob „${name}“ bei den Downloads liegt.` }[wie]);
}

async function stelleWiederHer(datei) {
  try {
    const { dazu, heil } = speicher.stelleWiederHer(await datei.text());
    const rest = heil ? '' : ' Ein Teil der Datei war nicht zu lesen.';
    if (!dazu) { zeigeSicherung(`In der Datei ist nichts Neues.${rest}`); return; }
    zeigeProgramm();
    $('programme').close();
    melde(`${dazu === 1 ? 'Ein Programm ist' : `${dazu} Programme sind`} wieder da.${rest}`, { fehler: !heil });
  } catch (fehler) {
    zeigeSicherung(fehler.grund === 'neuer'
      ? 'Diese Datei stammt aus einer neueren App. Lade die Seite neu und versuch es noch einmal.'
      : 'Das ist keine Sicherung der Roboter-Fahrschule. Ihr Name fängt mit „roboter-fahrschule“ an.');
  }
}

// --- Mitschnitte für Eltern -------------------------------------------------

// Bei jeder Fahrt mit dem echten Roboter läuft ein Mitschnitt mit, siehe mitschnitt.js.
function schneideMit(was) {
  mitschnitte.beginne({ ...was, app: STAND, firmware: roboter.firmware, akku: roboter.akkuStand, roboter: roboter.stand() });
}

let gesichert = ''; // was zuletzt in der Datei stand, falls es nur mit Kopieren geht

// Die Knöpfe gibt es erst, wenn es etwas zu sichern gibt.
function zeigeMitschnitte(text = '') {
  const neue = mitschnitte.neue.length, alle = mitschnitte.alle.length;
  for (const teil of document.querySelectorAll('.mitschnitte')) {
    teil.hidden = !alle;
    teil.querySelector('.sichern').textContent = !neue ? `Noch einmal sichern (${alle})` : neue === 1 ? 'Mitschnitt sichern' : `${neue} Mitschnitte sichern`;
    teil.querySelector('p').textContent = text || 'Der Mitschnitt zeigt, was App und Roboter sich bei jeder Fahrt gesagt haben. Er bleibt auf diesem Gerät, bis du ihn sicherst.';
    teil.querySelector('.kopieren').hidden = !gesichert;
  }
}

async function sichereMitschnitte() {
  const liste = mitschnitte.auswahl(), text = liste.map((m) => m.text).join('');
  const name = `mitschnitt-${new Date().toLocaleString('sv-SE').slice(0, 16).replace(' ', '-').replace(':', '')}.txt`;
  const wie = await gibHinaus(text, name, 'text/plain');
  if (wie === 'abgebrochen') { zeigeMitschnitte('Nicht gesichert: Du hast abgebrochen.'); return; }
  gesichert = wie === 'geladen' ? text : '';
  mitschnitte.merkeGesichert(liste);
  zeigeMitschnitte(wie === 'geteilt' ? 'Gesichert.' : `Schau nach, ob „${name}“ bei den Downloads liegt. Wenn nicht: Tipp auf „Mitschnitte kopieren“ und füge den Text in eine leere Notiz ein.`);
}

// --- Messfahrt für Eltern --------------------------------------------------

let ergebnisse = '', messung = null; // messung: { abbruch, tipp, misst }

// Kopiert text oder sonst, was im Kasten darüber steht. Darf die App das nicht, markiert sie es.
async function kopiere(knopf, text) {
  const kasten = text ? element('textarea', text) : knopf.closest('details, dialog').querySelector('pre');
  knopf.dataset.name ??= knopf.textContent;
  let ging = true;
  try { await navigator.clipboard.writeText(kasten.textContent); } catch {
    if (text) { knopf.before(kasten); kasten.select(); } else getSelection().selectAllChildren(kasten);
    ging = document.execCommand('copy');
    if (text && ging) kasten.remove();
  }
  knopf.textContent = ging ? 'Kopiert' : 'Text ist markiert';
  setTimeout(() => { knopf.textContent = knopf.dataset.name; }, 2500);
}

function zeigeMessfahrt({ titel, text, fehlt = '', misst = false, fertig = false }) {
  $('messfahrt').classList.toggle('misst', misst);
  $('messfahrt').classList.toggle('fertig', fertig);
  $('messfahrt-titel').textContent = titel;
  $('messfahrt-text').textContent = text;
  $('messfahrt-fehlt').textContent = fehlt;
  $('messfahrt-fehlt').hidden = !fehlt;
  $('messfahrt-weiter').hidden = $('messfahrt-ueber').hidden = misst || fertig;
  $('messfahrt-stopp').hidden = !misst;
  $('messfahrt-zu').hidden = misst;
  $('messfahrt-zu').textContent = fertig ? 'Schließen' : 'Beenden';
  $('messfahrt-ende').hidden = !fertig;
  $('messfahrt').querySelector('pre').textContent = ergebnisse;
}

function zeigeErgebnisse() {
  zeigeMessfahrt({ titel: 'Messfahrt: Ergebnisse', text: 'Alle Messwerte stecken in den Mitschnitten. Sichere sie und schick die Datei weiter.', fertig: true });
}

// Was schon gemessen, aber noch nicht gesichert ist, kommt nicht noch einmal dran, auch nicht nach dem Neuladen.
function offeneSchritte() {
  const da = new Set(mitschnitte.neue.filter((m) => m.text.includes('!ende geschafft')).map((m) => m.schritt));
  const offen = SCHRITTE.filter((s) => !da.has(s.name));
  return offen.length ? offen : [...SCHRITTE];
}

async function messfahrt() {
  $('karte').close();
  $('messfahrt').showModal();
  const m = new Messung(roboter, { notiere: (zeile) => mitschnitte.notiz(zeile), sage: (text) => { $('messfahrt-text').textContent = text; } });
  let fehlt = '';
  for (const offen = offeneSchritte(); offen.length;) {
    const [schritt] = offen, titel = `Messfahrt, Schritt ${SCHRITTE.indexOf(schritt) + 1} von ${SCHRITTE.length}`;
    zeigeMessfahrt({ titel, text: schritt.text, fehlt });
    messung = { abbruch: new AbortController() };
    const tipp = await new Promise((ok) => { messung.tipp = ok; });
    if (tipp === 'zu') break;
    fehlt = '';
    if (tipp === 'weiter') {
      zeigeMessfahrt({ titel, text: schritt.dabei, misst: true });
      messung.misst = true;
      schneideMit({ art: 'messfahrt', schritt: schritt.name });
      fehlt = await m.mache(schritt, messung.abbruch.signal);
      mitschnitte.beende(fehlt ? 'mit Einwand' : 'geschafft');
      mitschnitte.schliesse(); // Jeder Schritt liegt gleich auf dem Gerät.
    }
    if (!fehlt) offen.shift();
  }
  messung = null;
  if (roboter.verbunden) await roboter.stoppe().catch(() => {});
  if (!m.ergebnisse.length) { $('messfahrt').close(); return; }
  ergebnisse = [`Messfahrt, App-Stand ${STAND}, Firmware ${roboter.firmware ?? 'unbekannt'}, Akku ${roboter.akkuStand ?? '?'} %`, ...m.ergebnisse].join('\n');
  $('messwerte').hidden = false;
  zeigeErgebnisse();
}

function haltMessfahrt() {
  if (!messung?.misst) return;
  mitschnitte.marke('stopp');
  messung.abbruch.abort();
  roboter.stoppe().catch(() => {});
}

function zeigeVersionen() {
  merke();
  const { versionen } = speicher.aktuell;
  $('keine-versionen').hidden = versionen.length > 0;
  $('versionen').replaceChildren(...versionen.map((v, i) => {
    const zeile = document.createElement('li');
    const text = document.createElement('div');
    text.append(element('strong', kurzfassung(programmAus(v.stand))), `${zeitpunkt(v.zeit)}, ${ANLASS[v.anlass]}`);
    const holen = element('button', 'Zurückholen');
    holen.addEventListener('click', () => {
      speicher.hole(i);
      zeigeProgramm();
      $('frueher').close();
      melde('Die alte Version ist wieder da. Dein letzter Stand steht auch in der Liste.');
    });
    zeile.append(text, holen);
    return zeile;
  }));
  $('frueher').showModal();
}

// Die Karte unter dem Namen zeigt erst die Auswahl, dann nur noch das Gewählte.
function programmkarte(teil) {
  for (const id of ['aktionen', 'namensfeld', 'loeschfrage']) $(id).hidden = id !== teil;
}

function loesche() {
  const { id, name } = speicher.aktuell;
  speicher.loesche(id);
  zeigeProgramm();
  $('programmkarte').close();
  melde(`„${name}“ ist gelöscht. Jetzt ist „${speicher.aktuell.name}“ offen.`);
}

// --- Knöpfe ----------------------------------------------------------------

$('probefahrt').addEventListener('click', () => starte(null));
$('los').addEventListener('click', () => { if (roboter.verbunden) starte(roboter); });
$('stopp').addEventListener('pointerdown', stoppe); // beim Berühren, nicht erst beim Loslassen
$('stopp').addEventListener('click', stoppe);
$('verbinden').addEventListener('click', verbinde);
$('platz-zu').addEventListener('click', schliessePlatz);
$('ansage').addEventListener('click', schweige);
$('zum-start').addEventListener('click', () => flaeche.ansicht.zeigeStart());
// Die Blöcke sind während der Fahrt gesperrt: Der Tipp landet dann hier.
$('bloecke').addEventListener('pointerdown', (e) => {
  if (abbruch) {
    hinweisBis = Date.now() + 2500;
    melde('Erst „Stopp“ drücken, dann kannst du umbauen.');
    // Das Stoppschild winkt: So versteht man es auch, ohne zu lesen.
    $('stopp').classList.remove('winkt');
    void $('stopp').offsetWidth;
    $('stopp').classList.add('winkt');
  }
});
$('zurueck').addEventListener('click', () => flaeche.undo(false));
$('vor').addEventListener('click', () => flaeche.undo(true));
$('hilfe-zu').addEventListener('click', () => $('hilfe').close());
$('zustand').addEventListener('click', () => {
  zeigeProtokoll();
  $('versuch').checked = roboter.versuch;
  klappeAuf($('karte'), $('zustand'));
  leseAkku();
});
$('versuch').addEventListener('change', () => { roboter.versuch = $('versuch').checked; });
for (const id of ['karte', 'programmkarte', 'neukarte']) $(id).addEventListener('click', (e) => { if (e.target === $(id)) $(id).close(); });
$('trennen').addEventListener('click', trenne);
for (const knopf of document.querySelectorAll('.text-kopieren')) knopf.addEventListener('click', () => kopiere(knopf));
$('messen').addEventListener('click', messfahrt);
for (const teil of document.querySelectorAll('.mitschnitte')) {
  teil.querySelector('.sichern').addEventListener('click', sichereMitschnitte);
  teil.querySelector('.kopieren').addEventListener('click', (e) => kopiere(e.target, gesichert));
}
$('messwerte').addEventListener('click', () => { $('karte').close(); zeigeErgebnisse(); $('messfahrt').showModal(); });
$('messfahrt-weiter').addEventListener('click', () => messung?.tipp('weiter'));
$('messfahrt-ueber').addEventListener('click', () => messung?.tipp('ueber'));
$('messfahrt-zu').addEventListener('click', () => { if (messung) messung.tipp('zu'); else $('messfahrt').close(); });
$('messfahrt-stopp').addEventListener('pointerdown', haltMessfahrt);
$('messfahrt-stopp').addEventListener('click', haltMessfahrt);
$('messfahrt').addEventListener('cancel', (e) => { e.preventDefault(); $('messfahrt-zu').click(); });
$('neu').addEventListener('click', () => {
  $('neu-art').hidden = false;
  $('neu-aufgaben').hidden = true;
  klappeAuf($('neukarte'), $('neu'));
});
$('neu-bilder').addEventListener('click', () => zeigeAufgaben('bilder'));
$('neu-woerter').addEventListener('click', () => zeigeAufgaben('woerter'));
$('geschafft').querySelector('svg').innerHTML = `<path d="${BILDER.stern}"/>`;
$('naechste').addEventListener('click', () => { const { art, aufgabe: nummer } = speicher.aktuell; neuesProgramm(art, nummer + 1); });
$('oeffnen').addEventListener('click', zeigeListe);
$('programme-zu').addEventListener('click', () => $('programme').close());
$('sichern').addEventListener('click', sichere);
$('wiederherstellen').addEventListener('click', () => $('sicherungsdatei').click());
$('sicherungsdatei').addEventListener('change', (e) => {
  const [datei] = e.target.files;
  if (datei) stelleWiederHer(datei);
  e.target.value = ''; // Dieselbe Datei darf man noch einmal wählen.
});
$('frueher-zu').addEventListener('click', () => $('frueher').close());
$('ortsschild').addEventListener('click', () => { programmkarte('aktionen'); klappeAuf($('programmkarte'), $('ortsschild')); });
$('umbenennen').addEventListener('click', () => {
  $('neuer-name').value = speicher.aktuell.name;
  programmkarte('namensfeld');
  $('neuer-name').select();
});
$('neuer-name').addEventListener('change', (e) => { // auch beim Tipp daneben
  speicher.benenne(e.target.value);
  $('name').textContent = speicher.aktuell.name;
});
$('zu-versionen').addEventListener('click', () => { $('programmkarte').close(); zeigeVersionen(); });
$('loeschen').addEventListener('click', () => {
  $('loeschfrage-text').textContent = `„${speicher.aktuell.name}“ mit allen früheren Versionen löschen? Das lässt sich nicht zurückholen.`;
  programmkarte('loeschfrage');
});
$('loeschen-ja').addEventListener('click', loesche);
$('loeschen-nein').addEventListener('click', () => $('programmkarte').close());

flaeche.addChangeListener((e) => {
  $('zurueck').disabled = !flaeche.getUndoStack().length;
  $('vor').disabled = !flaeche.getRedoStack().length;
  if (e.type === globalThis.Blockly.Events.VIEWPORT_CHANGE) $('zum-start').hidden = flaeche.ansicht.amAnfang();
  if (e.type === globalThis.Blockly.Events.FINISHED_LOADING) wirdGezeigt = false;
  else if (!wirdGezeigt && !e.isUiEvent && !flaeche.isDragging()) gebaut();
});

function gebaut() {
  vormachen.warte();
  schweige(); // Wer weiterbaut, hat die Meldung gelesen.
  raeumePlatz();
  merke();
}

// Ist die App nicht mehr zu sehen, soll auch der Roboter nicht weiterfahren.
function gehtWeg() {
  if (abbruch) stoppe();
  haltMessfahrt();
  mitschnitte.zwischenstand();
}
document.addEventListener('visibilitychange', () => { if (document.hidden) gehtWeg(); });
addEventListener('pagehide', gehtWeg);

// Bittet den Browser, die Programme nicht von selbst wegzuräumen.
navigator.storage?.persist?.().catch(() => {});

zeigeProgramm();
zeigeZustand();
if (speicher.schaden === 'geheilt') melde('Ein Teil der Programme war beschädigt. Ich habe sie aus der letzten Kopie geholt.', { fehler: true });
if (speicher.schaden === 'verloren') melde('Ein Teil der Programme ist beschädigt und fehlt. Eltern: bitte im Ordner „Alle sichern“, die Reste kommen mit.', { fehler: true });
