// Führt ein Programm Schritt für Schritt aus: immer auf dem Übungsplatz am
// Bildschirm und, wenn einer verbunden ist, gleichzeitig mit dem Roboter.

import { TEMPO } from './programm.js';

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
// beiNichts(ziel): „fahre bis“ hat nichts gefunden, danach geht es weiter.
// warteBis(zeichen): fertig, wenn die Hand kommt, es klatscht oder der Joystick gedrückt ist.
export async function fahreProgramm(programm, { platz, roboter, signal, warteBis, beiSchritt = () => {}, beiRunde = () => {}, beiNichts = () => {} }) {
  let tempo = TEMPO.normal;
  const runden = [];

  const bewege = (amBildschirm, echt) => Promise.all([amBildschirm, echt]);

  async function schleife(schritt) {
    const stand = { id: schritt.id, runde: 0, von: schritt.mal ?? null };
    runden.push(stand);
    while (stand.von === null || stand.runde < stand.von) {
      stand.runde++;
      beiRunde(runden.map((r) => ({ ...r })));
      const beginn = Date.now();
      await alle(schritt.drin);
      // Eine leere Schleife darf das iPad nicht blockieren.
      if (Date.now() - beginn < 5) { beiSchritt(schritt.id); await schlafe(20, signal); }
    }
    runden.pop();
    beiRunde(runden.map((r) => ({ ...r })));
  }

  async function alle(schritte) {
    for (const s of schritte) {
      if (signal.aborted) throw new Gestoppt();
      if (!s.drin) beiSchritt(s.id);
      switch (s.tut) {
        case 'fahre': await bewege(platz.fahre(s.cm, tempo, signal), roboter?.fahre(s.cm, tempo)); break;
        case 'drehe': await bewege(platz.drehe(s.grad, tempo, signal), roboter?.drehe(s.grad, tempo)); break;
        // Mit Roboter ist der Übungsplatz nicht zu sehen, und nur der echte weiß, wann er da ist.
        case 'fahre_bis': if (!await (roboter ?? platz).fahreBis(s.ziel, tempo, s.abstand, signal)) beiNichts(s.ziel); break;
        case 'tempo': tempo = s.tempo; await schlafe(150, signal); break;
        case 'warte': await schlafe(s.sekunden * 1000, signal); break;
        case 'licht': await bewege(platz.licht(s.farbe, signal), roboter?.licht(s.farbe)); break;
        case 'ton': await bewege(platz.ton(s.ton, signal), roboter?.ton(s.ton)); break;
        case 'warte_bis': await warteBis(s.zeichen); break;
        default: await schleife(s);
      }
    }
  }

  await alle(programm);
}
