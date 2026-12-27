// Zeichnet den Übungsplatz als Spielteppich, alles in Zentimetern: Wiese, Straßen,
// Häuser, Bäume und Teiche, bei Bilderblöcken eine Wiese mit Feldern zum Zählen.
// ausschnitt: { x1, y1, x2, y2 }, nur was darin liegt, wird gezeichnet.
// Wo eine Mauer steht, wächst kein Baum.

import { BILDER } from './bilder.js';
import { FELD, ZIEL } from './programm.js';

const TINTE = '#17332d', SCHATTEN = 'rgba(23,51,45,.16)', STRASSE = '#69768a';

const kasten = (s, x, y, b, h, r, farbe) => {
  s.fillStyle = farbe;
  if (!r) { s.fillRect(x, y, b, h); return; } // deutlich schneller, und davon gibt es viele
  s.beginPath(); s.roundRect(x, y, b, h, r); s.fill();
};
const kreis = (s, x, y, r, farbe) => { s.fillStyle = farbe; s.beginPath(); s.arc(x, y, r, 0, 7); s.fill(); };
const oval = (s, x, y, b, h, farbe) => { s.fillStyle = farbe; s.beginPath(); s.ellipse(x, y, b, h, 0.3, 0, 7); s.fill(); };

function baum(s, x, y) {
  kreis(s, x + 1, y + 1.4, 6, SCHATTEN);
  kreis(s, x, y, 6, '#3fa866');
  kreis(s, x - 1.6, y - 1.6, 3, '#62c483');
}

function haus(s, x, y) {
  kasten(s, x - 8, y - 6.6, 18, 15, 2, SCHATTEN);
  kasten(s, x - 9, y - 8, 18, 15, 2, '#f2664d');
  kasten(s, x - 9, y - 1.1, 18, 1.2, 0, '#d34e37');
  kasten(s, x + 3, y - 6, 3.4, 3.4, 0.8, '#fff3dc');
}

function teich(s, x, y) {
  oval(s, x, y, 12, 9, '#fff3dc');
  oval(s, x, y, 10.4, 7.4, '#6fcbf0');
  oval(s, x - 3, y - 2, 3, 1.2, '#a5e1f8');
}

function blumen(s, x, y) {
  kreis(s, x - 3, y, 1.5, '#ffffff');
  kreis(s, x + 2, y - 3, 1.5, '#ffd23f');
  kreis(s, x + 3, y + 3, 1.5, '#ffffff');
}

// Alle Stellen eines Gitters, die im Ausschnitt liegen
function gitter({ x1, y1, x2, y2 }, weite, versatz, tue) {
  for (let i = Math.floor((x1 - versatz) / weite); i * weite + versatz < x2; i++) {
    for (let j = Math.floor((y1 - versatz) / weite); j * weite + versatz < y2; j++) tue(i * weite + versatz, j * weite + versatz, i, j);
  }
}

// Der Zufall ist an jeder Stelle immer derselbe: Der Teppich ändert sich nie.
const zufall = (i, j) => { const n = Math.sin(i * 127.1 + j * 311.7) * 43758.5; return n - Math.floor(n); };

// Straßen liegen alle 150 cm, quer bei y = 38 und längs bei x = -75.
const WEIT = 150, QUER = 38, LAENGS = -75;
const abstand = (n, strasse) => { const r = (((n - strasse) % WEIT) + WEIT) % WEIT; return Math.min(r, WEIT - r); };

function strassen(s, a) {
  const alle = (von, bis, strasse, tue) => { for (let m = Math.ceil((von - 11 - strasse) / WEIT) * WEIT + strasse; m < bis + 11; m += WEIT) tue(m); };
  const striche = (x1, y1, x2, y2) => { s.beginPath(); s.moveTo(x1, y1); s.lineTo(x2, y2); s.stroke(); };
  const anfang = (n) => Math.floor(n / 12) * 12; // So bleiben die Striche beim Verschieben liegen.
  const [b, h] = [a.x2 - a.x1, a.y2 - a.y1];
  s.save();
  s.strokeStyle = '#ffffff'; s.lineWidth = 1.2; s.setLineDash([6, 6]);
  alle(a.x1, a.x2, LAENGS, (x) => {
    kasten(s, x - 11, a.y1, 22, h, 0, '#ffffff');
    kasten(s, x - 10, a.y1, 20, h, 0, STRASSE);
    striche(x, anfang(a.y1), x, a.y2);
  });
  alle(a.y1, a.y2, QUER, (y) => {
    kasten(s, a.x1, y - 11, b, 22, 0, '#ffffff');
    kasten(s, a.x1, y - 10, b, 20, 0, STRASSE);
    striche(anfang(a.x1), y, a.x2, y);
    alle(a.x1, a.x2, LAENGS, (x) => kasten(s, x - 10, y - 11, 20, 22, 0, STRASSE)); // Kreuzung
  });
  s.restore();
}

// Von weit oben sieht man keine Einzelheiten mehr. Sonst müsste das iPad bei
// „für immer geradeaus“ in jedem Bild Tausende Bäume zeichnen.
function nurWennNah(s, a, von, bis, tue) {
  const halb = Math.min(a.x2 - a.x1, a.y2 - a.y1) / 2;
  if (halb >= bis) return;
  s.globalAlpha = Math.min(1, (bis - halb) / (bis - von));
  tue();
  s.globalAlpha = 1;
}

// frei: Orte, an denen auch nichts steht
export function teppich(s, a, mitFeldern, mauer = 0, frei = []) {
  if (mitFeldern) {
    nurWennNah(s, a, 300, 450, () => gitter(a, FELD, -FELD / 2, (x, y, i, j) => { if ((i + j) % 2) kasten(s, x, y, FELD, FELD, 0, '#a3e0a5'); }));
  } else {
    nurWennNah(s, a, 1000, 1500, () => {
      gitter({ ...a, y1: 0, y2: 1 }, 80, 0, (x) => kasten(s, x, a.y1, 40, a.y2 - a.y1, 0, '#99dc9d'));
      strassen(s, a);
    });
  }
  nurWennNah(s, a, 200, 300, () => gitter({ x1: a.x1 - 20, y1: a.y1 - 20, x2: a.x2 + 20, y2: a.y2 + 20 }, 40, 0, (x0, y0, i, j) => {
    const [x, y] = mitFeldern ? [x0, y0] : [x0 + 20, y0 + 16];
    const z = zufall(i, j);
    if (Math.abs(x) < 15 && Math.abs(y) < 15) return; // Hier startet der Roboter.
    if (frei.some((o) => Math.hypot(x - o.x, y - o.y) < 19)) return;
    if (mauer && Math.abs(Math.max(Math.abs(x), Math.abs(y)) - mauer - 3) < 16) return;
    if (mitFeldern ? z < 0.45 : abstand(x, LAENGS) < 19 || abstand(y, QUER) < 19) return;
    if (z > 0.86) haus(s, x, y);
    else if (z > 0.74) teich(s, x, y);
    else if (z > 0.4) baum(s, x, y);
    else if (z > 0.22) blumen(s, x, y);
  }));
  // Hier geht es los: ein helles Feld oder ein Zebrastreifen
  if (mitFeldern) kasten(s, -9, -9, 18, 18, 3, 'rgba(255,255,255,.8)');
  else for (let i = 0; i < 5; i++) kasten(s, -9.7 + i * 4.2, -2.4, 2.6, 4.8, 0.4, '#ffffff');
}

// Ein großes Blatt mit Streifen, die der Roboter finden soll. halb: so weit reicht es
// vom Start aus. Bei Bilderblöcken sind die Felder weiter zu sehen.
export function papier(s, halb, streifen, mitFeldern) {
  const blatt = (h, farbe) => kasten(s, -h, -h, 2 * h, 2 * h, 0, farbe);
  kasten(s, 1.5 - halb, 2 - halb, 2 * halb, 2 * halb, 0, SCHATTEN);
  blatt(halb, '#fbfaf4');
  const farbe = (ziel) => ZIEL[ziel].strich ?? ZIEL[ziel].papier;
  for (const { innen, breit, seiten } of streifen) {
    s.strokeStyle = farbe(seiten[0]); s.lineWidth = breit; s.lineJoin = 'miter';
    const m = innen + breit / 2, a = innen + breit;
    s.strokeRect(-m, -m, 2 * m, 2 * m);
    seiten.forEach((ziel, viertel) => { // Seiten in anderer Farbe, an den Ecken schräg
      if (ziel === seiten[0]) return;
      s.save();
      s.rotate((viertel * Math.PI) / 2);
      s.fillStyle = farbe(ziel);
      s.beginPath(); s.moveTo(-innen, -innen); s.lineTo(innen, -innen); s.lineTo(a, -a); s.lineTo(-a, -a); s.fill();
      s.restore();
    });
  }
  if (mitFeldern) {
    s.strokeStyle = 'rgba(23,51,45,.13)'; s.lineWidth = 0.6;
    s.beginPath();
    for (let n = -Math.floor((halb - FELD / 2) / FELD) * FELD - FELD / 2; n <= halb; n += FELD) {
      s.moveTo(n, -halb); s.lineTo(n, halb); s.moveTo(-halb, n); s.lineTo(halb, n);
    }
    s.stroke();
  }
  kasten(s, -9, -9, 18, 18, 3, 'rgba(23,51,45,.1)'); // Hier geht es los.
}

// Ein Stern zum Einsammeln. geholt: 0 liegt noch da, bis 1 fliegt er davon, danach bleibt ein Umriss.
export function stern(s, x, y, geholt) {
  const form = new Path2D(BILDER.stern);
  const male = (gross, farbe, sicht) => {
    s.save();
    s.translate(x, y); s.scale(gross, gross); s.translate(-12, -12);
    s.globalAlpha = sicht; s.lineJoin = 'round';
    s.strokeStyle = farbe ? '#17332d' : '#ffffff'; s.lineWidth = farbe ? 1.8 : 1.4;
    if (farbe) { s.fillStyle = farbe; s.fill(form); }
    s.stroke(form);
    s.restore();
  };
  if (geholt) male(0.6, '', 0.75);
  if (geholt < 1) male(0.72 * (1 + 1.4 * geholt), '#ffd23f', 1 - geholt);
}

// Eine Mauer rundherum, innen ist bis halb Platz.
export function mauer(s, halb) {
  const DICK = 6, STEIN = 12;
  for (const viertel of [0, 1, 2, 3]) {
    s.save();
    s.rotate((viertel * Math.PI) / 2);
    kasten(s, -halb, -halb, 2 * halb, 1.8, 0, SCHATTEN);
    kasten(s, -halb - DICK, -halb - DICK, 2 * halb + DICK, DICK, 0, '#cf6f4d');
    for (let x = -halb - DICK, i = 0; x < halb - 1; x += STEIN, i++) kasten(s, x + 0.5, -halb - DICK + 0.5, STEIN - 1, DICK - 1, 1, i % 2 ? '#e88f6c' : '#df8160');
    s.restore();
  }
}

// Der mBot2 von oben: Räder, Fahrgestell, CyberPi mit Gesicht und fünf Lämpchen,
// vorne die zwei „Augen“. licht: Farbe der Lämpchen oder null
export function roboter(s, licht = null) {
  if (licht) {
    const schein = s.createRadialGradient(0, 0, 6, 0, 0, 21);
    schein.addColorStop(0, licht);
    schein.addColorStop(1, `${licht}00`);
    kreis(s, 0, 0, 21, schein);
  }
  kasten(s, -6.4, -8.2, 13.4, 16, 3.6, SCHATTEN);
  for (const x of [-8, 5]) {
    kasten(s, x, -3.8, 3, 7.6, 1.4, '#232a3d');
    for (const y of [-2.2, -0.2, 1.8]) kasten(s, x + 0.5, y, 2, 0.7, 0.3, '#4b556e');
  }
  kasten(s, -5.4, -9, 10.8, 15.6, 3.2, '#1fa3bd');
  kasten(s, -5.4, -9, 10.8, 14.6, 3.2, '#3fc4dc');
  kasten(s, -4, -3.4, 8, 8.2, 2, '#ffffff');
  kasten(s, -3, -2.4, 6, 4.4, 1.1, '#141b33');
  for (const x of [-1.3, 1.3]) kreis(s, x, -0.8, 0.55, '#7dfac0');
  for (let i = -2; i <= 2; i++) kreis(s, i * 1.35, 3.4, 0.5, licht ?? '#d5dee2');
  s.strokeStyle = '#7dfac0'; s.lineWidth = 0.45; s.lineCap = 'round';
  s.beginPath(); s.arc(0, -0.3, 1.2, 0.5, 2.64); s.stroke();
  for (const x of [-2.5, 2.5]) {
    kreis(s, x, -8.8, 2.2, '#ffffff');
    kreis(s, x, -9.4, 1.15, '#141b33');
    kreis(s, x + 0.35, -9.8, 0.35, '#ffffff');
  }
}

// Was der Sensor vorne überblickt, vom Roboter aus: ein schmaler Kegel, grün, wenn Platz ist
export function blick(s, weit, frei) {
  s.beginPath();
  s.moveTo(0, -9);
  s.arc(0, -9, weit, -Math.PI / 2 - 0.24, -Math.PI / 2 + 0.24);
  s.closePath();
  s.fillStyle = frei ? 'rgba(20,150,70,.5)' : 'rgba(255,60,45,.75)';
  s.strokeStyle = '#ffffff'; s.lineWidth = 1; s.lineJoin = 'round';
  s.fill(); s.stroke();
}

// Ein Piep, vom Roboter aus nach vorne
export function wellen(s) {
  s.lineCap = 'round';
  for (const [farbe, breite] of [['#ffffff', 3.4], ['#d92d20', 1.8]]) {
    s.strokeStyle = farbe; s.lineWidth = breite;
    for (const r of [6, 10.5, 15]) { s.beginPath(); s.arc(0, -9, r, -Math.PI / 2 - 0.6, -Math.PI / 2 + 0.6); s.stroke(); }
  }
}

// Eine Hand, 16 cm groß, um x, y
export function hand(s, x, y, bild) {
  const form = new Path2D(bild);
  s.save();
  s.translate(x - 8, y - 8);
  s.scale(16 / 24, 16 / 24);
  s.lineJoin = s.lineCap = 'round';
  s.strokeStyle = '#ffffff'; s.lineWidth = 5; s.stroke(form);
  s.fillStyle = '#ffd23f'; s.fill(form);
  s.strokeStyle = TINTE; s.lineWidth = 1.8; s.stroke(form);
  s.restore();
}

// Eine Sprechblase für Töne und Augen, in Bildpunkten. Sie steht neben dem Roboter bei x, y und
// verdeckt ihn nicht. groesse: so weit reicht er von seiner Mitte aus
export function sprechblase(s, x, y, breite, groesse, { bild, wort }) {
  const [b, h] = [104, 92];
  const seite = x + groesse + b + 16 > breite ? -1 : 1; // rechts kein Platz? Dann links.
  const links = seite > 0 ? x + groesse + 8 : x - groesse - 8 - b, oben = Math.max(8, y - h - groesse / 2);
  const ecke = seite > 0 ? links + 8 : links + b - 8;
  s.fillStyle = s.strokeStyle = '#ffffff';
  s.lineJoin = 'round'; s.lineWidth = 4;
  s.beginPath(); s.moveTo(x + seite * groesse * 0.55, y); s.lineTo(ecke, oben + h - 34); s.lineTo(ecke + seite * 26, oben + h - 4); s.closePath(); s.fill(); s.stroke();
  kasten(s, links, oben, b, h, 22, '#ffffff');
  s.save();
  s.translate(links + b / 2 - 23, oben + 9);
  s.scale(46 / 24, 46 / 24);
  s.strokeStyle = TINTE; s.lineWidth = 2.4; s.lineCap = 'round';
  s.stroke(new Path2D(bild));
  s.restore();
  s.fillStyle = TINTE; s.font = '600 17px Fredoka, sans-serif'; s.textAlign = 'center';
  s.fillText(wort, links + b / 2, oben + h - 14);
}

// Wie lang sind 20 cm? In Bildpunkten: mass Punkte pro cm, h ist der untere Rand.
export function massstab(s, h, cm, mass) {
  const b = cm * mass;
  kasten(s, 14, h - 50, b + 24, 36, 12, 'rgba(255,255,255,.92)');
  kasten(s, 26, h - 26, b, 3, 1.5, TINTE);
  for (const x of [26, 23 + b]) kasten(s, x, h - 30, 3, 11, 1.5, TINTE);
  s.font = '600 14px Fredoka, sans-serif'; s.textAlign = 'center';
  s.fillText(`${cm} cm`, 26 + b / 2, h - 33);
}
