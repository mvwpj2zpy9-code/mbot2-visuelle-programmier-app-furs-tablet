// Ein Bild mit einem kleinen Wort darunter, für Kinder, die noch nicht viel lesen.

const { Blockly } = globalThis;

const HOCH = 74, BILD = 44; // Maße im Block

// Gezeichnet auf 24 × 24. Beim Drehen ist der Roboter mit im Bild: Er bleibt auf
// der Stelle und fährt nicht schon los.
const ROBOTER = 'M9.5 13h5v7h-5z';
export const BILDER = {
  start: 'M6 21V4M6 5h12l-3 4 3 4H6',
  vor: 'M12 20V4M5 11l7-7 7 7',
  zurueck: 'M12 4v16M5 13l7 7 7-7',
  links: `${ROBOTER}M20 13a8 8 0 0 0-15.5-2.5M3 5l1.3 6 5.7-2`,
  rechts: `${ROBOTER}M4 13a8 8 0 0 1 15.5-2.5M21 5l-1.3 6-5.7-2`,
  wiederhole: 'M4.5 11A7.7 7.7 0 0 1 18 7l2 2M20 3.5V9h-5.5M19.5 13A7.7 7.7 0 0 1 6 17l-2-2M4 20.5V15h5.5',
};

export class Bildfeld extends Blockly.Field {
  constructor(bild, wort) {
    super(Blockly.Field.SKIP_SETUP);
    this.bild = bild;
    this.wort = wort;
    this.breit = wort.length > 7 ? 80 : 62;
    this.EDITABLE = false;
  }

  initView() {
    const { createSvgElement } = Blockly.utils.dom;
    createSvgElement('path', {
      d: BILDER[this.bild], class: 'bild', transform: `translate(${(this.breit - BILD) / 2} 2) scale(${BILD / 24})`,
    }, this.fieldGroup_);
    createSvgElement('text', { class: 'blocklyText wort', x: this.breit / 2, y: HOCH - 8 }, this.fieldGroup_).textContent = this.wort;
  }

  getText_() { return this.wort; }
  render_() { this.updateSize_(); }
  updateSize_() { this.size_ = new Blockly.utils.Size(this.breit, HOCH); }
}
