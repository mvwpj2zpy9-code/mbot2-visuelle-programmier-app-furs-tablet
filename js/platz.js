// Der Übungsplatz: ein Roboter von oben auf dem Spielteppich, der seine Spur zeichnet.
// Alle Maße in Zentimetern, die Zeiten passen ungefähr zum echten mBot2.

import { BILDER } from './bilder.js';
import { Gestoppt, schlafe } from './fahrt.js';
import { LICHT, TON, ZIEL, SUCHWEITE, suchtempo, zieleIn } from './programm.js';
import { teppich, papier, mauer, roboter, massstab, sprechblase } from './teppich.js';

const CM_PRO_S = 0.34; // je Umdrehung pro Minute
const RADSTAND = 11.7;
// So weit ist es von der Mitte des Roboters nach vorne: bis er anstößt, zum Sensor unten
const BUG = 10, UNTEN = 8;
const RUHIG = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

export class Platz {
  constructor(leinwand) {
    this.leinwand = leinwand;
    this.stift = leinwand.getContext('2d');
    this.felder = false; // Kästchen zum Zählen, der Roboter steht mitten in einem
    this.stelleAuf([]);
    new ResizeObserver(() => this.zeichne()).observe(leinwand);
  }

  // Was das Programm sucht, steht auf dem Platz: Streifen als Vierecke um den Start, in
  // der Reihenfolge des Programms, und außen herum die Mauer. So ist in jeder Richtung
  // etwas zu finden. Bei den Maßen hält der Roboter mitten in einem Feld.
  stelleAuf(programm) {
    const ziele = zieleIn(programm);
    this.streifen = ziele.filter((z) => ZIEL[z].sieht).map((ziel, i) => ({ ziel, innen: 48 + 20 * i, breit: ziel === 'linie' ? 3 : 6 }));
    this.mauer = ziele.includes('wand') ? 60 + 20 * this.streifen.length : 0;
    this.zurueck();
  }

  zurueck() {
    this.x = 0; this.y = 0; this.grad = 0; // 0 Grad = nach oben
    this.spur = [[0, 0]];
    this.leuchtet = this.sagt = null;
    this.sicht = { x: 0, y: 0, halb: 50 };
    this.passeSichtAn(true);
    this.zeichne();
  }

  // An der Mauer geht es nicht weiter, dann drehen die Räder durch.
  fahre(cm, tempo, signal) {
    const { x, y } = this;
    const sinn = Math.sign(cm), [dx, dy] = this.richtung(sinn);
    const frei = this.mauer ? this.bisViereck(this.mauer - BUG, sinn) : Infinity;
    this.spur.push([x, y]);
    return this.bewege(Math.abs(cm) / (CM_PRO_S * tempo), signal, (t) => {
      const weg = Math.min(Math.abs(cm) * t, frei);
      this.x = x + dx * weg;
      this.y = y + dy * weg;
      this.spur[this.spur.length - 1] = [this.x, this.y];
    });
  }

  // Fährt bis zum Ziel und gibt zurück, ob da eins war. Wie am Roboter gilt: Steht er
  // schon auf der Farbe, sucht er die nächste.
  async fahreBis(ziel, tempo, abstand, signal) {
    const weg = ziel === 'wand' ? Math.max(0, this.bisViereck(this.mauer) - BUG - abstand) : this.bisStreifen(ziel);
    if (weg) await this.fahre(Math.min(weg, SUCHWEITE), suchtempo(ziel, tempo), signal);
    await schlafe(200, signal);
    return weg <= SUCHWEITE;
  }

  // Antwortet wie der echte Roboter auf „wenn“.
  async sieht(ziel, abstand, signal) {
    await schlafe(400, signal);
    if (ziel === 'wand') return this.bisViereck(this.mauer) - BUG < abstand - 0.01;
    const [dx, dy] = this.richtung(), { innen, breit } = this.streifen.find((s) => s.ziel === ziel);
    const ab = Math.max(Math.abs(this.x + dx * UNTEN), Math.abs(this.y + dy * UNTEN));
    return ab > innen - 0.5 && ab < innen + breit + 0.5;
  }

  richtung(sinn = 1) {
    const w = (this.grad * Math.PI) / 180;
    return [Math.sin(w) * sinn, -Math.cos(w) * sinn];
  }

  // Wie weit ist es geradeaus (oder zurück) bis zu einem Viereck um den Start?
  bisViereck(halb, sinn = 1) {
    const [dx, dy] = this.richtung(sinn);
    const bis = (n, d) => (Math.abs(d) < 1e-9 ? Infinity : (halb * Math.sign(d) - n) / d);
    return Math.max(0, Math.min(bis(this.x, dx), bis(this.y, dy)));
  }

  bisStreifen(ziel) {
    const { innen, breit } = this.streifen.find((s) => s.ziel === ziel);
    const [dx, dy] = this.richtung();
    let frei = false;
    for (let weg = 0; weg <= SUCHWEITE; weg += 0.25) {
      const ab = Math.max(Math.abs(this.x + dx * (UNTEN + weg)), Math.abs(this.y + dy * (UNTEN + weg)));
      const darauf = ab >= innen - 1e-6 && ab <= innen + breit;
      if (darauf && frei) return weg;
      frei ||= !darauf;
    }
    return Infinity;
  }

  drehe(grad, tempo, signal) {
    const von = this.grad;
    const weg = (Math.abs(grad) / 360) * Math.PI * RADSTAND;
    return this.bewege(weg / (CM_PRO_S * tempo), signal, (t) => { this.grad = von + grad * t; });
  }

  // Kurz verweilen, sonst sieht man Farben hintereinander nicht.
  licht(farbe, signal) {
    this.leuchtet = LICHT[farbe].farbe;
    this.zeichne();
    return schlafe(300, signal);
  }

  async ton(ton, signal) {
    this.sagt = { bild: BILDER[ton], wort: TON[ton].wort };
    this.zeichne();
    try { await schlafe(1100, signal); } finally { this.sagt = null; this.zeichne(); }
  }

  bewege(sekunden, signal, setze) {
    return new Promise((ok, nein) => {
      const beginn = performance.now();
      const bild = (jetzt) => {
        if (signal.aborted) { nein(new Gestoppt()); return; }
        const t = Math.min(1, Math.max(0, (jetzt - beginn) / 1000 / sekunden));
        setze(t);
        this.passeSichtAn(RUHIG);
        this.zeichne();
        if (t < 1) requestAnimationFrame(bild); else ok();
      };
      requestAnimationFrame(bild);
    });
  }

  // Zoomt heraus, sobald die Fahrt nicht mehr ins Bild passt.
  passeSichtAn(sofort) {
    let [x1, y1, x2, y2] = [0, 0, 0, 0];
    for (const [x, y] of this.spur) {
      x1 = Math.min(x1, x); x2 = Math.max(x2, x);
      y1 = Math.min(y1, y); y2 = Math.max(y2, y);
    }
    // Was aufgestellt ist, sieht man von Anfang an ganz.
    const rand = this.mauer ? this.mauer + 7 : this.streifen.length ? this.streifen.at(-1).innen + 17 : 0;
    [x1, y1, x2, y2] = [Math.min(x1 - 20, -rand), Math.min(y1 - 20, -rand), Math.max(x2 + 20, rand), Math.max(y2 + 20, rand)];
    const ziel = { x: (x1 + x2) / 2, y: (y1 + y2) / 2, halb: Math.max(42, (x2 - x1) / 2, (y2 - y1) / 2) };
    const k = sofort ? 1 : 0.08;
    for (const n of ['x', 'y', 'halb']) this.sicht[n] += (ziel[n] - this.sicht[n]) * k;
  }

  zeichne() {
    const { stift: s, leinwand: l, sicht } = this;
    const dichte = globalThis.devicePixelRatio || 1;
    const [b, h] = [l.clientWidth, l.clientHeight];
    if (!b || !h) return;
    if (l.width !== Math.round(b * dichte) || l.height !== Math.round(h * dichte)) {
      l.width = Math.round(b * dichte); l.height = Math.round(h * dichte);
    }
    const mass = Math.min(b, h) / (2 * sicht.halb); // Bildpunkte pro cm
    s.setTransform(dichte, 0, 0, dichte, 0, 0);
    s.fillStyle = '#8fd694';
    s.fillRect(0, 0, b, h);
    s.translate(b / 2, h / 2);
    s.scale(mass, mass);
    s.translate(-sicht.x, -sicht.y);

    const [bcm, hcm] = [b / mass / 2, h / mass / 2];
    teppich(s, { x1: sicht.x - bcm, x2: sicht.x + bcm, y1: sicht.y - hcm, y2: sicht.y + hcm }, this.felder, this.mauer);
    if (this.streifen.length) papier(s, this.mauer || this.streifen.at(-1).innen + 14, this.streifen, this.felder);
    if (this.mauer) mauer(s, this.mauer);

    // Die Spur mit Rand, weiß auf der Wiese und dunkel auf dem Papier: So sieht man sie überall.
    s.lineJoin = 'round';
    s.lineCap = 'round';
    for (const [farbe, breite] of [this.streifen.length ? ['#17332d', 3.8] : ['#ffffff', 4.6], ['#ffd23f', 2.8]]) {
      s.strokeStyle = farbe;
      s.lineWidth = breite;
      s.beginPath();
      this.spur.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y)));
      s.stroke();
    }

    s.save();
    s.translate(this.x, this.y);
    s.rotate((this.grad * Math.PI) / 180);
    roboter(s, this.leuchtet);
    s.restore();

    s.setTransform(dichte, 0, 0, dichte, 0, 0);
    if (this.sagt) sprechblase(s, b / 2 + (this.x - sicht.x) * mass, h / 2 + (this.y - sicht.y) * mass, b, 10 * mass, this.sagt);
    if (!this.felder) massstab(s, h, sicht.halb > 90 ? 50 : 20, mass); // Felder zählt man.
  }
}
