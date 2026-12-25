// Macht aus den Blöcken ein einfaches Programm (eine Liste von Schritten) und
// daraus das Python, das der Roboter versteht. Ohne Browser testbar.

export const TEMPO = { langsam: 30, normal: 50, schnell: 80 }; // Umdrehungen pro Minute

export const FELD = 20; // cm, ein Feld der Bilderblöcke: So groß ist der Roboter ungefähr.

const zahl = (block, feld) => Number(block.fields[feld]);

function schritt(block) {
  const { id, type } = block;
  const drin = () => kette(block.inputs?.DRIN?.block);
  switch (type) {
    case 'fahre': return { id, tut: 'fahre', cm: zahl(block, 'CM') * (block.fields.WOHIN === 'zurueck' ? -1 : 1) };
    case 'drehe': return { id, tut: 'drehe', grad: zahl(block, 'GRAD') * (block.fields.WOHIN === 'links' ? -1 : 1) };
    case 'tempo': return { id, tut: 'tempo', tempo: TEMPO[block.fields.TEMPO] };
    case 'warte': return { id, tut: 'warte', sekunden: zahl(block, 'SEKUNDEN') };
    case 'bild_vor': return { id, tut: 'fahre', felder: zahl(block, 'FELDER'), cm: zahl(block, 'FELDER') * FELD };
    case 'bild_zurueck': return { id, tut: 'fahre', felder: zahl(block, 'FELDER'), cm: zahl(block, 'FELDER') * -FELD };
    case 'bild_links': return { id, tut: 'drehe', viertel: true, grad: -90 };
    case 'bild_rechts': return { id, tut: 'drehe', viertel: true, grad: 90 };
    case 'bild_wiederhole':
    case 'wiederhole': return { id, tut: 'wiederhole', mal: zahl(block, 'MAL'), drin: drin() };
    case 'immer': return { id, tut: 'immer', drin: drin() };
    default: throw new Error(`Unbekannter Block: ${type}`);
  }
}

function kette(block) {
  const schritte = [];
  for (let b = block; b; b = b.next?.block) schritte.push(schritt(b));
  return schritte;
}

// stand: was Blockly beim Speichern liefert. Nur was unter "Start" hängt, zählt.
export function programmAus(stand) {
  const start = stand?.blocks?.blocks?.find((b) => b.type === 'start');
  return kette(start?.next?.block);
}

// Kann diese App mit dem Stand etwas anfangen? Auch lose Blöcke zählen, denn der
// Editor öffnet ein Programm nur ganz oder gar nicht.
export function istLesbar(stand) {
  const zahlenStimmen = (schritte) => schritte.every((s) =>
    Object.values(s).every((w) => typeof w !== 'number' || Math.abs(w) <= 1000) && zahlenStimmen(s.drin ?? []));
  try {
    const bloecke = stand.blocks?.blocks ?? [];
    return bloecke.every((b) => zahlenStimmen(kette(b.type === 'start' ? b.next?.block : b)));
  } catch { return false; }
}

export const zaehleSchritte = (programm) =>
  programm.reduce((n, s) => n + 1 + (s.drin ? zaehleSchritte(s.drin) : 0), 0);

export const faehrt = (programm) =>
  programm.some((s) => s.tut === 'fahre' || s.tut === 'drehe' || (s.drin && faehrt(s.drin)));

// Kurzfassung für die Versionsliste: "4 × (30 cm vor, 90° rechts)"
export function kurzfassung(programm) {
  if (!programm.length) return 'noch leer';
  const komma = (n) => String(n).replace('.', ',');
  return programm.map((s) => {
    switch (s.tut) {
      case 'fahre': return `${s.felder ? `${s.felder} ${s.felder === 1 ? 'Feld' : 'Felder'}` : `${Math.abs(s.cm)} cm`} ${s.cm < 0 ? 'zurück' : 'vor'}`;
      case 'drehe': return `${s.viertel ? '' : `${Math.abs(s.grad)}° `}${s.grad < 0 ? 'links' : 'rechts'}`;
      case 'tempo': return Object.keys(TEMPO).find((t) => TEMPO[t] === s.tempo);
      case 'warte': return `${komma(s.sekunden)} s warten`;
      case 'wiederhole': return `${s.mal} × (${kurzfassung(s.drin)})`;
      default: return `immer (${kurzfassung(s.drin)})`;
    }
  }).join(', ');
}

// --- Python ----------------------------------------------------------------

function zeilen(programm) {
  const einruecken = (z) => z.map((zeile) => `    ${zeile}`);
  return programm.flatMap((s) => {
    switch (s.tut) {
      case 'fahre': return [`mbot2.straight(${s.cm}, tempo)`];
      case 'drehe': return [`mbot2.turn(${s.grad}, tempo)`];
      case 'tempo': return [`tempo = ${s.tempo}`];
      case 'warte': return [`time.sleep(${s.sekunden})`];
      case 'wiederhole': return [`for runde in range(${s.mal}):`, ...einruecken(s.drin.length ? zeilen(s.drin) : ['pass'])];
      // Die kleine Pause lässt dem Roboter Zeit, auf Taste B zu hören.
      default: return ['while True:', ...einruecken([...zeilen(s.drin), 'time.sleep(0.02)'])];
    }
  });
}

// Geladene Programme fahren erst los, wenn man am Roboter A drückt. Sonst
// würde er direkt nach dem Laden vom Tisch rollen. B hält ihn an.
export function pythonAus(programm) {
  return `import time
import event
import cyberpi
import mbot2


@event.start
def bereit():
    cyberpi.console.println("A = Start")
    cyberpi.console.println("B = Stopp")


@event.is_press("a")
def los():
    cyberpi.stop_other()
    tempo = ${TEMPO.normal}
${zeilen(programm).map((z) => `    ${z}`).join('\n')}
    mbot2.EM_stop("ALL")


@event.is_press("b")
def stopp():
    cyberpi.stop_other()
    mbot2.EM_stop("ALL")
`;
}
