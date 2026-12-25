# Roboter-Fahrschule

Block-Programmierung für den Makeblock mBot2 auf dem iPad: fahren, drehen, Schleifen, Licht, Töne und Warten auf Klatschen, Hand oder Joystick, mit Wörtern oder mit Bildern.

## Benutzen

1. Die Seite in der App **Bluefy** öffnen (Safari kann kein Bluetooth). Sie braucht eine HTTPS-Adresse.
2. **Probefahrt** lässt das Programm auf dem Bildschirm fahren, ganz ohne Roboter.
3. Roboter einschalten, andere Roboter-Apps schließen, **Roboter verbinden**. An der Stelle steht dann der Zustand; ein Tipp darauf zeigt den Akku und **Trennen**.
4. Erst jetzt gibt es **Roboter los!** (fährt live, statt der Probefahrt) und **Hochladen**. Hochgeladen startet das Programm am Roboter mit A und hält mit B.

Oben links: neues Programm (Blatt) und Programm öffnen (Ordner), gespeichert wird von selbst. Beim Öffnen zeigt jedes Programm seine Spur als Bild. Ein Tipp auf den Programmnamen klappt **Umbenennen**, **Frühere Versionen** und **Löschen** auf. Der Übungsplatz erscheint für die Probefahrt von selbst und verschwindet beim Weiterbauen.

Beim Fahren zeigt jede Schleife ihre Runde, und das ganze Programm kommt ins Bild. Sonst ist dann nur noch **Stopp** zu sehen, er liegt über den Blöcken. Ein neues Programm gibt es mit **Wörtern** oder mit **Bildern**: Pfeile, ein kleines Wort darunter, Felder statt Zentimeter (ein Feld sind 20 cm) und Vierteldrehungen statt Grad. Zwei Finger verschieben und zoomen die Blöcke. Zahlen stellt man an einem Rad ein, kleine einzeln, große in Fünferschritten (37 cm sind 35 und noch 2). Ein Tipp auf einen Block zeigt Kopieren und Löschen.

## Licht, Ton und „warte bis“

**Licht** färbt die fünf Lämpchen am CyberPi, bis ein anderes Licht kommt. Es bleibt nach der Fahrt an und geht beim nächsten Start oder mit Stopp aus. **Ton** spielt einen eingebauten Klang und wartet, bis er zu Ende ist.

**Warte bis** hält das Programm an, bis etwas passiert:

| Zeichen | So erkennt es der Roboter |
|---|---|
| es klatscht, 2-mal | Ein kurzer Knall, der deutlich lauter ist als die Ruhe im Raum. Beim Doppelklatschen kommt der zweite höchstens 1,5 Sekunden nach dem ersten. Er horcht nur im Stand, weil Motoren und Lautsprecher direkt neben dem Mikrofon sitzen. |
| Hand | Etwas ist weniger als 20 cm vor den „Augen“. Unter 5 cm sehen sie nichts mehr. |
| Joystick | gedrückt oder in eine Richtung gekippt. A und B sind schon Start und Stopp. |

Hand und Joystick müssen dabei neu kommen: Wer sie vom letzten Mal noch hält, muss erst loslassen. Bei der Probefahrt tippt man stattdessen auf die gelbe Karte. In echt zeigt die Karte mit einem Balken, wie laut oder wie nah es gerade ist.

Hört der Roboter zu schlecht oder zu gut, ändert man `LAUT` in `js/programm.js`.

## Programme sichern

Die Programme liegen nur im Browser des iPads. Im Ordner oben links steht unten **Für Eltern: Programme sichern**. **Alle sichern** legt alle Programme mit ihren früheren Versionen in eine Datei, am besten in iCloud Drive. **Aus Datei holen** bringt sie zurück, auch auf ein anderes Gerät. Dabei wird nichts überschrieben.

Von selbst hebt die App vor der ersten Änderung des Tages eine Kopie auf und holt sie, falls der Speicher beschädigt ist.

## Aufbau

| Datei | Inhalt |
|---|---|
| `js/bloecke.js` | die Blöcke und der Editor |
| `js/bilder.js` | alle Bilder auf Blöcken, Kacheln und Sprechblasen |
| `js/bildfeld.js` | das Bild mit dem kleinen Wort auf den Bilderblöcken |
| `js/kachelfeld.js` | Farben, Töne und Zeichen auswählen durch Tipp auf eine Kachel |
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
- Licht, Töne, Hand, Joystick und Klatschen. Die Schwelle fürs Klatschen ist geschätzt. Live bringt die App dem Roboter das Horchen erst bei (`HORCHE` in `js/programm.js`). Klappt das nicht, fragt sie die Lautstärke über Bluetooth ab und kann kurze Klatscher verpassen.
- Ob Bluefy beim **Sichern** das Teilen-Menü zeigt.
