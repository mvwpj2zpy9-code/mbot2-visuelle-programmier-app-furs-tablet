// Welcher Ausschnitt der Blöcke zu sehen ist und wie groß.
// Beim Bauen: groß genug zum Tippen, und die Stelle, an der man baut, ist im Bild.
// Beim Fahren: so klein, dass möglichst das ganze Programm zu sehen ist.
// Zwei Finger verschieben und zoomen jederzeit.

const { Blockly } = globalThis;

const RAND = 28;
const SCHILD = 190; // Platz für „Runde 10 von 12“ neben einer Schleife

// Die erste Zeile eines Blocks: wo sie rechts endet und wo ihre Mitte liegt.
export function kopfzeile(block) {
  const teile = block.getInputsInline() ? block.inputList.slice(0, block.inputList.findIndex((i) => i.connection)) : [block.inputList[0]];
  const zeile = teile.filter((i) => i.isVisible()).flatMap((i) => i.fieldRow);
  const ort = (feld) => Blockly.utils.svgMath.getRelativeXY(feld.getSvgRoot());
  const [erstes, letztes] = [zeile[0], zeile.at(-1)];
  return { rechts: ort(letztes).x + letztes.getSize().width + 16, mitte: ort(erstes).y + erstes.getSize().height / 2 };
}

// Eine Schleife oder ein „wenn“? Neben der ersten Zeile hängt dort beim Fahren ein Schild.
const umfasst = (block) => Boolean(block.getInput('DRIN') ?? block.getInput('DANN'));

// Wie weit man schieben muss, damit von–bis in 0–sicht liegt.
function schiebe(von, bis, sicht) {
  if (bis - von > sicht) return 0;
  if (von < 0) return -von;
  return bis > sicht ? sicht - bis : 0;
}

export class Ansicht {
  // element: enthält die Fläche und bekommt die Finger auch, wenn sie gesperrt ist
  constructor(flaeche, element, { normal, klein }) {
    Object.assign(this, { flaeche, normal, klein, uhr: 0, vorher: null, dran: null, vonHand: false });
    this.#finger(element);
    flaeche.addChangeListener((e) => {
      if (e.type === Blockly.Events.BLOCK_DRAG && !e.isStart) this.folgeDemBauen(flaeche.getBlockById(e.blockId));
    });
  }

  // tue() ändert, was um die Blöcke herum zu sehen ist. Sie bleiben dabei auf
  // dem Bildschirm, wo sie sind.
  umbau(tue) {
    const { mass, x, y } = this.#lage();
    const alt = this.#ecke();
    tue();
    Blockly.svgResize(this.flaeche);
    const neu = this.#ecke();
    this.#setze({ mass, x: x + alt.x - neu.x, y: y + alt.y - neu.y });
  }

  // Ist der Anfang des Programms in normaler Größe zu sehen?
  amAnfang() {
    const { left, top, right, bottom } = this.flaeche.getBlocksByType('start')[0].getBoundingRectangleWithoutChildren();
    const { viewWidth, viewHeight } = this.flaeche.getMetrics();
    const p = this.#inPunkten({ left, top, right, bottom }, this.#lage());
    return Math.abs(this.flaeche.scale / this.normal - 1) < 0.03 && p.left >= 0 && p.top >= 0 && p.right <= viewWidth && p.bottom <= viewHeight;
  }

  zeigeStart(sofort = false) {
    const { x, y } = this.flaeche.getBlocksByType('start')[0].getRelativeToSurfaceXY();
    this.#gleite({ mass: this.normal, x: 36 - x * this.normal, y: 60 - y * this.normal }, sofort);
  }

  // Zu Beginn der Fahrt: das ganze Programm ins Bild holen, so groß es geht.
  // stopp: der Knopf liegt über der Fläche und soll nichts davon verdecken.
  beginneFahrt(tue, stopp) {
    const { mass: gross, x, y } = this.#lage();
    const ecke = this.#ecke();
    this.vorher = { mass: gross, x: x + ecke.x, y: y + ecke.y };
    this.umbau(tue);
    this.stopp = stopp;
    this.vonHand = false;
    this.dran = null;
    const teile = this.flaeche.getBlocksByType('start')[0].getDescendants(false).flatMap((b) => {
      const { x, y } = b.getRelativeToSurfaceXY();
      const schleife = umfasst(b);
      const block = { left: x, top: y, right: x + (schleife ? kopfzeile(b).rechts : b.width), bottom: y + b.height };
      return schleife ? [block, { left: x, top: y, right: block.right + SCHILD, bottom: y + 64 }] : [block];
    });
    const left = Math.min(...teile.map((t) => t.left)), top = Math.min(...teile.map((t) => t.top)) - 20; // runder Kopf
    const passt = (lage) => teile.every((t) => this.#frei(t, lage));
    let ziel;
    for (let mass = gross; ; mass -= 0.01) {
      mass = Math.max(mass, Math.min(this.klein, gross));
      ziel = { mass, x: RAND - left * mass, y: RAND - top * mass };
      if (passt(ziel) || mass <= this.klein) break;
    }
    this.#gleite(ziel);
  }

  // Nach der Fahrt: wieder da, wo man gebaut hat.
  beendeFahrt(tue) {
    this.#halt();
    this.umbau(tue);
    const { mass, x, y } = this.vorher;
    const ecke = this.#ecke();
    this.dran = null;
    this.#gleite({ mass, x: x - ecke.x, y: y - ecke.y });
  }

  // Passt nicht alles ins Bild, wandert der Ausschnitt mit dem laufenden Block.
  // Wer selbst verschoben hat, behält seinen Ausschnitt.
  folge(block) {
    this.dran = block;
    if (!block || this.uhr || this.vonHand) return;
    const { x, y } = block.getRelativeToSurfaceXY();
    const lage = this.#lage();
    const r = { left: x, top: y, right: x + block.width, bottom: y + (umfasst(block) ? 64 : block.height) };
    if (this.#frei(r, lage)) return;
    const { breit, hoch, stopp } = this.#sicht();
    const p = this.#inPunkten(r, lage);
    const dx = schiebe(p.left - 20, p.right + 20, breit);
    const unten = p.right + dx > stopp.left ? stopp.top : hoch;
    this.#setze({ ...lage, x: lage.x + dx, y: lage.y + schiebe(p.top - 30, p.bottom + 30, unten) });
  }

  // Unter dem neuen Block soll noch Platz für den nächsten zu sehen sein.
  folgeDemBauen(block) {
    if (!block) return;
    const { mass, x, y } = this.#lage();
    const { viewWidth, viewHeight } = this.flaeche.getMetrics();
    const r = block.getBoundingRectangleWithoutChildren();
    const dx = schiebe(r.left * mass + x - 12, r.right * mass + x + 12, viewWidth);
    const dy = schiebe(r.top * mass + y - 12, r.bottom * mass + y + 80, viewHeight);
    if (dx || dy) this.#gleite({ mass, x: x + dx, y: y + dy });
  }

  #inPunkten(r, { mass, x, y }) {
    return { left: r.left * mass + x, top: r.top * mass + y, right: r.right * mass + x, bottom: r.bottom * mass + y };
  }

  // Der sichtbare Teil der Fläche und wo darin der Stopp-Knopf liegt.
  #sicht() {
    const { viewWidth: breit, viewHeight: hoch } = this.flaeche.getMetrics();
    const ecke = this.#ecke();
    const knopf = this.stopp.getBoundingClientRect();
    return { breit, hoch, stopp: { left: knopf.left - ecke.x - 8, top: knopf.top - ecke.y - 8 } };
  }

  // Ganz im Bild und nicht unter dem Stopp-Knopf?
  #frei(r, lage) {
    const p = this.#inPunkten(r, lage);
    const { breit, hoch, stopp } = this.#sicht();
    return p.left >= 0 && p.top >= 0 && p.right <= breit && p.bottom <= hoch && !(p.right > stopp.left && p.bottom > stopp.top);
  }

  // Wo die sichtbare Fläche auf dem Bildschirm anfängt.
  #ecke() {
    const { left, top } = this.flaeche.getInjectionDiv().getBoundingClientRect();
    const { absoluteLeft, absoluteTop } = this.flaeche.getMetrics();
    return { x: left + absoluteLeft, y: top + absoluteTop };
  }

  #lage() { return { mass: this.flaeche.scale, x: this.flaeche.scrollX, y: this.flaeche.scrollY }; }

  #setze({ mass, x, y }) {
    if (Math.abs(mass - this.flaeche.scale) > 0.0005) this.flaeche.setScale(mass);
    this.flaeche.scroll(x, y);
  }

  #halt() { cancelAnimationFrame(this.uhr); this.uhr = 0; }

  #gleite(ziel, sofort = matchMedia('(prefers-reduced-motion: reduce)').matches) {
    this.#halt();
    if (sofort) { this.#setze(ziel); return; }
    const von = this.#lage();
    const beginn = performance.now();
    const bild = (jetzt) => {
      const t = Math.min(1, Math.max(0, jetzt - beginn) / 260);
      const f = 1 - (1 - t) ** 3;
      const teil = (n) => von[n] + (ziel[n] - von[n]) * f;
      this.#setze(t < 1 ? { mass: teil('mass'), x: teil('x'), y: teil('y') } : ziel);
      this.uhr = t < 1 ? requestAnimationFrame(bild) : 0;
      if (!this.uhr) this.folge(this.dran);
    };
    this.uhr = requestAnimationFrame(bild);
  }

  // Blockly kann mit zwei Fingern nur zoomen, nicht schieben, und gesperrt gar
  // nichts. Darum hier beides: Der Punkt zwischen den Fingern bleibt unter ihnen.
  #finger(element) {
    const finger = new Map();
    let griff = null;
    const mitte = () => {
      const [a, b] = [...finger.values()];
      const ecke = this.#ecke();
      return { x: (a.x + b.x) / 2 - ecke.x, y: (a.y + b.y) / 2 - ecke.y, weit: Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)) };
    };
    const greife = () => {
      const m = mitte(), { mass, x, y } = this.#lage();
      griff = { weit: m.weit, mass, x: (m.x - x) / mass, y: (m.y - y) / mass };
    };
    const schlucke = (e) => { e.stopPropagation(); e.preventDefault(); };

    addEventListener('pointerdown', (e) => {
      if (e.isPrimary) { finger.clear(); griff = null; }
      if (!element.contains(e.target)) return;
      this.#halt();
      if (e.pointerType !== 'touch') return;
      // Wer gerade einen Block zieht, soll ihn nicht durch eine zweite Berührung verlieren.
      if (finger.size && !griff && element.querySelector('.blocklyDraggable.blocklyDragging')) return;
      if (finger.size < 2) finger.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (finger.size < 2 && !griff) return;
      schlucke(e);
      if (griff && finger.size < 2) return;
      this.flaeche.cancelCurrentGesture();
      Blockly.hideChaff();
      this.vonHand = true;
      greife();
    }, true);

    addEventListener('pointermove', (e) => {
      const f = finger.get(e.pointerId);
      if (f) { f.x = e.clientX; f.y = e.clientY; }
      if (!griff) return;
      schlucke(e);
      if (!f || finger.size < 2) return;
      const m = mitte();
      const { minScale, maxScale } = this.flaeche.options.zoomOptions;
      const mass = Math.min(maxScale, Math.max(minScale, griff.mass * m.weit / griff.weit));
      this.#setze({ mass, x: m.x - griff.x * mass, y: m.y - griff.y * mass });
    }, true);

    for (const art of ['pointerup', 'pointercancel']) addEventListener(art, (e) => {
      finger.delete(e.pointerId);
      if (!griff) return;
      schlucke(e);
      if (!finger.size) griff = null;
    }, true);
  }
}
