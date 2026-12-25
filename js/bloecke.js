// Die Blöcke, die Kinder sehen. Neuer Block? Hier beschreiben, unten in KASTEN
// eintragen, in programm.js sagen, was er tut.

import { Ansicht, kopfzeile } from './ansicht.js';

const { Blockly } = globalThis;

const FARBEN = { start: '#008351', fahren: '#005b8c', warten: '#6b4c9a', schleifen: '#b8420f' };

// Alles, was man antippt, ist bei normaler Größe mindestens 44 Punkte groß.
const MASSSTAB = innerWidth < 600 ? 0.6 : 0.92;
const FELD = 48; // 48 × 0,92 = 44

class Masse extends Blockly.zelos.ConstantProvider {
  constructor() {
    super();
    this.FIELD_BORDER_RECT_X_PADDING = 12;
    this.FIELD_DROPDOWN_SVG_ARROW_PADDING = 10;
  }

  setFontConstants_(theme) {
    super.setFontConstants_(theme);
    this.FIELD_BORDER_RECT_HEIGHT = FELD;
    this.FIELD_DROPDOWN_BORDER_RECT_HEIGHT = FELD;
  }
}

Blockly.blockRendering.register('fahrschule', class extends Blockly.zelos.Renderer {
  makeConstants_() { return new Masse(); }
});

// Ein Zahlenfeld mit großen Tasten statt der iPad-Tastatur, die den halben
// Bildschirm verdecken würde.
class Zahlenfeld extends Blockly.FieldNumber {
  constructor(wert, { min, max, schritt = 1, schnell = [] }) {
    super(wert, min, max, schritt);
    this.komma = schritt < 1;
    this.schnell = schnell;
  }

  getText_() { return String(this.getValue()).replace('.', ','); }

  // Auch eine einzelne Ziffer bekommt ein Feld, das man gut trifft.
  updateSize_(rand) {
    super.updateSize_(rand);
    if (this.size_.width >= FELD) return;
    const text = this.textElement_.getComputedTextLength();
    this.size_ = new Blockly.utils.Size(FELD, this.size_.height);
    this.textElement_.setAttribute('x', String((FELD - text) / 2));
    this.positionBorderRect_();
  }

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
  b.appendDummyInput().appendField('beim Start');
  b.setDeletable(false);
}, { hut: true });

block('fahre', FARBEN.fahren, (b) => b.appendDummyInput()
  .appendField('fahre')
  .appendField(auswahl(['vorwärts', 'vor'], ['rückwärts', 'zurueck']), 'WOHIN')
  .appendField(new Zahlenfeld(20, { min: 1, max: 100, schnell: [10, 20, 50] }), 'CM')
  .appendField('cm'));

block('drehe', FARBEN.fahren, (b) => b.appendDummyInput()
  .appendField('drehe')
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

// Die Blockauswahl links bleibt gleich groß, egal wie weit man gezoomt hat.
// Beim Fahren ist sie weg, und die Blöcke bekommen ihren Platz.
class Auswahl extends Blockly.VerticalFlyout {
  zeige(offen) { this.offen = offen; this.setVisible(offen); }
  getWidth() { return this.offen === false ? 0 : super.getWidth(); }
  getFlyoutScale() { return MASSSTAB; }
}

export function richteEin(element) {
  Blockly.Scrollbar.scrollbarThickness = 9;
  const flaeche = Blockly.inject(element, {
    toolbox: KASTEN,
    renderer: 'fahrschule',
    media: 'vendor/blockly/media/',
    sounds: false,
    trashcan: true,
    move: { scrollbars: true, drag: true, wheel: true },
    // Zwei Finger übernimmt die Ansicht.
    zoom: { controls: false, pinch: false, startScale: MASSSTAB, minScale: 0.45, maxScale: 1.6 },
    plugins: { flyoutsVerticalToolbox: Auswahl },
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
  // Papierkorb und Scrollbalken zeigen sich nur, wenn man sie braucht.
  let ruhe = 0;
  flaeche.addChangeListener((e) => {
    if (e.type === Blockly.Events.BLOCK_DRAG) element.classList.toggle('zieht', e.isStart);
    if (e.type !== Blockly.Events.VIEWPORT_CHANGE) return;
    element.classList.add('rollt');
    clearTimeout(ruhe);
    ruhe = setTimeout(() => element.classList.remove('rollt'), 900);
  });
  flaeche.ansicht = new Ansicht(flaeche, element, { normal: MASSSTAB, klein: MASSSTAB * 0.65 });
  return flaeche;
}

export function lade(flaeche, neuerStand) {
  Blockly.serialization.workspaces.load(neuerStand, flaeche, { recordUndo: false });
  flaeche.clearUndo();
  flaeche.ansicht.zeigeStart(true);
}

// Zeigt, welcher Block gerade läuft, und holt ihn ins Bild. Ohne id: keiner.
export function hebeHervor(flaeche, id = null) {
  for (const b of flaeche.getAllBlocks()) b.getSvgRoot().classList.toggle('laeuft', b.id === id);
  flaeche.ansicht.folge(id && flaeche.getBlockById(id));
}

// Hängt an jede laufende Schleife ein Schild mit ihrer Runde, rechts neben
// ihre erste Zeile: Dort liegt nie ein anderer Block. Leere Liste: keins.
export function zeigeRunden(flaeche, runden = []) {
  const svg = (name, werte, eltern) => Blockly.utils.dom.createSvgElement(name, werte, eltern);
  const alt = new Map();
  for (const schild of flaeche.getParentSvg().querySelectorAll('.runde')) {
    alt.set(schild.dataset.block, schild.textContent);
    schild.remove();
  }
  const schmal = flaeche.getInjectionDiv().clientWidth < 450;
  for (const { id, runde, von } of runden) {
    const block = flaeche.getBlockById(id);
    if (!block) continue;
    const { rechts, mitte } = kopfzeile(block);
    const schild = svg('g', { class: 'runde', transform: `translate(${rechts + 10}, ${mitte})` }, block.getSvgRoot());
    schild.dataset.block = id;
    const innen = svg('g', {}, schild);
    const tafel = svg('rect', { y: -21, height: 42, rx: 8 }, innen);
    const text = svg('text', { x: 14, y: 7 }, innen);
    text.textContent = schmal ? `${runde}${von ? `/${von}` : ''}` : `Runde ${runde}${von ? ` von ${von}` : ''}`;
    tafel.setAttribute('width', text.getComputedTextLength() + 28);
    if (alt.get(id) !== text.textContent) innen.classList.add('neu');
  }
}

// Während der Fahrt lässt sich nichts umbauen.
export function sperre(flaeche, zu) {
  if (zu) { flaeche.cancelCurrentGesture(); Blockly.hideChaff(); }
  flaeche.getInjectionDiv().inert = zu;
}

export const speichere = (flaeche) => Blockly.serialization.workspaces.save(flaeche);
