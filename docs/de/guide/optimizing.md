---
title: Kosten & Kontext optimieren
description:
  "Senke die Kosten von Producer Pal pro Unterhaltung: kleineres Toolset,
  gekürzte Skills, günstigere Notation und Antwortformat, kleine
  Tool-Ergebnisse."
head:
  - - meta
    - name: keywords
      content:
        Producer Pal Tokens, Token-Verbrauch senken, Ableton MCP Kosten,
        Toolset, Small Model Mode, Kontextfenster, günstigere Musikproduktion
        mit KI
sourceHash: "0d2c349fc93618c5"
---

# Kosten & Kontext optimieren {#optimizing-cost-context}

Jede Unterhaltung mit Producer Pal beginnt mit einem festen Grundaufwand: den
Schemas der Tools, die dein Client aufrufen kann, plus den
[Skills](/features#skills), die der KI beibringen, wie sie sie benutzt. Ist
alles eingeschaltet, sind das rund **127.000 Zeichen, etwa 31.800 Tokens**,
bevor du ein Wort tippst.

Du kannst das um mehr als die Hälfte senken, ohne auf etwas zu verzichten, das
du tatsächlich nutzt. Das lohnt sich, wenn du ein
[kleines oder lokales Modell](/installation/choose-local) mit knappem
Kontextfenster nutzt, wenn du pro Token bezahlst oder wenn du immer nur einen
Teil von Producer Pal verwendest.

## Wofür du bezahlst {#what-you-re-paying-for}

| Wird zu Beginn jeder Unterhaltung gesendet | Zeichen  | Tokens  |
| ------------------------------------------ | -------- | ------- |
| Tool-Schemas (die 22 Standard-Tools)       | ~56.000  | ~13.900 |
| [Skills](/features#skills)                 | ~71.000  | ~17.900 |
| **Gesamt**                                 | ~127.000 | ~31.800 |

Dazu kommen dein [Kontext und Gedächtnis](/guide/context), je nachdem, wie viel
du geschrieben hast. Dann pro Nachricht dein Prompt, die Antwort der KI und das
Ergebnis jedes Tool-Aufrufs, den sie macht.

Alle Zahlen auf dieser Seite sind in **Zeichen** angegeben, wo es hilft mit
**Tokens** daneben, umgerechnet mit der üblichen groben Schätzung von 4 Zeichen
pro Token. Zeichen kann Producer Pal tatsächlich zählen, Tokens hängen vom
Tokenizer des Modells ab. Alle Messungen verwenden die Standard-Notation
`bar|beat`, die Standard-Skills und ein antwortendes Remote Script (es gehört
zur Standardinstallation), und dein Client verpackt die Schemas auf seine eigene
Art, also sieh sie als Richtwerte.

## Toolset eingrenzen {#narrow-the-toolset}

Der größte einzelne Gewinn, denn wenn du ein Tool weglässt, fallen **sowohl**
sein Schema als auch der Teil der Skills weg, der es erklärt. Schaltest du die
schreibenden Tools ab, verschwinden mit ihnen auch die Anleitung zu
Transformationen, die Anleitung zum Schreiben von Arrangements und die Anleitung
zum Bauen von Geräten.

Schemas plus Skills, gemessen am Standard-Toolset:

| Toolset           | Tools | Zeichen  | Tokens  | Gespart |
| ----------------- | ----- | -------- | ------- | ------- |
| Standard          | 22    | ~127.000 | ~31.800 | 0 %     |
| `core,clip,track` | 9     | ~78.000  | ~19.500 | 39 %    |
| `read-only`       | 8     | ~44.000  | ~11.000 | 65 %    |

Diese beiden Zeilen liegen nur ein Tool auseinander und sparen sehr
unterschiedlich viel: `read-only` gewinnt, weil das Weglassen aller schreibenden
Tools die ganze schreibende Hälfte der Skills mitnimmt.

Wo du es einstellst, hängt vom Client ab. Die vollständige Liste findest du
unter [Ein Toolset wählen](/features#toolset), oder du gehst direkt zum
[Tools-Tab der Chat-Oberfläche](/guide/chat-ui#tools), zum
[`--tools`-Flag](/guide/npx-cli#toolset) oder zum
[Header pro Anfrage](/guide/rest-api#per-request-toolset) der REST-API.

Das Toolset gilt pro Client. Grenzt du es für deinen Coding-Agent ein, bleibt
die Chat-Oberfläche unverändert.

## Nicht benötigte Skills kürzen {#trim-skills-you-don-t-need}

Für Bereiche, in denen du das Tool behalten willst, aber nicht die Anleitung: Du
nutzt zum Beispiel Transformationen, aber nie die generativen. Jedes Fragment
hat im Skills-Tab der Chat-Oberfläche eine Checkbox **Include**, und die
Anleitung enthält eine Tabelle, was du für jede Sache abschalten kannst, die du
nie machst.

[Skills kürzen →](/guide/customizing-skills#trimming-skills-you-don-t-need)

## Small Model Mode {#small-model-mode}

Der [Small Model Mode](/features#small-model-mode) kürzt beide Hälften: Die
Skills schrumpfen auf eine viel kürzere Fassung, und fortgeschrittene Parameter
fallen aus den Tool-Schemas weg.

| Alle Tools aktiviert | Standard | Small Model Mode |
| -------------------- | -------- | ---------------- |
| Schemas (Zeichen)    | ~56.000  | ~28.000          |
| Skills (Zeichen)     | ~71.000  | ~5.000           |
| **Gesamt (Zeichen)** | ~127.000 | **~33.000**      |
| **Gesamt (Tokens)**  | ~31.800  | **~8.300**       |

Das sind 74 % weniger, die größte einzelne Einsparung, die es gibt, und sie
lässt sich mit einem eingegrenzten Toolset kombinieren: `read-only` im Small
Model Mode kommt auf ~11.600 Zeichen (~2.900 Tokens), 91 % weniger.

Ein reiner Kostenhebel ist er aber nicht. Er ist dafür da,
[lokale Modelle](/installation/choose-local) brauchbar zu machen, und dafür gibt
er Fähigkeiten auf: Die fortgeschrittenen Parameter fehlen, und das Gedächtnis
ist aus. Nutze ihn, wenn das Modell ihn braucht, nicht nur, um Tokens zu sparen.

Die Einstellung im Gerät gilt für die Chat-Oberfläche und alle verbundenen
Clients zugleich. Ein REST- oder MCP-Client kann ihn stattdessen
[nur für seine eigenen Anfragen](/guide/rest-api#per-request-small-model-mode)
einschalten.

## Notation {#notation}

Die [Notations-Anleitung](/features/midi-notation) ist der einzige Teil der
Skills, der sich mit der Notation ändert, und die drei unterscheiden sich stark:

| Notation    | Notations-Anleitung (Zeichen) | Alle Skills (Zeichen) | Alle Skills (Tokens) |
| ----------- | ----------------------------- | --------------------- | -------------------- |
| `bar\|beat` | ~8.700                        | ~71.000               | ~17.900              |
| `stark`     | ~3.800                        | ~67.000               | ~16.600              |
| `midi-json` | ~1.100                        | ~64.000               | ~16.000              |

`midi-json` braucht ein Achtel der Anleitung, die `bar|beat` braucht. Es ist ein
JSON-Array aus Noten-Objekten, also gibt es wenig zu erklären und nichts
Zusätzliches zum Schreiben von Noten. Alles andere in den Skills ist unabhängig
von der Notation, also _ist_ dieser Abstand der ganze Unterschied zwischen den
beiden Summen.

Trotzdem: Wähle nach Eignung, nicht nach Größe. Die Anleitung ist ein kleiner
Teil der ~127.000 Zeichen, mit denen eine Unterhaltung beginnt, und die Notation
entscheidet, wie gut dein Modell tatsächlich Musik schreibt. `midi-json` für
Coding-Agents, `stark` für kleine Modelle, `bar|beat` für Unterhaltungen.

Im [Small Model Mode](#small-model-mode) dreht sich die Reihenfolge um (die
Basis-Anleitung von `stark` hat ~3.100 Zeichen, die von `bar|beat` ~1.900), die
feste Empfehlung von `stark` für lokale Modelle geht also um Zuverlässigkeit,
nicht um Größe.

## Antworten kompakt halten {#keep-responses-compact}

Tool-Ergebnisse kosten bei jeder Nachricht, und über eine lange Session summiert
sich das.

- **Antwortformat.** `compact` ist ein auf Tokens optimiertes Literal und
  überall der Standard, außer bei der REST-API, die standardmäßig `json`
  verwendet: für Skripte leichter zu parsen, aber größer. Bleib in normalen
  Unterhaltungen bei `compact`. Siehe [`--format`](/guide/npx-cli#flags) und die
  [Format-Option](/guide/rest-api#response-format-format-json-default) der
  REST-API.
- **Lies nur, was du brauchst.** Die lesenden Tools nehmen eine `include`-Liste.
  Eine Spur ohne `notes` oder `devices` zu lesen, ist drastisch kleiner als
  `include: ["*"]`. Frag nach einer bestimmten Spur oder einem bestimmten Clip
  statt nach dem ganzen Live-Set, wenn du weißt, wo du hinwillst.

## Kontext und Gedächtnis im Blick behalten {#watch-your-context-and-memory}

[Projektkontext, globaler Kontext und Gedächtnis](/guide/context) werden bei
jeder Unterhaltung gesendet, sie sind also wie die Skills feste Kosten. Der
Kontext-Editor zeigt für jeden eine Zeichen- und Token-Zahl an. Das hilft, wenn
ein globaler Kontext, den du vor Monaten geschrieben hast, still und leise
gewachsen ist. Beschränke sie auf das, was das Verhalten der KI ändert.

## So misst du nach {#how-to-measure}

- **[Skills-Tab](/guide/context#skills) → Preview** in der Chat-Oberfläche setzt
  das genaue Skills-Dokument für jede Notation und Modellgröße zusammen, mit
  deinen Anpassungen und deinem Toolset, und zeigt seine Größe in Zeichen und
  geschätzten Tokens. Ein ★ markiert die Kombination, die deine aktuellen
  Einstellungen verwenden.
- **Show message token usage** in den [Preferences](/guide/chat-ui#preferences)
  zeigt unter jeder Antwort Input-, Output- und Reasoning-Tokens an. Siehe
  [Token-Verbrauch](/guide/chat-ui#token-usage).
- **`npx producer-pal@latest --list-tools`** bestätigt, welche Tools ein Client
  tatsächlich bekommt. Siehe [die CLI-Referenz](/guide/npx-cli#list-tools).
