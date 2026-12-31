---
description:
  Connectez l'application de bureau Mistral Vibe (anciennement Le Chat) à
  Ableton Live. Ajoutez Producer Pal à son fichier de configuration, puis
  discutez dans l'onglet Code.
sourceHash: "5a613dc091312213"
---

# Mistral Vibe {#mistral-vibe}

L'application de bureau de Mistral (anciennement Le Chat). Les serveurs MCP
personnalisés s'ajoutent en modifiant un fichier de configuration plutôt qu'en
remplissant un formulaire.

<!--@include: ../_partials/plan-usage-note.md-->

::: warning Onglet Code uniquement

Producer Pal fonctionne dans l'onglet **Code**, pas dans l'onglet **Work**.
L'onglet Work ne peut atteindre que des serveurs sur l'internet public, ce qui
nécessite un [tunnel web](./mistral-vibe-web) et n'est pas recommandé.

:::

## Configuration requise {#requirements}

<!--@include: ../_partials/live-requirement.md-->

- [Node.js 20+](https://nodejs.org/en/download)
- [Mistral Vibe](https://mistral.ai/products/vibe/) pour macOS ou Windows
  (nécessite un compte Mistral)

## Étapes d'installation {#installation-steps}

<!--@include: ../_partials/setup-by-ai.md-->

### 1. Ajouter Producer Pal {#_1-add-producer-pal}

Ouvrez `config.toml` dans le dossier `.vibe` de votre dossier personnel
(`~/.vibe/config.toml`) avec un éditeur de texte, en créant le fichier s'il
n'existe pas, et ajoutez Producer Pal :

<!--@include: ../_partials/mcp-option-npx.md-->

```toml
[[mcp_servers]]
name = "producer-pal"
transport = "stdio"
command = "npx"
args = ["-y", "producer-pal@latest"]
```

<!--@include: ../_partials/mcp-option-http.md-->

```toml
[[mcp_servers]]
name = "producer-pal"
transport = "streamable-http"
url = "http://localhost:3350/mcp"
```

Enregistrez le fichier et redémarrez Mistral Vibe.

::: tip Partagé avec Mistral Vibe CLI

[Mistral Vibe CLI](./mistral-vibe-cli) lit le même fichier et peut y ajouter
Producer Pal en une seule commande.

:::

### 2. Commencer à utiliser Producer Pal {#_2-start-using-producer-pal}

1. Ouvrez l'onglet **Code** et démarrez une nouvelle conversation
2. Avec Live ouvert, dites « connecte-toi à Ableton »
3. Autorisez l'utilisation des outils de Producer Pal quand on vous le demande

<!--@include: ../_partials/setup-by-ai-finish.md-->

<!--@include: ../_partials/check-it-works.md-->

## Dépannage {#troubleshooting}

Si cela ne fonctionne pas, consultez le
[guide de dépannage](/support/troubleshooting).
