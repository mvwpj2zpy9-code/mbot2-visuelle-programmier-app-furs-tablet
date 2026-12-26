// Die Verbindung zum echten mBot2: verbinden, live fahren, Programm laden.

import {
  DIENST, SCHREIBEN, LESEN, LADE_MODUS, LIVE_MODUS, VORBEREITEN, NEUSTART,
  AUSWERTEN, AUSFUEHREN, SOFORT, APP, skript, lehre, strecke, rolle, drehung, dateiKopf, dateiBlock, auffuellen, bloecke, antwort, ja, Leser,
} from './protokoll.js';
import {
  AUGEN, BUNTE, LICHT, TON, ZEICHEN, ZIEL, OB, TEMPO, SUCHWEITE, FREI, LUECKE, DREHTEMPO, MS_PRO_GRAD, HAND, HANDWEIT, HANDSICHT, FOLGEZEIT, LAUT, EINZELN, KNUEPPEL,
  PIEPS, PIEPSWEITE, HORCHE, SIEHT, piepspause, suchtempo, kommtVor,
} from './programm.js';

const pause = (ms) => new Promise((ok) => setTimeout(ok, ms));

const FERN = 60; // cm: So weit fährt er höchstens, bis die App im Stand wieder nach der Wand schaut.

// Der Hand nach: Tempo mit festem Ende. Die Motorplatine hält nach ROLLT Millisekunden von selbst
// an, wenn nichts Neues kommt. Das sind höchstens 10 cm und nie mehr als zwei Drittel des Wegs zur
// Hand. Es ist derselbe Befehl, den mbot2.forward(tempo, sekunden) schickt, nur ohne dessen
// Warten: So bleibt der Roboter ansprechbar (Firmware 44.01.011).
const ROLLT = 600;
const HALT = 'mbot2.EM_stop("ALL")';
const KANN_ROLLEN = 'hasattr(getattr(mbot2,"starter_shield",0),"neurons_request")';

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
const VORNE = 'cyberpi.ultrasonic2.get(1)';
// Tempo setzen und dabei messen. Der Befehl ist lang, sieben Bluetooth-Pakete. Im Versuch bekommt
// er auf dem Roboter einen kurzen Namen, dann sind es zwei.
const rolleUndMiss = (tempo) => `(${rolle(tempo, ROLLT)},${VORNE})[1]`;
const KURZNAME = `setattr(mbot2,"rolle",lambda t:${rolleUndMiss('t')})`;
const pieps = (lang) => `cyberpi.audio.play_tone(${PIEPS.hoehe},${lang ? PIEPS.lang : PIEPS.kurz})`;
const messung = (farbe) => (!farbe ? VORNE
  : farbe === 'color' ? `max(map([${UNTEN} ${VIER}.count,${BUNTE}))`
    : `sum([${UNTEN}=="${farbe}" ${VIER})`);

// Was der Roboter selbst können muss, weil Bluetooth dafür zu langsam ist, und für welche Schritte
const LERNSTOFF = [
  ['horche', HORCHE, (s) => ZEICHEN[s.zeichen]?.mal || OB[s.ob]?.mal],
  ['sieht', SIEHT, (s) => ZIEL[s.ob]],
];

export class Roboter {
  // zustand: getrennt | verbinde | bereit | laedt
  constructor({ beiZustand = () => {}, protokolliere = () => {}, zeiten = {} } = {}) {
    this.beiZustand = beiZustand;
    this.protokolliere = protokolliere;
    this.zeiten = { antwort: 3000, neustart: 4000, neustartBefohlen: 6000, messen: 2000, ton: 12000, blick: 600, ...zeiten };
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
    this.versuch = false; // „schneller reagieren“, siehe direkt()
    this.versuchDrehen = false; // „flüssig drehen, bis frei ist“, siehe dreheMitBlick()
    this.unterwegs = null; // die Fahrt, die im Versuch gerade läuft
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
  async frage(ausdruck, ms = 3000, art = AUSWERTEN) {
    this.nr = (this.nr % 0xfffe) + 1;
    const { nr } = this;
    const warten = this.warteAuf((b) => antwort.istSkript(b) && antwort.nr(b) === nr, ms);
    try {
      await this.sende(skript(ausdruck, art, nr));
    } catch (fehler) {
      warten.scheitert('getrennt');
      throw fehler;
    }
    const b = await warten.versprechen, fehler = antwort.fehler(b);
    if (!fehler) return antwort.wert(b);
    this.protokolliere(`${fehler}: ${ausdruck.slice(0, 60)}`);
    throw Object.assign(new RoboterFehler('keine-antwort'), { genannt: fehler });
  }

  // --- Live fahren ---------------------------------------------------------

  // Live bewegen nur straight(), turn() und rolle() die Räder, im Versuch dazu strecke(): Der
  // Roboter kennt vorher das Ende und hält von selbst an, auch wenn die Verbindung abreißt oder ein
  // Sensor falsch misst. Einmal ließ die App ihn mit drive_speed() losfahren und das Ende selbst
  // messen. Am echten Roboter fuhr er damit gegen die Wand. test/ablauf.js lässt das nicht mehr zu.
  async fahre(cm, tempo) {
    if (await this.kannDirekt() && await this.direkt('straight', cm, tempo)) return;
    const sekunden = Math.abs(cm) / (0.34 * tempo);
    await this.frage(`mbot2.straight(${cm},${tempo})`, 4000 + 2000 * sekunden);
  }

  async drehe(grad, tempo) {
    if (await this.kannDirekt() && !this.kann.geeicht && await this.direkt('turn', grad, tempo)) return;
    await this.frage(`mbot2.turn(${grad},${tempo})`, 5000 + (Math.abs(grad) * 60 * 50) / tempo);
  }

  // --- Versuch „schneller reagieren“, am echten Roboter noch nicht geprüft und am Anfang aus ---

  // Nach straight() und turn() schläft der Roboter, bis die Fahrzeit um ist, auch wenn ihn jemand
  // früher anhält. So lange nimmt er nichts Normales an, nach Stopp also oft mehrere Sekunden.
  // Hier geht dieselbe Fahrt gleich an die Motorplatine, und die App wartet, bis sie zu Ende ist.
  async kannDirekt() {
    if (!this.versuch) return false;
    if (this.kann.direkt === undefined) {
      this.kann.direkt = ja(await this.miss(KANN_ROLLEN));
      // Hat jemand das Drehen in mBlock geeicht, rechnet turn() anders. Dann bleibt es dabei.
      const eicht = this.kann.direkt && ja(await this.miss('hasattr(mbot2,"_get_use_cail_para")'));
      this.kann.geeicht = eicht && await this.miss('mbot2._get_use_cail_para()') !== 0;
      this.protokolliere(`Versuch: ${this.kann.direkt ? `Fahrten gehen gleich an die Motoren${this.kann.geeicht ? ', das Drehen nicht, es ist geeicht' : ''}` : 'Der Motorbefehl fehlt, er fährt wie bisher'}`);
    }
    return this.kann.direkt;
  }

  // Gibt false zurück, wenn er den Befehl sicher nicht ausgeführt hat.
  async direkt(art, wieweit, tempo) {
    if (!wieweit) return true;
    const { befehl, ms } = strecke(art, wieweit, tempo), fahrt = this.unterwegs = { haelt: false, zuEnde() {} };
    try {
      // Normal, nicht SOFORT: Nur so nennt er einen Fehler beim Namen.
      await this.frage(befehl, this.zeiten.antwort);
      if (fahrt.haelt) return true;
      const ende = this.warteAuf(() => false, ms + 20); // So lange schläft auch straight().
      fahrt.zuEnde = () => ende.scheitert('keine-antwort');
      await ende.versprechen.catch((fehler) => { if (fehler.grund !== 'keine-antwort') throw fehler; });
      return true;
    } catch (fehler) {
      if (!fehler.genannt) throw fehler;
      this.kann.direkt = false;
      await this.wecke(befehl);
      this.protokolliere('Versuch klappt nicht. Ab jetzt wieder wie bisher.');
      return false;
    } finally {
      this.unterwegs = null;
    }
  }

  // Hält mitten in der Fahrt an. Im Versuch ist sie damit vorbei, sonst schläft er noch zu Ende.
  async halteFrueher() {
    await this.sende(skript(HALT, SOFORT, 0));
    if (!this.unterwegs) return;
    await pause(200); // Bis dahin steht er.
    if (this.unterwegs) { this.unterwegs.haelt = true; this.unterwegs.zuEnde(); }
  }

  // Ein Stück mit festem Ende. Solange er fährt, fragt die App an der Warteschlange vorbei nach dem
  // Abstand, piept dazu und hält früher an, wenn etwas im Weg ist. Sein Python wartet beim Fahren
  // nur, darum kommt das durch: Am echten Roboter (44.01.011) kam etwa alle 0,1 Sekunden ein
  // frischer Abstand. Nichts Normales dazwischen schicken: Das hinge in der Schlange fest und mit
  // ihm alles danach, auch Stopp.
  async fahreMitBlick(cm, tempo, abstand, piept) {
    await this.kannDirekt(); // vorher, damit ein früher Halt nie vor der Fahrt ankommt
    const werte = [], zeiten = [], haelt = abstand + 2;
    let faehrt = true, toene = 0, stumm = 0, frueher = false;
    const fahrt = this.fahre(cm, tempo).finally(() => { faehrt = false; });
    fahrt.catch(() => {}); // Bei Stopp scheitert vielleicht zuerst die Messung.
    while (faehrt && !frueher && stumm < 2) {
      try {
        const los = Date.now(), x = await this.frage(VORNE, this.zeiten.blick, SOFORT);
        zeiten.push(Date.now() - los);
        werte.push(x);
        if (!faehrt) break;
        frueher = x > 0 && x < haelt;
        if (frueher) await this.halteFrueher();
        else if (piept && x > 0 && this.piepDran(x - abstand)) {
          this.piep = Date.now();
          await this.frage(pieps(), this.zeiten.blick, SOFORT);
          toene++;
        }
        stumm = 0;
        await pause(20);
      } catch (fehler) {
        if (fehler.grund !== 'keine-antwort') throw fehler;
        stumm++;
      }
    }
    await fahrt; // Ohne den Versuch antwortet er auch nach dem frühen Halt erst, wenn die Fahrzeit um wäre.
    const mittel = Math.round(zeiten.reduce((a, b) => a + b, 0) / zeiten.length);
    this.protokolliere(`Flüssig ${cm} cm: ${werte.length} Messungen${werte.length ? ` in je ${mittel} ms, Abstand ${werte.join(' ')}` : ''}, ${toene} Pieptöne${frueher ? ', früher angehalten' : ''}`);
    if (stumm < 2) return;
    this.kann.blick = false;
    this.protokolliere('Flüssig klappt nicht: Beim Fahren antwortet er nicht. Ab jetzt in Stücken.');
  }

  // Wie viel ist vorne frei? Ab und zu fehlt dem echten Sensor ein Echo, dann sagt er 300, auch
  // direkt vor der Wand. „Nichts da“ gilt darum erst, wenn er es dreimal hintereinander sagt.
  async vorne() {
    for (let mal = 1; ; mal++) {
      const x = await this.miss(VORNE);
      if (x > 0 && x < 300 || mal === 3) return x;
      await pause(100); // So oft kommt etwa ein neuer Wert.
    }
  }

  // Gibt zurück, ob er etwas gefunden hat.
  async fahreBis(ziel, tempo, abstand, signal, piept) {
    const { sieht } = ZIEL[ziel];
    this.klingt ||= Boolean(piept);
    // Im Stand messen und dann ein Stück fahren. Wie weit die Wand weg ist, weiß er und fährt
    // am Stück hin. Eine Linie ist nur 2 cm breit, die sucht er alle 2 cm. Farben sucht er beim
    // Fahren und nur dann in Stücken, wenn das nicht klappt.
    let frei = !sieht, weg = 0;
    if (sieht && ziel !== 'linie' && this.kann.farbe !== false) {
      const fahrt = await this.rolleZurFarbe(ziel, tempo, abstand, signal, piept);
      if (fahrt.da !== undefined) return fahrt.da;
      weg = fahrt.weg;
      this.kann.farbe = false;
      this.protokolliere('Flüssig bis zur Farbe klappt nicht. Ab jetzt wieder in Stücken.');
    }
    for (let stueck; ; weg += stueck) {
      if (weg && !sieht) await pause(200); // Der Abstand kommt etwas verzögert.
      if (signal.aborted) throw new RoboterFehler('gestoppt');
      const x = await (sieht ? this.miss(messung(sieht)) : this.vorne());
      const da = sieht ? x > 1 : x > 0 && x < abstand + 2;
      if (piept) {
        const vorne = sieht ? await this.miss(VORNE) : x;
        if (da && frei && !sieht) await this.piepse(0, true);
        else if (vorne > 0) await this.piepse(vorne - abstand);
      }
      if (da && frei) return true;
      frei ||= !da;
      if (weg >= SUCHWEITE) return false;
      const blick = !sieht && this.kann.blick !== false;
      stueck = sieht ? 2 : Math.min(piept && !blick ? 10 : FERN, // Sonst piept er nur zwischen den Stücken.
        SUCHWEITE - weg, x > 0 ? Math.round(x - abstand) : FERN);
      await (blick ? this.fahreMitBlick(stueck, tempo, abstand, piept) : this.fahre(stueck, tempo));
    }
  }

  // Er rollt wie beim Folgen: Jedes Tempo endet nach ROLLT Millisekunden von selbst, und die App
  // schickt es rechtzeitig neu und fragt dabei nach der Farbe. Beim ersten Treffer hält er und
  // sieht im Stand nach. So zählt ein einzelner falscher Wert nicht, und er steht auf dem Papier.
  // Am echten Roboter geprüft (44.01.011, bis Rot). Kommt nichts, ist nach SUCHWEITE Schluss.
  // Gibt { da } zurück oder, wenn es so nicht geht, nur { weg } bis hierher.
  async rolleZurFarbe(ziel, tempo, abstand, signal, piept) {
    const farbe = messung(ZIEL[ziel].sieht), werte = [], anfang = Date.now();
    const kann = await this.miss(KANN_ROLLEN).catch((fehler) => { if (fehler.grund !== 'keine-antwort') throw fehler; });
    if (!ja(kann)) { this.protokolliere(`Motorbefehl für flüssig fehlt, Antwort: ${kann}`); return { weg: 0 }; }
    let kurz = await this.kannFarbeKurz(farbe);
    // Steht er schon auf der Farbe, muss er erst herunter.
    let frei = await this.miss(farbe) < 2, leer = 0, weg = 0, runde = 0, stumm = 0, daneben = 0, rollt = 0, zeit = 0, v = 0, ende = 'nichts gefunden';
    // Was er gefahren ist, seit das letzte Tempo galt
    const zaehle = () => { const jetzt = Date.now(); weg += rollt && 0.34 * v * Math.min(ROLLT, jetzt - rollt) / 1000; rollt = 0; };
    try {
      while (weg < SUCHWEITE) {
        if (signal.aborted) { ende = 'Stopp'; throw new RoboterFehler('gestoppt'); }
        // Der lange Befehl braucht länger, also langsam. Und mit Piepser fragt er öfter etwas anderes.
        const neu = suchtempo(ziel, kurz ? tempo : TEMPO.langsam, piept), los = Date.now();
        let x;
        try {
          zaehle();
          [v, rollt] = [neu, los];
          x = await this.frage(kurz ? `(mbot2.los(${v}),mbot2.unten())[1]` : `(${rolle(v, ROLLT)},${farbe})[1]`, this.zeiten.blick, SOFORT);
          stumm = Math.max(0, stumm - 0.1); // Auch jedes zweite Mal ist zu selten.
        } catch (fehler) {
          if (fehler.grund !== 'keine-antwort') throw fehler;
          if (kurz) {
            kurz = this.kann.farbeKurz = false;
            this.protokolliere('Der kurze Name für die Farbe klappt nicht, weiter mit dem langen Befehl.');
          } else if (++stumm >= 2) {
            ende = 'er antwortet nicht';
            zaehle();
            // Bei „sofort“ verschweigt er Fehler. Normal gefragt, nennt er den Grund.
            await this.sende(skript(HALT, SOFORT, 0));
            await this.nebenbei(farbe, this.zeiten.messen);
            return { weg };
          }
          continue;
        }
        zeit += Date.now() - los;
        werte.push(x);
        leer = x > 1 ? 0 : leer + 1;
        if (x > 1 && frei) {
          zaehle();
          await this.sende(skript(HALT, SOFORT, 0));
          await pause(250); // Bis dahin steht er.
          const steht = await this.miss(farbe);
          werte.push(`(${steht})`);
          if (steht > 1) { ende = 'steht darauf'; return { da: true }; }
          daneben++;
        }
        frei ||= leer > 1;
        if (piept && ++runde % 2) {
          const vorne = await this.frage(VORNE, this.zeiten.blick, SOFORT).catch((fehler) => { if (fehler.grund !== 'keine-antwort') throw fehler; return 0; });
          if (vorne > 0 && this.piepDran(vorne - abstand)) {
            this.piep = Date.now();
            await this.frage(pieps(), this.zeiten.blick, SOFORT).catch((fehler) => { if (fehler.grund !== 'keine-antwort') throw fehler; });
          }
        }
        await pause(5);
      }
      return { da: false };
    } finally {
      await this.sende(skript(HALT, SOFORT, 0)).catch(() => {});
      zaehle();
      const zahl = werte.filter(Number.isFinite).length;
      this.protokolliere(`Flüssig bis ${ZIEL[ziel].wort}: ${zahl} Messungen in je ${Math.round(zeit / (zahl || 1))} ms, Tempo ${v}, ${Math.round(weg)} cm in ${((Date.now() - anfang) / 1000).toFixed(1)} s, ${kurz ? 'kurzer' : 'langer'} Befehl, ${ende}${daneben ? `, ${daneben}-mal umsonst angehalten` : ''}. Sensoren mit der Farbe ${werte.slice(-60).join(' ')}`);
    }
  }

  // Tempo und Farbe bekommen auf dem Roboter kurze Namen: drei Bluetooth-Pakete statt bis zu zwölf.
  // Ob sie sitzen, prüft er im Stand.
  async kannFarbeKurz(farbe) {
    if (this.kann.farbeKurz === false) return false;
    for (const name of [`setattr(mbot2,"los",lambda t:${rolle('t', ROLLT)})`, `setattr(mbot2,"unten",lambda:${farbe})`]) await this.nebenbei(name, this.zeiten.antwort);
    let x;
    if (ja(await this.miss('hasattr(mbot2,"los")and hasattr(mbot2,"unten")'))) {
      try { x = await this.frage('mbot2.unten()', this.zeiten.messen); } catch (fehler) {
        if (fehler.grund !== 'keine-antwort') throw fehler;
        await this.wecke('mbot2.unten()');
      }
    }
    const sitzt = Number.isFinite(x);
    if (this.kann.farbeKurz !== sitzt) this.protokolliere(`Die kurzen Namen für die Farbe ${sitzt ? 'sitzen' : 'klappen nicht'}`);
    this.kann.farbeKurz = sitzt;
    return sitzt;
  }

  // Dreht sich, bis vorne Platz ist. sinn: 1 nach rechts, -1 nach links
  async dreheBis(sinn, signal) {
    let weg = 0;
    if (this.versuchDrehen && this.kann.drehen !== false) {
      const fahrt = await this.dreheMitBlick(sinn, signal);
      if (fahrt.da !== undefined) return fahrt.da;
      weg = fahrt.weg;
      this.kann.drehen = false;
      this.protokolliere('Versuch: Flüssig drehen klappt nicht. Ab jetzt wieder in Schritten.');
    }
    // In Schritten einmal herum, bis zwei Messungen hintereinander frei sind
    for (let schritte = Math.min(12, Math.floor(weg / 30)), offen = 1; ; schritte++) {
      if (schritte) await pause(200);
      if (signal.aborted) throw new RoboterFehler('gestoppt');
      const x = await this.miss(VORNE);
      offen = x > 0 && x < FREI ? 0 : offen + 1;
      if (offen > 1) return true;
      if (schritte === 12) return false;
      await this.drehe(30 * sinn, TEMPO.langsam);
    }
  }

  // Versuch „flüssig drehen, bis frei ist“, am echten Roboter noch nicht geprüft und am Anfang aus.
  // Wie bei der Farbe endet jedes Tempo von selbst, und die App erneuert es und misst dabei. Frei
  // ist es wie im hochgeladenen Programm erst, wenn LUECKE Grad lang nichts im Weg war. Wie weit er
  // sich gedreht hat, schätzt sie aus der Zeit. Am Ende sieht er im Stand nach. Gibt { da } zurück
  // oder, wenn es so nicht geht, nur { weg }: so viele Grad hat er sich schon umgesehen.
  async dreheMitBlick(sinn, signal) {
    const kann = await this.miss(KANN_ROLLEN).catch((fehler) => { if (fehler.grund !== 'keine-antwort') throw fehler; });
    if (!ja(kann)) { this.protokolliere(`Motorbefehl für flüssig fehlt, Antwort: ${kann}`); return { weg: 0 }; }
    const eng = (x) => x > 0 && x < FREI, befehl = (tempo) => `(${drehung(sinn, tempo, ROLLT)},${VORNE})[1]`;
    let vorher = await this.vorne();
    if (!eng(vorher)) { this.protokolliere(`Versuch: flüssig drehen: Es war schon frei, ${vorher} cm`); return { da: true }; }
    const werte = [], anfang = Date.now();
    // zuletzt: bei wie viel Grad noch etwas im Weg war, frei: wie viele Messungen seitdem
    let grad = 0, dreht = 0, zuletzt = 0, frei = 0, frisch = anfang, stumm = 0, daneben = 0, ende = 'nirgends Platz';
    const winkel = () => grad + (dreht && Math.min(ROLLT, Date.now() - dreht) / MS_PRO_GRAD);
    const halt = async () => { grad = winkel(); dreht = 0; await this.sende(skript(HALT, SOFORT, 0)); };
    try {
      while (grad < 360 + LUECKE) {
        if (signal.aborted) { ende = 'Stopp'; throw new RoboterFehler('gestoppt'); }
        grad = winkel();
        dreht = Date.now();
        let x;
        try {
          x = await this.frage(befehl(DREHTEMPO), this.zeiten.blick, SOFORT);
          stumm = Math.max(0, stumm - 0.1);
        } catch (fehler) {
          if (fehler.grund !== 'keine-antwort') throw fehler;
          if (++stumm < 2) continue;
          ende = 'er antwortet nicht';
          await halt();
          // Bei „sofort“ verschweigt er Fehler. Normal gefragt, nennt er den Grund. Tempo 0: Er steht.
          await this.nebenbei(befehl(0), this.zeiten.messen);
          return { weg: grad };
        }
        werte.push(x);
        // Dreht er sich und bleibt der Abstand dabei aufs Zehntel gleich, hängt der Sensor.
        if (!eng(x) || x !== vorher) frisch = Date.now();
        vorher = x;
        if (Date.now() - frisch > 1500) { ende = 'der Abstand hängt'; return { weg: 0 }; }
        if (eng(x)) { zuletzt = winkel(); frei = 0; } else frei++;
        if (frei > 2 && winkel() - zuletzt >= LUECKE) {
          await halt();
          await pause(250); // Bis dahin steht er.
          const steht = await this.miss(VORNE);
          werte.push(`(${steht})`);
          if (!eng(steht)) { ende = 'vorne ist frei'; return { da: true }; }
          daneben++;
          zuletzt = grad;
          frei = 0;
        }
        await pause(5);
      }
      return { da: false };
    } finally {
      await halt().catch(() => {});
      const zahl = werte.filter(Number.isFinite).length, dauer = Date.now() - anfang;
      this.protokolliere(`Versuch: flüssig drehen: ${zahl} Messungen in je ${Math.round(dauer / (zahl || 1))} ms, etwa ${Math.round(grad)} Grad in ${(dauer / 1000).toFixed(1)} s, ${ende}${daneben ? `, ${daneben}-mal umsonst angehalten` : ''}. Abstand ${werte.slice(0, 60).join(' ')}`);
    }
  }

  // Je weiter die Hand weg ist, desto schneller fährt er. Die App misst und schickt das passende
  // Tempo hinterher, bevor das letzte zu Ende ist. Am echten Roboter geprüft (44.01.011: flüssig,
  // von 7 bis 50 vorwärts und bis 50 rückwärts). Gibt false zurück, wenn es so nicht geht.
  async folgeMitBlick(signal, piept) {
    const kann = await this.miss(KANN_ROLLEN).catch((fehler) => { if (fehler.grund !== 'keine-antwort') throw fehler; });
    if (!ja(kann)) { this.protokolliere(`Motorbefehl für flüssig fehlt, Antwort: ${kann}`); return false; }
    let kurz = this.versuch && await this.kannKurz();
    const anfang = Date.now(), werte = [];
    let tempo = 0, neu = 0, davor = 0, gesehen = anfang, zuletzt = 99, vorher = 0, frisch = anfang, stumm = 0, fehlt = 0, grund = '';
    try {
      while (Date.now() - anfang < FOLGEZEIT * 1000) {
        if (signal.aborted) throw new RoboterFehler('gestoppt');
        // Zwischen vor und zurück bleibt er einmal stehen.
        if (neu * tempo < 0) neu = 0;
        // Das Tempo jedes Mal neu, auch das gleiche: So bleibt Zeit, falls das Tablett kurz stockt.
        const befehl = neu ? (kurz ? `mbot2.rolle(${neu})` : rolleUndMiss(neu)) : tempo ? `(${HALT},${VORNE})[1]` : VORNE;
        tempo = neu;
        let x;
        try {
          x = await this.frage(befehl, this.zeiten.blick, SOFORT);
          stumm = Math.max(0, stumm - 0.1);
        } catch (fehler) {
          if (fehler.grund !== 'keine-antwort') throw fehler;
          if (kurz) {
            kurz = this.kann.kurz = false;
            this.protokolliere('Versuch: Der kurze Name klappt nicht, weiter mit dem langen Befehl.');
            continue;
          }
          if (++stumm < 2) continue;
          grund = 'er antwortet nicht';
          // Bei „sofort“ verschweigt er Fehler. Normal gefragt, nennt er den Grund. Tempo 0: Er steht.
          await this.nebenbei(rolleUndMiss(0), this.zeiten.messen);
          return false;
        }
        werte.push(`${x}/${tempo}`);
        // Dieselben Regeln wie FOLGE im hochgeladenen Programm, nur nicht ganz so schnell. Und
        // vorwärts zählt der nähere der letzten zwei Werte: Am echten Roboter kam einmal 22, 29, 7.
        // Auf die 29 gab er Gas, obwohl die Hand schon fast da war. Bremsen darf er sofort.
        const da = x > 0 && x < HANDSICHT, weg = da ? 0 : Date.now() - gesehen;
        const cm = (x > HANDWEIT ? Math.max(HANDWEIT, Math.min(x, davor)) : x) - HANDWEIT;
        if (da) davor = x;
        fehlt = da ? 0 : fehlt + 1;
        // Fährt er und bleibt der Abstand dabei aufs Zehntel gleich, hängt der Sensor.
        if (!tempo || !da || x !== vorher) frisch = Date.now();
        vorher = x;
        if (Date.now() - frisch > 1000) { grund = 'der Abstand hängt'; return true; }
        if (da) {
          gesehen = Date.now();
          zuletzt = x;
          neu = Math.abs(cm) > 2 ? Math.max(-TEMPO.normal, Math.min(TEMPO.normal, Math.round(cm * (cm > 0 ? 3 : 6)))) : 0;
          if (piept && this.piepDran((x - 5) * 2)) {
            this.piep = Date.now();
            await this.frage(pieps(), this.zeiten.blick, SOFORT).catch((fehler) => { if (fehler.grund !== 'keine-antwort') throw fehler; });
          }
        } else if (zuletzt < 9 && weg < 600) neu = -TEMPO.normal; // so nah, dass er sie nicht mehr sieht
        else if (weg > 1500) return true;
        else if (weg > 200 && fehlt > 1) neu = 0; // Fehlt nur ein Wert, fährt er weiter.
        await pause(20);
      }
      return true;
    } finally {
      await this.sende(skript(HALT, SOFORT, 0)).catch(() => {});
      const mittel = Math.round((Date.now() - anfang) / (werte.length || 1));
      this.protokolliere(`Flüssig der Hand nach: ${werte.length} Messungen in je ${mittel} ms${grund && `, ${grund}`}. Abstand/Tempo ${werte.slice(0, 60).join(' ')}`);
    }
  }

  // Im Versuch: Der lange Motorbefehl bekommt auf dem Roboter einen kurzen Namen.
  async kannKurz() {
    if (this.kann.kurz === undefined) {
      await this.nebenbei(KURZNAME, this.zeiten.antwort);
      this.kann.kurz = ja(await this.miss('hasattr(mbot2,"rolle")'));
      this.protokolliere(`Versuch: Der kurze Name für das Tempo ${this.kann.kurz ? 'sitzt' : 'klappt nicht'}`);
    }
    return this.kann.kurz;
  }

  // Folgt der Hand, bis sie weg ist.
  async folge(signal, piept) {
    this.klingt ||= Boolean(piept);
    if (this.kann.rollen !== false) {
      if (await this.folgeMitBlick(signal, piept)) return;
      this.kann.rollen = false;
      this.protokolliere('Flüssig der Hand nach klappt nicht. Ab jetzt wieder in Stücken.');
    }
    // Messen und in kleinen Stücken hinterher
    const anfang = Date.now();
    for (let weg = 0; weg < 4 && Date.now() - anfang < FOLGEZEIT * 1000;) {
      if (signal.aborted) throw new RoboterFehler('gestoppt');
      const x = await this.miss(VORNE), da = x > 0 && x < HANDSICHT;
      weg = da ? 0 : weg + 1;
      if (piept && da) await this.piepse((x - 5) * 2);
      const cm = da ? Math.max(-5, Math.min(10, Math.round(x - HANDWEIT))) : 0;
      if (Math.abs(cm) > 2) await this.fahre(cm, TEMPO.normal);
      else await pause(250);
    }
  }

  // Beim Einschalten piept er einmal: So hört man gleich, ob es geht.
  async schalte(an) {
    if (!an) return;
    this.klingt = true;
    await this.piepse(0);
  }

  // Ein Piep, mit denselben Pausen wie PIEPSE im hochgeladenen Programm
  async piepse(cm, lang = false) {
    if (!lang && !this.piepDran(cm)) return;
    await this.nebenbei(pieps(lang), this.zeiten.ton);
    this.piep = Date.now();
  }

  piepDran(cm) { return cm <= PIEPSWEITE && Date.now() - (this.piep ?? 0) >= piepspause(cm); }

  // Sieht er das gerade vor oder unter sich?
  async sieht(ziel, abstand) {
    const { sieht } = ZIEL[ziel];
    if (this.kann.sieht) {
      const da = await this.miss(`${APP}["sieht"]("${sieht ?? 'wall'}",${abstand},cyberpi)`);
      if (typeof da === 'boolean') return da;
      await this.verlerne('sieht');
    }
    await pause(200); // Der Abstand kommt etwas verzögert.
    const x = await (sieht ? this.miss(messung(sieht)) : this.vorne());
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
  async nebenbei(ausdruck, ms, art) {
    try { await this.frage(ausdruck, ms, art); } catch (fehler) {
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
  async bereite(programm, beiLernen = () => {}) {
    if (this.leuchtet) await this.licht('aus');
    const neu = LERNSTOFF.filter(([name, , braucht]) => !(name in this.kann) && kommtVor(programm, braucht));
    if (neu.length) beiLernen();
    for (const [name, code] of neu) await this.lerne(name, code);
  }

  licht(farbe) {
    this.leuchtet = farbe !== 'aus';
    return this.nebenbei(`cyberpi.led.on(${LICHT[farbe].rgb})`, this.zeiten.messen);
  }

  ton(ton) {
    this.klingt = true;
    return this.nebenbei(`cyberpi.audio.play_until("${TON[ton].klang}")`, this.zeiten.ton);
  }

  // Der Roboter antwortet erst, wenn die Augen fertig sind.
  augen(augen) {
    return this.nebenbei(`cyberpi.ultrasonic2.play("${AUGEN[augen].effekt}")`, this.zeiten.ton);
  }

  // beiWert(0 bis 1, schon): wie nah der Sensor dran ist, 1 = das war es. schon: Hand oder
  // Finger sind noch vom letzten Mal da und müssen erst weg. gleich: Das ist nicht nötig.
  async warteBis(zeichen, signal, beiWert = () => {}, gleich = false) {
    const { mal } = ZEICHEN[zeichen];
    if (mal) { await this.horche(mal, signal, beiWert); return; }
    const da = zeichen === 'hand'
      ? async (schon) => {
        const cm = await this.miss(VORNE);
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
    if (!gleich) await bis(false); // wie im hochgeladenen Programm: erst loslassen, dann neu
    await bis(true);
  }

  // Bringt dem Roboter einmal je Verbindung eine Funktion bei, die er dann selbst ausführt.
  async lerne(name, code) {
    const { stuecke, baue } = lehre(code), anfang = Date.now();
    let gemerkt;
    try {
      for (const stueck of stuecke) await this.miss(stueck);
      // Nicht jede Firmware kennt beide Arten.
      for (const art of [AUSFUEHREN, AUSWERTEN]) {
        await this.nebenbei(baue, this.zeiten.antwort, art);
        // 44.01.011 sagt hier 1 statt True und gilt darum als „nicht gelernt“: Dann horcht und misst
        // die App aus der Ferne. Genau so ist es am echten Roboter bestätigt. Mit ja() liefe dort
        // zum ersten Mal die gelernte Funktion, also erst als Versuch, nicht nebenbei.
        gemerkt = await this.miss(`"${name}" in ${APP}`);
        this.kann[name] = gemerkt === true;
        if (this.kann[name]) break;
      }
    } catch (fehler) {
      if (fehler.grund !== 'keine-antwort') throw fehler;
      await this.wecke(name);
      this.kann = { ...Object.fromEntries(LERNSTOFF.map(([n]) => [n, false])), ...this.kann }; // Die anderen kämen auch nicht an.
    }
    this.protokolliere(this.kann[name] ? `${name} gelernt in ${Date.now() - anfang} ms` : `${name} klappt nur aus der Ferne (Antwort: ${gemerkt ?? 'keine'})`);
  }

  async verlerne(name) {
    this.kann[name] = false;
    this.protokolliere(`${name} klappt nicht: ${await this.miss(`${APP}.get("fehler")`)}`);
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
        const [gehoert, hoch, still] = await this.miss(`${APP}["horche"](${mal}, ${fenster}, ${ruhe ?? 'None'})`, fenster + 5000);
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
    await this.sende(skript(HALT, SOFORT, 0));
    await this.sende(skript(HALT, 0x00, 0));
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

  // Hat in der App gerade keinen Knopf, siehe CLAUDE.md unter „Hochladen“.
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
