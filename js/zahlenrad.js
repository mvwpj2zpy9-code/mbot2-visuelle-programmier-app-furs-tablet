// Ein Zahlenfeld, an dem man dreht wie am Datum im Kalender: ein Rad für die
// ganze Zahl. Kleine Zahlen stehen einzeln darauf, große in Sprüngen. So ist
// jede mit ein, zwei Wischern da, und 37 cm sind eben 35 und dann noch 2.

const { Blockly } = globalThis;

const ZEILE = 46; // Höhe einer Zahl, auch in stil.css

// stufen([1, 10, 1], [15, 100, 5]) = 1, 2 … 10, 15, 20 … 100
export const stufen = (...teile) => teile.flatMap(([von, bis, schritt]) =>
  Array.from({ length: Math.round((bis - von) / schritt) + 1 }, (_, i) => von + i * schritt));

const alsText = (zahl) => String(zahl).replace('.', ',');

export class Zahlenfeld extends Blockly.FieldNumber {
  // zahlen: was auf dem Rad steht. breite: so breit ist das Feld mindestens,
  // damit man auch eine Ziffer trifft
  constructor(wert, { zahlen, breite }) {
    const genau = zahlen.every(Number.isInteger) ? 1 : 0.1;
    super(wert, genau, zahlen.at(-1), genau);
    this.zahlen = zahlen;
    this.breite = breite;
  }

  getText_() { return alsText(this.getValue()); }

  updateSize_(rand) {
    super.updateSize_(rand);
    if (this.size_.width >= this.breite) return;
    const text = this.textElement_.getComputedTextLength();
    this.size_ = new Blockly.utils.Size(this.breite, this.size_.height);
    this.textElement_.setAttribute('x', String((this.breite - text) / 2));
    this.positionBorderRect_();
  }

  showEditor_() {
    const gruppe = Blockly.utils.idGenerator.genUid(); // einmal drehen = einmal Rückgängig
    // Eine krumme Zahl aus einem älteren Programm bekommt ihren Platz auf dem Rad.
    const zahlen = [...new Set([...this.zahlen, this.getValue()])].sort((a, b) => a - b);
    let mitte = zahlen.indexOf(this.getValue());
    let offen = true, haelt = false, uhr = 0;

    const uebernimm = () => {
      const vorher = Blockly.Events.getGroup();
      Blockly.Events.setGroup(gruppe);
      this.setValue(zahlen[mitte]);
      Blockly.Events.setGroup(vorher);
    };
    const rad = document.createElement('div');
    rad.className = 'rad';
    const drehe = (i, behavior = 'smooth') => rad.scrollTo({ top: i * ZEILE, behavior });
    const zeige = () => [...rad.children].forEach((zeile, i) => zeile.classList.toggle('mitte', i === mitte));
    rad.append(...zahlen.map((zahl, i) => {
      const zeile = document.createElement('div');
      zeile.textContent = alsText(zahl);
      zeile.addEventListener('click', () => drehe(i));
      return zeile;
    }));
    // Steht das Rad still, gilt die Zahl.
    const warte = () => { clearTimeout(uhr); uhr = setTimeout(() => { if (offen && !haelt) uebernimm(); }, 110); };
    rad.addEventListener('scroll', () => {
      if (!offen) return;
      const i = Math.min(zahlen.length - 1, Math.max(0, Math.round(rad.scrollTop / ZEILE)));
      if (i !== mitte) { mitte = i; zeige(); }
      warte();
    });
    rad.addEventListener('touchstart', () => { haelt = true; }, { passive: true });
    for (const art of ['touchend', 'touchcancel']) rad.addEventListener(art, (e) => { haelt = e.touches.length > 0; warte(); });

    const fenster = document.createElement('div');
    fenster.className = 'radfenster';
    fenster.append(rad);
    Blockly.DropDownDiv.getContentDiv().replaceChildren(fenster);
    Blockly.DropDownDiv.setColour('#ffffff', '#ffffff');
    Blockly.DropDownDiv.showPositionedByField(this, () => { // Wer mitten im Drehen zumacht, bekommt die Zahl in der Mitte.
      offen = false;
      clearTimeout(uhr);
      uebernimm();
    });
    drehe(mitte, 'instant');
    zeige();
  }
}
