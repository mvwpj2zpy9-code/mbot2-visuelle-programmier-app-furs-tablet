// Merkt sich Programme und ihre früheren Versionen auf diesem Gerät.
// Eine Version entsteht von selbst bei jedem Start und jedem Laden, wenn sich
// das Programm seit der letzten Version geändert hat.

import { programmAus } from './programm.js';

const SCHLUESSEL = 'roboter-fahrschule.v1';
const MAX_VERSIONEN = 40;

// Zwei Stände sind gleich, wenn der Roboter dasselbe täte.
const fingerabdruck = (stand) => JSON.stringify(programmAus(stand), (k, v) => (k === 'id' ? undefined : v));

export class Speicher {
  constructor({ beispiel, ablage = globalThis.localStorage, jetzt = () => Date.now() }) {
    this.beispiel = beispiel;
    this.ablage = ablage;
    this.jetzt = jetzt;
    this.gehtNicht = false;
    this.daten = this.lies() ?? { aktuell: null, programme: [] };
    if (!this.daten.programme.length) this.neu('Quadrat', beispiel);
  }

  lies() {
    try {
      const daten = JSON.parse(this.ablage.getItem(SCHLUESSEL));
      return Array.isArray(daten?.programme) ? daten : null;
    } catch { return null; }
  }

  schreibe() {
    try {
      this.ablage.setItem(SCHLUESSEL, JSON.stringify(this.daten));
      this.gehtNicht = false;
    } catch { this.gehtNicht = true; }
  }

  get programme() { return this.daten.programme; }

  get aktuell() {
    return this.programme.find((p) => p.id === this.daten.aktuell) ?? this.programme[0];
  }

  // art: woerter | bilder, welche Blöcke das Programm benutzt
  neu(name, stand, art = 'woerter') {
    const zeit = this.jetzt();
    const programm = { id: `p${zeit}${Math.floor(Math.random() * 1000)}`, name, art, stand, geaendert: zeit, versionen: [] };
    this.programme.unshift(programm);
    this.daten.aktuell = programm.id;
    this.schreibe();
    return programm;
  }

  oeffne(id) { this.daten.aktuell = id; this.schreibe(); }

  benenne(name) { this.aktuell.name = name.trim().slice(0, 24) || this.aktuell.name; this.schreibe(); }

  loesche(id) {
    this.daten.programme = this.programme.filter((p) => p.id !== id);
    if (!this.programme.length) this.neu('Quadrat', this.beispiel);
    if (!this.programme.some((p) => p.id === this.daten.aktuell)) this.daten.aktuell = this.programme[0].id;
    this.schreibe();
  }

  merke(stand) {
    const p = this.aktuell;
    p.stand = stand;
    p.geaendert = this.jetzt();
    this.schreibe();
  }

  // anlass: gestartet | geladen | ersetzt
  version(anlass) {
    const p = this.aktuell;
    if (p.versionen[0] && fingerabdruck(p.versionen[0].stand) === fingerabdruck(p.stand)) return false;
    p.versionen.unshift({ zeit: this.jetzt(), anlass, stand: p.stand });
    p.versionen.length = Math.min(p.versionen.length, MAX_VERSIONEN);
    this.schreibe();
    return true;
  }

  // Holt eine alte Version zurück. Der jetzige Stand geht dabei nicht verloren.
  hole(nummer) {
    const alt = this.aktuell.versionen[nummer];
    this.version('ersetzt');
    this.merke(alt.stand);
    return alt.stand;
  }
}
