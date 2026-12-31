---
title: Délais d'expiration des outils
description:
  Durée maximale d'un appel d'outil dans Producer Pal, comment la modifier dans
  ~/.producer-pal/settings.json et augmenter la limite dans votre client MCP.
sourceHash: "1fc01fdfc38ff600"
---

# Délais d'expiration des outils {#tool-timeouts}

Un appel d'outil qui dépasse son délai s'arrête plus tôt et indique ce qu'il a
terminé. Si de grosses modifications dépassent le délai, par exemple sur un
ordinateur lent, vous pouvez leur accorder plus de temps.

## Réglages de Producer Pal {#producer-pal-s-settings}

Les délais sont enregistrés pour cet ordinateur, dans
`~/.producer-pal/settings.json`. Ouvrez le fichier dans un éditeur de texte, ou
créez-le s'il n'existe pas, et conservez tout ce qu'il contient déjà :

```json
{
  "mcpTimeoutSeconds": 58,
  "builtInTimeoutSeconds": 120
}
```

| Réglage                 | S'applique à                                                                          | Par défaut | Plage |
| ----------------------- | ------------------------------------------------------------------------------------- | ---------- | ----- |
| `mcpTimeoutSeconds`     | Les applications connectées via MCP, comme Claude Desktop ou Codex                    | 58         | 1-120 |
| `builtInTimeoutSeconds` | L'[interface de chat](/guide/chat-ui), le chat vocal et l'[API REST](/guide/rest-api) | 120        | 1-120 |

Pour appliquer une modification, cliquez sur **Stop** puis sur **Start** dans
l'onglet **Setup** du périphérique. Une valeur inutilisable est signalée dans la
console Max.

Les modifications dans Live s'exécutent une par une : un long appel peut donc
bloquer les autres applications connectées à Producer Pal.

## Clients MCP {#mcp-clients}

De nombreux clients MCP abandonnent un appel d'outil au bout de 60 secondes. Si
le client abandonne en premier, vous perdez les résultats partiels renvoyés par
Producer Pal, et Live peut encore être en train d'effectuer des modifications.
C'est pourquoi `mcpTimeoutSeconds` vaut 58 par défaut. Au-delà de 60, Producer
Pal affiche un avertissement dans la console Max.

Ne l'augmentez que si votre client peut attendre plus longtemps. Réglez la
limite du client un peu au-dessus de `mcpTimeoutSeconds`. Les exemples
ci-dessous utilisent 130 secondes, ce qui suffit pour le maximum de 120
secondes.

Si vous vous connectez via `npx producer-pal` ou l'extension Claude Desktop,
mettez-la à jour vers la version 2.7.0 ou ultérieure avant de dépasser 60 : les
versions plus anciennes cessent d'attendre au bout de 65 secondes au maximum.

### Claude Code {#claude-code}

En HTTP, Claude Code attend une réponse pendant 60 secondes par défaut. Ajoutez
un `timeout`, en millisecondes, à l'entrée de Producer Pal dans votre
configuration MCP :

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

Avec `npx producer-pal`, il n'y a rien à changer, sauf si vous définissez la
variable d'environnement `MCP_TOOL_TIMEOUT`. Elle limite les appels d'outils de
tous les serveurs, en millisecondes, et `timeout` a priorité sur elle.
([Documentation de Claude Code](https://code.claude.com/docs/en/mcp))

### Codex CLI et l'application ChatGPT {#codex-cli-and-the-chatgpt-app}

Le délai par défaut est de 60 secondes. Les deux lisent `~/.codex/config.toml`.
Ajoutez `tool_timeout_sec` à l'entrée de Producer Pal :

```toml
[mcp_servers.producer-pal]
command = "npx"
args = ["-y", "producer-pal@latest"]
tool_timeout_sec = 130
```

([Documentation de Codex](https://learn.chatgpt.com/docs/extend/mcp))

### Mistral Vibe {#mistral-vibe}

Le délai par défaut est de 60 secondes. Ajoutez `tool_timeout_sec` à l'entrée de
Producer Pal dans `~/.vibe/config.toml` :

```toml
[[mcp_servers]]
name = "producer-pal"
transport = "stdio"
command = "npx"
args = ["-y", "producer-pal@latest"]
tool_timeout_sec = 130
```

([Documentation de Mistral Vibe](https://docs.mistral.ai/vibe/code/cli/mcp-servers))

### Google Antigravity {#google-antigravity}

Rien à changer : le délai par défaut est de 180 secondes par appel d'outil. Si
vous définissez `timeoutSeconds` sur l'entrée de Producer Pal dans
`mcp_config.json`, gardez-le au-dessus de `mcpTimeoutSeconds`.
([Documentation d'Antigravity](https://antigravity.google/docs/mcp))

### Gemini CLI {#gemini-cli}

Rien à changer : le délai par défaut est de 10 minutes par appel d'outil. Si
vous définissez `timeout` (en millisecondes) sur l'entrée de Producer Pal dans
`settings.json`, gardez-le au-dessus de `mcpTimeoutSeconds`.
([Documentation de Gemini CLI](https://github.com/google-gemini/gemini-cli/blob/main/docs/tools/mcp-server.md))

### Autres clients {#other-clients}

Si votre client n'est pas listé, laissez `mcpTimeoutSeconds` à 58, sauf si sa
propre documentation explique comment augmenter son délai d'expiration des
outils.
