// Die Verbindung zum echten mBot2: verbinden, live fahren, Programm laden.

import {
  DIENST, SCHREIBEN, LESEN, LADE_MODUS, LIVE_MODUS, VORBEREITEN, NEUSTART,
  AUSWERTEN, AUSFUEHREN, SOFORT, skript, dateiKopf, dateiBlock, auffuellen, bloecke, antwort, Leser,
} from './protokoll.js';
import { BUNTE, LICHT, TON, ZEICHEN, ZIEL, OB, SUCHWEITE, HAND, LAUT, EINZELN, KNUEPPEL, HORCHE, FAHRE_BIS, SIEHT, suchtempo, kommtVor } from './programm.js';

const pause = (ms) => new Promise((ok) => setTimeout(ok, ms));

// 20 Bytes passen immer in ein Bluetooth-Paket.
const STUECK = 20;
const STUECK_PAUSE = 8;

export class RoboterFehler extends Error {
  constructor(grund) {
    super(grund);
    this.grund = grund; // kein-bluetooth | abgebrochen | nicht-gefunden | keine-antwort | getrennt | gestoppt
  }
}

// Eine Messung aus der Ferne: wie viele der vier Sensoren unten die Farbe sehen (bei
// "color": dieselbe, egal welche) oder, ohne Farbe, wie viele Zentimeter vorne frei sind
const UNTEN = 'cyberpi.quad_rgb_sensor.get_color_sta(k,1)', VIER = 'for k in ("L2","L1","R1","R2")]';
const messung = (farbe) => (!farbe ? 'cyberpi.ultrasonic2.get(1)'
  : farbe === 'color' ? `max(map([${UNTEN} ${VIER}.count,${BUNTE}))`
    : `sum([${UNTEN}=="${farbe}" ${VIER})`);

export class Roboter {
  // zustand: getrennt | verbinde | bereit | laedt
  constructor({ beiZustand = () => {}, protokolliere = () => {}, zeiten = {} } = {}) {
    this.beiZustand = beiZustand;
    this.protokolliere = protokolliere;
    this.zeiten = { antwort: 3000, neustart: 4000, neustartBefohlen: 6000, messen: 2000, ton: 12000, ...zeiten };
    this.zustand = 'getrennt';
    this.geraet = null;
    this.kanal = null;
    this.wartende = new Set();
    this.schreibkette = Promise.resolve();
    this.nr = 0;
    this.ausgabe = '';
    this.neustartGesehen = false;
    this.leuchtet = this.klingt = false; // muss Stopp auch das beenden?
    this.kann = {}; // was die App ihm schon beigebracht hat, false: klappt bei ihm nicht
  }

  static get moeglich() { return Boolean(globalThis.navigator?.bluetooth?.requestDevice); }

  get verbunden() { return this.zustand === 'bereit'; }

  setze(zustand) {
    if (this.zustand === zustand) return;
    this.zustand = zustand;
    this.beiZustand(zustand);
  }

  // --- Verbindung ----------------------------------------------------------

  // Muss direkt aus einem Fingertipp heraus aufgerufen werden, sonst zeigt
  // der Browser die Auswahlliste nicht.
  async verbinde() {
    if (!Roboter.moeglich) throw new RoboterFehler('kein-bluetooth');
    this.setze('verbinde');
    try {
      if (!this.geraet) await this.waehle();
      await this.oeffne();
      await this.liveModus();
      this.setze('bereit');
    } catch (fehler) {
      this.schliesse();
      throw fehler instanceof RoboterFehler ? fehler : new RoboterFehler('nicht-gefunden');
    }
  }

  async waehle() {
    try {
      this.geraet = await navigator.bluetooth.requestDevice({
        filters: [{ namePrefix: 'Makeblock' }],
        optionalServices: [DIENST],
      });
    } catch (fehler) {
      this.protokolliere(`Auswahl: ${fehler.message}`);
      // Eingebettete Seiten dürfen gar kein Bluetooth.
      throw new RoboterFehler(fehler.name === 'SecurityError' ? 'kein-bluetooth' : 'abgebrochen');
    }
    this.geraet.addEventListener('gattserverdisconnected', () => this.getrennt());
  }

  async oeffne() {
    let letzter;
    for (let versuch = 1; versuch <= 3; versuch++) {
      try {
        const server = await this.geraet.gatt.connect();
        const dienst = await server.getPrimaryService(DIENST);
        const lesen = await dienst.getCharacteristic(LESEN);
        const schreiben = await dienst.getCharacteristic(SCHREIBEN);
        const leser = new Leser((b) => this.rahmenDa(b), (b) => this.textDa(b));
        if (this.lesen) this.lesen.removeEventListener('characteristicvaluechanged', this.horcher);
        this.lesen = lesen;
        this.horcher = (e) => {
          const v = e.target.value;
          leser.fuettern(new Uint8Array(v.buffer, v.byteOffset, v.byteLength));
        };
        lesen.addEventListener('characteristicvaluechanged', this.horcher);
        await lesen.startNotifications();
        this.kanal = schreiben;
        return;
      } catch (fehler) {
        letzter = fehler;
        this.protokolliere(`Verbinden, Versuch ${versuch}: ${fehler.message}`);
        await pause(600);
      }
    }
    // Vielleicht ist es ein anderer Roboter: beim nächsten Mal neu auswählen.
    this.geraet = null;
    throw letzter;
  }

  async liveModus() {
    await this.sende(LIVE_MODUS);
    await pause(300);
    for (let versuch = 1; versuch <= 6; versuch++) {
      try {
        this.firmware = await this.frage('cyberpi.get_firmware_version()', 1000);
        this.protokolliere(`Firmware ${this.firmware}`);
        return;
      } catch (fehler) {
        if (fehler.grund === 'getrennt') throw fehler;
      }
    }
    throw new RoboterFehler('keine-antwort');
  }

  schliesse() {
    const { geraet } = this;
    this.kanal = null;
    try { geraet?.gatt?.disconnect(); } catch { /* war schon zu */ }
    this.getrennt();
  }

  getrennt() {
    this.kanal = null;
    this.kann = {}; // Nach dem Ausschalten hat er alles Beigebrachte vergessen.
    this.neustartGesehen = true; // beim Neustart reißt die Verbindung ab
    for (const w of [...this.wartende]) w.scheitert('getrennt');
    // Während des Ladens gehört der Abriss zum Ablauf.
    if (this.zustand !== 'laedt') this.setze('getrennt');
  }

  // --- Senden und Warten ---------------------------------------------------

  // Alles hintereinander, damit sich zwei Befehle nie vermischen.
  sende(bytes, { bestaetigt = false } = {}) {
    const auftrag = this.schreibkette.then(async () => {
      for (let i = 0; i < bytes.length; i += STUECK) {
        if (!this.kanal) throw new RoboterFehler('getrennt');
        const stueck = bytes.slice(i, i + STUECK);
        try {
          if (bestaetigt || !this.kanal.writeValueWithoutResponse) await this.kanal.writeValue(stueck);
          else await this.kanal.writeValueWithoutResponse(stueck);
        } catch (fehler) {
          this.protokolliere(`Senden: ${fehler.message}`);
          throw new RoboterFehler('getrennt');
        }
        await pause(STUECK_PAUSE);
      }
    });
    this.schreibkette = auftrag.catch(() => {});
    return auftrag;
  }

  warteAuf(passt, ms) {
    let w;
    const versprechen = new Promise((ok, nein) => {
      const fertig = (tue) => { clearTimeout(uhr); this.wartende.delete(w); tue(); };
      const uhr = setTimeout(() => w.scheitert('keine-antwort'), ms);
      w = {
        passt,
        klappt: (b) => fertig(() => ok(b)),
        scheitert: (grund) => fertig(() => nein(new RoboterFehler(grund))),
      };
      this.wartende.add(w);
    });
    versprechen.catch(() => {});
    return { versprechen, scheitert: (grund) => w.scheitert(grund) };
  }

  rahmenDa(b) {
    if (antwort.istBereit(b)) this.neustartGesehen = true;
    for (const w of [...this.wartende]) if (w.passt(b)) { w.klappt(b); return; }
  }

  textDa(b) {
    this.ausgabe = (this.ausgabe + new TextDecoder().decode(b)).slice(-200);
    if (/PYB:[^\n]*reboot/.test(this.ausgabe)) { this.neustartGesehen = true; this.ausgabe = ''; }
  }

  // Lässt den Roboter etwas ausrechnen oder tun und wartet, bis er fertig ist.
  async frage(ausdruck, ms = 3000) {
    this.nr = (this.nr % 0xfffe) + 1;
    const { nr } = this;
    const warten = this.warteAuf((b) => antwort.istSkript(b) && antwort.nr(b) === nr, ms);
    try {
      await this.sende(skript(ausdruck, AUSWERTEN, nr));
    } catch (fehler) {
      warten.scheitert('getrennt');
      throw fehler;
    }
    return antwort.wert(await warten.versprechen);
  }

  // --- Live fahren ---------------------------------------------------------

  // Jede Bewegung hat ein festes Ende. Reißt die Verbindung ab, bleibt der
  // Roboter danach von selbst stehen.
  fahre(cm, tempo) {
    const sekunden = Math.abs(cm) / (0.34 * tempo);
    return this.frage(`mbot2.straight(${cm},${tempo})`, 4000 + 2000 * sekunden);
  }

  drehe(grad, tempo) {
    return this.frage(`mbot2.turn(${grad},${tempo})`, 5000 + (Math.abs(grad) * 60 * 50) / tempo);
  }

  // Gibt zurück, ob er etwas gefunden hat.
  async fahreBis(ziel, tempo, abstand, signal) {
    const { sieht } = ZIEL[ziel];
    if (this.kann.fahre_bis) {
      const sekunden = SUCHWEITE / (0.34 * suchtempo(ziel, tempo));
      const gefunden = await this.frage(`cyberpi.fahre_bis("${sieht ?? 'wall'}",${tempo},${abstand})`, 5000 + 1500 * sekunden);
      if (typeof gefunden === 'boolean') return gefunden;
      this.kann.fahre_bis = false;
      this.protokolliere('fahre_bis: Ein Sensor antwortet nicht');
    }
    // Notlösung: kleine Stücke fahren und dazwischen über Bluetooth messen. Einfach losfahren
    // darf die App nicht: Reißt die Verbindung ab, hielte den Roboter niemand mehr an.
    const stueck = sieht ? 2 : 5;
    let frei = !sieht;
    for (let weg = 0; ; weg += stueck) {
      if (signal.aborted) throw new RoboterFehler('gestoppt');
      const x = await this.miss(messung(sieht));
      const da = sieht ? x > 1 : x > 0 && x < abstand + stueck / 2;
      if (da && frei) return true;
      frei ||= !da;
      if (weg >= SUCHWEITE) return false;
      await this.fahre(stueck, tempo);
    }
  }

  // Sieht er das gerade vor oder unter sich?
  async sieht(ziel, abstand) {
    const { sieht } = ZIEL[ziel];
    if (this.kann.sieht) {
      const da = await this.miss(`cyberpi.sieht("${sieht ?? 'wall'}",${abstand})`);
      if (typeof da === 'boolean') return da;
      this.kann.sieht = false;
      this.protokolliere('sieht: Ein Sensor antwortet nicht');
    }
    await pause(200); // Der Abstand kommt etwas verzögert.
    const x = await this.miss(messung(sieht));
    return sieht ? x > 1 : x > 0 && x < abstand;
  }

  akku() { return this.frage('cyberpi.get_battery()'); }

  // --- Licht, Ton und Sensoren ---------------------------------------------

  // Nach einem Fehler hört der Roboter nicht mehr zu, bis ihn jemand wieder in den
  // Live-Modus setzt. Darum hier nur Ausdrücke schicken, die sicher keinen auslösen.
  async wecke(ausdruck) {
    this.protokolliere(`Keine Antwort: ${ausdruck.slice(0, 60)}`);
    await this.sende(LIVE_MODUS);
    await pause(300);
  }

  // Bleibt Licht oder Ton aus, geht die Fahrt trotzdem weiter.
  async nebenbei(ausdruck, ms) {
    try { await this.frage(ausdruck, ms); } catch (fehler) {
      if (fehler.grund !== 'keine-antwort') throw fehler;
      await this.wecke(ausdruck);
    }
  }

  async miss(ausdruck, ms = this.zeiten.messen) {
    for (let versuch = 1; ; versuch++) {
      try { return await this.frage(ausdruck, ms); } catch (fehler) {
        if (fehler.grund !== 'keine-antwort' || versuch === 3) throw fehler;
        await this.wecke(ausdruck);
      }
    }
  }

  // Vor der Fahrt: Licht vom letzten Mal aus. Und was er dafür können muss, lernt er
  // jetzt. Mitten in der Fahrt würde er zum Beispiel das erste Klatschen verpassen.
  async bereite(programm) {
    if (this.leuchtet) await this.licht('aus');
    if (kommtVor(programm, (s) => ZEICHEN[s.zeichen]?.mal || OB[s.ob]?.mal)) await this.lerne('horche', HORCHE);
    if (kommtVor(programm, (s) => s.tut === 'fahre_bis')) await this.lerne('fahre_bis', FAHRE_BIS);
    if (kommtVor(programm, (s) => ZIEL[s.ob])) await this.lerne('sieht', SIEHT);
  }

  licht(farbe) {
    this.leuchtet = farbe !== 'aus';
    return this.nebenbei(`cyberpi.led.on(${LICHT[farbe].rgb})`, this.zeiten.messen);
  }

  ton(ton) {
    this.klingt = true;
    return this.nebenbei(`cyberpi.audio.play_until("${TON[ton].klang}")`, this.zeiten.ton);
  }

  // beiWert(0 bis 1, schon): wie nah der Sensor dran ist, 1 = das war es. schon: Hand oder
  // Finger sind noch vom letzten Mal da und müssen erst weg.
  async warteBis(zeichen, signal, beiWert = () => {}) {
    const { mal } = ZEICHEN[zeichen];
    if (mal) { await this.horche(mal, signal, beiWert); return; }
    const da = zeichen === 'hand'
      ? async (schon) => {
        const cm = await this.miss('cyberpi.ultrasonic2.get(1)');
        beiWert(cm > 0 ? Math.min(1, Math.max(0, (100 - cm) / (100 - HAND))) : 0, schon && cm > 0 && cm < HAND);
        return cm > 0 && cm < HAND;
      }
      : async (schon) => {
        const gedrueckt = await this.miss(KNUEPPEL);
        beiWert(0, schon && gedrueckt);
        return gedrueckt;
      };
    const bis = async (soll) => {
      while (Boolean(await da(!soll)) !== soll) {
        if (signal.aborted) throw new RoboterFehler('gestoppt');
        await pause(30);
      }
    };
    await bis(false); // wie im hochgeladenen Programm: erst loslassen, dann neu
    await bis(true);
  }

  // Bringt dem Roboter einmal je Verbindung eine Funktion bei, die er dann selbst ausführt.
  async lerne(name, code) {
    if (name in this.kann) return;
    this.nr = (this.nr % 0xfffe) + 1;
    const { nr } = this;
    const warten = this.warteAuf((b) => antwort.istSkript(b) && antwort.nr(b) === nr, this.zeiten.antwort);
    await this.sende(skript(`${code}try:\n    import cyberpi\n    cyberpi.${name} = ${name}\nexcept Exception:\n    pass\n`, AUSFUEHREN, nr));
    await warten.versprechen.catch((fehler) => { if (fehler.grund !== 'keine-antwort') throw fehler; });
    this.kann[name] = Boolean(await this.miss(`hasattr(cyberpi, "${name}")`));
    if (!this.kann[name]) this.protokolliere(`${name} klappt nur aus der Ferne`);
  }

  // Gibt zurück, wie oft es geklatscht hat. mal = 0: zählt bis zwei. Nach ms ohne
  // Klatschen ist Schluss.
  async horche(mal, signal, beiWert, ms = Infinity) {
    const anfang = Date.now();
    let ruhe = null, zahl = 0, leise = true, zuletzt = 0;
    for (;;) {
      if (signal.aborted) throw new RoboterFehler('gestoppt');
      const rest = ms - (Date.now() - anfang);
      if (!zahl && rest <= 0) return 0;
      if (this.kann.horche) {
        const fenster = Math.min(1200, rest);
        const [gehoert, hoch, still] = await this.miss(`cyberpi.horche(${mal}, ${fenster}, ${ruhe ?? 'None'})`, fenster + 5000);
        ruhe = still;
        const genug = gehoert >= (mal || 1);
        beiWert(genug ? 1 : Math.min(0.95, Math.max(0, (hoch - ruhe) / LAUT)));
        if (genug) return gehoert;
        continue;
      }
      // Notlösung: jede Messung einzeln über Bluetooth. Kurze Klatscher gehen dabei verloren.
      const x = await this.miss('cyberpi.get_loudness("maximum")');
      ruhe = Math.min(ruhe ?? 40, x);
      beiWert(Math.min(1, (x - ruhe) / LAUT));
      if (zahl && !mal && Date.now() - zuletzt > EINZELN) return zahl;
      if (zahl && Date.now() - zuletzt > 1500) zahl = 0;
      if (x < ruhe + 20) leise = true;
      else if (leise && x > ruhe + LAUT) {
        leise = false; zuletzt = Date.now();
        if (++zahl === (mal || 2)) return zahl;
      }
    }
  }

  // Erst "sofort", dann noch einmal normal, falls die Firmware "sofort" nicht kennt.
  async stoppe() {
    for (const w of [...this.wartende]) w.scheitert('gestoppt');
    if (!this.kanal || this.zustand === 'laedt') return;
    await this.sende(skript('mbot2.EM_stop("ALL")', SOFORT, 0));
    // Sonst sucht er mit stehenden Rädern weiter und nimmt so lange nichts Neues an.
    if (this.kann.fahre_bis) await this.sende(skript('setattr(cyberpi,"halt",True)', SOFORT, 0));
    await this.sende(skript('mbot2.EM_stop("ALL")', 0x00, 0));
    if (this.klingt) await this.sende(skript('cyberpi.audio.stop()', SOFORT, 0));
    if (this.leuchtet) await this.sende(skript('cyberpi.led.on(0,0,0)', 0x00, 0));
    this.klingt = this.leuchtet = false;
  }

  // --- Programm auf den Roboter laden --------------------------------------

  async bitte(bytes, passt) {
    for (let versuch = 1; versuch <= 3; versuch++) {
      const warten = this.warteAuf(passt, this.zeiten.antwort);
      try {
        // Manche Geräte verschlucken unbestätigte Pakete: beim dritten Mal bestätigt.
        await this.sende(bytes, { bestaetigt: versuch === 3 });
      } catch (fehler) {
        warten.scheitert('getrennt');
        throw fehler;
      }
      try {
        return await warten.versprechen;
      } catch (fehler) {
        if (fehler.grund !== 'keine-antwort') throw fehler;
        this.protokolliere(`Keine Antwort, Versuch ${versuch}`);
      }
    }
    throw new RoboterFehler('keine-antwort');
  }

  async bereiteVor() {
    await this.bitte(LADE_MODUS, antwort.istModus);
    for (const zeile of VORBEREITEN) await this.bitte(zeile, antwort.istSkript);
  }

  async wartetAufNeustart(ms) {
    const bis = Date.now() + ms;
    while (!this.neustartGesehen && Date.now() < bis) await pause(50);
    return this.neustartGesehen;
  }

  // Gibt zurück, ob der Neustart zu sehen war. Danach ist die Verbindung zu,
  // damit das geladene Programm ungestört läuft.
  async lade(quelltext, beiFortschritt = () => {}) {
    if (!this.verbunden) throw new RoboterFehler('getrennt');
    this.setze('laedt');
    try {
      const daten = auffuellen(quelltext);
      const teile = bloecke(daten);
      // mBlock schickt die Vorbereitung zweimal.
      await this.bereiteVor();
      await this.bereiteVor();
      await this.bitte(dateiKopf(daten), antwort.istDatei);
      for (const [i, [ab, stueck]] of teile.entries()) {
        await this.bitte(dateiBlock(ab, stueck), antwort.istDatei);
        beiFortschritt((i + 1) / teile.length);
      }
      // Erst ein Neustart ab hier lädt das neue Programm.
      this.neustartGesehen = false;
      try {
        await this.bereiteVor();
      } catch (fehler) {
        if (!this.neustartGesehen) throw fehler;
      }
      if (!(await this.wartetAufNeustart(this.zeiten.neustart)) && this.kanal) {
        await this.sende(NEUSTART).catch(() => {});
        await this.wartetAufNeustart(this.zeiten.neustartBefohlen);
      }
      return this.neustartGesehen;
    } finally {
      this.zustand = 'verbinde'; // damit schliesse() den Wechsel meldet
      this.schliesse();
    }
  }
}
