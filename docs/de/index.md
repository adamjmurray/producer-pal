---
layout: home
title: "Producer Pal: Ableton MCP für Musikproduktion mit KI"
titleTemplate: false
description:
  Der offene Ableton MCP-Server und die REST-API. Nutze jede KI mit Ableton Live
  (Claude, Gemini, ChatGPT, Ollama) oder steuere Live per Skript ganz ohne KI.
  Kostenlos und Open Source.

hero:
  name: Producer Pal™
  text: Ableton Live mit Worten steuern
  tagline:
    Der offene Ableton MCP-Server und die REST-API. Nutze jede KI (Claude,
    Gemini, ChatGPT, Ollama) oder steuere Live per Skript ganz ohne KI.
    Kostenlos und Open Source.
  image:
    src: /producer-pal-logo-animated.svg
    alt: Producer Pal
  actions:
    - theme: brand
      text: Installieren
      link: "#install"
    - theme: alt
      text: Benutzerhandbuch
      link: /guide

features:
  - title: Sag einfach, was du willst
    details: >
      Verwalte Spuren, bearbeite MIDI- und Audio-Clips, passe Instrumente und
      Effekte an und baue Arrangements. Erledige mühsame Bearbeitungen in
      Sekunden und probiere Ideen schnell aus.
    link: /features
    linkText: Alle Funktionen ansehen

  - title: Bring deine eigene KI mit, oder keine
    details: >
      Nutze Cloud-KI (Claude, Gemini, ChatGPT), arbeite kostenlos und privat mit
      lokalen Modellen (Unsloth, Ollama, Bionic) oder verzichte ganz auf KI und
      steuere Live per Skript über die offene REST-API. Keine Bindung an einen
      Anbieter.
    link: /installation
    linkText: Einrichtungsanleitung

  - title: Open Source und für immer kostenlos
    details: >
      Entstanden aus geteiltem Wissen und mit uns allen geteilt. Keine Abos,
      keine Paywalls, keine Premium-Stufen. MIT-lizenziert und komplett offen
      entwickelt.
    link: https://github.com/adamjmurray/producer-pal
    linkText: Auf GitHub ansehen
sourceHash: "72366c202f9cbb77"
---

<div class="quick-install">
<h2 class="quick-install-title" id="install">In einem Schritt installieren</h2>
<p class="quick-install-subtitle">Füge Producer Pal deiner KI-App hinzu, öffne Ableton Live und sag <strong>„verbinde dich mit Ableton“</strong>. Den Rest richtet die KI ein.</p>
<p class="quick-install-cost">Producer Pal ist kostenlos. Die KI nicht, außer du nutzt ein lokales Modell: Dein KI-Anbieter berechnet die Nutzung, auch für Fehler und Ergebnisse, die du nicht behältst.</p>
<div class="quick-install-grid">
<div class="quick-install-card">
<h3 class="quick-install-name">Claude Code</h3>

```bash
claude mcp add producer-pal -- npx -y producer-pal@latest
```

<a class="quick-install-more" href="/installation/claude-code">Anleitung für
Claude Code</a>
</div>
<div class="quick-install-card">
<h3 class="quick-install-name">Codex CLI</h3>

```bash
codex mcp add producer-pal -- npx -y producer-pal@latest
```

<a class="quick-install-more" href="/installation/codex-cli">Anleitung für Codex
CLI</a>
</div>
<div class="quick-install-card">
<h3 class="quick-install-name">Claude Desktop</h3>
<a class="quick-install-download" href="https://github.com/adamjmurray/producer-pal/releases/latest/download/Producer_Pal.mcpb">
<span class="quick-install-download-label">Erweiterung herunterladen</span>
<span class="quick-install-download-sub">Producer_Pal.mcpb</span>
</a>
<a class="quick-install-more" href="/installation/claude-desktop">Anleitung für Claude Desktop</a>
</div>
<div class="quick-install-card">
<h3 class="quick-install-name">Jede andere MCP-App</h3>

```bash
npx -y producer-pal@latest
```

<a class="quick-install-more" href="/installation/other-mcp">Als Befehl für den
MCP-Server verwenden</a>
</div>
</div>
<div class="quick-install-device">
<div class="quick-install-device-text">
<h3 class="quick-install-name">Keine KI-App? Nutze den integrierten Chat</h3>
<p>Lade das Max-for-Live-Gerät herunter und zieh es auf eine MIDI-Spur. Es funktioniert mit API-Schlüsseln und lokalen Modellen.</p>
<p><a class="quick-install-more" href="/installation/chat-ui">Anleitung zum integrierten Chat</a></p>
</div>
<a class="quick-install-download" href="https://github.com/adamjmurray/producer-pal/releases/latest/download/Producer_Pal.amxd">
<span class="quick-install-download-label">Gerät herunterladen</span>
<span class="quick-install-download-sub">Producer_Pal.amxd · v{{ $frontmatter.version }}</span>
</a>
</div>
<div class="quick-install-card quick-install-api">
<h3 class="quick-install-name">Gar keine KI? Steuere Live per Skript mit der REST-API</h3>
<p class="quick-install-api-text"><a href="https://github.com/adamjmurray/producer-pal/releases/latest/download/Producer_Pal.amxd">Lade das Gerät herunter</a> und zieh es auf eine MIDI-Spur. Dann kann alles, was eine HTTP-Anfrage senden kann, dein Live-Set lesen und bearbeiten.</p>

```bash
curl -X POST http://localhost:3350/api/tools/ppal-read-live-set \
  -H 'Content-Type: application/json' -d '{}'
```

<a class="quick-install-more" href="/guide/rest-api">Anleitung zur REST-API</a>
</div>
<p class="quick-install-footnote">Erfordert Ableton Live 12.3+ mit Max for Live. Die Befehle brauchen Node.js 20+. ChatGPT, Antigravity, Mistral Vibe und alle anderen Optionen findest du in der <a href="/installation">Installationsanleitung</a>.</p>
<p class="quick-install-footnote">Die Ergebnisse hängen von Modell und Aufgabe ab und sind nicht garantiert. Siehe <a href="/support#ai-costs-and-results">KI-Kosten und Ergebnisse</a>.</p>
</div>

## Demos {#demos}

<div class="demo-grid">
  <div>
    <p class="demo-video-label">Ableton Live Project Management with Producer Pal</p>
    <div class="demo-video">
      <iframe
        src="https://www.youtube.com/embed/_pB3qESiIhw?si=6vrojGs5YENHtHDS"
        title="Ableton Live Project Management with Producer Pal"
        frameborder="0"
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; compute-pressure"
        referrerpolicy="strict-origin-when-cross-origin"
        allowfullscreen>
      </iframe>
    </div>
  </div>
  <div>
    <p class="demo-video-label">Claude Desktop vs Ableton Live in 2026</p>
    <div class="demo-video">
      <iframe
        src="https://www.youtube.com/embed/_p6Qll5Mqcs"
        title="Claude Desktop vs Ableton Live in 2026"
        frameborder="0"
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; compute-pressure"
        referrerpolicy="strict-origin-when-cross-origin"
        allowfullscreen>
      </iframe>
    </div>
  </div>
  <div>
    <p class="demo-video-label">Transforming MIDI with AI in Ableton via Producer Pal</p>
    <div class="demo-video">
      <iframe
        src="https://www.youtube.com/embed/2T_w5Roe6jY"
        title="Transforming MIDI with AI in Ableton via Producer Pal"
        frameborder="0"
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; compute-pressure"
        referrerpolicy="strict-origin-when-cross-origin"
        allowfullscreen>
      </iframe>
    </div>
  </div>
  <div>
    <p class="demo-video-label">Talking to Ableton Live with AI (via OpenAI Realtime 2)</p>
    <div class="demo-video">
      <iframe
        src="https://www.youtube.com/embed/iz2dyftiSFU"
        title="Talking to Ableton Live with AI (via OpenAI Realtime 2)"
        frameborder="0"
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; compute-pressure"
        referrerpolicy="strict-origin-when-cross-origin"
        allowfullscreen>
      </iframe>
    </div>
  </div>
</div>

**Weitere hilfreiche Videos:**

- [How to setup Producer Pal with Gemini](https://www.youtube.com/watch?v=A_NXOtnR57M&list=PLFqWfbwGKmqenUb1DUFZ5ECYU6klUWNtX)
  ([schriftliche Anleitung](/installation/api-keys#gemini)). _Hinweis: Die hier
  gezeigte kostenlose Nutzung ist inzwischen stark eingeschränkt._
- [How to setup Producer Pal with Gemini CLI](https://www.youtube.com/watch?v=jd3wTdDqd4Y&list=PLFqWfbwGKmqenUb1DUFZ5ECYU6klUWNtX)
  (für Nutzer der Kommandozeile). _Hinweis: Gemini CLI heißt jetzt
  [Antigravity CLI](/installation/antigravity-cli), und die hier gezeigte
  kostenlose Nutzung ist inzwischen stark eingeschränkt._

## Über Producer Pal {#about-producer-pal}

Producer Pal ist ein **Ableton MCP**-Server (Model Context Protocol), verpackt
als Max-for-Live-Gerät, und eine Möglichkeit, **KI für Ableton Live** zu nutzen,
ohne Live zu verlassen. Verbinde einen KI-Assistenten, sag in einfachen Worten,
was du willst, und er nimmt echte Änderungen an deinem Live-Set vor: Spuren
erstellen, MIDI- und Audio-Clips schreiben, Instrumente und Effekte anpassen,
Arrangements bauen.

Es funktioniert mit jeder MCP-kompatiblen KI: Claude, Gemini, ChatGPT, Mistral
und lokalen Modellen über Unsloth, Ollama oder Bionic / LM Studio. Die KI ist
optional. Dasselbe Gerät stellt eine offene [REST-API](/guide/rest-api) bereit,
sodass alles, was eine HTTP-Anfrage senden kann (Skripte, Coding-Agents, deine
eigenen Tools), ein Live-Set ganz ohne KI lesen und bearbeiten kann. Außerdem
gibt es einen portablen [Agent Skill](/guide/skills) für Claude Code, Codex CLI,
Antigravity CLI und jede SKILL.md-kompatible Laufzeitumgebung.

Es geht über das hinaus, was ein einzelnes Max-for-Live-Gerät kann. Ein
Python-[Remote Script](/guide/remote-script) (eine Bedienoberfläche für Live)
ergänzt Clip-Automation, die Rückgängig-Funktion sowie das Laden von Plug-ins
und Presets. Kleine Begleitgeräte bieten
[volle Kontrolle über Plug-ins von Drittanbietern](/guide/plugins), ergänzen
[Ausdruck pro Note (MPE)](/guide/automation#mpe) und hören eine Spur ab, um
Pegel, Stereobild und Spektrum für Mixing-Tipps zu messen.

Producer Pal ist kostenlos, Open Source (MIT) und wird offen entwickelt. Es wird
regelmäßig aktualisiert, um neue Funktionen von Ableton Live zu unterstützen.

## Support {#support}

Tritt der [Discord-Community](https://discord.gg/rmU3DSzgwH) bei, um Fragen zu
stellen, Tipps zu teilen und dich mit anderen Nutzern auszutauschen. Für
Fehlerberichte, Fehlerbehebung und mehr besuch die [Support-Seite](/support).
