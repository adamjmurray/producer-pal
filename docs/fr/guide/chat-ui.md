---
description:
  "Guide de l'interface de chat intégrée de Producer Pal, un chat IA pour
  Ableton Live dans le navigateur web : historique, mode vocal, sous-agents,
  presets, réglages."
outline: [2, 3]
sourceHash: "7416ef37c2646c8b"
---

# Interface de chat {#chat-ui}

L'interface de chat intégrée est un chat dans le navigateur web, fourni avec
Producer Pal, sans autre application à installer.

![Interface de chat](/img/producer-pal-chat.png)

## Premiers pas {#getting-started}

1. Cliquez sur « Open Chat UI » dans l'onglet Main de
   l'[interface du périphérique](/guide/device)
2. Configurez votre fournisseur d'IA dans les [paramètres](#settings) (ils
   s'ouvrent automatiquement à la première utilisation). Tant que ce n'est pas
   fait, le chat affiche un bouton « Set up chat » qui les rouvre, et vous ne
   pouvez pas envoyer de messages
3. Cliquez sur « Quick Connect » pour vous connecter à Ableton Live

## Barre d'en-tête {#header-bar}

### Gauche {#left}

<img src="/img/producer-pal-chat-header-left.png" alt="Partie gauche de l'en-tête" width="400"/>

- **Panneau d'historique** - Affiche ou masque la barre latérale de l'historique
  des conversations
- **Nouvelle conversation** - Démarre une nouvelle conversation
- **Étoile de favori** - Épingle la conversation active
- **Logo, titre et version** - Affiche un lien « update » quand une version plus
  récente est disponible, et « script update » ou « restart Live » quand le
  [Remote Script](/guide/remote-script#updating) doit être mis à jour ou que
  Live doit redémarrer pour charger la version installée
- **État de la connexion** - Affiche « Ready » une fois connecté à Ableton

### Droite {#right}

<img src="/img/producer-pal-chat-header-right.png" alt="Partie droite de l'en-tête" width="450"/>

- **Fournisseur et modèle** - Cliquez pour ouvrir les paramètres de connexion
- **Nombre d'outils** - Cliquez pour ouvrir les paramètres des outils
- **Taille du modèle** - Indique le mode « large model » ou « small model »
- **Aide (?)** - Lien vers la documentation. Masquez-le (ici et dans les
  paramètres) avec **Show help links** dans les [préférences](#preferences)
- **Context** - Ouvre l'[éditeur de contexte](/guide/context) dans une vue plus
  grande, où vous renseignez l'IA sur votre projet (**Project**) et vos
  préférences (**Global**), personnalisez son prompt système (**Instructions**)
  et ses skills (**Skills**), et consultez ce qu'elle retient de vous
  (**Memory**). Appuyez sur le bouton de fermeture (✕) pour revenir au chat
- **Roue dentée des paramètres** - Ouvre la boîte de dialogue des paramètres

## Historique des conversations {#conversation-history}

<img src="/img/producer-pal-chat-history-panel.png" alt="Historique des conversations" width="400"/>

Affichez ou masquez le panneau d'historique avec l'icône de panneau dans
l'en-tête. Sur mobile, il occupe toute la largeur ; sur les écrans plus grands,
il apparaît en barre latérale.

### Recherche {#search}

Le champ de recherche filtre la liste par titre, texte des messages et
transcriptions vocales. Effacez-le avec le ✕ pour retrouver la liste complète.

### Favoris {#bookmarks}

Mettez une étoile à une conversation pour l'épingler dans la section
**Bookmarks** en haut de la liste. Les conversations en favori ne sont jamais
supprimées automatiquement quand la limite de stockage est atteinte. Vous pouvez
ajouter ou retirer le favori avec l'étoile de l'en-tête ou depuis la ligne de la
conversation.

### Gérer les conversations {#managing-conversations}

Chaque conversation de la liste a des boutons d'action qui apparaissent au
survol :

- **Rename** - Cliquez sur l'icône de crayon pour modifier le titre sur place
  (Entrée pour enregistrer, Échap pour annuler)
- **Export** - Télécharge une seule conversation sous forme de fichier JSON
- **Delete** - Retire la conversation de l'historique. Une bannière « Undo »
  apparaît et reste affichée jusqu'à ce que vous la fermiez, pour pouvoir
  restaurer une suppression involontaire (les dix dernières sont conservées, la
  plus récente en premier).

Changer de conversation ou en démarrer une nouvelle pendant qu'une réponse est
encore en cours de diffusion arrête cette réponse, donc Producer Pal vous le
demande d'abord. Dans tous les cas, la réponse partielle est conservée dans la
conversation à laquelle elle appartient.

Les conversations sont stockées dans la base de données intégrée de votre
navigateur web (IndexedDB), et les paramètres dans le stockage local, avec les
clés API [chiffrées](#settings). Toutes vos données se trouvent donc dans ce
navigateur web et ce profil utilisateur précis : elles ne seront pas disponibles
si vous changez de navigateur web ou de profil. Utilisez
[l'export et l'import](#export-import) pour déplacer des conversations d'un
navigateur web à l'autre.

Jusqu'à 200 conversations sont conservées ; une fois la limite atteinte, les
plus anciennes conversations hors favoris sont supprimées automatiquement.

### Export et import {#export-import}

La barre d'outils en haut du panneau d'historique comporte des boutons pour :

- **Export all** - Télécharger toutes les conversations dans un seul fichier
  JSON
- **Import** - Charger des conversations depuis un fichier JSON exporté
  auparavant. Les nouvelles conversations sont ajoutées et celles qui existent
  déjà sont mises à jour si la version importée est plus récente

Une bannière de notification confirme le résultat de chaque opération.

Une conversation importée garde le prompt système avec lequel elle a été
exportée. Si ce prompt diffère du vôtre, la conversation affiche un
avertissement avec le prompt complet, puisque le modèle le suivra. N'importez
que des fichiers de confiance.

## Conversations {#conversations}

![Conversation](/img/producer-pal-chat-conversation.png)

Pendant les conversations, vous verrez :

- **Vos messages** - Ce que vous avez tapé
- **Réponses de l'IA** - Les résultats et suggestions de l'IA
- **Utilisation des outils** - Des indicateurs repliés quand l'IA utilise les
  outils de Producer Pal
- **Réflexion de l'IA** - Des sections dépliables qui montrent le raisonnement
  de l'IA (uniquement avec certains modèles d'IA)

### Réflexions dépliables {#expandable-thoughts}

Certains modèles d'IA produisent des « réflexions ». Dans ce cas, vous verrez
une section marquée 💭 avec la première ligne de la réflexion. Cliquez dessus
pour voir le raisonnement de l'IA :

![Réflexions dépliables](/img/producer-pal-chat-expandable-thoughts.png)

### Modifier, relancer et branches {#editing-retrying-branches}

Vous pouvez remanier une conversation sans perdre où elle en était :

- **Modifier** un message que vous avez envoyé : survolez-le, cliquez sur
  l'icône de crayon, changez le texte et envoyez. Cliquez sur ✕ sur une image
  jointe pour envoyer sans elle, par exemple quand un modèle qui ne sait pas
  lire les images échoue sans cesse.
- **Relancer** une réponse de l'IA : cliquez sur l'icône ↻ pour générer une
  autre réponse.

Ces deux actions créent une **branche** dans la conversation : Producer Pal
garde l'original et démarre une nouvelle version à partir de ce point, si bien
que le chemin d'où vous venez n'est jamais perdu. Quand un tour a plusieurs
versions, des **flèches ‹ n/m ›** apparaissent en dessous (par exemple, « 2 / 2
») : sous le message modifié pour une modification, ou sous la réponse pour une
relance. Cliquez dessus pour passer d'une version à l'autre : la conversation
bascule sur cette branche et défile jusqu'au point où elle a divergé.

Toutes les branches d'une conversation partagent une **seule entrée** dans le
[panneau d'historique](#conversation-history) (qui affiche la version utilisée
le plus récemment), donc créer souvent des branches n'encombrera pas votre
historique.

## Saisie des messages {#message-input}

### Niveau de réflexion {#thinking-toggle}

Le bouton 🧠 à côté de la zone de texte règle combien l'IA réfléchit avant de
répondre. Cliquez dessus pour choisir un niveau :

- **Default** - Laisser l'IA décider
- **Off** - Le moins de réflexion que le modèle permet
- **Minimal**, **Low**, **Medium**, **High**, **Extra high**, **Max** - Plus de
  réflexion, ce qui est plus lent et consomme plus de tokens

Le menu n'affiche que les niveaux acceptés par le modèle actuel. Des barres
après le cerveau indiquent le niveau ; aucune barre signifie Default, et un
cerveau gris signifie Off. Si un niveau enregistré n'est pas accepté par le
modèle, le niveau accepté le plus proche est utilisé. Le bouton est masqué pour
les modèles sans réglage de réflexion. Le fournisseur Custom (OpenAI-compatible)
ne propose que Default, Low, Medium et High ; tout autre niveau enregistré
compte comme Default.

Le niveau de réflexion par défaut des nouvelles conversations se règle dans les
[paramètres de connexion](#connection). Le menu de la zone de saisie le remplace
pour des messages individuels.

### Zone de texte et envoi {#text-area-send}

- **Zone de texte** - Tapez votre message (Maj+Entrée pour une nouvelle ligne)
- **Send / Stop** - Envoie votre message, ou arrête une réponse en cours
- **📎 Joindre des images** - Joignez des images PNG, JPEG, GIF ou WebP (jusqu'à
  10 par message, 5 Mo chacune). Les grandes images sont réduites à 1568 px sur
  le côté le plus long avant l'envoi. Vous pouvez aussi coller une image ou la
  déposer sur la zone de texte. Des miniatures apparaissent au-dessus de la
  saisie, chacune avec un ✕ pour la retirer, et une image peut être envoyée sans
  aucun texte.

La zone de texte est un éditeur markdown, donc **Tab** et **Maj+Tab** augmentent
et réduisent le retrait au lieu de déplacer le focus. Pour en sortir au clavier,
appuyez sur **Échap** puis sur **Tab**. Échap rend Tab à la page pendant
quelques secondes. **Ctrl+M** rend cela permanent : appuyez une fois et Tab
déplace toujours le focus, appuyez à nouveau pour retrouver le retrait. Les
mêmes touches fonctionnent dans les éditeurs de contexte, de mémoire et de
skills.

### File d'attente des messages {#message-queue}

Vous n'avez pas à attendre que l'IA ait fini. Continuez à taper et à appuyer sur
**Send** pendant qu'elle travaille : vos messages se mettent en file d'attente,
affichés sous forme de bulles estompées à la fin de la conversation. Chacun a un
**✕** pour le retirer avant son envoi.

Quand la réponse en cours se termine, les messages en attente sont envoyés
ensemble comme votre tour suivant, dans l'ordre où vous les avez ajoutés. Mettre
un message en attente peut aussi interrompre une longue réponse chargée en
outils, pour que l'IA arrive plus vite à ce que vous avez dit ensuite.

Appuyer sur **Stop** vide la file d'attente en même temps que la réponse en
cours. Si une réponse échoue, vos messages en attente sont conservés (pas
perdus) et partent avec votre prochain envoi.

## Sous-agents {#subagents}

L'IA peut confier une sous-tâche autonome à un assistant imbriqué qui travaille
dans le même Set Live. Activez-le avec la case expérimentale **Subagent** sous
**Advanced** dans l'[onglet Tools](#tools), et choisissez la configuration des
sous-agents avec **Subagent preset** dans l'[onglet Presets](#presets).

Chaque sous-agent est numéroté et apparaît sous forme de sa propre carte dans la
transcription. Dépliez-la pour voir le résultat qu'il a rendu, et dépliez la
carte qu'elle contient pour son journal de travail complet. Quand l'IA délègue
plusieurs sous-tâches indépendantes à la fois, les sous-agents s'exécutent en
parallèle.

![Sous-agents en parallèle](/img/producer-pal-chat-subagents.png)

Un sous-agent peut recevoir du travail supplémentaire plus tard au lieu d'être
remplacé par un nouveau. L'IA le fait d'elle-même quand c'est pertinent. La
carte de cette exécution est marquée **resumed** et porte le même numéro de
sous-agent, car c'est le même sous-agent qui reprend avec tout ce qu'il a déjà
fait et sait. Demander une modification du travail d'un sous-agent (« la ligne
de basse du sous-agent 2 est trop chargée, allège-la ») suffit généralement pour
que l'IA poursuive avec ce sous-agent au lieu de repartir de zéro.

::: tip Reprendre est l'option économique

Un nouveau sous-agent doit être briefé de zéro et relire le Set Live avant de
pouvoir commencer. Reprendre évite tout cela, donc la suite du travail sur le
même matériel coûte beaucoup moins cher.

:::

Appuyer sur **Stop** pendant qu'un sous-agent travaille conserve son travail. La
carte indique **stopped** et garde le journal de travail parcouru, et l'IA peut
reprendre ce sous-agent pour terminer la tâche. Vous devrez peut-être préciser
lequel, car une exécution arrêtée avant d'avoir rendu son résultat ne donne pas
son numéro à l'IA.

Si un fournisseur limite le débit d'un sous-agent, sa carte affiche un compte à
rebours **rate limited** et le sous-agent réessaie de lui-même au lieu
d'échouer. Les sous-agents qui tournent en parallèle partagent cette attente :
quand l'un atteint une limite, les autres affichent **waiting** et se mettent en
pause avec lui, au lieu d'envoyer encore plus de requêtes au fournisseur.

## Mode vocal {#voice-mode}

Producer Pal comprend un mode vocal mains libres expérimental pour parler à voix
haute avec l'IA. Il est disponible chez deux fournisseurs, chacun nécessitant sa
propre clé API :

- **OpenAI** : le modèle **GPT Realtime 2.1 (Voice)**, ou le plus rapide et
  moins cher **GPT Realtime 2.1 Mini (Voice)**
- **Google** : le modèle **Gemini 4 Live (Voice)**

Pour passer en mode vocal, ouvrez les [paramètres](#settings), réglez le
**Provider** et sélectionnez le modèle vocal de ce fournisseur. La zone de
saisie du chat est remplacée par les commandes vocales décrites ci-dessous.
Consultez les [paramètres vocaux](#voice) pour les options de voix, de volume,
de détection de tour et (OpenAI uniquement) de vitesse.

> La voix fonctionne dans Chrome et les autres navigateurs web Chromium comme
> Edge (Edge n'est pas testé mais devrait convenir). Firefox ne peut pas gérer
> le transport vocal d'OpenAI, mais le modèle vocal de Google (Gemini)
> fonctionne dans Firefox.

<img src="/img/producer-pal-chat-voice-mode.png" alt="Mode vocal" width="500"/>

### Parler avec l'IA {#talking-with-the-ai}

La barre de commandes en bas de l'écran vocal fonctionne comme la zone de saisie
du chat, mais pour la parole :

- **Talk / Stop** - Le premier clic se connecte à Ableton et ouvre votre micro ;
  **Stop** termine la session. Les modifications des [paramètres vocaux](#voice)
  s'appliquent au prochain Stop → Talk.
- **Indicateur d'état** - Un point coloré et un libellé indiquent l'état actuel
  :
  - **Listening, go ahead** (vert) - La session est active et votre micro est
    ouvert ; commencez à parler.
  - **Thinking, wait** (jaune) - Le modèle prépare une réponse.
  - **Assistant speaking, wait** (ambre) - L'assistant parle.
  - Plus **Connecting…**, **Muted**, **Idle** et **Error** pour les autres
    états.
- **Mute / Unmute** - Apparaît pendant la connexion et l'écoute. Coupe votre
  micro sans terminer la session.
- **Interrupt** - Apparaît pendant que l'assistant réfléchit ou parle. Coupe la
  réponse en cours pour que vous repreniez la main (la transcription jusque-là
  est conservée). Pour interrompre simplement en parlant, activez le
  [barge-in](#voice-settings).
- **Libellé de la voix** - Indique la voix active. Il devient ambre quand vous
  changez la voix dans les paramètres en cours de session, pour rappeler que le
  changement s'applique au prochain Stop → Talk.
- **Niveau de réflexion** - Le même menu de réflexion par session que dans le
  chat. OpenAI uniquement : le modèle vocal de Gemini n'a pas de réglage de
  réflexion, donc le menu est masqué.

### Transcription {#transcript}

Une transcription en continu apparaît au-dessus des commandes, présentée comme
une conversation de chat. Elle est en lecture seule : les tours parlés passés ne
peuvent être ni modifiés ni relancés, puisque l'audio n'est pas conservé. Les
conversations vocales sont enregistrées dans
l'[historique](#conversation-history) avec les conversations de chat, pour que
vous puissiez y revenir plus tard.

### Limites de débit {#rate-limits}

Si OpenAI limite le débit de votre compte en cours de session, une bannière
d'erreur affiche un compte à rebours et réessaie d'elle-même à la fin. Après
cinq tentatives consécutives, elle s'arrête, et vous pouvez cliquer sur **Retry
now** pour réessayer.

::: tip Vous atteignez les limites de débit ?

Les sessions vocales renvoient au modèle tout le contexte de la conversation, y
compris les skills et les définitions d'outils de Producer Pal, à chaque tour :
une session chargée en contexte peut donc atteindre plus tôt les limites de
débit. Si cela vous arrive, essayez d'activer le
[**Small model mode**](#connection) : il charge un jeu de skills compact et
raccourcit les descriptions des outils, ce qui réduit nettement ce qui est
envoyé à chaque tour. La contrepartie : c'est un réglage global (il s'applique
aussi au chat texte) et il réduit certains détails des outils, donc laissez-le
désactivé sauf si vous en avez besoin.

:::

## Paramètres {#settings}

Les paramètres s'ouvrent dans une fenêtre modale. Cliquez sur **Close** (ou
**Cancel**), appuyez sur Échap ou cliquez à l'extérieur pour fermer (s'il y a
des modifications non enregistrées, la boîte de dialogue tremble pour vous
rappeler d'enregistrer ou d'annuler). Vous pouvez fermer les paramètres avant
d'avoir configuré le chat, par exemple après avoir seulement utilisé l'onglet
**Installation**. Le chat est configuré dès que vous enregistrez avec une clé
API (ou un fournisseur local, ou un endpoint personnalisé avec une URL).

Les paramètres sont stockés dans votre navigateur web, pour ne pas avoir à
refaire la configuration à chaque fois. Les clés API sont chiffrées au repos,
elles ne sont donc jamais en clair dans le stockage local, mais cela ne remplace
pas une protection au niveau du système d'exploitation, puisque tout code
exécuté dans votre navigateur web peut encore les déchiffrer. Si cela vous
inquiète, utilisez une navigation privée ou effacez vos paramètres après usage.

Quand une conversation active a été démarrée avec un autre modèle ou fournisseur
que ceux par défaut actuels, un avis indique que les modifications ne
s'appliquent qu'aux nouvelles conversations.

Pour savoir comment configurer des fournisseurs d'IA précis, consultez le
[guide d'installation de l'IA avec l'interface de chat](/installation/chat-ui).

### Connexion {#connection}

L'onglet Connection permet de choisir et de configurer votre fournisseur d'IA et
votre modèle :

<img src="/img/producer-pal-chat-settings-connection.png" alt="Paramètres de connexion" width="500"/>

- **Provider** - Choisissez parmi Google, Mistral, OpenAI, Anthropic, Unsloth
  (local), Ollama (local), Bionic / LM Studio (local), OpenRouter, Vercel AI
  Gateway ou Custom (OpenAI-compatible)
- **API Key** - Votre clé API (pour les fournisseurs cloud)
- **Test Connection** - Vérifie que vos paramètres de fournisseur fonctionnent
  avant d'enregistrer
- **Model** - Sélectionnez un modèle ou saisissez un nom de modèle personnalisé
- **Thinking** - Niveau de réflexion par défaut des nouvelles conversations.
  Affiche les niveaux acceptés par le modèle sélectionné. Peut aussi être
  remplacé message par message avec le menu de réflexion de la zone de saisie
- **Small model mode** - Réduit les descriptions des outils pour économiser du
  contexte avec les modèles locaux. Recommandé avec Unsloth, Ollama ou Bionic.
  Sur un téléphone ou un autre ordinateur, il ne s'applique qu'à ce navigateur
  web ([accès à distance](/installation/remote-access))

#### Paramètres de l'IA locale (Unsloth, Ollama, Bionic) {#local-ai-settings-ollama-bionic}

<img src="/img/producer-pal-chat-settings-connection-ollama.png" alt="Paramètres d'Ollama" width="500"/>

Utilisez **Test Connection** pour confirmer que votre serveur de modèle local
tourne et qu'il est joignable à l'URL configurée.

Les modèles locaux ont une URL configurable. Seul Unsloth nécessite une clé API
: créez-en une dans Unsloth sous **Settings** &rarr; **API & Deploy**.

- **URL** - Adresse du serveur (par défaut : `http://localhost:8888` pour
  Unsloth, `http://localhost:11434` pour Ollama, `http://localhost:1234` pour
  Bionic)
- **Model** - Choisissez parmi les modèles téléchargés sur le serveur (ceux qui
  sont chargés sont signalés), ou choisissez **Other...** pour saisir un nom. Si
  le serveur est injoignable, Ollama affiche une liste de modèles suggérés (avec
  **Other...**) et Bionic affiche un champ pour saisir le nom. Bionic liste
  chaque modèle une seule fois, avec sa quantification, comme Q4_K_M, et le
  nombre de variantes que vous avez téléchargées. Seule la variante sélectionnée
  dans Bionic se charge ; changez de variante là-bas. La liste d'Unsloth
  nécessite d'abord la clé API
- **Context size (tokens)** (Ollama et Bionic) - La quantité de conversation que
  le modèle garde. Saisissez une taille et cliquez sur **Apply** ; laissez vide
  pour utiliser la taille du serveur. Le maximum du modèle et la taille à
  laquelle il est chargé sont affichés sous le champ. Une taille au-dessus du
  maximum est refusée. L'application fonctionne ainsi :
  - **Bionic / LM Studio** : charge le modèle à cette taille, après vous l'avoir
    demandé. Si le modèle est chargé à une autre taille, il se recharge, et tout
    ce qui l'utilise est affecté. S'il est indiqué comme non chargé, vérifiez
    l'application avant d'accepter : la liste peut être fausse, et recharger le
    modèle peut lancer une deuxième copie qui consomme plus de mémoire. La
    progression s'affiche pendant le chargement, et en cas d'échec (mémoire
    insuffisante, par exemple), l'erreur de LM Studio s'affiche.
  - **Ollama** : crée une copie du modèle à cette taille (nommée par exemple
    `qwen3-ctx32768:30b`, qui partage les fichiers du modèle ; rien n'est
    téléchargé). Une fois que vous avez cliqué sur **Save**, les nouvelles
    conversations utilisent la copie. Ollama ignore une taille envoyée avec le
    chat, donc une copie est le seul moyen.

  La taille est enregistrée par modèle avec vos autres paramètres (**Save**).
  Une conversation ouverte garde la copie Ollama avec laquelle elle a démarré ;
  une nouvelle taille s'applique aux nouvelles conversations. La taille de LM
  Studio est sur le serveur, donc un rechargement affecte aussi les
  conversations ouvertes.

La valeur par défaut est presque toujours la bonne. Changez-la si :

- Vous avez modifié le port dans votre application d'IA locale
- Vous faites tourner l'application d'IA locale sur un autre ordinateur de votre
  réseau local (ou n'importe où sur Internet). Cela permet à un autre ordinateur
  de prendre en charge le traitement gourmand du modèle de langage pendant que
  votre ordinateur principal se consacre à Ableton Live. Remplacez `localhost`
  par l'adresse réseau de l'autre ordinateur (par ex.
  `http://192.168.1.100:11434`). Cela ne fonctionne pas avec Unsloth, qui refuse
  les appels de l'interface de chat sauf si Unsloth tourne sur le même
  ordinateur que Live.

Gardez la valeur par défaut pour chatter depuis un téléphone ou un autre
ordinateur avec l'IA locale sur l'ordinateur de Live : Producer Pal relaie le
chat (voir
[Accès à distance](/installation/remote-access#chat-from-a-phone-or-another-computer)).
Il ne relaie que ce dont le chat a besoin : chatter, lister les modèles et
régler une taille de contexte (pour Ollama, uniquement une copie d'un modèle
déjà téléchargé). Le téléchargement et la suppression de modèles ne sont jamais
relayés. Tant que Remote Control ou un tunnel web est actif, toute personne qui
peut joindre Producer Pal peut aussi charger et décharger des modèles Bionic /
LM Studio (jamais les télécharger ni les supprimer).

#### Voix {#voice}

Il n'y a pas d'onglet Voice séparé. Sélectionnez un modèle vocal dans cet onglet
**Connection** (**GPT Realtime 2.1 (Voice)** ou **GPT Realtime 2.1 Mini
(Voice)** pour OpenAI, **Gemini 4 Live (Voice)** pour Google) et un menu
**Voice**, un menu **Language** et une section repliable **Voice Settings**
apparaissent en dessous. Consultez [Mode vocal](#voice-mode) pour savoir ce
qu'il fait.

<img src="/img/producer-pal-chat-settings-voice.png" alt="Paramètres vocaux" width="500"/>

- **Voice** - La voix que l'assistant utilise ; les choix dépendent du
  fournisseur. OpenAI propose Marin, Cedar, Alloy et d'autres (Marin et Cedar
  sont recommandées pour la meilleure qualité audio) ; Google propose Puck,
  Charon, Kore et d'autres. La voix est verrouillée dès qu'une session commence
  à parler, donc la changer s'applique à la session suivante (Stop, puis Talk).
- **Language** - La langue que l'assistant doit parler (par défaut : anglais).
  Un changement s'applique à la session suivante.

##### Paramètres vocaux {#voice-settings}

La section **Voice Settings** regroupe les options de lecture et de détection de
tour. Chaque curseur a un lien **Reset** pour rétablir sa valeur par défaut. Les
modifications s'appliquent à la session suivante (Stop, puis Talk), sauf
**Volume**, qui prend effet immédiatement.

Les deux fournisseurs proposent le volume, la détection de tour et le barge-in.
Les commandes de détection de tour diffèrent, car chaque fournisseur expose ses
propres réglages de détection d'activité vocale (VAD). **Speed** est réservé à
OpenAI (l'API Gemini Live n'a pas de réglage de vitesse de lecture).

- **Volume** - Niveau de sortie de la voix de l'assistant (0-125 %, par défaut
  100 %). Il monte au-dessus de 100 % pour faire passer l'assistant au-dessus
  d'une lecture forte. Réglable en direct pendant une session, pour équilibrer
  l'assistant avec la musique qui sort d'Ableton sans toucher à la table de
  mixage de Live.
- **Speed** _(OpenAI uniquement)_ - Vitesse de lecture de la voix de l'assistant
  (0,5×-1,5×, par défaut 1,0×).
- **Turn detection** - Comment le modèle décide que vous avez fini de parler,
  par détection d'activité vocale, ou « VAD ». Les commandes diffèrent selon le
  fournisseur :
  - **OpenAI** choisit un mode VAD :
    - **Server VAD (volume-based)** - Détecte la fin de votre tour d'après le
      volume audio. Ajoute **Threshold** (volume de déclenchement, 0-1 ; plus
      élevé ignore les entrées plus faibles) et **Pause** (combien de temps
      attendre après que vous avez arrêté de parler).
    - **Semantic VAD (model-based)** - Le modèle décide quand vous avez fini une
      idée. Ajoute **Eagerness** (Auto, Low, Medium ou High).
  - **Google (Gemini)** expose directement la sensibilité et le timing :
    - **Start-of-speech / End-of-speech sensitivity** - High (détecte plus
      facilement) ou Low.
    - **Silence** - Combien de temps (ms) attendre après que vous avez arrêté de
      parler avant de terminer votre tour.
    - **Prefix padding** - Combien d'audio (ms) garder avant le début de parole
      détecté.
- **Enable barge-in** - Activé, parler interrompt l'assistant pendant qu'il
  parle encore. **Désactivé par défaut pour OpenAI, activé par défaut pour
  Gemini.** Utilisez un casque ; sans casque, la voix de l'assistant lui-même
  peut déclencher des interruptions. Désactivé, votre micro est coupé jusqu'à ce
  que l'assistant ait réellement fini de parler, pas seulement fini de générer.
  Les deux sont séparés de plusieurs secondes, et c'est justement dans cette fin
  que les gens lui coupent la parole.

### Presets {#presets}

Un preset est un ensemble nommé, en un clic, d'une configuration de chat
complète : **fournisseur**, **modèle**, niveau de **réflexion**, **small model
mode**, **outils activés** et **notation**. Comme un preset couvre à la fois les
onglets Connection et Tools, il a son propre onglet ici.

<img src="/img/producer-pal-chat-settings-presets.png" alt="Presets" width="500"/>

Les boutons de preset enregistrent au moment où vous cliquez. Contrairement à
tout le reste de cette boîte de dialogue, ils n'attendent pas le **Save** du
bas.

- Menu **Preset** - Sélectionnez un preset enregistré pour charger tout son
  ensemble dans le formulaire. Il ne prend effet qu'une fois les paramètres
  enregistrés avec **Save**, pour que vous puissiez d'abord le vérifier ou
  l'ajuster.
- **New…** - Enregistre les paramètres actuels comme nouveau preset nommé.
  Saisissez le nom et cliquez sur **Create preset**. Vous pouvez ajouter une
  **Description** facultative pour noter à quoi il sert (par ex. « worker bon
  marché pour modifications en masse »). Tant que ce formulaire est ouvert, la
  boîte de dialogue ne se ferme pas sous vos yeux : le **Save** du bas est
  désactivé, et cliquer à l'extérieur ou appuyer sur <kbd>Esc</kbd> fait
  trembler la boîte de dialogue au lieu de la fermer. Cliquez sur **Cancel**
  pour abandonner le brouillon.
- **Update** / **Delete** - Écrase ou supprime le preset sélectionné. Une note
  apparaît quand le formulaire s'est éloigné du preset sélectionné. Modifier la
  **Description** d'un preset sélectionné enregistre au fil de la frappe, sans
  **Update**, donc corriger une formulation ne réenregistre pas vos paramètres.
- **Subagent preset** - Choisissez la configuration d'un sous-agent lancé quand
  l'outil expérimental **Subagent** est activé (dans l'onglet Tools). Laissez-le
  sur **Inherit current settings** et chaque sous-agent reprend votre
  configuration de chat actuelle. Choisissez plutôt un preset et chaque
  sous-agent tourne avec le **modèle**, la **réflexion**, le **small model
  mode**, les **outils** et la **notation** de ce preset : vous pouvez ainsi
  associer un planificateur puissant à des workers uniformes et moins chers, ou
  envoyer un sous-agent qui parle Stark travailler sur la batterie pendant que
  votre propre chat reste en bar|beat. (Un preset qui n'a jamais enregistré
  d'outils ou de notation garde ceux de la conversation actuelle.) Les
  sous-agents ne peuvent jamais lancer leurs propres sous-agents, quels que
  soient les outils activés par un preset.

Configurez le modèle et l'inférence dans l'onglet **Connection**, les outils et
la notation dans l'onglet **Tools**, puis revenez ici pour les enregistrer
ensemble. Les clés API (conservées par fournisseur) et les préférences
d'apparence ne font jamais partie d'un preset. Un preset ne fait que _nommer_ le
fournisseur à utiliser et récupère sa clé dans vos paramètres enregistrés.

::: warning Charger un preset peut changer la notation du périphérique

Contrairement au reste d'un preset, la notation est aussi enregistrée sur le
périphérique. Charger un preset qui en contient une puis enregistrer change
aussi la notation par défaut des clients MCP et du panneau Setup du
périphérique, comme si vous la régliez directement dans l'onglet Tools (sauf sur
un téléphone ou un autre ordinateur, où elle ne s'applique qu'à ce navigateur
web). Les conversations déjà ouvertes ne sont pas affectées, chacune gardant la
notation avec laquelle elle a démarré, et un preset utilisé comme **Subagent
preset** n'applique sa notation qu'à son propre worker, jamais au périphérique.

:::

### Outils {#tools}

L'onglet Tools contrôle les outils que l'IA de l'interface de chat peut appeler.
Avec un modèle cloud, vous pouvez tout laisser activé. Avec un modèle local
(Unsloth, Ollama ou Bionic), n'activez que les outils dont vous avez besoin, car
l'économie de contexte compte.

Désactiver un outil retire aussi la partie des
[Skills de Producer Pal](/guide/customizing-skills) qui l'enseigne. Désactivez
la recherche dans la bibliothèque et l'IA n'apprend plus à chercher dans une
bibliothèque qu'elle ne peut pas atteindre. L'économie dépasse donc le seul
schéma de l'outil, et vous n'avez pas à réduire les skills à la main pour
qu'elles correspondent à vos outils.

Le compteur de l'en-tête porte sur l'ensemble des 24 outils, il affiche donc
**22/24** à l'installation : les deux outils expérimentaux (**Live API** et
**Subagent**, tous deux sous **Advanced**) sont désactivés jusqu'à ce que vous
les activiez. Le dénominateur ne bouge pas quand ils changent, donc la fraction
indique toujours quelle part de l'ensemble vous utilisez.

Comme pour la notation ci-dessous, chaque conversation est liée aux outils avec
lesquels elle a tourné, donc un changement ici prend effet dans une **nouvelle
conversation**. Désactiver un outil ne le retire pas d'un chat qui l'appelait
déjà, et rouvrir une ancienne conversation ramène les outils avec lesquels elle
a tourné plutôt que la sélection du jour. Une transcription pleine d'appels
réussis à un outil est en soi une consigne de continuer à l'appeler.

Quand votre sélection actuelle a changé par rapport à celle de la conversation
ouverte, le compteur d'outils de l'en-tête devient ambre (survolez-le pour voir
le nombre verrouillé de la conversation et la valeur par défaut actuelle), et la
boîte de dialogue des paramètres indique quels paramètres propres à la
conversation s'appliquent. Les conversations enregistrées avant la 2.1.0 n'ont
pas d'outils verrouillés et se reconnectent avec la sélection actuelle.

Consultez [la page Fonctionnalités](/features) pour en savoir plus sur ce que
fait chaque outil.

<img src="/img/producer-pal-chat-settings-tools.png" alt="Paramètres des outils" width="500"/>

La case **Context** sous **Core** contrôle l'outil Context, que l'IA utilise
pour _modifier_ votre [contexte et votre mémoire](/guide/context) et pour
charger une entrée de mémoire qu'elle veut lire en entier. Désactivez-la pour
empêcher l'IA de les modifier. Votre contexte de projet, votre contexte global
et l'index de la mémoire sont joints quand l'IA se connecte dans tous les cas :
pour l'empêcher de lire une couche, videz cette couche. **Edit Context** sous la
case ouvre l'éditeur de contexte.

La case expérimentale **Subagent** sous **Advanced** permet à l'IA de déléguer
du travail à des assistants imbriqués. Consultez [Sous-agents](#subagents).

La case **Live API** sous **Advanced** se comporte différemment des autres. Les
autres ne font que filtrer les outils que l'IA de l'interface de chat voit, mais
celle-ci reflète l'option **Direct Live API** de l'onglet Setup du périphérique
: l'activer ici active donc aussi l'outil au niveau du périphérique (les clients
MCP et l'[API REST](/guide/rest-api) le verront aussi). Elle est désactivée par
défaut ; consultez [Direct Live API](/features/tools#ppal-live-api) pour savoir
pourquoi. Elle reste liée à la conversation comme le reste des outils, donc
changer l'option du périphérique n'ajoute ni ne retire l'outil en cours de chat.
Sur un téléphone ou un autre ordinateur, elle est en lecture seule : modifiez-la
sur l'ordinateur de Live.

**Send sample audio to MCP clients**, sous les groupes d'outils, permet à
d'autres applications d'IA de demander le fichier source d'un clip audio. Ce
réglage est désactivé par défaut et enregistré sur l'ordinateur de Live, et
c'est le même que **Sample Audio** dans l'onglet Setup du périphérique. Sur un
téléphone ou un autre ordinateur, il est en lecture seule : modifiez-le sur
l'ordinateur de Live. Il n'a aucun effet sur l'IA de l'interface de chat
elle-même, qui ne peut pas écouter d'audio. Peu d'applications et de modèles
sont connus pour le comprendre pour l'instant : consultez
[Sample audio](/features/tools#sample-audio).

Le menu **Notation**, en bas du groupe **Clip**, choisit comment l'IA lit et
écrit les notes des clips : **[bar|beat](/features/midi-notation#bar-beat)**
(par défaut), **[MIDI JSON](/features/midi-notation#midi-json)** ou
**[Stark](/features/midi-notation#stark)** (une notation littérale, réversible
sans perte, avec des symboles d'accords, adaptée aux petits modèles et aux
modèles locaux). Consultez [Notation MIDI](/features/midi-notation) pour les
compromis. Comme l'option Live API, il reflète le panneau Setup du périphérique
: le changer ici change donc aussi la valeur par défaut des clients MCP et de
l'[API REST](/guide/rest-api). Sur un téléphone ou un autre ordinateur, il part
de la notation du périphérique, mais un changement ne s'applique qu'à ce
navigateur web.

Chaque conversation de chat verrouille la notation avec laquelle elle a démarré,
donc le changement prend effet dans une **nouvelle conversation**. Un chat
ouvert continue de lire et d'écrire la notation qu'il utilise depuis le début,
et rouvrir une ancienne conversation la reprend dans la notation dans laquelle
ses notes ont été écrites. On n'enseigne jamais une notation à l'IA pour lui
donner ensuite des notes dans une autre.

### Installation {#installation}

L'onglet Installation place les fichiers de Producer Pal dans votre Bibliothèque
utilisateur de Live. Les deux cartes utilisent le même chemin de Bibliothèque
utilisateur, en haut de l'onglet.

- **Max for Live device :** copie le périphérique Producer Pal que vous avez
  chargé dans votre Bibliothèque utilisateur, pour que chaque Set Live puisse le
  trouver. Le périphérique affiche un bouton **Finish installation…** tant qu'il
  n'y est pas (et que le Remote Script et les périphériques compagnons ne sont
  pas à jour) ; ce bouton ouvre cet onglet. Un périphérique de développement
  (non figé) ne peut pas être copié, mais il peut installer les périphériques
  compagnons. Un Set Live retient le fichier depuis lequel un périphérique a été
  chargé, donc un périphérique chargé depuis Téléchargements reste lié à ce
  fichier. Une fois le Remote Script lancé et si votre Bibliothèque utilisateur
  contient une copie de la même version ou plus récente, **Swap** remplace le
  périphérique de votre Set par celle-ci. La connexion de l'IA est coupée un
  instant pendant le démarrage du nouveau périphérique. Enregistrez ensuite
  votre Set Live pour qu'il continue d'utiliser la copie de la Bibliothèque
  utilisateur. La carte indique aussi si les périphériques compagnons (les deux
  [périphériques d'encapsulation de plug-ins](/guide/plugins), l'adaptateur MPE
  et le [PPal Listener](/features/tools#ppal-read-track)) sont dans votre
  Bibliothèque utilisateur, et les installe avec le périphérique.
- **Control Surface remote script :** installe le
  [Remote Script](/guide/remote-script) de Producer Pal, qui ajoute l'automation
  de clips, annuler et rétablir, et le chargement de plug-ins, de périphériques
  Max for Live et de presets. La carte indique si le script est installé et si
  Live l'exécute, et propose une mise à jour quand votre version de Producer Pal
  en contient une plus récente. L'en-tête le signale aussi, pour que vous le
  repériez sans ouvrir les paramètres.

L'installation et **Swap** ne fonctionnent que si l'interface de chat est
ouverte sur `localhost` ou sur l'adresse IP de cet ordinateur (par exemple
depuis un autre ordinateur de votre réseau, avec **Remote Control** activé). Via
le nom de domaine d'un tunnel web, l'onglet affiche l'état mais refuse
d'installer, pour qu'un autre site web ne puisse pas installer de fichiers sur
votre ordinateur.

<img src="/img/producer-pal-chat-settings-remote-script-running.png" alt="Onglet Installation" width="500"/>

Consultez le [guide du Remote Script](/guide/remote-script) pour l'installer et
l'activer.

Deux cases sous **Options**, en bas de l'onglet, contrôlent les avis sur le
périphérique :

- **Warn when installation is incomplete** - Activée par défaut. Le périphérique
  affiche **Finish installation…** tant que sa copie dans la Bibliothèque
  utilisateur, le Remote Script ou un périphérique compagnon manque ou n'est pas
  à jour. Il laisse la place à l'avis **Update available**, qui occupe le même
  emplacement. Désactivez-la et le périphérique ne l'affiche jamais.
- **Automatically check for new versions** - Activée par défaut. Producer Pal
  demande à GitHub, une fois par chargement du périphérique, s'il existe une
  version plus récente, et affiche un lien `(update)` à côté du numéro de
  version si c'est le cas. Désactivez-la et il ne contacte jamais GitHub.

Les deux cases s'appliquent immédiatement (sans Save) et valent pour toute la
machine : elles sont stockées dans `~/.producer-pal/settings.json` et régissent
aussi les avis du périphérique lui-même. Le `×` à côté du lien `(update)` masque
l'avis de cette version aux deux endroits ; une version ultérieure le fait
revenir. Le même fichier contient les
[délais d'expiration des outils](/guide/timeouts), que vous modifiez à la main.

Sous **Remote Control**, **Allow other computers to connect** est le même
réglage que l'option **Remote Control** du périphérique (consultez le
[guide du périphérique](/guide/device#setup-tab)). Il s'applique immédiatement
et affiche ce que le serveur indique, et il reprend une modification faite sur
le périphérique quand vous revenez à la fenêtre. Il est désactivé par défaut, et
une fois activé, n'importe qui sur votre réseau peut contrôler Live, sans mot de
passe. Pour l'activer, ouvrez l'interface de chat sur `localhost` sur
l'ordinateur de Live : elle refuse de l'activer depuis d'autres téléphones et
ordinateurs de votre réseau, depuis des tunnels web et depuis d'autres sites
web. Le désactiver depuis un autre téléphone ou ordinateur coupe l'accès de
celui-ci.

### Préférences {#preferences}

L'onglet Preferences contrôle les préférences visuelles et la gestion des
conversations :

<img src="/img/producer-pal-chat-settings-preferences.png" alt="Paramètres des préférences" width="500"/>

- **Theme** - Light, Dark ou System (suit la préférence de votre système
  d'exploitation)
- **Show message timestamps** - Affiche la date et l'heure à côté de chaque
  message
- **Show help links** - Affiche ou masque les boutons d'aide de la documentation
  (?) dans l'en-tête et les paramètres
- **Show message token usage** - Affiche le nombre de tokens après chaque
  réponse de l'IA (voir [Utilisation des tokens](#token-usage) ci-dessous)
- **Tool steps per turn** - La quantité de travail d'outils qu'un tour peut
  faire avant de s'arrêter et de vous rendre la main (5-100, par défaut 25).
  Augmentez-la si de longues tâches d'arrangement s'arrêtent en cours de route ;
  diminuez-la pour tenir plus court un modèle qui tourne en boucle. Les
  sous-agents ont le même budget pour leur propre travail. Un changement
  s'applique aux nouvelles conversations ; la conversation ouverte garde le
  budget avec lequel elle a démarré.
- **Cleanup Conversations** - Supprime des conversations en masse :
  - **Delete unstarred** - Supprime toutes les conversations hors favoris
  - **Delete all** - Supprime toutes les conversations

Les deux actions de suppression demandent une confirmation et sont
irréversibles.

## Utilisation des tokens {#token-usage}

Les [tokens](https://en.wikipedia.org/wiki/Large_language_model#Tokenization)
sont les unités que les modèles d'IA utilisent pour traiter le texte, environ ¾
d'un mot en moyenne. Ils déterminent les coûts d'API et les limites de contexte.

Quand « Show message token usage » est activé dans les
[préférences](#preferences), chaque réponse de l'IA affiche un résumé des tokens
:

```
tokens: INPUT (NEW new) (CACHED cached) → OUTPUT (REASONING reasoning) · SPEED tok/s · TIME to first token
```

- **Input** - Total des tokens d'entrée pour cette étape. Les tokens d'entrée
  s'accumulent d'un message à l'autre, car chaque requête inclut tout
  l'historique de la conversation
- **New** - Combien de tokens d'entrée sont du contenu nouveau par rapport à
  l'étape précédente (omis au premier message)
- **Cached** - Combien de tokens d'entrée ont été lus depuis le cache du
  fournisseur (affiché seulement s'il est non nul)
- **Output** - Les tokens générés par l'IA
- **Reasoning** - Les tokens consacrés à la réflexion ou au raisonnement, qui
  font partie du nombre de tokens de sortie (affiché seulement s'il est non nul)
- **Speed** et **time to first token** - Les tokens de sortie par seconde, et le
  temps qu'a mis la première sortie à arriver. Chacun est omis quand il ne peut
  pas être mesuré
- **Context** (Unsloth, Ollama et Bionic uniquement) - Le taux de remplissage de
  la fenêtre de contexte du modèle après cette étape (son entrée plus sa
  sortie). Il devient ambre à 70 % et rouge à 90 %. Un serveur local peut
  abandonner discrètement les messages plus anciens quand la fenêtre est pleine,
  ce qui peut faire perdre le fil au modèle. Quand cela semble s'être produit,
  ou que la fenêtre est presque pleine, un avertissement suggère de compacter la
  conversation (🗜). Pour obtenir une erreur au lieu de messages abandonnés dans
  Bionic / LM Studio, réglez **Context Overflow** sur **Stop at Limit** (voir
  les [conseils sur les modèles locaux](/installation/local-ai#tips))

Sur les écrans plus larges, la barre latérale de l'historique affiche aussi les
totaux de tokens par conversation au format
`tokens: INPUT (CACHED cached) → OUTPUT`, qui représentent l'utilisation cumulée
sur toute la conversation. La partie en cache est omise quand elle est nulle.
