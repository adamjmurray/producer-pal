---
description:
  Connectez l'application de bureau ChatGPT (ex-application Codex) à Ableton
  Live. Installez le plugin Producer Pal en mode Codex et lancez une
  conversation.
sourceHash: "6a7caea7519992fb"
---

# Application ChatGPT {#chatgpt-app}

L'application de bureau ChatGPT d'OpenAI est un moyen simple d'utiliser Producer
Pal avec un compte OpenAI.

<!--@include: ../_partials/plan-usage-note.md-->

::: warning Utilisez le mode Codex, pas ChatGPT

Producer Pal ne fonctionne que dans le mode **Codex** de l'application. Les
serveurs MCP sont configurés côté Codex, et les outils ne sont pas accessibles
depuis le mode ChatGPT. Changez de mode avec le menu déroulant en haut de la
barre latérale :

<img src="/img/chatgpt-app-codex-mode.png" alt="Passage au mode Codex" width="300"/>

:::

::: info Anciennement l'application Codex

En juillet 2026, OpenAI a fusionné l'application Codex avec l'application de
bureau ChatGPT, qui réunit désormais ChatGPT et Codex dans une seule
application. Si l'application Codex était installée, elle a été mise à jour vers
cette application en conservant vos projets et vos réglages.

L'ancienne application de bureau ChatGPT s'appelle désormais « ChatGPT Classic
». La configuration y est similaire, mais elle n'est plus officiellement prise
en charge : la nouvelle application est recommandée.

:::

## Configuration requise {#requirements}

<!--@include: ../_partials/live-requirement.md-->

- [Node.js 22+](https://nodejs.org/en/download) (requis par Codex ; Producer Pal
  lui-même n'a besoin que de la version 20+)
- [Application de bureau ChatGPT](https://chatgpt.com/download) (nécessite un
  compte OpenAI) : utilisez le bouton de téléchargement principal. La même page
  propose aussi **ChatGPT Classic**, qui est l'ancienne application, pas
  celle-ci.
- Un abonnement ChatGPT payant est recommandé

## Étapes d'installation {#installation-steps}

<!--@include: ../_partials/setup-by-ai.md-->

### 1. Installer le plugin Producer Pal {#_1-install-the-producer-pal-plugin}

Si vous avez déjà ajouté Producer Pal comme serveur MCP personnalisé, supprimez
d'abord cette entrée. Sinon, chaque outil apparaît deux fois, ce qui gaspille le
contexte de l'IA, et une ancienne entrée désactivée peut couper le serveur du
plugin.

1. Téléchargez
   <a href="/downloads/producer-pal-codex.zip" download>producer-pal-codex.zip</a>
   sans le décompresser.
2. En mode **Codex**, cliquez sur **Plugins** dans la barre latérale gauche et
   choisissez **Add** &rarr; **Upload plugin archive**. Passez par la barre
   latérale, et non par Settings &rarr; Plugins, qui n'a pas d'option d'envoi :

   <img src="/img/chatgpt-app-plugin-upload-menu.png" alt="Upload plugin archive dans le menu Add de Plugins" width="500"/>

3. Déposez le fichier ZIP, ou sélectionnez-le avec **Choose file**, puis cliquez
   sur **Add plugin**.
4. Sur la page du plugin Producer Pal, cliquez sur **Connect** en haut à droite.
   La connexion devrait se faire sans erreur :

   <img src="/img/chatgpt-app-plugin-connect.png" alt="La page du plugin Producer Pal avec le bouton Connect" width="650"/>

Le plugin exécute `npx -y producer-pal@latest` et se reconnecte quand Live
redémarre.

::: details Configuration manuelle si l'envoi d'archive n'est pas disponible

Dans l'application ChatGPT, allez dans Settings &rarr; Plugins et choisissez
**Add** &rarr; **Add MCP server**. Passez ici par Settings, et non par Plugins
&rarr; Add &rarr; Add custom MCP server dans la barre latérale, qui n'accepte
qu'une URL :

<img src="/img/chatgpt-app-mcp-server-settings.png" alt="Add MCP server dans le menu Add de Settings Plugins" width="650"/><br>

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

Avec Live ouvert, lancez la conversation de l'une de ces deux façons :

- Sur la page du plugin Producer Pal, cliquez sur **Connect to Ableton Live**.
  Un nouveau chat s'ouvre avec le message prêt à envoyer.
- Ou lancez un nouveau chat, cliquez sur **+** dans la zone de saisie et
  choisissez **Producer Pal** sous Plugins, puis dites « connecte-toi à Ableton
  » :

  <img src="/img/chatgpt-app-plugin-add-to-chat.png" alt="Ajout du plugin Producer Pal à un nouveau chat" width="650"/>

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
