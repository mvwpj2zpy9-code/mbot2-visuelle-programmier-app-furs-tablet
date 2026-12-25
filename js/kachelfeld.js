// Ein Feld, in dem man aus Bildern auswählt statt aus Wörtern: Farben, Töne, Zeichen,
// Ziele und Augen. Ein Tipp klappt Kacheln auf, jede mit einem kleinen Wort darunter.

import { BILDER, FLAECHEN } from './bilder.js';

const { Blockly } = globalThis;

const GROSS = 66, FLACH = 48, PFEIL = 18; // Maße im Block

const VIERTEL = ['M12 3v9H3V6a3 3 0 0 1 3-3z', 'M12 3h6a3 3 0 0 1 3 3v6h-9z', 'M3 12h9v9H6a3 3 0 0 1-3-3z', 'M12 12h9v6a3 3 0 0 1-3 3h-6z'];

// auswahl: { wert: { wort, bild?, mal?, farbe?, papier?, strich? } }. Ohne bild heißt das Bild wie der wert.
// papier: eine Farbe oder vier, dann ist das Blatt geviertelt
export const zeichnung = (wert, { bild = wert, mal = 1, farbe, papier, strich }) => {
  if (Array.isArray(papier)) return `${VIERTEL.map((d, i) => `<path d="${d}" fill="${papier[i]}" stroke="none"/>`).join('')}<rect class="punkt" x="3" y="3" width="18" height="18" rx="3" fill="none"/>`;
  if (papier) return `<rect class="punkt" x="3" y="3" width="18" height="18" rx="3" fill="${papier}"/>${strich ? `<path d="M3 9.5h18v5H3z" fill="${strich}"/>` : ''}`;
  if (farbe !== undefined) return `<circle class="${farbe ? 'punkt' : 'punkt leer'}" cx="12" cy="12" r="9" fill="${farbe ?? 'none'}"/>${farbe ? '' : '<path class="bild" d="M6 18 18 6"/>'}`;
  const einmal = `<path class="bild${FLAECHEN.has(bild) ? ' voll' : ''}" d="${BILDER[bild]}"/>`;
  return mal === 1 ? einmal : `<g transform="translate(-1.5 5) scale(.66)">${einmal}</g><g transform="translate(9.5 5) scale(.66)">${einmal}</g>`;
};

export class Kachelfeld extends Blockly.Field {
  // flach: nur das Bild, so hoch wie die Felder der Wörterblöcke
  constructor(auswahl, { flach = false } = {}) {
    super(Blockly.Field.SKIP_SETUP);
    this.SERIALIZABLE = true;
    this.auswahl = auswahl;
    this.flach = flach;
    this.setValue(Object.keys(auswahl)[0]);
  }

  doClassValidation_(neu) { return Object.hasOwn(this.auswahl, neu) ? neu : null; }

  initView() {
    this.createBorderRect_();
    this.bild_ = Blockly.utils.dom.createSvgElement('g', { class: 'kachelbild' }, this.fieldGroup_);
  }

  getText_() { return this.auswahl[this.getValue()]?.wort ?? ''; }

  render_() {
    const wert = this.getValue(), kachel = this.auswahl[wert];
    const bild = this.flach ? 30 : 38, breit = this.flach ? FLACH - 4 : Math.max(GROSS, kachel.wort.length * 9 + 12);
    const hoch = this.flach ? FLACH : GROSS;
    this.bild_.innerHTML = `<g transform="translate(${(breit - bild) / 2 + 2} ${this.flach ? (hoch - bild) / 2 : 5}) scale(${bild / 24})">${zeichnung(wert, kachel)}</g>
      ${this.flach ? '' : `<text class="blocklyText wort" x="${breit / 2 + 2}" y="${hoch - 7}">${kachel.wort}</text>`}
      <path class="klappt" transform="translate(${breit - 3} ${hoch / 2 - 8}) scale(.68)" d="m6 9 6 6 6-6"/>`;
    this.size_ = new Blockly.utils.Size(breit + PFEIL, hoch);
    this.positionBorderRect_();
  }

  updateSize_() { /* render_ kennt die Größe schon */ }

  showEditor_() {
    const kasten = document.createElement('div');
    kasten.className = 'kacheln';
    kasten.style.setProperty('--spalten', Math.min(4, Object.keys(this.auswahl).length));
    kasten.append(...Object.entries(this.auswahl).map(([wert, kachel]) => {
      const knopf = document.createElement('button');
      knopf.type = 'button';
      knopf.dataset.wert = wert;
      knopf.setAttribute('aria-pressed', String(wert === this.getValue()));
      knopf.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${zeichnung(wert, kachel)}</svg>`;
      knopf.append(kachel.wort);
      knopf.addEventListener('click', () => {
        this.setValue(wert);
        Blockly.DropDownDiv.hideIfOwner(this);
      });
      return knopf;
    }));
    Blockly.DropDownDiv.getContentDiv().replaceChildren(kasten);
    Blockly.DropDownDiv.setColour('#ffffff', '#ffffff');
    Blockly.DropDownDiv.showPositionedByField(this);
  }
}
