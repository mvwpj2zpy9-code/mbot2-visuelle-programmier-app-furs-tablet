// Die Sprache, die der CyberPi über Bluetooth spricht ("F3/F4").
// Nur reine Funktionen, damit man sie ohne Roboter testen kann.
//
// Übertragen aus mbot2-ble von Coletronix (MIT-Lizenz, siehe LIZENZEN.md).
//
//   Rahmen:  F3  kopf  len_lo  len_hi  inhalt...  summe  F4

export const DIENST = '0000ffe1-0000-1000-8000-00805f9b34fb';
export const SCHREIBEN = '0000ffe3-0000-1000-8000-00805f9b34fb';
export const LESEN = '0000ffe2-0000-1000-8000-00805f9b34fb';

const KOPF = 0xf3;
const ENDE = 0xf4;
const BLOCK = 80;
const MAX_INHALT = 4096;

export const AUSWERTEN = 0x01; // Ausdruck rechnen, Antwort {"ret": Wert}
export const SOFORT = 0x03; // an der Warteschlange vorbei
export const AUSFUEHREN = 0x04; // Python-Code ausführen

// Längere Befehle verschluckt der Roboter, ohne etwas zu sagen. An echten gemessen:
// 242 Bytes kommen an, 270 nicht mehr (README von jcacc/mbot).
export const MAX_SKRIPT = 240;

const text = new TextEncoder();
const u16 = (n) => [n & 0xff, (n >> 8) & 0xff];
const u32 = (n) => [n & 0xff, (n >>> 8) & 0xff, (n >>> 16) & 0xff, (n >>> 24) & 0xff];

export function rahmen(inhalt) {
  const [lo, hi] = u16(inhalt.length);
  const summe = inhalt.reduce((a, b) => a + b, 0) & 0xff;
  return Uint8Array.from([KOPF, (KOPF + lo + hi) & 0xff, lo, hi, ...inhalt, summe, ENDE]);
}

export const LADE_MODUS = rahmen([0x0d, 0x00, 0x00]);
export const LIVE_MODUS = rahmen([0x0d, 0x00, 0x01]);

export function skript(code, art = AUSFUEHREN, nr = 0) {
  const bytes = text.encode(code);
  if (bytes.length > MAX_SKRIPT) throw new Error(`Zu lang für den Roboter: ${code.slice(0, 60)}`);
  return rahmen([0x28, art, ...u16(nr), ...u16(bytes.length), ...bytes]);
}

// Diese zwei Zeilen schickt mBlock vor und nach jeder Datei.
export const VORBEREITEN = [
  skript('try:\n    import config\nexcept:\n    pass'),
  skript('try:\n    config.write_config("repl_enable", False)\nexcept:\n    pass'),
];
export const NEUSTART = skript('import machine\nmachine.reset()');

// Hier liegen auf dem Roboter die Funktionen, die ihm die App beibringt.
export const APP = '__import__("sys").modules["app"]';

// --- Räder -----------------------------------------------------------------

// Was straight() und turn() der Motorplatine schicken, nur ohne danach zu warten: So nimmt der
// Roboter unterwegs und gleich nach dem Anhalten den nächsten Befehl an. Die Platine kennt Winkel
// und Zeit und hält von selbst. Nachgerechnet wie in mbot2.py der Firmware 44.01.011: Ein cm sind
// 17,76613 Grad am Rad, ein Grad am Roboter 115/64,5, und er beschleunigt mit 1000 Grad/s².
const platine = (befehl, werte) => `mbot2.starter_shield.neurons_request("m_starter_shield","${befehl}",(${werte}),1)`;

export const GRAD_PRO_CM = 17.76613;
export function strecke(art, wieweit, tempo) { // art: straight | turn, tempo über 0
  const grad = wieweit * (art === 'straight' ? GRAD_PRO_CM : 115 / 64.5), v = tempo * 6;
  const kurz = Math.abs(grad) <= (v * v) / 1000; // Zu kurz für volles Tempo
  const zehntel = (s) => Math.round(s * 10) * 100;
  const an = Math.max(100, zehntel(kurz ? Math.sqrt(Math.abs(grad) / 1000) : v / 1000));
  let ms = zehntel(kurz ? 2 * Math.sqrt(Math.abs(grad) / 1000) : Math.abs(grad) / v + v / 1000);
  if (ms <= 2 * an) ms = 2 * an + 100;
  return { befehl: platine(art === 'straight' ? 'car_pos_mode_straight' : 'car_pos_mode_wheel_clockwise', [Math.trunc(grad), ms, an, 1]), ms };
}

// Wie viele der cm er nach ms etwa geschafft hat: anfahren, gleichmäßig, bremsen
export function geschafft(cm, tempo, ms) {
  const grad = cm * GRAD_PRO_CM, an = Math.min(tempo * 6 / 1000, Math.sqrt(grad / 1000)), ganz = grad / (an * 1000) + an;
  const t = Math.min(Math.max(0, ms / 1000), ganz), ab = Math.max(0, t - (ganz - an)), los = Math.min(t, an);
  return 1000 * (los * los / 2 + an * Math.max(0, Math.min(t, ganz - an) - an) + (an * ab - ab * ab / 2)) / GRAD_PRO_CM;
}

// Ein Tempo, das nach ms von selbst endet, wenn vorher nichts Neues kommt
export const rolle = (tempo, ms) => platine('car_spd_mode_forward', [tempo, ms, 1, 1]);
// Dasselbe auf der Stelle. sinn: 1 nach rechts, -1 nach links
export const drehung = (sinn, tempo, ms) => platine(`car_spd_mode_turn_${sinn < 0 ? 'left' : 'right'}`, [tempo, ms, 1, 1]);

// Eine Funktion ist zu lang für einen Befehl. Darum kommt ihr Text in Stücken an und wird
// erst auf dem Roboter ausgeführt. Jedes Stück hat eine Nummer: Doppelt geschickt schadet nicht.
export function lehre(code) {
  const kurz = code.replace(/^( {4})+/gm, (rand) => ' '.repeat(rand.length / 4));
  const stueck = (i, teil) => `${APP}["neu"].update({${i}:${JSON.stringify(teil)}})`;
  const stuecke = [];
  for (let ab = 0, bis; ab < kurz.length; ab = bis) {
    bis = Math.min(kurz.length, ab + MAX_SKRIPT);
    while (stueck(stuecke.length, kurz.slice(ab, bis)).length > MAX_SKRIPT) bis--;
    stuecke.push(stueck(stuecke.length, kurz.slice(ab, bis)));
  }
  return {
    stuecke: ['__import__("sys").modules.setdefault("app",{}).update(neu={})', ...stuecke],
    baue: `exec("".join([${APP}["neu"][i] for i in range(${stuecke.length})]),${APP})`,
  };
}

export function pruefsumme(daten) {
  let x = 0;
  for (let i = 0; i < daten.length; i += 4) {
    x ^= daten[i] | ((daten[i + 1] ?? 0) << 8) | ((daten[i + 2] ?? 0) << 16) | ((daten[i + 3] ?? 0) << 24);
  }
  return x >>> 0;
}

const datei = (befehl, inhalt) => rahmen([0x01, 0x00, 0x5e, befehl, ...u16(inhalt.length), ...inhalt]);

export const dateiKopf = (daten, pfad = '/flash/_xx_main.py') =>
  datei(0x01, [0x00, ...u32(daten.length), ...u32(pruefsumme(daten)), ...text.encode(pfad)]);

export const dateiBlock = (ab, stueck) => datei(0x02, [...u32(ab), ...stueck]);

// Der Roboter erwartet: Länge % 80 == 4. Aufgefüllt wird mit Leerzeilen.
export function auffuellen(quelltext) {
  const daten = text.encode(quelltext);
  const fehlt = (((4 - daten.length) % BLOCK) + BLOCK) % BLOCK;
  const voll = new Uint8Array(daten.length + fehlt).fill(10);
  voll.set(daten);
  return voll;
}

// Blöcke zu 80 Bytes, die letzten 4 Bytes kommen allein.
export function bloecke(daten) {
  if (daten.length <= 4) return [[0, daten]];
  const ende = daten.length - 4;
  const teile = [];
  for (let i = 0; i < ende; i += BLOCK) teile.push([i, daten.slice(i, Math.min(i + BLOCK, ende))]);
  teile.push([ende, daten.slice(ende)]);
  return teile;
}

// --- Antworten vom Roboter -------------------------------------------------

export const antwort = {
  istModus: (b) => b.length === 3 && b[0] === 0x0d,
  istSkript: (b) => b[0] === 0x28,
  istDatei: (b) => b[0] === 0x01 && b[1] === 0x00 && b[2] === 0x5e,
  istBereit: (b) => b[0] === 0x08,
  nr: (b) => b[2] | (b[3] << 8),
  // {"err": "TypeError"}: Der Befehl kam an, ging aber schief.
  fehler: (b) => /^\{['"]err['"]: *['"]?(.*?)['"]?\}$/.exec(new TextDecoder().decode(b.slice(6)))?.[1],
  // {"ret": ...} kommt mal als JSON, mal in Python-Schreibweise. Aus True und False macht die
  // Firmware 44.01.011 vorher 1 und 0. Ein Ja also immer mit ja() prüfen, nie mit === true.
  wert(b) {
    const roh = new TextDecoder().decode(b.slice(6, 6 + (b[4] | (b[5] << 8))));
    const json = roh.replace(/'/g, '"').replace(/\bNone\b/g, 'null').replace(/\bTrue\b/g, 'true').replace(/\bFalse\b/g, 'false');
    for (const versuch of [roh, json]) {
      try { return JSON.parse(versuch).ret; } catch { /* nächster Versuch */ }
    }
    return roh;
  },
};

export const ja = (wert) => wert === true || wert === 1;

// Setzt die Häppchen, in denen Bluetooth liefert, wieder zu Rahmen zusammen.
// Alles dazwischen ist Text, den das Programm auf dem Roboter ausgibt.
export class Leser {
  constructor(beiRahmen, beiText) {
    this.puffer = [];
    this.beiRahmen = beiRahmen;
    this.beiText = beiText;
  }

  fuettern(bytes) {
    this.puffer.push(...bytes);
    const p = this.puffer;
    while (p.length) {
      const start = p.indexOf(KOPF);
      if (start !== 0) {
        this.beiText(Uint8Array.from(p.splice(0, start < 0 ? p.length : start)));
        continue;
      }
      if (p.length < 4) return;
      const n = p[2] | (p[3] << 8);
      if (((KOPF + p[2] + p[3]) & 0xff) !== p[1] || n > MAX_INHALT) {
        this.beiText(Uint8Array.from(p.splice(0, 1)));
        continue;
      }
      if (p.length < n + 6) return;
      const inhalt = p.slice(4, 4 + n);
      const summe = inhalt.reduce((a, b) => a + b, 0) & 0xff;
      if (p[4 + n] !== summe || p[5 + n] !== ENDE) {
        this.beiText(Uint8Array.from(p.splice(0, 1)));
        continue;
      }
      p.splice(0, n + 6);
      this.beiRahmen(Uint8Array.from(inhalt));
    }
  }
}
