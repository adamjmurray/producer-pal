---
description:
  Connectez Claude Code à Ableton Live. Ajoutez Producer Pal avec une seule
  commande claude mcp add, vérifiez que ses outils sont chargés et faites de la
  musique.
sourceHash: "c79939a4ef7a6769"
---

# Claude Code {#claude-code}

Utilisez Producer Pal avec l'assistant de programmation en ligne de commande
d'Anthropic.

<!--@include: ../_partials/plan-usage-note.md-->

<!--@include: ../_partials/agent-skill-callout.md-->

## Prérequis {#requirements}

<!--@include: ../_partials/live-requirement.md-->

- [Node.js 20+](https://nodejs.org/en/download)
- [Claude Code](https://www.anthropic.com/claude-code) (nécessite un compte
  Anthropic ; un abonnement payant est recommandé)

## Étapes d'installation {#installation-steps}

<!--@include: ../_partials/setup-by-ai.md-->

### 1. Configurer Claude Code {#_1-configure-claude-code}

<!--@include: ../_partials/mcp-option-npx.md-->

```bash
claude mcp add producer-pal -- npx -y producer-pal@latest
```

::: tip Vous écrivez des scripts ou développez avec Producer Pal ?

<!--@include: ../_partials/scripting-tip-intro.md-->

```bash
claude mcp add producer-pal -- npx -y producer-pal@latest --format json --notation midi-json
```

Le `--` les sépare des options propres à `claude mcp add`.

<!--@include: ../_partials/scripting-tip.md-->

:::

::: tip Vous n'avez besoin que de certains outils ?

Réduisez l'ensemble d'outils et chaque conversation devient plus légère :

```bash
claude mcp add producer-pal -- npx -y producer-pal@latest --tools core,clip,track
```

<!--@include: ../_partials/toolset-tip.md-->

:::

<!--@include: ../_partials/mcp-option-http.md-->

```bash
claude mcp add --transport http producer-pal http://localhost:3350/mcp
```

### 2. Lancer Claude Code {#_2-start-claude-code}

Lancez `claude` dans un dossier vide (pour qu'il se concentre sur Producer Pal
plutôt que sur du code)

### 3. Vérifier les outils {#_3-verify-tools}

Lancez `/mcp` dans Claude Code pour confirmer que les outils de Producer Pal
sont disponibles :

![Outils de Producer Pal listés dans Claude Code](/img/claude-code-tool-list.png)

![Outils de Producer Pal listés dans Claude Code (suite)](/img/claude-code-tool-list2.png)

### 4. Commencer à utiliser Producer Pal {#_4-start-using-producer-pal}

Avec Live ouvert, commencez une conversation par « connecte-toi à Ableton ».
Autorisez les outils de Producer Pal quand Claude essaie de les utiliser :

![Demande d'autorisation d'outil dans Claude Code](/img/claude-code-permissions.png)

<!--@include: ../_partials/setup-by-ai-finish.md-->

![Claude Code connecté avec succès à Producer Pal](/img/claude-code-success.png)

<!--@include: ../_partials/check-it-works.md-->

## Dépannage {#troubleshooting}

Si cela ne fonctionne pas, consultez le
[guide de dépannage](/support/troubleshooting).
