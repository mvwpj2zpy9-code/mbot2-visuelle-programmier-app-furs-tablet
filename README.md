# Roboter-Fahrschule

Block-Programmierung für den Makeblock mBot2 auf dem iPad. Erste Version: fahren, drehen, Schleifen.

## Benutzen

1. Die Seite in der App **Bluefy** öffnen (Safari kann kein Bluetooth). Sie braucht eine HTTPS-Adresse.
2. Roboter einschalten, andere Roboter-Apps schließen, **Roboter verbinden**.
3. **Roboter los!** fährt live, **Probefahrt** nur auf dem Bildschirm. Im Menü überträgt **Auf den Roboter laden** das Programm; danach startet es am Roboter mit A und hält mit B.

Ohne Roboter geht nur die Probefahrt. Der Übungsplatz erscheint dafür von selbst und verschwindet beim Weiterbauen.

Beim Fahren zeigt jede Schleife ihre Runde, und das ganze Programm kommt ins Bild. Sonst ist dann nur noch **Stopp** zu sehen, er liegt über den Blöcken. Zwei Finger verschieben und zoomen die Blöcke.

## Aufbau

| Datei | Inhalt |
|---|---|
| `js/bloecke.js` | die Blöcke und der Editor |
| `js/ansicht.js` | Ausschnitt und Größe der Blöcke, Zwei-Finger-Bedienung |
| `js/programm.js` | Blöcke → Schritte → Python für den Roboter |
| `js/fahrt.js` | führt die Schritte live aus |
| `js/platz.js` | der gezeichnete Übungsplatz |
| `js/roboter.js`, `js/protokoll.js` | Bluetooth |
| `js/speicher.js` | Programme und frühere Versionen |

Kein Build-Schritt. Einen neuen Block beschreibt man in `bloecke.js` und sagt in `programm.js` und `fahrt.js`, was er tut.

## Prüfen

`npm start` öffnet die App unter http://localhost:8123. `npm test` prüft Logik und Oberfläche gegen einen nachgebauten Roboter (braucht Node, Python 3 und Playwright).

## Noch nicht am echten Roboter geprüft

- Ob **Stopp** eine laufende Bewegung mittendrin abbricht oder erst danach wirkt. Deshalb fährt ein Block höchstens 100 cm.
- Das Laden aus Bluefy heraus.
