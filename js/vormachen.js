// Ist ein Programm noch leer, macht eine Hand vor, wie es geht: einen Block von links an den
// Start ziehen. So kommt auch zurecht, wer die Meldung noch nicht lesen kann.

const FINGER = '<path d="M22 14a8 8 0 0 1-8 8h-2.2a8 8 0 0 1-6.6-3.5L2.6 15a2 2 0 0 1 3.2-2.4L8 15V4.5a2 2 0 0 1 4 0V11a2 2 0 0 1 3.4-.8A2 2 0 0 1 19 11a2 2 0 0 1 3 1.7z"/>';
const ERST = 2500, WIEDER = 12000; // ms ohne Berührung

export class Vormachen {
  // darf(): Ist gerade der richtige Moment?
  constructor(flaeche, darf) {
    Object.assign(this, { flaeche, darf, uhr: 0, laeuft: null });
    addEventListener('pointerdown', () => { this.weg(); this.warte(WIEDER); }, true);
  }

  warte(ms = ERST) {
    clearTimeout(this.uhr);
    if (this.#leer()) this.uhr = setTimeout(() => { if (this.darf()) this.zeige(); this.warte(WIEDER); }, ms);
  }

  weg() {
    this.laeuft?.remove();
    this.laeuft = null;
  }

  #leer() { return this.flaeche.getAllBlocks(false).length === 1; }

  zeige() {
    this.weg();
    if (!this.#leer() || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const block = this.flaeche.getFlyout().getWorkspace().getTopBlocks(true)[0];
    const start = this.flaeche.getBlocksByType('start')[0];
    if (!block || !start) return;
    const rahmen = this.flaeche.getInjectionDiv(), ecke = rahmen.getBoundingClientRect();
    const ort = (b) => { const r = b.pathObject.svgPath.getBoundingClientRect(); return { x: r.left - ecke.left, y: r.top - ecke.top, b: r.width, h: r.height }; };
    const von = ort(block), an = ort(start), mass = this.flaeche.getFlyout().getFlyoutScale();
    const hand = document.createElement('div');
    hand.className = 'vormachen';
    hand.innerHTML = `<svg class="geist" width="${von.b + 12}" height="${von.h + 12}"><g transform="translate(2 2) scale(${mass})"></g></svg><svg class="finger" viewBox="0 0 24 24">${FINGER}</svg>`;
    const kopie = block.getSvgRoot().cloneNode(true);
    kopie.removeAttribute('transform');
    for (const e of [kopie, ...kopie.querySelectorAll('[id]')]) e.removeAttribute('id');
    hand.querySelector('g').append(kopie);
    hand.style.setProperty('--griff', `${von.b / 2}px`);
    rahmen.append(hand);
    const da = `translate(${von.x}px, ${von.y}px)`, dort = `translate(${an.x}px, ${an.y + an.h - 6}px)`;
    const zug = { duration: 3400, iterations: 2, easing: 'ease-in-out' };
    hand.animate([
      { transform: da, opacity: 0 },
      { transform: da, opacity: 1, offset: 0.15 },
      { transform: da, opacity: 1, offset: 0.25 },
      { transform: dort, opacity: 1, offset: 0.72 },
      { transform: dort, opacity: 1, offset: 0.88 },
      { transform: dort, opacity: 0 },
    ], zug).finished.then(() => { if (this.laeuft === hand) this.weg(); }, () => {});
    this.laeuft = hand;
  }
}
