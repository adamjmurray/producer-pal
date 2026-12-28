---
description:
  Connectez Google Antigravity, l'application d'agent de bureau pour les modèles
  Gemini, à Ableton Live en ajoutant Producer Pal à son fichier de config MCP.
sourceHash: "0ffd95af373c19cf"
---

# Google Antigravity {#google-antigravity}

L'application d'agent de Google pour les modèles Gemini. La configuration
demande une étape de plus que pour les autres applications de bureau, car les
serveurs MCP personnalisés s'ajoutent en modifiant un fichier de config au lieu
de remplir un formulaire.

<!--@include: ../_partials/plan-usage-note.md-->

## Prérequis {#requirements}

<!--@include: ../_partials/live-requirement.md-->

- [Node.js 20+](https://nodejs.org/en/download)
- [Google Antigravity](https://antigravity.google/) (nécessite un compte Google)

Producer Pal n'a pas besoin de la version IDE : l'application standard suffit.
L'IDE fonctionne de la même façon si vous préférez l'utiliser (il y a un bouton
« Install IDE » en haut à droite de l'application).

## Étapes d'installation {#installation-steps}

<!--@include: ../_partials/setup-by-ai.md-->

### 1. Ouvrir la config MCP {#_1-open-the-mcp-config}

Allez dans Settings &rarr; Customizations et trouvez **Installed MCP Servers**.
La liste Skills au-dessus est longue, alors repliez **Skills** ou faites défiler
plus bas. Cliquez sur **Open MCP Config** :

<img src="/img/antigravity-mcp-server-setup.png" alt="Les réglages Customizations d'Antigravity avec le bouton Open MCP Config" width="650"/>

Cela ouvre `~/.gemini/config/mcp_config.json` dans un éditeur. Antigravity n'a
pas de formulaire intégré pour les serveurs MCP personnalisés, vous les ajoutez
donc dans ce fichier.

::: tip Vous avez installé Antigravity CLI ?

[Antigravity CLI](./antigravity-cli) lit le même fichier et peut l'écrire pour
vous. Évitez la modification manuelle et lancez :

```bash
agy mcp add producer-pal npx -y producer-pal@latest
```

Cliquez ensuite sur **Refresh** dans Customizations (voir l'étape 2).

:::

### 2. Ajouter Producer Pal {#_2-add-producer-pal}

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

::: tip Besoin seulement de certains outils ?

Réduisez le jeu d'outils et chaque conversation devient plus légère :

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

Enregistrez le fichier, puis cliquez sur **Refresh** dans Customizations.
Producer Pal devrait apparaître sous Installed MCP Servers avec ses outils
activés :

<img src="/img/antigravity-mcp-server-success.png" alt="Producer Pal listé comme serveur MCP installé dans Antigravity" width="650"/>

### 3. Commencer à utiliser Producer Pal {#_3-start-using-producer-pal}

Avec Live ouvert, commencez une conversation par « connecte-toi à Ableton ».
Autorisez les outils Producer Pal quand Antigravity le demande :

<img src="/img/antigravity-permissions.png" alt="Antigravity demandant l'autorisation d'utiliser un outil Producer Pal" width="650"/>

<!--@include: ../_partials/setup-by-ai-finish.md-->

<img src="/img/antigravity-success.png" alt="Antigravity connecté avec succès à Producer Pal" width="650"/>

<!--@include: ../_partials/check-it-works.md-->

<!--@include: ../_partials/antigravity-read-all.md-->

## Dépannage {#troubleshooting}

Si cela ne fonctionne pas, consultez le
[guide de dépannage](/support/troubleshooting).
