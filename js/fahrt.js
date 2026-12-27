// Führt ein Programm Schritt für Schritt aus: immer auf dem Übungsplatz am
// Bildschirm und, wenn einer verbunden ist, gleichzeitig mit dem Roboter.

import { OB, TEMPO } from './programm.js';

export class Gestoppt extends Error {}

export function schlafe(ms, signal) {
  return new Promise((ok, nein) => {
    if (signal.aborted) { nein(new Gestoppt()); return; }
    const ende = () => { clearTimeout(uhr); nein(new Gestoppt()); };
    const uhr = setTimeout(() => { signal.removeEventListener('abort', ende); ok(); }, ms);
    signal.addEventListener('abort', ende, { once: true });
  });
}

// beiSchritt(id): dieser Block ist dran. beiRunde([{id, runde, von}]): von außen
// nach innen, in welcher Runde jede Schleife gerade ist. von ist null bei „für immer“.
// Dazwischen stehen als {id, ja} die „wenn“, in denen er gerade ist.
// beiNichts(schritt): „fahre bis“ oder „drehe, bis frei“ hat nichts gefunden, danach geht es weiter.
// Bei „fahre“ mit Tempo „nach Abstand“: Er blieb stehen, weil vorne zu wenig oder genug Platz war.
// lausche(horcht): wie oft es klatscht, 0 bis 2. horcht wie in programm.js
// warteBis(zeichen): fertig, wenn die Hand kommt, es klatscht oder der Joystick gedrückt ist.
// warteBis('hand', true): Gleich folgt er ihr. Dann darf sie auch schon da sein.
export async function fahreProgramm(programm, { platz, roboter, signal, warteBis, lausche, beiSchritt = () => {}, beiRunde = () => {}, beiNichts = () => {} }) {
  let tempo = TEMPO.normal, nachAbstand = false, piepser = false;
  const runden = [];
  let gehoert = 0;

  if (roboter) {
    roboter.wand = null; // Vielleicht hat ihn inzwischen jemand umgesetzt.
    roboter.gestoppt = signal.aborted;
  }

  const bewege = (amBildschirm, echt) => Promise.all([amBildschirm, echt]);
  // Sucht er etwas, weiß nur der echte, wann er da ist, und der Übungsplatz ist nicht zu sehen. Ausnahme:
  // Bei einer Aufgabe sucht der am Bildschirm in seiner Welt mit. Es gilt, was der echte findet.
  const beide = async (tue) => (roboter && platz.sterne?.length ? (await bewege(tue(platz, false), tue(roboter, piepser)))[1] : tue(roboter ?? platz, piepser));

  const zeigeRunden = () => beiRunde(runden.map((r) => ({ ...r })));

  async function schleife(schritt) {
    const stand = { id: schritt.id, runde: 0, von: schritt.mal ?? null };
    runden.push(stand);
    while (stand.von === null || stand.runde < stand.von) {
      stand.runde++;
      zeigeRunden();
      const beginn = Date.now();
      await alle(schritt.drin);
      // Eine leere Schleife darf das iPad nicht blockieren.
      if (Date.now() - beginn < 5) { beiSchritt(schritt.id); await schlafe(20, signal); }
    }
    runden.pop();
    zeigeRunden();
  }

  async function wenn({ id, ob, abstand, horcht, dann, sonst }) {
    const { mal } = OB[ob];
    if (mal && horcht !== null) gehoert = await lausche(horcht);
    const ja = mal ? gehoert === mal : await (roboter ?? platz).sieht(ob, abstand, signal);
    runden.push({ id, ja });
    zeigeRunden();
    const weiter = ja ? dann : sonst;
    if (weiter.length) await alle(weiter);
    else await schlafe(500, signal); // damit man die Antwort sieht
    runden.pop();
    zeigeRunden();
  }

  async function alle(schritte) {
    for (const s of schritte) {
      if (signal.aborted) throw new Gestoppt();
      if (!s.drin) beiSchritt(s.id);
      switch (s.tut) {
        case 'fahre':
          if (nachAbstand) { if (!await beide((r, piept) => r.fahreNachAbstand(s.cm, signal, piept))) beiNichts(s); break; }
          await bewege(platz.fahre(s.cm, tempo, signal), roboter?.fahre(s.cm, tempo)); break;
        case 'drehe': await bewege(platz.drehe(s.grad, tempo, signal), roboter?.drehe(s.grad, tempo)); break;
        case 'fahre_bis': if (!await beide((r, piept) => r.fahreBis(s.ziel, tempo, s.abstand, signal, piept, nachAbstand))) beiNichts(s); break;
        case 'drehe_bis': if (!await beide((r) => r.dreheBis(s.sinn, signal))) beiNichts(s); break;
        // Auf dem Übungsplatz kommt die Hand von selbst.
        case 'folge': if (roboter) await warteBis('hand', true); await (roboter ?? platz).folge(signal, piepser); break;
        case 'augen': await bewege(platz.augen(s.augen, signal), roboter?.augen(s.augen)); break;
        case 'piepser': piepser = s.an; await (roboter ?? platz).schalte(s.an, signal); break;
        case 'tempo': tempo = s.tempo; nachAbstand = Boolean(s.nachAbstand); await schlafe(150, signal); break;
        case 'warte': await schlafe(s.sekunden * 1000, signal); break;
        case 'licht': await bewege(platz.licht(s.farbe, signal), roboter?.licht(s.farbe)); break;
        case 'ton': await bewege(platz.ton(s.ton, signal), roboter?.ton(s.ton)); break;
        case 'warte_bis': await warteBis(s.zeichen); break;
        case 'wenn': await wenn(s); break;
        default: await schleife(s);
      }
    }
  }

  await alle(programm);
}
