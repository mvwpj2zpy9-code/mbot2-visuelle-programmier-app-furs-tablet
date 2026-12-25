// Der Übungsplatz: ein Roboter von oben auf dem Spielteppich, der seine Spur zeichnet.
// Alle Maße in Zentimetern, die Zeiten passen ungefähr zum echten mBot2.

import { BILDER } from './bilder.js';
import { Gestoppt, schlafe } from './fahrt.js';
import { LICHT, TON } from './programm.js';
import { teppich, roboter, massstab, sprechblase } from './teppich.js';

const CM_PRO_S = 0.34; // je Umdrehung pro Minute
const RADSTAND = 11.7;
const RUHIG = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

export class Platz {
  constructor(leinwand) {
    this.leinwand = leinwand;
    this.stift = leinwand.getContext('2d');
    this.felder = false; // Kästchen zum Zählen, der Roboter steht mitten in einem
    this.zurueck();
    new ResizeObserver(() => this.zeichne()).observe(leinwand);
  }

  zurueck() {
    this.x = 0; this.y = 0; this.grad = 0; // 0 Grad = nach oben
    this.spur = [[0, 0]];
    this.leuchtet = this.sagt = null;
    this.sicht = { x: 0, y: 0, halb: 50 };
    this.passeSichtAn(true);
    this.zeichne();
  }

  fahre(cm, tempo, signal) {
    const { x, y } = this;
    const w = (this.grad * Math.PI) / 180;
    this.spur.push([x, y]);
    return this.bewege(Math.abs(cm) / (CM_PRO_S * tempo), signal, (t) => {
      this.x = x + Math.sin(w) * cm * t;
      this.y = y - Math.cos(w) * cm * t;
      this.spur[this.spur.length - 1] = [this.x, this.y];
    });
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
    const ziel = { x: (x1 + x2) / 2, y: (y1 + y2) / 2, halb: Math.max(42, Math.max(x2 - x1, y2 - y1) / 2 + 20) };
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
    teppich(s, { x1: sicht.x - bcm, x2: sicht.x + bcm, y1: sicht.y - hcm, y2: sicht.y + hcm }, this.felder);

    // Die Spur, mit weißem Rand: So bleibt sie auf jedem Untergrund gut zu sehen.
    s.lineJoin = 'round';
    s.lineCap = 'round';
    for (const [farbe, breite] of [['#ffffff', 4.6], ['#ffd23f', 2.8]]) {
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
