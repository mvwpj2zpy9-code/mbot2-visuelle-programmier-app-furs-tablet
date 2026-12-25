// Die Blöcke, die Kinder sehen. Neuer Block? Hier beschreiben, unten in KASTEN
// eintragen, in programm.js sagen, was er tut.

const { Blockly } = globalThis;

const FARBEN = { start: '#008351', fahren: '#005b8c', warten: '#6b4c9a', schleifen: '#b8420f' };

// Ein Zahlenfeld mit großen Tasten statt der iPad-Tastatur, die den halben
// Bildschirm verdecken würde.
class Zahlenfeld extends Blockly.FieldNumber {
  constructor(wert, { min, max, schritt = 1, schnell = [] }) {
    super(wert, min, max, schritt);
    this.komma = schritt < 1;
    this.schnell = schnell;
  }

  getText_() { return String(this.getValue()).replace('.', ','); }

  showEditor_() {
    const feld = this;
    let eingabe = '';
    const kasten = document.createElement('div');
    kasten.className = 'tasten';
    const anzeige = document.createElement('output');
    anzeige.textContent = this.getText_();
    kasten.append(anzeige);

    const zeige = () => {
      const n = Number(eingabe.replace(',', '.'));
      if (eingabe && n >= feld.min_) feld.setValue(n);
      anzeige.textContent = eingabe || feld.getText_();
    };
    const taste = (beschriftung, tue, klasse = '') => {
      const knopf = document.createElement('button');
      knopf.type = 'button';
      knopf.textContent = beschriftung;
      knopf.className = klasse;
      knopf.addEventListener('click', tue);
      kasten.append(knopf);
      return knopf;
    };
    for (const n of this.schnell) {
      taste(String(n).replace('.', ','), () => { feld.setValue(n); Blockly.DropDownDiv.hide(); }, 'schnell');
    }
    const maxStellen = String(this.max_).length + (this.komma ? 2 : 0);
    const tippe = (z) => () => {
      if (z === ',' && eingabe.includes(',')) return;
      if (/,\d$/.test(eingabe)) return; // eine Nachkommastelle reicht
      const neu = (eingabe === '0' && z !== ',' ? '' : eingabe) + (z === ',' && !eingabe ? '0,' : z);
      if (neu.length > maxStellen) return;
      eingabe = Number(neu.replace(',', '.')) > feld.max_ ? String(feld.max_) : neu;
      zeige();
    };
    for (const z of ['1', '2', '3', '4', '5', '6', '7', '8', '9']) taste(z, tippe(z));
    if (this.komma) taste(',', tippe(','));
    else taste('⌫', () => { eingabe = eingabe.slice(0, -1); zeige(); }).setAttribute('aria-label', 'Letzte Ziffer löschen');
    taste('0', tippe('0'));
    taste('OK', () => Blockly.DropDownDiv.hide(), 'ok');

    const inhalt = Blockly.DropDownDiv.getContentDiv();
    inhalt.replaceChildren(kasten);
    Blockly.DropDownDiv.setColour('#ffffff', '#23282d');
    Blockly.DropDownDiv.showPositionedByField(this, () => {});
  }
}

const auswahl = (...paare) => new Blockly.FieldDropdown(paare);

function block(name, farbe, baue, { hut = false, ende = false } = {}) {
  Blockly.Blocks[name] = {
    init() {
      baue(this);
      this.setColour(farbe);
      if (!hut) this.setPreviousStatement(true);
      if (!ende) this.setNextStatement(true);
      if (hut) this.hat = 'cap';
    },
  };
}

block('start', FARBEN.start, (b) => {
  b.appendDummyInput().appendField('wenn Start gedrückt');
  b.setDeletable(false);
}, { hut: true });

block('fahre', FARBEN.fahren, (b) => b.appendDummyInput()
  .appendField('fahre')
  .appendField(auswahl(['vorwärts', 'vor'], ['rückwärts', 'zurueck']), 'WOHIN')
  .appendField(new Zahlenfeld(20, { min: 1, max: 100, schnell: [10, 20, 50] }), 'CM')
  .appendField('cm'));

block('drehe', FARBEN.fahren, (b) => b.appendDummyInput()
  .appendField('drehe nach')
  .appendField(auswahl(['rechts', 'rechts'], ['links', 'links']), 'WOHIN')
  .appendField(new Zahlenfeld(90, { min: 1, max: 360, schnell: [45, 90, 180] }), 'GRAD')
  .appendField('Grad'));

block('tempo', FARBEN.fahren, (b) => b.appendDummyInput()
  .appendField('Tempo')
  .appendField(auswahl(['langsam', 'langsam'], ['normal', 'normal'], ['schnell', 'schnell']), 'TEMPO'));

block('warte', FARBEN.warten, (b) => b.appendDummyInput()
  .appendField('warte')
  .appendField(new Zahlenfeld(1, { min: 0.1, max: 60, schritt: 0.1, schnell: [0.5, 1.5, 2.5] }), 'SEKUNDEN')
  .appendField('Sekunden'));

block('wiederhole', FARBEN.schleifen, (b) => {
  b.appendDummyInput()
    .appendField('wiederhole')
    .appendField(new Zahlenfeld(4, { min: 1, max: 99 }), 'MAL')
    .appendField('mal');
  b.appendStatementInput('DRIN');
});

block('immer', FARBEN.schleifen, (b) => {
  b.appendDummyInput().appendField('wiederhole für immer');
  b.appendStatementInput('DRIN');
}, { ende: true });

const KASTEN = {
  kind: 'flyoutToolbox',
  contents: [
    { kind: 'block', type: 'fahre' },
    { kind: 'block', type: 'drehe' },
    { kind: 'block', type: 'wiederhole' },
    { kind: 'block', type: 'immer' },
    { kind: 'block', type: 'tempo' },
    { kind: 'block', type: 'warte' },
  ],
};

const START = { type: 'start', id: 'start', x: 40, y: 48, deletable: false };
const stand = (naechster) => ({
  blocks: { languageVersion: 0, blocks: [{ ...START, ...(naechster && { next: { block: naechster } }) }] },
});

export const LEER = stand();

export const BEISPIEL = stand({
  type: 'wiederhole',
  fields: { MAL: 4 },
  inputs: {
    DRIN: {
      block: {
        type: 'fahre',
        fields: { WOHIN: 'vor', CM: 30 },
        next: { block: { type: 'drehe', fields: { WOHIN: 'rechts', GRAD: 90 } } },
      },
    },
  },
});

export function richteEin(element) {
  Blockly.Scrollbar.scrollbarThickness = 9;
  const flaeche = Blockly.inject(element, {
    toolbox: KASTEN,
    renderer: 'zelos',
    media: 'vendor/blockly/media/',
    sounds: false,
    trashcan: true,
    move: { scrollbars: true, drag: true, wheel: true },
    zoom: { controls: true, pinch: true, startScale: innerWidth < 600 ? 0.55 : 0.85, minScale: 0.5, maxScale: 1.6 },
    theme: Blockly.Theme.defineTheme('fahrschule', {
      base: Blockly.Themes.Zelos,
      fontStyle: { family: 'Barlow, sans-serif', weight: '700', size: 13 },
      componentStyles: {
        workspaceBackgroundColour: '#ffffff',
        flyoutBackgroundColour: '#dfe5e8',
        flyoutOpacity: 1,
        scrollbarColour: '#9aa5ab',
      },
    }),
  });
  // Blöcke, die nicht am Start hängen, werden blass: Sie laufen nicht mit.
  flaeche.addChangeListener(Blockly.Events.disableOrphans);
  return flaeche;
}

export function lade(flaeche, neuerStand) {
  Blockly.serialization.workspaces.load(neuerStand, flaeche, { recordUndo: false });
  flaeche.clearUndo();
  flaeche.scrollCenter();
  // Start oben links zeigen, nicht irgendwo in der Mitte.
  const start = flaeche.getBlocksByType('start')[0];
  if (start) {
    const { x, y } = start.getRelativeToSurfaceXY();
    const m = flaeche.getMetrics();
    flaeche.scroll(-x * flaeche.scale + 36, -y * flaeche.scale + Math.min(60, m.viewHeight / 6));
  }
}

// Zeigt, welcher Block gerade läuft. Ohne id: keiner.
export function hebeHervor(flaeche, id = null) {
  for (const b of flaeche.getAllBlocks()) b.getSvgRoot().classList.toggle('laeuft', b.id === id);
}

export const speichere = (flaeche) => Blockly.serialization.workspaces.save(flaeche);
