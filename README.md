# Roboter-Fahrschule

Block-Programmierung für den Makeblock mBot2 auf dem iPad: fahren, drehen, fahren bis zur Wand, Linie oder Farbe, der Hand folgen, Schleifen, „wenn … sonst“, Licht, Augen, Töne, ein Piepser wie beim Einparken und Warten auf Klatschen, Hand oder Joystick, mit Wörtern oder mit Bildern.

## Benutzen

1. Die Seite in der App **Bluefy** öffnen (Safari kann kein Bluetooth). Sie braucht eine HTTPS-Adresse.
2. **Probefahrt** lässt das Programm auf dem Bildschirm fahren, ganz ohne Roboter.
3. Roboter einschalten, andere Roboter-Apps schließen, **Roboter verbinden**. An der Stelle steht dann der Zustand; ein Tipp darauf zeigt den Akku und **Trennen**.
4. Erst jetzt gibt es **Roboter los!**: Das Programm fährt live, statt der Probefahrt. Das Tablet steuert dabei und muss in der Nähe bleiben.

Oben links: neues Programm (Blatt) und Programm öffnen (Ordner), gespeichert wird von selbst. Beim Öffnen zeigt jedes Programm seine Spur als Bild. Ein Tipp auf den Programmnamen klappt **Umbenennen**, **Frühere Versionen** und **Löschen** auf. Der Übungsplatz erscheint für die Probefahrt von selbst und verschwindet beim Weiterbauen.

Links liegen die Blöcke in drei Gruppen: **Fahren**, **Licht & Ton** und **Ablauf**. Ein Tipp auf den Reiter öffnet eine Gruppe, und auf dem iPad ist sie dann ganz zu sehen. „Wiederhole“ gibt es mit einer Zahl oder für immer, „warte“ mit Sekunden oder bis etwas passiert: Das wählt man im Block. Bei den Bildern ist „warte bis“ ein eigener Block.

Beim Fahren zeigt jede Schleife ihre Runde, und das ganze Programm kommt ins Bild. Sonst ist dann nur noch **Stopp** zu sehen, er liegt über den Blöcken. Ein neues Programm gibt es mit **Wörtern** oder mit **Bildern**: Pfeile, ein kleines Wort darunter, Felder statt Zentimeter (ein Feld sind 20 cm) und Vierteldrehungen statt Grad. Zwei Finger verschieben und zoomen die Blöcke. Zahlen stellt man an einem Rad ein, kleine einzeln, große in Fünferschritten (37 cm sind 35 und noch 2). Ein Tipp auf einen Block zeigt Kopieren und Löschen.

Blöcke zieht man von links ins Programm, sie schnappen schon ein, wenn man sie ungefähr an die Stelle legt. Oder man tippt links darauf: Dann hängt sich der Block hinter den mit dem dunklen Rand, sonst ans Ende, und in eine leere Schleife kommt er hinein. Ist ein Programm noch leer, macht nach ein paar Sekunden eine Hand das Ziehen vor.

## Aufgaben

Nach **Bilder** oder **Wörter** zeigt „Neues Programm“ ein leeres Blatt und kleine Aufgaben. Bei einer Aufgabe liegen auf dem Übungsplatz Sterne, und der Roboter soll über alle fahren. Der Platz ist dabei schon beim Bauen zu sehen. Was zu tun ist, sieht man ohne zu lesen, und es gibt immer mehr als eine Lösung.

| Aufgabe | Darum geht es |
|---|---|
| 1, 2 | vor und zurück, Felder oder Zentimeter zählen |
| 3, 4 | um die Ecke, rechts und links |
| 5, 6 | Treppe und Viereck: Hier wiederholt sich etwas, eine Schleife spart Blöcke |
| 7 | eine Mauer, dreieinhalb Felder weit weg: Zählen reicht nicht, „fahre bis zur Wand“ schon |
| 8, nur mit Wörtern | ein Dreieck: Dafür braucht man andere Winkel als 90 Grad |

Sind alle Sterne geholt, führt ein Pfeil zur nächsten Aufgabe, und in der Übersicht bekommt sie einen Stern, getrennt für Bilder und Wörter. Fehlt einer, hüpft er, und man baut um. Mit verbundenem Roboter fährt der echte, und am Bildschirm holt seine Zeichnung die Sterne: Auf dem Boden braucht man dafür nichts.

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

## Tempo nach Abstand

„Tempo“ hat vier Stufen: langsam, normal, schnell und **nach Abstand**. Bei der letzten bestimmt der Ultraschall vorne das Tempo, und das gilt, bis ein anderes Tempo kommt:

| Block | So fährt er |
|---|---|
| fahre vorwärts | Ist vorne viel Platz, fährt er „normal“. Ab etwa 30 cm wird er immer langsamer, 15 cm davor steht er, und der nächste Block ist dran. |
| fahre rückwärts | Er weicht aus, bis wieder 15 cm Platz sind, je näher etwas ist, desto schneller. Ist nichts nah, bleibt er stehen. |
| fahre bis zur Wand | Er bremst sanft, bis zum eingestellten Abstand. |

Drehen, Linien und Farben gehen dabei mit „normal“. So lässt sich „folge meiner Hand“ selbst bauen: „Tempo nach Abstand, wiederhole für immer: fahre vorwärts 100 cm, fahre rückwärts 100 cm“. Bilder gibt es dafür noch keine. Bleibt er stehen, wo man eine Fahrt erwartet, sagt die App am Ende, warum.

## Piepser

**Piepser an** ist ein Schalter und gilt, bis **Piepser aus** kommt oder das Programm zu Ende ist. Beim Einschalten piept der Roboter einmal, daran hört man, dass es geht. Danach piept er bei diesen Blöcken mit, je näher, desto schneller:

| Block | So piept er |
|---|---|
| fahre bis zur Wand | ab 90 cm vor dem Ziel, am Ziel einmal lang |
| fahre bis zu einer Linie oder Farbe | wenn vorne etwas im Weg steht. Er fährt dabei langsam, denn während er piept, sieht er nichts. |
| folge meiner Hand | nach dem Abstand der Hand |
| fahre, mit Tempo „nach Abstand“ | je näher, desto schneller |

Einparken geht also so: „Piepser an, fahre bis zur Wand, Abstand 10 cm“. Bei „fahre 20 cm“ mit festem Tempo und beim Drehen bleibt es still: Da misst er nicht.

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

## Mitschnitte für Eltern

Bei jeder Fahrt mit dem echten Roboter schreibt die App mit: jedes Bluetooth-Paket hin und zurück mit seiner Zeit, das Programm ohne seinen Namen, den App-Stand, die Firmware und den Akku. Das kostet kaum Zeit, etwa eine Millionstelsekunde je Paket. Der Mitschnitt bleibt auf dem iPad, geschickt wird nichts.

**Mitschnitte sichern** legt alles Neue zusammen in eine Textdatei. Den Knopf gibt es, sobald etwas da ist: unter „Verbunden“ im technischen Protokoll, im Ordner oben links unter **Für Eltern: Mitschnitte sichern** und am Ende der Messfahrt. Kommt keine Datei an, geht es danach mit **Mitschnitte kopieren**. Ist der Platz voll (etwa acht Millionen Zeichen, das sind Stunden), gehen zuerst die alten, die schon gesichert sind.

Mit so einer Datei lässt sich die Fahrt später ohne Roboter nachspielen, siehe „Prüfen“. Zu jedem „klappt“ gehört darum ein Mitschnitt.

## Messfahrt für Eltern

Unter „Verbunden“ steht zugeklappt **Für Eltern: Messfahrt**: zwölf Schritte, etwa zehn Minuten. Vor jedem steht, was zu tun ist.

| Schritt | Was die App misst |
|---|---|
| fahren, bremsen | Abstand, Räder, Beschleunigung und Drehung beim Fahren, und wie weit er nach einem Halt noch rollt, mit jedem Tempo dreimal |
| fragen nah und fern | wie lange eine Antwort dauert und wie viele fehlen, aus der Nähe und aus acht Metern. Der Roboter zählt mit, darum ist zu sehen, ob der Befehl oder nur die Antwort verloren ging. |
| halbes Paket, abreißen, aus und an | wie er sich fängt, wenn unterwegs etwas verloren geht, die Verbindung mitten in der Fahrt abreißt oder er aus war |
| hochheben im Stand und beim Fahren, stupsen | woran die App merken könnte, dass ihn jemand hochhebt |
| Nase an der Wand, schräg | was er sieht, wenn er nichts Richtiges sieht |

Jede Bewegung hat ein festes Ende. Vor jeder Fahrt nach vorne sieht er nach, ob die Wand sicher 70 bis 160 cm weg ist, und ohne Messwert fährt er nicht. **Stopp** geht immer, auch wenn jemand die App wechselt. Klappt etwas nicht, sagt die App warum, und nur dieser Schritt kommt noch einmal. **Überspringen** lässt einen aus. Was schon gemessen und noch nicht gesichert ist, kommt nach dem Neuladen nicht wieder dran.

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
| `js/aufgaben.js` | die Aufgaben: wo Sterne und Mauer liegen, und ihr kleines Bild |
| `js/vormachen.js` | die Hand, die bei einem leeren Programm das Ziehen vormacht |
| `js/messfahrt.js` | die Messfahrt für Eltern |
| `js/mitschnitt.js` | hebt von jeder echten Fahrt alle Bluetooth-Pakete auf |
| `js/spurbild.js` | kleines Bild der Spur für „Programm öffnen“ |
| `js/roboter.js`, `js/protokoll.js` | Bluetooth und das Fahren live |
| `js/piep.js` | Der Piepser bei der Probefahrt |
| `js/speicher.js` | Programme, frühere Versionen, Kopie und Sicherung |
| `werkzeug/seite.js` | stellt zusammen, was online geht, und stempelt den Stand darauf |
| `werkzeug/metriken.js` | Kennzahlen: Wird der Code besser oder schlechter? |

Kein Build-Schritt. Wie ein neuer Block entsteht, steht Schritt für Schritt in `.claude/skills/neuer-block/SKILL.md`, wie ein Stand online geht, in `.claude/skills/veroeffentlichen/SKILL.md`. Claude Code liest beides von selbst, und `CLAUDE.md` sagt, was entschieden ist.

## Prüfen

`npm start` öffnet die App unter http://localhost:8123. `npm test` prüft Logik und Oberfläche gegen einen nachgebauten Roboter. Es braucht Node, Python 3 und Playwright (`npm ci`, dann `npx playwright install`).

| Einstellung | Wirkung |
|---|---|
| `NUR='^Stopp' npm run test:app` | nur Fälle, deren Name passt |
| `MAL=5 …` | jeden Fall fünfmal, um Wackler zu finden |
| `BREMSE=4 …` | Chromium viermal langsamer, so träge wie WebKit auf GitHub |
| `BILDER=ordner …` | Bildschirmfotos ablegen |
| `BROWSER=webkit …` | mit der Technik des iPads statt Chromium |
| `TEIL=2/4 …` | nur das zweite Viertel aller Fälle |

**Zufallsfahrten:** `node test/zufall.js 20000 1` fährt 20.000 zufällige Programme in etwa einer Minute, ohne Browser und mit vorgespulter Zeit. Zimmer, Tempo, Sensor und Verbindung sind jedes Mal anders und oft schlechter als am echten Roboter: Echos fehlen, Werte bleiben hängen, Antworten gehen verloren, jemand nimmt das Hindernis weg oder drückt Stopp. Gemeldet wird, wenn er gegen die Wand schiebt, viel zu nah oder zu weit weg steht, nach Stopp weiterfährt oder nicht ans Ende kommt. `NR=123 node test/zufall.js` zeigt eine Fahrt mit Protokoll. 3.000 davon gehören zu `npm test`.

**Wie echt ist der nachgebaute Roboter?** `test/echt.js` enthält Protokolle vom echten. Ein Test fährt sie nach und wird rot, wenn der nachgebaute anders fährt oder misst. Neue Protokolle kommen dort dazu.

**Mitschnitte nachspielen:** `node test/abspielen.js DATEI` lässt die App dieselben Programme fahren und gibt ihr dieselben Antworten im selben Abstand wie damals. Jedes Paket, das sie schickt, muss dasselbe sein. Sonst steht da, ab wo es anders ist, was sie damals schickte und was heute. So lässt sich der Code umbauen, ohne dass jemand jedes Mal neu fahren muss. Es schützt nur Umbauten, die am Fahren nichts ändern sollen: Fährt er danach anders, passen auch die alten Antworten nicht mehr. `ZEIGE=1` zeigt alle Fragen und Antworten. Von 3.000 nachgestellten Fahrten mit ungenau gehender Uhr lassen sich 2.990 nachspielen, bei den übrigen fielen zwei Dinge auf dieselbe Millisekunde.

**Kennzahlen:** `npm run metriken` zeigt in etwa sechs Sekunden, ob etwas schlechter wird, verglichen mit `werkzeug/metriken-ausgang.json`. `npm run metriken -- alles` misst dazu die Testabdeckung und baut 100 kleine Fehler ein, um zu sehen, wie viele die schnellen Tests bemerken, das dauert knapp zwei Minuten. Rot wird es nur bei Kreisen oder falscher Richtung zwischen den Dateien und bei einer missglückten Zufallsfahrt mit gutem Sensor. Alles andere ist ein Hinweis zum Hinsehen: Code nur für eine Zahl zu ändern, macht ihn nicht besser. Neue Ausgangswerte schreibt `npm run metriken -- merke`, der Grund gehört in den Commit. Eine neue Datei in `js/` kommt in die Liste `SCHICHTEN`, sonst wird `test/metriken.test.js` rot.

GitHub prüft jeden Stand von selbst mit beiden Browsern (`.github/workflows/pruefen.yml`). Online geht `main` nur, wenn alles grün ist, auf `main` selbst oder für genau denselben Commit vorher auf `pruefung-github`. Dafür muss in **Settings → Pages** als Source **GitHub Actions** stehen.

Beim Veröffentlichen hängt `werkzeug/seite.js` den Stand (Datum und Commit) an die Adresse jeder Datei: `js/app.js?v=2026-12-26-abc1234`. Ohne das mischt das iPad nach einer neuen Version bis zu zehn Minuten lang neue Dateien mit gemerkten alten. Genau so brach „Tempo nach Abstand“ beim ersten Versuch wahrscheinlich ab: Die Blöcke waren neu, der Rest noch alt. Die Tests im Browser laufen mit derselben fertigen Seite. Beim Entwickeln braucht es den Schritt nicht.

## Wenn am Roboter etwas nicht klappt

Oben auf **Verbunden** tippen, dann **Für Eltern: technisches Protokoll**. Das Neueste steht oben, ganz unten steht der App-Stand, also welche Version das iPad gerade benutzt. Bricht eine Fahrt ab, steht in der Zeile „Abgebrochen“, woran es lag. „gelernt“ heißt: Der Roboter horcht oder misst selbst. „klappt nur aus der Ferne“ oder „klappt nicht“ heißt: Die App misst für ihn, das ist langsamer, und kurze Klatscher können dabei verloren gehen.

## So fährt er live

Die App misst im Stand und schickt dann ein Stück mit festem Ende. Der Roboter hält also von selbst an, auch wenn die Verbindung abreißt. Bis zur Wand fährt er so am Stück, höchstens 60 cm. Unterwegs fragt die App etwa zehnmal in der Sekunde nach dem Abstand, lässt ihn piepsen und hält ihn früher an, wenn etwas im Weg ist. Das geht an der Warteschlange der Befehle vorbei. Antwortet er unterwegs nicht, fährt er in kleinen Stücken und piept dazwischen.

Mit Tempo „schnell“ hielt der echte Roboter 20 cm vor der Wand, fuhr wieder an und schob dagegen. Ein Protokoll davon gibt es nicht. Nachgestellt passiert genau das, wenn der Sensor im Stand kein Echo bekommt oder ein alter Abstand stehen bleibt. Darum zählt jetzt, was er schon gefahren ist: Die App rechnet mit, wie weit die zuletzt gesehene Wand noch weg sein muss. Näher glaubt sie dem Sensor sofort, weiter weg im selben Block gar nicht. Erst beim nächsten Mal, etwa in „für immer“, zählt „weiter weg“ wieder, wenn drei neue Werte zusammenpassen. Dann hat wohl jemand das Hindernis weggenommen. Ohne Echo bleibt er erst einmal stehen, denn eine schräge Wand gibt auch keins. Kam im Stand vorher aber viermal ein Echo, fast ohne Lücke, und fehlt es jetzt drei Sekunden lang, hat jemand das Hindernis weggenommen, und er fährt weiter. Nimmt es jemand weg, während er noch darauf zurollt, und kommt danach gar kein Echo, bleibt er stehen, bis er wieder etwas sieht. Dieselbe Rechnung gilt mit Tempo „nach Abstand“ und von einem Block zum nächsten. Dasselbe hilft unter 5 cm, dort ist der Ultraschall blind. Und ist die Wand näher, als die Fahrt lang ist, hält die App ihn umso früher an, je schneller er ist. Beim Start eines Programms fängt sie von vorn an: Steht er dann schon mit der Nase an der Wand, sieht er sie nicht. Dasselbe gilt gleich nach einer Drehung.

Ein erster Versuch, flüssig zu fahren, ist am echten Roboter gescheitert: Er lenkte in einer Schleife und sollte während der Fahrt selbst messen, hielt aber nicht vor der Wand, sondern fuhr weiter. Bewiesen ist die Ursache nicht. Wahrscheinlich bekam die Schleife immer denselben alten Abstand, denn `get()` liest nur den zuletzt gemeldeten Wert, und ohne Pause in der Schleife kam wohl kein neuer an.

Der Hand folgt er flüssig: Die App schickt alle paar Zehntelsekunden ein neues Tempo, je weiter weg die Hand, desto schneller. Jedes Tempo endet nach 0,6 Sekunden von selbst, das sind höchstens 10 cm. Bremsen darf er sofort, schneller wird er erst, wenn zwei Messungen hintereinander dafür sprechen. Hängt der Sensor, ist Schluss. Antwortet der Roboter dabei nicht, folgt er in Stücken. Im Protokoll steht danach eine Zeile „Flüssig der Hand nach“ mit Abstand und Tempo.

Mit Tempo „nach Abstand“ fährt er wie beim Hand-Folgen, mit derselben Rechnung, aber nur in eine Richtung und höchstens so weit, wie im Block steht. Das letzte Tempo endet genau da. Wie weit er schon ist, schätzt die App aus Tempo und Zeit, das stimmt auf ein paar Zentimeter.

Farben sucht er genauso beim Fahren: Die App erneuert das Tempo und fragt dabei nach der Farbe. Beim ersten Treffer hält er und sieht im Stand nach. War es ein falscher Wert, fährt er weiter. Er steht dann ein paar Zentimeter weit auf dem Papier, es sollte also mindestens 10 cm lang sein, bei schmaleren Streifen hilft „Tempo langsam“. Linien sucht er in Stücken von 2 cm und misst dazwischen im Stand, sie sind zum Durchfahren zu schmal. Im Protokoll steht eine Zeile „Flüssig bis …“ mit allen Messungen.

Fahrten und Drehungen gehen gleich an die Motoren, mit derselben Strecke, Zeit und demselben eigenen Ende wie bei `straight()` und `turn()`. Hält er früher an als geplant, durch Stopp oder vor einer Wand, ist er sofort wieder bereit. Mit `straight()` und `turn()` wartet er sonst noch die ganze geplante Fahrzeit ab. Kennt der Roboter den Motorbefehl nicht, fährt er mit den beiden, ebenso beim Drehen, wenn jemand es in mBlock geeicht hat.

Nach **Stopp** geht bis zum nächsten Start kein Fahrbefehl mehr hinaus, egal wo im Programm er gerade war. Vorher gab es eine Lücke: Sah der Sensor im Stand nichts, fragte die App dreimal nach, und kam Stopp genau dann, fuhr er nachgestellt noch 60 cm.

Bis frei ist, dreht er sich in einem Zug, mit einem Tempo, das wie beim Folgen nach 0,6 Sekunden von selbst endet, und die App misst dabei. War 40 Grad lang nichts im Weg, hält er und sieht im Stand nach. Klappt es nicht oder hängt der Sensor, dreht er in Schritten von 30 Grad. Im Protokoll steht eine Zeile „Flüssig drehen“ mit allen Abständen.

Neues Fahrverhalten kommt zuerst als Versuch dazu, mit einem Schalter auf der Karte unter **Verbunden**, am Anfang ausgeschaltet. Gerade gibt es einen:

**In einem Zug bis zur Wand:** Sieht er die Wand beim Losfahren, kennt die App die Strecke und schickt sie als ein Stück, statt nach 60 cm kurz anzuhalten. Das Stück hat weiter ein festes Ende, und die App misst die ganze Zeit mit. Damit er trotzdem nie weiter als bisher ohne Blick fährt, hält sie ihn an, wenn auf etwa 45 cm Weg kein neuer Abstand zur gefahrenen Strecke passt. Antwortet er gar nicht, schickt sie Stopp, wartet die ganze Fahrzeit ab und misst neu. Fehlen am Ende bis zu 4 cm, rückt er nicht nach. Im Protokoll steht dann nur eine Zeile „Flüssig“ mit der ganzen Strecke.

## Am echten Roboter geprüft

Alles mit Firmware 44.01.011. „Klappt“ heißt, jemand hat es gesehen, und manchmal gibt es dazu ein Protokoll. „Gemessen“ ist es erst mit einem Mitschnitt, der sich nachspielen lässt.

**Gemessen:** noch nichts, die ersten Mitschnitte kommen mit der Messfahrt.

**Klappt:**

- Fahren, Farben erkennen, Klatschen, der Piepser.
- Bis zur Wand durchfahren und dort halten, dabei messen und piepsen: zehn Messungen, etwa alle 0,1 Sekunden, von 49 bis 10 cm.
- Der Hand flüssig folgen: 51 Messungen, etwa alle 0,2 Sekunden, Tempo von 7 bis 50 vorwärts und bis 50 rückwärts. Die Regel mit den zwei Messungen kam danach dazu.
- Flüssig fahren bis Rot. Wie oft er dabei misst, ist noch nicht bekannt, das steht im Protokoll.
- Fahrten gleich an die Motoren: Nach Stopp fährt er sofort wieder los.
- Fahre bis zur Wand mit Tempo „schnell“, 20 cm Abstand: Er fährt bis zu 60 cm am Stück und hält bei 20 bis 22 cm. In „für immer“ bleibt er dort stehen, und nimmt jemand das Hindernis weg, fährt er weiter. Beim Fahren fehlte einmal ein Echo bei etwa 35 cm.
- Tempo nach Abstand: „funktioniert ganz ordentlich“, Messwerte aus dem Protokoll liegen noch nicht vor.
- Sich flüssig drehen, bis frei ist: acht Messungen in 2,3 Sekunden, etwa 122 Grad, an der Wand in 10 bis 14 cm Abstand vorbei.

## Noch nicht am echten Roboter geprüft

- **Messfahrt**: Sie lief bisher nur nachgestellt. Die Befehle für Räder, Beschleunigung und Drehung stehen in der Firmware 44.01.011, ein anderes Projekt hat sie an einem mBot2 mit 44.01.013 benutzt. Wie er sich nach einem halben Paket fängt und wie lange Bluefy auf einen ausgeschalteten Roboter wartet, ist nicht bekannt, genau das misst sie.
- **Mitschnitte**: ob Bluefy die Datei teilen oder laden kann.
- **Aufgabe 7** in echt: Da sucht der Roboter eine echte Wand, während der am Bildschirm seine eigene sucht.
- Ob **Stopp** jede laufende Bewegung sofort abbricht. Vor der Wand hält ihn derselbe Befehl mitten in der Fahrt an, das klappt, und nach Stopp fährt er gleich wieder los.
- **Flüssig bis zur Farbe**: andere Farben als Rot, „eine Farbe“, und mit Piepser.
- **Fahre bis zur Wand in einem Zug** (Versuch): wie genau er nach mehr als 60 cm steht. Auf 60 cm kam er etwa 2 cm weniger weit als gerechnet.
- **Wand und fehlendes Echo**: Warum er mit einem alten Stand bei „schnell“ gegen die Wand fuhr, ist nicht bewiesen. Der neue hält nachgestellt immer davor, am echten Roboter fehlte im Stand aber noch kein Echo. Im Protokoll stünde dann „Der Sensor sagt“.
- **Hindernis weggenommen**: ob er in einem großen Zimmer nach drei Sekunden wirklich weiterfährt. Im Protokoll steht dann „Das Hindernis ist weg“.
- **Tempo nach Abstand bis zur Wand**: Er bremst jetzt etwas früher, weil die Messwerte beim Rollen älter sind als gedacht.
- Nachgemessen, ob 100 cm und 90 Grad mit dem Motorbefehl genauso stimmen wie mit `straight()` und `turn()`. Die Rechnung ist dieselbe.
- Was passiert, wenn der Abstandssensor nichts meldet. Live fährt er dann höchstens 2 Meter, in Stücken von 60 cm.
- Licht, Töne, Hand und Joystick.
- **Piepser**: ob ein Ton wirklich so kurz ist wie gedacht (`PIEPS` in `js/programm.js`). Am iPad: ob Bluefy den Ton der Probefahrt spielt.
- **Augen**: ob alle fünf Stimmungen auf jeder Firmware gehen. Weitere gibt es bei Makeblock, aber nicht überall.
- **Fahre bis**: ob er bei „eine Farbe“ am Rand des Papiers eine falsche sieht und ob Stopp die Suche mittendrin beendet.
- **Wenn … sonst**: ob der Roboter im Stand sicher misst (`SIEHT`) und ob er ein einzelnes von einem doppelten Klatschen unterscheidet (`EINZELN` in `js/programm.js`).
- Ob Bluefy beim **Sichern** das Teilen-Menü zeigt.

## Zurückgestellt: Hochladen

Ein Programm so auf den Roboter zu laden, dass es ohne Tablet fährt, hat gerade keinen Knopf. Der Code dafür ist noch da (`pythonAus()` in `js/programm.js`, `lade()` in `js/roboter.js`) und wird mitgeprüft. Bevor der Knopf zurückkommt:

- **Gleiche Regeln:** Blöcke mit Sensor verhalten sich hochgeladen anders als live, zum Beispiel sucht er Farben durchgehend statt in Stücken, und der Hand folgt er schneller und ohne die Regel mit den zwei Messungen.
- **Festes Ende:** Hochgeladen misst der Roboter während der Fahrt selbst und hält dann an. Ein ähnlicher Versuch fuhr am echten Roboter gegen die Wand. Diese Schleifen machen kurze Pausen, ob das reicht, ist offen.
- **Am echten Roboter prüfen:** ob das Hochladen aus Bluefy klappt und ob das Drehen (`DREHTEMPO`) auf Teppich so schnell ist wie gedacht.
