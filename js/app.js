// Verbindet alles: Blöcke, Übungsplatz, Roboter und gespeicherte Programme.

import { richteEin, lade, speichere, hebeHervor, zeigeRunden, sperre, BEISPIEL, LEER } from './bloecke.js';
import { programmAus, pythonAus, kurzfassung, faehrt } from './programm.js';
import { fahreProgramm, Gestoppt } from './fahrt.js';
import { Platz } from './platz.js';
import { Roboter } from './roboter.js';
import { Speicher } from './speicher.js';

const $ = (id) => document.getElementById(id);

// Blockly misst die Texte beim Zeichnen: Die Schrift muss vorher da sein.
await Promise.race([
  Promise.all([document.fonts.load('700 17px Barlow'), document.fonts.load('500 17px Barlow')]),
  new Promise((ok) => setTimeout(ok, 1500)),
]).catch(() => {});

const speicher = new Speicher({ beispiel: BEISPIEL });
const flaeche = richteEin($('bloecke'));
const platz = new Platz($('platz'));
const protokoll = [];
const roboter = new Roboter({
  beiZustand: zeigeZustand,
  protokolliere(zeile) {
    protokoll.push(`${new Date().toLocaleTimeString('de-DE')} ${zeile}`);
    protokoll.splice(0, protokoll.length - 60);
  },
});

let abbruch = null; // läuft gerade eine Fahrt?
let hinweisBis = 0; // so lange bleibt ein Hinweis stehen

// --- Meldungen -------------------------------------------------------------

function melde(text, fehler = false) {
  $('meldung').textContent = text;
  $('meldung').classList.toggle('fehler', fehler);
}

// Was als Nächstes zu tun ist, wenn gerade nichts passiert.
const bereit = () => melde(roboter.verbunden
  ? '„Probefahrt“ fährt hier auf dem Bildschirm. „Roboter los!“ fährt in echt.'
  : 'Tipp auf „Probefahrt“. Dann siehst du hier, wie der Roboter fährt.');

const HILFE = {
  'kein-bluetooth': ['Dieser Browser kann kein Bluetooth', [
    'Öffne die Seite auf dem iPad in der App „Bluefy“. Safari kann keine Roboter verbinden.',
    'Auf dem Übungsplatz am Bildschirm kannst du auch ohne Roboter fahren.',
  ]],
  'nicht-gefunden': ['Der Roboter antwortet nicht auf Bluetooth', [
    'Schalte den Roboter aus und wieder ein.',
    'Schließe andere Apps und Seiten, die mit ihm verbunden sind. Er kann nur eine Verbindung.',
    'Tipp noch einmal auf „Verbinden“.',
  ]],
  'keine-antwort': ['Verbunden, aber der Roboter sagt nichts', [
    'Ist der Schalter am Akku an? Nur mit USB-Kabel hört er zu, antwortet aber nicht.',
    'Schalte ihn aus und wieder ein und tipp dann auf „Verbinden“.',
  ]],
  getrennt: ['Die Verbindung ist abgerissen', [
    'Geh mit dem iPad näher an den Roboter.',
    'Tipp auf „Verbinden“ und versuch es noch einmal.',
  ]],
};

function hilf(grund) {
  const [titel, schritte] = HILFE[grund] ?? HILFE.getrennt;
  $('hilfe-titel').textContent = titel;
  $('hilfe-schritte').replaceChildren(...schritte.map((s) => element('li', s)));
  $('protokoll').textContent = protokoll.join('\n') || 'Noch keine Einträge';
  $('hilfe').showModal();
}

function element(art, text, klasse = '') {
  const e = document.createElement(art);
  e.textContent = text;
  if (klasse) e.className = klasse;
  return e;
}

// --- Zustand der Knöpfe ----------------------------------------------------

function zeigeZustand() {
  const z = roboter.zustand;
  $('zustand').dataset.zustand = z;
  $('zustand-text').textContent = {
    getrennt: 'Kein Roboter',
    verbinde: 'Suche Roboter …',
    bereit: roboter.akkuStand ? `Roboter da, Akku ${roboter.akkuStand} %` : 'Roboter da',
    laedt: 'Wird geladen …',
  }[z];
  $('verbinden').textContent = z === 'bereit' ? 'Trennen' : 'Verbinden';
  $('verbinden').disabled = z === 'verbinde' || z === 'laedt' || Boolean(abbruch);
  $('probefahrt').disabled = Boolean(abbruch) || z === 'verbinde' || z === 'laedt';
  $('los').disabled = $('laden').disabled = z !== 'bereit' || Boolean(abbruch);
  $('ortsschild').disabled = Boolean(abbruch) || z === 'laedt';
  $('zurueck').disabled = $('vor').disabled = $('platz-zu').hidden = Boolean(abbruch);
  sperre(flaeche, Boolean(abbruch));
}

// --- Übungsplatz -----------------------------------------------------------

// Der Übungsplatz ist nur zu sehen, wenn man ihn braucht. Solange etwas fährt,
// bleibt von der Knopfleiste nur Stopp übrig und liegt über den Blöcken.
function ordne({ platz: offen, faehrt: unterwegs }) {
  $('uebungsplatz').hidden = !offen;
  document.querySelector('main').classList.toggle('unterwegs', unterwegs);
  flaeche.ansicht.fensterNeu();
}

// Wer weiterbaut, ist mit der Probefahrt fertig. Offene Zahlentasten würden
// dabei zugehen, darum erst danach.
function raeumePlatz() {
  if (abbruch || $('uebungsplatz').hidden) return;
  if (globalThis.Blockly.DropDownDiv.isVisible()) setTimeout(raeumePlatz, 250);
  else ordne({ platz: false, faehrt: false });
}

// --- Fahren ----------------------------------------------------------------

function programmZumFahren() {
  const programm = programmAus(speichere(flaeche));
  if (faehrt(programm)) return programm;
  melde('Es fehlt noch ein Block zum Fahren. Zieh ihn von links unter „beim Start“.', true);
  return null;
}

// echt: null für die Probefahrt am Bildschirm, sonst der verbundene Roboter
async function starte(echt) {
  if (abbruch) return;
  const programm = programmZumFahren();
  if (!programm) return;
  merke();
  speicher.version('gestartet');
  const wo = echt ? 'Der Roboter fährt.' : 'Probefahrt.';
  abbruch = new AbortController();
  zeigeZustand();
  ordne({ platz: !echt, faehrt: true });
  flaeche.ansicht.uebersicht($('stopp'));
  platz.zurueck();
  melde(wo);
  try {
    await fahreProgramm(programm, {
      platz,
      roboter: echt,
      signal: abbruch.signal,
      beiSchritt: (id) => hebeHervor(flaeche, id),
      beiRunde(runden) {
        zeigeRunden(flaeche, runden);
        if (Date.now() < hinweisBis) return;
        melde([wo, ...runden.map((r, i) =>
          `${i ? 'Schleife darin: ' : ''}Runde ${r.runde}${r.von ? ` von ${r.von}` : ''}.`)].join(' '));
      },
    });
    if (echt) melde('Fertig gefahren!');
    else if (roboter.verbunden) melde('Fertig! Stell den Roboter auf den Boden und tipp auf „Roboter los!“.');
    else melde('Fertig! Zum echten Fahren tippst du oben auf „Verbinden“.');
  } catch (fehler) {
    if (fehler instanceof Gestoppt || fehler.grund === 'gestoppt') {
      melde('Angehalten.');
    } else {
      abbruch.abort();
      roboter.stoppe().catch(() => {});
      melde('Die Fahrt ist abgebrochen.', true);
      hilf(fehler.grund);
    }
  } finally {
    abbruch = null;
    hebeHervor(flaeche);
    zeigeRunden(flaeche);
    ordne({ platz: !echt, faehrt: false });
    flaeche.ansicht.zurueck();
    zeigeZustand();
  }
}

// Stopp geht immer, auch wenn gerade kein Programm läuft.
function stoppe() {
  abbruch?.abort();
  roboter.stoppe().catch(() => {});
}

// --- Verbinden und laden ---------------------------------------------------

async function verbinde() {
  if (roboter.verbunden) {
    await roboter.stoppe().catch(() => {});
    roboter.schliesse();
    melde('Getrennt. Die Probefahrt geht weiter.');
    return;
  }
  try {
    await roboter.verbinde();
    melde('Verbunden! Stell den Roboter auf den Boden. „Roboter los!“ fährt in echt.');
    roboter.akkuStand = await roboter.akku().then((n) => Math.round(n) || null, () => null);
    zeigeZustand();
  } catch (fehler) {
    if (fehler.grund === 'abgebrochen') melde('Kein Roboter ausgewählt.');
    else { melde('Verbinden hat nicht geklappt.', true); hilf(fehler.grund); }
  }
}

async function ladeAufRoboter() {
  const programm = programmZumFahren();
  if (!programm) return;
  merke();
  const balken = $('fortschritt');
  balken.value = 0;
  balken.hidden = false;
  melde('Das Programm wandert auf den Roboter. Lass ihn an und bleib in der Nähe.');
  try {
    const neuGestartet = await roboter.lade(pythonAus(programm), (anteil) => {
      balken.value = anteil;
      if (anteil === 1) melde('Alles angekommen. Der Roboter startet neu …');
    });
    speicher.version('geladen');
    melde(neuGestartet
      ? 'Geladen! Drück am Roboter A zum Losfahren und B zum Anhalten.'
      : 'Geladen. Schalte den Roboter einmal aus und wieder ein, dann drück dort A.');
  } catch (fehler) {
    melde('Laden hat nicht geklappt. Auf dem Roboter ist noch das alte Programm.', true);
    hilf(fehler.grund);
  } finally {
    balken.hidden = true;
    zeigeZustand();
  }
}

// --- Programme und Versionen -----------------------------------------------

function merke() {
  speicher.merke(speichere(flaeche));
  if (speicher.gehtNicht) melde('Achtung: Dieses Gerät kann nichts speichern. Beim Schließen ist das Programm weg.', true);
}

function zeigeProgramm() {
  $('name').textContent = speicher.aktuell.name;
  lade(flaeche, speicher.aktuell.stand);
  platz.zurueck();
}

const zeitpunkt = (ms) => new Date(ms).toLocaleString('de-DE', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const ANLASS = { gestartet: 'gestartet', geladen: 'auf den Roboter geladen', ersetzt: 'vor dem Zurückholen' };

function zeigeListe() {
  const { aktuell } = speicher;
  $('umbenennen').value = aktuell.name;
  $('liste').replaceChildren(...speicher.programme.map((p) => {
    const zeile = document.createElement('li');
    const oeffnen = element('button', p.name, 'oeffnen');
    if (p === aktuell) oeffnen.setAttribute('aria-current', 'true');
    oeffnen.addEventListener('click', () => { speicher.oeffne(p.id); zeigeProgramm(); zeigeListe(); });
    const weg = element('button', 'Löschen', 'weg');
    weg.addEventListener('click', () => {
      if (!weg.classList.contains('sicher')) {
        weg.classList.add('sicher');
        weg.textContent = 'Wirklich löschen?';
        return;
      }
      speicher.loesche(p.id);
      zeigeProgramm();
      zeigeListe();
    });
    zeile.append(oeffnen, weg);
    return zeile;
  }));
  $('keine-versionen').hidden = aktuell.versionen.length > 0;
  $('versionen').replaceChildren(...aktuell.versionen.map((v, i) => {
    const zeile = document.createElement('li');
    const text = document.createElement('div');
    text.append(element('strong', kurzfassung(programmAus(v.stand))), `${zeitpunkt(v.zeit)}, ${ANLASS[v.anlass]}`);
    const holen = element('button', 'Zurückholen');
    holen.addEventListener('click', () => {
      speicher.hole(i);
      zeigeProgramm();
      $('programme').close();
      melde('Die alte Version ist wieder da. Dein letzter Stand steht auch in der Liste.');
    });
    zeile.append(text, holen);
    return zeile;
  }));
}

// --- Knöpfe ----------------------------------------------------------------

$('probefahrt').addEventListener('click', () => starte(null));
$('los').addEventListener('click', () => { if (roboter.verbunden) starte(roboter); });
$('stopp').addEventListener('pointerdown', stoppe); // beim Berühren, nicht erst beim Loslassen
$('stopp').addEventListener('click', stoppe);
$('verbinden').addEventListener('click', verbinde);
$('laden').addEventListener('click', ladeAufRoboter);
$('platz-zu').addEventListener('click', () => ordne({ platz: false, faehrt: false }));
$('zum-start').addEventListener('click', () => flaeche.ansicht.zeigeStart());
// Die Blöcke sind während der Fahrt gesperrt: Der Tipp landet dann hier.
$('bloecke').addEventListener('pointerdown', (e) => {
  if (abbruch && !e.target.closest('#ansicht')) {
    hinweisBis = Date.now() + 2500;
    melde('Erst „Stopp“ drücken, dann kannst du umbauen.');
  }
});
$('zurueck').addEventListener('click', () => flaeche.undo(false));
$('vor').addEventListener('click', () => flaeche.undo(true));
$('hilfe-zu').addEventListener('click', () => $('hilfe').close());
$('ortsschild').addEventListener('click', () => { merke(); zeigeListe(); $('programme').showModal(); });
$('programme-zu').addEventListener('click', () => $('programme').close());
$('umbenennen').addEventListener('change', (e) => {
  speicher.benenne(e.target.value);
  $('name').textContent = speicher.aktuell.name;
  zeigeListe();
});
$('neu').addEventListener('click', () => {
  speicher.neu(`Programm ${speicher.programme.length + 1}`, LEER);
  zeigeProgramm();
  zeigeListe();
});

flaeche.addChangeListener((e) => {
  if (e.isUiEvent || e.type === globalThis.Blockly.Events.FINISHED_LOADING || flaeche.isDragging()) return;
  // Wer umbaut, hat die Fehlermeldung gelesen.
  if ($('meldung').classList.contains('fehler')) bereit();
  raeumePlatz();
  merke();
});

// Ist die App nicht mehr zu sehen, soll auch der Roboter nicht weiterfahren.
document.addEventListener('visibilitychange', () => { if (document.hidden && abbruch) stoppe(); });
addEventListener('pagehide', () => { if (abbruch) stoppe(); });

zeigeProgramm();
zeigeZustand();
