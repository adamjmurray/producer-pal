---
title: Tool-Timeouts
description:
  Wie lange Producer Pal einen Tool-Aufruf laufen lässt, wie du das in
  ~/.producer-pal/settings.json änderst und wie du das Limit in deinem
  MCP-Client erhöhst.
sourceHash: "e84b4bd1765e9fce"
---

# Tool-Timeouts {#tool-timeouts}

Ein Tool-Aufruf, dem die Zeit ausgeht, hört vorzeitig auf und meldet, was er
fertiggestellt hat. Wenn großen Bearbeitungen die Zeit ausgeht, zum Beispiel auf
einem langsamen Computer, kannst du ihnen mehr Zeit geben.

## Einstellungen von Producer Pal {#producer-pal-s-settings}

Die Timeouts werden für diesen Computer gespeichert, in
`~/.producer-pal/settings.json`. Öffne die Datei in einem Texteditor oder lege
sie an, falls es sie noch nicht gibt, und behalte alles, was schon darin steht:

```json
{
  "mcpTimeoutSeconds": 58,
  "builtInTimeoutSeconds": 120
}
```

| Einstellung             | Gilt für                                                                                  | Standard | Bereich |
| ----------------------- | ----------------------------------------------------------------------------------------- | -------- | ------- |
| `mcpTimeoutSeconds`     | Apps, die über MCP verbunden sind, wie Claude Desktop oder Codex                          | 58       | 1-120   |
| `builtInTimeoutSeconds` | Die [Chat-Oberfläche](/guide/chat-ui), den Sprachchat und die [REST-API](/guide/rest-api) | 120      | 1-120   |

Um eine Änderung zu übernehmen, klicke im Tab **Setup** des Geräts auf **Stop**
und dann auf **Start**. Ein Wert, der nicht verwendet werden kann, wird in der
Max-Konsole gemeldet.

Änderungen an Live laufen nacheinander, daher kann ein langer Aufruf andere Apps
aufhalten, die mit Producer Pal verbunden sind.

## MCP-Clients {#mcp-clients}

Viele MCP-Clients geben einen Tool-Aufruf nach 60 Sekunden auf. Wenn der Client
zuerst aufgibt, gehen die Teilergebnisse verloren, die Producer Pal
zurückliefert, und Live nimmt womöglich noch Änderungen vor. Deshalb steht
`mcpTimeoutSeconds` standardmäßig auf 58. Über 60 gibt Producer Pal eine Warnung
in der Max-Konsole aus.

Erhöhe den Wert nur, wenn dein Client länger warten kann. Stelle das Limit des
Clients etwas höher ein als `mcpTimeoutSeconds`. Die Beispiele unten verwenden
130 Sekunden, genug für das Maximum von 120 Sekunden.

Wenn du dich über `npx producer-pal` oder die Claude-Desktop-Erweiterung
verbindest, aktualisiere sie auf 2.7.0 oder neuer, bevor du über 60 gehst:
Ältere Versionen warten höchstens 65 Sekunden.

### Claude Code {#claude-code}

Über HTTP wartet Claude Code standardmäßig 60 Sekunden auf eine Antwort. Füge
dem Eintrag von Producer Pal in deiner MCP-Konfiguration einen `timeout` in
Millisekunden hinzu:

```json
{
  "mcpServers": {
    "producer-pal": {
      "type": "http",
      "url": "http://localhost:3350/mcp",
      "timeout": 130000
    }
  }
}
```

Mit `npx producer-pal` musst du nichts ändern, außer du setzt die
Umgebungsvariable `MCP_TOOL_TIMEOUT`. Sie begrenzt die Tool-Aufrufe aller
Server, in Millisekunden, und `timeout` überschreibt sie.
([Claude-Code-Doku](https://code.claude.com/docs/en/mcp))

### Codex CLI und die ChatGPT-App {#codex-cli-and-the-chatgpt-app}

Der Standard sind 60 Sekunden. Beide lesen `~/.codex/config.toml`. Füge dem
Eintrag von Producer Pal `tool_timeout_sec` hinzu:

```toml
[mcp_servers.producer-pal]
command = "npx"
args = ["-y", "producer-pal@latest"]
tool_timeout_sec = 130
```

([Codex-Doku](https://learn.chatgpt.com/docs/extend/mcp))

### Mistral Vibe {#mistral-vibe}

Der Standard sind 60 Sekunden. Füge dem Eintrag von Producer Pal in
`~/.vibe/config.toml` `tool_timeout_sec` hinzu:

```toml
[[mcp_servers]]
name = "producer-pal"
transport = "stdio"
command = "npx"
args = ["-y", "producer-pal@latest"]
tool_timeout_sec = 130
```

([Mistral-Vibe-Doku](https://docs.mistral.ai/vibe/code/cli/mcp-servers))

### Google Antigravity {#google-antigravity}

Nichts zu ändern: Der Standard sind 180 Sekunden pro Tool-Aufruf. Wenn du
`timeoutSeconds` beim Eintrag von Producer Pal in `mcp_config.json` setzt, halte
den Wert über `mcpTimeoutSeconds`.
([Antigravity-Doku](https://antigravity.google/docs/mcp))

### Gemini CLI {#gemini-cli}

Nichts zu ändern: Der Standard sind 10 Minuten pro Tool-Aufruf. Wenn du
`timeout` (in Millisekunden) beim Eintrag von Producer Pal in `settings.json`
setzt, halte den Wert über `mcpTimeoutSeconds`.
([Gemini-CLI-Doku](https://github.com/google-gemini/gemini-cli/blob/main/docs/tools/mcp-server.md))

### Andere Clients {#other-clients}

Wenn dein Client nicht aufgeführt ist, lass `mcpTimeoutSeconds` auf 58, außer
seine eigene Dokumentation erklärt, wie man sein Tool-Timeout erhöht.
