---
description:
  Verbinde Google Antigravity, die Desktop-Agent-App für Gemini-Modelle, mit
  Ableton Live, indem du Producer Pal in die MCP-Konfigurationsdatei einträgst.
sourceHash: "e9dcfdf3b5590bf7"
---

# Google Antigravity {#google-antigravity}

Googles Agent-App für Gemini-Modelle. Die Einrichtung braucht einen Schritt mehr
als bei den anderen Desktop-Apps, weil eigene MCP-Server in einer
Konfigurationsdatei eingetragen werden und nicht über ein Formular.

<!--@include: ../_partials/plan-usage-note.md-->

## Voraussetzungen {#requirements}

<!--@include: ../_partials/live-requirement.md-->

- [Node.js 20+](https://nodejs.org/en/download)
- [Google Antigravity](https://antigravity.google/) (erfordert ein Google-Konto)

Producer Pal braucht nicht die IDE-Version: Die normale App reicht. Die IDE
funktioniert genauso, falls du sie lieber nutzt (oben rechts in der App gibt es
einen „Install IDE“-Button).

## Installation {#installation-steps}

<!--@include: ../_partials/setup-by-ai.md-->

### 1. MCP-Konfiguration öffnen {#_1-open-the-mcp-config}

Gehe zu Settings &rarr; Customizations und suche **Installed MCP Servers**. Die
Liste der Skills darüber ist lang, also klapp **Skills** ein oder scroll daran
vorbei. Klicke auf **Open MCP Config**:

<img src="/img/antigravity-mcp-server-setup.png" alt="Die Customizations-Einstellungen von Antigravity mit dem Button Open MCP Config" width="650"/>

Damit öffnet sich `~/.gemini/config/mcp_config.json` in einem Editor.
Antigravity hat kein Formular in der App für eigene MCP-Server, deshalb trägst
du sie in dieser Datei ein.

::: tip Antigravity CLI installiert?

[Antigravity CLI](./antigravity-cli) liest dieselbe Datei und kann sie für dich
schreiben. Spar dir das Bearbeiten und führe aus:

```bash
agy mcp add producer-pal npx -y producer-pal@latest
```

Klicke dann in Customizations auf **Refresh** (siehe Schritt 2).

:::

### 2. Producer Pal hinzufügen {#_2-add-producer-pal}

<!--@include: ../_partials/mcp-option-npx.md-->

```json
{
  "mcpServers": {
    "producer-pal": {
      "command": "npx",
      "args": ["-y", "producer-pal@latest"]
    }
  }
}
```

::: tip Brauchst du nur einige der Tools?

Schränke die Tools ein, dann wird jede Unterhaltung kleiner:

```json
{
  "mcpServers": {
    "producer-pal": {
      "command": "npx",
      "args": ["-y", "producer-pal@latest", "--tools", "core,clip,track"]
    }
  }
}
```

<!--@include: ../_partials/toolset-tip.md-->

:::

<!--@include: ../_partials/mcp-option-http.md-->

```json
{
  "mcpServers": {
    "producer-pal": {
      "serverUrl": "http://localhost:3350/mcp"
    }
  }
}
```

Speichere die Datei und klicke dann wieder in Customizations auf **Refresh**.
Producer Pal sollte unter Installed MCP Servers mit aktivierten Tools
erscheinen:

<img src="/img/antigravity-mcp-server-success.png" alt="Producer Pal als installierter MCP-Server in Antigravity" width="650"/>

### 3. Producer Pal verwenden {#_3-start-using-producer-pal}

Starte bei geöffnetem Live eine Unterhaltung mit „verbinde dich mit Ableton“.
Erlaube die Producer-Pal-Tools, wenn Antigravity fragt:

<img src="/img/antigravity-permissions.png" alt="Antigravity fragt nach der Erlaubnis, ein Producer-Pal-Tool zu verwenden" width="650"/>

<!--@include: ../_partials/setup-by-ai-finish.md-->

<img src="/img/antigravity-success.png" alt="Antigravity ist erfolgreich mit Producer Pal verbunden" width="650"/>

<!--@include: ../_partials/check-it-works.md-->

<!--@include: ../_partials/antigravity-read-all.md-->

## Fehlerbehebung {#troubleshooting}

Wenn es nicht funktioniert, sieh dir die
[Anleitung zur Fehlerbehebung](/support/troubleshooting) an.
