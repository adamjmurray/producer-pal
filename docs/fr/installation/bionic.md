---
description:
  Contrôlez Ableton Live hors ligne depuis le chat de Bionic / LM Studio.
  Choisissez un modèle local qui gère les outils, ajoutez Producer Pal,
  réglez-le.
sourceHash: "00ff0f88622c090d"
---

# Bionic / LM Studio {#bionic-lm-studio}

Utilisez Producer Pal entièrement hors ligne avec Bionic / LM Studio, une
application gratuite qui télécharge et exécute des modèles d'IA sur votre propre
ordinateur et possède sa propre fenêtre de chat. Vous préférez la fenêtre de
chat de Producer Pal ? Consultez
[Bionic / LM Studio dans l'interface de chat intégrée](./local-ai#bionic-lm-studio).

<!--@include: ../_partials/local-app-warning.md-->

Ce guide porte sur Bionic. L'ancienne application LM Studio fonctionne aussi :
suivez la procédure de configuration MCP propre à LM Studio et utilisez les
mêmes réglages.

## Prérequis {#requirements}

<!--@include: ../_partials/live-requirement.md-->

- [Bionic](https://lmstudio.ai/bionic)
- [Node.js 20+](https://nodejs.org/en/download)

Bionic est gratuit, tout comme l'exécution de modèles sur votre ordinateur. Vous
n'avez pas besoin de compte LM Studio.

## Étapes d'installation {#installation-steps}

<!--@include: ../_partials/setup-by-ai.md-->

### 1. Installer un modèle compatible {#_1-install-a-compatible-model}

Téléchargez un modèle dans Bionic sous Settings &rarr; Explore, par exemple une
version récente de Qwen, Inkling, Gemma, Mistral ou Nemotron. Si votre
ordinateur le permet, utilisez les plus grandes variantes d'un modèle.

Il doit gérer les outils. Vos modèles téléchargés sont listés sous Settings
&rarr; Library, où une icône de marteau signale ceux qui les gèrent :

<img src="/img/bionic-tool-icon.png" alt="L'icône de marteau signale un modèle qui gère les outils" width="400"/>

### 2. Ajouter Producer Pal à Bionic {#_2-add-producer-pal-to-bionic}

Allez dans Settings &rarr; Connected Apps et cliquez sur « + Add custom MCP »
sous **Manual MCP server setup** :

<img src="/img/bionic-connected-apps.png" alt="Les réglages Connected Apps de Bionic" width="650"/>

Renseignez :

- **Name :** `Producer Pal`
- **Connection :** **On this computer**
- **Command :** `npx`
- Activez **Show advanced options**, puis utilisez **+ Add argument** pour
  ajouter `-y` et `producer-pal@latest` comme deux arguments séparés

<img src="/img/bionic-mcp-server-setup.png" alt="Ajout de Producer Pal comme serveur MCP personnalisé dans Bionic" width="650"/>

Ainsi, Bionic peut démarrer avant Live, et il vous indique quand Live ou le
périphérique ne tourne pas.

Cliquez sur **Add MCP**. Producer Pal devrait apparaître comme connecté, avec
ses outils prêts :

<img src="/img/bionic-mcp-server-connected.png" alt="Producer Pal connecté dans Bionic" width="650"/>

::: warning Redémarrez Bionic après avoir modifié les réglages MCP

L'ajout d'un serveur ou la modification de ses arguments peut ne prendre effet
qu'après le redémarrage de l'application.

:::

### 3. Commencer à utiliser Producer Pal {#_3-start-using-producer-pal}

Bionic travaille dans un projet lié à un dossier local : créez-en donc un avec
**New Project** avant de lancer une conversation. Un dossier vide est recommandé
pour les sessions Producer Pal. N'hésitez pas à y placer des documents de
référence, comme des instructions sur vos méthodes de travail habituelles ou des
détails sur votre style musical et vos techniques de production préférés.

Avec Live ouvert, lancez une conversation et dites « connecte-toi à Ableton ».

<!--@include: ../_partials/setup-by-ai-finish.md-->

<img src="/img/bionic-success.png" alt="Bionic connecté avec succès à Producer Pal" width="700"/>

### 4. L'adapter à votre modèle (recommandé) {#_4-tune-it-for-your-model-recommended}

**Ne le faites qu'après l'étape 3,** une fois le périphérique dans votre Set
Live. Le mode petit modèle masque l'outil qui configure Producer Pal.

Bionic n'a pas de sélecteur d'outils : les arguments du serveur MCP sont donc le
seul endroit où réduire ce que propose Producer Pal, et les petits modèles s'en
sortent bien mieux avec une courte liste d'outils. Ces mêmes arguments activent
aussi les réglages qui rendent Producer Pal plus facile à piloter pour un modèle
local :

<!--@include: ../_partials/small-model-flags.md-->

Modifiez le serveur sous Settings &rarr; Connected Apps et ajoutez-les comme
arguments, un champ chacun (une option et sa valeur sont deux arguments séparés)
:

<img src="/img/bionic-mcp-server-settings.png" alt="Producer Pal configuré pour un petit modèle local dans Bionic" width="650"/>

<!--@include: ../_partials/toolset-tip.md-->

<!--@include: ../_partials/small-model-device-wide.md-->

<!--@include: ../_partials/check-it-works.md-->

## Conseils pour les modèles locaux {#local-model-tips}

<!--@include: ../_partials/local-model-tips.md-->

### Conseils avancés {#advanced-tips}

- Évitez `npx` en réglant **Connection** sur **Web address** avec l'URL
  `http://localhost:3350/mcp`. Live et le périphérique doivent alors tourner
  avant que Bionic se connecte (installez le périphérique vous-même), et il ne
  se reconnectera pas tout seul.
- Rajoutez des outils à `--tools` quand des fonctions vous manquent. Chaque
  outil ajouté prend de la place dans chaque conversation.
- Les messages suivants sont souvent plus rapides que le premier : le modèle
  réutilise le travail des échanges précédents.
- Faites tourner Ableton Live sur un autre ordinateur de votre réseau local
  (activez **Remote Control** dans l'onglet Setup du périphérique).
- Avec un modèle GGUF, essayez le réglage expérimental Flash Attention et réglez
  la quantification des caches K/V sur Q8 ou Q4.
- Pour aller plus loin,
  [personnalisez les Skills de Producer Pal](/guide/customizing-skills) pour
  votre modèle. Si vous trouvez une configuration qui fonctionne bien,
  partagez-la dans
  [GitHub Discussions](https://github.com/adamjmurray/producer-pal/discussions).

## Dépannage {#troubleshooting}

Si cela ne fonctionne pas, consultez le
[guide de dépannage](/support/troubleshooting).
