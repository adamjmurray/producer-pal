---
description:
  Contrôlez Ableton Live depuis le terminal avec un agent de code IA. Comparez
  Claude Code, Codex CLI, Antigravity CLI et Mistral Vibe CLI.
sourceHash: "9f5deed759baef27"
---

# Agents de code en ligne de commande {#cli-coding-agents}

Pour les utilisateurs à l'aise avec le terminal. Chaque guide ci-dessous
configure la CLI comme client MCP, généralement via `npx producer-pal`.

Claude Code, Codex CLI et Antigravity CLI peuvent utiliser à la place
l'[Agent Skill](/guide/skills) portable : elle pilote la
[REST API](/guide/rest-api), donc aucune configuration MCP n'est nécessaire.

| CLI                                    | Fournisseur | Coût                  | Remarques       |
| -------------------------------------- | ----------- | --------------------- | --------------- |
| [Claude Code](./claude-code)           | Anthropic   | Abonnement            | Modèles Claude  |
| [Codex CLI](./codex-cli)               | OpenAI      | Abonnement            | Modèles GPT     |
| [Antigravity CLI](./antigravity-cli)   | Google      | Abonnement conseillé  | Modèles Gemini  |
| [Mistral Vibe CLI](./mistral-vibe-cli) | Mistral     | Abonnement ou clé API | Modèles Mistral |

## Démarrage rapide {#quick-start}

Chaque CLI exécute en coulisses la même commande `npx producer-pal`, mais chaque
outil a son propre format de configuration MCP : une commande `mcp add`, un
fichier TOML ou un fichier JSON, selon l'outil. Consultez les guides individuels
ci-dessus pour les étapes exactes et la configuration de votre CLI, et la
[référence de `npx producer-pal`](/guide/npx-cli) pour chaque option et variable
d'environnement qu'elle accepte.

## Ou passez-vous de MCP {#or-skip-mcp}

L'[Agent Skill](/guide/skills) est un dossier unique que vous décompressez dans
`~/.claude/skills/`, `~/.codex/skills/` ou `~/.gemini/skills/` : aucun format de
configuration propre à chaque CLI à apprendre. L'agent lance un petit script
Node qui appelle la [REST API](/guide/rest-api), ce qui lui permet de choisir sa
propre [notation](/features/midi-notation) et ses propres outils à chaque
requête, tandis que vos autres clients gardent les leurs.
