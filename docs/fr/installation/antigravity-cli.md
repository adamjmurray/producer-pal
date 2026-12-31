---
description:
  Connectez Antigravity CLI de Google à Ableton Live. Ajoutez Producer Pal comme
  serveur MCP en une commande, puis travaillez sur votre Set Live depuis le
  terminal.
sourceHash: "2aa85e9c572f58e2"
---

# Antigravity CLI {#antigravity-cli}

Utilisez Producer Pal avec l'assistant de code en ligne de commande de Google.

<!--@include: ../_partials/plan-usage-note.md-->

::: warning Idéal avec un abonnement

Antigravity CLI fonctionne mieux avec un
[abonnement Google AI Pro](https://one.google.com/about/google-ai-plans/). Sans
abonnement, vous atteindrez vite les limites d'utilisation de Google. Envisagez
[Claude Code](./claude-code) comme autre option en ligne de commande.

:::

Si vous êtes à l'aise avec la ligne de commande, c'est une option pour utiliser
Producer Pal. Envisagez aussi [Google Antigravity](./antigravity), l'application
d'agent de bureau de Google, ou Gemini avec
l'[interface de chat intégrée](./api-keys#gemini) de Producer Pal (mais
probablement via OpenRouter, comme l'indique cette page).

<!--@include: ../_partials/agent-skill-callout.md-->

## Prérequis {#requirements}

<!--@include: ../_partials/live-requirement.md-->

- [Node.js 20+](https://nodejs.org/en/download)
- [Antigravity CLI](https://antigravity.google/download#antigravity-cli)
  (nécessite un compte Google)

## Étapes d'installation {#installation-steps}

<!--@include: ../_partials/setup-by-ai.md-->

### 1. Configurer Antigravity CLI {#_1-configure-antigravity-cli}

<!--@include: ../_partials/mcp-option-npx.md-->

```bash
agy mcp add producer-pal npx -y producer-pal@latest
```

::: tip Vous écrivez des scripts ou développez avec Producer Pal ?

<!--@include: ../_partials/scripting-tip-intro.md-->

```bash
agy mcp add producer-pal npx -y producer-pal@latest --format json --notation midi-json
```

<!--@include: ../_partials/scripting-tip.md-->

:::

::: tip Vous n'avez besoin que de certains outils ?

Réduisez l'ensemble d'outils et chaque conversation devient plus légère :

```bash
agy mcp add producer-pal npx -y producer-pal@latest --tools core,clip,track
```

<!--@include: ../_partials/toolset-tip.md-->

:::

<!--@include: ../_partials/mcp-option-http.md-->

```bash
agy mcp add producer-pal http://localhost:3350/mcp
```

Cela enregistre Producer Pal dans `~/.gemini/config/mcp_config.json`.
L'application [Google Antigravity](./antigravity) lit le même fichier, donc cela
configure les deux.

::: details Vous utilisez encore Gemini CLI, désormais obsolète ?

Ajoutez Producer Pal à la main dans `~/.gemini/settings.json` :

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

Pour l'option HTTP, remplacez `command` et `args` par
`"httpUrl": "http://localhost:3350/mcp"`.

:::

### 2. Lancer Antigravity CLI {#_2-start-antigravity-cli}

Lancez `agy` dans un dossier vide (pour qu'il se concentre sur Producer Pal
plutôt que sur du code)

### 3. Vérifier les outils {#_3-verify-tools}

Lancez `/mcp` dans Antigravity CLI pour confirmer que le serveur Producer Pal
est connecté.

### 4. Commencer à utiliser Producer Pal {#_4-start-using-producer-pal}

Avec Live ouvert, commencez une conversation par « connecte-toi à Ableton ».
Autorisez les outils Producer Pal quand Antigravity essaie de les utiliser.

<!--@include: ../_partials/setup-by-ai-finish.md-->

<!--@include: ../_partials/check-it-works.md-->

<!--@include: ../_partials/antigravity-read-all.md-->

## Dépannage {#troubleshooting}

Si cela ne fonctionne pas, consultez le
[guide de dépannage](/support/troubleshooting).
