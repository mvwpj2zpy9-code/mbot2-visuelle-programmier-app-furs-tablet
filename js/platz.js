// Der Übungsplatz: ein Roboter von oben auf dem Spielteppich, der seine Spur zeichnet.
// Alle Maße in Zentimetern, die Zeiten passen ungefähr zum echten mBot2.

import { BILDER } from './bilder.js';
import { Gestoppt, schlafe } from './fahrt.js';
import { AUGEN, BUNT, LICHT, SCHALTER, TON, ZIEL, SUCHWEITE, DREHTEMPO, LUECKE, HANDWEIT, HANDSICHT, tempoNachAbstand, PIEPSWEITE, PIEPS, FREI, suchtempo, piepspause, zieleIn, kommtVor } from './programm.js';
import { piep } from './piep.js';
import { teppich, papier, mauer, roboter, blick, wellen, hand, stern, massstab, sprechblase } from './teppich.js';
import { NAH } from './aufgaben.js';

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
    this.inFeldern = false; // Zählt das Programm Felder statt Zentimeter?
    this.aufgabe = null; // aus aufgaben.js, dann liegen hier Sterne
    this.beiStern = () => {};
    this.stelleAuf([]);
    new ResizeObserver(() => this.zeichne()).observe(leinwand);
  }

  // Was das Programm sucht, steht auf dem Platz: Streifen als Vierecke um den Start, in
  // der Reihenfolge des Programms, und außen herum die Mauer. So ist in jeder Richtung
  // etwas zu finden. Bei den Maßen hält der Roboter mitten in einem Feld.
  // streifen: { innen, breit, seiten: [oben, rechts, unten, links] }, von innen nach außen
  stelleAuf(programm) {
    const ziele = zieleIn(programm), dreht = kommtVor(programm, (s) => s.tut === 'drehe_bis'), wand = ziele.includes('wand') || dreht || kommtVor(programm, (s) => s.nachAbstand);
    const rundum = (ziel, i) => ({ innen: 48 + 20 * i, breit: ziel === 'linie' ? 3 : 6, seiten: Array(4).fill(ziel) });
    let zeigt = -1; // Bis zu diesem Streifen ist von Anfang an alles zu sehen, -1: bis zum letzten.
    if (ziele.includes('farbe')) {
      // Jede Seite eine andere Farbe, zuerst die aus dem Programm. Wer beim Abbiegen nach
      // außen gerät, findet dort das nächste Viereck, mit den Farben um eins weiter.
      const farben = [...new Set([...ziele.filter((z) => BUNT.includes(z)), ...BUNT])];
      this.streifen = Array.from({ length: wand ? 2 : 4 }, (_, n) => ({ innen: 48 + 40 * n, breit: 6, seiten: [n, n + 1, n + 2, n + 1].map((i) => farben[i % 4]) }));
      zeigt = 0;
      if (ziele.includes('linie')) this.streifen.splice(zeigt = 1, 0, rundum('linie', 1));
    } else this.streifen = ziele.filter((z) => ZIEL[z].sieht).map(rundum);
    this.mauer = wand ? Math.max((this.streifen.at(-1)?.innen ?? 28) + 32, dreht ? FREI + BUG + 2 : 0) : 0; // Am Start ist es frei.
    // Bei einer Aufgabe steht die Mauer hinter den Sternen, sonst käme er nicht hin.
    if (this.aufgabe) this.mauer = this.aufgabe.mauer ?? (this.mauer && Math.max(this.mauer, 30 + Math.max(...this.aufgabe.sterne.flat().map(Math.abs))));
    this.rand = this.mauer ? this.mauer + 7 : this.streifen.length ? this.streifen.at(zeigt).innen + 17 : 0;
    this.zurueck();
  }

  zurueck() {
    this.x = 0; this.y = 0; this.grad = 0; // 0 Grad = nach oben
    this.spur = [[0, 0]];
    this.leuchtet = this.sagt = this.sucht = this.piept = this.hand = null;
    this.sterne = (this.aufgabe?.sterne ?? []).map(([x, y]) => ({ x, y, geholt: 0 })); // geholt: wann, 0 = liegt noch da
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
  async fahreBis(ziel, tempo, abstand, signal, piept, nachAbstand) {
    const weg = ziel === 'wand' ? Math.max(0, this.vorne() - abstand) : this.bisStreifen(ziel);
    try {
      if (piept) this.piept = { noch: () => this.vorne() - abstand, zuletzt: 0 };
      if (nachAbstand && ziel === 'wand') await this.gleite(Math.min(weg, SUCHWEITE), abstand, signal);
      else if (weg) await this.fahre(Math.min(weg, SUCHWEITE), suchtempo(ziel, tempo, piept), signal);
    } finally { this.piept = null; }
    if (piept && ziel === 'wand' && weg <= SUCHWEITE) {
      piep(PIEPS.lang);
      await this.sage(BILDER.ton, 'Piiiep!', 700, signal);
    }
    await schlafe(200, signal);
    return weg <= SUCHWEITE;
  }

  // Tempo „nach Abstand“: vor einem Hindernis immer langsamer, und rückwärts nur, wenn es zu nah ist.
  // Gibt zurück, ob er gefahren ist.
  async fahreNachAbstand(cm, signal, piept) {
    try {
      if (piept) this.piept = { noch: () => this.vorne() - HANDWEIT, zuletzt: 0 };
      if (await this.gleite(cm, HANDWEIT, signal)) return true;
    } finally { this.piept = null; }
    await schlafe(200, signal);
    return false;
  }

  // Das Tempo ändert sich unterwegs. Darum erst ausrechnen, wo er alle 20 ms ist.
  async gleite(cm, abstand, signal) {
    const sinn = Math.sign(cm), platz = this.vorne() - abstand, orte = [];
    for (let weg = 0; weg < Math.abs(cm);) {
      const v = tempoNachAbstand(platz - sinn * weg) * sinn;
      if (v <= 0) break;
      orte.push(weg = Math.min(Math.abs(cm), weg + CM_PRO_S * v * 0.02));
    }
    if (!orte.length) return false;
    const { x, y } = this, [dx, dy] = this.richtung(sinn);
    this.spur.push([x, y]);
    await this.bewege(orte.length * 0.02, signal, (t) => {
      const weg = orte[Math.min(orte.length, Math.max(1, Math.ceil(t * orte.length))) - 1];
      this.x = x + dx * weg;
      this.y = y + dy * weg;
      this.spur[this.spur.length - 1] = [this.x, this.y];
    });
    return true;
  }

  // Dreht sich, bis vorne Platz ist, mit derselben Regel wie der echte Roboter. Sein Blick
  // ist dabei zu sehen: rot, wo es eng ist, grün, wo Platz ist.
  async dreheBis(sinn, signal) {
    const eng = (weg) => this.vorne(this.grad + sinn * weg) < FREI - 0.01;
    let weg = 0, da = !eng(0);
    for (let zuletzt = 0; !da && weg < 360 + LUECKE;) {
      if (eng(++weg)) zuletzt = weg;
      da = weg - zuletzt === LUECKE;
    }
    try {
      this.sucht = true;
      this.zeichne();
      await schlafe(400, signal);
      if (weg) await this.drehe(sinn * weg, DREHTEMPO, signal);
      await schlafe(400, signal);
    } finally { this.sucht = null; this.zeichne(); }
    return da;
  }

  // Zum Zuschauen: Eine Hand kommt, geht zwei Felder weg und eins zurück, und der Roboter hinterher.
  async folge(signal, piept) {
    const { x, y } = this, [dx, dy] = this.richtung();
    const hin = Math.max(0, Math.min(40, this.vorne() - HANDWEIT - 12)), her = hin / 2;
    const [los, da, um, zurueck] = [0.6, hin / 15, 0.5, her / 15].map((dauer, i, alle) => alle.slice(0, i + 1).reduce((a, b) => a + b));
    const wo = (t) => (t < um ? hin * Math.min(1, Math.max(0, (t - los) / (da - los))) : hin - her * Math.min(1, (t - um) / (zurueck - um))) || 0;
    const ende = zurueck + 0.9;
    let vorher = 0, kommt = false;
    this.spur.push([x, y]);
    try {
      if (piept) this.piept = { noch: () => (this.hand ? (Math.hypot(this.hand[0] - this.x, this.hand[1] - this.y) - BUG - 13) * 2 : Infinity), zuletzt: 0 };
      await this.bewege(ende, signal, (anteil) => {
        const t = anteil * ende, weg = wo(t - 0.25);
        this.x = x + dx * weg;
        this.y = y + dy * weg;
        if (weg < vorher && !kommt) { kommt = true; this.spur.push([]); }
        vorher = weg;
        this.spur[this.spur.length - 1] = [this.x, this.y];
        const vor = BUG + HANDWEIT + 8 + wo(t);
        this.hand = t < zurueck + 0.4 ? [x + dx * vor, y + dy * vor] : null;
      });
    } finally { this.hand = this.piept = null; this.zeichne(); }
  }

  // Antwortet wie der echte Roboter auf „wenn“.
  async sieht(ziel, abstand, signal) {
    await schlafe(400, signal);
    if (ziel === 'wand') return this.vorne() < abstand - 0.01;
    return this.unten(0, 0.5) === ziel;
  }

  // Welche Farbe sieht der Sensor unten, wenn der Roboter weg cm weiter ist? spiel: So
  // knapp daneben zählt noch.
  unten(weg, spiel = 1e-6) {
    const [dx, dy] = this.richtung(), x = this.x + dx * (UNTEN + weg), y = this.y + dy * (UNTEN + weg);
    const ab = Math.max(Math.abs(x), Math.abs(y));
    const seite = Math.abs(y) === ab ? (y < 0 ? 0 : 2) : x > 0 ? 1 : 3;
    return this.streifen.find((s) => ab >= s.innen - spiel && ab <= s.innen + s.breit + spiel)?.seiten[seite];
  }

  richtung(sinn = 1, grad = this.grad) {
    const w = (grad * Math.PI) / 180;
    return [Math.sin(w) * sinn, -Math.cos(w) * sinn];
  }

  // Wie weit ist es geradeaus (oder zurück) bis zu einem Viereck um den Start?
  bisViereck(halb, sinn = 1, grad = this.grad) {
    const [dx, dy] = this.richtung(sinn, grad);
    const bis = (n, d) => (Math.abs(d) < 1e-9 ? Infinity : (halb * Math.sign(d) - n) / d);
    return Math.max(0, Math.min(bis(this.x, dx), bis(this.y, dy)));
  }

  // Was der Sensor vorne misst, oder was er in einer anderen Richtung messen würde
  vorne(grad = this.grad) { return this.mauer ? this.bisViereck(this.mauer, 1, grad) - BUG : Infinity; }

  bisStreifen(ziel) {
    let frei = false;
    for (let weg = 0; weg <= SUCHWEITE; weg += 0.25) {
      const farbe = this.unten(weg);
      const darauf = ziel === 'farbe' ? BUNT.includes(farbe) : farbe === ziel;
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

  ton(ton, signal) { return this.sage(BILDER[ton], TON[ton].wort, 1100, signal); }

  augen(augen, signal) { return this.sage(BILDER[AUGEN[augen].bild], AUGEN[augen].wort, 1500, signal); }

  async sage(bild, wort, ms, signal) {
    this.sagt = { bild, wort };
    this.zeichne();
    try { await schlafe(ms, signal); } finally { this.sagt = null; this.zeichne(); }
  }

  bewege(sekunden, signal, setze) {
    return new Promise((ok, nein) => {
      const beginn = performance.now();
      const bild = (jetzt) => {
        if (signal.aborted) { nein(new Gestoppt()); return; }
        const t = Math.min(1, Math.max(0, (jetzt - beginn) / 1000 / sekunden));
        const { x, y } = this;
        setze(t);
        this.sammle(x, y);
        this.passeSichtAn(RUHIG);
        this.zeichne();
        if (t < 1) requestAnimationFrame(bild); else ok();
      };
      requestAnimationFrame(bild);
    });
  }

  schalte(an, signal) {
    const { bild, wort } = SCHALTER[an ? 'an' : 'aus'];
    if (an) piep(PIEPS.kurz);
    return this.sage(BILDER[bild], `Piepser ${wort}`, 700, signal);
  }

  // Je näher, desto schneller, wie am Roboter. Man sieht jeden Piep als Welle.
  piepstGerade() {
    const { piept } = this, jetzt = performance.now(), noch = piept.noch();
    if (noch < PIEPSWEITE && jetzt - piept.zuletzt > piepspause(noch) + PIEPS.kurz * 1000) {
      piept.zuletzt = jetzt;
      piep(PIEPS.kurz);
    }
    return jetzt - piept.zuletzt < 100;
  }

  get fehlen() { return this.sterne.filter((s) => !s.geholt).length; }

  // Über welche Sterne ist er seit x, y gefahren? Ruckelt das Bild, liegt dazwischen ein ganzes Stück.
  sammle(x, y) {
    const [dx, dy] = [this.x - x, this.y - y], lang = dx * dx + dy * dy;
    for (const s of this.sterne) {
      if (s.geholt) continue;
      const t = lang ? Math.min(1, Math.max(0, ((s.x - x) * dx + (s.y - y) * dy) / lang)) : 0;
      if (Math.hypot(x + dx * t - s.x, y + dy * t - s.y) > NAH) continue;
      s.geholt = performance.now();
      piep(0.12, 1319);
      this.spiele(600);
      this.beiStern();
    }
  }

  // Zeichnet eine Weile weiter, auch wenn er schon steht.
  spiele(ms) {
    const ende = performance.now() + ms;
    const bild = () => { this.zeichne(); if (performance.now() < ende) requestAnimationFrame(bild); };
    requestAnimationFrame(bild);
  }

  // Die übrigen Sterne hüpfen: Hier fehlt noch etwas.
  rufe() { this.ruft = performance.now(); this.spiele(1500); }

  // Zoomt heraus, sobald die Fahrt nicht mehr ins Bild passt.
  passeSichtAn(sofort) {
    let [x1, y1, x2, y2] = [0, 0, 0, 0];
    const sterne = this.sterne.map((s) => [s.x, s.y]);
    for (const [x, y] of this.hand && !this.mauer ? [...this.spur, this.hand] : [...this.spur, ...sterne]) {
      x1 = Math.min(x1, x); x2 = Math.max(x2, x);
      y1 = Math.min(y1, y); y2 = Math.max(y2, y);
    }
    const { rand } = this;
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
    teppich(s, { x1: sicht.x - bcm, x2: sicht.x + bcm, y1: sicht.y - hcm, y2: sicht.y + hcm }, this.felder, this.mauer, this.sterne);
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

    const jetzt = performance.now(), huepft = (jetzt - (this.ruft ?? -1e9)) / 1500;
    for (const { x, y, geholt } of this.sterne) {
      const hoch = !geholt && huepft < 1 && !RUHIG ? Math.abs(Math.sin(huepft * 3 * Math.PI)) * 5 : 0;
      stern(s, x, y - hoch, geholt && Math.min(1, Math.max(0.001, (jetzt - geholt) / 450)));
    }

    s.save();
    s.translate(this.x, this.y);
    s.rotate((this.grad * Math.PI) / 180);
    if (this.sucht) blick(s, Math.min(this.vorne(), 90), this.vorne() >= FREI - 0.01);
    if (this.piept && this.piepstGerade()) wellen(s);
    roboter(s, this.leuchtet);
    s.restore();
    if (this.hand) hand(s, ...this.hand, BILDER.hand);

    s.setTransform(dichte, 0, 0, dichte, 0, 0);
    if (this.sagt) sprechblase(s, b / 2 + (this.x - sicht.x) * mass, h / 2 + (this.y - sicht.y) * mass, b, 10 * mass, this.sagt);
    if (!this.inFeldern) massstab(s, h, sicht.halb > 90 ? 50 : 20, mass); // Felder zählt man.
  }
}
