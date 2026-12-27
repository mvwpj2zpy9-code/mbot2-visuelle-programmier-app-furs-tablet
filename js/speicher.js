// Merkt sich Programme und ihre früheren Versionen auf diesem Gerät.
// Eine Version entsteht von selbst bei jedem Start und jedem Laden, wenn sich
// das Programm seit der letzten Version geändert hat.
//
// Nichts geht still verloren: Vor der ersten Änderung des Tages kommt der alte
// Stand in eine Kopie. Was sich nicht lesen lässt, wird aufgehoben und durch die
// Kopie ersetzt. Gegen ein leeres oder neues iPad hilft die Sicherung als Datei.

import { programmAus, istLesbar, erneuere } from './programm.js';

const SCHLUESSEL = 'roboter-fahrschule.v1';
const KOPIE = 'roboter-fahrschule.kopie';
const BESCHAEDIGT = 'roboter-fahrschule.beschaedigt';
const MAX_VERSIONEN = 40;
const FASSUNG = 1; // der Sicherungsdatei

// Zwei Stände sind gleich, wenn der Roboter dasselbe täte.
const fingerabdruck = (stand) => JSON.stringify(programmAus(stand), (k, v) => (k === 'id' ? undefined : v));

const kuerze = (name) => String(name ?? '').trim().slice(0, 24);

// Behält, was brauchbar ist. heil: Es war alles brauchbar.
function pruefeDaten(daten) {
  if (!Array.isArray(daten?.programme)) return { heil: false, programme: [] };
  let heil = true;
  const nurLesbare = (liste) => {
    const gut = (Array.isArray(liste) ? liste : []).map((e) => (e?.stand ? { ...e, stand: erneuere(e.stand) } : e)).filter((e) => istLesbar(e?.stand));
    if (gut.length !== liste?.length) heil = false;
    return gut;
  };
  const programme = nurLesbare(daten.programme).map((p) => ({
    ...p,
    id: String(p.id),
    name: kuerze(p.name) || 'Programm',
    art: p.art === 'bilder' ? 'bilder' : 'woerter',
    versionen: nurLesbare(p.versionen).slice(0, MAX_VERSIONEN),
  }));
  return { heil, programme };
}

const lies = (text) => { try { return JSON.parse(text); } catch { return null; } };

export class Speicher {
  constructor({ beispiel, ablage = globalThis.localStorage, jetzt = () => Date.now() }) {
    this.beispiel = beispiel;
    this.ablage = ablage;
    this.jetzt = jetzt;
    this.gehtNicht = false;
    this.schaden = null; // null | 'geheilt' (aus der Kopie) | 'verloren'
    this.daten = this.beginne();
    if (!this.daten.programme.length) this.neu('Quadrat', beispiel);
  }

  beginne() {
    const text = this.ablage.getItem(SCHLUESSEL);
    if (text === null) return { aktuell: null, programme: [] };
    const daten = lies(text), { heil, programme } = pruefeDaten(daten);
    if (heil) return { ...daten, programme };
    this.lege(BESCHAEDIGT, text);
    const da = new Set(programme.map((p) => p.id));
    const alte = pruefeDaten(lies(this.ablage.getItem(KOPIE))).programme.filter((p) => !da.has(p.id));
    this.schaden = alte.length ? 'geheilt' : 'verloren';
    // Die gute Kopie bleibt heute stehen, statt vom Schaden überschrieben zu werden.
    return { ...(daten && typeof daten === 'object' ? daten : {}), programme: [...programme, ...alte], kopiert: this.tag() };
  }

  tag() { return new Date(this.jetzt()).toDateString(); }

  lege(schluessel, text) {
    try { this.ablage.setItem(schluessel, text); return true; } catch { return false; }
  }

  schreibe() {
    if (this.daten.kopiert !== this.tag()) {
      const alt = this.ablage.getItem(SCHLUESSEL);
      if (alt !== null) this.lege(KOPIE, alt);
      this.daten.kopiert = this.tag();
    }
    const text = JSON.stringify(this.daten);
    this.gehtNicht = !this.lege(SCHLUESSEL, text);
    if (this.gehtNicht) { // Ist der Platz voll, ist das Programm wichtiger als die Kopie.
      this.ablage.removeItem?.(KOPIE);
      this.gehtNicht = !this.lege(SCHLUESSEL, text);
    }
  }

  get programme() { return this.daten.programme; }

  get aktuell() {
    return this.programme.find((p) => p.id === this.daten.aktuell) ?? this.programme[0];
  }

  // art: woerter | bilder, welche Blöcke das Programm benutzt. aufgabe: ihre Nummer in aufgaben.js, 0: keine
  neu(name, stand, art = 'woerter', aufgabe = 0) {
    const zeit = this.jetzt();
    const programm = { id: `p${zeit}${Math.floor(Math.random() * 1000)}`, name, art, aufgabe, stand, geaendert: zeit, versionen: [] };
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
  // --- Sicherung als Datei ---

  sicherung() {
    const beschaedigt = this.ablage.getItem(BESCHAEDIGT) ?? undefined; // vielleicht lässt sich noch etwas retten
    return JSON.stringify({ app: 'roboter-fahrschule', fassung: FASSUNG, zeit: this.jetzt(), aktuell: this.daten.aktuell, programme: this.programme, beschaedigt });
  }

  merkeSicherung() { this.daten.gesichert = this.jetzt(); this.schreibe(); }

  get gesichert() { return this.daten.gesichert ?? null; }

  // Holt Programme aus einer Sicherung dazu. Hier ändert und löscht das nichts.
  // Liefert, wie viele dazugekommen sind und ob etwas in der Datei unlesbar war.
  stelleWiederHer(text) {
    const datei = lies(text);
    if (datei?.app !== 'roboter-fahrschule' || !Array.isArray(datei.programme)) throw Object.assign(new Error('Keine Sicherung'), { grund: 'fremd' });
    if (datei.fassung > FASSUNG) throw Object.assign(new Error('Neuere Fassung'), { grund: 'neuer' });
    const { heil, programme } = pruefeDaten(datei);
    // Auf einem frischen Gerät liegt nur das unberührte Beispiel. Es macht Platz.
    const [erstes] = this.programme;
    if (programme.length && this.programme.length === 1 && !erstes.versionen.length && fingerabdruck(erstes.stand) === fingerabdruck(this.beispiel)) {
      this.daten.programme = [];
      this.daten.aktuell = datei.aktuell;
    }
    let dazu = 0;
    for (const p of programme) {
      const hier = this.programme.find((q) => q.id === p.id);
      if (hier && fingerabdruck(hier.stand) === fingerabdruck(p.stand)) continue;
      // Hier wurde weitergebaut: Der gesicherte Stand kommt als eigenes Programm daneben.
      const neu = hier ? { ...p, id: `${p.id}-${p.geaendert}`, name: `${p.name.slice(0, 17)} (alt)` } : p;
      if (this.programme.some((q) => q.id === neu.id)) continue;
      this.programme.push(neu);
      dazu++;
    }
    this.schreibe();
    return { dazu, heil };
  }
}
