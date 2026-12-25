---
name: veroeffentlichen
description: Einen fertigen Stand der Roboter-Fahrschule prüfen, einchecken, online stellen und nachsehen, ob er wirklich online ist. Nutzen vor jedem Push und wenn jemand fragt, ob etwas schon online ist.
---

# Veröffentlichen

Was auf `main` liegt, benutzen Kinder sofort. Darum geht jeder Stand erst über den Zweig `pruefung-github`.

## 1. Hier prüfen

- `npm run test:logik` und `npm run test:app`, zusammen etwa vier Minuten. Beide können nebeneinander laufen. Das Ergebnis ansehen, bevor es weitergeht: Bei beiden muss am Ende null Fehler stehen.
- Bei sichtbaren Änderungen `BILDER=ordner NUR='…' npm run test:app` und die Bilder ansehen: iPad quer, hochkant und Handy.
- Bei Änderungen an `js/schleife.js` auch in MicroPython 1.11, siehe Skill `neuer-block`.
- Den Unterschied durchlesen: keine Namen, Altersangaben, Mailadressen, Netzwerkdaten oder Zugänge. Das Repo ist öffentlich.
- README: Bedienung, „Aufbau“ und „Noch nicht am echten Roboter geprüft“ stimmen noch.

## 2. GitHub prüfen lassen

Deutsch einchecken: was sich für die Kinder ändert, warum, und was nur nachgestellt geprüft ist. Dann:

```bash
git push origin HEAD:refs/heads/pruefung-github
R=$(git remote get-url origin | sed -E 's#(\.git)?$##; s#.*[:/]([^/]+/[^/]+)$#\1#')
LAUF=$(gh api "repos/$R/actions/runs?head_sha=$(git rev-parse HEAD)" --jq '.workflow_runs[0].id')
gh api "repos/$R/actions/runs/$LAUF/jobs" --jq '.jobs[] | [.name,.status,.conclusion] | @tsv'
```

Weiter nur, wenn „Logik“ und „Bedienung“ mit Chromium und WebKit grün sind. WebKit ist die Technik im iPad und läuft nur dort. „Online stellen“ wird auf diesem Zweig übersprungen.

## 3. Online stellen und nachsehen

```bash
git push origin HEAD:refs/heads/main
gh api "repos/$R/deployments?per_page=1" --jq '.[] | [.id,.sha[0:7]] | @tsv'
gh api "repos/$R/deployments/NUMMER/statuses" --jq '.[0].state'
```

Online ist es erst, wenn dort der eigene Stand mit `success` steht. Solange in Settings → Pages nicht „GitHub Actions“ als Quelle steht, geht `main` auch ohne grüne Prüfung online.

## 4. Berichten

- Was sich ändert, in den Worten der Blöcke.
- Was nur nachgestellt geprüft ist, und womit man es am Roboter am schnellsten merkt. Die Seite in Bluefy dafür neu laden. Neue Bewegungen zuerst mit viel Platz und Stopp ausprobieren.
- Welche Zeile im Protokoll („Für Eltern: technisches Protokoll“) zeigt, ob es klappt.
