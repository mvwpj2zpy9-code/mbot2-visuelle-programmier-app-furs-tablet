// Die Blöcke, die Kinder sehen. Neuer Block? Hier beschreiben, unten in GRUPPEN
// eintragen, in programm.js sagen, was er tut.

import { Ansicht, kopfzeile } from './ansicht.js';
import { Bildfeld } from './bildfeld.js';
import { blockmenue } from './blockmenue.js';
import { Kachelfeld } from './kachelfeld.js';
import { Kasten } from './kasten.js';
import { AUGEN, LICHT, RICHTUNG, SCHALTER, TON, ZEICHEN, ZIEL, OB, ABSTAND, WAND_NAH } from './programm.js';
import { Zahlenfeld, stufen } from './zahlenrad.js';

const { Blockly } = globalThis;

const FARBEN = { start: '#7ad795', fahren: '#74bfff', zeigen: '#ffa8cf', warten: '#cdaeff', schleifen: '#ffb74d', fragen: '#ffe066' }; // hell, die Schrift ist dunkel
const TINTE = '#17332d', RUND = 14;

// Alles, was man antippt, ist bei normaler Größe mindestens 44 Punkte groß.
const HANDY = innerWidth < 600;
const MASSSTAB = HANDY ? 0.6 : 0.92;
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

block('drehe_bis', FARBEN.fahren, (b) => b.appendDummyInput()
  .appendField('drehe')
  .appendField(auswahl(['rechts', 'rechts'], ['links', 'links']), 'WOHIN')
  .appendField('bis frei'));

block('folge', FARBEN.fahren, (b) => b.appendDummyInput().appendField('folge meiner Hand'));

block('tempo', FARBEN.fahren, (b) => b.appendDummyInput()
  .appendField('Tempo')
  .appendField(auswahl(['langsam', 'langsam'], ['normal', 'normal'], ['schnell', 'schnell'], ['nach Abstand', 'abstand']), 'TEMPO'));

// „warte 1 Sekunden“ oder „bis es klatscht“, „wiederhole 4 mal“ oder „für immer“: Die Zahl
// gibt es nur bei der ersten Auswahl. danach(wahl) baut um, was sonst noch davon abhängt.
function zahlOder(b, wort, [zahlfeld, name], paare, danach = () => {}) {
  const wahl = auswahl(...paare);
  b.setInputsInline(true);
  b.appendDummyInput().appendField(wort);
  const vorne = b.appendDummyInput().appendField(zahlfeld, name);
  b.appendDummyInput().appendField(wahl, 'WIE');
  wahl.setValidator((neu) => { vorne.setVisible(neu === paare[0][1]); danach(neu); });
}

block('warte', FARBEN.warten, (b) => zahlOder(b, 'warte', [zahl(1, [0.5, 5, 0.5], [6, 10, 1], [15, 60, 5]), 'SEKUNDEN'], [
  ['Sekunden', 'sekunden'], ...Object.entries(ZEICHEN).map(([wert, { satz }]) => [`bis ${satz}`, wert]),
]));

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

block('wiederhole', FARBEN.schleifen, (b) => {
  zahlOder(b, 'wiederhole', [zahl(4, [1, 99, 1]), 'MAL'], [['mal', 'mal'], ['für immer', 'immer']], (wie) => {
    const danach = wie === 'immer' && b.getNextBlock(); // Nach „für immer“ kommt nichts mehr.
    if (danach) { danach.unplug(); danach.moveBy(40, 40); }
    b.setNextStatement(wie !== 'immer');
  });
  b.appendStatementInput('DRIN');
});

// Nur mit Wörtern: Zwei Wege auf einmal zu denken, kommt nach den Bilderblöcken.
// Eigene Farbe, damit man eine Frage nicht mit einer Schleife verwechselt.
block('wenn', FARBEN.fragen, (b) => {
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

// Was links im Kasten liegt. In eckigen Klammern: steht dort nebeneinander, wenn Platz ist.
const GRUPPEN = [
  { wort: 'Fahren', bild: 'auto', farbe: FARBEN.fahren, woerter: ['fahre', 'drehe', 'fahre_bis', 'drehe_bis', 'folge', 'tempo'], bilder: [['vor', 'zurueck'], ['links', 'rechts'], 'fahre_bis', 'drehe_bis', 'folge'] },
  { wort: 'Licht & Ton', bild: 'licht', farbe: FARBEN.zeigen, woerter: ['licht', 'augen', 'ton', 'piepser'], bilder: ['licht', 'augen', 'ton', 'piepser'] },
  { wort: 'Ablauf', bild: 'wiederhole', farbe: FARBEN.schleifen, woerter: ['wiederhole', 'wenn', 'warte'], bilder: ['wiederhole', 'warte_bis'] },
];
const gruppen = () => GRUPPEN.map(({ wort, bild, farbe, woerter, bilder }) => ({
  wort, bild, farbe, bloecke: mitBildern ? (HANDY ? bilder.flat() : bilder).map((teil) => [teil].flat().map((name) => `bild_${name}`)) : woerter,
}));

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

// Näher als so viele Punkte schnappt ein Block von selbst ein, etwa eine Blockhöhe. Blockly will
// es viel genauer, mit einem Kinderfinger trifft man das oft nicht.
Object.assign(Blockly.config, { snapRadius: 72, connectingSnapRadius: 72 });

// Ein Tipp auf einen Block im Kasten hängt ihn gleich ans Programm: hinter den Block mit dem
// dunklen Rand (nach), sonst ans Ende. In eine leere Schleife kommt er hinein.
function haengeAn(flaeche, vorlage, nach) {
  const [start] = flaeche.getBlocksByType('start');
  const letzter = (b) => { while (b.getNextBlock()) b = b.getNextBlock(); return b; };
  const innen = (b) => b.getInput('DRIN')?.connection ?? b.getInput('DANN')?.connection;
  Blockly.Events.setGroup(true);
  const { id, ...stand } = Blockly.serialization.blocks.save(vorlage);
  const neu = Blockly.serialization.blocks.append(stand, flaeche, { recordUndo: true });
  let da = nach && nach !== start && nach.getRootBlock?.() === start ? nach : letzter(start);
  if (!neu.nextConnection) da = letzter(da); // Nach „für immer“ kommt nichts mehr.
  let ziel = innen(da)?.targetBlock() === null ? innen(da) : da.nextConnection;
  while (!ziel) { da = letzter(innen(da).targetBlock()); ziel = da.nextConnection ?? (innen(da).targetBlock() ? null : innen(da)); }
  ziel.connect(neu.previousConnection);
  Blockly.Events.setGroup(false);
  Blockly.common.setSelected(neu);
  neu.getSvgRoot().classList.add('dazu');
  setTimeout(() => neu.getSvgRoot()?.classList.remove('dazu'), 400);
  flaeche.ansicht.folgeDemBauen(neu);
}

export function richteEin(element) {
  Blockly.Scrollbar.scrollbarThickness = 9;
  const flaeche = Blockly.inject(element, {
    toolbox: { kind: 'flyoutToolbox', contents: [] },
    renderer: 'fahrschule',
    media: 'vendor/blockly/media/',
    sounds: false,
    trashcan: true,
    move: { scrollbars: true, drag: true, wheel: true },
    // Zwei Finger übernimmt die Ansicht.
    zoom: { controls: false, pinch: false, startScale: MASSSTAB, minScale: 0.45, maxScale: 1.6 },
    plugins: { flyoutsVerticalToolbox: Kasten },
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
  const kasten = flaeche.getFlyout();
  kasten.fuelle(gruppen());
  kasten.getWorkspace().addChangeListener((e) => {
    if (e.type === Blockly.Events.CLICK && e.targetType === 'block') haengeAn(flaeche, kasten.getWorkspace().getBlockById(e.blockId), kasten.davor);
  });
  return flaeche;
}

export function lade(flaeche, neuerStand, art) {
  if (mitBildern !== (art === 'bilder')) {
    mitBildern = !mitBildern;
    flaeche.getFlyout().fuelle(gruppen());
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
