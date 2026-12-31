---
description:
  Collega Google Antigravity, l'app desktop con agenti per i modelli Gemini, ad
  Ableton Live aggiungendo Producer Pal al suo file di configurazione MCP.
sourceHash: "c648b91a30dd8523"
---

# Google Antigravity {#google-antigravity}

L'app con agenti di Google per i modelli Gemini. La configurazione richiede un
passaggio in più rispetto alle altre app desktop, perché i server MCP
personalizzati si aggiungono modificando un file di configurazione invece di
compilare un modulo.

<!--@include: ../_partials/plan-usage-note.md-->

## Requisiti {#requirements}

<!--@include: ../_partials/live-requirement.md-->

- [Node.js 20+](https://nodejs.org/en/download)
- [Google Antigravity](https://antigravity.google/) (richiede un account Google)

Producer Pal non ha bisogno della versione IDE: basta l'app standard. L'IDE
funziona allo stesso modo, se preferisci usarlo (c'è un pulsante "Install IDE"
in alto a destra nell'app).

## Passaggi di installazione {#installation-steps}

<!--@include: ../_partials/setup-by-ai.md-->

### 1. Apri la configurazione MCP {#_1-open-the-mcp-config}

Vai su Settings &rarr; Customizations e trova **Installed MCP Servers**.
L'elenco Skills sopra è lungo, quindi comprimi **Skills** o scorri oltre. Clicca
su **Open MCP Config**:

<img src="/img/antigravity-mcp-server-setup.png" alt="Le impostazioni Customizations di Antigravity con il pulsante Open MCP Config" width="650"/>

Si apre `~/.gemini/config/mcp_config.json` in un editor. Antigravity non ha un
modulo nell'app per i server MCP personalizzati, quindi li aggiungi in questo
file.

::: tip Hai installato Antigravity CLI?

[Antigravity CLI](./antigravity-cli) legge lo stesso file e può scriverlo per
te. Salta la modifica ed esegui:

```bash
agy mcp add producer-pal npx -y producer-pal@latest
```

Poi clicca su **Refresh** in Customizations (vedi il passaggio 2).

:::

### 2. Aggiungi Producer Pal {#_2-add-producer-pal}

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

::: tip Ti servono solo alcuni tool?

Riduci l'insieme di tool e ogni conversazione diventa più leggera:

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

Salva il file, poi torna in Customizations e clicca su **Refresh**. Producer Pal
dovrebbe comparire sotto Installed MCP Servers con i suoi tool attivi:

<img src="/img/antigravity-mcp-server-success.png" alt="Producer Pal elencato come server MCP installato in Antigravity" width="650"/>

### 3. Inizia a usare Producer Pal {#_3-start-using-producer-pal}

Con Live aperto, inizia una conversazione con "connettiti ad Ableton". Consenti
i tool di Producer Pal quando Antigravity lo chiede:

<img src="/img/antigravity-permissions.png" alt="Antigravity che chiede il permesso di usare un tool di Producer Pal" width="650"/>

<!--@include: ../_partials/setup-by-ai-finish.md-->

<img src="/img/antigravity-success.png" alt="Antigravity collegato correttamente a Producer Pal" width="650"/>

<!--@include: ../_partials/check-it-works.md-->

<!--@include: ../_partials/antigravity-read-all.md-->

## Risoluzione dei problemi {#troubleshooting}

Se non funziona, consulta la
[guida alla risoluzione dei problemi](/support/troubleshooting).
