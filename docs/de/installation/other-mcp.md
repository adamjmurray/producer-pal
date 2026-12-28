---
description:
  Verbinde jeden MCP-Client mit Ableton Live über Producer Pal. Nutze npx
  producer-pal, lokales HTTP oder einen Web-Tunnel. Mit Cline-Beispiel.
sourceHash: "aaaa7891c8aa100d"
---

# Andere MCP-Clients {#other-mcp-clients}

Producer Pal funktioniert mit jedem LLM, das das Model Context Protocol (MCP)
unterstützt.

Nutze `npx producer-pal`, um dich mit dem MCP-Server von Producer Pal zu
verbinden. Die Flags und Umgebungsvariablen findest du in der
[`npx producer-pal`-Referenz](/guide/npx-cli).

## Voraussetzungen {#requirements}

<!--@include: ../_partials/live-requirement.md-->

- KI, die [MCP](https://modelcontextprotocol.io) unterstützt
- [Node.js 20+](https://nodejs.org/en/download): nur nötig, wenn du dich über
  `npx producer-pal` verbindest (Option A unten), nicht für Option B oder C

## Installation {#installation-steps}

<!--@include: ../_partials/setup-by-ai.md-->

### 1. KI konfigurieren {#_1-configure-your-ai}

Konfiguriere deine KI so, dass sie sich über eine der
[Verbindungsmethoden](#connection-methods) unten mit Producer Pal verbindet.

### 2. Producer Pal verwenden {#_2-start-using-producer-pal}

Starte bei geöffnetem Live eine Unterhaltung mit „verbinde dich mit Ableton“.

<!--@include: ../_partials/setup-by-ai-finish.md-->

<!--@include: ../_partials/check-it-works.md-->

## Verbindungsmethoden für den Ableton MCP-Server {#connection-methods}

### Option A: Lokales MCP über stdio mit npx (empfohlen) {#option-a-local-mcp-via-stdio-with-npx-recommended}

Erlaubt eine flexible Startreihenfolge und automatisches Neuverbinden.
Konfiguriere das MCP deines LLM so:

```bash
npx -y producer-pal@latest
```

Diese Option erfordert [Node.js 20+](https://nodejs.org/en/download).

::: details Nutzt du ein kleines oder lokales Modell?

Füge das Flag `--small-model-mode` hinzu, um den
[Small Model Mode](./bionic#_4-tune-it-for-your-model-recommended) zu
aktivieren, der die Tool-Schnittstelle für kleinere LLMs vereinfacht. Er gilt
nur für diesen Client und ändert nichts am Gerät:

```json
{
  "command": "npx",
  "args": ["-y", "producer-pal@latest", "--small-model-mode"]
}
```

:::

::: details Brauchst du nur einige der Tools?

Füge `--tools` hinzu, um nur die Tools zu behalten, die du willst, oder
`--disable-tools`, um die wegzulassen, die du nicht brauchst:

```json
{
  "command": "npx",
  "args": ["-y", "producer-pal@latest", "--tools", "core,clip,track"]
}
```

<!--@include: ../_partials/toolset-tip.md-->

:::

::: details Fortgeschritten: die Direct Live API aktivieren

Füge das Flag `--live-api` hinzu, um das optionale
[Direct Live API](/features/tools#ppal-live-api)-Tool (`ppal-live-api`) nur für
diesen Client einzuschalten. Es ändert weder den **Setup**-Tab des Geräts noch
andere Clients:

```json
{
  "command": "npx",
  "args": ["-y", "producer-pal@latest", "--live-api"]
}
```

Nicht als Standard empfohlen: Die spezialisierten Tools sind auf zuverlässige
Ergebnisse abgestimmt, während die rohe Live API low-level ist und sich leicht
falsch verwenden lässt. Nutze sie für eigene Steuerung, Integrationen oder zum
Debuggen direkt am [Live Object Model](https://docs.cycling74.com/apiref/lom/),
wenn die Standard-Tools nicht reichen. Das Flag _aktiviert_ das Tool immer nur,
es schaltet nie eine Einstellung aus, die du am Gerät eingeschaltet hast.

:::

::: details Fortgeschritten: die KI deine Samples hören lassen

Wenn deine App MCP-Audio an ein Modell weitergibt, das zuhören kann, füge
`--sample-audio` hinzu. Die KI kann dann die Quelldatei eines Audio-Clips
anfordern. Die Grenzen findest du unter
[Sample-Audio](/features/tools#sample-audio).

:::

### Option B: Lokales MCP über HTTP {#option-b-local-mcp-via-http}

Erfordert, dass das Gerät bereits in Live läuft (installiere es selbst, siehe
oben), kein automatisches Neuverbinden. Verwende die URL:

```
http://localhost:3350/mcp
```

Manchmal ist für HTTP-Verbindungen eine zusätzliche Einstellung nötig. Zum
Beispiel erfordert [Cline](https://cline.bot/), dass `"type": "streamableHttp"`
zusammen mit der `url` konfiguriert wird (siehe Beispiel unten).

Eventuell musst du deine KI-App neu starten oder die MCP-Server aktualisieren,
wenn du vergessen hast, Ableton Live vorher mit dem Producer-Pal-Gerät zu
starten.

### Option C: Remote-MCP über HTTP-Tunnel {#option-c-remote-mcp-via-http-tunnel}

Erfordert, dass das Gerät bereits in Live läuft (installiere es selbst, siehe
oben), kein automatisches Neuverbinden. Für LLMs in der Cloud oder Fernzugriff:

1. Richte einen [Web-Tunnel](./remote-access#web-tunnels) ein (z. B. Cloudflare
   oder Pinggy)
2. Konfiguriere dein LLM mit der öffentlichen URL + `/mcp`

## Beispiel: Cline konfigurieren {#example-configuring-cline}

[Cline](https://cline.bot/) ist ein KI-Plug-in für IDEs, das du in seiner
Konfigurationsdatei `cline_mcp_settings.json` für Producer Pal einrichten
kannst:

```json
{
  "mcpServers": {
    "producer-pal": {
      "command": "npx",
      "args": ["-y", "producer-pal@latest"]
    },
    // OR use HTTP:
    "producer-pal-http": {
      "type": "streamableHttp",
      "url": "http://localhost:3350/mcp"
    }
  }
}
```

Sobald Producer Pal konfiguriert ist, starte einen neuen Chat mit aktivierten
Producer-Pal-Tools, sag „verbinde dich mit Ableton“ oder „verbinde dich mit
Ableton über deine Producer-Pal-Tools“ und erlaube die Nutzung der Tools:

![Producer Pal mit Cline verwenden](/img/cline-success.png)

## Fehlerbehebung {#troubleshooting}

Wenn es nicht funktioniert, sieh dir die
[Anleitung zur Fehlerbehebung](/support/troubleshooting) an.
