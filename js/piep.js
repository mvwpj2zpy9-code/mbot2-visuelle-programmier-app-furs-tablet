// Der Piepser bei der Probefahrt, damit man ihn auch auf dem Tablett hört.

import { PIEPS } from './programm.js';

let klang = null;

// Das iPad erlaubt Töne nur, wenn sie mit einem Tipp anfangen: Das ist der auf „Probefahrt“.
export function weckePiepser() {
  const Klang = globalThis.AudioContext ?? globalThis.webkitAudioContext;
  try {
    klang = Klang ? new Klang() : null;
    klang?.resume().catch(() => {});
  } catch { klang = null; } // Dann bleibt es bei den Wellen im Bild.
}

// Auch mitten im Ton
export function stillePiepser() {
  klang?.close().catch(() => {});
  klang = null;
}

export function piep(sekunden, hoehe = PIEPS.hoehe) {
  if (klang?.state !== 'running') return;
  const ton = klang.createOscillator(), laut = klang.createGain(), jetzt = klang.currentTime, ende = jetzt + sekunden;
  ton.frequency.value = hoehe;
  laut.gain.setValueAtTime(0.2, jetzt);
  laut.gain.setValueAtTime(0.2, ende - 0.01);
  laut.gain.linearRampToValueAtTime(0, ende); // Sonst knackt es am Ende.
  ton.connect(laut).connect(klang.destination);
  ton.start(jetzt);
  ton.stop(ende);
}
