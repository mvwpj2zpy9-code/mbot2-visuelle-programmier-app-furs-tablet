# Roboter-Fahrschule

Block-Programmierung für den Makeblock mBot2 auf dem iPad: fahren, drehen, Schleifen, mit Wörtern oder mit Bildern.

## Benutzen

1. Die Seite in der App **Bluefy** öffnen (Safari kann kein Bluetooth). Sie braucht eine HTTPS-Adresse.
2. **Probefahrt** lässt das Programm auf dem Bildschirm fahren, ganz ohne Roboter.
3. Roboter einschalten, andere Roboter-Apps schließen, **Roboter verbinden**. An der Stelle steht dann der Zustand; ein Tipp darauf zeigt den Akku und **Trennen**.
4. Erst jetzt gibt es **Roboter los!** (fährt live, statt der Probefahrt) und **Hochladen**. Hochgeladen startet das Programm am Roboter mit A und hält mit B.

Oben links: neues Programm (Blatt) und Programm öffnen (Ordner), gespeichert wird von selbst. Beim Öffnen zeigt jedes Programm seine Spur als Bild. Ein Tipp auf den Programmnamen klappt **Umbenennen**, **Frühere Versionen** und **Löschen** auf. Der Übungsplatz erscheint für die Probefahrt von selbst und verschwindet beim Weiterbauen.

Beim Fahren zeigt jede Schleife ihre Runde, und das ganze Programm kommt ins Bild. Sonst ist dann nur noch **Stopp** zu sehen, er liegt über den Blöcken. Ein neues Programm gibt es mit **Wörtern** oder mit **Bildern**: Pfeile, ein kleines Wort darunter, Felder statt Zentimeter (ein Feld sind 20 cm) und Vierteldrehungen statt Grad. Zwei Finger verschieben und zoomen die Blöcke. Zahlen stellt man an einem Rad ein, kleine einzeln, große in Fünferschritten (37 cm sind 35 und noch 2). Ein Tipp auf einen Block zeigt Kopieren und Löschen.

## Programme sichern

Die Programme liegen nur im Browser des iPads. Im Ordner oben links steht unten **Für Eltern: Programme sichern**. **Alle sichern** legt alle Programme mit ihren früheren Versionen in eine Datei, am besten in iCloud Drive. **Aus Datei holen** bringt sie zurück, auch auf ein anderes Gerät. Dabei wird nichts überschrieben.

Von selbst hebt die App vor der ersten Änderung des Tages eine Kopie auf und holt sie, falls der Speicher beschädigt ist.

## Aufbau

| Datei | Inhalt |
|---|---|
| `js/bloecke.js` | die Blöcke und der Editor |
| `js/bildfeld.js` | die Bilder auf den Bilderblöcken |
| `js/zahlenrad.js` | Zahlen einstellen durch Drehen an einem Rad, wie am Datum im Kalender |
| `js/blockmenue.js` | Kopieren und Löschen nach Tipp auf einen Block |
| `js/ansicht.js` | Ausschnitt und Größe der Blöcke, Zwei-Finger-Bedienung |
| `js/programm.js` | Blöcke → Schritte → Python für den Roboter |
| `js/fahrt.js` | führt die Schritte live aus |
| `js/platz.js` | der Übungsplatz: bewegt den Roboter und zeichnet seine Spur |
| `js/teppich.js` | malt den Spielteppich darunter und den Roboter von oben |
| `js/spurbild.js` | kleines Bild der Spur für „Programm öffnen“ |
| `js/roboter.js`, `js/protokoll.js` | Bluetooth |
| `js/speicher.js` | Programme, frühere Versionen, Kopie und Sicherung |

Kein Build-Schritt. Einen neuen Block beschreibt man in `bloecke.js` und sagt in `programm.js` und `fahrt.js`, was er tut.

## Prüfen

`npm start` öffnet die App unter http://localhost:8123. `npm test` prüft Logik und Oberfläche gegen einen nachgebauten Roboter. Es braucht Node, Python 3 und Playwright (`npm ci`, dann `npx playwright install`).

| Einstellung | Wirkung |
|---|---|
| `NUR='^Stopp' npm run test:app` | nur Fälle, deren Name passt |
| `MAL=5 …` | jeden Fall fünfmal, um Wackler zu finden |
| `BILDER=ordner …` | Bildschirmfotos ablegen |
| `BROWSER=webkit …` | mit der Technik des iPads statt Chromium |

GitHub prüft jeden Stand von selbst mit beiden Browsern (`.github/workflows/pruefen.yml`). Online geht `main` nur, wenn alles grün ist. Dafür muss in **Settings → Pages** als Source **GitHub Actions** stehen.

## Noch nicht am echten Roboter geprüft

- Ob **Stopp** eine laufende Bewegung mittendrin abbricht oder erst danach wirkt. Deshalb fährt ein Block höchstens 100 cm.
- Das Hochladen aus Bluefy heraus.
- Ob Bluefy beim **Sichern** das Teilen-Menü zeigt.
