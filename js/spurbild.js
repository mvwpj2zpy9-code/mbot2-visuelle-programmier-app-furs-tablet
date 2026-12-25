// Ein kleines Bild der Spur, die ein Programm fährt: So erkennt man es wieder,
// ohne zu lesen.

const HOECHSTENS = 400; // Strecken, dann ist auch „für immer“ gut zu erkennen
const GROSS = 64, MITTE = 50; // auf 100 × 100

export function spurVon(programm) {
  let x = 0, y = 0, grad = 0;
  const punkte = [[0, 0]];
  let rest = 5000; // Schritte, auch wenn sich dabei nichts bewegt
  const gehe = (schritte) => {
    for (const s of schritte) {
      if (punkte.length > HOECHSTENS || rest-- <= 0) return;
      if (s.tut === 'drehe' || s.tut === 'drehe_bis') grad += s.grad ?? 90 * s.sinn;
      else if (['fahre', 'fahre_bis', 'folge'].includes(s.tut)) {
        const cm = s.cm ?? 40; // Wie weit es bis zur Wand ist, weiß vorher niemand.
        x += Math.sin(grad * Math.PI / 180) * cm;
        y -= Math.cos(grad * Math.PI / 180) * cm;
        punkte.push([x, y]);
      } else if (s.drin) for (let i = 0; i < (s.mal ?? 12); i++) gehe(s.drin);
      else if (s.dann) { gehe(s.dann); gehe(s.sonst); } // beides einmal, damit man beides sieht
    }
  };
  gehe(programm);
  return punkte;
}

export function spurbild(programm) {
  const punkte = spurVon(programm);
  const [xs, ys] = [0, 1].map((i) => punkte.map((p) => p[i]));
  const [x1, x2, y1, y2] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const mass = GROSS / Math.max(x2 - x1, y2 - y1, 20);
  const [start, ...rest] = punkte.map(([x, y]) =>
    [MITTE + (x - (x1 + x2) / 2) * mass, MITTE + (y - (y1 + y2) / 2) * mass].map((n) => n.toFixed(1)));
  const weg = `M${[start, ...rest].map((p) => p.join(' ')).join('L')}`;
  return `<svg class="spurbild" viewBox="0 0 100 100" aria-hidden="true"><path class="rand" d="${weg}"/><path d="${weg}"/><circle cx="${start[0]}" cy="${start[1]}" r="6.5"/></svg>`;
}
