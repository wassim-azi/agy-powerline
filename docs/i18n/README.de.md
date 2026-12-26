<div align="center">

# agy-powerline

[English](../../README.md) | [简体中文](README.zh-CN.md) | [日本語](README.ja.md) | [Français](README.fr.md) | [Español](README.es.md) | [한국어](README.ko.md) | **Deutsch**

[![Version](https://img.shields.io/npm/v/agy-powerline.svg)](https://www.npmjs.com/package/agy-powerline)
[![Downloads](https://img.shields.io/npm/d18m/agy-powerline.svg?cacheSeconds=86400)](https://www.npmjs.com/package/agy-powerline)
[![CI](https://github.com/wassim-azi/agy-powerline/actions/workflows/ci.yml/badge.svg)](https://github.com/wassim-azi/agy-powerline/actions/workflows/ci.yml)
[![Dependencies](https://img.shields.io/badge/dependencies-0-brightgreen.svg)](#datenschutz-und-sicherheit)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)

> **Hinweis:** Diese Übersetzung ist möglicherweise nicht auf dem neuesten Stand. Bei Abweichungen gilt die [englische Originalversion](../../README.md). Die ausführliche Dokumentation ([`docs/`](../)) ist nur auf Englisch verfügbar.

**Eine schnelle, konfigurierbare agy-Statuszeile für die Google Antigravity CLI (`agy`).**

<p align="center">
  <img src="../../assets/screenshots/hero-dark.png" alt="Die dreizeilige Classic-Leiste von agy-powerline im Theme dark-neon unter agys Eingabezeile: Modell, Kontext und Cache-Trefferquote, Git-Branch; Gemini-5h- und -7T-Kontingente mit Tempomarkierungen, Kosten, Sitzungsdauer, RAM und Version; aufgebrauchte Anthropic-5h- und -7T-Kontingente, ihre Balken voll und rot auslaufend" width="900">
</p>

<details>
<summary>Helles Theme (light-sky)</summary>

<p align="center">
  <img src="../../assets/screenshots/hero-light.png" alt="Dieselbe Leiste im Theme light-sky in einem hellen Fenster" width="900">
</p>

</details>

Behalte Modell, Google-Gemini- (Helium, Hydrogen, Neon, Carbon) und Anthropic-Kontingente (Claude, Sonnet) mit Tempomarkierung und Verbrauchsprognose, Kontextfenster, Tokens und Kosten, Agentenstatus, Git-Branch und vieles mehr auf einen Blick im Auge. Wähle Widgets, Themes, Layout und Einstellungen für die ganze Leiste in einem interaktiven Editor. Ein Befehl zur Installation, keine Abhängigkeiten.

</div>

## Warum agy-powerline?

| Funktion                 | Was du bekommst                                                                                                                                                                                                                               | Mehr erfahren                                                                                                   |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| Tempo & Prognosen        | Tempomarkierungen zeigen, ob dein 5h- oder 7T-Kontingent bis zum Reset ausreicht, und `forecast` zeigt, wann es bei deinem aktuellen Tempo aufgebraucht ist                                                                                   | [Kontingent-Guide](../guides/antigravity-quota.md) · [Rechner](https://agy-powerline.com/quota-calculator/)     |
| Mehrere Anbieter         | 5h- und 7T-Kontingente von Google Gemini (Helium, Hydrogen, Neon, Carbon) und Anthropic (Claude, Sonnet) nebeneinander, als Rest oder als Verbrauch                                                                                           | [Payload-Referenz](../payload.md#quota-buckets)                                                                 |
| Kontext, Tokens & Kosten | Das genutzte Kontextfenster, auf Wunsch gemessen am Komprimierungslimit, Sitzungs-Tokens und Cache-Treffer, Tokens von heute, 7 oder 30 Tagen und die geschätzten Kosten, mit Budgetwarnungen                                                 | [Widgets](../configuration.md#widgets) · [Nutzung & Kosten](../guides/antigravity-usage-and-cost.md)            |
| Agentenstatus            | Was der Agent gerade tut (auch ein Tool, das auf deine Freigabe wartet), Subagenten und Hintergrundaufgaben, wartende Nachrichten, Freigabemodus und Sandbox                                                                                  | [Payload-Referenz](../payload.md)                                                                               |
| Git mit Links            | Branch, Änderungen, Ahead/Behind, Worktree und Stash, mit klickbaren Links zu Ordner, Branch und Commit und fish-artig gekürzten Pfaden                                                                                                       | [Widget-Optionen](../configuration.md#widget-options)                                                           |
| Themes & Layouts         | 24 WCAG-AA-geprüfte Themes (dunkel, hell und farbenblindfreundlich) für `pills`, `lines` und `classic`, mit Farbverläufen und 9 Anzeigestilen                                                                                                 | [Theme-Galerie](https://agy-powerline.com/themes/)                                                              |
| Editor & Einstellungen   | `npx agy-powerline` öffnet einen geteilten Live-Vorschau-Editor mit Maussteuerung, Rückgängig, Beispielszenarien, Terminalbreiten, schreibgeschütztem Usage-Tab und 19 Einstellungen für die ganze Leiste. Dieselben Einstellungen im Browser | [Einstellungen](https://agy-powerline.com/settings/) · [Web-Konfigurator](https://agy-powerline.com/configure/) |
| Sicherheit & Datenschutz | Null Laufzeitabhängigkeiten, keine Netzwerkaufrufe, keine Telemetrie, automatische Backups von `settings.json`                                                                                                                                | [Sicherheit](../../SECURITY.md)                                                                                 |
| Plattformübergreifend    | Läuft unter Windows, macOS, Linux und WSL mit integrierter Diagnose (`doctor`)                                                                                                                                                                | [Installation](../install.md) · [Fehlerbehebung](../troubleshooting.md)                                         |

## Installation

Du benötigst [Node.js](https://nodejs.org/) 20+ und die [Antigravity CLI](https://antigravity.google/docs/cli/overview). Läuft unter Windows, macOS, Linux und WSL ([WSL-Hinweise](../install.md#wsl)).

```bash
npx agy-powerline             # Statuszeile installieren und den Editor öffnen
agy                           # Antigravity starten
```

Im Terminal installiert `npx agy-powerline` die Skripte (oder aktualisiert veraltete Skripte unter Beibehaltung deiner Konfiguration), trägt die Statuszeile in Antigravitys `settings.json` ein (nach einem Backup und einer Rückfrage vor dem Ersetzen einer bestehenden `statusLine`) und öffnet direkt den Editor mit Live-Vorschau. Starte `agy` danach einmal neu. Für nicht-interaktive oder skriptgesteuerte Installationen nutze `npx agy-powerline init --yes`. Details: [wie die Installation funktioniert](../install.md).

<details>
<summary>Screenshot: die Leiste in einer echten agy-Sitzung (Windows Terminal)</summary>

<p align="center">
  <img src="../../assets/screenshots/windows.png" alt="agy-powerline unter dem Eingabefeld von agy in Windows Terminal: oben ein kurzes Gespräch, darunter die dreizeilige Pills-Leiste" width="850">
</p>

</details>

### Direkt aus agy heraus installieren

agy-powerline ist auch ein agy-Plugin mit sechs Skills. Füge es hinzu und führe dann seinen Setup-Skill in einer `agy`-Sitzung aus; er übernimmt `init` und `doctor` für dich:

```text
agy plugin install https://github.com/wassim-azi/agy-powerline
/agy-powerline-setup
```

Starte `agy` danach einmal neu. Details: [Installation als Plugin](../install.md#install-from-inside-agy-plugin).

#### Plugin-Skills

Installiere das Plugin einmalig mit `agy plugin install https://github.com/wassim-azi/agy-powerline` und rufe dann jeden Skill in einer `agy`-Sitzung über seinen Slash-Befehl (z. B. `/agy-powerline-setup`) oder in normaler Sprache auf:

| Skill                                                                            | Zweck                                                                                                                             | Wann verwenden                                                              | Beispielanfragen                                                                                                |
| -------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| [`agy-powerline-setup`](../../skills/agy-powerline-setup/SKILL.md)               | Statuszeile installieren oder aktualisieren und `settings.json` verknüpfen                                                        | Ersteinrichtung, Upgrades oder Aktivieren des ASCII-Modus                   | `/agy-powerline-setup`, „Richte agy-powerline als meine Statuszeile ein.“                                       |
| [`agy-powerline-customize`](../../skills/agy-powerline-customize/SKILL.md)       | Themes, Presets, Layouts, Pill-Enden und Farbverläufe wechseln oder Konfigurationen ex-/importieren                               | Visuelles Anpassen, Wechseln von Widgets oder Teilen von Konfigurationen    | `/agy-powerline-customize`, „Wechsle zu einem hellen Theme.“, „Verwende das compact-Preset.“                    |
| [`agy-powerline-troubleshoot`](../../skills/agy-powerline-troubleshoot/SKILL.md) | Fehlende Leisten, ungültige Konfigurationen, Node-/npm-Probleme, Nerd-Font-Glyphen und OS-/WSL-Besonderheiten beheben             | Wenn die Leiste nicht mehr erscheint, Kästchen zeigt oder Fehler meldet     | `/agy-powerline-troubleshoot`, „Meine Statuszeile funktioniert nicht mehr.“, „Repariere meine Konfiguration.“   |
| [`agy-powerline-usage`](../../skills/agy-powerline-usage/SKILL.md)               | Token-Verbrauch (heute, 7T, 30T, 90T), Cache-Trefferraten, Modellanteile und geschätzte API-Kosten auswerten                      | Token-Verlauf und geschätzte API-Kostenberichte (Node.js 22.13+)            | `/agy-powerline-usage`, „Wie viele Tokens habe ich heute verbraucht?“, „Welches Modell kostet mich am meisten?“ |
| [`agy-powerline-quota`](../../skills/agy-powerline-quota/SKILL.md)               | 5-Stunden- und Wochenkontingente für Gemini und Drittanbieter, Resets, Tempomarkierungen, Prognosen und Kontingent-Widgets prüfen | Verbleibendes Live-Kontingent, Erschöpfungsprognosen und Kontingent-Widgets | `/agy-powerline-quota`, „Wie viel Kontingent habe ich noch?“, „Reicht mein Kontingent bis zum Reset?“           |
| [`agy-powerline-diagnostics`](../../skills/agy-powerline-diagnostics/SKILL.md)   | Strukturierte, schreibgeschützte Systemprüfung für Node, Dateien, Konfiguration, `settings.json` und Launcher-Start               | Vollständige Installationsprüfung oder Diagnoseberichte                     | `/agy-powerline-diagnostics`, „Führe einen Gesundheitscheck aus.“, „Erstelle einen Diagnosebericht.“            |

Oder füge diese Anweisung in eine `agy`-Sitzung ein:

```text
Install the agy-powerline statusline. First run `npx agy-powerline render --demo`, show me its first line, and ask whether I see rounded shapes and icons or boxes, `?` or blanks. If I see boxes, add `--ascii` to the next command. Then run `npx agy-powerline init --yes` and tell me to restart agy.
```

`--yes` überspringt Rückfragen, die agy nicht beantworten kann, und ersetzt eine vorhandene `statusLine` nach einem Backup von `settings.json`.

Für ein Terminal ohne Nerd Font lässt sich der ASCII-Modus gleich bei der Installation mit `npx agy-powerline init --yes --ascii` aktivieren oder später (`Settings` über `i` in `npx agy-powerline`).

<p align="center">
  <img src="../../assets/demo.gif" alt="Interaktiver Editor von agy-powerline: Sitzungskosten per Eingabe von cost hinzufügen, Vorlagen und Themes per / filtern, Pills, Lines und Classic in der Live-Vorschau vergleichen, Anzeigestile unter Settings prüfen und das Nutzungs-Dashboard im Usage-Tab von 7 bis 90 Tagen durchschalten" width="850">
</p>

## Anpassung

`npx agy-powerline` öffnet einen Editor mit Live-Vorschau deiner Statuszeile. Wechsle mit `←` `→` zwischen Widgets, Presets, Themes, Layout, Powerline, Settings und Usage, navigiere mit `↑` `↓`, wähle mit Enter aus und speichere und beende mit `q`. Die Tasten für jeden Bildschirm stehen unten; die vollständige Liste findest du unter [Konfiguration](../configuration.md#configurator-keys).

Lieber im Browser? [Stelle deine Leiste im Browser zusammen](https://agy-powerline.com/configure/) – mit Live-Vorschau, zum Herunterladen oder Importieren. Teile deine Leiste mit `npx agy-powerline export --link`.

Änderungen werden in einer laufenden `agy`-Sitzung bei der nächsten Aktualisierung übernommen.

### Nutzungs-Dashboard

`npx agy-powerline usage` (oder der Usage-Tab im Editor, `u`) zeigt deinen Token-Verbrauch und die geschätzten Kosten aus deinen lokalen agy-Unterhaltungen: heute, 7 und 30 Tage, pro Modell, eine Aufschlüsselung über 7, 14, 30 oder 90 Tage, eine Aktivitäts-Heatmap über 155 Tage und die Budgets deiner Usage-Widgets. Der Befehl zeigt außerdem deine aktuellen 5h- und 7T-Kontingente, die er bei deinem installierten agy abfragt (`agy usage --json`; `--no-quota` überspringt das). agy-powerline selbst baut keine Verbindung auf.

<p align="center">
  <img src="../../assets/screenshots/usage.png" alt="agy-powerline Nutzungs-Dashboard: Karten für Today, Last 7d und Last 30d mit Tokens, geschätzten Kosten und Cache-Trefferquote; eine Quotas-Karte mit den aktuellen 5h- und 7T-Kontingenten für Gemini und Drittanbieter-Modelle und den Kosten dieses Zyklus; eine Models-Karte neben einer 90-Tage-Aufschlüsselung; eine Aktivitäts-Heatmap im GitHub-Stil neben einer Highlights-Karte mit Budgets und Tempo" width="850">
</p>

### Vorlagen (Presets)

Starte mit einer Vorlage und passe sie nach Bedarf an:

| Vorlage   | Zeigt                                                                                                |
| --------- | ---------------------------------------------------------------------------------------------------- |
| `default` | Modell, Kontext, Git; 5h- und 7T-Kontingente mit Reset-Zeiten in einer zweiten Zeile                 |
| `compact` | Eine Zeile: kurzer Modellname, knappstes Kontingent, Kontext-%, Git                                  |
| `minimal` | Eine Zeile: kurzer Modellname und Git; Kontext-% und Kontingent erscheinen erst bei Schwellenwert    |
| `agent`   | Agentenstatus, Subagenten, Titel, Modus, Sandbox; Modell, Kontext-%, Artefakte, knappstes Kontingent |
| `git`     | Projekt, Branch, Worktree, Stash; Dateianzahl, Zeilenänderungen, Commit                              |
| `tokens`  | Kontext-Tokens, Sitzungs-Tokens (Eingabe/Ausgabe), Cache-Hit; Tokens heute und über 7 Tage           |
| `quotas`  | Tarif und Modell; 5h- und 7T-Kontingente nebeneinander; Drittanbieter darunter                       |
| `full`    | Alles: Sitzung, Projekt und Git; Kontext, Tokens und Cache; beide Kontingente                        |

Oder starte mit einer der [fertigen Konfigurationen](../guides/statusline-configs.md): acht vollständige Leisten für typische Arbeitsweisen, jeweils mit einem Link zum Web-Konfigurator und einem einzeiligen Import-Befehl.

### Themes

| Terminal-Hintergrund  | Themes                                                                                                                                                                                                                                                                                           |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Dunkel                | `dark-aurora` (Standard), `dark-ocean`, `dark-ember`, `dark-forest`, `dark-neon`, `dark-mono`, `dark-dracula`, `dark-onyx`, `dark-tokyo-night`, `dark-catppuccin-macchiato`, `dark-catppuccin-frappe`, `dark-catppuccin-mocha`, `dark-nord`, `dark-rose-pine`, `dark-gruvbox`, `dark-everforest` |
| Hell                  | `light-paper`, `light-sky`, `light-sunset`, `light-cream`, `light-gruvbox`, `light-tokyo-night`                                                                                                                                                                                                  |
| Farbenblindfreundlich | `colorblind-dark`, `colorblind-light`                                                                                                                                                                                                                                                            |
| Eigene Farben         | `custom` ([Anleitung](../configuration.md#custom-theme))                                                                                                                                                                                                                                         |

Sieh dir alle Themes in der [Theme-Galerie](https://agy-powerline.com/themes/) oder mit `npx agy-powerline theme --gallery` an. Für einen durchgehenden Farbverlauf über jede Zeile kannst du einen Gradient hinzufügen: `npx agy-powerline gradient <name>` mit `aurora`, `sunset`, `ocean`, `forest`, `neon`, `candy`, `rainbow`, `mono` oder deinen eigenen Farben ([Anleitung](../configuration.md#gradients)).

### Layouts

**Pills** (Standard): Kapseln im Powerline-Stil. Wähle zwischen abgerundeten, eckigen, abgeschrägten oder flachen Formen sowie optional einer Leerzeile zwischen den Zeilen.

<p align="center">
  <img src="../../assets/screenshots/pills-dark.png" alt="agy-powerline Pills-Layout mit dem Theme dark-aurora: Modell, Kontext und Cache-Trefferquote, Git-Branch; Gemini-5h-Kontingent mit Tempomarkierung und Reset, heutige Kosten, Sitzungsdauer und Anthropic-5h-Kontingent (Claude/Sonnet); Gemini-7T-Kontingent mit Reset, RAM, Version und Anthropic-7T-Kontingent (Claude/Sonnet)" width="850">
</p>

<details>
<summary>Auf einem hellen Terminal</summary>

<p align="center">
  <img src="../../assets/screenshots/pills-light.png" alt="agy-powerline Pills-Layout mit dem Theme light-paper auf einem hellen Terminal" width="850">
</p>

</details>

**Lines**: dieselben Informationen als schlichter farbiger Text.

<p align="center">
  <img src="../../assets/screenshots/lines-dark.png" alt="agy-powerline Lines-Layout mit dem Theme dark-aurora auf einem dunklen Terminal" width="850">
</p>

<details>
<summary>Auf einem hellen Terminal</summary>

<p align="center">
  <img src="../../assets/screenshots/lines-light.png" alt="agy-powerline Lines-Layout mit dem Theme light-paper auf einem hellen Terminal" width="850">
</p>

</details>

**Classic**: schlichter farbiger Text mit `|`-Trennzeichen und Blockanzeigen wie `███░│░░░░░`.

<p align="center">
  <img src="../../assets/screenshots/classic-dark.png" alt="agy-powerline Classic-Layout mit dem Theme dark-aurora auf einem dunklen Terminal mit Anzeigen im Stil ramp" width="850">
</p>

<details>
<summary>Auf einem hellen Terminal</summary>

<p align="center">
  <img src="../../assets/screenshots/classic-light.png" alt="agy-powerline Classic-Layout mit dem Theme light-paper auf einem hellen Terminal" width="850">
</p>

</details>

### Sprache der Statuszeile

Die eigenen Bezeichnungen der Leiste (`Kontingent`, `7T`, `übr.`, die Einheiten in `1T 17h`) lassen sich auf Deutsch anzeigen:

```sh
npx agy-powerline init --language de
```

oder `"language": "de"` in `statusline.config.json` (Tab `Settings` über `i` im interaktiven Editor). Modellname, Branch und alles, was agy übergibt, bleiben unverändert; die CLI-Befehle und der interaktive Editor bleiben auf Englisch. Details in der [Konfigurationsdokumentation](../configuration.md#language).

## Widgets

| Widget                                                           | Zeigt                                                                                                                                     |
| ---------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `model`                                                          | Das aktuell verwendete Modell                                                                                                             |
| `clock`                                                          | Aktuelle Ortszeit (12/24-Stunden-Format unter `clock` einstellbar)                                                                        |
| `fiveHourBar`, `weeklyBar`                                       | Verbleibendes 5h- / 7T-Kontingent als Anzeige mit [Tempomarkierung](../configuration.md#quota-pace-marker)                                |
| `fiveHourPct`, `weeklyPct`                                       | Verbleibendes 5h- / 7T-Kontingent in Prozent                                                                                              |
| `fiveHourReset`, `weeklyReset`                                   | Verbleibende Zeit bis zum Reset des Kontingents oder die Reset-Uhrzeit                                                                    |
| `quota`                                                          | Das Kontingent, das am nächsten an der Erschöpfung liegt, samt Reset                                                                      |
| `thirdPartyFiveHour`, `thirdPartyWeekly`                         | Kontingente für Drittanbieter-Modelle                                                                                                     |
| `context`, `contextPct`, `contextTokens`                         | Genutztes Kontextfenster: Anzeige, Prozentsatz oder Token-Anzahl                                                                          |
| `git`                                                            | Branch, nicht committete Änderungen sowie Commits voraus/zurück (ahead/behind)                                                            |
| `gitChanges`, `gitFiles`, `gitSha`, `gitStash`, `gitWorktree`    | Hinzugefügte/gelöschte Zeilen, gestagte/geänderte/ungetrackte/konfliktbehaftete Dateien, Commit-ID, Stashes, Worktree                     |
| `project`, `cwd`                                                 | Projektordner, aktueller Ordner                                                                                                           |
| `agent`, `agentState`, `plan`, `sandbox`, `artifacts`, `version` | Aktiver Agent, Agentenstatus (mit Bestätigungs-Flag), Tarif, Sandbox, Artefakte, CLI-Version                                              |
| `tasks`, `queue`                                                 | Laufende Subagenten, Hintergrundaufgaben, eingereihte Benutzernachrichten                                                                 |
| `mode`                                                           | Freigabemodus (z. B. `accept-edits`) und Vim-Modus                                                                                        |
| `title`                                                          | Titel der aktuellen Unterhaltung                                                                                                          |
| `sessionId`                                                      | Aktuelle Sitzungs-ID (standardmäßig die ersten 8 Zeichen; vollständige ID mit `"full": true`)                                             |
| `sessionTime`                                                    | Verstrichene Zeit seit Beginn der aktiven Unterhaltung                                                                                    |
| `totalTokens`, `cost`, `cacheHit`, `cacheRead`, `cacheCreate`    | Sitzungs-Tokens, geschätzte Kosten (USD) und Nutzung des Prompt-Caches                                                                    |
| `tokensToday`, `tokensWeek`, `tokensCycle`, `tokensMonth`        | Heute, in den letzten 7 rollierenden Tagen, im aktiven Kontingentzyklus und in den letzten 30 Tagen genutzte Tokens (Node 22.13+)         |
| `costToday`, `costWeek`, `costCycle`, `costMonth`                | Geschätzte USD-Ausgaben heute, in den letzten 7 rollierenden Tagen, im aktiven Kontingentzyklus und in den letzten 30 Tagen (Node 22.13+) |
| `ram`                                                            | Belegter Arbeitsspeicher auf deinem Rechner                                                                                               |
| `os`                                                             | System, auf dem agy läuft: Windows, macOS, Linux oder WSL                                                                                 |
| `host`                                                           | Aktueller Benutzer und kurzer Hostname des Betriebssystems (`alex@devbox`)                                                                |
| `customText`, `env`, `exec`                                      | Eigener Text, eine Umgebungsvariable oder die Ausgabe eines [Shell-Befehls](../configuration.md#shell-command-widget-exec)                |

Ein Widget ohne anzuzeigende Daten blendet sich automatisch aus. Widgets lassen sich umfärben, umbenennen, mit einem anderen Icon versehen, ohne Label darstellen oder mit eigenen Warnschwellen versehen: siehe [Konfiguration](../configuration.md).

## Befehle

| Befehl                                             | Funktion                                                                                        |
| -------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| `npx agy-powerline`                                | Installieren (falls nötig), veraltete Skripte aktualisieren und Editor öffnen                   |
| `npx agy-powerline init [--yes]`                   | Statuszeile installieren oder aktualisieren (unterstützt `--preset`, `--yes`, …)                |
| `npx agy-powerline preset <name>`                  | Eine Vorlage anwenden (`--list` zeigt alle an)                                                  |
| `npx agy-powerline theme <name>`                   | Theme wechseln (`--list`, `--gallery`)                                                          |
| `npx agy-powerline gradient <name>`                | Jede Zeile mit einem Farbverlauf einfärben (`--list`, `off`)                                    |
| `npx agy-powerline layout <pills\|lines\|classic>` | Layout wechseln                                                                                 |
| `npx agy-powerline caps <style>`                   | Kapselform wechseln: `round`, `angled`, `slanted`, `flat`                                       |
| `npx agy-powerline export [file\|--link]`          | Konfiguration in eine Datei speichern oder teilbaren Link erzeugen (`--link`)                   |
| `npx agy-powerline import <file\|link>`            | Konfiguration aus Datei oder Link nach Anzeige der Änderungen laden (`--merge`)                 |
| `npx agy-powerline usage [7d\|14d\|30d\|90d]`      | Lokales Token- & Kostendashboard: heute, 7T, 30T, pro Modell, Aufschlüsselung, Heatmap, Budgets |
| `npx agy-powerline doctor`                         | Installation prüfen und gefundene Probleme erklären                                             |
| `npx agy-powerline report`                         | Datenschutzfreundlichen Fehlerbericht erstellen                                                 |
| `npx agy-powerline uninstall [--delete]`           | Aus agy entfernen (`--delete` löscht auch die zugehörigen Dateien)                              |
| `npx agy-powerline render --demo`                  | Die Leiste mit Beispieldaten ausgeben                                                           |

Rufe einen beliebigen Befehl mit `--help` auf, um alle Optionen zu sehen. Für die programmatische Integration in Node.js und JSON-Schemas (`require("agy-powerline")`) siehe [Programmatic API](../api.md).

## MCP-Server

Für schreibgeschützten Zugriff per Model Context Protocol (MCP) auf die Konfiguration deiner Statuszeile, Widget- und Theme-Kataloge, den lokalen Nutzungsverlauf und eine Diagnose ohne Prozessstart gibt es das optionale stdio-Serverpaket [`agy-powerline-mcp`](../../mcp/README.md). Wie du es in agy einbindest, beschreibt [How to add an MCP server to Antigravity CLI](../guides/antigravity-cli-mcp-servers.md). Es ist im offiziellen MCP Registry als `io.github.wassim-azi/agy-powerline-mcp` sowie auf [Glama](https://glama.ai/mcp/servers/wassim-azi/agy-powerline) gelistet.

## Aktualisierung

```bash
npx agy-powerline init --yes   # Skripte der neuen Version installieren
npx agy-powerline doctor       # prüfen, ob alles auf dem neuesten Stand ist
```

Deine Einstellungen bleiben erhalten. Starte `agy` anschließend neu.

## Fehlerbehebung

Führe zuerst `npx agy-powerline doctor` aus: Der Befehl prüft die Installation und zeigt dir, wie gefundene Probleme behoben werden können. Häufige Probleme und Hinweise zum Melden von Fehlern: [Fehlerbehebung](../troubleshooting.md).

## Datenschutz und Sicherheit

- **Keine Netzwerkaufrufe, keine Telemetrie.** Alle Angaben stammen aus den Daten, die agy an die Statuszeile übergibt, aus `.git` und von deinem Betriebssystem. Der einzige externe Link ist `g` im interaktiven Editor, womit die GitHub-Seite im Browser geöffnet wird. Ein Test in der CI prüft bei jeder Änderung, dass die Statuszeile kein Netzwerkmodul lädt, keine Netzwerkfunktion nutzt und git nur mit `protocol.allow=never` startet.
- **Deine Einstellungen sind sicher.** `init` und `uninstall` legen ein Backup von `settings.json` an und verweigern Änderungen an einer Datei, die nicht geparst werden kann.
- **Nichts wird ausgeführt, was du nicht selbst hinzufügst.** Abgesehen von kurzen `git`-Aufrufen für Ahead/Behind-Zähler sowie die Datei- und Zeilenzähler der von dir hinzugefügten Git-Widgets führt die Leiste ausschließlich Befehle aus `exec`-Widgets aus, die du selbst konfigurierst.
- **Null Laufzeitabhängigkeiten**, veröffentlicht aus der CI mit [npm-Provenance-Nachweis](https://docs.npmjs.com/generating-provenance-statements).

Alle Details: [SECURITY.md](../../SECURITY.md).

## Mitwirken

Beiträge sind herzlich willkommen. Lies zuerst [CONTRIBUTING.md](../../.github/CONTRIBUTING.md) (Entwicklungsumgebung, Architektur, Hinzufügen eines Widgets oder Themes) und den [Verhaltenskodex](../../.github/CODE_OF_CONDUCT.md). Öffne Pull Requests gegen `main`. Melde Fehler über [GitHub Issues](https://github.com/wassim-azi/agy-powerline/issues) oder teile Ideen und Feedback in den [Discussions](https://github.com/wassim-azi/agy-powerline/discussions).

Vielen Dank an alle, die beigetragen haben:

<!-- ALL-CONTRIBUTORS-LIST:START - Do not remove or modify this section -->
<!-- prettier-ignore-start -->
<!-- markdownlint-disable -->
<table>
  <tbody>
    <tr>
      <td align="center" valign="top" width="20%"><a href="https://github.com/yatharth2soni"><img src="https://avatars.githubusercontent.com/u/238868599?v=4&s=128" width="64" height="64" alt="Yatharth Soni"/><br /><sub><b>Yatharth&nbsp;Soni</b></sub></a></td>
      <td align="center" valign="top" width="20%"><a href="https://github.com/dannyward630"><img src="https://avatars.githubusercontent.com/u/71604164?v=4&s=128" width="64" height="64" alt="Danny Ward"/><br /><sub><b>Danny&nbsp;Ward</b></sub></a></td>
      <td align="center" valign="top" width="20%"><a href="https://github.com/yoreva-01"><img src="https://avatars.githubusercontent.com/u/195282707?v=4&s=128" width="64" height="64" alt="Yusuf Orçan"/><br /><sub><b>Yusuf&nbsp;Orçan</b></sub></a></td>
      <td align="center" valign="top" width="20%"><a href="https://github.com/yuefdev"><img src="https://avatars.githubusercontent.com/u/120668197?v=4&s=128" width="64" height="64" alt="Yusuf Efe"/><br /><sub><b>Yusuf&nbsp;Efe</b></sub></a></td>
      <td align="center" valign="top" width="20%"><a href="https://github.com/hiyouwhatsapp"><img src="https://avatars.githubusercontent.com/u/89997383?v=4&s=128" width="64" height="64" alt="hiyouwhatsapp"/><br /><sub><b>hiyouwhatsapp</b></sub></a></td>
    </tr>
    <tr>
      <td align="center" valign="top" width="20%"><a href="https://github.com/dharamdan01"><img src="https://avatars.githubusercontent.com/u/188893946?v=4&s=128" width="64" height="64" alt="dharamdan01"/><br /><sub><b>dharamdan01</b></sub></a></td>
      <td align="center" valign="top" width="20%"><a href="https://github.com/Ashuge11"><img src="https://avatars.githubusercontent.com/u/210247942?v=4&s=128" width="64" height="64" alt="Ashvini Sundge"/><br /><sub><b>Ashvini&nbsp;Sundge</b></sub></a></td>
      <td align="center" valign="top" width="20%"><a href="https://www.unkletayo.dev/"><img src="https://avatars.githubusercontent.com/u/48031746?v=4&s=128" width="64" height="64" alt="Adetayo Akinsanya"/><br /><sub><b>Adetayo&nbsp;Akinsanya</b></sub></a></td>
      <td align="center" valign="top" width="20%"><a href="https://github.com/rahul05ranjan"><img src="https://avatars.githubusercontent.com/u/11793455?v=4&s=128" width="64" height="64" alt="Rahul"/><br /><sub><b>Rahul</b></sub></a></td>
      <td align="center" valign="top" width="20%"><a href="https://github.com/Logic769"><img src="https://avatars.githubusercontent.com/u/78853392?v=4&s=128" width="64" height="64" alt="Logic769"/><br /><sub><b>Logic769</b></sub></a></td>
    </tr>
    <tr>
      <td align="center" valign="top" width="20%"><a href="https://github.com/Cat441"><img src="https://avatars.githubusercontent.com/u/173510439?v=4&s=128" width="64" height="64" alt="Cat441"/><br /><sub><b>Cat441</b></sub></a></td>
      <td align="center" valign="top" width="20%"><a href="https://github.com/Echokovo"><img src="https://avatars.githubusercontent.com/u/147175121?v=4&s=128" width="64" height="64" alt="Echokovo"/><br /><sub><b>Echokovo</b></sub></a></td>
      <td align="center" valign="top" width="20%"><a href="https://github.com/panda361"><img src="https://avatars.githubusercontent.com/u/35888512?v=4&s=128" width="64" height="64" alt="panda361"/><br /><sub><b>panda361</b></sub></a></td>
      <td align="center" valign="top" width="20%"><a href="https://github.com/ezherulutas"><img src="https://avatars.githubusercontent.com/u/113838177?v=4&s=128" width="64" height="64" alt="ezherulutas"/><br /><sub><b>ezherulutas</b></sub></a></td>
    </tr>
  </tbody>
</table>

<!-- markdownlint-restore -->
<!-- prettier-ignore-end -->

<!-- ALL-CONTRIBUTORS-LIST:END -->

Wenn dir agy-powerline weiterhilft, hilft ein ⭐ anderen agy-Nutzerinnen und -Nutzern, das Projekt zu finden.

## Community

- [LINUX DO](https://linux.do) — Open-Source- und Entwickler-Community

## Star History

[![Star History Chart](https://api.star-history.com/svg?repos=wassim-azi/agy-powerline&type=Date)](https://star-history.com/#wassim-azi/agy-powerline&Date)

## Lizenz

[MIT](../../LICENSE) © Wassim AZI
