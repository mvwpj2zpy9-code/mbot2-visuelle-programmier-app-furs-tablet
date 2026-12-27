// Der Kasten mit den Blöcken links: oben ein Reiter je Gruppe, darunter ihre Blöcke. So sind
// alle Blöcke einer Gruppe auf einen Blick da, statt dass man in einer langen Liste sucht.
// Beim Fahren ist er weg, und die Blöcke bekommen seinen Platz.

import { BILDER } from './bilder.js';

const { Blockly } = globalThis;

const OBEN = 74; // Höhe der Reiter, auch in stil.css
const DANEBEN = 12; // Abstand zweier Blöcke nebeneinander

export class Kasten extends Blockly.VerticalFlyout {
  constructor(optionen) {
    super(optionen);
    Object.assign(this, { MARGIN: 17, GAP_Y: 15, gruppen: [], nummer: 0, breite: 0, daneben: new Set() });
  }

  init(flaeche) {
    super.init(flaeche);
    this.rolleMitFinger(flaeche);
  }

  // gruppen: [{ wort, bild, farbe, bloecke }]. bloecke: Blocktypen, als Liste: nebeneinander
  fuelle(gruppen) {
    this.gruppen = gruppen;
    this.daneben = new Set(gruppen.flatMap((g) => g.bloecke.flatMap((b) => (Array.isArray(b) ? b.slice(1) : []))));
    this.reiter = document.getElementById('gruppen');
    this.reiter.replaceChildren(...gruppen.map(({ wort, bild, farbe }, i) => {
      const knopf = document.createElement('button');
      knopf.type = 'button';
      knopf.style.setProperty('--farbe', farbe);
      knopf.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${BILDER[bild]}"/></svg>`;
      knopf.append(wort);
      knopf.addEventListener('click', () => this.oeffne(i));
      return knopf;
    }));
    // Alle Gruppen sind so breit wie die breiteste, sonst spränge das Programm beim Umschalten.
    this.breite = 0;
    this.lege(gruppen);
    this.breite = this.width_;
    this.oeffne(this.nummer);
    Blockly.svgResize(this.targetWorkspace);
  }

  lege(gruppen) { this.show(gruppen.flatMap((g) => g.bloecke.flat()).map((type) => ({ kind: 'block', type }))); }

  oeffne(nummer) {
    Blockly.hideChaff();
    this.nummer = nummer;
    this.lege([this.gruppen[nummer]]);
    [...this.reiter.children].forEach((k, i) => k.setAttribute('aria-pressed', String(i === nummer)));
  }

  zeige(offen) { this.offen = offen; this.setVisible(offen); }

  // So viel Platz nimmt er den Blöcken weg.
  getWidth() { return this.offen === false ? 0 : super.getWidth(); }

  // Er bleibt gleich groß, egal wie weit man gezoomt hat.
  getFlyoutScale() { return this.targetWorkspace.options.zoomOptions.startScale; }

  layout_(teile) {
    super.layout_(teile);
    let hoeher = 0, davor = null;
    for (const teil of teile.map((t) => t.getElement())) { // ein Block oder der Abstand danach
      const { left, top } = teil.getBoundingRectangle(), neben = this.daneben.has(teil.type);
      if (neben) hoeher = top - davor.top;
      teil.moveBy(neben ? davor.right + DANEBEN - left : 0, -hoeher);
      if (teil.type) davor = teil.getBoundingRectangle();
    }
  }

  // Wird ein Block im Kasten breiter, weil man etwas Langes auswählt, wächst der Kasten mit.
  reflowInternal_() {
    this.workspace_.scale = this.getFlyoutScale();
    const rechts = Math.max(0, ...this.getContents().map((t) => t.getElement().getBoundingRectangle().right));
    this.width_ = Math.max(this.breite, (rechts + this.MARGIN / 2) * this.workspace_.scale + Blockly.Scrollbar.scrollbarThickness);
    this.position();
    this.targetWorkspace.resizeContents();
    this.targetWorkspace.recordDragTargets();
  }

  position() {
    if (!this.isVisible() || !this.targetWorkspace.isVisible()) return;
    const breit = this.getWidth();
    this.height_ = this.targetWorkspace.getMetricsManager().getViewMetrics().height - OBEN;
    this.svgBackground_.setAttribute('d', `M0,0h${breit}v${this.height_}H0z`); // die runden Ecken macht stil.css
    this.positionAt_(breit, this.height_, 0, OBEN);
    document.body.style.setProperty('--kasten', `${breit}px`);
  }

  // Hoch und runter wischen rollt die Blöcke, auch wenn der Finger auf einem liegt.
  // Blockly zöge ihn in jede Richtung heraus, hier geht das nur zur Seite.
  rolleMitFinger(flaeche) {
    const liste = this.getWorkspace();
    let griff = null;
    addEventListener('pointerdown', (e) => {
      const drauf = e.isPrimary && liste.getParentSvg().contains(e.target);
      if (drauf) this.davor = Blockly.common.getSelected(); // Gleich wählt Blockly etwas anderes aus.
      griff = drauf && this.isScrollable() ? { id: e.pointerId, x: e.clientX, y: e.clientY, oben: liste.scrollY, rollt: false } : null;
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
