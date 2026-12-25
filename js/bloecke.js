// Die Blöcke, die Kinder sehen. Neuer Block? Hier beschreiben, unten in KASTEN
// eintragen, in programm.js sagen, was er tut.

import { Ansicht, kopfzeile } from './ansicht.js';
import { Bildfeld } from './bildfeld.js';
import { blockmenue } from './blockmenue.js';
import { Kachelfeld } from './kachelfeld.js';
import { AUGEN, LICHT, RICHTUNG, SCHALTER, TON, ZEICHEN, ZIEL, OB, ABSTAND, FREI, WAND_NAH } from './programm.js';
import { Zahlenfeld, stufen } from './zahlenrad.js';

const { Blockly } = globalThis;

const FARBEN = { start: '#7ad795', fahren: '#74bfff', zeigen: '#ffa8cf', warten: '#cdaeff', schleifen: '#ffb74d' }; // hell, die Schrift ist dunkel
const TINTE = '#17332d', RUND = 14;

// Alles, was man antippt, ist bei normaler Größe mindestens 44 Punkte groß.
const MASSSTAB = innerWidth < 600 ? 0.6 : 0.92;
const FELD = 48; // 48 × 0,92 = 44

class Masse extends Blockly.zelos.ConstantProvider {
  constructor() {
    super();
    this.CORNER_RADIUS = RUND;
    this.NOTCH_OFFSET_LEFT = RUND + 6;
    this.MEDIUM_PADDING = 11; // Rand links und rechts
    this.FIELD_BORDER_RECT_RADIUS = RUND + 2;
    this.FIELD_BORDER_RECT_X_PADDING = 12;
    this.FIELD_DROPDOWN_SVG_ARROW_PADDING = 10;
  }

  setFontConstants_(theme) {
    super.setFontConstants_(theme);
    this.FIELD_BORDER_RECT_HEIGHT = FELD;
    this.FIELD_DROPDOWN_BORDER_RECT_HEIGHT = FELD;
  }
}

// Bilder und Zahlen dürfen auch unter der Kerbe sitzen, die Blöcke sind hoch genug.
class Form extends Blockly.zelos.RenderInfo { adjustXPosition_() {} }

Blockly.blockRendering.register('fahrschule', class extends Blockly.zelos.Renderer {
  makeConstants_() { return new Masse(); }
  makeRenderInfo_(b) { return new Form(this, b); }
});

const zahl = (wert, ...teile) => new Zahlenfeld(wert, { zahlen: stufen(...teile).sort((a, b) => a - b), breite: FELD });
const KLEIN = [1, 10, 1]; // Kleine Zahlen gibt es überall einzeln.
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

let mitBildern = false; // zeigt das offene Programm Bilder statt Wörter?

block('start', FARBEN.start, (b) => {
  b.appendDummyInput().appendField(mitBildern ? new Bildfeld('start', 'Start') : 'beim Start');
  b.setDeletable(false);
}, { hut: true });

block('fahre', FARBEN.fahren, (b) => b.appendDummyInput()
  .appendField('fahre')
  .appendField(auswahl(['vorwärts', 'vor'], ['rückwärts', 'zurueck']), 'WOHIN')
  .appendField(zahl(20, KLEIN, [15, 100, 5]), 'CM')
  .appendField('cm'));

// In Fünfern, dazu die Vielfachen von 36: Fünfeck (72) und Stern (144) brauchen sie.
block('drehe', FARBEN.fahren, (b) => b.appendDummyInput()
  .appendField('drehe')
  .appendField(auswahl(['rechts', 'rechts'], ['links', 'links']), 'WOHIN')
  .appendField(zahl(90, KLEIN, [15, 360, 5], [36, 324, 36]), 'GRAD')
  .appendField('Grad'));

// Eine Auswahl aus Sätzen und darunter der Abstand: Den gibt es nur zur Wand.
function mitAbstand(b, wort, feld, tabelle, vorAbstand, cm) {
  const wahl = auswahl(...Object.entries(tabelle).map(([wert, { satz }]) => [satz, wert]));
  b.appendDummyInput().appendField(wort).appendField(wahl, feld);
  const abstand = b.appendDummyInput().appendField(vorAbstand).appendField(cm, 'ABSTAND').appendField('cm');
  wahl.setValidator((neu) => { abstand.setVisible(neu === 'wand'); });
}

block('fahre_bis', FARBEN.fahren, (b) => mitAbstand(b, 'fahre bis', 'ZIEL', ZIEL, 'Abstand', zahl(ABSTAND, [10, 60, 5])));

block('drehe_bis', FARBEN.fahren, (b) => {
  b.appendDummyInput().appendField('drehe').appendField(auswahl(['rechts', 'rechts'], ['links', 'links']), 'WOHIN');
  b.appendDummyInput().appendField('bis').appendField(zahl(FREI, [20, 100, 10]), 'FREI').appendField('cm frei sind');
});

block('folge', FARBEN.fahren, (b) => b.appendDummyInput().appendField('folge meiner Hand'));

block('tempo', FARBEN.fahren, (b) => b.appendDummyInput()
  .appendField('Tempo')
  .appendField(auswahl(['langsam', 'langsam'], ['normal', 'normal'], ['schnell', 'schnell']), 'TEMPO'));

block('warte', FARBEN.warten, (b) => b.appendDummyInput()
  .appendField('warte')
  .appendField(zahl(1, [0.5, 5, 0.5], [6, 10, 1], [15, 60, 5]), 'SEKUNDEN')
  .appendField('Sekunden'));

block('licht', FARBEN.zeigen, (b) => b.appendDummyInput()
  .appendField('Licht')
  .appendField(new Kachelfeld(LICHT, { flach: true }), 'FARBE'));

block('augen', FARBEN.zeigen, (b) => b.appendDummyInput()
  .appendField('Augen')
  .appendField(auswahl(...Object.entries(AUGEN).map(([wert, { wort }]) => [wort, wert])), 'AUGEN'));

block('ton', FARBEN.zeigen, (b) => b.appendDummyInput()
  .appendField('Ton')
  .appendField(auswahl(...Object.entries(TON).map(([wert, { wort }]) => [wort, wert])), 'TON'));

// Ein Schalter wie „Tempo“: Er gilt, bis man ihn umlegt.
block('piepser', FARBEN.zeigen, (b) => b.appendDummyInput()
  .appendField('Piepser')
  .appendField(auswahl(['an', 'an'], ['aus', 'aus']), 'AN'));

block('warte_bis', FARBEN.warten, (b) => b.appendDummyInput()
  .appendField('warte, bis')
  .appendField(auswahl(...Object.entries(ZEICHEN).map(([wert, { satz }]) => [satz, wert])), 'ZEICHEN'));

block('wiederhole', FARBEN.schleifen, (b) => {
  b.appendDummyInput()
    .appendField('wiederhole')
    .appendField(zahl(4, [1, 99, 1]), 'MAL')
    .appendField('mal');
  b.appendStatementInput('DRIN');
});

block('immer', FARBEN.schleifen, (b) => {
  b.appendDummyInput().appendField('wiederhole für immer');
  b.appendStatementInput('DRIN');
}, { ende: true });

// Nur mit Wörtern: Zwei Wege auf einmal zu denken, kommt nach den Bilderblöcken.
block('wenn', FARBEN.schleifen, (b) => {
  mitAbstand(b, 'wenn', 'OB', OB, 'näher als', zahl(WAND_NAH, [10, 100, 5]));
  b.appendStatementInput('DANN');
  b.appendDummyInput().appendField('sonst');
  b.appendStatementInput('SONST');
});

// Dieselben Blöcke als Bilder: Felder statt Zentimeter, Vierteldrehung statt Grad.
const bildblock = (name, wort, farbe, mehr = () => {}) => block(`bild_${name}`, farbe, (b) => {
  mehr(b, b.appendDummyInput().appendField(new Bildfeld(name, wort)));
});
const felder = (_, zeile) => zeile.appendField(zahl(1, [1, 5, 1]), 'FELDER');
bildblock('vor', 'vor', FARBEN.fahren, felder);
bildblock('zurueck', 'zurück', FARBEN.fahren, felder);
bildblock('links', 'links', FARBEN.fahren);
bildblock('rechts', 'rechts', FARBEN.fahren);
bildblock('fahre_bis', 'fahre bis', FARBEN.fahren, (_, zeile) => zeile.appendField(new Kachelfeld(ZIEL), 'ZIEL'));
bildblock('drehe_bis', 'bis frei', FARBEN.fahren, (_, zeile) => zeile.appendField(new Kachelfeld(RICHTUNG), 'WOHIN'));
bildblock('folge', 'folgen', FARBEN.fahren);
bildblock('wiederhole', 'wiederhole', FARBEN.schleifen, (b, zeile) => {
  zeile.appendField(zahl(2, KLEIN), 'MAL');
  b.appendStatementInput('DRIN');
});

bildblock('licht', 'Licht', FARBEN.zeigen, (_, zeile) => zeile.appendField(new Kachelfeld(LICHT), 'FARBE'));
bildblock('augen', 'Augen', FARBEN.zeigen, (_, zeile) => zeile.appendField(new Kachelfeld(AUGEN), 'AUGEN'));
bildblock('ton', 'Ton', FARBEN.zeigen, (_, zeile) => zeile.appendField(new Kachelfeld(TON), 'TON'));
bildblock('piepser', 'Piepser', FARBEN.zeigen, (_, zeile) => zeile.appendField(new Kachelfeld(SCHALTER), 'AN'));
bildblock('warte_bis', 'warte bis', FARBEN.warten, (_, zeile) => zeile.appendField(new Kachelfeld(ZEICHEN), 'ZEICHEN'));

const BILDERKASTEN = {
  kind: 'flyoutToolbox',
  contents: ['vor', 'zurueck', 'links', 'rechts', 'fahre_bis', 'drehe_bis', 'wiederhole', 'folge', 'licht', 'augen', 'ton', 'piepser', 'warte_bis'].map((name) => ({ kind: 'block', type: `bild_${name}` })),
};

const KASTEN = {
  kind: 'flyoutToolbox',
  contents: [
    { kind: 'block', type: 'fahre' },
    { kind: 'block', type: 'drehe' },
    { kind: 'block', type: 'fahre_bis' },
    { kind: 'block', type: 'drehe_bis' },
    { kind: 'block', type: 'wiederhole' },
    { kind: 'block', type: 'immer' },
    { kind: 'block', type: 'wenn' },
    { kind: 'block', type: 'folge' },
    { kind: 'block', type: 'licht' },
    { kind: 'block', type: 'augen' },
    { kind: 'block', type: 'ton' },
    { kind: 'block', type: 'piepser' },
    { kind: 'block', type: 'warte_bis' },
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
  constructor(optionen) { super(optionen); this.MARGIN = 17; this.GAP_Y = 20; }
  zeige(offen) { this.offen = offen; this.setVisible(offen); }
  getWidth() { return this.offen === false ? 0 : super.getWidth(); }
  getFlyoutScale() { return MASSSTAB; }

  // Hoch und runter wischen rollt die Liste, auch wenn der Finger auf einem Block
  // liegt. Blockly zöge ihn in jede Richtung heraus, hier geht das nur zur Seite.
  rolleMitFinger(flaeche) {
    const liste = this.getWorkspace();
    let griff = null;
    addEventListener('pointerdown', (e) => {
      const hier = e.isPrimary && this.isScrollable() && liste.getParentSvg().contains(e.target);
      griff = hier ? { id: e.pointerId, x: e.clientX, y: e.clientY, oben: liste.scrollY, rollt: false } : null;
    }, true);
    addEventListener('pointermove', (e) => {
      if (griff?.id !== e.pointerId) return;
      const dx = e.clientX - griff.x, dy = e.clientY - griff.y;
      if (!griff.rollt && Math.hypot(dx, dy) >= 10) {
        if (Math.abs(dy) < 2 * Math.abs(dx)) { griff = null; return; }
        griff.rollt = true;
        flaeche.cancelCurrentGesture();
      }
      e.stopPropagation();
      if (griff.rollt) liste.scroll(liste.scrollX, griff.oben + dy);
    }, true);
    for (const art of ['pointerup', 'pointercancel']) addEventListener(art, () => { griff = null; }, true);
  }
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
      fontStyle: { family: 'Fredoka, sans-serif', weight: '600', size: 13.5 },
      componentStyles: {
        selectedGlowColour: TINTE,
        workspaceBackgroundColour: '#eef6ee',
        flyoutBackgroundColour: '#ffffff',
        flyoutOpacity: 1,
        scrollbarColour: '#b7c9bd',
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
  flaeche.menue = blockmenue(flaeche, element);
  flaeche.getFlyout().rolleMitFinger(flaeche);
  return flaeche;
}

export function lade(flaeche, neuerStand, art) {
  if (mitBildern !== (art === 'bilder')) {
    mitBildern = !mitBildern;
    flaeche.updateToolbox(mitBildern ? BILDERKASTEN : KASTEN);
    Blockly.svgResize(flaeche);
  }
  Blockly.serialization.workspaces.load(neuerStand, flaeche, { recordUndo: false });
  flaeche.clearUndo();
  flaeche.ansicht.zeigeStart(true);
}

// Zeigt, welcher Block gerade läuft, und holt ihn ins Bild. Ohne id: keiner.
export function hebeHervor(flaeche, id = null) {
  for (const b of flaeche.getAllBlocks()) b.getSvgRoot().classList.toggle('laeuft', b.id === id);
  flaeche.ansicht.folge(id && flaeche.getBlockById(id));
}

// Hängt an jede laufende Schleife ein Schild mit ihrer Runde und an jedes „wenn“ eins
// mit seiner Antwort, rechts neben die erste Zeile: Dort liegt nie ein anderer Block.
// Leere Liste: keins.
export function zeigeRunden(flaeche, runden = []) {
  const svg = (name, werte, eltern) => Blockly.utils.dom.createSvgElement(name, werte, eltern);
  const alt = new Map();
  for (const schild of flaeche.getParentSvg().querySelectorAll('.runde')) {
    alt.set(schild.dataset.block, schild.textContent);
    schild.remove();
  }
  const schmal = flaeche.getInjectionDiv().clientWidth < 450;
  for (const { id, runde, von, ja } of runden) {
    const block = flaeche.getBlockById(id);
    if (!block) continue;
    const { rechts, mitte } = kopfzeile(block);
    const schild = svg('g', { class: `runde ${ja === undefined ? '' : ja ? 'ja' : 'nein'}`, transform: `translate(${rechts + 10}, ${mitte})` }, block.getSvgRoot());
    schild.dataset.block = id;
    const innen = svg('g', {}, schild);
    const tafel = svg('rect', { y: -21, height: 42, rx: 21 }, innen);
    const text = svg('text', { x: 14, y: 7 }, innen);
    text.textContent = ja !== undefined ? (ja ? 'Ja' : 'Nein') : schmal ? `${runde}${von ? `/${von}` : ''}` : `Runde ${runde}${von ? ` von ${von}` : ''}`;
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
