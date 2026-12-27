// Messfahrt für Eltern: Der Roboter steht, fährt und wird hochgehoben, und die App schreibt mit, was
// er dabei misst. Daran wird der nachgebaute Roboter in den Tests gemessen, und daraus kommt, woran
// die App Hochheben oder eine Wand vor der Nase erkennt.
//
// Er fährt nur mit strecke(), rolle() und drehung(), also immer mit festem Ende.

import { SOFORT, skript, strecke, rolle, ja } from './protokoll.js';
import { PIEPS } from './programm.js';

const pause = (ms) => new Promise((ok) => setTimeout(ok, ms));

// Rad: Grad seit dem Einschalten, vorwärts zählt EM1 hoch und EM2 herunter. a: Beschleunigung in m/s²,
// im Stand ist az etwa -9,8. Drehung: Grad, gegen den Uhrzeigersinn wird es mehr.
const VORN = 'c.ultrasonic2.get(1),m.EM_get_angle("EM1"),m.EM_get_angle("EM2")';
const ALLES = { namen: 'cm Rad1 Rad2 ax ay az Drehung Ruck', code: `(lambda c,m:[${VORN},c.get_acc("x"),c.get_acc("y"),c.get_acc("z"),c.get_yaw(),c.get_shakeval()])(cyberpi,mbot2)` };
const KRAFT = { namen: 'cm Rad1 Rad2 Tempo1 Kraft1 Kraft2 ax ay', code: `(lambda c,m:[${VORN},m.EM_get_speed("EM1"),m.EM_get_power("EM1"),m.EM_get_power("EM2"),c.get_acc("x"),c.get_acc("y")])(cyberpi,mbot2)` };
const NUR_VORNE = { namen: 'cm', code: 'cyberpi.ultrasonic2.get(1)' };
const KANN = 'all([hasattr(cyberpi,n)for n in("get_acc","get_yaw","get_shakeval")]+[hasattr(mbot2,n)for n in("EM_get_angle","EM_get_speed","EM_get_power")])';
const HALT = 'mbot2.EM_stop("ALL")';

const zahl = (x) => (typeof x === 'number' ? Math.round(x * 10) / 10 : '?');
const mitte = (l) => [...l].sort((a, b) => a - b)[l.length >> 1];

// text: was zu tun ist, bevor es losgeht. dabei: was währenddessen dasteht.
// tue gibt einen Satz zurück, wenn etwas nicht stimmt. Dann kommt der Schritt noch einmal.
export const SCHRITTE = [
  {
    text: 'Stell den Roboter auf den Boden, gerade vor eine Wand, mit etwa 1 Meter Platz dazwischen. Dann fährt er von selbst sechsmal vor und zurück und dreht sich.',
    dabei: 'Nicht anfassen. Das dauert etwa 40 Sekunden.',
    async tue(m) {
      const steht = await m.nimm('steht', 3000), nah = mitte(steht.map((w) => w[0]));
      if (nah < 70 || nah > 160) return nah >= 300 ? 'Er sieht vorne keine Wand.' : `Er sieht die Wand ${Math.round(nah)} cm vor sich. Es soll etwa 1 Meter sein.`;
      await m.nimm('nur Abstand', 1500, { was: NUR_VORNE });
      for (const [tempo, cm] of [[80, 60], [50, 60], [30, 40]]) for (const sinn of [1, -1]) await m.fahre('straight', sinn * cm, tempo);
      for (const grad of [90, -90]) await m.fahre('turn', grad, 50);
      await m.piepse(5);
    },
  },
  {
    text: 'Der Roboter bleibt jetzt stehen. Nach „Weiter“ hebst du ihn hoch, hältst ihn kurz und stellst ihn wieder hin. Zweimal, so wie ein Kind es tun würde.',
    dabei: 'Jetzt hochheben und wieder hinstellen, zweimal.',
    tue: (m) => m.nimm('hochheben im Stand', 10000),
  },
  {
    text: 'Stell ihn wieder etwa 1 Meter vor die Wand. Nach „Weiter“ fährt er langsam los. Heb ihn mitten in der Fahrt hoch und halt ihn, bis die Räder stehen.',
    dabei: 'Er fährt langsam. Jetzt hochheben.',
    tue: (m) => m.rolle('hochheben beim Fahren', 30, 5000),
  },
  {
    text: 'Stell ihn auf den Boden. Nach „Weiter“ schiebst und stupst du ihn ein wenig, ohne ihn hochzuheben. Daran soll die App nicht denken, er sei hochgehoben.',
    dabei: 'Jetzt ein wenig schieben und stupsen.',
    tue: (m) => m.nimm('stupsen', 7000),
  },
  {
    text: 'Stell ihn mit der Nase ganz an die Wand. Nach „Weiter“ drückt er zweimal kurz dagegen. Das ist Absicht.',
    dabei: 'Nicht anfassen.',
    async tue(m) {
      await m.nimm('Nase an der Wand', 2000);
      for (const tempo of [30, 50]) await m.rolle('drückt gegen die Wand', tempo, 1300, KRAFT);
    },
  },
  {
    text: 'Zum Schluss: Stell ihn etwa einen halben Meter vor die Wand und schräg, so dass er halb an ihr entlang schaut.',
    dabei: 'Nicht anfassen.',
    tue: (m) => m.nimm('schräg vor der Wand', 3000),
  },
];

export class Messung {
  constructor(roboter, signal) {
    this.roboter = roboter;
    this.signal = signal;
    this.zeilen = [];
    roboter.fangAn(this.signal);
  }

  // Kennt er alle Befehle? Einen unbekannten soll er nie bekommen, danach antwortet er nicht mehr.
  async bereit() {
    const kann = ja(await this.roboter.miss(KANN)) && await this.roboter.kannDirekt();
    if (!kann) this.zeilen.push('Dieser Roboter kennt die Befehle nicht.');
    return kann;
  }

  pruefe() { if (this.signal.aborted) throw Object.assign(new Error('gestoppt'), { grund: 'gestoppt' }); }

  // Eine Zeile: Millisekunden seit dem Anfang, wie lange die Antwort dauerte, dann die Werte
  async einmal(anfang, was) {
    this.pruefe();
    const los = Date.now();
    let werte = null;
    try { werte = [await this.roboter.frage(was.code, 1000, SOFORT)].flat(); } catch (fehler) { if (fehler.grund !== 'keine-antwort') throw fehler; }
    this.zeilen.push(`${los - anfang} ${Date.now() - los}: ${werte ? werte.map(zahl).join(' ') : 'keine Antwort'}`);
    return werte;
  }

  async nimm(name, ms, { was = ALLES, los, bei } = {}) {
    this.pruefe();
    this.zeilen.push(`# ${name} (${was.namen})`);
    const alle = [], anfang = Date.now();
    await los?.();
    while (Date.now() - anfang < ms) {
      const werte = await this.einmal(anfang, was);
      if (werte) { alle.push(werte); await bei?.(werte); }
      await pause(20);
    }
    return alle;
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

  // Jedes Tempo endet nach 0,6 Sekunden von selbst, darum schickt die App es immer wieder. Zeilen mit
  // nur einem Wert gehören zu diesem Befehl, der Wert ist der Abstand.
  async rolle(name, tempo, ms, was = ALLES) {
    this.pruefe();
    this.zeilen.push(`# ${name}, Tempo ${tempo} (${was.namen})`);
    const anfang = Date.now();
    while (Date.now() - anfang < ms) {
      await this.einmal(anfang, { code: `(${rolle(tempo, 600)},${NUR_VORNE.code})[1]` });
      await this.einmal(anfang, was);
    }
    while (Date.now() - anfang < ms + 1200) await this.einmal(anfang, was); // bis er steht
  }

  async piepse(mal) {
    const dauern = [];
    for (let i = 0; i < mal; i++) {
      this.pruefe();
      const los = Date.now();
      await this.roboter.frage(`cyberpi.audio.play_tone(${PIEPS.hoehe},${PIEPS.kurz})`, 2000, SOFORT).catch((fehler) => { if (fehler.grund !== 'keine-antwort') throw fehler; });
      dauern.push(Date.now() - los);
      await pause(300);
    }
    this.zeilen.push(`# Piep, Antwort nach ms: ${dauern.join(' ')}`);
  }
}
