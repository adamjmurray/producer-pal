---
description:
  Configurez Unsloth, Ollama ou Bionic / LM Studio pour une IA locale dans
  l'interface de chat intégrée de Producer Pal. Gratuit, privé et hors ligne
  avec Ableton Live.
outline: [2, 3]
sourceHash: "85bc1a4b5a38b1db"
---

# IA locale pour Ableton Live {#local-ai}

Faites tourner l'IA sur votre propre ordinateur et discutez dans la fenêtre de
chat intégrée de Producer Pal : gratuit, privé et hors ligne, mais moins
intelligent qu'une IA en ligne. Trois applications peuvent la faire tourner :
[Unsloth](#unsloth) (recommandé), [Ollama](#ollama) ou
[Bionic / LM Studio](#bionic-lm-studio).
[D'autres serveurs locaux](#other-local-servers) fonctionnent aussi.

<!--@include: ../_partials/local-ai-warning.md-->

## Ce qu'il vous faut {#what-you-need}

<!--@include: ../_partials/live-requirement.md-->

## 1. Installer le périphérique Max for Live {#_1-install-the-max-for-live-device}

<!--@include: ../_partials/device-steps.md-->

## 2. Configurer une application d'IA locale {#_2-set-up-a-local-ai-app}

Choisissez-en une.

### Unsloth (recommandé) {#unsloth}

Vous n'avez pas encore installé le périphérique ? Faites d'abord
l'[étape 1](#_1-install-the-max-for-live-device).

Vous préférez la fenêtre de chat d'Unsloth ? Consultez
[Unsloth comme application de bureau](./unsloth).

1. Téléchargez et installez [Unsloth Desktop](https://unsloth.ai/docs/desktop)
   (gratuit).
2. Téléchargez sous **Model hub** un modèle qui prend en charge les outils. Si
   votre ordinateur le supporte, Qwen 3.8 Flash Next, Qwen 4 et Inkling 2 Mini
   fonctionnent le mieux. Des versions plus petites de Qwen, Gemma ou Mistral
   fonctionnent aussi. Choisissez la taille qu'Unsloth suggère pour votre
   ordinateur.
3. Chargez le modèle : choisissez-le dans le sélecteur de modèle de la zone de
   chat d'Unsloth. (Ou activez **Model auto-switch** sous Settings &rarr; **API
   & Deploy**, pour que le modèle que vous choisissez dans Producer Pal se
   charge tout seul.)

<!--@include: ../_partials/unsloth-context.md-->

4. Créez une clé API, car Unsloth refuse les requêtes qui n'en ont pas. Cliquez
   sur votre avatar en bas à gauche, puis sur **Settings** &rarr; **API &
   Deploy**. Saisissez un **Token name** comme `Producer Pal` et cliquez sur
   **Create token** :

   <img src="/img/unsloth-api-tokens.png" alt="Création d'un jeton d'accès dans Unsloth" width="650"/>

   Choisissez **Inference only** : Producer Pal ne fait que discuter et lister
   les modèles. Copiez la clé tout de suite. Unsloth ne l'affiche qu'une seule
   fois :

   <img src="/img/unsloth-api-token.png" alt="Un nouveau jeton d'accès Inference only dans Unsloth, affiché une seule fois" width="650"/>

5. Réglages à utiliser à l'étape 4 :
   - Provider : **Unsloth (local)**
   - Unsloth API Key : la clé que vous avez copiée
   - URL : laissez `http://localhost:8888`
   - Model : choisissez le modèle que vous avez chargé (il est marqué « loaded
     »)

<img src="/img/producer-pal-chat-settings-connection-unsloth.png" alt="Réglages Unsloth" width="500"/>

### Ollama {#ollama}

Vous n'avez pas encore installé le périphérique ? Faites d'abord
l'[étape 1](#_1-install-the-max-for-live-device).

1. Téléchargez et installez [Ollama](https://ollama.com/download).
2. Téléchargez un modèle capable de contrôler d'autres applications (Ollama
   appelle cela « tools »), comme `qwen3.8`, `inkling-2-mini`, `gemma4`,
   `muse-glimmer` ou `mistral-small3.2`. Ouvrez Terminal (Mac) ou l'invite de
   commandes (Windows), tapez ceci et appuyez sur Entrée :

   ```
   ollama pull qwen3.8
   ```

   Remplacez le nom par un autre pour obtenir un modèle différent. Si votre
   ordinateur le supporte, une version plus grande d'un modèle est plus
   intelligente. Parcourez d'autres
   [modèles qui prennent en charge les outils](https://ollama.com/search?c=tools).

3. Ouvrez les réglages de l'application Ollama et réglez **Context length** sur
   **16k ou plus**. Les instructions de Producer Pal ne tiennent pas dans la
   valeur par défaut, et l'IA ne peut pas utiliser Producer Pal sans elles.
   (Vous utilisez Ollama sans l'application ? Définissez plutôt
   `OLLAMA_CONTEXT_LENGTH=16384`.)
4. Réglages à utiliser à l'étape 4 :
   - Provider : **Ollama (local)**
   - URL : laissez `http://localhost:11434` (pour faire tourner Ollama sur un
     autre ordinateur, consultez
     [le guide d'utilisation](/guide/chat-ui#local-ai-settings-ollama-bionic))
   - Model : choisissez celui que vous avez téléchargé, comme `qwen3.8`

<img src="/img/producer-pal-chat-settings-connection-ollama.png" alt="Réglages Ollama" width="500"/>

### Bionic / LM Studio {#bionic-lm-studio}

Vous n'avez pas encore installé le périphérique ? Faites d'abord
l'[étape 1](#_1-install-the-max-for-live-device).

Cette section concerne Bionic. L'ancienne application LM Studio fonctionne aussi
: ses menus diffèrent, mais les réglages sont les mêmes. Vous préférez la
fenêtre de chat de Bionic ? Consultez
[Bionic / LM Studio comme application de bureau](./bionic).

1. Installez [Bionic](https://lmstudio.ai/bionic) (gratuit, sans compte).
2. Téléchargez un modèle sous Settings &rarr; Explore, comme une version récente
   de Qwen, Inkling, Gemma, Mistral ou Nemotron. Il doit prendre en charge les
   outils : sous Settings &rarr; Library, une icône de marteau indique ceux qui
   le font :

   <img src="/img/bionic-tool-icon.png" alt="L'icône de marteau indique un modèle qui prend en charge les outils" width="400"/>

3. Allez dans Settings &rarr; Local Model API et activez **Local API server**
   (il doit alors indiquer « Running ») et **CORS** (permet à votre navigateur
   web de communiquer avec Bionic). Copiez au passage la **Base URL**
   (`http://localhost:1234/v1` par défaut) :

   ![Les réglages Local Model API de Bionic](/img/bionic-server-settings.png)

4. Activez **Just-in-time model loading**, ou chargez un modèle en discutant
   brièvement avec lui dans Bionic d'abord. Réglez sa **longueur de contexte sur
   16k (16000) ou plus**. Les modèles chargés sont listés sous Settings &rarr;
   Loaded Instances :

   ![Une instance de modèle chargée dans Bionic](/img/bionic-loaded-instances.png)

5. Réglages à utiliser à l'étape 4 :
   - Provider : **Bionic / LM Studio (local)**
   - URL : la Base URL que vous avez copiée
   - Model : choisissez un modèle qui prend en charge les outils, comme
     `qwen/qwen3.8-27b`, `thinkingmachines/inkling-2-mini`,
     `google/gemma-4-e4b`, `mistralai/devstral-small-2-2512` ou
     `zai-org/glm-4.7-flash`

### Autres serveurs locaux {#other-local-servers}

Toute autre application qui fait tourner des modèles avec une API compatible
OpenAI fonctionne aussi : utilisez le provider **Custom (OpenAI-compatible)**
avec l'URL et le nom de modèle de l'application. Consultez
[Autres services](./api-keys#custom-providers).

## 3. Activer Small Model Mode (recommandé) {#_3-turn-on-small-model-mode-recommended}

<!--@include: ../_partials/small-model-mode.md-->

## 4. Se connecter {#_4-connect}

<!--@include: ../_partials/chat-ui-connect.md-->

<!--@include: ../_partials/check-it-works.md-->

## Astuces {#tips}

<!--@include: ../_partials/local-model-tips.md-->

## Dépannage {#troubleshooting}

- **Du texte incompréhensible comme `<|tool_call_start|>...`, ou l'IA dit
  qu'elle ne peut pas se connecter à Ableton :** le modèle ne sait pas utiliser
  les outils. Choisissez-en un autre : dans Ollama, dans sa
  [liste d'outils](https://ollama.com/search?c=tools) ; dans Bionic, un modèle
  avec l'icône de marteau.
- **Le chat dit que le modèle n'est pas chargé (Bionic) :** chargez-le d'abord
  dans Bionic, ou activez **Just-in-time model loading** sous Settings &rarr;
  Local Model API.
- **Le chat dit que le modèle n'est pas chargé (Unsloth) :** chargez d'abord le
  modèle dans Unsloth, ou activez **Model auto-switch** sous Settings &rarr;
  **API & Deploy**.
- **Test Connection indique « Invalid API key » pour Unsloth :** créez une
  nouvelle clé sous **Settings** &rarr; **API & Deploy** dans Unsloth et
  collez-la à nouveau. Une clé que vous avez révoquée cesse de fonctionner.
- **Ollama dit que le modèle n'est pas installé, alors que vous l'avez
  téléchargé :** saisissez le nom complet, y compris la partie après les
  deux-points (comme `muse-glimmer:30b-mlx`). Tapez `ollama list` dans Terminal
  pour voir les noms exacts.
- **Le serveur de Bionic se comporte mal :** activez **Verbose logs** sous
  Settings &rarr; Local Model API, puis lisez **Server logs** sur la même page.
- **La première réponse est lente :** c'est normal. Les réponses suivantes dans
  le même chat sont généralement beaucoup plus rapides.

Pour tout le reste, consultez le [guide de dépannage](/support/troubleshooting).
