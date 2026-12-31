---
title: Wie Producer Pal in Ableton Live läuft
description:
  Wie Producer Pal per Max for Live einen vollständigen Node.js-Server in
  Ableton Live betreibt, mit der Live API verbunden, um dein Live-Set in
  Echtzeit zu steuern.
sourceHash: "c14e53e1d739c855"
---

# Wie Producer Pal in Ableton Live läuft {#how-producer-pal-runs-inside-ableton-live}

Abletons neues **Extensions SDK** ist nicht der einzige moderne Weg, JavaScript
in Live auszuführen. Producer Pal betreibt schon länger einen vollständigen
JavaScript-Server in Live, mit Echtzeit-Kontrolle über dein Live-Set, über Max
for Live. Deshalb kann es auch
[Dinge, die eine Extension noch nicht kann](/how-it-works/why-not-an-extension).

## Zwei Engines, zwei Hälften der Arbeit {#two-engines-two-halves-of-the-job}

Max for Live wird seit über einem Jahrzehnt mit Live ausgeliefert. Darin stecken
zwei sehr unterschiedliche JavaScript-Engines, und jede hat etwas, das der
anderen fehlt:

- **Die Live-API-Engine.** Das ist der Teil, der dein Live-Set tatsächlich
  _anfassen_ kann: die Wiedergabe starten und stoppen, Clips und Szenen starten,
  fast jede Eigenschaft jeder Spur, jedes Clips und jedes Geräts lesen und
  schreiben, und jedes Objekt über eine **stabile ID** ansprechen, die ihm
  folgt, auch wenn du Dinge verschiebst. Sie arbeitet in Echtzeit und geht weit
  tiefer als das Extensions SDK, auch wenn nicht jede Operation möglich ist
  (siehe [Mehr als ein Wrapper](/how-it-works/more-than-a-wrapper) für die
  Grenzfälle). Was sie _nicht_ kann: einen modernen Server betreiben,
  Bibliotheken installieren oder mit einer KI im Internet sprechen.

- **Eine moderne Node.js-Laufzeitumgebung.** Das ist vollwertiges **Node.js**,
  das in Live läuft: echte Webserver, das gesamte **npm**-Ökosystem an
  Bibliotheken, Netzwerkzugriff, das volle Programm. Das ist das „echte
  JavaScript“, von dem viele glauben, nur eine Extension könne es bieten. Was es
  allein _nicht_ kann, ist in dein Live-Set hineingreifen; es hat keinen
  direkten Zugriff auf die Live API.

Keine der beiden reicht allein aus.

## Die Brücke {#the-bridge}

Der Kern von Producer Pal ist eine **Brücke, die diese beiden Engines wie eine
arbeiten lässt**, in einem einzigen Max-for-Live-Gerät:

<!-- prettier-ignore -->
<div style="max-width: 560px; margin: 1.5rem auto;">
  <svg viewBox="0 0 600 400" width="100%" role="img" aria-labelledby="bridge-title bridge-desc" xmlns="http://www.w3.org/2000/svg" style="font-family: var(--vp-font-family-base);">
    <title id="bridge-title">Wie Producer Pal eine KI mit Ableton Live verbindet</title>
    <desc id="bridge-desc">Eine KI verbindet sich über das Model Context Protocol mit dem Producer-Pal-Gerät. Es enthält einen Node.js-Server, der über eine Brücke mit der Live API verbunden ist, und die Live API steuert dein Ableton-Live-Set.</desc>
    <defs>
      <marker id="bd-arrow" markerWidth="9" markerHeight="9" refX="6" refY="3" orient="auto" markerUnits="strokeWidth">
        <path d="M0,0 L7,3 L0,6 Z" style="fill: var(--vp-c-text-2);" />
      </marker>
    </defs>
    <text x="300" y="24" text-anchor="middle" style="fill: var(--vp-c-text-1); font-size: 15px; font-weight: 600;">KI: Claude, Gemini, ChatGPT, lokale Modelle…</text>
    <line x1="300" y1="36" x2="300" y2="92" style="stroke: var(--vp-c-text-2); stroke-width: 1.5;" marker-end="url(#bd-arrow)" />
    <text x="312" y="68" text-anchor="start" style="fill: var(--vp-c-text-2); font-size: 13px; font-style: italic;">Model Context Protocol</text>
    <rect x="40" y="100" width="520" height="180" rx="12" style="fill: var(--vp-c-bg-soft); stroke: var(--vp-c-brand-1); stroke-width: 2;" />
    <text x="300" y="128" text-anchor="middle" style="fill: var(--vp-c-text-1); font-size: 15px; font-weight: 600;">Producer-Pal-Gerät</text>
    <rect x="72" y="152" width="156" height="92" rx="8" style="fill: var(--vp-c-bg); stroke: var(--vp-c-divider); stroke-width: 1.5;" />
    <text x="150" y="190" text-anchor="middle" style="fill: var(--vp-c-text-1); font-size: 14px;">Node.js-Server</text>
    <text x="150" y="212" text-anchor="middle" style="fill: var(--vp-c-text-2); font-size: 12px;">npm · Netzwerk</text>
    <rect x="258" y="152" width="84" height="92" rx="8" style="fill: var(--vp-c-bg); stroke: var(--vp-c-divider); stroke-width: 1.5;" />
    <text x="300" y="203" text-anchor="middle" style="fill: var(--vp-c-text-1); font-size: 14px;">Brücke</text>
    <rect x="372" y="152" width="156" height="92" rx="8" style="fill: var(--vp-c-bg); stroke: var(--vp-c-divider); stroke-width: 1.5;" />
    <text x="450" y="190" text-anchor="middle" style="fill: var(--vp-c-text-1); font-size: 14px;">Live API</text>
    <text x="450" y="212" text-anchor="middle" style="fill: var(--vp-c-text-2); font-size: 12px;">volle Kontrolle</text>
    <text x="243" y="205" text-anchor="middle" style="fill: var(--vp-c-text-2); font-size: 20px;">⇄</text>
    <text x="357" y="205" text-anchor="middle" style="fill: var(--vp-c-text-2); font-size: 20px;">⇄</text>
    <line x1="300" y1="280" x2="300" y2="336" style="stroke: var(--vp-c-text-2); stroke-width: 1.5;" marker-end="url(#bd-arrow)" />
    <rect x="176" y="346" width="248" height="42" rx="8" style="fill: var(--vp-c-bg-soft); stroke: var(--vp-c-divider); stroke-width: 1.5;" />
    <text x="300" y="372" text-anchor="middle" style="fill: var(--vp-c-text-1); font-size: 15px; font-weight: 600;">Dein Ableton-Live-Set</text>
  </svg>
</div>

Die KI verbindet sich mit dem Node.js-Server. Wenn sie zum Beispiel darum
bittet, _„füge eine viertaktige Basslinie hinzu und spiel sie ab“_, reicht der
Server diese Arbeit über die Brücke an die Live-API-Engine weiter. Die führt sie
in Echtzeit in deinem Live-Set aus und meldet sich dann zurück.

Die beiden Engines zuverlässig miteinander sprechen zu lassen, ist der knifflige
Teil, und deshalb sieht man diesen Ansatz selten. Wie die Brücke die Daten
tatsächlich überträgt (JSON über Max-Patchkabel, in Stücke aufgeteilt, um ein
Längenlimit zu überstehen), erfährst du unter
[Die Brücke: JSON über Patchkabel](/how-it-works/the-bridge).

## Ein Gerät für den Kern {#one-device-for-the-core}

Der Kern steckt in einem einzigen Max-for-Live-Gerät. Zieh es auf eine Spur, und
die ganze Brücke startet mit: Server, Zugriff auf die Live API und alles andere.
Keine separaten Prozesse zum Starten, kein Jonglieren mit einer Extension und
einem Hilfsgerät.

Daneben kommt eine kleine Ergänzung: das [Remote Script](/guide/remote-script),
eine Live-Bedienoberfläche, die erledigt, was Max for Live allein nicht kann,
etwa Clip-Automation, das Laden von Plug-ins und Rückgängig. Der Button **Finish
installation…** des Geräts öffnet den Tab, über den du es installierst. Starte
danach Live neu und wähle Producer Pal als Bedienoberfläche.
