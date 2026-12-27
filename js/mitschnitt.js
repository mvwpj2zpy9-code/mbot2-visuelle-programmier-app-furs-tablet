// Der Mitschnitt: jedes Bluetooth-Paket einer Fahrt mit seiner Zeit. Damit lässt sich eine Fahrt vom
// echten Roboter später ohne ihn nachspielen (test/abspielen.js). Er liegt nur auf diesem Gerät, bis
// jemand ihn sichert, und enthält keinen Programmnamen.
//
// Eine Datei hat mehrere Mitschnitte. Jeder beginnt mit „= {…}“: wann, App-Stand, Firmware, Programm
// und was die App über den Roboter schon wusste. Danach je Zeile eins, vorne die Millisekunden seit dem Anfang:
//   120>8wI…     hinaus zum Roboter, Inhalt in Base64
//   128=         der ganze Befehl ist draußen
//   134<8/MA…    herein
//   140#Text     eine Zeile aus dem Protokoll
//   150!stopp    etwas ist passiert: stopp, ende …, zustand …

const NAME = 'roboter-fahrschule.mitschnitte';
const ZEILEN = 60000; // je Mitschnitt, das sind etwa 20 Minuten
const PLATZ = 8e6; // Zeichen für alle zusammen
const NACHLAUF = 1500; // ms: Nach dem Ende hört er noch zu, zum Beispiel ob Stopp ankam.

// Eine eigene Ablage, nicht die der Programme: Die ist klein, und Programme gehen vor.
class Ablage {
  oeffne() {
    this.offen ??= new Promise((ok, nein) => {
      const bitte = indexedDB.open(NAME, 1);
      bitte.onupgradeneeded = () => bitte.result.createObjectStore('alle', { keyPath: 'um' });
      bitte.onsuccess = () => ok(bitte.result);
      bitte.onerror = bitte.onblocked = () => nein(bitte.error);
    });
    return this.offen;
  }

  async tue(was, art = 'readwrite') {
    const db = await this.oeffne();
    return new Promise((ok, nein) => {
      const vorgang = db.transaction('alle', art), bitte = was(vorgang.objectStore('alle'));
      vorgang.oncomplete = () => ok(bitte.result);
      vorgang.onerror = vorgang.onabort = () => nein(vorgang.error);
    });
  }

  hole() { return this.tue((alle) => alle.getAll(), 'readonly'); }
  lege(eintrag) { return this.tue((alle) => alle.put(eintrag)); }
  wirfWeg(um) { return this.tue((alle) => alle.delete(um)); }
}

const egal = () => {}; // Ohne Ablage bleiben die Mitschnitte bis zum Neuladen im Speicher.

export class Mitschnitte {
  // beiAenderung: Es ist einer dazugekommen oder gesichert.
  constructor({ ablage = new Ablage(), beiAenderung = egal } = {}) {
    this.ablage = ablage;
    this.beiAenderung = beiAenderung;
    this.alle = []; // { um, text, gesichert, schritt }, der älteste zuerst
    this.laeuft = null; // { um, kopf, zeilen }
    this.uhr = 0;
    this.geladen = this.lade();
  }

  async lade() {
    const alte = await this.ablage.hole().catch(() => []), da = new Set(this.alle.map((m) => m.um));
    this.alle = [...alte.filter((m) => !da.has(m.um)), ...this.alle];
    if (alte.length) this.beiAenderung();
  }

  beginne(kopf) {
    this.schliesse();
    this.laeuft = { um: Date.now(), kopf, zeilen: [] };
  }

  // Das läuft bei jedem Paket mitten in der Fahrt, also nur das Nötigste.
  schreibe(art, text) {
    const { laeuft } = this;
    if (!laeuft) return;
    laeuft.zeilen.push(`${Date.now() - laeuft.um}${art}${text}`);
    // Bei einer sehr langen Fahrt zählen der Anfang und das Ende.
    if (laeuft.zeilen.length > ZEILEN) laeuft.zeilen.splice(1000, ZEILEN / 2, `0!luecke ${ZEILEN / 2}`);
  }

  paket(wohin, bytes) { this.schreibe(wohin, btoa(String.fromCharCode(...bytes))); }
  notiz(text) { this.schreibe('#', String(text).replace(/\s+/g, ' ')); }
  marke(was) { this.schreibe('!', was); }

  beende(wie) {
    this.marke(`ende ${wie}`);
    this.uhr = setTimeout(() => this.schliesse(), NACHLAUF);
  }

  eintrag() {
    const { um, kopf, zeilen } = this.laeuft;
    // Die Nummern der Blöcke braucht niemand.
    const vorne = JSON.stringify({ um, ...kopf }, (name, wert) => (name === 'id' ? undefined : wert));
    return { um, schritt: kopf.schritt, gesichert: false, text: [`= ${vorne}`, ...zeilen, ''].join('\n') };
  }

  // Die App ist vielleicht gleich weg: Was bis hierher da ist, schon einmal ablegen.
  zwischenstand() { if (this.laeuft) this.ablage.lege(this.eintrag()).catch(egal); }

  schliesse() {
    clearTimeout(this.uhr);
    if (!this.laeuft) return;
    const neu = this.eintrag();
    this.laeuft = null;
    this.alle.push(neu);
    this.ablage.lege(neu).catch(egal);
    this.raeumeAuf();
    this.beiAenderung();
  }

  // Wird es zu viel, geht zuerst der älteste, der schon gesichert ist.
  raeumeAuf() {
    let voll = this.alle.reduce((summe, m) => summe + m.text.length, 0);
    while (voll > PLATZ && this.alle.length > 1) {
      const [weg] = this.alle.splice(Math.max(0, this.alle.slice(0, -1).findIndex((m) => m.gesichert)), 1);
      voll -= weg.text.length;
      this.ablage.wirfWeg(weg.um).catch(egal);
    }
  }

  get neue() { return this.alle.filter((m) => !m.gesichert); }

  // Was in die Datei kommt: alles Neue oder, wenn es nichts Neues gibt, noch einmal alles
  auswahl() {
    this.schliesse();
    const { neue } = this;
    return neue.length ? neue : [...this.alle];
  }

  merkeGesichert(liste) {
    for (const m of liste) { m.gesichert = true; this.ablage.lege(m).catch(egal); }
    this.beiAenderung();
  }
}
