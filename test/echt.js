// Protokolle vom echten Roboter (Firmware 44.01.011). Daran wird der nachgebaute gemessen, siehe zufall.test.js.
// Neue Protokolle hier dazu: Passt eines nicht, ist zuerst der nachgebaute Roboter falsch und nicht die Messung.
// takt: Millisekunden je Messung, werte: was der Sensor dabei sagte
export const FAHRTEN = [
  { tempo: 80, abstand: 10, piept: true, takt: 104, werte: [49.1, 48.6, 47.7, 41.8, 37.7, 31, 300, 22.5, 14.7, 10.2] }, // Das Tempo steht nicht im Protokoll.
  { tempo: 80, abstand: 20, takt: 113, werte: [59.7, 59.7, 59.3, 57.3, 55.3, 52.1, 51.6, 48.6, 41, 37.9, 36, 32.2, 28.6, 26.1, 23.5, 21.8] },
  { tempo: 80, abstand: 20, takt: 104, werte: [97, 97, 97, 96.4, 94.6, 92.5, 88.4, 86, 83.2, 79.4, 76.6, 73.4, 69.7, 66.8, 64.1, 61.2, 55, 55, 49.3, 45.1, 43, 41.2, 40, 39.6, 39.6] },
  { tempo: 80, abstand: 20, takt: 104, werte: [39.6, 39.6, 39.3, 38.6, 37.7, 33.7, 29.6, 30.8, 25, 23.4, 22.7] },
  { tempo: 80, abstand: 20, takt: 102, werte: [95.7, 95.7, 95.7, 93.9, 92.2, 89.8, 85.6, 82.4, 79.1, 75.4, 72.1, 69.3, 65, 63.1, 58.4, 56, 54.9, 51.3, 46.9, 43.3, 39.7, 38.3, 37.4, 37.4, 37.4] },
  { tempo: 80, abstand: 20, takt: 107, werte: [37.4, 37.4, 37.6, 39.2, 300, 31.5, 27.5, 26.2, 23.1, 21.9] },
];
// Schickt eine Messung zugleich ein Tempo, dauert sie länger.
export const TAKTE = [
  { zeile: 'Flüssig der Hand nach', takt: 195, tut: { tut: 'folge' }, ab: 17.2 },
  { zeile: 'Flüssig drehen', takt: 283, tut: { tut: 'drehe_bis', sinn: 1 }, ab: 13.6 },
];
