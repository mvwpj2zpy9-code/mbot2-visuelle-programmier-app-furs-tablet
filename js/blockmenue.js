// Ein Tipp auf einen Block zeigt daneben, was man mit ihm tun kann: kopieren und
// löschen. Ersetzt das Textmenü von Blockly, das beim langen Drücken kam.

import { kopfzeile } from './ansicht.js';

const { Blockly } = globalThis;

const BILD = {
  kopieren: ['Block kopieren', '<rect width="14" height="14" x="8" y="8" rx="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>'],
  loeschen: ['Block löschen', '<path d="M10 11v6"/><path d="M14 11v6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M3 6h18"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>'],
};

// Die Kopie kommt gleich darunter, statt irgendwo auf der Fläche zu liegen.
function kopiere(block) {
  const { workspace: flaeche } = block;
  Blockly.Events.setGroup(true);
  const kopie = Blockly.serialization.blocks.append(
    Blockly.serialization.blocks.save(block, { addNextBlocks: false }), flaeche, { recordUndo: true });
  block.nextConnection.connect(kopie.previousConnection);
  Blockly.Events.setGroup(false);
  flaeche.ansicht.folgeDemBauen(kopie);
  return kopie;
}

export function blockmenue(flaeche, element) {
  let block = null, zuletzt = null;
  const leiste = document.createElement('div');
  leiste.id = 'blockmenue';
  leiste.hidden = true;
  leiste.setAttribute('role', 'toolbar');
  leiste.setAttribute('aria-label', 'Block');
  const knopf = (art, tue) => {
    const k = document.createElement('button');
    const [name, bild] = BILD[art];
    k.type = 'button';
    k.className = art;
    k.title = name;
    k.setAttribute('aria-label', name);
    k.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${bild}</svg>`;
    k.addEventListener('click', () => { const b = block; schliesse(); tue(b); });
    leiste.append(k);
    return k;
  };
  const kopieren = knopf('kopieren', kopiere);
  knopf('loeschen', (b) => b.checkAndDelete());
  element.append(leiste);

  function schliesse() { block = null; leiste.hidden = true; }

  function oeffne(b) {
    if (!b || b.isInFlyout || !b.isDeletable() || flaeche.isDragging()) return;
    block = b;
    kopieren.hidden = !b.nextConnection; // nach „für immer“ kommt nichts mehr
    leiste.hidden = false;
    // Rechts neben die erste Zeile. Ist dort kein Platz, darüber oder darunter.
    const { mitte } = kopfzeile(b);
    const rahmen = element.getBoundingClientRect(), wo = b.getSvgRoot().getBoundingClientRect();
    const { x, y } = b.getRelativeToSurfaceXY(), mass = flaeche.scale;
    const metrik = flaeche.getMetrics(), ecke = flaeche.getInjectionDiv().getBoundingClientRect();
    const links = ecke.left - rahmen.left + metrik.absoluteLeft + flaeche.scrollX;
    const oben = ecke.top - rahmen.top + metrik.absoluteTop + flaeche.scrollY;
    const rechts = links + (x + kopfzeile(b).rechts) * mass + 10;
    const { offsetWidth: breit, offsetHeight: hoch } = leiste;
    const passt = rechts + breit <= rahmen.width - 8;
    let top = oben + (y + mitte) * mass - hoch / 2;
    if (!passt) top = wo.top - rahmen.top - hoch - 8 > 8 ? wo.top - rahmen.top - hoch - 8 : oben + (y + mitte) * mass + 34;
    leiste.style.left = `${passt ? rechts : rahmen.width - breit - 8}px`;
    leiste.style.top = `${Math.max(8, Math.min(top, rahmen.height - hoch - 8))}px`;
  }

  // Jede andere Berührung schließt. Noch ein Tipp auf denselben Block auch.
  addEventListener('pointerdown', (e) => {
    if (leiste.contains(e.target)) return;
    zuletzt = block;
    schliesse();
  }, true);
  flaeche.addChangeListener((e) => {
    if (e.type === Blockly.Events.CLICK && e.targetType === 'block') {
      const b = flaeche.getBlockById(e.blockId);
      if (b !== zuletzt) oeffne(b);
    } else if (block && (e.type === Blockly.Events.VIEWPORT_CHANGE || !e.isUiEvent)) schliesse();
  });

  // Langes Drücken und Rechtsklick: dasselbe Menü, auf leerer Fläche keines.
  Blockly.BlockSvg.prototype.showContextMenu = function zeige() { if (this.workspace === flaeche) oeffne(this); };
  Blockly.WorkspaceSvg.prototype.showContextMenu = () => {};
  return { schliesse };
}
