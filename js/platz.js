// Der Übungsplatz: ein Roboter von oben auf Asphalt, der seine Spur zeichnet.
// Alle Maße in Zentimetern, die Zeiten passen ungefähr zum echten mBot2.

import { Gestoppt } from './fahrt.js';
import { FELD } from './programm.js';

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
    s.fillStyle = '#4b5157';
    s.fillRect(0, 0, b, h);
    s.translate(b / 2, h / 2);
    s.scale(mass, mass);
    s.translate(-sicht.x, -sicht.y);

    this.zeichneRaster(b / mass / 2, h / mass / 2);

    if (!this.felder) { // Startlinie
      s.fillStyle = '#ffffff';
      s.fillRect(-9, -1, 18, 2);
    }

    // Spur
    s.strokeStyle = '#f7b500';
    s.lineWidth = 2.2;
    s.lineJoin = 'round';
    s.lineCap = 'round';
    s.beginPath();
    this.spur.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y)));
    s.stroke();

    this.zeichneRoboter();

    if (this.felder) return; // Felder zählt man, da braucht es keinen Maßstab.
    s.setTransform(dichte, 0, 0, dichte, 0, 0);
    const laenge = (sicht.halb > 90 ? 50 : 20);
    s.fillStyle = '#ffffff';
    s.fillRect(14, h - 16, laenge * mass, 3);
    s.fillRect(14, h - 21, 2, 8);
    s.fillRect(12 + laenge * mass, h - 21, 2, 8);
    s.font = '700 14px Barlow, sans-serif';
    s.fillText(`${laenge} cm`, 14, h - 27);
  }

  zeichneRaster(halbB, halbH) {
    const { stift: s, sicht } = this;
    const weite = this.felder ? FELD : sicht.halb > 90 ? 50 : 20;
    const rand = this.felder ? FELD / 2 : 0;
    if (this.felder) { // Hier geht es los.
      s.fillStyle = 'rgba(255,255,255,.3)';
      s.fillRect(-rand, -rand, FELD, FELD);
    }
    s.strokeStyle = this.felder ? 'rgba(255,255,255,.45)' : 'rgba(255,255,255,.13)';
    s.lineWidth = sicht.halb / (this.felder ? 90 : 180);
    s.beginPath();
    for (let x = Math.ceil((sicht.x - halbB - rand) / weite) * weite + rand; x < sicht.x + halbB; x += weite) {
      s.moveTo(x, sicht.y - halbH); s.lineTo(x, sicht.y + halbH);
    }
    for (let y = Math.ceil((sicht.y - halbH - rand) / weite) * weite + rand; y < sicht.y + halbH; y += weite) {
      s.moveTo(sicht.x - halbB, y); s.lineTo(sicht.x + halbB, y);
    }
    s.stroke();
  }

  // Der mBot2 von oben: Räder, Fahrgestell, CyberPi, vorne die zwei "Augen".
  zeichneRoboter() {
    const { stift: s } = this;
    const kasten = (x, y, b, h, r, farbe) => { s.fillStyle = farbe; s.beginPath(); s.roundRect(x, y, b, h, r); s.fill(); };
    s.save();
    s.translate(this.x, this.y);
    s.rotate((this.grad * Math.PI) / 180);
    kasten(-7.6, -3.3, 2.6, 6.6, 1, '#16191c');
    kasten(5, -3.3, 2.6, 6.6, 1, '#16191c');
    kasten(-5, -9, 10, 15, 2, '#39b6cf');
    kasten(-3.6, -3, 7.2, 7.6, 1.2, '#ffffff');
    kasten(-2.5, -1.9, 5, 3.4, 0.5, '#16191c');
    for (const x of [-2.4, 2.4]) {
      s.fillStyle = '#ffffff'; s.beginPath(); s.arc(x, -8.6, 2, 0, 7); s.fill();
      s.fillStyle = '#16191c'; s.beginPath(); s.arc(x, -9.1, 1, 0, 7); s.fill();
    }
    s.restore();
  }
}
