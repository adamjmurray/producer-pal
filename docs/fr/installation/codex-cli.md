---
description:
  "Connectez le Codex CLI d'OpenAI à Ableton Live : ajoutez Producer Pal comme
  serveur MCP dans config.toml. L'application ChatGPT partage cette
  configuration."
sourceHash: "0cbc28b80a52af83"
---

# Codex CLI {#codex-cli}

Utilisez Producer Pal avec l'assistant de code en ligne de commande d'OpenAI.

<!--@include: ../_partials/plan-usage-note.md-->

::: tip Vous préférez une application de bureau ?

L'[application ChatGPT](./chatgpt-app), qui inclut désormais Codex, offre une
configuration plus simple avec une interface graphique. Le CLI convient surtout
aux développeurs qui préfèrent le terminal. Les deux partagent la même
configuration MCP (`~/.codex/config.toml`) : si vous configurez Producer Pal
dans l'un, il est aussi disponible dans l'autre.

:::

Si vous êtes à l'aise avec la ligne de commande et avez un abonnement OpenAI,
c'est une bonne option.

<!--@include: ../_partials/agent-skill-callout.md-->

## Prérequis {#requirements}

<!--@include: ../_partials/live-requirement.md-->

- [Node.js 22+](https://nodejs.org/en/download) (requis par Codex ; Producer Pal
  lui-même n'a besoin que de la version 20+)
- [OpenAI Codex](https://github.com/openai/codex#quickstart) (nécessite un
  compte OpenAI ; un abonnement payant est recommandé)

## Étapes d'installation {#installation-steps}

<!--@include: ../_partials/setup-by-ai.md-->

### 1. Configurer Codex {#_1-configure-codex}

Ajoutez Producer Pal aux réglages de Codex dans `~/.codex/config.toml` :

<!--@include: ../_partials/mcp-option-npx.md-->

```toml
[mcp_servers.producer-pal]
command = "npx"
args = ["-y", "producer-pal@latest"]
```

::: tip Vous écrivez des scripts ou développez avec Producer Pal ?

<!--@include: ../_partials/scripting-tip-intro.md-->

```toml
[mcp_servers.producer-pal]
command = "npx"
args = [
  "-y",
  "producer-pal@latest",
  "--format",
  "json",
  "--notation",
  "midi-json",
]
```

<!--@include: ../_partials/scripting-tip.md-->

:::

::: tip Vous n'avez besoin que de certains outils ?

Réduisez l'ensemble d'outils et chaque conversation devient plus légère :

```toml
[mcp_servers.producer-pal]
command = "npx"
args = ["-y", "producer-pal@latest", "--tools", "core,clip,track"]
```

<!--@include: ../_partials/toolset-tip.md-->

:::

<!--@include: ../_partials/mcp-option-http.md-->

```toml
[mcp_servers.producer-pal]
url = "http://localhost:3350/mcp"
```

### 2. Lancer Codex {#_2-start-codex}

Lancez `codex` dans un dossier vide (pour qu'il se concentre sur Producer Pal
plutôt que sur du code)

### 3. Vérifier les outils {#_3-verify-tools}

Lancez `/mcp` dans le Codex CLI pour confirmer que les outils Producer Pal sont
disponibles :

![Outils Producer Pal listés dans Codex CLI](/img/codex-tool-list.png)

### 4. Commencer à utiliser Producer Pal {#_4-start-using-producer-pal}

Avec Live ouvert, commencez une conversation par « connecte-toi à Ableton ».

<!--@include: ../_partials/setup-by-ai-finish.md-->

![Codex CLI connecté avec succès à Producer Pal](/img/codex-success.png)

<!--@include: ../_partials/check-it-works.md-->

## Dépannage {#troubleshooting}

Si cela ne fonctionne pas, consultez le
[guide de dépannage](/support/troubleshooting).
