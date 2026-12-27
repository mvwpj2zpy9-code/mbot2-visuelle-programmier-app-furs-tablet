// Die Verbindung zum echten mBot2: verbinden, live fahren, Programm laden.

import {
  DIENST, SCHREIBEN, LESEN, LADE_MODUS, LIVE_MODUS, VORBEREITEN, NEUSTART,
  AUSWERTEN, AUSFUEHREN, SOFORT, APP, skript, lehre, strecke, geschafft, rolle, drehung, dateiKopf, dateiBlock, auffuellen, bloecke, antwort, ja, Leser,
} from './protokoll.js';
import {
  AUGEN, BUNTE, LICHT, TON, ZEICHEN, ZIEL, OB, TEMPO, SUCHWEITE, FREI, LUECKE, DREHTEMPO, MS_PRO_GRAD, HAND, HANDWEIT, HANDSICHT, FOLGEZEIT, LAUT, EINZELN, KNUEPPEL,
  PIEPS, PIEPSWEITE, HORCHE, SIEHT, piepspause, suchtempo, tempoNachAbstand, kommtVor,
} from './programm.js';

const pause = (ms) => new Promise((ok) => setTimeout(ok, ms));

const FERN = 60; // cm: So weit fährt er höchstens ohne frischen Blick nach vorne.

// Der Hand nach: Tempo mit festem Ende. Die Motorplatine hält nach ROLLT Millisekunden von selbst
// an, wenn nichts Neues kommt. Das sind höchstens 10 cm und nie mehr als zwei Drittel des Wegs zur
// Hand. Es ist derselbe Befehl, den mbot2.forward(tempo, sekunden) schickt, nur ohne dessen
// Warten: So bleibt der Roboter ansprechbar (Firmware 44.01.011).
const ROLLT = 600;
const HALT = 'mbot2.EM_stop("ALL")';
const KANN_ROLLEN = 'hasattr(getattr(mbot2,"starter_shield",0),"neurons_request")';

// 20 Bytes passen immer in ein Bluetooth-Paket.
const STUECK = 20;
export const STUECK_PAUSE = 8;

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
// Jeder Befehl, der die Räder bewegt
const BEWEGT = /"car_|mbot2\.(straight|turn)\(/;
// Tempo setzen und dabei messen
const rolleUndMiss = (tempo) => `(${rolle(tempo, ROLLT)},${VORNE})[1]`;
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
  // beiPaket(wohin, bytes): für den Mitschnitt, „>“ hinaus, „<“ herein und „=“ alles draußen
  constructor({ beiZustand = () => {}, protokolliere = () => {}, beiPaket = () => {}, zeiten = {} } = {}) {
    this.beiZustand = beiZustand;
    this.protokolliere = protokolliere;
    this.beiPaket = beiPaket;
    this.zeiten = { antwort: 3000, neustart: 4000, neustartBefohlen: 6000, messen: 2000, ton: 12000, blick: 600, ...zeiten };
    this.zustand = 'getrennt';
    this.geraet = null;
    this.kanal = null;
    this.wartende = new Set();
    this.schreibkette = Promise.resolve();
    this.nr = 0;
    this.gefragt = ''; // das Letzte, wenn eine Antwort ausbleibt
    this.ausgabe = '';
    this.neustartGesehen = false;
    this.leuchtet = this.klingt = false; // muss Stopp auch das beenden?
    this.kann = {}; // was die App ihm schon beigebracht hat, false: klappt bei ihm nicht
    this.unterwegs = null; // die Fahrt, die gerade läuft, siehe direkt()
    this.gestoppt = false; // Nach Stopp bewegt ihn bis zum nächsten Start kein Befehl mehr, siehe frage().
    this.versuch = false; // „in einem Zug bis zur Wand“, siehe fahreBis()
  }

  static get moeglich() { return Boolean(globalThis.navigator?.bluetooth?.requestDevice); }

  get verbunden() { return this.zustand === 'bereit'; }

  // Was die App von der letzten Fahrt noch weiß. Zum Nachspielen muss es dasselbe sein.
  stand() {
    const { nr, kann, klingt, leuchtet, versuch, da, still } = this;
    return { nr, kann: { ...kann }, klingt, leuchtet, versuch, da, still };
  }

  // Der Mitschnitt darf eine Fahrt nie aufhalten, auch nicht, wenn in ihm etwas schiefgeht.
  schneideMit(wohin, bytes) { try { this.beiPaket(wohin, bytes); } catch { /* dann fehlt eine Zeile */ } }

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
          const v = e.target.value, bytes = new Uint8Array(v.buffer, v.byteOffset, v.byteLength);
          this.schneideMit('<', bytes);
          leser.fuettern(bytes);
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
    this.wand = null;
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
        this.schneideMit('>', stueck);
        try {
          if (bestaetigt || !this.kanal.writeValueWithoutResponse) await this.kanal.writeValue(stueck);
          else await this.kanal.writeValueWithoutResponse(stueck);
        } catch (fehler) {
          this.protokolliere(`Senden: ${fehler.message}`);
          throw new RoboterFehler('getrennt');
        }
        await pause(STUECK_PAUSE);
      }
      this.schneideMit('=', []);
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
    // Stopp trifft das Programm irgendwo, auch in einer Pause zwischen Messen und Fahren. Hier kommt jede Fahrt vorbei.
    if (BEWEGT.test(ausdruck)) {
      if (this.gestoppt) throw new RoboterFehler('gestoppt');
      this.still = this.da = null; // Ab jetzt steht er nicht mehr still.
    }
    this.nr = (this.nr % 0xfffe) + 1;
    const { nr } = this;
    this.gefragt = ausdruck;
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

  // Live bewegen nur strecke(), rolle(), drehung(), straight() und turn() die Räder: Der
  // Roboter kennt vorher das Ende und hält von selbst an, auch wenn die Verbindung abreißt oder ein
  // Sensor falsch misst. Einmal ließ die App ihn mit drive_speed() losfahren und das Ende selbst
  // messen. Am echten Roboter fuhr er damit gegen die Wand. test/ablauf.js lässt das nicht mehr zu.
  async fahre(cm, tempo) {
    this.sah = null;
    if (cm > 0) this.rueckt(cm); // schon vorher, falls jemand unterwegs Stopp drückt
    if (!await this.kannDirekt() || !await this.direkt('straight', cm, tempo)) {
      const sekunden = Math.abs(cm) / (0.34 * tempo);
      await this.frage(`mbot2.straight(${cm},${tempo})`, 4000 + 2000 * sekunden);
    }
    if (cm < 0) this.rueckt(cm);
  }

  // Er kommt der Wand, die er zuletzt sah, um so viele cm näher.
  rueckt(cm) { if (this.wand) this.wand = { ...this.wand, x: this.wand.x - cm, gesagt: false }; }

  async drehe(grad, tempo) {
    this.sah = this.wand = null;
    if (!await this.kannDirekt() || this.kann.geeicht || !await this.direkt('turn', grad, tempo)) {
      await this.frage(`mbot2.turn(${grad},${tempo})`, 5000 + (Math.abs(grad) * 60 * 50) / tempo);
    }
    this.gedrehtUm = Date.now();
  }

  // Nach straight() und turn() schläft der Roboter, bis die Fahrzeit um ist, auch wenn ihn jemand
  // früher anhält. So lange nimmt er nichts Normales an, nach Stopp also oft mehrere Sekunden.
  // Darum geht dieselbe Fahrt gleich an die Motorplatine, und die App wartet, bis sie zu Ende ist.
  // Am echten Roboter geprüft (44.01.011).
  async kannDirekt() {
    if (this.kann.direkt === undefined) {
      this.kann.direkt = ja(await this.miss(KANN_ROLLEN));
      // Hat jemand das Drehen in mBlock geeicht, rechnet turn() anders. Dann bleibt es dabei.
      const eicht = this.kann.direkt && ja(await this.miss('hasattr(mbot2,"_get_use_cail_para")'));
      this.kann.geeicht = eicht && await this.miss('mbot2._get_use_cail_para()') !== 0;
      this.protokolliere(`${this.kann.direkt ? `Fahrten gehen gleich an die Motoren${this.kann.geeicht ? ', das Drehen nicht, es ist geeicht' : ''}` : 'Der Motorbefehl fehlt, er fährt mit straight() und turn()'}`);
    }
    return this.kann.direkt;
  }

  // Gibt false zurück, wenn er den Befehl sicher nicht ausgeführt hat.
  async direkt(art, wieweit, tempo) {
    if (!wieweit) return true;
    const { befehl, ms } = strecke(art, wieweit, tempo), fahrt = this.unterwegs = { haelt: false, zuEnde() {} };
    try {
      // Normal, nicht SOFORT: Nur so nennt er einen Fehler beim Namen.
      const los = Date.now();
      try {
        await this.frage(befehl, this.zeiten.antwort);
        fahrt.seit = Date.now() - 50; // So lange braucht seine Antwort etwa.
      } catch (fehler) {
        if (fehler.genannt || fehler.grund !== 'keine-antwort') throw fehler;
        // Ging nur die Antwort verloren? Sagt er jetzt wieder etwas, ist er wohl gefahren. Sicher ist das nicht,
        // darum darf der Sensor danach auch „weiter weg“ sagen.
        await this.miss(VORNE);
        this.protokolliere('Eine Antwort fehlt, er meldet sich aber wieder. Weiter geht es.');
        fahrt.seit = los;
        if (this.wand) this.wand = { ...this.wand, unsicher: true };
      }
      if (fahrt.haelt) return true;
      const ende = this.warteAuf(() => false, Math.max(0, fahrt.seit + 50 + ms + 20 - Date.now())); // So lange schläft auch straight().
      fahrt.zuEnde = () => ende.scheitert('keine-antwort');
      await ende.versprechen.catch((fehler) => { if (fehler.grund !== 'keine-antwort') throw fehler; });
      return true;
    } catch (fehler) {
      if (!fehler.genannt) throw fehler;
      this.kann.direkt = false;
      await this.wecke(befehl);
      this.protokolliere('Gleich an die Motoren klappt nicht. Ab jetzt fährt er mit straight() und turn().');
      return false;
    } finally {
      this.unterwegs = null;
    }
  }

  // Hält mitten in der Fahrt an. Ging sie an die Motorplatine, ist sie damit vorbei, sonst schläft er noch zu Ende.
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
  // ihm alles danach, auch Stopp. Gibt zurück, wie viele cm davon zählen.
  async fahreMitBlick(cm, tempo, abstand, piept) {
    await this.kannDirekt(); // vorher, damit ein früher Halt nie vor der Fahrt ankommt
    const werte = [], zeiten = [], anfang = Date.now(), kannte = Boolean(this.wand);
    // Wie weit er schon ist. Kommt die Antwort auf den Fahrbefehl spät, ist er meist trotzdem längst los.
    // Sah er vorher keine Wand, zählt lieber die spätere Zeit: Dann hält er höchstens zu früh an.
    const weg = (um) => {
      const seit = this.unterwegs?.seit ?? anfang;
      return geschafft(cm, tempo, um - (kannte ? Math.min(seit, anfang + 150) : seit));
    };
    // Wo die Wand steht, vom Anfang dieses Stücks aus. Im Stand gemessen ist das genau. Unterwegs ist es aus
    // der Zeit geschätzt und gilt nur, wenn er sie vorher nicht sah oder etwas sicher näher steht.
    let wo = this.wand?.x ?? Infinity, faehrt = true, toene = 0, stumm = 0, frueher = false, gesehenBei = 0, blind = false, still = false;
    // Wie weit er nach dem frühen Halt noch rollt, weiß die App nicht. Sieht er danach nichts mehr, zieht sie es ab.
    const merke = (frueh, roh = this.wand?.roh) => { this.wand = { x: wo - (frueh ? weg(Date.now() + 150) : cm), roh, rollt: frueh ? 0.15 * tempo : 0, fuhr: cm }; };
    // Sah er sie erst unterwegs und kommt seither nichts Neues, zählt, was er schon gefahren ist.
    const zuLang = () => wo - abstand < cm - (kannte ? 4 : 0), knapp = () => zuLang() && wo - weg(Date.now()) < abstand + 2 + 0.15 * tempo;
    const fahrt = this.fahre(cm, tempo).finally(() => { faehrt = false; });
    fahrt.catch(() => {}); // Bei Stopp scheitert vielleicht zuerst die Messung.
    while (faehrt && !frueher && !still && stumm < 2) {
      try {
        const los = Date.now(), x = await this.frage(VORNE, this.zeiten.blick, SOFORT);
        zeiten.push(Date.now() - los);
        werte.push(x);
        if (!faehrt) break;
        const gesehen = x > 0 && x < 300;
        // Steht etwas näher, als die Fahrt weit ist, bremst er nicht rechtzeitig von selbst. Bis er
        // steht, vergeht etwa eine halbe Sekunde, also je schneller er ist, desto früher anhalten.
        // Was dann noch fehlt, fährt er danach aus dem Stand. Der Abstand kommt etwas verzögert,
        // wie sehr, ist nicht gemessen. Sah er beim Losfahren noch keine Wand, hält er im Zweifel an.
        const dort = x + weg(los - (kannte ? 75 : 150)), zuWeit = dort - abstand < cm - (kannte ? 4 : 0);
        // In einem Zug fährt er weiter als FERN. Passt so lange kein neuer Abstand zur gefahrenen Strecke, hält er an.
        if (gesehen && x !== werte.at(-2) && Math.abs(dort - wo) < 20) gesehenBei = weg(Date.now());
        blind = cm > FERN && weg(Date.now()) - gesehenBei > FERN - 15;
        frueher = blind || knapp() || gesehen && x < abstand + 2 + (zuWeit ? 0.15 * tempo : 0);
        if (gesehen) {
          const steht = kannte ? x + weg(Date.now()) : dort;
          if (steht < wo - (kannte ? 10 : 0)) wo = steht;
          merke(frueher, x);
        } else if (frueher) merke(true);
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
        still = knapp(); // Eine Antwort fehlt, und er muss jetzt anhalten.
      }
    }
    // Auf dem langen Weg, auf eine Wand zu oder ins Unbekannte nicht ohne Blick weiter. Ob der Halt ankam, weiß die App dann nicht: Sie rechnet mit der ganzen
    // Strecke und wartet so lange. Danach darf der Sensor auch „weiter weg“ sagen, siehe vorne().
    const taub = still || stumm > 1 && !frueher && (cm > FERN || !kannte || zuLang()), schaffte = Math.max(1, Math.round(weg(Date.now() + 150)));
    if (taub) {
      this.wand = { ...this.wand, x: wo - cm, unsicher: true };
      if (faehrt) await this.sende(skript(HALT, SOFORT, 0));
    }
    await fahrt; // Mit straight() antwortet er auch nach dem frühen Halt erst, wenn die Fahrzeit um wäre.
    const mittel = Math.round(zeiten.reduce((a, b) => a + b, 0) / zeiten.length);
    this.protokolliere(`Flüssig ${cm} cm: ${werte.length} Messungen${werte.length ? ` in je ${mittel} ms, Abstand ${werte.join(' ')}` : ''}, ${toene} Pieptöne${blind ? ', angehalten, weil lange nichts Passendes zu sehen war' : frueher ? ', früher angehalten' : ''}`);
    if (stumm > 1) {
      this.kann.blick = false;
      this.protokolliere('Flüssig klappt nicht: Beim Fahren antwortet er nicht. Ab jetzt in Stücken.');
    }
    return taub || cm > FERN && frueher ? schaffte : cm;
  }

  // Kein Echo heißt nicht, dass Platz ist: Vielleicht steht die Wand schräg. Kam aber im Stand schon viermal
  // eins, fast ohne Lücke, und bleibt es jetzt drei Sekunden aus, hat jemand das Hindernis weggenommen. Nur dicht davor
  // nicht: Unter 5 cm hört er auch nichts. x: was der Sensor im Stand sagt
  istWeg(x) {
    const still = this.still ??= { gut: 0, ohne: 0 };
    if (x > 0 && x < 300) Object.assign(still, { gut: Math.min(x, this.wand?.x ?? x) < 7 ? 0 : still.gut + 1, ohne: 0 });
    else if (still.gut < 4) still.gut = Math.max(0, still.gut - 2);
    else still.ohne ||= Date.now();
    const weg = still.ohne > 0 && Date.now() - still.ohne > 3000;
    if (weg && this.wand) this.protokolliere('Das Hindernis ist weg, vorne kommt kein Echo mehr.');
    return weg;
  }

  // Wie viel ist vorne frei? Ab und zu fehlt dem echten Sensor ein Echo, dann sagt er 300, auch
  // direkt vor der Wand. „Nichts da“ gilt darum erst, wenn er es dreimal hintereinander sagt.
  // Sah er schon eine Wand, rechnet die App in this.wand mit, wie weit sie noch weg sein muss (x) und
  // was der Sensor zuletzt sagte (roh). Näher glaubt sie ihm sofort, weiter weg nicht: Am echten
  // Roboter hielt er mit „schnell“ 20 cm vor der Wand, fuhr wieder an und schob dagegen. Kein Echo
  // oder ein hängender Wert ergeben nachgestellt genau das. Hat er sich seither bewegt, um näher
  // zu kommen (unterwegs), glaubt sie „weiter weg“ gar nicht. Sonst hat vielleicht jemand das Hindernis
  // weggenommen: Dann müssen drei neue Werte zusammenpassen.
  async vorne(unterwegs = false) {
    // Gleich nach dem Drehen sagt der Sensor noch, was er vorher sah.
    const ruhe = 300 - (Date.now() - (this.gedrehtUm ?? 0));
    if (ruhe > 0) await pause(ruhe);
    const { wand } = this, rechnet = wand && Math.max(1, wand.x);
    for (let mal = 1, fern = 0, vorher = 0; ; mal++) {
      const x = await this.miss(VORNE), gut = x > 0 && x < 300, haengt = gut && x === wand?.roh;
      if (this.istWeg(x)) { this.wand = null; return x; }
      if (gut && !haengt && wand && (!unterwegs || wand.unsicher) && x > rechnet + 15) { fern = Math.abs(x - vorher) < 5 ? fern + 1 : 1; vorher = x; }
      if (gut && !haengt && (!wand || x <= rechnet + 15 || fern === 3)) { this.wand = { x, roh: x }; return x; }
      if (haengt && x <= rechnet + Math.max(5, 0.08 * (wand.fuhr ?? 0))) { wand.x = x; return x; } // Er steht nur still. Auf 60 cm verrechnet sich die App am echten Roboter um knapp 3.
      if (mal < 3 && !haengt || fern && mal < 6) { await pause(100); continue; } // So oft kommt etwa ein neuer Wert.
      if (!wand) return x;
      const gilt = Math.max(1, rechnet - (wand.rollt ?? 0));
      if (!wand.gesagt && Math.abs(x - gilt) > 3) this.protokolliere(`Der Sensor sagt ${x} cm. Nach der gefahrenen Strecke ist die Wand noch ${Math.round(gilt)} cm weg, das gilt.`);
      wand.gesagt = true;
      return gilt;
    }
  }

  // Gibt zurück, ob er etwas gefunden hat.
  async fahreBis(ziel, tempo, abstand, signal, piept, nachAbstand) {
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
    if (!sieht && nachAbstand) {
      const fahrt = await this.gleite(SUCHWEITE, abstand, signal, piept);
      if (fahrt.da && piept) await this.piepse(0, true);
      if (fahrt.da !== undefined) return fahrt.da;
      weg = fahrt.weg;
    }
    for (let stueck; ; weg += stueck) {
      if (weg && !sieht) await pause(200); // Der Abstand kommt etwas verzögert.
      if (signal.aborted) throw new RoboterFehler('gestoppt');
      const x = await (sieht ? this.miss(messung(sieht)) : this.vorne(weg > 0));
      // Als Versuch zur Wand in einem Zug, wenn er sie sieht. Auf dem langen Weg fehlen am Ende leicht ein paar cm, das reicht dann.
      // Stand er eben schon richtig, rückt er in einer Schleife nicht wegen ein paar Millimetern nach.
      const da = sieht ? x > 1 : x > 0 && x < abstand + (this.versuch || this.da === abstand ? 4 : 2);
      if (piept) {
        const vorne = sieht ? await this.miss(VORNE) : x;
        if (da && frei && !sieht) await this.piepse(0, true);
        else if (vorne > 0) await this.piepse(vorne - abstand);
      }
      if (da && frei) {
        if (!sieht) this.da = abstand;
        return true;
      }
      frei ||= !da;
      if (weg >= SUCHWEITE) return false;
      const blick = !sieht && this.kann.blick !== false, weit = this.versuch && blick && this.wand ? SUCHWEITE : FERN;
      stueck = sieht ? 2 : Math.min(piept && !blick ? 10 : weit, // Sonst piept er nur zwischen den Stücken.
        SUCHWEITE - weg, x > 0 ? Math.round(x - abstand) : FERN);
      if (blick) stueck = await this.fahreMitBlick(stueck, tempo, abstand, piept);
      else await this.fahre(stueck, tempo);
    }
  }

  // „Fahre“ mit Tempo „nach Abstand“, am echten Roboter geprüft (44.01.011). Vorwärts fährt er immer
  // langsamer, je näher etwas kommt, und bleibt davor stehen. Rückwärts weicht er nur aus. Mit beiden
  // in einer Schleife hält er also Abstand. Gibt zurück, ob er gefahren ist.
  async fahreNachAbstand(cm, signal, piept) {
    this.klingt ||= Boolean(piept);
    let { da, weg } = await this.gleite(cm, HANDWEIT, signal, piept);
    if (da === undefined) { // So geht es nicht, also im Stand messen und ein Stück mit festem Ende fahren.
      if (signal.aborted) throw new RoboterFehler('gestoppt');
      const x = await this.vorne(), platz = Math.round((x > 0 ? x : cm > 0 ? FERN : HANDWEIT) - HANDWEIT);
      const rest = Math.sign(cm) * Math.min(Math.abs(cm) - weg, Math.sign(cm) * platz);
      if (rest * Math.sign(cm) > 2) { await this.fahre(Math.round(rest), TEMPO.normal); weg = 1; }
      else await pause(200); // Sonst rast eine Schleife.
    }
    return weg > 0;
  }

  // Er rollt wie beim Folgen, aber höchstens cm weit und nur in eine Richtung, und das Tempo hängt
  // davon ab, wie weit es noch bis abstand ist. Wieder gilt: Jedes Tempo endet von selbst, bremsen
  // darf er sofort, schneller wird er erst nach zwei passenden Messungen.
  // Gibt { da, weg } zurück, da: ob er vor etwas hält. Geht es so nicht, fehlt da.
  async gleite(cm, abstand, signal, piept) {
    if (this.kann.rollen === undefined) {
      const kann = await this.miss(KANN_ROLLEN).catch((fehler) => { if (fehler.grund !== 'keine-antwort') throw fehler; });
      this.kann.rollen = ja(kann);
      if (!this.kann.rollen) this.protokolliere(`Motorbefehl für flüssig fehlt, Antwort: ${kann}`);
    }
    if (!this.kann.rollen) return { weg: 0 };
    const sinn = Math.sign(cm), weit = Math.abs(cm), werte = [], anfang = Date.now();
    // Kommt der Block gleich nach einem anderen, gilt noch, was der zuletzt sah. Sonst käme in der
    // Schleife „vorwärts, rückwärts“ eine Hand schon ganz nah, bevor er ausweicht.
    let x = Date.now() - (this.sah?.um ?? 0) < 400 ? this.sah.x : await this.vorne(), davor = x, kam = 0, fehlt = 0, weg = 0, v = 0, ms = 0, seit = 0, steht = 0, hielt = 0, stumm = 0, frisch = anfang, ende = `nach ${weit} cm`;
    // Wo etwas steht, vom Anfang dieses Blocks aus. Fehlt das Echo, rechnet er damit statt mit „frei“.
    let wo = this.wand?.x, gefragt = anfang;
    // Was er seit dem letzten Zählen gefahren ist. ms: So lange gilt das Tempo noch.
    const zaehle = () => {
      const jetzt = Date.now(), dauer = Math.min(ms, jetzt - seit);
      weg += 0.34 * Math.abs(v) * dauer / 1000;
      ms -= dauer;
      seit = jetzt;
    };
    // So nah, dass der Sensor es nicht mehr sieht? Das merkt er sich auch von einem Block zum nächsten.
    const zuNah = () => !(x > 0 && x < HANDSICHT) && Date.now() - (this.nahUm ?? 0) < 600;
    const soll = () => {
      if (x > 0 && x < 9) this.nahUm = Date.now();
      if (sinn < 0) return zuNah() ? -TEMPO.normal : x > 0 ? Math.min(0, tempoNachAbstand(x - abstand)) : 0;
      if (zuNah()) return 0;
      // Bis er das neue Tempo hat, ist er weitergerollt. Dauert eine Messung länger als üblich, bremst er darum früher.
      const voraus = 0.34 * Math.abs(v) * Math.max(0, Date.now() - gefragt - 100) / 1000;
      return x > 0 ? Math.max(0, tempoNachAbstand(Math.min(x, davor) - voraus - abstand)) : TEMPO.langsam; // 0: Der Sensor sagt nichts.
    };
    try {
      while (weg < weit && Date.now() - anfang < FOLGEZEIT * 1000) {
        if (signal.aborted) { ende = 'Stopp'; throw new RoboterFehler('gestoppt'); }
        const neu = soll();
        steht = neu ? 0 : steht + 1;
        if (steht === 1) hielt = Date.now();
        // Zu Ende ist der Block, wenn er kurz steht. Ist der andere dran, vorwärts oder rückwärts, gleich.
        if (steht > 1 && (Date.now() - hielt > 250 || tempoNachAbstand(x - abstand) * sinn < 0)) { ende = sinn > 0 ? 'steht davor' : 'genug Platz'; return { da: true, weg }; }
        // Das letzte Stück endet genau da, wo die Strecke zu Ende ist.
        const dauer = neu && Math.max(50, Math.min(ROLLT, Math.round((weit - weg) / (0.34 * Math.abs(neu)) * 1000)));
        const befehl = neu ? `(${rolle(neu, dauer)},${VORNE})[1]` : v ? `(${HALT},${VORNE})[1]` : VORNE;
        let neues;
        try {
          zaehle();
          [v, ms] = [neu, dauer];
          gefragt = Date.now();
          neues = await this.frage(befehl, this.zeiten.blick, SOFORT);
          stumm = Math.max(0, stumm - 0.1);
        } catch (fehler) {
          if (fehler.grund !== 'keine-antwort') throw fehler;
          if (++stumm < 2) continue;
          ende = 'er antwortet nicht';
          zaehle();
          await this.sende(skript(HALT, SOFORT, 0));
          await this.nebenbei(rolleUndMiss(0), this.zeiten.messen); // Normal gefragt, nennt er den Grund.
          this.kann.rollen = false;
          return { weg };
        }
        werte.push(`${neues}/${v}`);
        // 300 heißt: nichts da. Das sagt er ab und zu auch direkt vor der Wand, also erst beim dritten Mal glauben.
        fehlt = neues > 0 && neues < 300 ? 0 : fehlt + 1;
        davor = x;
        const haengt = v && !fehlt && neues === kam, rechnet = wo === undefined ? 300 : Math.max(1, wo - sinn * weg);
        if (befehl === VORNE && this.istWeg(neues)) { x = neues; this.wand = null; wo = undefined; }
        else if (haengt) x = Math.min(neues, rechnet);
        else if (!fehlt) { x = neues; wo = x + sinn * weg; }
        else if (wo !== undefined && neues) x = rechnet;
        else if (fehlt > 2) x = neues;
        // Fährt er und bleibt der Abstand dabei aufs Zehntel gleich, hängt der Sensor.
        if (!v || fehlt || neues !== kam) frisch = Date.now();
        kam = neues;
        if (Date.now() - frisch > 1000) { ende = 'der Abstand hängt'; return { da: false, weg }; }
        if (piept && x > 0 && this.piepDran(x - abstand)) {
          this.piep = Date.now();
          await this.frage(pieps(), this.zeiten.blick, SOFORT).catch((fehler) => { if (fehler.grund !== 'keine-antwort') throw fehler; });
        }
        await pause(20);
        zaehle();
      }
      return { da: false, weg };
    } finally {
      if (wo !== undefined && x > 0) x = Math.min(x, Math.max(1, wo - sinn * weg)); // Vielleicht ist er seit dem letzten Wert noch gefahren.
      this.sah = { x, um: Date.now() };
      this.wand = x > 0 && x < 300 ? { x, roh: kam } : zuNah() ? { x: 5 } : null;
      await this.sende(skript(HALT, SOFORT, 0)).catch(() => {});
      const mittel = Math.round((Date.now() - anfang) / (werte.length || 1));
      if (werte.length > 1 || weg) this.protokolliere(`Tempo nach Abstand, ${cm} cm: ${werte.length} Messungen in je ${mittel} ms, etwa ${Math.round(weg)} cm gefahren, ${ende}. Abstand/Tempo ${werte.slice(0, 60).join(' ')}`);
    }
  }

  // Er rollt wie beim Folgen: Jedes Tempo endet nach ROLLT Millisekunden von selbst, und die App
  // schickt es rechtzeitig neu und fragt dabei nach der Farbe. Beim ersten Treffer hält er und
  // sieht im Stand nach. So zählt ein einzelner falscher Wert nicht, und er steht auf dem Papier.
  // Am echten Roboter geprüft (44.01.011, bis Rot). Kommt nichts, ist nach SUCHWEITE Schluss.
  // Gibt { da } zurück oder, wenn es so nicht geht, nur { weg } bis hierher.
  async rolleZurFarbe(ziel, tempo, abstand, signal, piept) {
    this.wand = null;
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
    if (this.kann.drehen !== false) {
      const fahrt = await this.dreheMitBlick(sinn, signal);
      if (fahrt.da !== undefined) return fahrt.da;
      weg = fahrt.weg;
      this.kann.drehen = false;
      this.protokolliere('Flüssig drehen klappt nicht. Ab jetzt wieder in Schritten.');
    }
    // In Schritten einmal herum, bis zwei Messungen hintereinander frei sind
    for (let schritte = Math.min(12, Math.floor(weg / 30)), offen = 1; ; schritte++) {
      if (schritte) await pause(200);
      if (signal.aborted) throw new RoboterFehler('gestoppt');
      const x = await (schritte ? this.miss(VORNE) : this.vorne());
      offen = x > 0 && x < FREI ? 0 : offen + 1;
      if (offen > 1) return true;
      if (schritte === 12) return false;
      await this.drehe(30 * sinn, TEMPO.langsam);
    }
  }

  // Wie bei der Farbe endet jedes Tempo von selbst, und die App erneuert es und misst dabei. Frei
  // ist es wie im hochgeladenen Programm erst, wenn LUECKE Grad lang nichts im Weg war. Wie weit er
  // sich gedreht hat, schätzt sie aus der Zeit. Am Ende sieht er im Stand nach. Am echten Roboter
  // geprüft (44.01.011, etwa alle 0,25 Sekunden ein Wert). Gibt { da } zurück oder, wenn es so
  // nicht geht, nur { weg }: so viele Grad hat er sich schon umgesehen.
  async dreheMitBlick(sinn, signal) {
    const kann = await this.miss(KANN_ROLLEN).catch((fehler) => { if (fehler.grund !== 'keine-antwort') throw fehler; });
    if (!ja(kann)) { this.protokolliere(`Motorbefehl für flüssig fehlt, Antwort: ${kann}`); return { weg: 0 }; }
    const eng = (x) => x > 0 && x < FREI, befehl = (tempo) => `(${drehung(sinn, tempo, ROLLT)},${VORNE})[1]`;
    let vorher = await this.vorne();
    this.wand = null; // Gleich schaut er woanders hin.
    if (!eng(vorher)) { this.protokolliere(`Flüssig drehen: Es war schon frei, ${vorher} cm`); return { da: true }; }
    const werte = [], anfang = Date.now();
    // zuletzt: bei wie viel Grad noch etwas im Weg war, frei: wie viele Messungen seitdem
    // Steht er so dicht davor, dass er sie nicht sieht, heißt „nichts da“ erst nach 45 Grad etwas.
    let grad = 0, dreht = 0, zuletzt = vorher < 9 ? 45 : 0, frei = 0, frisch = anfang, stumm = 0, daneben = 0, ende = 'nirgends Platz';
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
      this.protokolliere(`Flüssig drehen: ${zahl} Messungen in je ${Math.round(dauer / (zahl || 1))} ms, etwa ${Math.round(grad)} Grad in ${(dauer / 1000).toFixed(1)} s, ${ende}${daneben ? `, ${daneben}-mal umsonst angehalten` : ''}. Abstand ${werte.slice(0, 60).join(' ')}`);
    }
  }

  // Je weiter die Hand weg ist, desto schneller fährt er. Die App misst und schickt das passende
  // Tempo hinterher, bevor das letzte zu Ende ist. Am echten Roboter geprüft (44.01.011: flüssig,
  // von 7 bis 50 vorwärts und bis 50 rückwärts). Gibt false zurück, wenn es so nicht geht.
  async folgeMitBlick(signal, piept) {
    const kann = await this.miss(KANN_ROLLEN).catch((fehler) => { if (fehler.grund !== 'keine-antwort') throw fehler; });
    if (!ja(kann)) { this.protokolliere(`Motorbefehl für flüssig fehlt, Antwort: ${kann}`); return false; }
    const anfang = Date.now(), werte = [];
    let tempo = 0, neu = 0, davor = 0, gesehen = anfang, zuletzt = 99, vorher = 0, frisch = anfang, stumm = 0, fehlt = 0, grund = '';
    try {
      while (Date.now() - anfang < FOLGEZEIT * 1000) {
        if (signal.aborted) throw new RoboterFehler('gestoppt');
        // Zwischen vor und zurück bleibt er einmal stehen.
        if (neu * tempo < 0) neu = 0;
        // Das Tempo jedes Mal neu, auch das gleiche: So bleibt Zeit, falls das Tablett kurz stockt.
        const befehl = neu ? rolleUndMiss(neu) : tempo ? `(${HALT},${VORNE})[1]` : VORNE;
        tempo = neu;
        if (tempo) this.wand = null; // Eine Hand ist keine Wand. Steht er nur da, gilt weiter, was er vorher sah.
        let x;
        try {
          x = await this.frage(befehl, this.zeiten.blick, SOFORT);
          stumm = Math.max(0, stumm - 0.1);
        } catch (fehler) {
          if (fehler.grund !== 'keine-antwort') throw fehler;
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
          neu = tempoNachAbstand(cm);
          if (piept && this.piepDran((x - 5) * 2)) {
            this.piep = Date.now();
            await this.frage(pieps(), this.zeiten.blick, SOFORT).catch((fehler) => { if (fehler.grund !== 'keine-antwort') throw fehler; });
          }
        } else if (zuletzt < 9 && weg < 600) neu = -TEMPO.normal; // so nah, dass er sie nicht mehr sieht
        else if (weg > 1500) return true;
        else if (weg > 200 && fehlt > 1) neu = 0; // Fehlt nur ein Wert, fährt er weiter.
        await pause(20);
      }
      if (zuletzt < 99) this.wand = { x: zuletzt, roh: zuletzt, unsicher: fehlt > 0 }; // So lange hält niemand still: Das ist eine Wand.
      return true;
    } finally {
      await this.sende(skript(HALT, SOFORT, 0)).catch(() => {});
      const mittel = Math.round((Date.now() - anfang) / (werte.length || 1));
      this.protokolliere(`Flüssig der Hand nach: ${werte.length} Messungen in je ${mittel} ms${grund && `, ${grund}`}. Abstand/Tempo ${werte.slice(0, 60).join(' ')}`);
    }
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
    let weg = 0, zuletzt = null;
    while (weg < 4 && Date.now() - anfang < FOLGEZEIT * 1000) {
      if (signal.aborted) throw new RoboterFehler('gestoppt');
      const x = await this.miss(VORNE), da = x > 0 && x < HANDSICHT;
      weg = da ? 0 : weg + 1;
      if (piept && da) await this.piepse((x - 5) * 2);
      const cm = da ? Math.max(-5, Math.min(10, Math.round(x - HANDWEIT))) : 0;
      if (Math.abs(cm) > 2) { this.wand = null; await this.fahre(cm, TEMPO.normal); } else await pause(250);
      zuletzt = da ? { x: Math.max(1, x - (Math.abs(cm) > 2 ? cm : 0)), roh: x } : null;
    }
    if (zuletzt) this.wand = zuletzt; // Wie oben: So lange hält niemand still.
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
    if (this.gestoppt) throw new RoboterFehler('gestoppt');
    try { await this.frage(ausdruck, ms, art); } catch (fehler) {
      if (fehler.grund !== 'keine-antwort') throw fehler;
      await this.wecke(ausdruck);
    }
  }

  async miss(ausdruck, ms = this.zeiten.messen) {
    for (let versuch = 1; ; versuch++) {
      if (this.gestoppt) throw new RoboterFehler('gestoppt'); // Sonst wartet er nach Stopp noch auf Antworten.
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
  // Ein neuer Start: Fahrbefehle dürfen wieder hinaus, außer jemand hat schon wieder gestoppt.
  fangAn(signal) {
    this.wand = null; // Vielleicht hat ihn inzwischen jemand umgesetzt.
    this.gestoppt = signal.aborted;
  }

  async stoppe() {
    this.gestoppt = true;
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
