// Ein Bild mit einem kleinen Wort darunter, für Kinder, die noch nicht viel lesen.

import { BILDER } from './bilder.js';

const { Blockly } = globalThis;

const HOCH = 74, BILD = 44; // Maße im Block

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
