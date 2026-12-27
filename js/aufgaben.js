// Kleine Aufgaben für den Einstieg: Auf dem Übungsplatz liegen Sterne, der Roboter soll über alle
// fahren. Was dafür zu tun ist, sieht man, ohne zu lesen, und es gibt mehr als eine Lösung.
//
// sterne: [x, y] in Zentimetern vom Start aus, oben ist minus. mauer: so weit ist es bis zur Wand.

import { FELD } from './programm.js';
import { BILDER } from './bilder.js';

const felder = (...orte) => orte.map(([x, y]) => [x * FELD, y * FELD]);

export const AUFGABEN = [
  { sterne: felder([0, -3]) },                              // geradeaus
  { sterne: felder([0, 2]) },                               // hinter ihm
  { sterne: felder([0, -2], [2, -2]) },                     // um die Ecke
  { sterne: felder([0, -2], [-2, -2], [-2, -4]) },          // erst nach links, dann wieder geradeaus
  { sterne: felder([1, -1], [2, -2], [3, -3]) },            // eine Treppe: dreimal dasselbe
  { sterne: felder([0, -2], [2, -2], [2, 0]) },             // ein Viereck: wieder dreimal dasselbe
  { sterne: [[0, -70], [70, -70], [70, 70]], mauer: 90 },   // Dreieinhalb Felder: Zählen reicht nicht, der Sensor schon.
  { sterne: [[0, -60], [52, -30]], art: 'woerter' },        // ein Dreieck: Vierteldrehungen reichen nicht
];

export const NAH = 9; // cm: So knapp daneben gilt der Stern noch.

// nummer: ab 1. Gibt es sie für diese Blöcke?
export const aufgabe = (nummer, art) => {
  const a = AUFGABEN[nummer - 1];
  return a && (a.art ?? art) === art ? a : null;
};

// Der Übungsplatz ganz klein: Start, Sterne und Wand
export function aufgabenbild({ sterne, mauer }) {
  const [xs, ys] = [0, 1].map((i) => [0, ...sterne.map((s) => s[i])]);
  const m = mauer ? mauer + 8 : 0;
  const [x1, x2, y1, y2] = [Math.min(...xs) - 20, Math.max(...xs) + 20, Math.min(...ys) - 20, Math.max(...ys) + 20];
  const halb = Math.max(m, 50, (x2 - x1) / 2, (y2 - y1) / 2), [x, y] = m ? [0, 0] : [(x1 + x2) / 2, (y1 + y2) / 2];
  const gross = Math.min(1.6, halb / 50); // Je weiter weg, desto größer gezeichnet, sonst erkennt man nichts.
  return `<svg class="aufgabenbild" viewBox="${x - halb} ${y - halb} ${2 * halb} ${2 * halb}" aria-hidden="true">
    ${mauer ? `<rect class="mauer" x="${-mauer - 4}" y="${-mauer - 4}" width="${2 * mauer + 8}" height="${2 * mauer + 8}"/>` : ''}
    <g transform="scale(${gross})"><rect class="raeder" x="-9" y="-4" width="18" height="9" rx="2"/><rect class="rumpf" x="-6.5" y="-10" width="13" height="19" rx="4"/><circle cx="-3" cy="-9.5" r="3"/><circle cx="3" cy="-9.5" r="3"/></g>
    ${sterne.map(([sx, sy]) => `<path class="stern" transform="translate(${sx} ${sy}) scale(${gross * 1.05}) translate(-12 -12)" d="${BILDER.stern}"/>`).join('')}
  </svg>`;
}
