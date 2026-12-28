---
description:
  "Contrôlez Ableton Live hors ligne depuis le chat d'Unsloth : téléchargez un
  modèle local, ajoutez Producer Pal comme serveur MCP et adaptez-le aux petits
  modèles."
sourceHash: "c435b736dca8d4ee"
---

# Unsloth {#unsloth}

Utilisez Producer Pal entièrement hors ligne avec Unsloth, une application
gratuite qui télécharge et exécute des modèles d'IA sur votre propre ordinateur
et possède sa propre fenêtre de chat. Vous préférez la fenêtre de chat de
Producer Pal ? Consultez
[Unsloth dans l'interface de chat intégrée](./local-ai#unsloth).

<!--@include: ../_partials/local-app-warning.md-->

## Prérequis {#requirements}

<!--@include: ../_partials/live-requirement.md-->

- [Unsloth Desktop](https://unsloth.ai/docs/desktop)
- [Node.js 20+](https://nodejs.org/en/download)

Unsloth est gratuit, tout comme l'exécution de modèles sur votre ordinateur.

## Étapes d'installation {#installation-steps}

<!--@include: ../_partials/setup-by-ai.md-->

### 1. Installer un modèle compatible {#_1-install-a-compatible-model}

Dans Unsloth, sous **Model hub**, téléchargez un modèle qui prend en charge les
outils. Si votre ordinateur le permet, Qwen 3.8 Flash Next, Qwen 4 et Inkling 2
Mini donnent les meilleurs résultats. Les versions plus petites de Qwen, Gemma
ou Mistral fonctionnent aussi. Choisissez la taille qu'Unsloth suggère pour
votre ordinateur.

### 2. Ajouter Producer Pal à Unsloth {#_2-add-producer-pal-to-unsloth}

Dans la zone de chat, cliquez sur **+** &rarr; **More** &rarr; **MCP**. Un
bouton **MCP** apparaît dans la zone de chat :

<img src="/img/unsloth-enable-mcp-servers.png" alt="Activation de MCP dans la zone de chat d'Unsloth" width="450"/>

Cliquez sur **MCP** &rarr; **Manage MCP servers**, puis sur **Add server** :

<img src="/img/unsloth-manage-mcp-servers.png" alt="Manage MCP servers dans Unsloth" width="550"/>

Renseignez :

- **Display name :** `Producer Pal`
- **Executable :** `npx`
- **Arguments :** utilisez **Add argument** pour ajouter `-y` et
  `producer-pal@latest` comme deux arguments distincts

<img src="/img/unsloth-add-mcp-server.png" alt="Ajout de Producer Pal comme serveur MCP dans Unsloth" width="450"/>

Ainsi, Unsloth peut démarrer avant Live, et il vous signale quand Live ou le
périphérique n'est pas lancé.

Cliquez sur **Test connection**, puis sur **Add server**. Producer Pal apparaît
dans la liste, activé :

<img src="/img/unsloth-mcp-server-list.png" alt="Producer Pal dans la liste des serveurs MCP d'Unsloth" width="450"/>

Fermez la liste, cliquez à nouveau sur **MCP** et cochez **Producer Pal** :

<img src="/img/unsloth-enable-producer-pal-mcp.png" alt="Producer Pal coché dans le menu MCP d'Unsloth" width="550"/>

::: warning Important : laissez passer les Skills

Unsloth ne montre à l'IA que les 16 000 premiers caractères d'un résultat
d'outil. La connexion charge les Skills de Producer Pal, qui sont plus longues,
si bien que l'IA en manque la plus grande partie. Ouvrez **Settings** &rarr;
**Chat** dans Unsloth et réglez **Tool output length** sur **128,000** :

<img src="/img/unsloth-tool-output-length.png" alt="Tool output length réglé sur 128,000 dans les réglages de chat d'Unsloth" width="650"/>

:::

::: tip Vous avez activé Remote access ou LAN access ?

Unsloth ne lancera alors pas `npx`. Lancez d'abord Live avec le périphérique, et
ajoutez plutôt `http://localhost:3350/mcp` comme URL du serveur.

:::

### 3. Commencer à utiliser Producer Pal {#_3-start-using-producer-pal}

Chargez votre modèle dans le sélecteur de modèle de la zone de chat.

<!--@include: ../_partials/unsloth-context.md-->

Avec Live ouvert, lancez une conversation et dites « connecte-toi à Ableton ».

Unsloth demande votre accord avant chaque appel d'outil. Cliquez sur **Always
allow** pour qu'il ne le demande plus pour cet outil :

<img src="/img/unsloth-mcp-permissions.png" alt="Unsloth demandant d'autoriser un appel d'outil de Producer Pal" width="550"/>

Pour qu'il ne demande plus rien du tout, cliquez sur le bouton d'approbation
dans la zone de chat (un bouclier, ou **Ask for approval** dans une fenêtre plus
large) et choisissez **Run Automatically**. Ce réglage s'applique à tous les
outils : ne le faites que si aucun de vos autres outils ne peut causer de dégâts
sans demander d'abord.

<!--@include: ../_partials/setup-by-ai-finish.md-->

<img src="/img/unsloth-connected.png" alt="Unsloth connecté à Producer Pal" width="650"/>

### 4. L'adapter à votre modèle (recommandé) {#_4-tune-it-for-your-model-recommended}

**Ne le faites qu'après l'étape 3,** une fois le périphérique dans votre Set
Live. Le mode petit modèle masque l'outil qui configure Producer Pal.

Les petits modèles s'en sortent bien mieux avec une courte liste d'outils et des
outils plus simples, et ces réglages laissent plus de place dans une petite
fenêtre de contexte. Passez cette étape si votre ordinateur peut faire tourner
un grand modèle comme Qwen 3.8 Flash Next, Qwen 4 ou Inkling 2 Mini : ceux-ci
fonctionnent mieux sans.

Modifiez Producer Pal sous **MCP** &rarr; **Manage MCP servers** et ajoutez ces
arguments, un par champ (une option et sa valeur sont deux arguments distincts)
:

<!--@include: ../_partials/small-model-flags.md-->

<!--@include: ../_partials/toolset-tip.md-->

<!--@include: ../_partials/small-model-device-wide.md-->

<!--@include: ../_partials/check-it-works.md-->

## Conseils pour les modèles locaux {#local-model-tips}

<!--@include: ../_partials/local-model-tips.md-->

## Dépannage {#troubleshooting}

- **Le modèle répond mais n'utilise jamais Producer Pal :** vérifiez que
  **Producer Pal** est coché sous **MCP** dans la zone de chat, que son
  interrupteur est activé sous **Manage MCP servers**, et que le modèle prend en
  charge les outils.

Si cela ne fonctionne pas, consultez le
[guide de dépannage](/support/troubleshooting).
