# Roboter-Fahrschule

Block-Programmierung für den Makeblock mBot2 auf dem iPad: fahren, drehen, fahren bis zur Wand, Linie oder Farbe, der Hand folgen, Schleifen, „wenn … sonst“, Licht, Augen, Töne, ein Piepser wie beim Einparken und Warten auf Klatschen, Hand oder Joystick, mit Wörtern oder mit Bildern.

## Benutzen

1. Die Seite in der App **Bluefy** öffnen (Safari kann kein Bluetooth). Sie braucht eine HTTPS-Adresse.
2. **Probefahrt** lässt das Programm auf dem Bildschirm fahren, ganz ohne Roboter.
3. Roboter einschalten, andere Roboter-Apps schließen, **Roboter verbinden**. An der Stelle steht dann der Zustand; ein Tipp darauf zeigt den Akku und **Trennen**.
4. Erst jetzt gibt es **Roboter los!** (fährt live, statt der Probefahrt) und **Hochladen**. Hochgeladen startet das Programm am Roboter mit A und hält mit B.

Oben links: neues Programm (Blatt) und Programm öffnen (Ordner), gespeichert wird von selbst. Beim Öffnen zeigt jedes Programm seine Spur als Bild. Ein Tipp auf den Programmnamen klappt **Umbenennen**, **Frühere Versionen** und **Löschen** auf. Der Übungsplatz erscheint für die Probefahrt von selbst und verschwindet beim Weiterbauen.

Links liegen die Blöcke in drei Gruppen: **Fahren**, **Licht & Ton** und **Ablauf**. Ein Tipp auf den Reiter öffnet eine Gruppe, und auf dem iPad ist sie dann ganz zu sehen. „Wiederhole“ gibt es mit einer Zahl oder für immer, „warte“ mit Sekunden oder bis etwas passiert: Das wählt man im Block. Bei den Bildern ist „warte bis“ ein eigener Block.

Beim Fahren zeigt jede Schleife ihre Runde, und das ganze Programm kommt ins Bild. Sonst ist dann nur noch **Stopp** zu sehen, er liegt über den Blöcken. Ein neues Programm gibt es mit **Wörtern** oder mit **Bildern**: Pfeile, ein kleines Wort darunter, Felder statt Zentimeter (ein Feld sind 20 cm) und Vierteldrehungen statt Grad. Zwei Finger verschieben und zoomen die Blöcke. Zahlen stellt man an einem Rad ein, kleine einzeln, große in Fünferschritten (37 cm sind 35 und noch 2). Ein Tipp auf einen Block zeigt Kopieren und Löschen.

## Fahre bis

Der Roboter fährt, bis er sein Ziel selbst bemerkt:

| Ziel | So erkennt er es | Das braucht ihr |
|---|---|---|
| Wand | Der Ultraschall vorne misst den Abstand. Eingestellt sind 10 cm, bei den Wörterblöcken geht mehr. Näher als 5 cm sieht er nichts, auch Schräges, Weiches und Niedriges übersieht er leicht. | Wand oder Karton |
| Linie | Mindestens zwei der vier Sensoren unten sehen Schwarz. | mattes schwarzes Klebeband, 2 cm breit, auf hellem Boden oder Papier |
| Rot, Gelb, Grün, Blau | Dasselbe mit dieser Farbe. Wie gut das geht, hängt vom Licht ab. | mattes buntes Papier auf hellem Boden |
| eine Farbe | Rot, Gelb, Grün oder Blau, je nachdem, was zuerst kommt. Schwarz zählt nicht. | Papier in mehreren Farben, mindestens 5 cm breit |

Kommt nichts, hält er nach 2 Metern an, sagt das in der App und macht mit dem nächsten Block weiter. Steht er schon auf der Linie oder Farbe, sucht er die nächste. Linien und Farben sucht er höchstens mit Tempo „normal“, sonst übersieht er sie. Vor Tischkanten schützt das nicht: Bitte auf dem Boden fahren.

Bei der Probefahrt steht auf dem Übungsplatz nur, was das Programm sucht: Streifen als Vierecke um den Start, in der Reihenfolge des Programms, und außen herum eine Mauer. So ein Viereck könnt ihr auch in echt kleben. Sucht das Programm „eine Farbe“, hat jede Seite eine andere, und weiter draußen liegen noch mehr solche Vierecke.

## Piepser

**Piepser an** ist ein Schalter und gilt, bis **Piepser aus** kommt oder das Programm zu Ende ist. Beim Einschalten piept der Roboter einmal, daran hört man, dass es geht. Danach piept er bei diesen Blöcken mit, je näher, desto schneller:

| Block | So piept er |
|---|---|
| fahre bis zur Wand | ab 90 cm vor dem Ziel, am Ziel einmal lang |
| fahre bis zu einer Linie oder Farbe | wenn vorne etwas im Weg steht. Er fährt dabei langsam, denn während er piept, sieht er nichts. |
| folge meiner Hand | nach dem Abstand der Hand |

Einparken geht also so: „Piepser an, fahre bis zur Wand, Abstand 10 cm“. Bei „fahre 20 cm“ und beim Drehen bleibt es still: Da misst er nicht.

Bei der Probefahrt piept das Tablett, und am Roboter sieht man Wellen. Ist das iPad auf lautlos gestellt, bleibt es bei den Wellen.

## Drehen, bis frei ist, und der Hand folgen

Auch dabei misst der Ultraschall vorne, die beiden „Augen“ des Roboters. Für beide gilt darum dasselbe wie für die Wand: Näher als 5 cm sieht er nichts, und Schräges, Weiches und Niedriges übersieht er leicht.

| Block | Das macht der Roboter | So hört er auf |
|---|---|---|
| drehe, bis frei ist | Er dreht sich langsam, bis vorne mindestens 40 cm Platz sind. Schmale Lücken, durch die er nicht passt, zählen nicht. Ist schon Platz, bleibt er stehen. | Ist nirgends Platz, hört er nach einer Runde auf und sagt das in der App. |
| folge meiner Hand | Er wartet auf die Hand und hält dann 15 cm Abstand. Geht sie weg, fährt er hinterher, kommt sie näher, weicht er zurück. Er sieht nur geradeaus und lenkt nicht. | Hand 1,5 Sekunden lang wegnehmen. Nach einer Minute ist immer Schluss. |

Die 40 cm lassen sich nicht einstellen, weil man kaum einen Unterschied sähe: 15 cm vor einer geraden Wand sind 40 cm nach 68 Grad Drehung frei und 100 cm nach 81 Grad.

„Wiederhole für immer: drehe, bis frei ist, fahre bis zur Wand“ lässt ihn allein durchs Zimmer fahren. Beim Folgen kann er eine Hand nicht von einer Wand unterscheiden, und er fährt auch rückwärts, ohne dort etwas zu sehen: Bitte nur auf dem Boden.

Bei der Probefahrt steht eine Mauer um den Start. Die Hand kommt dort von selbst.

## Wenn … sonst

Der Roboter stellt eine Frage und geht dann einen von zwei Wegen. Den Block gibt es nur mit Wörtern. Beim Fahren steht die Antwort als „Ja“ oder „Nein“ daneben.

| Frage | So beantwortet er sie |
|---|---|
| Wand vorne ist | Der Abstand vorne ist kleiner als eingestellt, am Anfang 30 cm. |
| Linie, Rot, Gelb, Grün, Blau unten ist | Mindestens zwei der vier Sensoren vorne unter dem Roboter sehen die Farbe auf dem Boden. |
| es 1-mal, 2-mal klatscht | Er horcht bis zu 3 Sekunden. Kommt nichts, heißt die Antwort Nein. |

Die Frage gilt für den Moment, in dem der Block dran ist, und der Roboter steht dabei. Was er vorher überfahren hat, zählt nicht. Darum gehört „wenn“ meist in eine Schleife mit kurzen Strecken: „wiederhole für immer: wenn Wand vorne ist, drehe rechts, sonst fahre 20 cm“. Wer während der Fahrt auf etwas warten will, nimmt „fahre bis“.

Beides zusammen ergibt Wegweiser aus buntem Papier: „wiederhole für immer: fahre bis zu einer Farbe, wenn Rot unten ist, drehe links, sonst drehe rechts“. Der Roboter hält auf dem Papier an und fragt dann, welche Farbe es ist.

Fragt ein „wenn“ nach 1-mal und das nächste, direkt danach oder als Erstes im „sonst“, nach 2-mal, gilt für beide dasselbe Klatschen. So geht: einmal klatschen für links, zweimal für rechts.

## Licht, Ton und „warte bis“

**Licht** färbt die fünf Lämpchen am CyberPi, bis ein anderes Licht kommt. Es bleibt nach der Fahrt an und geht beim nächsten Start oder mit Stopp aus. **Ton** spielt einen eingebauten Klang und wartet, bis er zu Ende ist. **Augen** zeigt mit den blauen Lichtern des Ultraschalls eine Stimmung: froh, zwinkern, schwindlig, müde oder denken. Der Roboter macht weiter, wenn sie vorbei ist.

**Warte bis** hält das Programm an, bis etwas passiert. Bei den Wörterblöcken wählt man das im Block „warte“ statt der Sekunden:

| Zeichen | So erkennt es der Roboter |
|---|---|
| es klatscht, 2-mal | Ein kurzer Knall, der deutlich lauter ist als die Ruhe im Raum. Beim Doppelklatschen kommt der zweite höchstens 1,5 Sekunden nach dem ersten. Er horcht nur im Stand, weil Motoren und Lautsprecher direkt neben dem Mikrofon sitzen. |
| Hand | Etwas ist weniger als 20 cm vor den „Augen“. Unter 5 cm sehen sie nichts mehr. |
| Joystick | gedrückt oder in eine Richtung gekippt. A und B sind schon Start und Stopp. |

Hand und Joystick müssen dabei neu kommen: Wer sie vom letzten Mal noch hält, muss erst loslassen. Bei der Probefahrt tippt man stattdessen auf die gelbe Karte. In echt zeigt die Karte mit einem Balken, wie laut oder wie nah es gerade ist.

Hört der Roboter zu schlecht oder zu gut, ändert man `LAUT` in `js/programm.js`.

## Programme sichern

Die Programme liegen nur im Browser des iPads. Im Ordner oben links steht unten **Für Eltern: Programme sichern**. **Alle sichern** legt alle Programme mit ihren früheren Versionen in eine Datei, am besten in iCloud Drive. **Aus Datei holen** bringt sie zurück, auch auf ein anderes Gerät. Dabei wird nichts überschrieben.

Von selbst hebt die App vor der ersten Änderung des Tages eine Kopie auf und holt sie, falls der Speicher beschädigt ist. Programme mit Blöcken, die es nicht mehr gibt, stellt sie beim Öffnen auf die heutigen um.

## Aufbau

| Datei | Inhalt |
|---|---|
| `js/bloecke.js` | die Blöcke, ihre Gruppen und der Editor |
| `js/kasten.js` | der Kasten links: Reiter für die Gruppen, Blöcke rollen mit dem Finger |
| `js/bilder.js` | alle Bilder auf Blöcken, Kacheln und Sprechblasen |
| `js/bildfeld.js` | das Bild mit dem kleinen Wort auf den Bilderblöcken |
| `js/kachelfeld.js` | Farben, Töne, Augen, Zeichen und Ziele auswählen durch Tipp auf eine Kachel |
| `js/zahlenrad.js` | Zahlen einstellen durch Drehen an einem Rad, wie am Datum im Kalender |
| `js/blockmenue.js` | Kopieren und Löschen nach Tipp auf einen Block |
| `js/ansicht.js` | Ausschnitt und Größe der Blöcke, Zwei-Finger-Bedienung |
| `js/programm.js` | Blöcke → Schritte → Python für den Roboter |
| `js/fahrt.js` | führt die Schritte live aus |
| `js/platz.js` | der Übungsplatz: bewegt den Roboter und zeichnet seine Spur |
| `js/teppich.js` | malt den Spielteppich darunter und den Roboter von oben |
| `js/spurbild.js` | kleines Bild der Spur für „Programm öffnen“ |
| `js/roboter.js`, `js/protokoll.js` | Bluetooth |
| `js/schleife.js` | Fahrten, bei denen der Roboter live selbst misst und lenkt |
| `js/piep.js` | Der Piepser bei der Probefahrt |
| `js/speicher.js` | Programme, frühere Versionen, Kopie und Sicherung |

Kein Build-Schritt. Wie ein neuer Block entsteht, steht Schritt für Schritt in `.claude/skills/neuer-block/SKILL.md`, wie ein Stand online geht, in `.claude/skills/veroeffentlichen/SKILL.md`. Claude Code liest beides von selbst, und `CLAUDE.md` sagt, was entschieden ist.

## Prüfen

`npm start` öffnet die App unter http://localhost:8123. `npm test` prüft Logik und Oberfläche gegen einen nachgebauten Roboter. Es braucht Node, Python 3 und Playwright (`npm ci`, dann `npx playwright install`).

| Einstellung | Wirkung |
|---|---|
| `NUR='^Stopp' npm run test:app` | nur Fälle, deren Name passt |
| `MAL=5 …` | jeden Fall fünfmal, um Wackler zu finden |
| `BILDER=ordner …` | Bildschirmfotos ablegen |
| `BROWSER=webkit …` | mit der Technik des iPads statt Chromium |
| `MICROPYTHON=pfad npm run test:logik` | die Fahrten aus `js/schleife.js` in MicroPython 1.11, der Fassung auf dem Roboter, statt in Python. `.claude/skills/neuer-block/micropython.sh ordner` baut es und gibt den Pfad aus |

GitHub prüft jeden Stand von selbst mit beiden Browsern (`.github/workflows/pruefen.yml`). Online geht `main` nur, wenn alles grün ist. Dafür muss in **Settings → Pages** als Source **GitHub Actions** stehen.

## Wenn am Roboter etwas nicht klappt

Oben auf **Verbunden** tippen, dann **Für Eltern: technisches Protokoll**. Das Neueste steht oben. „Selbst fahren klappt: 10 ms je Runde, Antwort nach 90 ms“ heißt: Der Roboter misst und lenkt beim Fahren selbst und fährt durch. „Selbst fahren klappt nicht“ mit dem Grund dahinter heißt: Die App misst für ihn über Bluetooth, dann fährt er in Stücken. „Antwort nach“ ist die Zeit für einmal Fragen und Antworten.

## Am echten Roboter geprüft

Fahren, bis zur Wand durchfahren und dort halten, Farben erkennen, Klatschen und der Piepser. Der Hand folgte er in Stücken und hielt bei jedem Piep kurz an, denn dabei maß die App aus der Ferne. Seitdem fährt er mit `js/schleife.js`, das ist noch nicht am Roboter geprüft. Kann er etwas nicht selbst, misst weiter die App aus der Ferne, und sie kann dabei kurze Klatscher verpassen.

## Noch nicht am echten Roboter geprüft

- Ob **Stopp** eine laufende Bewegung mittendrin abbricht oder erst danach wirkt. Deshalb fährt ein Block höchstens 100 cm.
- Das Hochladen aus Bluefy heraus.
- Licht, Töne, Hand und Joystick.
- **Selbst fahren** (`js/schleife.js`: bis zur Wand oder Farbe, drehen, bis frei ist, der Hand folgen): ob der Roboter solche Schleifen annimmt und ob Stopp darin durchkommt. Beides probiert die App vor der ersten Fahrt im Stand und schreibt es ins Protokoll. Nachgestellt ist es in Python und in MicroPython 1.11.
- **Piepser**: zu hören ist er. Offen ist, ob ein Ton die Motoren kurz anhält und wie lange er wirklich dauert (steht im Protokoll). Am iPad: ob Bluefy den Ton der Probefahrt spielt.
- **Drehen, bis frei ist, und der Hand folgen**: ob das Drehen (`DREHTEMPO` in `js/programm.js`) auf Teppich so schnell ist wie gedacht, wie flink die Hand sein darf (gerechnet: 25 cm in der Sekunde) und ob Stopp mittendrin wirkt.
- **Augen**: ob alle fünf Stimmungen auf jeder Firmware gehen. Weitere gibt es bei Makeblock, aber nicht überall.
- **Fahre bis**: ob er bei „eine Farbe“ am Rand des Papiers eine falsche sieht und ob Stopp die Suche mittendrin beendet.
- **Wenn … sonst**: ob der Roboter im Stand sicher misst (`SIEHT`) und ob er ein einzelnes von einem doppelten Klatschen unterscheidet (`EINZELN` in `js/programm.js`).
- Ob Bluefy beim **Sichern** das Teilen-Menü zeigt.
