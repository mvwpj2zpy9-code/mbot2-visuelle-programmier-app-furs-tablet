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
- **Oben, nicht unten:** keine feste Leiste am unteren Rand, kein Hamburger-Menü. Rechts oben der Reihe nach: verbinden, Zustand, erst dann Losfahren.
- **Hochladen ist zurückgestellt:** Zuerst soll alles vom Tablet aus gut fahren, darum gibt es dafür keinen Knopf. Den Code nicht löschen. Neue Blöcke bekommen weiter ihr Python, aber neue Regeln beim Fahren müssen dort nicht mitziehen. Was vor der Rückkehr zu tun ist, steht in der README unter „Zurückgestellt: Hochladen“.
- **Kasten links:** drei Gruppen mit Reitern (Fahren, Licht & Ton, Ablauf), immer eine offen. Jede Gruppe passt auf dem iPad quer ganz ins Bild, ein Test prüft das. Ähnliche Wörterblöcke sind ein Block mit Auswahl („wiederhole“ mal oder für immer, „warte“ Sekunden oder bis …), aber nur, wo der Name schon sagt, was drinsteckt. Bilderblöcke bleiben einzeln.
- **Neues Programm:** erst Bilder oder Wörter, dann ein leeres Blatt oder eine Aufgabe als kleines Bild. Nur bei einer Aufgabe steht der Übungsplatz schon beim Bauen daneben, weil man die Sterne sehen muss. Ein X schließt ihn. Eine Aufgabe erklärt sich ohne Text und ist mit Bildern und mit Wörtern zu schaffen, ein Test löst jede.
- **Blöcke antippen geht wie ziehen:** Ein Tipp im Kasten hängt den Block ans Programm. Beim Ziehen schnappt er etwa eine Blockhöhe weit ein, nicht erst auf den Punkt genau.
- **Weniger Zahlen:** Eine Zahl kommt nur in einen Block, wenn man den Unterschied am Roboter sieht.
- **Beim Fahren** sind nur das Programm, der Übungsplatz (bei der Probefahrt) und Stopp zu sehen. Stopp liegt über den Blöcken und wirkt schon beim Berühren.
- **Zahlen** tippt man nie. Jede Zahl hat ein einziges Rad für die ganze Zahl, nie eins pro Stelle.
- **Zoomen** mit zwei Fingern, keine Plus- und Minus-Knöpfe.
- **Kontextmenüs** zeigen nur Symbole, jedes mit `aria-label`.
- **Aussehen „Spielteppich“:** helle Flächen, runde Karten, Schrift Fredoka, Lucide-Symbole, dunkle Schrift auf hellen Blöcken. Keine Schatten-Filter auf Blöcken, sie bremsen das iPad.
- **Für Eltern** gedachte Dinge sind zugeklappt und heißen „Für Eltern: …“.
- Tippflächen mindestens 44 Punkte, Textkontrast mindestens 4,5 zu 1.

## Technik

- Reines HTML, CSS und JavaScript ohne Build-Schritt und ohne Framework. Nur beim Veröffentlichen stempelt `werkzeug/seite.js` den Stand an jede Adresse, damit nach einer neuen Version nie alte und neue Dateien zusammenkommen. Darum Dateien nur so einbinden: `import … from './datei.js'` und in `index.html` mit `src` oder `href`. Fremdes liegt fest in `vendor/` und steht in `LIZENZEN.md`.
- Die App lädt nichts von anderen Servern und schickt nichts weg.
- Gespeicherte Programme sind das Wertvollste hier. Alte Stände müssen lesbar bleiben: Blocktypen und Feldnamen nicht umbenennen, sonst in `erneuere()` in `js/programm.js` umsetzen und testen.
- Ein neuer oder geänderter Block berührt viele Dateien. Welche, und was der Roboter dabei kann, steht im Skill `neuer-block`.
- **Live bewegen nur drei Befehle aus `js/protokoll.js` die Räder:** `strecke()`, dieselbe Fahrt wie `mbot2.straight()` und `mbot2.turn()` gleich an die Motorplatine, `rolle()`, ein Tempo, das nach 0,6 Sekunden von selbst endet, und `drehung()`, dasselbe auf der Stelle. Kennt der Roboter sie nicht, gelten `straight()` und `turn()`. Der Roboter kennt also immer das Ende, bevor er losfährt. Wer unterwegs messen will, nimmt `SOFORT` (`fahreMitBlick()` in `js/roboter.js`), und das darf nur früher anhalten. Kein `drive_speed()`, `forward()` oder `turn_right()` live, auch nicht in einer Schleife mit Sensor. `test/ablauf.js` prüft das in jedem Fall.
- Was schnell reagieren muss (klatschen), läuft als Python-Funktion auf dem Roboter, live und hochgeladen dieselbe. Live bringt `lerne()` sie ihm vor der Fahrt bei (`LERNSTOFF` in `js/roboter.js`). Am echten Roboter läuft bisher immer die Notlösung aus der Ferne, und die ist dort geprüft: Er bestätigt das Gelernte mit `1` statt `True`, und `lerne()` lässt nur `true` gelten. Ob das Gelernte dort funktioniert, weiß noch niemand. Umstellen nur als Versuch.
- Auswahl ohne Zahlen: in Bilderblöcken immer das Kachelfeld (`js/kachelfeld.js`), in Wörterblöcken die Liste, Farben überall als Kacheln. Was wählbar ist, steht in Tabellen in `js/programm.js`. Nur Werte aus diesen Tabellen kommen ins Python.
- Ein Befehl an den Roboter hat höchstens 240 Bytes (`MAX_SKRIPT`). Längere verschluckt er ohne Antwort. Längeres Python kommt mit `lehre()` in Stücken an.
- Fragt die App den Roboter etwas mit Ja oder Nein, antwortet er `1` oder `0`, nicht `True` oder `False` (gelesen in der Firmware 44.01.011). Immer mit `ja()` aus `js/protokoll.js` prüfen. Der nachgestellte Roboter antwortet genauso.
- Live nur Python schicken, das sicher keinen Fehler auslöst: Danach antwortet der Roboter nicht mehr, bis er neu in den Live-Modus kommt.
- Für neuen Code gilt, für alten nach und nach:
  - Alles, was auf Bluetooth wartet, hat eine Frist: verbinden, schreiben, fragen.
  - Zustand gehört in den Konstruktor. Von außen setzt niemand Felder des Roboters, dafür gibt es Methoden.
  - Zahlen über den echten Roboter stehen in einer Tabelle, mit Herkunft: gemessen, Firmware oder geschätzt.

## Fahren: was am echten Roboter klappt, bleibt

Einmal ersetzte eine neue, flüssigere Fahrt die alte, die am echten Roboter vor der Wand hielt. Alle Tests waren grün, der echte Roboter fuhr gegen die Wand. Der nachgestellte Sensor lieferte bei jeder Abfrage einen frischen Wert, der echte wahrscheinlich nicht. Seitdem gilt:

- Ein Fahrweg, der in der README unter „Am echten Roboter geprüft“ steht, wird nicht ersetzt, bevor der neue auch dort steht. Nachgestellte Tests ersetzen das nicht, egal wie viele es sind.
- Neues Fahrverhalten kommt zuerst als Versuch neben dem alten, am Anfang ausgeschaltet, mit Schalter auf der Karte unter „Verbunden“. Erst nach „klappt“ vom echten Roboter wird es der Normalfall.
- Ein Messwert, der fehlt (0), hängt oder zu spät kommt, darf nie zu einer Fahrt ohne Ende führen. Dafür gibt es Tests mit totem und mit hängendem Sensor.
- Ein Sensorwert darf ihn nie weiter schicken, als die Wand am Anfang weg war. Der echte Roboter hielt mit Tempo „schnell“ 20 cm davor, fuhr wieder an und schob dagegen, wahrscheinlich wegen eines falschen Abstands im Stand. Wer im Stand nach vorne misst, nimmt `vorne()`, das rechnet die gefahrene Strecke mit.
- Eine Erklärung für einen Fehler muss zu allem passen, was am echten Roboter zu sehen war. „Unter 5 cm blind“ klang gut, er hielt aber bei 20 cm.
- Ändert sich etwas am Fahren oder Messen, viele Zufallsfahrten laufen lassen: `node test/zufall.js 20000 NUMMER`, mit neuen Nummern. Sie dauern etwa eine Minute und finden, woran niemand gedacht hat. Mit gutem oder echtem Sensor darf fast nichts übrig bleiben, jeder Rest wird angesehen (`NR=…`).
- Der nachgebaute Roboter (`test/roboter.js`) wird an echten Protokollen gemessen (`test/echt.js`). Jedes neue Protokoll vom echten Roboter kommt dort dazu. Passt es nicht, zuerst den nachgebauten berichtigen, dann die App.
- Eine Fahrt am Sensor mit jedem Tempo prüfen, nicht nur mit „normal“, und gegen `vorMauer()` in `test/ablauf.js`: Dort kommt der Abstand zu spät, er rollt nach, ist nah dran blind und kommt nicht durch die Wand.
- Ein Umbau, der nichts am Fahren ändern soll, muss bei jedem Mitschnitt dieselben Pakete schicken (`node test/abspielen.js DATEI`). Sonst ist es eine Änderung am Fahren. Umbau und neue Funktion kommen nie in denselben Commit.
- Zu jedem „klappt“ gehört ein Mitschnitt, und daraus wird ein Test. In der README trennen: „klappt“ (gesehen) und „gemessen“ (Mitschnitt liegt vor).
- Vorher im Stand genau das messen, worauf sich die Fahrt verlässt. „Stopp kommt durch“ sagt nichts darüber, ob der Abstand sich in der Schleife ändert.

## Qualität messen

- `node werkzeug/metriken.js` zeigt, ob etwas schlechter wird. Hart sind nur Kreise, falsche Richtung zwischen Dateien und Klagen bei gutem Sensor. Alles andere ist ein Hinweis: hinsehen und in einem Satz sagen, warum es in Ordnung ist.
- Nie Code nur für eine Zahl ändern. Neue Ausgangswerte (`merke`) nur, wenn der Grund im Commit steht.
- Neue Dateien in `js/` kommen in `SCHICHTEN` in `werkzeug/metriken.js`.

## Prüfen und veröffentlichen

- Jeder Push auf `main` geht online. Kinder benutzen die App noch nicht (Stand 27.12.2026), geprüft wird trotzdem wie für sie: Jeder Fehler am echten Roboter kostet eine ganze Runde. Lieber mehrere Dinge zusammen und gründlich geprüft als oft und wenig. Vor jedem Push den Skill `veroeffentlichen` befolgen: `npm test`, Bilder ansehen, erst auf `pruefung-github`, dann auf `main`.
- Klappt etwas am echten Roboter nicht, erst nach dem Mitschnitt fragen („Mitschnitte sichern“, sonst die Zeilen im technischen Protokoll) und dann ändern. Fährt er schlechter als vorher, erst den letzten guten Stand wieder online stellen, dann suchen.
- Playwright bedient Finger und Roboter nur nachgestellt. Was nicht am echten iPad oder Roboter geprüft ist, so sagen und in der README unter „Noch nicht am echten Roboter geprüft“ führen.
- Aussagen zur Bedienbarkeit mit seriösen Quellen belegen, nicht nur behaupten.

## Öffentlich

Das Repo ist öffentlich. Keine Namen, Altersangaben, Mailadressen, Netzwerkdaten oder Zugänge hineinschreiben, auch nicht in Commits.
