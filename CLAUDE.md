# Roboter-Fahrschule

Web-App, mit der Grundschulkinder einen Makeblock mBot2 vom iPad aus mit Blöcken programmieren. Sie läuft in der App Bluefy, weil Safari kein Bluetooth kann. Aufbau, Dateien und Befehle: `README.md`.

Oberfläche, Code, Kommentare und Commits sind deutsch.

## Für wen

Zwei Gruppen, und jede Änderung muss für beide gehen:

- Kinder, die flüssig lesen: Wörterblöcke, Zentimeter, Grad.
- Kinder, die gerade lesen lernen: Bilderblöcke, Felder, Vierteldrehungen, kleine Wörter unter den Bildern.

Frage vor jedem neuen Block und jedem neuen Bildschirm: Geht das auch, ohne zu lesen? Bewusste Ausnahme ist „wenn … sonst“, das gibt es nur mit Wörtern.

## Entschieden, bitte nicht zurückdrehen

- **Platz:** So viel Bildschirm wie möglich gehört den Blöcken (mindestens zwei Drittel, ein Test prüft das). Alles andere erscheint nur, wenn es gerade etwas nützt. Vor jedem neuen Knopf klären, wann er kommt und wann er geht.
- **Oben, nicht unten:** keine feste Leiste am unteren Rand, kein Hamburger-Menü. Rechts oben der Reihe nach: verbinden, Zustand, erst dann Hochladen und Losfahren.
- **Kasten links:** drei Gruppen mit Reitern (Fahren, Licht & Ton, Ablauf), immer eine offen. Jede Gruppe passt auf dem iPad quer ganz ins Bild, ein Test prüft das. Ähnliche Wörterblöcke sind ein Block mit Auswahl („wiederhole“ mal oder für immer, „warte“ Sekunden oder bis …), aber nur, wo der Name schon sagt, was drinsteckt. Bilderblöcke bleiben einzeln.
- **Weniger Zahlen:** Eine Zahl kommt nur in einen Block, wenn man den Unterschied am Roboter sieht.
- **Beim Fahren** sind nur das Programm, der Übungsplatz (bei der Probefahrt) und Stopp zu sehen. Stopp liegt über den Blöcken und wirkt schon beim Berühren.
- **Zahlen** tippt man nie. Jede Zahl hat ein einziges Rad für die ganze Zahl, nie eins pro Stelle.
- **Zoomen** mit zwei Fingern, keine Plus- und Minus-Knöpfe.
- **Kontextmenüs** zeigen nur Symbole, jedes mit `aria-label`.
- **Aussehen „Spielteppich“:** helle Flächen, runde Karten, Schrift Fredoka, Lucide-Symbole, dunkle Schrift auf hellen Blöcken. Keine Schatten-Filter auf Blöcken, sie bremsen das iPad.
- **Für Eltern** gedachte Dinge sind zugeklappt und heißen „Für Eltern: …“.
- Tippflächen mindestens 44 Punkte, Textkontrast mindestens 4,5 zu 1.

## Technik

- Reines HTML, CSS und JavaScript ohne Build-Schritt und ohne Framework. Fremdes liegt fest in `vendor/` und steht in `LIZENZEN.md`.
- Die App lädt nichts von anderen Servern und schickt nichts weg.
- Gespeicherte Programme sind das Wertvollste hier. Alte Stände müssen lesbar bleiben: Blocktypen und Feldnamen nicht umbenennen, sonst in `erneuere()` in `js/programm.js` umsetzen und testen.
- Ein neuer Block braucht `js/bloecke.js` (Aussehen, `GRUPPEN`), `js/programm.js` (Schritt, Kurzfassung, Python), `js/fahrt.js` (live) und Tests. Passen andere Blöcke hinein, dann auch `innen()` in `js/programm.js`. Bewegt er den Roboter, dann auch `js/platz.js` und `js/spurbild.js`. Fragt er etwas am Roboter, dann auch `js/roboter.js`. Ein Schalter, der weiter gilt (Tempo, Piepser), steht in `js/fahrt.js` und im Python in einer Variablen.
- Was schnell reagieren muss, läuft auf dem Roboter, nicht über Bluetooth. Hochgeladen sind das Python-Funktionen in `js/programm.js`. Live fährt er mit `js/schleife.js`: ein einziger kurzer Ausdruck mit einer Schleife darin und einem Halt am Ende. Lange Funktionen konnte die App dem echten Roboter nicht beibringen, `lerne()` gibt es nur noch für Klatschen und „wenn“.
- In `js/schleife.js` kein `import` (manche Roboter starten dann neu), höchstens 200 Bytes je Befehl, nur was MicroPython 1.11 kennt (`next()` ohne Ersatzwert). Was mitten in der Fahrt einen Fehler auslösen könnte, probiert die App vorher im Stand (`uebe()`, `farbtakt()`, `schalte()` in `js/roboter.js`).
- Zu allem gibt es eine Notlösung aus der Ferne, und jede Bewegung hat ein festes Ende, falls die Verbindung abreißt.
- Auswahl ohne Zahlen: in Bilderblöcken immer das Kachelfeld (`js/kachelfeld.js`), in Wörterblöcken die Liste, Farben überall als Kacheln. Was wählbar ist, steht in Tabellen in `js/programm.js`. Nur Werte aus diesen Tabellen kommen ins Python.
- Ein Befehl an den Roboter hat höchstens 240 Bytes (`MAX_SKRIPT`). Längere verschluckt er ohne Antwort. Längeres Python kommt mit `lehre()` in Stücken an.
- Live nur Python schicken, das sicher keinen Fehler auslöst: Danach antwortet der Roboter nicht mehr, bis er neu in den Live-Modus kommt.

## Prüfen und veröffentlichen

- Vor jedem Push `npm test`. Bei sichtbaren Änderungen mit `BILDER=ordner` Bilder machen und ansehen: iPad quer, hochkant und Handy.
- Jeder Push auf `main` geht nach grüner Prüfung online, und Kinder benutzen den Stand sofort.
- Playwright bedient Finger und Roboter nur nachgestellt. Was nicht am echten iPad oder Roboter geprüft ist, so sagen und in der README unter „Noch nicht am echten Roboter geprüft“ führen.
- Aussagen zur Bedienbarkeit mit seriösen Quellen belegen, nicht nur behaupten.

## Öffentlich

Das Repo ist öffentlich. Keine Namen, Altersangaben, Mailadressen, Netzwerkdaten oder Zugänge hineinschreiben, auch nicht in Commits.
