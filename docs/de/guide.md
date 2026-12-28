---
title: Erste Schritte
description:
  Erste Schritte mit Producer Pal, dem Ableton MCP-Server für Musikproduktion
  mit KI in Ableton Live. Kurzanleitung zum Installieren und Verbinden deiner
  KI.
sourceHash: "eed0f74d2cb54ef0"
---

# Erste Schritte {#getting-started}

Producer Pal ist ein Ableton MCP-Server, eine [REST-API](/guide/rest-api) und
ein portabler [Agent Skill](/guide/skills). Drei Wege zum selben
Max-for-Live-Gerät.

## Installation {#installation}

Eine ausführliche Installationsanleitung für deine bevorzugte KI-Plattform
findest du in der [Installationsanleitung](/installation).

Drei Wege zu einer KI:

- **[Dein KI-Abo](/installation#option-1-use-your-subscription)** - Du zahlst
  schon für Claude, ChatGPT, Gemini oder Mistral? Nutze die Desktop-App oder den
  [Coding-Agent für die Kommandozeile](/installation#command-line). Die Nutzung
  zählt zu den Limits deines Abos
- **[API-Schlüssel mit nutzungsbasierter Abrechnung](/installation#option-2-use-api-keys)** -
  Probiere fast jedes KI-Modell in der integrierten Chat-Oberfläche aus, über
  einen KI-Router wie OpenRouter oder deinen eigenen API-Schlüssel
- **[Ein lokales Modell](/installation#option-3-use-a-local-model)** - Kostenlos
  und offline mit Unsloth, Ollama oder Bionic / LM Studio, auf einem
  leistungsstarken Computer

Hierfür brauchst du keine KI:

- **[Agent Skill](/guide/skills)** - Leg einen Ordner in Claude Code, Codex CLI
  oder Antigravity CLI ab, ganz ohne MCP-Konfiguration
- **[REST-API](/guide/rest-api)** - Steuere Live per Skript über einfaches HTTP,
  ohne KI

Du hast schon einen MCP-kompatiblen Client? Verbinde dich mit `npx producer-pal`
([Einrichtung](/installation/other-mcp), [CLI-Referenz](/guide/npx-cli))

## Schnellstart {#quick-start}

Nach der Installation:

1. Öffne Ableton Live mit deinem Projekt
2. Lade das Max-for-Live-Gerät Producer Pal auf eine MIDI-Spur
   ([neueste Version herunterladen](https://github.com/adamjmurray/producer-pal/releases/latest/download/Producer_Pal.amxd))
3. Installiere das [Remote Script](/guide/remote-script): Klicke im Gerät auf
   **Finish installation…**, um den Installation-Tab der Chat-Oberfläche zu
   öffnen, klicke dort auf **Install**, starte Live neu und stelle dann unter
   **Einstellungen → Link, Tempo & MIDI** eine **Bedienoberfläche** auf
   **Producer Pal**. Das empfehlen wir allen. Es bringt Clip-Automation,
   Rückgängig und Wiederholen sowie das Laden von Plug-ins.
4. Verbinde dich in deiner KI-Oberfläche mit Producer Pal
5. Sag „verbinde dich mit Ableton“
6. Probiere einen einfachen Befehl:
   - „Was ist in meinem Projekt?“
   - „Erstelle eine neue MIDI-Spur namens Bass“
   - „Ändere das Tempo auf 108 BPM“

Du nutzt stattdessen den [Agent Skill](/guide/skills)? Die Schritte 4 und 5
übernimmt sein Bootstrap. Du nutzt die [REST-API](/guide/rest-api) direkt? Dann
verbindet nichts für dich, also rufe zuerst `ppal-connect` auf, wenn ein Modell
beteiligt ist, denn das liefert die Skills und den [Kontext](/guide/context).
Ein einfaches Skript kann die anderen Tools sofort aufrufen.

## Benutzeroberfläche {#user-interface}

- [Geräteoberfläche](/guide/device) - Die Tabs und Einstellungen des
  Max-for-Live-Geräts
- [Chat-Oberfläche](/guide/chat-ui) - Die integrierte Chat-Oberfläche im Browser
- [Kontext & Gedächtnis](/guide/context) - Bring der KI dein Projekt und deine
  Vorlieben bei und sieh nach, was sie sich über dich merkt

## Nächste Schritte {#next-steps}

- Sieh dir die [Anwendungsbeispiele](/features/examples) mit ausführlichen
  Beispielen und Tipps an
- Erkunde die [Funktionsliste](/features), um alles zu sehen, was Producer Pal
  kann
- Senke die Kosten jeder Unterhaltung mit
  [Kosten & Kontext optimieren](/guide/optimizing)
- Schau dir die [Demo-Videos](/#demos) und
  [Video-Tutorials](https://www.youtube.com/playlist?list=PLFqWfbwGKmqenUb1DUFZ5ECYU6klUWNtX)
  an
- Sieh in der [Roadmap](/roadmap) nach, was als Nächstes kommt

## Brauchst du Hilfe? {#need-help}

- Auf der [Support-Seite](/support) findest du Hilfe, Fehlerberichte und mehr
