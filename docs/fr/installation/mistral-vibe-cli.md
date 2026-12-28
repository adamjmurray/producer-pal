---
description:
  Connectez Mistral Vibe CLI, l'assistant de code open source de Mistral, à
  Ableton Live. Ajoutez Producer Pal avec une seule commande vibe mcp add.
sourceHash: "203fd16a9d00036f"
---

# Mistral Vibe CLI {#mistral-vibe-cli}

Utilisez Producer Pal avec l'assistant de code open source en ligne de commande
de Mistral.

L'utilisation est décomptée des limites de votre forfait, ou facturée sur votre
clé API. Voir [Coûts et résultats de l'IA](/support#ai-costs-and-results).

## Prérequis {#requirements}

<!--@include: ../_partials/live-requirement.md-->

- [Node.js 20+](https://nodejs.org/en/download)
- [Mistral Vibe CLI](https://github.com/mistralai/mistral-vibe#readme), connecté
  avec votre compte Mistral ou une clé API

## Étapes d'installation {#installation-steps}

<!--@include: ../_partials/setup-by-ai.md-->

### 1. Configurer Mistral Vibe CLI {#_1-configure-mistral-vibe-cli}

<!--@include: ../_partials/mcp-option-npx.md-->

```bash
vibe mcp add producer-pal --transport stdio --command npx --arg=-y --arg=producer-pal@latest
```

::: tip Partagé avec l'application Mistral Vibe

L'application de bureau [Mistral Vibe](./mistral-vibe) lit la même
configuration, donc ceci configure les deux.

:::

<!--@include: ../_partials/mcp-option-http.md-->

Ajoutez ceci à votre fichier de configuration Vibe (`~/.vibe/config.toml`). Pour
cette option, modifiez le fichier : `vibe mcp add` avec une URL attend un
serveur qui nécessite une connexion.

```toml
[[mcp_servers]]
name = "producer-pal"
transport = "streamable-http"
url = "http://localhost:3350/mcp"
```

### 2. Commencer à utiliser Producer Pal {#_2-start-using-producer-pal}

1. Lancez `vibe` dans un dossier vide (pour qu'il se concentre sur Producer Pal
   plutôt que sur du code)
2. Avec Live ouvert, commencez une conversation par « connecte-toi à Ableton »
3. Autorisez l'utilisation des outils Producer Pal quand on vous le demande

<!--@include: ../_partials/setup-by-ai-finish.md-->

<!--@include: ../_partials/check-it-works.md-->

## Dépannage {#troubleshooting}

Si cela ne fonctionne pas, consultez le
[guide de dépannage](/support/troubleshooting).
