// Messfahrt für Eltern: Der Roboter steht, fährt und wird hochgehoben, und der Mitschnitt hält fest,
// was er dabei misst. Daran wird der nachgebaute Roboter in den Tests gemessen, und daraus kommt,
// woran die App Hochheben oder eine Wand vor der Nase erkennt.
//
// Er fährt nur mit strecke(), rolle() und drehung(), also immer mit festem Ende. Los geht es nur,
// wenn er die Wand sicher im richtigen Abstand sieht. Kommt kein Wert an, heißt das nein.

import { SOFORT, GRAD_PRO_CM, skript, strecke, geschafft, rolle, ja } from './protokoll.js';
import { PIEPS } from './programm.js';

const pause = (ms) => new Promise((ok) => setTimeout(ok, ms));

// Rad: Grad seit dem Einschalten, vorwärts zählt EM1 hoch und EM2 herunter. a: Beschleunigung in m/s²,
// im Stand ist az etwa -9,8. Drehung: Grad, gegen den Uhrzeigersinn wird es mehr.
const VORN = 'c.ultrasonic2.get(1),m.EM_get_angle("EM1"),m.EM_get_angle("EM2")';
const ALLES = { namen: 'cm Rad1 Rad2 ax ay az Drehung Ruck', code: `(lambda c,m:[${VORN},c.get_acc("x"),c.get_acc("y"),c.get_acc("z"),c.get_yaw(),c.get_shakeval()])(cyberpi,mbot2)` };
const KRAFT = { namen: 'cm Rad1 Rad2 Tempo1 Kraft1 Kraft2 ax ay', code: `(lambda c,m:[${VORN},m.EM_get_speed("EM1"),m.EM_get_power("EM1"),m.EM_get_power("EM2"),c.get_acc("x"),c.get_acc("y")])(cyberpi,mbot2)` };
const NUR_VORNE = { namen: 'cm', code: 'cyberpi.ultrasonic2.get(1)' };
const KANN = 'all([hasattr(cyberpi,n)for n in("get_acc","get_yaw","get_shakeval")]+[hasattr(mbot2,n)for n in("EM_get_angle","EM_get_speed","EM_get_power")])';
// Der Roboter zählt die Fragen mit. So zeigt die nächste Antwort, ob nur die Antwort fehlte oder schon der Befehl.
const zaehle = (dazu = '') => `(setattr(mbot2,"zz",mbot2.zz+1),mbot2.zz${dazu})[1]`;
const HALT = 'mbot2.EM_stop("ALL")';

const mitte = (l) => [...l].sort((a, b) => a - b)[l.length >> 1];
const komma = (x) => String(Math.round(x * 10) / 10).replace('.', ',');
const sekunden = (ms) => `${komma(ms / 1000)} s`;
// Wie viele cm die Räder zwischen zwei Messungen mit ALLES gerollt sind
const amRad = (davor, danach) => ((danach[1] - davor[1]) - (danach[2] - davor[2])) / 2 / GRAD_PRO_CM;

// Etwas stimmt nicht, und der Schritt kommt noch einmal. satz: was dann dasteht
class Einwand extends Error {
  constructor(satz) { super(satz); this.satz = satz; }
}
const SAETZE = {
  gestoppt: 'Angehalten. Stell ihn wieder an den Anfang, der Schritt kommt noch einmal.',
  'keine-antwort': 'Eine Antwort vom Roboter ging verloren. Stell ihn wieder an den Anfang, der Schritt kommt noch einmal.',
  getrennt: 'Die Verbindung ist abgerissen. Mit „Weiter“ verbindet sich die App neu.',
  'nicht-gefunden': 'Der Roboter ist nicht zu finden. Ist er eingeschaltet?',
};

// name: So heißt der Schritt im Mitschnitt. text: was zu tun ist, bevor es losgeht. dabei: was währenddessen dasteht.
// tue schreibt in ergebnis(), was am Ende in der Zusammenfassung steht.
export const SCHRITTE = [
  {
    name: 'fahren',
    text: 'Stell den Roboter auf den Boden, gerade vor eine Wand, mit etwa 1 Meter Platz dazwischen. Dann fährt er von selbst sechsmal vor und zurück und dreht sich.',
    dabei: 'Nicht anfassen. Das dauert etwa eine Minute.',
    async tue(m) {
      const start = await m.pruefePlatz('steht', 3000);
      await m.nimm('nur Abstand', 1500, { was: NUR_VORNE });
      for (const [tempo, cm] of [[80, 60], [50, 60], [30, 40]]) {
        await m.pruefePlatz('vor der Fahrt', 400);
        for (const sinn of [1, -1]) await m.fahre('straight', sinn * cm, tempo);
      }
      const danach = (await m.nimm('nach den Fahrten', 400)).at(-1);
      for (const grad of [90, -90]) await m.fahre('turn', grad, 50);
      await m.piepse(5);
      m.ergebnis(`Fahren: ${m.gefragt} Messungen, ${m.fehlt} ohne Antwort, danach ${danach ? komma(amRad(start, danach)) : '?'} cm neben dem Start`);
    },
  },
  {
    name: 'bremsen',
    text: 'Er bleibt da stehen, etwa 1 Meter vor der Wand. Jetzt fährt er neunmal los, und die App hält ihn nach etwa 30 cm an. Danach fährt er jedes Mal zurück.',
    dabei: 'Nicht anfassen. Das dauert etwa eine Minute.',
    async tue(m) {
      for (const tempo of [30, 50, 80]) {
        const rollte = [];
        for (let i = 0; i < 3; i++) rollte.push(await m.bremse(tempo));
        m.ergebnis(`Bremsen: Tempo ${tempo} rollt nach dem Halt noch ${rollte.map(komma).join(' / ')} cm`);
      }
    },
  },
  {
    name: 'fragen nah',
    text: 'Er bleibt einfach stehen. Halte das iPad in seiner Nähe. Die App fragt ihn 400-mal etwas und zählt, wie viele Antworten fehlen.',
    dabei: 'Nicht anfassen. Das dauert etwa eine Minute.',
    tue: (m) => m.frageOft('nah'),
  },
  {
    name: 'halbes Paket',
    text: 'Er bleibt wieder stehen. Die App schickt ihm zehnmal nur einen halben Befehl und sieht nach, wann er wieder antwortet.',
    dabei: 'Nicht anfassen. Das dauert etwa eine halbe Minute.',
    tue: (m) => m.schickeHalbes(),
  },
  {
    name: 'abreißen',
    text: 'Stell ihn wieder etwa 1 Meter vor die Wand. Er fährt 60 cm, und mittendrin trennt die App die Verbindung. Danach verbindet sie sich neu und sieht nach, wie weit er gekommen ist.',
    dabei: 'Nicht anfassen. Hält er nicht von selbst, heb ihn hoch.',
    tue: (m) => m.reisseAb(),
  },
  {
    name: 'fragen fern',
    text: 'Er bleibt stehen. Geh mit dem iPad so weit weg, wie ihr sonst höchstens seid, etwa 8 Meter. Dann fragt ihn die App wieder 400-mal.',
    dabei: 'Bleib, wo du bist. Das dauert etwa eine Minute.',
    tue: (m) => m.frageOft('fern'),
  },
  {
    name: 'hochheben im Stand',
    text: 'Der Roboter bleibt jetzt stehen. Nach „Weiter“ hebst du ihn hoch, hältst ihn kurz und stellst ihn wieder hin. Zweimal, so wie ein Kind es tun würde.',
    dabei: 'Jetzt hochheben und wieder hinstellen, zweimal.',
    tue: (m) => m.nimm('hochheben im Stand', 10000),
  },
  {
    name: 'hochheben beim Fahren',
    text: 'Stell ihn wieder etwa 1 Meter vor die Wand. Nach „Weiter“ fährt er langsam los. Heb ihn mitten in der Fahrt hoch und halt ihn, bis die Räder stehen.',
    dabei: 'Er fährt langsam. Jetzt hochheben.',
    async tue(m) { await m.pruefePlatz('vor dem Hochheben', 400); await m.rolle('hochheben beim Fahren', 30, 5000); },
  },
  {
    name: 'stupsen',
    text: 'Stell ihn auf den Boden. Nach „Weiter“ schiebst und stupst du ihn ein wenig, ohne ihn hochzuheben. Daran soll die App nicht denken, er sei hochgehoben.',
    dabei: 'Jetzt ein wenig schieben und stupsen.',
    tue: (m) => m.nimm('stupsen', 7000),
  },
  {
    name: 'Nase an der Wand',
    text: 'Stell ihn mit der Nase ganz an die Wand. Nach „Weiter“ drückt er zweimal kurz dagegen. Das ist Absicht.',
    dabei: 'Nicht anfassen.',
    async tue(m) {
      await m.nimm('Nase an der Wand', 2000);
      for (const tempo of [30, 50]) await m.rolle('drückt gegen die Wand', tempo, 1300, KRAFT);
    },
  },
  {
    name: 'schräg',
    text: 'Stell ihn etwa einen halben Meter vor die Wand und schräg, so dass er halb an ihr entlang schaut.',
    dabei: 'Nicht anfassen.',
    tue: (m) => m.nimm('schräg vor der Wand', 3000),
  },
  {
    name: 'aus und an',
    text: 'Zum Schluss: Tipp auf „Weiter“ und schalte den Roboter dann aus.',
    dabei: 'Schalte den Roboter jetzt aus.',
    tue: (m) => m.schalteAusUndAn(),
  },
];

export class Messung {
  // notiere(zeile) kommt in den Mitschnitt. sage(text): Mitten im Schritt gibt es etwas Neues zu tun.
  constructor(roboter, { notiere = () => {}, sage = () => {} } = {}) {
    this.roboter = roboter;
    this.notiere = notiere;
    this.sage = sage;
    this.signal = null;
    this.gefragt = 0;
    this.fehlt = 0;
    this.ergebnisse = [];
    this.vorlaeufig = [];
    this.verbindet = null;
  }

  // Macht einen Schritt. Gibt nichts zurück, wenn er geschafft ist, sonst einen Satz, was nicht stimmt.
  async mache(schritt, signal) {
    const { roboter } = this;
    Object.assign(this, { signal, gefragt: 0, fehlt: 0, vorlaeufig: [] });
    roboter.fangAn(signal);
    try {
      await this.verbinde();
      await this.bereit();
      await schritt.tue(this);
      if (!this.vorlaeufig.length) this.ergebnis(`${schritt.name}: ${this.gefragt} Messungen, ${this.fehlt} ohne Antwort`);
      this.ergebnisse.push(...this.vorlaeufig);
      return '';
    } catch (fehler) {
      // Vielleicht fährt er noch, wenn nur die Antwort verloren ging.
      await roboter.stoppe().catch(() => {});
      if (fehler.grund === 'keine-antwort') await roboter.wecke('Messfahrt').catch(() => {});
      const satz = fehler.satz ?? SAETZE[fehler.grund] ?? `Das ging schief: ${fehler.grund ?? fehler.message}`;
      this.notiere(`Einwand: ${satz}`);
      return satz;
    }
  }

  // Der Browser wartet auf einen Roboter, der aus ist, vielleicht ohne Ende. Dann läuft dieser Versuch
  // weiter, und beim nächsten Mal wartet die App auf denselben, statt einen zweiten anzufangen.
  async verbinde() {
    if (this.roboter.verbunden) return;
    this.verbindet ??= this.roboter.verbinde().finally(() => { this.verbindet = null; });
    let fertig = false;
    const versuch = this.verbindet.finally(() => { fertig = true; });
    versuch.catch(() => {});
    for (const bis = Date.now() + 30000; !fertig; await this.warte(50)) if (Date.now() > bis) throw new Einwand(SAETZE['nicht-gefunden']);
    await versuch;
  }

  // Kennt er alle Befehle? Einen unbekannten soll er nie bekommen, danach antwortet er nicht mehr.
  async bereit() {
    if (!ja(await this.roboter.miss(KANN)) || !await this.roboter.kannDirekt()) throw new Einwand('Dieser Roboter kennt die Befehle nicht, die er dafür braucht.');
  }

  ergebnis(zeile) { this.vorlaeufig.push(zeile); this.notiere(`Ergebnis: ${zeile}`); }

  pruefe() { if (this.signal.aborted) throw Object.assign(new Error('gestoppt'), { grund: 'gestoppt' }); }

  async warte(ms) { for (const bis = Date.now() + ms; Date.now() < bis;) { this.pruefe(); await pause(Math.min(100, Math.max(1, bis - Date.now()))); } this.pruefe(); }

  // Fragt einmal. Bleibt die Antwort aus, zählt das nur mit.
  async einmal(code) {
    this.pruefe();
    this.gefragt++;
    try { return await this.roboter.frage(code, 1000, SOFORT); } catch (fehler) {
      if (fehler.grund !== 'keine-antwort') throw fehler;
      this.fehlt++;
      return null;
    }
  }

  // Misst ms lang oder bis bis() stimmt. los: die Bewegung dazu, bei(werte): nach jeder Messung
  async nimm(name, ms, { was = ALLES, los, bei, bis = () => false } = {}) {
    this.pruefe();
    this.notiere(`${name} (${was.namen})`);
    const alle = [], anfang = Date.now();
    await los?.();
    while (Date.now() - anfang < ms && !bis()) {
      const werte = await this.einmal(was.code);
      if (werte !== null) { alle.push([werte].flat()); await bei?.(alle.at(-1)); }
      await pause(20);
    }
    return alle;
  }

  // Gibt die letzte Messung zurück. Ohne sicheren Abstand fährt er nicht los.
  async pruefePlatz(name, ms) {
    const alle = await this.nimm(name, ms), nah = mitte(alle.map(([cm]) => cm).filter((cm) => cm > 0));
    if (nah >= 70 && nah <= 160) return alle.at(-1);
    throw new Einwand(!alle.length ? 'Vom Roboter kommen keine Messwerte an. Darum fährt er nicht los.'
      : !(nah < 300) ? 'Er sieht vorne keine Wand.' : `Er sieht die Wand ${Math.round(nah)} cm vor sich. Es soll etwa 1 Meter sein.`);
  }

  async fahre(art, wieweit, tempo) {
    const { befehl, ms } = strecke(art, wieweit, tempo), { roboter } = this;
    let haelt = false;
    await this.nimm(`${art === 'turn' ? 'dreht' : 'fährt'} ${wieweit}, Tempo ${tempo}`, ms + 700, {
      los: () => roboter.frage(befehl, 3000),
      // Falls er doch näher an der Wand steht als gedacht
      bei: async ([cm]) => { if (art === 'straight' && wieweit > 0 && cm > 0 && cm < 9 && !haelt) { haelt = true; await roboter.sende(skript(HALT, SOFORT, 0)); } },
    });
  }

  // Fährt auf 60 cm los, und nach etwa 30 hält ihn die App an. Gibt zurück, wie weit er dann noch rollt.
  async bremse(tempo) {
    const { roboter } = this, start = await this.pruefePlatz('vor dem Bremsen', 400), { befehl, ms } = strecke('straight', 60, tempo);
    let los = 0, halt = 0, weit = 0, beimHalt = 0;
    await this.nimm(`fährt 60 und soll nach 30 halten, Tempo ${tempo}`, ms + 700, {
      los: async () => { await roboter.frage(befehl, 3000); los = Date.now(); },
      bei: async (werte) => {
        weit = amRad(start, werte);
        // Zählen die Räder nicht mit, gilt die Zeit.
        if (halt || weit < 30 && !(werte[0] > 0 && werte[0] < 9) && geschafft(60, tempo, Date.now() - los) < 45) return;
        beimHalt = weit;
        await roboter.sende(skript(HALT, SOFORT, 0));
        halt = Date.now();
        this.notiere(`Halt bei ${komma(weit)} cm`);
      },
      bis: () => halt && Date.now() - halt > 1200,
    });
    if (weit < 10) throw new Einwand('Die Räder zählen nicht mit. Diesen Schritt kannst du überspringen.');
    await this.fahre('straight', -Math.round(weit), 50);
    return weit - beimHalt;
  }

  // Jedes Tempo endet nach 0,6 Sekunden von selbst, darum schickt die App es immer wieder.
  async rolle(name, tempo, ms, was = ALLES) {
    this.pruefe();
    this.notiere(`${name}, Tempo ${tempo} (${was.namen})`);
    const anfang = Date.now();
    while (Date.now() - anfang < ms) {
      await this.einmal(`(${rolle(tempo, 600)},${NUR_VORNE.code})[1]`);
      await this.einmal(was.code);
    }
    while (Date.now() - anfang < ms + 1200) await this.einmal(was.code); // bis er steht
  }

  async piepse(mal) {
    const dauern = [];
    for (let i = 0; i < mal; i++) {
      const los = Date.now();
      await this.einmal(`cyberpi.audio.play_tone(${PIEPS.hoehe},${PIEPS.kurz})`);
      dauern.push(Date.now() - los);
      await pause(300);
    }
    this.notiere(`Piep, Antwort nach ms: ${dauern.join(' ')}`);
  }

  async frageOft(wo) {
    // Kurz sind drei Bluetooth-Pakete wie bei einer Frage unterwegs, lang sind elf.
    for (const [name, code] of [['kurze', zaehle()], ['lange', zaehle(`,"${'x'.repeat(160)}"`)]]) {
      await this.roboter.miss('setattr(mbot2,"zz",0)');
      this.notiere(`200 ${name} Fragen`);
      const anfang = Date.now(), dauern = [];
      let mal = 0, gezaehlt = 0, dabei = 0;
      while (mal < 200 && Date.now() - anfang < 60000) {
        const los = Date.now(), kam = await this.einmal(code);
        mal++;
        if (kam !== null) { dauern.push(Date.now() - los); gezaehlt = kam; dabei = mal; }
      }
      this.ergebnis(`Fragen ${wo}: ${mal} ${name}, ${mal - dauern.length} ohne Antwort, davon ${dabei - gezaehlt} nie angekommen. ${dauern.length ? `Meist ${mitte(dauern)} ms, höchstens ${Math.max(...dauern)} ms` : 'Gar keine Antwort'}`);
    }
  }

  // Geht ein Paket verloren, bekommt der Roboter einen halben Befehl. Findet er danach wieder hinein?
  async schickeHalbes() {
    const { roboter } = this, ganz = skript(NUR_VORNE.code, SOFORT, 0), nach = [];
    for (let i = 0; i < 10; i++) {
      this.notiere(i % 2 ? 'nur das Ende' : 'nur der Anfang');
      await roboter.sende(i % 2 ? ganz.slice(20) : ganz.slice(0, 20));
      let mal = 1;
      while (mal < 6 && await this.einmal(NUR_VORNE.code) === null) mal++;
      if (mal > 5) await roboter.wecke(NUR_VORNE.code);
      nach.push(mal > 5 ? 'nie' : mal);
      await this.warte(300);
    }
    this.ergebnis(`Halbes Paket: Er antwortet wieder auf Frage ${nach.join(' ')}`);
  }

  async reisseAb() {
    const { roboter } = this, start = await this.pruefePlatz('vor dem Abriss', 1000), { befehl, ms } = strecke('straight', 60, 50);
    await roboter.frage(befehl, 3000);
    const los = Date.now();
    await this.warte(700);
    this.notiere('Die App trennt die Verbindung');
    roboter.schliesse();
    await this.warte(1000); // Der Browser meldet das Trennen erst etwas später.
    const neu = Date.now();
    await this.verbinde();
    const dauer = Date.now() - neu;
    await this.bereit();
    const danach = (await this.nimm('nach dem Abriss', Math.max(1000, ms + 1000 - (Date.now() - los)))).at(-1), weit = danach ? amRad(start, danach) : NaN;
    this.ergebnis(`Abreißen: Von 60 cm fuhr er ${komma(weit)}, neu verbunden nach ${sekunden(dauer)}`);
    if (weit > 5 && weit < 70) await this.fahre('straight', -Math.round(weit), 50);
  }

  // Wie lange wartet der Browser auf einen Roboter, der aus ist? Hier geht es am Roboter vorbei direkt
  // an den Browser, sonst mischen sich die drei Versuche von oeffne() hinein.
  async schalteAusUndAn() {
    const { roboter } = this, { geraet } = roboter, anfang = Date.now();
    while (roboter.verbunden) { if (Date.now() - anfang > 60000) throw new Einwand('Der Roboter war die ganze Zeit an.'); await this.warte(100); }
    this.ergebnis(`Aus: gemerkt nach ${sekunden(Date.now() - anfang)}`);
    const los = Date.now(), dauern = [];
    let da = false, an = 0;
    this.sage('Lass ihn noch einen Moment aus.');
    while (!da) {
      const versuch = Date.now();
      let fertig = false;
      geraet.gatt.connect().then(() => { fertig = da = true; }, (fehler) => { fertig = true; this.notiere(`Verbinden scheitert: ${fehler.message}`); });
      try {
        while (!fertig) {
          if (!an && Date.now() - los > 12000) { an = Date.now(); this.sage('Schalte ihn jetzt wieder ein.'); }
          if (Date.now() - los > 90000) throw new Einwand('Der Roboter kam nicht wieder. Ist er eingeschaltet?');
          await this.warte(100);
        }
      } catch (fehler) { geraet.gatt.disconnect(); throw fehler; }
      dauern.push(sekunden(Date.now() - versuch));
      if (!da) await this.warte(1000);
    }
    this.ergebnis(`An: Verbinden ${dauern.length > 1 ? 'dauerte' : 'hing'} ${dauern.join(' / ')}${an ? `, ${sekunden(Date.now() - an)} nach der Bitte zum Einschalten` : ''}`);
    geraet.gatt.disconnect();
    await this.warte(1500);
    await this.verbinde();
  }
}
