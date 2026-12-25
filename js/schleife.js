// Schnelle Fahrten live. Frage und Antwort über Bluetooth dauern etwa eine Zehntelsekunde, zu
// lang zum Folgen oder für Piepser und Fahrt zugleich. Darum bekommt der Roboter einen einzigen
// Ausdruck mit einer Schleife darin und fährt sie selbst: messen, lenken, piepen, anhalten.
//
// Lange Funktionen bringt ihm die App dafür nicht mehr bei: Das klappte am echten Roboter nicht,
// und „import time“ im Live-Modus startet manche neu (Messungen von d57udy/mbot2-control).
// Alles hier kommt ohne import aus, und jeder Befehl hat höchstens MAX_BEFEHL Bytes.
//
// Kurze Helfer und Zahlen merkt er sich am Modul mbot2, alle mit f_ am Anfang:
//   f_x() cm vorne   f_b(x,i) Piepser   f_f() Farbe unten?   f_h(d) Farbe sicher?   f_z(x) Folgetempo
//   f_s, f_p nächster Piep bei so viel cm, in dieser Runde   f_l Runden ohne Treffer   f_v Tempo   halt Stopp

import {
  BUNTE, TEMPO, SUCHWEITE, FREI, LUECKE, DREHTEMPO, MS_PRO_GRAD, HANDWEIT, HANDSICHT, FOLGEZEIT, PIEPS, PIEPSWEITE,
} from './programm.js';

export const MAX_BEFEHL = 200;
export const HALT = 'setattr(mbot2,"halt",1)';

export const merke = (name, wert) => `setattr(mbot2,"${name}",${wert})`;
export const setze = (werte) => `[${Object.entries(werte).map(([name, wert]) => merke(name, wert)).join()}]`;

const zahl = (x) => String(Math.round(x * 100) / 100);

// Läuft, bis etwas eintritt, Stopp kommt oder die Runden um sind, und hält dann an. Gibt die
// Runde, in der es so weit war, zuletzt runden - 1. Reißt die Verbindung ab, läuft sie trotzdem
// zu Ende. next() mit Ersatzwert kennt das MicroPython auf dem Roboter nicht. Ein Fehler mitten
// in der Fahrt ließe die Räder laufen: Darum probiert die App alles, was darin vorkommt, vorher
// im Stand genauso tief verschachtelt, und Roboter.fahreSelbst() hält ihn an, wenn er nicht antwortet.
const schleife = (runden, bis, x = '') => {
  const n = Math.max(2, Math.round(runden));
  return { runden: n, lauf: `(next(i for m in[mbot2]for i in range(${n})${x}if m.halt or ${bis} or i>${n - 2}),mbot2.EM_stop("ALL"))[0]` };
};
const MIT_X = 'for x in[m.f_x()]';

// Erst nach der ersten Messung losfahren: Fällt ein Sensor aus, bleibt er stehen.
const los = (links, rechts) => `(i or m.drive_speed(${links},${rechts}))and 0`;

// Ein Echo zählt, wenn es zweimal hintereinander kommt. Mehrere Paare je Runde: So stört weder
// ein einzelner falscher Wert noch ein kurzer Aussetzer. Keine Antwort heißt: nichts da.
export const VIELE = 4, WENIGE = 1;
export const messer = (paare) => ({ f_x: `lambda g=cyberpi.ultrasonic2.get:${paare > 1 ? 'min' : ''}(${Array(paare).fill('max(g(1)or 300,g(1)or 300)')})` });

// Im Stand: Läuft so eine Schleife, wie lange dauert eine Runde, und kommt HALT hinein durch?
export const probe = (runden) => schleife(runden, 'x<0', MIT_X);

const farbe = (sieht) => {
  const unten = '[cyberpi.quad_rgb_sensor.get_color_sta(k,1)for k in("L2","L1","R1","R2")].count';
  return `lambda:${sieht === 'color' ? `max(map(${unten},${BUNTE.replace(/ /g, '')}))` : `${unten}("${sieht}")`}>1`;
};
export const farbprobe = (sieht) => ({ merke: { f_f: farbe(sieht) }, runden: 25, lauf: 'sum([mbot2.f_f()for i in range(25)])' });

// takt: Millisekunden je Runde. ton: so lange dauert ein Piep, und so lange sieht er nichts.
export function bisZiel({ sieht, tempo, abstand, piept, takt, ton }) {
  const cms = 0.34 * tempo, nah = abstand + 0.1 * cms, sekunden = SUCHWEITE / cms;
  // Wann der nächste Piep kommt, steht als Abstand fest: je näher, desto dichter hintereinander.
  const piepser = `lambda x,i:${zahl(sieht ? 0 : nah + cms * ton / 1000)}<x<mbot2.f_s and(cyberpi.audio.play_tone(${PIEPS.hoehe},${PIEPS.kurz}),`
    + `${merke('f_s', `min(x-${zahl(cms * Math.max(120, ton) / 1000)},x*${zahl(1 - cms / 100)}+${zahl(abstand * cms / 100)})`)})and 0`;
  const auch = piept ? ` or m.f_b(${sieht ? 'm.f_x()' : 'x'},i)` : '';
  return {
    merke: {
      ...(piept && { f_b: piepser }),
      // Zweimal hintereinander gesehen, und vorher dreimal nicht: Auf der Farbe, auf der er
      // schon steht, bleibt er nicht stehen.
      ...(sieht && {
        f_f: farbe(sieht),
        f_h: `lambda d:(${merke('f_t', 'd and mbot2.f_t+1')},${merke('f_l', 'mbot2.f_l*(mbot2.f_l>2)if d else mbot2.f_l+1')})and mbot2.f_t>1 and mbot2.f_l>2`,
      }),
    },
    start: { halt: 0, ...(piept && { f_s: abstand + PIEPSWEITE }), ...(sieht && { f_t: 0, f_l: 0 }) },
    ...(sieht ? schleife(sekunden * 1000 / takt, `m.f_h(m.f_f())or ${los(tempo, -tempo)}${auch}`)
      : schleife(sekunden * 1000 / takt, `x<${zahl(nah)} or ${los(tempo, -tempo)}${auch}`, MIT_X)),
    ms: 5000 + 2000 * sekunden,
  };
}

const NICHTS = { f_n: `lambda d:(${merke('f_l', '0 if d else mbot2.f_l+1')},mbot2.f_l)[1]` };

// sinn: 1 nach rechts, -1 nach links. Beide Motoren vorwärts dreht, der rechte ist gespiegelt.
export const bisFrei = ({ sinn, takt }) => ({
  merke: NICHTS,
  start: { halt: 0, f_l: 0 },
  ...schleife((360 + LUECKE) * MS_PRO_GRAD / takt, `m.f_n(x<${FREI})>${Math.round(LUECKE * MS_PRO_GRAD / takt)} or ${los(DREHTEMPO * sinn, DREHTEMPO * sinn)}`, MIT_X),
  ms: 12000,
});

const handpieps = (takt) => ({
  f_b: `lambda x,i:x<${HANDSICHT} and i>mbot2.f_p and(cyberpi.audio.play_tone(${PIEPS.hoehe},${PIEPS.kurz}),${merke('f_p', `i+max(${Math.round(120 / takt)},int((x-5)*${zahl(20 / takt)}))`)})and 0`,
});
// Ein Piep im Stand, mitten in einer Schleife
export const piepsprobe = (takt) => ({ merke: handpieps(takt), lauf: `(${merke('f_p', -1)},next(i for m in[mbot2]for i in range(2)if m.f_b(20,i)or i))[1]` });

// Bleibt HANDWEIT vor der Hand. Einen Zentimeter daneben hält er an, erst zwei daneben fährt er
// wieder los, sonst zittert er im Stand. Zurück weicht er doppelt so eifrig, denn dort sind es
// nur 10 cm, bis er sie nicht mehr sieht. Das Tempo ändert sich nie sprunghaft, und fehlt das
// Echo kurz, fährt er weiter wie eben. Beides zusammen lässt ihn gleiten statt ruckeln.
export const derHandNach = ({ piept, takt }) => ({
  merke: {
    ...NICHTS,
    f_z: `lambda x:int(max(0,x-${HANDWEIT + 1})*3+min(0,x-${HANDWEIT - 1})*6)*(mbot2.f_v!=0 or abs(x-${HANDWEIT})>2)if x<${HANDSICHT} else mbot2.f_v*(mbot2.f_l<${Math.round(500 / takt)})`,
    f_d: `lambda v:v!=mbot2.f_v and(mbot2.drive_speed(v,-v),${merke('f_v', 'v')})and 0`,
    ...(piept && handpieps(takt)),
  },
  start: { halt: 0, f_l: 0, f_v: 0, ...(piept && { f_p: 0 }) },
  ...schleife(FOLGEZEIT * 1000 / takt, `m.f_n(x<${HANDSICHT})>${Math.round(1500 / takt)} or m.f_d(m.f_v+max(-${stufe(takt)},min(${stufe(takt)},m.f_z(x)-m.f_v)))${piept ? ' or m.f_b(x,i)' : ''}`, MIT_X),
  ms: FOLGEZEIT * 2000,
});

// So viel schneller oder langsamer darf er je Runde werden: in 0,2 Sekunden von 0 auf normal
function stufe(takt) { return Math.max(1, Math.round(TEMPO.normal * takt / 200)); }
