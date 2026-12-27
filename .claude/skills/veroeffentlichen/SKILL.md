---
name: veroeffentlichen
description: Einen fertigen Stand der Roboter-Fahrschule prüfen, einchecken, online stellen und nachsehen, ob er wirklich online ist. Nutzen vor jedem Push und wenn jemand fragt, ob etwas schon online ist.
---

# Veröffentlichen

Was auf `main` liegt, ist die App, die alle benutzen. Darum geht jeder Stand erst über den Zweig `pruefung-github`.

## 0. Ändert sich, wie der Roboter fährt?

Dann die Zeilen in `js/roboter.js` ansehen, die Räder bewegen: `git diff origin/main -- js/roboter.js js/fahrt.js js/programm.js`.

- Ersetzt der Stand einen Fahrweg, der in der README unter „Am echten Roboter geprüft“ steht? Dann **nicht** auf `main`. Der neue Weg kommt als Versuch dazu, am Anfang ausgeschaltet, der alte bleibt.
- „Nur nachgestellt geprüft“ im Bericht reicht dafür nicht. Kinder lesen keine Berichte, sie drücken auf Losfahren.
- Zufallsfahrten mit neuen Nummern: `node test/zufall.js 20000 NUMMER`, am besten vier Teile nebeneinander. Die Reste ansehen (`NR=…`), vor allem die mit Sensor „gut“ oder „echt“.
- Soll sich am Fahren nichts ändern, ist es ein reiner Umbau: jeden Mitschnitt vom echten Roboter abspielen (`node test/abspielen.js DATEI`). Ein anderes Paket heißt: nicht auf `main`, bis klar ist, warum.
- Soll es besser werden: Der Stand vorher muss dieselben Fahrten schlechter bestehen, sonst prüft die Prüfung nichts: `git archive STAND | tar -x -C ordner`, die Dateien `test/zufall.js`, `test/roboter.js` und `test/echt.js` hinein und dort laufen lassen.

## 1. Hier prüfen

- `npm run test:logik` und `npm run test:app`, zusammen etwa vier Minuten. Beide können nebeneinander laufen. Das Ergebnis ansehen, bevor es weitergeht: Bei beiden muss am Ende null Fehler stehen.
- Ändert sich etwas, das unterwegs misst oder fährt, dieselben Fälle auch ausgebremst: `BREMSE=4 NUR='…' npm run test:app`. WebKit auf GitHub ist oft so träge, und ein altes iPad vielleicht auch. Was nur dort rot ist, zeigt sich so schon hier.
- Bei sichtbaren Änderungen `BILDER=ordner NUR='…' npm run test:app` und die Bilder ansehen: iPad quer, hochkant und Handy.
- `node werkzeug/metriken.js` laufen lassen und Hinweise im Bericht nennen. Nach Änderungen an `js/roboter.js`, `js/protokoll.js`, `js/fahrt.js` oder `js/messfahrt.js` mit `alles`, das dauert zwei Minuten.
- Bei neuem Python für den Roboter auch in MicroPython 1.11, siehe Skill `neuer-block`.
- Den Unterschied durchlesen: keine Namen, Altersangaben, Mailadressen, Netzwerkdaten oder Zugänge. Das Repo ist öffentlich.
- README: Bedienung, „Aufbau“ und „Noch nicht am echten Roboter geprüft“ stimmen noch.

## 2. GitHub prüfen lassen

Deutsch einchecken: was sich für die Kinder ändert, warum, und was nur nachgestellt geprüft ist. Dann:

```bash
git push origin HEAD:refs/heads/pruefung-github
R=$(git remote get-url origin | sed -E 's#(\.git)?$##; s#.*[:/]([^/]+/[^/]+)$#\1#')
LAUF=$(gh api "repos/$R/actions/runs?head_sha=$(git rev-parse HEAD)" --jq '.workflow_runs[0].id')
gh api "repos/$R/actions/runs/$LAUF/jobs" --jq '.jobs[] | [.name, .status, .conclusion, "rot: " + ([.steps[] | select(.conclusion == "failure") | .name] | join(", "))] | @tsv'
```

**Nicht auf das Ergebnis des ganzen Laufs schauen.** Auf diesem Zweig ist es immer grün, damit bei einem roten Test keine Mail verschickt wird. Es zählt, dass hinter „rot:“ bei keinem Teil etwas steht. Und erst wieder pushen, wenn der Lauf fertig ist: Ein neuer Push bricht den alten ab, auch das kann eine Mail auslösen.

Weiter nur, wenn „Logik“ und alle acht Teile von „Bedienung“ (Chromium und WebKit, je vier) grün sind. WebKit ist die Technik im iPad und läuft nur dort. „Online stellen“ wird auf diesem Zweig übersprungen.

## 3. Online stellen und nachsehen

```bash
git push origin HEAD:refs/heads/main
gh api "repos/$R/deployments?per_page=1" --jq '.[] | [.id,.sha[0:7]] | @tsv'
gh api "repos/$R/deployments/NUMMER/statuses" --jq '.[0].state'
```

Online ist es erst, wenn dort der eigene Stand mit `success` steht. In Settings → Pages steht seit dem 26.12.2026 „GitHub Actions“ als Quelle: `main` geht erst online, wenn alles grün ist. War genau dieser Commit auf `pruefung-github` schon ganz grün, prüft GitHub ihn auf `main` nicht noch einmal („Schon geprüft?“), dann dauert es etwa eine Minute. Erst danach melden, dass es online ist.

## 4. Berichten

- Was sich ändert, in den Worten der Blöcke.
- Was nur nachgestellt geprüft ist, und womit man es am Roboter am schnellsten merkt. Die Seite in Bluefy dafür neu laden. Neue Bewegungen zuerst mit viel Platz und Stopp ausprobieren.
- Klappt etwas nicht: Steht unten im Protokoll der App-Stand, den du gerade veröffentlicht hast? Sonst erst die Seite neu laden lassen.
- Welche Mitschnitte vom echten Roboter der Stand besteht.
- Welche Zeile im Protokoll („Für Eltern: technisches Protokoll“) zeigt, ob es klappt, und dass zu „klappt“ der Mitschnitt gehört.

## 5. Wenn es am echten Roboter schlechter ist als vorher

Zuerst zurück, dann suchen: `git revert` der Änderung, prüfen, dass `git diff LETZTER_GUTER_STAND` leer ist, auf `main` und nachsehen, ob es online ist. Danach die Ursache, und was sie beweist oder nur nahelegt, in den Skill `neuer-block` schreiben.
