// Macht aus den Blöcken ein einfaches Programm (eine Liste von Schritten) und
// daraus das Python, das der Roboter versteht. Ohne Browser testbar.

export const TEMPO = { langsam: 30, normal: 50, schnell: 80 }; // Umdrehungen pro Minute

export const FELD = 20; // cm, ein Feld der Bilderblöcke: So groß ist der Roboter ungefähr.

// Was Licht, Ton und „warte bis“ können. Nur was hier steht, kommt ins Python.
export const LICHT = {
  rot: { wort: 'Rot', farbe: '#ff5a4d', rgb: [255, 0, 0] },
  gelb: { wort: 'Gelb', farbe: '#ffd23f', rgb: [255, 170, 0] },
  gruen: { wort: 'Grün', farbe: '#3ecf6e', rgb: [0, 255, 0] },
  tuerkis: { wort: 'Türkis', farbe: '#3fd9e8', rgb: [0, 255, 255] },
  blau: { wort: 'Blau', farbe: '#3f7bff', rgb: [0, 0, 255] },
  lila: { wort: 'Lila', farbe: '#b05cff', rgb: [160, 0, 255] },
  weiss: { wort: 'Weiß', farbe: '#ffffff', rgb: [255, 255, 255] },
  aus: { wort: 'Aus', farbe: null, rgb: [0, 0, 0] },
};
// klang: so heißt der Ton im CyberPi
export const TON = {
  hallo: { wort: 'Hallo', klang: 'hello' },
  lachen: { wort: 'Lachen', klang: 'laugh' },
  miau: { wort: 'Miau', klang: 'meow' },
  juhu: { wort: 'Juhu', klang: 'yeah' },
  klingel: { wort: 'Klingel', klang: 'ring' },
  alarm: { wort: 'Alarm', klang: 'warning' },
  laser: { wort: 'Laser', klang: 'laser' },
  zauber: { wort: 'Zauber', klang: 'magic' },
};
// Stimmungen der blauen Lämpchen am Abstandssensor. effekt: so heißt sie im mBot2. Er kennt
// noch mehr, aber nur diese fünf gehen mit jeder Firmware.
export const AUGEN = {
  froh: { bild: 'augen_froh', wort: 'Froh', effekt: 'happy' },
  zwinkern: { bild: 'augen_zwinkern', wort: 'Zwinkern', effekt: 'wink' },
  schwindlig: { bild: 'augen_schwindlig', wort: 'Schwindlig', effekt: 'dizzy' },
  muede: { bild: 'augen_muede', wort: 'Müde', effekt: 'sleepy' },
  denken: { bild: 'augen_denken', wort: 'Denken', effekt: 'thinking' },
};
export const SCHALTER = { an: { bild: 'piepser_an', wort: 'an' }, aus: { bild: 'piepser_aus', wort: 'aus' } };
export const RICHTUNG = { rechts: { wort: 'rechts', sinn: 1 }, links: { wort: 'links', sinn: -1 } };
// A und B am Roboter sind schon Start und Stopp, darum der Joystick.
export const ZEICHEN = {
  klatsch1: { bild: 'klatschen', mal: 1, wort: 'Klatschen', satz: 'es klatscht', bitte: 'Klatsch einmal!' },
  klatsch2: { bild: 'klatschen', mal: 2, wort: '2-mal', satz: 'es 2-mal klatscht', bitte: 'Klatsch zweimal!' },
  hand: { wort: 'Hand', satz: 'eine Hand kommt', bitte: 'Halte die Hand davor!', erst: 'Nimm die Hand erst weg!' },
  joystick: { wort: 'Joystick', satz: 'der Joystick gedrückt wird', bitte: 'Drück den Joystick!', erst: 'Lass den Joystick erst los!' },
};

const PAPIER = { rot: '#f4473a', gelb: '#ffd23f', gruen: '#2fb45a', blau: '#3f7bff' };
export const BUNT = Object.keys(PAPIER); // Das alles gilt als „eine Farbe“, und danach kann „wenn“ fragen.

// Wohin „fahre bis“ führt. sieht: So heißt die Farbe beim Sensor unter dem Roboter,
// "color" ist unser eigenes Wort für eine aus BUNT. Ohne sieht misst der Ultraschall
// vorne. papier und strich: so sieht das Ziel aus.
export const ZIEL = {
  wand: { wort: 'Wand', satz: 'zur Wand', fehlt: 'Keine Wand' },
  linie: { wort: 'Linie', satz: 'zur Linie', fehlt: 'Keine Linie', sieht: 'black', papier: '#ffffff', strich: '#1b2130' },
  rot: { wort: 'Rot', satz: 'Rot', fehlt: 'Kein Rot', sieht: 'red', papier: PAPIER.rot },
  gelb: { wort: 'Gelb', satz: 'Gelb', fehlt: 'Kein Gelb', sieht: 'yellow', papier: PAPIER.gelb },
  gruen: { wort: 'Grün', satz: 'Grün', fehlt: 'Kein Grün', sieht: 'green', papier: PAPIER.gruen },
  blau: { wort: 'Blau', satz: 'Blau', fehlt: 'Kein Blau', sieht: 'blue', papier: PAPIER.blau },
  farbe: { wort: 'Farbe', satz: 'zu einer Farbe', fehlt: 'Keine Farbe', sieht: 'color', papier: Object.values(PAPIER) },
};
export const ABSTAND = 10; // cm bis zur Wand, wenn man nichts einstellt. Unter 5 cm sieht der Roboter sie nicht mehr.
export const SUCHWEITE = 200; // cm: So weit fährt er höchstens, wenn nichts kommt.
// Schneller übersieht der Roboter eine Linie von 2 cm. Während er piept, sieht er nichts,
// darum sucht er sie mit Piepser langsam.
export const suchtempo = (ziel, tempo, piept) => (ZIEL[ziel].sieht ? Math.min(tempo, piept ? TEMPO.langsam : TEMPO.normal) : tempo);

// Der Piepser: Ab so vielen Zentimetern vor dem Ziel ist er zu hören, je näher, desto schneller.
export const PIEPSWEITE = 90;
export const PIEPS = { hoehe: 880, kurz: 0.05, lang: 0.6 }; // Hertz und Sekunden
export const piepspause = (cm) => Math.max(120, cm * 10); // ms

// cm: So viel Platz sucht „drehe, bis frei“. Einstellen kann man das nicht, denn es ändert fast
// nichts: 15 cm vor einer geraden Wand sind 40 cm nach 68 Grad frei und 100 cm nach 81.
export const FREI = 40;
// Hinter der ersten freien Stelle dreht er noch so viel Grad weiter: Sein Blick ist nur ein
// schmaler Kegel, und eine schräge Wand sieht er gar nicht. Sonst bliebe er an ihr hängen.
export const LUECKE = 40;
export const DREHTEMPO = 20; // Umdrehungen pro Minute, langsam genug zum Messen
export const MS_PRO_GRAD = 15; // bei DREHTEMPO

// „Folge meiner Hand“: So weit weg (cm) hält er sich, und so weit weg sieht er sie noch.
export const HANDWEIT = 15, HANDSICHT = 40;
// Je weiter weg, desto schneller, höchstens „normal“. cm: wie weit es noch bis dahin ist, wo er stehen
// soll. Unter 0 ist er zu nah und fährt zurück. So folgt er der Hand, und so fährt „Tempo nach Abstand“.
export const tempoNachAbstand = (cm) => (Math.abs(cm) > 2 ? Math.max(-TEMPO.normal, Math.min(TEMPO.normal, Math.round(cm * (cm > 0 ? 3 : 6)))) : 0);
export const FOLGEZEIT = 60; // Sekunden: Dann ist Schluss, auch wenn er nur eine Wand für die Hand hält.

// Worauf „wenn“ achtet: was er vor oder unter sich sieht (wie in ZIEL) und Klatschen.
export const OB = {
  wand: { satz: 'Wand vorne ist', kurz: 'Wand' },
  linie: { satz: 'Linie unten ist', kurz: 'Linie' },
  rot: { satz: 'Rot unten ist', kurz: 'Rot' },
  gelb: { satz: 'Gelb unten ist', kurz: 'Gelb' },
  gruen: { satz: 'Grün unten ist', kurz: 'Grün' },
  blau: { satz: 'Blau unten ist', kurz: 'Blau' },
  klatsch1: { satz: 'es 1-mal klatscht', kurz: '1 × Klatschen', mal: 1 },
  klatsch2: { satz: 'es 2-mal klatscht', kurz: '2 × Klatschen', mal: 2 },
};
// cm: So nah ist die Wand „da“. Wer in Feldern von 20 cm fährt, hält damit noch vor ihr.
export const WAND_NAH = 30;
export const LAUSCHEN = 3000; // ms: So lange wartet „wenn“ auf ein Klatschen.

const aus = (tabelle, wert) => {
  if (!Object.hasOwn(tabelle, wert)) throw new Error(`Unbekannte Auswahl: ${wert}`);
  return wert;
};

const zahl = (block, feld) => Number(block.fields[feld]);

function schritt(block) {
  const { id, type } = block;
  const drin = (name = 'DRIN') => kette(block.inputs?.[name]?.block);
  switch (type) {
    case 'fahre': return { id, tut: 'fahre', cm: zahl(block, 'CM') * (block.fields.WOHIN === 'zurueck' ? -1 : 1) };
    case 'drehe': return { id, tut: 'drehe', grad: zahl(block, 'GRAD') * (block.fields.WOHIN === 'links' ? -1 : 1) };
    case 'bild_fahre_bis':
    case 'fahre_bis': return { id, tut: 'fahre_bis', ziel: aus(ZIEL, block.fields.ZIEL), abstand: type === 'fahre_bis' ? zahl(block, 'ABSTAND') : ABSTAND };
    case 'bild_drehe_bis':
    case 'drehe_bis': return { id, tut: 'drehe_bis', sinn: RICHTUNG[aus(RICHTUNG, block.fields.WOHIN)].sinn };
    case 'bild_folge':
    case 'folge': return { id, tut: 'folge' };
    case 'bild_augen':
    case 'augen': return { id, tut: 'augen', augen: aus(AUGEN, block.fields.AUGEN) };
    case 'bild_piepser':
    case 'piepser': return { id, tut: 'piepser', an: aus(SCHALTER, block.fields.AN) === 'an' };
    // „nach Abstand“ gilt für alles, was geradeaus zur Wand oder ein Stück weit fährt. Der Rest fährt „normal“.
    case 'tempo': return block.fields.TEMPO === 'abstand' ? { id, tut: 'tempo', tempo: TEMPO.normal, nachAbstand: true } : { id, tut: 'tempo', tempo: TEMPO[aus(TEMPO, block.fields.TEMPO)] };
    case 'warte': // WIE: sekunden oder eins aus ZEICHEN
      if ((block.fields.WIE ?? 'sekunden') === 'sekunden') return { id, tut: 'warte', sekunden: zahl(block, 'SEKUNDEN') };
      return { id, tut: 'warte_bis', zeichen: aus(ZEICHEN, block.fields.WIE) };
    case 'bild_vor': return { id, tut: 'fahre', felder: zahl(block, 'FELDER'), cm: zahl(block, 'FELDER') * FELD };
    case 'bild_zurueck': return { id, tut: 'fahre', felder: zahl(block, 'FELDER'), cm: zahl(block, 'FELDER') * -FELD };
    case 'bild_links': return { id, tut: 'drehe', viertel: true, grad: -90 };
    case 'bild_rechts': return { id, tut: 'drehe', viertel: true, grad: 90 };
    case 'bild_wiederhole':
    case 'wiederhole': // WIE: mal oder immer
      if (block.fields.WIE === 'immer') return { id, tut: 'immer', drin: drin() };
      return { id, tut: 'wiederhole', mal: zahl(block, 'MAL'), drin: drin() };
    case 'wenn': return { id, tut: 'wenn', ob: aus(OB, block.fields.OB), abstand: zahl(block, 'ABSTAND'), dann: drin('DANN'), sonst: drin('SONST') };
    case 'bild_licht':
    case 'licht': return { id, tut: 'licht', farbe: aus(LICHT, block.fields.FARBE) };
    case 'bild_ton':
    case 'ton': return { id, tut: 'ton', ton: aus(TON, block.fields.TON) };
    case 'bild_warte_bis': return { id, tut: 'warte_bis', zeichen: aus(ZEICHEN, block.fields.ZEICHEN) };
    default: throw new Error(`Unbekannter Block: ${type}`);
  }
}

function kette(block) {
  const schritte = [];
  for (let b = block; b; b = b.next?.block) schritte.push(schritt(b));
  return schritte;
}

// Die Schritte in einer Schleife oder einem „wenn“. undefined: Da passt nichts hinein.
const innen = (s) => s.drin ?? (s.dann && [...s.dann, ...s.sonst]);

const klatscht = (s) => OB[s.ob]?.mal;

// Fragt ein „wenn“ nach 1-mal und das nächste (danach oder im „sonst“) nach 2-mal, gilt
// für beide dasselbe Klatschen. Sonst wäre es beim zweiten schon vorbei.
// horcht: 1 oder 2: bis es so oft geklatscht hat. 0: zählen. null: Es gilt, was der davor
// gehört hat. davor: das „wenn“, zu dem diese Schritte das „sonst“ sind.
function hoertZusammen(schritte, davor = null) {
  for (const s of schritte) {
    const mal = klatscht(s);
    const zweites = Boolean(mal && davor && klatscht(davor) !== mal);
    if (mal) s.horcht = zweites ? null : mal;
    if (zweites) davor.horcht = 0;
    davor = null;
    if (s.drin) hoertZusammen(s.drin);
    if (!s.dann) continue;
    hoertZusammen(s.dann);
    hoertZusammen(s.sonst, mal && !zweites ? s : null);
    if (mal && !zweites && s.horcht && !kommtVor(innen(s), klatscht)) davor = s;
  }
  return schritte;
}

// stand: was Blockly beim Speichern liefert. Nur was unter "Start" hängt, zählt.
export function programmAus(stand) {
  const start = stand?.blocks?.blocks?.find((b) => b.type === 'start');
  return hoertZusammen(kette(start?.next?.block));
}

// Blöcke aus älteren Fassungen der App werden beim Laden zu ihren Nachfolgern:
// „parke ein“: Piepser an, fahre bis zur Wand, Piepser aus
// „wiederhole für immer“ und „warte, bis …“: „wiederhole“ und „warte“, dort wählt man das jetzt aus
// „drehe, bis … cm frei sind“: dasselbe ohne die Zahl
export function erneuere(stand) {
  if (!/"type":"(immer|warte_bis|(bild_)?parke)"|"FREI":/.test(JSON.stringify(stand) ?? '')) return stand;
  const baue = (block) => {
    const neu = { ...block };
    if (block.next?.block) neu.next = { ...block.next, block: baue(block.next.block) };
    if (block.inputs) neu.inputs = Object.fromEntries(Object.entries(block.inputs).map(([name, drin]) => [name, drin.block ? { ...drin, block: baue(drin.block) } : drin]));
    if (block.type === 'immer') return { ...neu, type: 'wiederhole', fields: { MAL: 4, WIE: 'immer' } };
    if (block.type === 'warte_bis') return { ...neu, type: 'warte', fields: { SEKUNDEN: 1, WIE: block.fields.ZEICHEN } };
    if (block.type === 'drehe_bis') return { ...neu, fields: { WOHIN: block.fields.WOHIN } };
    if (!/^(bild_)?parke$/.test(block.type)) return neu;
    const vorne = block.type.replace('parke', ''), schalte = (AN, next) => ({ type: `${vorne}piepser`, fields: { AN }, ...(next && { next }) });
    const fahre = { type: `${vorne}fahre_bis`, fields: { ZIEL: 'wand', ...block.fields }, next: { block: schalte('aus', neu.next) } };
    return { ...neu, ...schalte('an', { block: fahre }) };
  };
  try { return { ...stand, blocks: { ...stand.blocks, blocks: stand.blocks.blocks.map(baue) } }; } catch { return stand; }
}

// Kann diese App mit dem Stand etwas anfangen? Auch lose Blöcke zählen, denn der
// Editor öffnet ein Programm nur ganz oder gar nicht.
export function istLesbar(stand) {
  const zahlenStimmen = (schritte) => schritte.every((s) =>
    Object.values(s).every((w) => typeof w !== 'number' || Math.abs(w) <= 1000) && zahlenStimmen(innen(s) ?? []));
  try {
    const bloecke = stand.blocks?.blocks ?? [];
    return bloecke.every((b) => zahlenStimmen(kette(b.type === 'start' ? b.next?.block : b)));
  } catch { return false; }
}

export const zaehleSchritte = (programm) =>
  programm.reduce((n, s) => n + 1 + zaehleSchritte(innen(s) ?? []), 0);

// Gibt es irgendwo, auch in Schleifen und „wenn“, einen Schritt, auf den das passt?
export function kommtVor(programm, passt) {
  return programm.some((s) => passt(s) || kommtVor(innen(s) ?? [], passt));
}

const alleIn = (schritte) => schritte.flatMap((s) => [s, ...alleIn(innen(s) ?? [])]);

// Alles, was „fahre bis“ und „wenn“ suchen, jedes einmal, in der Reihenfolge des Programms
export const zieleIn = (programm) => [...new Set(alleIn(programm).map((s) => s.ziel ?? s.ob))].filter((z) => ZIEL[z]);

// Gibt es etwas zu sehen oder zu hören? Tempo, Piepser und Warten allein sind noch kein Programm.
export const tutWas = (programm) => kommtVor(programm, (s) => !innen(s) && !['tempo', 'piepser', 'warte'].includes(s.tut));

export const hatPiepser = (programm) => kommtVor(programm, (s) => s.tut === 'piepser');

// Kurzfassung für die Versionsliste: "4 × (30 cm vor, 90° rechts)"
export function kurzfassung(programm) {
  if (!programm.length) return 'noch leer';
  const komma = (n) => String(n).replace('.', ',');
  return programm.map((s) => {
    switch (s.tut) {
      case 'fahre': return `${s.felder ? `${s.felder} ${s.felder === 1 ? 'Feld' : 'Felder'}` : `${Math.abs(s.cm)} cm`} ${s.cm < 0 ? 'zurück' : 'vor'}`;
      case 'drehe': return `${s.viertel ? '' : `${Math.abs(s.grad)}° `}${s.grad < 0 ? 'links' : 'rechts'}`;
      case 'fahre_bis': return `bis ${ZIEL[s.ziel].satz}`;
      case 'drehe_bis': return `${s.sinn < 0 ? 'links' : 'rechts'}, bis frei ist`;
      case 'folge': return 'der Hand folgen';
      case 'augen': return `Augen ${AUGEN[s.augen].wort}`;
      case 'piepser': return `Piepser ${s.an ? 'an' : 'aus'}`;
      case 'tempo': return s.nachAbstand ? 'Tempo nach Abstand' : Object.keys(TEMPO).find((t) => TEMPO[t] === s.tempo);
      case 'warte': return `${komma(s.sekunden)} s warten`;
      case 'licht': return `Licht ${LICHT[s.farbe].wort.toLowerCase()}`;
      case 'ton': return `Ton ${TON[s.ton].wort}`;
      case 'warte_bis': return `warten auf ${ZEICHEN[s.zeichen].mal === 2 ? '2 × Klatschen' : ZEICHEN[s.zeichen].wort}`;
      case 'wiederhole': return `${s.mal} × (${kurzfassung(s.drin)})`;
      case 'wenn': return `wenn ${OB[s.ob].kurz} (${s.dann.length ? kurzfassung(s.dann) : 'nichts'})${s.sonst.length ? ` sonst (${kurzfassung(s.sonst)})` : ''}`;
      default: return `immer (${kurzfassung(s.drin)})`;
    }
  }).join(', ');
}

// --- Python ----------------------------------------------------------------

export const HAND = 20; // cm: So nah muss die Hand sein. Unter 5 cm sieht der Sensor sie nicht mehr.
export const LAUT = 45; // So viel lauter als die Ruhe im Raum ist ein Klatschen (0 bis 100, Reden bis etwa 18).
export const EINZELN = 900; // ms: Kommt danach kein zweites Klatschen, war es ein einzelnes.
export const KNUEPPEL = 'any([cyberpi.controller.is_press(k) for k in ("up", "down", "left", "right", "middle")])';

// Die Farben aus BUNT, wie der Sensor sie nennt
export const BUNTE = `(${BUNT.map((z) => `"${ZIEL[z].sieht}"`).join(', ')})`;

// Horcht, bis es mal-mal geklatscht hat, höchstens ms Millisekunden. Läuft auf dem
// Roboter, denn ein Klatschen ist kürzer als eine Frage über Bluetooth. Erst klingen
// die Motoren aus, dann misst er die Ruhe. Gibt [Klatscher, lautester Wert, Ruhe].
// mal = 0: zählt bis zwei. Kommt nach EINZELN keins mehr, war es eins.
export const HORCHE = `def horche(mal, ms=None, ruhe=None):
    import time
    import cyberpi
    laut = lambda: cyberpi.get_loudness("maximum")
    seit = lambda t: time.ticks_diff(time.ticks_ms(), t)
    if ruhe is None:
        time.sleep(0.3)
        ruhe = 40
        for i in range(10):
            ruhe = min(ruhe, laut())
            time.sleep(0.01)
    anfang = zuletzt = time.ticks_ms()
    zahl = hoch = 0
    leise = True
    while zahl or ms is None or seit(anfang) < ms:
        x = laut()
        hoch = max(hoch, x)
        if leise and x > ruhe + ${LAUT}:
            zahl += 1
            if zahl == (mal or 2):
                break
            zuletzt = time.ticks_ms()
            leise = False
        elif x < ruhe + 20 and seit(zuletzt) > 80:
            leise = True
        if zahl and not mal and seit(zuletzt) > ${EINZELN}:
            break
        if zahl and seit(zuletzt) > 1500:
            zahl = 0
        time.sleep(0.005)
    return [zahl, hoch, ruhe]
`;

// Fährt los, bis die Wand nah genug ist ("wall") oder zwei der vier Sensoren unten die
// Farbe sehen (bei "color" beide dieselbe, egal welche), aber nie weiter als SUCHWEITE.
// Läuft auf dem Roboter, denn über Bluetooth käme das Anhalten zu spät. Steht er schon auf
// der Farbe, sucht er die nächste. piept: Unterwegs ruft er piepse() auf.
// Gibt zurück, ob er etwas gefunden hat, oder None, wenn ein Sensor nicht antwortet.
// Das hier, drehe_bis(), folge() und piepse() gibt es nur im hochgeladenen Programm, live misst
// und fährt js/roboter.js. Darum bleiben sensoren, "halt" und "fehler" darin ungenutzt.
// Bewusst ohne Hilfsfunktionen: Der Farbsensor verträgt nur wenige Aufrufe ineinander.
export const FAHRE_BIS = `def fahre_bis(ziel, tempo, abstand=${ABSTAND}, sensoren=None, piept=False):
    import time
    import mbot2
    gefunden = False
    globals().pop("halt", None)
    try:
        if sensoren is None:
            import mbuild as sensoren
        wand = ziel == "wall"
        if not wand:
            tempo = min(tempo, ${TEMPO.langsam} if piept else ${TEMPO.normal})
        nah = abstand + tempo * 0.034
        farben = ${BUNTE} if ziel == "color" else (ziel,)
        lang = ${SUCHWEITE} * 1000 / (0.34 * tempo)
        frei = wand
        faehrt = False
        treffer = daneben = 0
        dauer = 60
        anfang = time.ticks_ms()
        while time.ticks_diff(time.ticks_ms(), anfang) < lang and "halt" not in globals():
            if wand or piept:
                x = sensoren.ultrasonic2.get(1)
                if piept and (x > nah + tempo * dauer * 0.00034 if wand else x > 0 and dauer < 130):
                    dauer = piepse(x - abstand)
            if wand:
                da = 0 < x < nah
            else:
                gesehen = []
                for k in ("L2", "L1", "R1", "R2"):
                    gesehen.append(sensoren.quad_rgb_sensor.get_color_sta(k, 1))
                da = False
                for f in farben:
                    da = da or gesehen.count(f) > 1
            if da:
                daneben = 0
                if frei:
                    treffer += 1
                    if treffer == 2:
                        gefunden = True
                        break
            else:
                treffer = 0
                daneben += 1
                if daneben == 3:
                    frei = True
            if not faehrt and not (da and frei):
                mbot2.drive_speed(tempo, -tempo)
                faehrt = True
            time.sleep(0.005)
    except Exception as e:
        gefunden = None
        globals()["fehler"] = repr(e)
    mbot2.EM_stop("ALL")
    if piept and wand and gefunden:
        piepse(0, True)
    time.sleep(0.2)
    return gefunden
`;

// Dreht sich auf der Stelle, bis vorne mindestens FREI Zentimeter Platz sind, höchstens einmal
// herum. Ist gleich frei, bleibt er stehen. Gibt zurück, ob er etwas Freies gefunden hat.
// Räder: Beide Motoren vorwärts dreht nach rechts, der rechte ist gespiegelt eingebaut.
export const DREHE_BIS = `def drehe_bis(sinn, sensoren=None):
    import time
    import mbot2
    gefunden = False
    globals().pop("halt", None)
    try:
        if sensoren is None:
            import mbuild as sensoren
        time.sleep(0.2)
        eng = 0
        for i in range(3):
            if 0 < sensoren.ultrasonic2.get(1) < ${FREI}:
                eng += 1
            time.sleep(0.05)
        gefunden = eng < 2
        anfang = offen = time.ticks_ms()
        if not gefunden:
            mbot2.drive_speed(${DREHTEMPO} * sinn, ${DREHTEMPO} * sinn)
        while not gefunden and "halt" not in globals() and time.ticks_diff(time.ticks_ms(), anfang) < ${(360 + LUECKE) * MS_PRO_GRAD}:
            if 0 < sensoren.ultrasonic2.get(1) < ${FREI}:
                offen = time.ticks_ms()
            gefunden = time.ticks_diff(time.ticks_ms(), offen) > ${LUECKE * MS_PRO_GRAD}
            time.sleep(0.01)
    except Exception as e:
        gefunden = None
        globals()["fehler"] = repr(e)
    mbot2.EM_stop("ALL")
    time.sleep(0.2)
    return gefunden
`;

// Hält ${HANDWEIT} cm Abstand zur Hand, vor und zurück, bis sie 1,5 Sekunden weg ist. Vorher wartet
// er auf sie, höchstens warte Millisekunden. Kurze Aussetzer überbrückt er. Kommt sie zu nah,
// misst der Sensor nichts mehr: War sie eben noch ganz dicht, fährt er darum rückwärts.
// Zurück weicht er doppelt so eifrig, denn dort sind es nur 10 cm, bis er sie nicht mehr sieht.
export const FOLGE = `def folge(warte=None, sensoren=None, piept=False):
    import time
    import mbot2
    da = False
    globals().pop("halt", None)
    try:
        if sensoren is None:
            import mbuild as sensoren
        tempo = 0
        zuletzt = 99
        anfang = gesehen = time.ticks_ms()
        while "halt" not in globals():
            jetzt = time.ticks_ms()
            weg = time.ticks_diff(jetzt, gesehen)
            x = sensoren.ultrasonic2.get(1)
            neu = tempo
            if 0 < x < ${HANDSICHT}:
                if not da:
                    da = True
                    anfang = jetzt
                gesehen = jetzt
                zuletzt = x
                neu = 0
                if abs(x - ${HANDWEIT}) > 2:
                    neu = int(x - ${HANDWEIT}) * (3 if x > ${HANDWEIT} else 6)
                    neu = max(-${TEMPO.schnell}, min(${TEMPO.schnell}, neu))
            elif da and zuletzt < 9 and weg < 600:
                neu = -${TEMPO.schnell}
            elif weg > 200:
                neu = 0
                if da and weg > 1500:
                    break
            lang = time.ticks_diff(jetzt, anfang)
            if da and lang > ${FOLGEZEIT * 1000} or not da and warte is not None and lang > warte:
                break
            if neu != tempo:
                mbot2.drive_speed(neu, -neu)
                tempo = neu
            if piept and gesehen == jetzt:
                piepse((x - 5) * 2)
            time.sleep(0.02)
    except Exception as e:
        da = None
        globals()["fehler"] = repr(e)
    mbot2.EM_stop("ALL")
    time.sleep(0.2)
    return da
`;

// Ein Piep, wenn es Zeit dafür ist. weg: Zentimeter bis zum Ziel. lang: Er ist da. fahre_bis()
// und folge() rufen das unterwegs auf. Geht der Ton nicht, fährt er trotzdem weiter. Gibt, wie
// viele Millisekunden ein Piep dauert: So lange sieht er nichts.
export const PIEPSE = `def piepse(weg, lang=False):
    import time
    import cyberpi
    merk = globals()
    dauer = merk.get("piepdauer", 60)
    jetzt = time.ticks_ms()
    if not lang:
        if weg > ${PIEPSWEITE} or "piep" in merk and time.ticks_diff(jetzt, merk["piep"]) < max(120, weg * 10, dauer):
            return dauer
    try:
        cyberpi.audio.play_tone(${PIEPS.hoehe}, ${PIEPS.lang} if lang else ${PIEPS.kurz})
        merk["stumm"] = False
    except Exception as e:
        merk["stumm"] = repr(e)
    merk["piep"] = time.ticks_ms()
    if not lang:
        dauer = merk["piepdauer"] = max(dauer, time.ticks_diff(merk["piep"], jetzt))
    return dauer
`;

// Sieht er das gerade? Im Stand gemessen: Kurz warten, bis die Sensoren nachgekommen sind,
// dann müssen zwei von drei Messungen stimmen. None, wenn ein Sensor nicht antwortet.
export const SIEHT = `def sieht(was, abstand=${WAND_NAH}, sensoren=None):
    import time
    treffer = 0
    try:
        if sensoren is None:
            import mbuild as sensoren
        time.sleep(0.2)
        for i in range(3):
            if was == "wall":
                da = 0 < sensoren.ultrasonic2.get(1) < abstand
            else:
                zahl = 0
                for k in ("L2", "L1", "R1", "R2"):
                    if sensoren.quad_rgb_sensor.get_color_sta(k, 1) == was:
                        zahl += 1
                da = zahl > 1
            if da:
                treffer += 1
            time.sleep(0.05)
    except Exception as e:
        globals()["fehler"] = repr(e)
        return None
    return treffer > 1
`;

// Erst loslassen, dann neu: Sonst gälte ein langer Druck gleich für zwei Blöcke.
const WARTE_BIS = `def warte_bis(da):
    while da():
        time.sleep(0.02)
    while not da():
        time.sleep(0.02)
`;

function warteZeile(zeichen) {
  const { mal } = ZEICHEN[zeichen];
  if (mal) return `horche(${mal})`;
  return `warte_bis(lambda: ${zeichen === 'hand' ? `0 < mbuild.ultrasonic2.get(1) < ${HAND}` : KNUEPPEL})`;
}

// Bei horcht = null gilt noch, was das „wenn“ davor gehört hat.
function wennZeilen(s, einruecken, piept) {
  const mal = klatscht(s), farbe = ZIEL[s.ob]?.sieht;
  const frage = mal ? `gehoert == ${mal}` : farbe ? `sieht("${farbe}")` : `sieht("wall", ${s.abstand})`;
  return [
    ...(mal && s.horcht !== null ? [`gehoert = horche(${s.horcht}, ${LAUSCHEN})[0]`] : []),
    `if ${frage}:`, ...einruecken(s.dann.length ? zeilen(s.dann, piept) : ['pass']),
    ...(s.sonst.length ? ['else:', ...einruecken(zeilen(s.sonst, piept))] : []),
  ];
}

// piept: Das Programm schaltet den Piepser. Ob er gerade an ist, steht dann in piepser.
function zeilen(programm, piept) {
  const einruecken = (z) => z.map((zeile) => `    ${zeile}`);
  return programm.flatMap((s) => {
    switch (s.tut) {
      case 'fahre': return [`mbot2.straight(${s.cm}, tempo)`];
      case 'drehe': return [`mbot2.turn(${s.grad}, tempo)`];
      case 'fahre_bis': return [`fahre_bis("${ZIEL[s.ziel].sieht ?? 'wall'}", tempo${ZIEL[s.ziel].sieht ? '' : `, ${s.abstand}`}${piept ? ', piept=piepser' : ''})`];
      case 'drehe_bis': return [`drehe_bis(${s.sinn})`];
      case 'folge': return [`folge(${piept ? 'piept=piepser' : ''})`];
      case 'augen': return [`mbuild.ultrasonic2.play("${AUGEN[s.augen].effekt}")`];
      case 'piepser': return s.an ? ['piepser = True', 'piepse(0)'] : ['piepser = False'];
      case 'tempo': return [`tempo = ${s.tempo}`];
      case 'warte': return [`time.sleep(${s.sekunden})`];
      case 'licht': return [`cyberpi.led.on(${LICHT[s.farbe].rgb.join(', ')})`];
      case 'ton': return [`cyberpi.audio.play_until("${TON[s.ton].klang}")`];
      case 'warte_bis': return [warteZeile(s.zeichen)];
      case 'wiederhole': return [`for runde in range(${s.mal}):`, ...einruecken(s.drin.length ? zeilen(s.drin, piept) : ['pass'])];
      case 'wenn': return wennZeilen(s, einruecken, piept);
      // Die kleine Pause lässt dem Roboter Zeit, auf Taste B zu hören.
      default: return ['while True:', ...einruecken([...zeilen(s.drin, piept), 'time.sleep(0.02)'])];
    }
  });
}

// Geladene Programme fahren erst los, wenn man am Roboter A drückt. Sonst
// würde er direkt nach dem Laden vom Tisch rollen. B hält ihn an.
// Was ein Programm nicht braucht, kommt auch nicht mit.
export function pythonAus(programm) {
  const piept = hatPiepser(programm), ablauf = zeilen(programm, piept);
  const braucht = (wort) => ablauf.some((z) => z.includes(wort));
  const hilfen = [piept && PIEPSE, braucht('fahre_bis(') && FAHRE_BIS, braucht('drehe_bis(') && DREHE_BIS, braucht('folge(') && FOLGE, braucht('sieht(') && SIEHT, braucht('horche(') && HORCHE, braucht('warte_bis(') && WARTE_BIS].filter(Boolean);
  const dunkel = braucht('.led.') ? ['cyberpi.led.on(0, 0, 0)'] : [], stumm = braucht('.audio.') || piept ? ['cyberpi.audio.stop()'] : [];
  const rein = (z) => z.map((zeile) => `    ${zeile}\n`).join('');
  return `import time
import event
import cyberpi
import mbot2
${braucht('mbuild') ? 'import mbuild\n' : ''}

${hilfen.map((h) => `${h}\n\n`).join('')}@event.start
def bereit():
    cyberpi.console.println("A = Start")
    cyberpi.console.println("B = Stopp")


@event.is_press("a")
def los():
    cyberpi.stop_other()
${rein(dunkel)}    tempo = ${TEMPO.normal}
${piept ? '    piepser = False\n' : ''}${rein(ablauf)}    mbot2.EM_stop("ALL")


@event.is_press("b")
def stopp():
    cyberpi.stop_other()
    mbot2.EM_stop("ALL")
${rein([...dunkel, ...stumm])}`;
}
