// Welcher Ausschnitt der Blöcke zu sehen ist und wie groß.
// Beim Bauen: groß genug zum Tippen, und die Stelle, an der man baut, ist im Bild.
// Beim Fahren: so klein, dass möglichst das ganze Programm zu sehen ist.
// Zwei Finger verschieben und zoomen jederzeit.

const { Blockly } = globalThis;

const RAND = 28;
const SCHILD = 190; // Platz für „Runde 10 von 12“ neben einer Schleife

// Die erste Zeile eines Blocks: wo sie rechts endet und wo ihre Mitte liegt.
export function kopfzeile(block) {
  const zeile = block.inputList[0].fieldRow;
  const ort = (feld) => Blockly.utils.svgMath.getRelativeXY(feld.getSvgRoot());
  const [erstes, letztes] = [zeile[0], zeile.at(-1)];
  return { rechts: ort(letztes).x + letztes.getSize().width + 16, mitte: ort(erstes).y + erstes.getSize().height / 2 };
}

export class Ansicht {
  // element: enthält die Fläche und bekommt die Finger auch, wenn sie gesperrt ist
  constructor(flaeche, element, { normal, klein }) {
    Object.assign(this, { flaeche, normal, klein, uhr: 0, vorher: null, dran: null, vonHand: false });
    this.#finger(element);
    flaeche.addChangeListener((e) => {
      if (e.type === Blockly.Events.BLOCK_DRAG && !e.isStart) this.#folgeDemBauen(flaeche.getBlockById(e.blockId));
    });
  }

  // Die Fläche ist breiter oder schmaler geworden: neu vermessen, Ausschnitt behalten.
  fensterNeu() {
    const lage = this.#lage();
    Blockly.svgResize(this.flaeche);
    this.#setze(lage);
  }

  zeigeStart(sofort = false) {
    const { x, y } = this.flaeche.getBlocksByType('start')[0].getRelativeToSurfaceXY();
    this.#gleite({ mass: this.normal, x: 36 - x * this.normal, y: 60 - y * this.normal }, sofort);
  }

  // Zu Beginn der Fahrt: das ganze Programm ins Bild holen.
  uebersicht() {
    this.vorher = this.#lage();
    this.vonHand = false;
    this.dran = null;
    const start = this.flaeche.getBlocksByType('start')[0];
    const { left, top, right, bottom } = start.getBoundingRectangle();
    const breit = Math.max(right, ...start.getDescendants(false).filter((b) => b.getInput('DRIN'))
      .map((b) => b.getRelativeToSurfaceXY().x + kopfzeile(b).rechts + SCHILD)) - left;
    const { viewWidth, viewHeight } = this.flaeche.getMetrics();
    const passt = Math.min((viewWidth - 2 * RAND) / breit, (viewHeight - 2 * RAND) / (bottom - top));
    const mass = Math.min(this.vorher.mass, Math.max(this.klein, passt));
    const { x, y } = this.vorher;
    const sichtbar = mass === this.vorher.mass && left * mass + x >= 0 && top * mass + y >= 0
      && (left + breit) * mass + x <= viewWidth && bottom * mass + y <= viewHeight;
    if (!sichtbar) this.#gleite({ mass, x: RAND - left * mass, y: RAND - top * mass });
  }

  // Nach der Fahrt: wieder da, wo man gebaut hat.
  zurueck() {
    if (this.vorher) this.#gleite(this.vorher);
    this.vorher = this.dran = null;
  }

  // Passt nicht alles ins Bild, wandert der Ausschnitt mit dem laufenden Block.
  // Wer selbst verschoben hat, behält seinen Ausschnitt.
  folge(block) {
    this.dran = block;
    if (block && !this.uhr && !this.vonHand) this.flaeche.scrollBoundsIntoView(block.getBoundingRectangleWithoutChildren(), 40);
  }

  // Unter dem abgelegten Block soll noch Platz für den nächsten zu sehen sein.
  #folgeDemBauen(block) {
    if (!block) return;
    const { mass, x, y } = this.#lage();
    const { viewWidth, viewHeight } = this.flaeche.getMetrics();
    const r = block.getBoundingRectangleWithoutChildren();
    const schiebe = (von, bis, sicht) => {
      if (bis - von > sicht) return 0;
      if (von < 0) return -von;
      return bis > sicht ? sicht - bis : 0;
    };
    const dx = schiebe(r.left * mass + x - 12, r.right * mass + x + 12, viewWidth);
    const dy = schiebe(r.top * mass + y - 12, r.bottom * mass + y + 80, viewHeight);
    if (dx || dy) this.#gleite({ mass, x: x + dx, y: y + dy });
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
      const { left, top } = this.flaeche.getInjectionDiv().getBoundingClientRect();
      const { absoluteLeft, absoluteTop } = this.flaeche.getMetrics();
      return { x: (a.x + b.x) / 2 - left - absoluteLeft, y: (a.y + b.y) / 2 - top - absoluteTop, weit: Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)) };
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
