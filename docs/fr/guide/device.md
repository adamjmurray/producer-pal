---
description:
  "Ce que fait chaque commande du périphérique Max for Live Producer Pal dans
  Ableton Live : onglet Main, contexte du projet, serveur et notation."
sourceHash: "3c4914b257651d3e"
---

# Périphérique Max for Live {#max-for-live-device}

Le périphérique Producer Pal est un effet MIDI Max for Live qui connecte Ableton
Live à l'IA en lui donnant une interface vers la Live API.

## Onglet Main {#main-tab}

<img src="/img/device-main-tab.png" alt="Onglet Main" width="500"/>

- **Version** - Numéro de la version actuelle
- **Indicateur d'état** - Affiche « Producer Pal Running » (vert), « Producer
  Pal Stopped » (noir) ou « Producer Pal Error » (rouge) si un problème est
  survenu au démarrage.
- **Docs** - Lien vers ce site de documentation
- **Open Chat UI** - Ouvre l'interface de chat intégrée dans votre navigateur
  web par défaut. Activez **Remote Control** (onglet Setup) pour y accéder aussi
  depuis d'autres ordinateurs de votre réseau, par exemple pour un
  [accès depuis un téléphone](/installation/remote-access#chat-from-a-phone-or-another-computer).
- **Finish installation…** - Affiché lorsque la copie du périphérique dans la
  Bibliothèque utilisateur, le Remote Script ou un périphérique compagnon est
  absent ou obsolète. Ouvre l'onglet [Installation](/guide/chat-ui#installation)
  de l'interface de chat. Masqué lorsque **Update available** est affiché.
- **Update available** - Une version plus récente existe. Le **×** la masque
  pour cette version (comme le **×** à côté de **(update)** dans l'interface de
  chat).

Si vous voyez « Producer Pal Error », cliquez sur le menu à trois points en haut
à droite du périphérique, choisissez « Open Max Window », faites défiler si
nécessaire et cherchez un message d'erreur.

![Exemple d'erreur au démarrage](/img/producer-pal-startup-error.png)

## Onglet Context {#context-tab}

<img src="/img/device-context-tab.png" alt="Onglet Context" width="500"/>

L'onglet Context contient le **contexte du projet** : des notes sur ce Set Live
(son genre, sa structure, l'organisation des pistes et les règles que l'IA doit
suivre) incluses dans chaque conversation. Il est enregistré dans le
périphérique Producer Pal de ce projet, il accompagne donc le Set Live, et
recopié dans un fichier du dossier de votre projet Live, il survit donc à la
suppression ou à la mise à jour du périphérique. L'IA peut aussi lire et
modifier ces notes.

- **Zone de texte du contexte** - Vos notes et préférences propres au projet
- **Open Editor** - Ouvre l'éditeur de contexte dans une vue plus grande de
  votre navigateur web

Exemples de notes :

- « Utilise toujours des plages de vélocité sur les percussions, sauf la grosse
  caisse »
- « Utilise de temps en temps des rythmes en triolets »
- « Utilise des harmonies marquées avec un accord par mesure »

Pour empêcher l'IA de lire le contexte du projet, videz la zone de texte. Pour
l'empêcher d'y écrire, désactivez l'outil Context. Dans
l'[interface de chat](/guide/chat-ui) intégrée, c'est la case **Context** dans
les réglages Tools ; les autres clients MCP ont leur propre façon de désactiver
un outil.

::: tip Le contexte du projet est l'une de plusieurs couches

Le contexte du projet est lié à ce Set Live. Le **contexte global** (des notes
valables pour tous vos projets) et la **mémoire** (des faits que l'IA retient
sur vous au fil du travail) sont stockés sur votre ordinateur. Les trois se
modifient dans l'éditeur de contexte, celui qu'ouvre le bouton **Open Editor**.
Voir [Contexte et mémoire](/guide/context).

:::

## Onglet Setup {#setup-tab}

<img src="/img/device-setup-tab.png" alt="Onglet Setup" width="500"/>

### Server {#server}

- **Voyant d'état** - Vert tant que le serveur tourne
- **Start/Stop** - Contrôle le serveur qui connecte l'IA à Live
- **Port** - Port réseau des connexions (par défaut : 3350, à changer seulement
  si une autre application utilise ce port). Si vous le changez, indiquez aussi
  le nouveau port à vos clients : utilisez directement la nouvelle URL partout
  où la documentation indique `http://localhost:3350`, et pour le pont
  `npx producer-pal`, définissez la variable d'environnement `MCP_SERVER_ORIGIN`
  (par ex. `MCP_SERVER_ORIGIN=http://127.0.0.1:3400`), qui vaut par défaut
  `http://127.0.0.1:3350`.
- **Sample Audio** - Désactivé par défaut. Permet aux applications d'IA
  connectées à Producer Pal de demander le fichier source d'un clip audio. Peu
  d'applications et de modèles peuvent encore l'écouter : voir
  [Sample audio](/features/tools#sample-audio). Enregistré pour cet ordinateur,
  pas dans le Set Live. L'interface de chat a le même réglage (Settings → Tools
  → Send sample audio to MCP clients).

### Global {#global}

Ces réglages sont enregistrés pour cet ordinateur, pas dans le Set Live.

- **Installation Settings** - Ouvre l'interface de chat sur Settings →
  Installation, où vous pouvez installer ou mettre à jour le périphérique et le
  Remote Script. Voir [Installation](/guide/chat-ui#installation).
- **Remote Control** - Désactivé par défaut : seul cet ordinateur peut se
  connecter, et les [tunnels web](/installation/remote-access#web-tunnels) qui y
  tournent fonctionnent toujours. Activez-le pour vous connecter depuis un
  téléphone ou un autre ordinateur de votre réseau. N'importe qui sur ce réseau
  peut alors contrôler Live, et il n'y a pas de mot de passe : ne l'utilisez
  donc que sur un réseau de confiance. Prend effet immédiatement, et l'ouverture
  d'un Set ne l'active jamais. L'interface de chat a le même réglage (Settings →
  Installation → Remote Control) ; elle ne l'active que si elle est ouverte à
  l'adresse `localhost` sur cet ordinateur.

### Behavior {#behavior}

Ces réglages appartiennent au périphérique, pas à une conversation : ils
s'appliquent aussi bien à l'[interface de chat](/guide/chat-ui) intégrée qu'aux
clients MCP externes et à l'[API REST](/guide/rest-api).

- **Small Model Mode** - Réduit la taille du prompt pour les modèles locaux ou
  plus petits, comme Unsloth, Ollama et Bionic
- **Notation** - La façon dont l'IA lit et écrit les notes des clips :
  [`barbeat`](/features/midi-notation#bar-beat) (par défaut),
  [`midi-json`](/features/midi-notation#midi-json) ou
  [`stark`](/features/midi-notation#stark). Voir
  [Notation MIDI](/features/midi-notation) pour les points forts de chacune

L'IA apprend la notation au début d'une conversation, donc un changement de
notation ne prend pleinement effet que dans une **nouvelle conversation**. Une
conversation déjà ouverte dans l'interface de chat continue de lire et d'écrire
l'ancienne notation. Les autres applications d'IA qui utilisent le réglage du
périphérique changent immédiatement, alors que l'IA a appris l'ancienne notation
: commencez donc là aussi une nouvelle conversation.

### Debug {#debug}

Diagnostics. Inutiles au quotidien.

- **Direct Live API** - Active l'outil optionnel
  [Direct Live API](/features/tools#ppal-live-api), qui donne à l'IA un accès
  direct au
  [Live Object Model d'Ableton](https://docs.cycling74.com/apiref/lom/) pour
  écrire des scripts, déboguer et combler les lacunes des outils spécialisés de
  Producer Pal
- **JSON Output** - Affiche le JSON brut dans les réponses des outils
- **Verbose Logs** - Active une journalisation détaillée dans la console Max
