---
name: neuer-block
description: Einen Block für die Roboter-Fahrschule entwerfen, bauen oder umbauen, mit Wörtern und mit Bildern, am Bildschirm und live am Roboter. Nutzen, sobald ein Block dazukommt, wegfällt, sich ändert oder der Roboter etwas Neues können soll.
---

# Neuer Block

## 1. Erst entwerfen und besprechen

- **Geht es ohne Lesen?** Jeder Block bekommt eine Bildversion. Einzige Ausnahme ist „wenn … sonst“.
- **Braucht er einen eigenen Platz?** Ist es dasselbe mit anderer Auswahl, gehört es in einen bestehenden Block. Der Kasten zeigt jede Gruppe ganz, am vollsten ist „Fahren“.
- **Braucht er eine Zahl?** Nur, wenn man den Unterschied am Roboter sieht. Vorher ausrechnen, was zum Beispiel 40 statt 100 cm ändert. Oft reichen zwei oder drei Kacheln.
- **Was passiert, wenn nichts kommt, die Verbindung abreißt oder jemand Stopp drückt?** Jede Bewegung braucht ein festes Ende. Fahrbefehle nur über `frage()` schicken und in `BEWEGT` (`js/roboter.js`) erfassen: Nur so kommt nach Stopp keiner mehr durch. Auch angelernte kurze Namen wie `los(` gehören hinein. Ein Test schickt jeden Fahrbefehl mit gesetzter Sperre.
- **Was, wenn der *Befehl* verloren geht und nicht die Antwort?** Woran merkt die App, dass er gar nicht fuhr?
- **Wie lange gilt ein Rückfall?** Wegen fehlender Antworten nur bis zum nächsten Start. Nur ein genannter Fehler gilt, bis neu verbunden wird.
- **Gibt es das wirklich?** Namen von Farben, Tönen und Stimmungen in fremdem Code oder der Doku von Makeblock nachsehen, nicht raten.

## 2. Die Stellen

| Datei | Was |
|---|---|
| `js/programm.js` | Auswahl als Tabelle (wie `ZIEL`, `TON`), Schritt in `schritt()`, Satz in `kurzfassung()`, Python in `zeilen()`, neue Hilfsfunktion in `pythonAus()`. Passen Blöcke hinein: `innen()`. Ist er allein noch kein Programm: `tutWas()` |
| `js/bloecke.js` | `block(…)` und `bildblock(…)`, beide in `GRUPPEN` |
| `js/bilder.js` | das Bild, Herkunft in `LIZENZEN.md` |
| `js/fahrt.js` | ein `case` für live. Ein Schalter, der weiter gilt (Tempo, Piepser), ist dort eine Variable, im Python auch |
| `js/platz.js`, `js/spurbild.js` | wenn er den Roboter bewegt: Übungsplatz und Vorschaubild. Bei einer Aufgabe fährt der am Bildschirm auch mit echtem Roboter mit, siehe `beide()` in `js/fahrt.js` |
| `js/aufgaben.js` | nur, wenn der Block eine eigene Aufgabe verdient. Dazu ihre Lösung im Test „Aufgaben: Jede ist zu schaffen“ |
| `js/roboter.js` | wenn der Roboter dabei misst oder fährt, siehe 3 |
| `js/app.js` | nur, wenn beim Fahren etwas zu sagen ist, etwa „nichts gefunden“ |

Hochladen hat gerade keinen Knopf (README, „Zurückgestellt: Hochladen“). Das Python trotzdem mitschreiben, damit kein Block fehlt, wenn es zurückkommt. Weicht es im Verhalten ab, dort dazuschreiben.

Fällt ein Block weg oder heißt etwas anders: `erneuere()` in `js/programm.js` macht aus dem alten Programm ein neues, das dasselbe tut. Dazu gehört ein Test mit Schleifen und losen Blöcken.

## 3. Was der Roboter live kann

**Regel:** Live bewegen nur `strecke()`, `rolle()` und `drehung()` aus `js/protokoll.js` die Räder und, wenn der Roboter die nicht kennt, `mbot2.straight()` und `mbot2.turn()`. Alle haben ein festes Ende im Roboter selbst. `drive_speed()` läuft weiter, bis jemand Stopp schickt, auch ohne Verbindung.

Gemessen am echten Roboter, von anderen Projekten oder in der Firmware nachgelesen:

- Einmal fragen und antworten dauert etwa 0,1 Sekunden.
- `ultrasonic2.get()` misst nicht, es liest den zuletzt gemeldeten Wert. Gibt es keinen, kommt 0. Neue Werte bringt ein Hintergrundprogramm auf dem Roboter. In einer Schleife ohne Pause kommt es wohl nicht dran, dann bleibt der Abstand stehen. Unter 5 cm sieht der Sensor nichts.
- Eine Schleife mit `drive_speed()` als einzelner Befehl, die am Sensor anhalten soll, ist am echten Roboter gescheitert: Er fuhr gegen die Wand, die Räder liefen weiter, der Piepser kam nur einmal.
- **Überholspur:** Normale Befehle warten in einer Schlange, bis der laufende fertig ist. Mit `SOFORT` rechnet er einen Ausdruck gleich und antwortet auch, während er fährt, denn `straight()` startet die Motoren und wartet dann nur (Firmware 44.01.011: `common_online.py`, `starter_shield.py`). Während er fährt, darf nur `SOFORT` hinaus. Ein normaler Befehl hängt fest und mit ihm alles danach, auch Stopp. Hält man ihn früher an, meldet er sich trotzdem erst, wenn die Fahrzeit um wäre. So fährt `fahreMitBlick()` zur Wand. Am echten Roboter geprüft: etwa alle 0,1 Sekunden kam ein frischer Abstand, dazwischen einmal 300, also kein Echo. Einem einzelnen „nichts da“ darum nie glauben: Im Stand fragt `vorne()` nach.
- **Die Strecke zählt mit:** Kein Echo (300), ein hängender Wert und unter 5 cm „blind“ sehen aus wie freie Bahn. Am echten Roboter hielt er mit Tempo „schnell“ 20 cm vor der Wand, fuhr wieder an und schob dagegen. Darum merkt sich die App in `this.wand`, wie weit die zuletzt gesehene Wand noch weg sein muss, und `vorne()` glaubt „weiter weg“ erst nach drei neuen Werten, die zusammenpassen, mit `vorne(true)` (schon unterwegs zur Wand) gar nicht. `vorMauer()` im Test kann kein Echo (`fehlt`), hängende (`haengt`) und falsche Werte (`irrt`) nachstellen. Jede Bewegung muss das fortschreiben (`rueckt()`) oder vergessen (`this.wand = null`).
- **Anhalten dauert:** Bis er steht, vergeht etwa eine halbe Sekunde (geschätzt: Wert verspätet, Frage, Befehl, Nachrollen). Bei „schnell“ sind das über 10 cm. Nach einem frühen Halt fährt er den Rest aus dem Stand.
- **Tempo mit Ende:** `mbot2.forward(tempo, sekunden)` schickt der Motorplatine das Tempo samt Dauer und wartet dann nur. `rolle()` schickt dasselbe ohne das Warten, so bleibt der Roboter ansprechbar, und die App kann das Tempo ändern, bevor es endet. Am echten Roboter geprüft: Er folgt der Hand flüssig, eine Runde dauert 195 ms statt 104, wohl weil der Befehl sieben Bluetooth-Pakete lang ist. Einzelne Werte sind falsch (22, **29**, 7,5 cm): Schneller werden darf er erst nach zwei passenden, bremsen sofort.
- **Zwei Blöcke hintereinander:** Vom letzten Messen bis zur ersten Bewegung des nächsten Blocks darf nicht viel Zeit vergehen. Mit einer neuen Messung im Stand und einer kleinen Pause je Block kam in „vorwärts, rückwärts“ eine Hand mit 10 cm in der Sekunde nachgestellt bis an den Roboter. Darum merkt sich `gleite()` den letzten Abstand kurz (`sah`).
- **Strecke ohne Warten:** `straight()` und `turn()` rechnen Winkel und Zeit aus, schicken sie der Motorplatine und schlafen dann. `strecke()` rechnet dasselbe und schickt es direkt, das Warten übernimmt die App. So ist er nach einem frühen Halt gleich wieder bereit, statt die ganze Fahrzeit abzuwarten. Die Rechnung ist in MicroPython 1.11 für 1376 Fahrten verglichen, und am echten Roboter klappt es: Nach Stopp fährt er sofort wieder los. Der nächste Fahrbefehl bricht die laufende Fahrt ab, darum erst nach der Zeit schicken.
- **Farbe unterwegs:** `get_color_sta()` liest wie `ultrasonic2.get()` einen gemeldeten Wert. Am echten Roboter klappt es bis Rot. Wie oft unterwegs ein neuer Wert kommt, steht nicht in der Firmware, das Protokoll zeigt es. Bei einer Farbe ist „immer gleich“ normal, ein hängender Sensor fällt also nicht auf. Darum das kurze Ende je Tempo und Schluss nach `SUCHWEITE`.
- **Drehen mit Ende:** `car_spd_mode_turn_left` und `car_spd_mode_turn_right` sind in der Firmware genauso gebaut wie `car_spd_mode_forward`: Tempo, Zeit, Anfahren, Bremsen. Bei Tempo 20 dreht er sich etwa 67 Grad in der Sekunde. Am echten Roboter geprüft, mit etwa einem Abstand alle 0,25 Sekunden, das sind 16 Grad.
- Antwortet er unterwegs nur jedes zweite Mal, ist das zu selten. Fehlende Antworten darum langsam abbauen (`stumm - 0.1`), nicht nach jeder Antwort auf null setzen.
- Einen kurzen Namen bekommt etwas Langes mit `setattr(mbot2,"name",lambda …)`. Texte so ablegen klappt am echten Roboter (Projekt d57udy/mbot2-control, 44.01.013), Funktionen sind noch Versuch.
- Kein `import` live, dabei starten manche neu. Höchstens 240 Bytes je Befehl.
- **Ja heißt 1:** Aus `True` und `False` macht er `1` und `0`, bevor er antwortet (`common_online.py`). Antworten mit `ja()` aus `js/protokoll.js` prüfen. Ein `=== true` ließ den Versuch „flüssig der Hand nach“ am echten Roboter gar nicht erst starten, während hier alles grün war.
- Bei `SOFORT` verschweigt er Fehler, es kommt nur keine Antwort. Den Namen des Fehlers nennt er, wenn man dasselbe normal schickt.
- Lange Funktionen galten live nie als gelernt. Wahrscheinlich hat er sie gelernt und mit `1` bestätigt, und die App nahm nur `true` an. Bis das am echten Roboter klar ist, nichts Neues darauf bauen. Im Protokoll steht dazu „klappt nur aus der Ferne (Antwort: …)“.
- Nach einem Fehler schweigt er, bis er neu in den Live-Modus kommt, und die Räder laufen weiter.
- Räder: `mbot2.drive_speed(links, -rechts)`, in Umdrehungen pro Minute (nur im hochgeladenen Programm). Eine Umdrehung pro Minute sind 0,34 cm in der Sekunde, der Radstand ist 11,7 cm.

**Soll er anders fahren als bisher?** Dann in dieser Reihenfolge:

1. Aufschreiben, worauf sich die neue Fahrt verlässt, zum Beispiel „der Abstand ändert sich, während die Schleife läuft“. Was davon ist am echten Roboter gemessen, was nur vermutet?
2. Das Vermutete im Stand messen lassen, mit stehenden Rädern: Hand vor dem Sensor bewegen, Werte ins Protokoll.
3. Ein Ende, das der Roboter ohne Sensor kennt. Der Sensor darf nur früher anhalten.
4. Als Versuch einbauen, am Anfang ausgeschaltet, mit einem Schalter auf der Karte unter „Verbunden“ (verstecken muss man ihn nicht). Klappt er nicht, schaltet er sich ab. Der alte Weg bleibt der Normalfall, bis am echten Roboter geprüft ist, dass der neue klappt.

Nach „klappt“ gehört zu jedem neuen Fahrweg ein Mitschnitt in die Tests: Knopf „Mitschnitte sichern“ in der App, dann `node test/abspielen.js DATEI`.

Auf dem Roboter läuft MicroPython 1.11, und das kann weniger als Python (`next()` ohne Ersatzwert zum Beispiel). Neues Python dort ausprobieren, bevor es online geht:

```bash
$(.claude/skills/neuer-block/micropython.sh /tmp/mp111) datei.py
```

## 4. Tests

- `test/einheiten.test.js`: Wörter und Bilder ergeben dasselbe Python. Fahrten im Modell: Ziel erreicht, Stopp, nichts da. Der nachgestellte Sensor muss schlechter sein als der echte: Er kommt zu spät, rauscht, bleibt hängen, meldet 0.
- `test/zufall.js`: Fährt oder misst der Block, gehört er in `plane()`, und was dabei nie passieren darf, in die Klagen. Fragen mit Motorbefehl dauern am echten Roboter 0,2 bis 0,3 Sekunden, ein Piep hält ihn etwa 0,2 Sekunden auf, und im Stand sagt der Sensor meist genau denselben Wert.
- `test/ablauf.js`: `falscherRoboter()` (in `test/roboter.js`) muss den neuen Befehl kennen. Auf Unbekanntes antwortet er nicht, und der Fall wird rot. Räder ohne festes Ende lässt er nicht durchgehen, diese Prüfung nicht aufweichen. Unterwegs braucht er wie der echte etwa 0,1 Sekunden je Frage, und alles Normale hängt fest, bis die Fahrzeit um ist. Dazu die Zahl der Blöcke im Fall „Reiter“ und die Liste `ALLE` anpassen.
- Immer beide Wege: Der Roboter kann es selbst, und er kann es nicht (`'dumm'`, `'stur'`).
- Grüne Tests zeigen nur, dass die App zum nachgestellten Roboter passt. Wer beides schreibt, macht in beidem denselben Denkfehler.

## 5. Fertig

README: was der Block tut, und unter „Noch nicht am echten Roboter geprüft“, was offen ist. Dann der Skill `veroeffentlichen`.
