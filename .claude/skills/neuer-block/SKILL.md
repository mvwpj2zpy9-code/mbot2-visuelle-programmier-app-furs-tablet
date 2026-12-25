---
name: neuer-block
description: Einen Block für die Roboter-Fahrschule entwerfen, bauen oder umbauen, mit Wörtern und mit Bildern, am Bildschirm, live am Roboter und hochgeladen. Nutzen, sobald ein Block dazukommt, wegfällt, sich ändert oder der Roboter etwas Neues können soll.
---

# Neuer Block

## 1. Erst entwerfen und besprechen

- **Geht es ohne Lesen?** Jeder Block bekommt eine Bildversion. Einzige Ausnahme ist „wenn … sonst“.
- **Braucht er einen eigenen Platz?** Ist es dasselbe mit anderer Auswahl, gehört es in einen bestehenden Block. Der Kasten zeigt jede Gruppe ganz, am vollsten ist „Fahren“.
- **Braucht er eine Zahl?** Nur, wenn man den Unterschied am Roboter sieht. Vorher ausrechnen, was zum Beispiel 40 statt 100 cm ändert. Oft reichen zwei oder drei Kacheln.
- **Was passiert, wenn nichts kommt, die Verbindung abreißt oder jemand Stopp drückt?** Jede Bewegung braucht ein festes Ende.
- **Gibt es das wirklich?** Namen von Farben, Tönen und Stimmungen in fremdem Code oder der Doku von Makeblock nachsehen, nicht raten.

## 2. Die Stellen

| Datei | Was |
|---|---|
| `js/programm.js` | Auswahl als Tabelle (wie `ZIEL`, `TON`), Schritt in `schritt()`, Satz in `kurzfassung()`, Python in `zeilen()`, neue Hilfsfunktion in `pythonAus()`. Passen Blöcke hinein: `innen()`. Ist er allein noch kein Programm: `tutWas()` |
| `js/bloecke.js` | `block(…)` und `bildblock(…)`, beide in `GRUPPEN` |
| `js/bilder.js` | das Bild, Herkunft in `LIZENZEN.md` |
| `js/fahrt.js` | ein `case` für live. Ein Schalter, der weiter gilt (Tempo, Piepser), ist dort eine Variable, im Python auch |
| `js/platz.js`, `js/spurbild.js` | wenn er den Roboter bewegt: Übungsplatz und Vorschaubild |
| `js/roboter.js`, `js/schleife.js` | wenn der Roboter dabei misst oder lenkt, siehe 3 |
| `js/app.js` | nur, wenn beim Fahren etwas zu sagen ist, etwa „nichts gefunden“ |

Fällt ein Block weg oder heißt etwas anders: `erneuere()` in `js/programm.js` macht aus dem alten Programm ein neues, das dasselbe tut. Dazu gehört ein Test mit Schleifen und losen Blöcken.

## 3. Was der Roboter live kann

Gemessen am echten Roboter oder von anderen Projekten:

- Einmal fragen und antworten dauert etwa 0,1 Sekunden. Was schneller reagieren muss, läuft als Schleife auf ihm (`js/schleife.js`), nicht als Folge von Befehlen.
- Eine Schleife ist ein einziger Ausdruck von höchstens 200 Bytes. Helfer merkt er sich mit `merke()`. Kein `import`, denn dabei starten manche neu.
- Lange Funktionen hat er live nicht gelernt, warum, ist ungeklärt. Nichts Neues darauf bauen.
- Nach einem Fehler schweigt er, bis er neu in den Live-Modus kommt, und die Räder laufen weiter. Alles, was mitten in der Fahrt vorkommt, probiert die App darum vorher im Stand.
- Solange ein Ton spielt, misst er wohl nicht (so rechnet die App). Der Abstandssensor hinkt etwa 0,1 Sekunden hinterher und sieht unter 5 cm nichts.
- Immer eine Notlösung aus der Ferne dazu, und im Protokoll eine Zeile, die sagt, welcher Weg läuft und warum.
- Räder: `mbot2.drive_speed(links, -rechts)`, in Umdrehungen pro Minute. Eine Umdrehung pro Minute sind 0,34 cm in der Sekunde, der Radstand ist 11,7 cm.

Auf dem Roboter läuft MicroPython 1.11, und das kann weniger als Python. Neue Ausdrücke dort ausprobieren, bevor sie online gehen:

```bash
MICROPYTHON=$(.claude/skills/neuer-block/micropython.sh /tmp/mp111) npm run test:logik
```

## 4. Tests

- `test/einheiten.test.js`: Wörter und Bilder ergeben dasselbe Python. Fahrten im Modell mit verspätetem und rauschendem Sensor: Ziel erreicht, kein Halt unterwegs, Stopp, Sensor fällt aus, nichts da.
- `test/ablauf.js`: `falscherRoboter()` muss den neuen Befehl kennen. Unbekanntes beantwortet er mit `None`, dann ist ein Test leicht grün, ohne etwas zu prüfen. Dazu die Zahl der Blöcke im Fall „Reiter“ und die Liste `ALLE` anpassen.
- Immer beide Wege: Der Roboter kann es selbst, und er kann es nicht (`'dumm'`, `'stur'`).

## 5. Fertig

README: was der Block tut, und unter „Noch nicht am echten Roboter geprüft“, was offen ist. Dann der Skill `veroeffentlichen`.
