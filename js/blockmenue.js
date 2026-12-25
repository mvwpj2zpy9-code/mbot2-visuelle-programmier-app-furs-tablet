// Ein Tipp auf einen Block zeigt daneben, was man mit ihm tun kann: kopieren und
// löschen. Ersetzt das Textmenü von Blockly, das beim langen Drücken kam.

import { kopfzeile } from './ansicht.js';

const { Blockly } = globalThis;

const BILD = {
  kopieren: ['Block kopieren', 'M9 9h11v11H9zM15 9V4H4v11h5'],
  loeschen: ['Block löschen', 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5'],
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
    const [name, pfad] = BILD[art];
    k.type = 'button';
    k.className = art;
    k.title = name;
    k.setAttribute('aria-label', name);
    k.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${pfad}"/></svg>`;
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
