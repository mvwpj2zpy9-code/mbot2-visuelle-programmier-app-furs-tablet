// Ein Zahlenfeld, an dem man dreht wie am Datum im Kalender. Große Zahlen haben
// zwei Räder, Zehner und Einer: So ist jede Zahl mit kurzem Wischen erreichbar.

const { Blockly } = globalThis;

const ZEILE = 46; // Höhe einer Zahl, auch in stil.css
const rad = (von, bis, mal = 1) => ({ mal, zahlen: Array.from({ length: bis - von + 1 }, (_, i) => von + i) });

function raeder({ max, komma, zehner }) {
  if (komma) return [rad(0, max), rad(0, 9, 0.1)];
  return zehner ? [rad(0, Math.floor(max / 10), 10), rad(0, 9)] : [rad(1, max)];
}

export class Zahlenfeld extends Blockly.FieldNumber {
  // breite: so breit ist das Feld mindestens, damit man auch eine Ziffer trifft
  constructor(wert, { min, max, komma = false, zehner = false, breite }) {
    super(wert, min, max, komma ? 0.1 : 1);
    this.raeder = raeder({ max, komma, zehner });
    this.komma = komma;
    this.breite = breite;
  }

  getText_() { return String(this.getValue()).replace('.', ','); }

  updateSize_(rand) {
    super.updateSize_(rand);
    if (this.size_.width >= this.breite) return;
    const text = this.textElement_.getComputedTextLength();
    this.size_ = new Blockly.utils.Size(this.breite, this.size_.height);
    this.textElement_.setAttribute('x', String((this.breite - text) / 2));
    this.positionBorderRect_();
  }

  // Auf welcher Zeile steht jedes Rad bei diesem Wert?
  #stellung(wert) {
    let rest = Math.round(wert * 10);
    return this.raeder.map(({ mal, zahlen }) => {
      const zahl = Math.min(zahlen.at(-1), Math.floor(rest / (mal * 10) + 1e-9));
      rest -= Math.round(zahl * mal * 10);
      return zahlen.indexOf(zahl);
    });
  }

  showEditor_() {
    const gruppe = Blockly.utils.idGenerator.genUid(); // einmal drehen = einmal Rückgängig
    let stellung = this.#stellung(this.getValue());
    let offen = true, haelt = false, uhr = 0;
    const kasten = document.createElement('div');
    kasten.className = 'raeder';

    const uebernimm = () => {
      const summe = this.raeder.reduce((s, { mal, zahlen }, i) => s + zahlen[stellung[i]] * mal, 0);
      const wert = Math.min(this.max_, Math.max(this.min_, Math.round(summe * 10) / 10));
      const vorher = Blockly.Events.getGroup();
      Blockly.Events.setGroup(gruppe);
      this.setValue(wert);
      Blockly.Events.setGroup(vorher);
    };
    const drehe = (i, zeile, behavior = 'smooth') => spalten[i].scrollTo({ top: zeile * ZEILE, behavior });
    const zeige = (i) => [...spalten[i].children].forEach((z, k) => z.classList.toggle('mitte', k === stellung[i]));
    // Steht alles still, gilt die Zahl. War sie zu groß oder zu klein, dreht das Rad zurück.
    const ruht = () => {
      if (!offen || haelt) return;
      uebernimm();
      this.#stellung(this.getValue()).forEach((zeile, i) => { if (zeile !== stellung[i]) drehe(i, zeile); });
    };
    const warte = () => { clearTimeout(uhr); uhr = setTimeout(ruht, 110); };

    const spalten = this.raeder.map(({ zahlen }, i) => {
      const spalte = document.createElement('div');
      spalte.className = 'rad';
      spalte.append(...zahlen.map((zahl, k) => {
        const zeile = document.createElement('div');
        zeile.textContent = zahl;
        zeile.addEventListener('click', () => drehe(i, k));
        return zeile;
      }));
      spalte.addEventListener('scroll', () => {
        if (!offen) return;
        const zeile = Math.min(zahlen.length - 1, Math.max(0, Math.round(spalte.scrollTop / ZEILE)));
        if (zeile !== stellung[i]) { stellung[i] = zeile; zeige(i); }
        warte();
      });
      return spalte;
    });
    kasten.addEventListener('touchstart', () => { haelt = true; }, { passive: true });
    for (const art of ['touchend', 'touchcancel']) kasten.addEventListener(art, (e) => { haelt = e.touches.length > 0; warte(); });

    spalten.forEach((spalte, i) => {
      if (i && this.komma) kasten.append(Object.assign(document.createElement('span'), { textContent: ',' }));
      kasten.append(spalte);
    });
    Blockly.DropDownDiv.getContentDiv().replaceChildren(kasten);
    Blockly.DropDownDiv.setColour('#ffffff', '#23282d');
    Blockly.DropDownDiv.showPositionedByField(this, () => { // Wer mitten im Drehen zumacht, bekommt die Zahl in der Mitte.
      offen = false;
      clearTimeout(uhr);
      uebernimm();
    });
    spalten.forEach((_, i) => { drehe(i, stellung[i], 'instant'); zeige(i); });
  }
}
