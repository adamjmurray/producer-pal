---
description:
  Connectez l'application de bureau ChatGPT (ex-application Codex) à Ableton
  Live. Installez le plugin Producer Pal en mode Codex et lancez une
  conversation.
sourceHash: "d20c081b69ca7c9f"
---

# Application ChatGPT {#chatgpt-app}

L'application de bureau ChatGPT d'OpenAI est un moyen simple d'utiliser Producer
Pal avec un compte OpenAI.

<!--@include: ../_partials/plan-usage-note.md-->

::: warning Utilisez le mode Codex, pas ChatGPT

Producer Pal ne fonctionne que dans le mode **Codex** de l'application. Les
serveurs MCP sont configurés côté Codex, et les outils ne sont pas accessibles
depuis ChatGPT (Chat ou Work). Changez de mode avec le menu déroulant en haut de
la barre latérale :

<img src="/img/chatgpt-app-codex-mode.png" alt="Passage au mode Codex" width="300"/>

:::

::: info Anciennement l'application Codex

En juillet 2026, OpenAI a fusionné l'application Codex avec l'application de
bureau ChatGPT, qui réunit désormais ChatGPT (Chat et Work) et Codex dans une
seule application. Si l'application Codex était installée, elle a été mise à
jour vers cette application en conservant vos projets et vos réglages.

L'ancienne application de bureau ChatGPT s'appelle désormais « ChatGPT Classic
». La configuration y est similaire, mais elle n'est plus officiellement prise
en charge : la nouvelle application est recommandée.

:::

## Configuration requise {#requirements}

<!--@include: ../_partials/live-requirement.md-->

- [Node.js 22+](https://nodejs.org/en/download) (requis par Codex ; Producer Pal
  lui-même n'a besoin que de la version 20+)
- [Application de bureau ChatGPT](https://chatgpt.com/download) (nécessite un
  compte OpenAI). Utilisez le bouton de téléchargement principal. La même page
  propose aussi **ChatGPT Classic**, qui est l'ancienne application, pas
  celle-ci.
- Un abonnement ChatGPT payant est recommandé

## Étapes d'installation {#installation-steps}

<!--@include: ../_partials/setup-by-ai.md-->

### 1. Installer le plugin Producer Pal {#_1-install-the-producer-pal-plugin}

1. Téléchargez
   <a href="/downloads/producer-pal-codex.zip" download>producer-pal-codex.zip</a>
   sans le décompresser.
2. En mode **Codex**, ouvrez **Plugins** et choisissez **Upload plugin
   archive**.
3. Sélectionnez le fichier ZIP et confirmez l'installation.

Le plugin exécute `npx -y producer-pal@latest` et se reconnecte quand Live
redémarre. Si vous avez déjà ajouté Producer Pal comme serveur MCP personnalisé,
supprimez cette entrée avant d'utiliser le plugin. Une entrée désactivée portant
le même nom de serveur remplace le serveur du plugin.

::: details Configuration manuelle si l'envoi d'archive n'est pas disponible

Dans l'application ChatGPT, allez dans Settings &rarr; Plugins &rarr; MCPs et
cliquez sur « + Add server » :

<img src="/img/chatgpt-app-mcp-server-settings.png" alt="Page de réglages des serveurs MCP de l'application ChatGPT" width="650"/><br>

<!--@include: ../_partials/mcp-option-npx.md-->

Réglez **Type** sur **STDIO** et renseignez :

- **Name :** `Producer Pal`
- **Command to launch :** `npx`
- **Arguments :** `-y` et `producer-pal@latest` en entrées séparées (cliquez sur
  « + Add argument » pour chacune)

<img src="/img/chatgpt-app-add-mcp-stdio.png" alt="Configuration MCP STDIO pour Producer Pal" width="650"/><br>

<!--@include: ../_partials/mcp-option-http.md-->

Réglez **Type** sur **Streamable HTTP** et renseignez :

- **Name :** `Producer Pal`
- **URL :** `http://localhost:3350/mcp`

<img src="/img/chatgpt-app-add-mcp-http.png" alt="Configuration MCP Streamable HTTP pour Producer Pal" width="650"/>

Enregistrez le serveur, puis sélectionnez **Restart** pour que ChatGPT le prenne
en compte.

**Partagé avec Codex CLI**

L'application de bureau, [Codex CLI](./codex-cli) et l'extension Codex pour IDE
partagent la même configuration MCP (`~/.codex/config.toml`) : ajouter Producer
Pal à un endroit le rend donc disponible dans les autres.

:::

### 2. Lancer une conversation {#_2-start-a-conversation}

Vérifiez que le menu déroulant en haut de la barre latérale indique **Codex**.

Codex travaille dans un projet, choisi avec **Choose project** au-dessus de la
zone de saisie. Un dossier vide est recommandé pour les sessions Producer Pal
(affiché comme **Producer Pal** sur la capture d'écran). N'hésitez pas à y
placer des documents de référence, comme des instructions de workflow courantes
ou des détails sur votre style musical et vos techniques de production préférés.

Avec Live ouvert, lancez une conversation avec « connecte-toi à Ableton » :

<img src="/img/chatgpt-app-conversation-start.png" alt="Lancement d'une conversation dans l'application ChatGPT" width="600"/>

<!--@include: ../_partials/setup-by-ai-finish.md-->

### 3. Vérifier la connexion {#_3-verify-connection}

Vous devriez voir une connexion réussie à Ableton Live :

<img src="/img/chatgpt-app-connected.png" alt="Application ChatGPT connectée avec succès à Producer Pal" width="600"/>

Vous pouvez aussi taper `/mcp` dans la zone de saisie pour voir les serveurs MCP
connectés.

<!--@include: ../_partials/check-it-works.md-->

## Dépannage {#troubleshooting}

Si cela ne fonctionne pas, consultez le
[guide de dépannage](/support/troubleshooting).
