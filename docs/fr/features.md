---
title: Fonctionnalités
description:
  "Toutes les fonctionnalités de Producer Pal, serveur MCP pour Ableton qui
  apporte l'IA à Live : 22 outils pour pistes, clips MIDI/audio, périphériques
  et arrangements."
sourceHash: "022aba6a5998e160"
---

# Fonctionnalités {#features}

Producer Pal est un serveur MCP pour Ableton qui permet à n'importe quelle IA de
lire, créer et modifier votre Set Live. Dites à l'IA ce que vous voulez, et elle
utilise plus de 20 outils pour travailler sur les pistes, les clips, les
périphériques et l'arrangement.

Il fonctionne avec pratiquement n'importe quelle IA, dont son
[interface de chat intégrée](/guide/chat-ui), des applications de bureau comme
[Claude Desktop](/installation/claude-desktop) et
[ChatGPT](/installation/chatgpt-app), des outils en ligne de commande et des
applications web. Les agents de code peuvent utiliser
l'[Agent Skill](/guide/skills) portable au lieu de MCP, et
l'[API REST](/guide/rest-api) expose les mêmes outils en simple HTTP, sans IA
dans la boucle.

[Commencer →](/installation)

## Ce qu'il peut faire {#what-it-can-do}

- **Pistes et mixage** : ajouter des pistes MIDI, des pistes audio et des pistes
  de retour ; régler le gain, le panoramique, les envois, le routage, le
  monitoring, mute/solo/armement, les noms et les couleurs.
  [Outils de piste →](/features/tools#track-tools)
- **Clips MIDI** : écrire et modifier des notes dans une
  [notation texte](#custom-music-notation) conçue pour les modèles de langage,
  avec des plages de vélocité, des probabilités et des rythmes complexes, puis
  les remodeler avec des [transformations](#transforms).
  [Outils de clip →](/features/tools#clip-tools)
- **Clips audio** : placer des samples, régler le gain, la transposition et les
  réglages de Warp, remodeler la région et les disposer sur la timeline.
  Producer Pal gère l'audio mais ne peut pas l'écouter ; voir
  [Limitations](/features/limitations). Il peut
  [envoyer le fichier source d'un clip](/features/tools#sample-audio) à une IA
  qui le peut, et avec un [PPal Analyzer](#ppal-analyzer) sur une piste, il peut
  [mesurer le son](/features/tools#ppal-read-track) pour donner des conseils de
  mixage. [Outils de clip →](/features/tools#clip-tools)
- **Arrangement** : placer, déplacer, scinder et dupliquer des clips le long de
  la timeline, ajouter des locators et empiler des versions alternatives sur des
  [couloirs de prises](#take-lanes).
  [Outils de clip →](/features/tools#clip-tools)
- **Automation** : dessiner des enveloppes sur les clips pour les paramètres du
  mixeur et des périphériques, avec des rampes, des sauts et des courbes. Sur
  les clips de l'Arrangement, il écrit l'automation de la piste par-dessus le
  clip, avec des limites. Nécessite le [Remote Script](/guide/remote-script) ;
  voir [Automation des clips](/guide/automation) et
  [Limitations](/features/limitations).
- **Écran Session** : créer des scènes, capturer ce qui joue dans une nouvelle
  scène et donner à une scène son propre tempo et sa propre métrique.
  [Outils de scène →](/features/tools#scene-tools)
- **Périphériques et instruments** : ajouter et contrôler les instruments et
  effets natifs de Live, construire des Drum Racks et des instruments Simpler à
  partir de samples, déplacer des périphériques dans des racks et piloter des
  variations de macros. Les plug-ins VST/AU tiers peuvent être ajoutés avec un
  [contrôle complet](/guide/plugins) pour que chaque paramètre soit contrôlable
  (Remote Script et Live 12.4+) ; un plug-in déjà chargé dans Live demande une
  étape de mappage, voir [Limitations](/features/limitations).
  [Outils de périphérique →](/features/tools#device-tools)
- **Bibliothèque** : chercher dans le navigateur de Live par nom ou par tag,
  parcourir sa taxonomie de catégories, classer des samples par similarité avec
  un sample de référence et lister les plug-ins installés (Live 12.4+). Les
  dossiers que vous ajoutez à Places dans le navigateur de Live sont aussi
  inclus dans la recherche. [Bibliothèque →](/features/tools#ppal-library)
- **Lecture** : lancer et arrêter la lecture de la Session ou de l'Arrangement,
  lancer des clips et des scènes, régler les points de boucle et sauter aux
  locators. [Lecture →](/features/tools#ppal-playback)
- **Réglages et vue d'ensemble du projet** : lire chaque piste et chaque scène
  en un seul appel, avec le nombre de clips par piste ; changer le tempo, la
  métrique et la gamme. [Outils du Set Live →](/features/tools#live-set-tools)
- **Contexte et mémoire** : notes de projet, préférences globales et mémoire que
  l'IA construit au fil de votre travail.
  [Contexte et mémoire →](/guide/context)

Chaque outil, avec la liste complète de ses paramètres :
**[Référence des outils →](/features/tools)**

Ce qu'il ne peut pas faire (reconnaître ou générer de l'audio, voir les
changements de métrique, grouper des pistes) :
**[Limitations →](/features/limitations)**

### PPal Analyzer {#ppal-analyzer}

Un effet audio compagnon qui mesure une piste pendant la lecture de Live :
niveau, largeur stéréo, phase et équilibre fréquentiel. L'IA se sert des
chiffres pour donner des conseils de mixage et demande avant d'en ajouter un.
Par défaut, il reste le dernier périphérique de la piste, et mesure donc tous
les autres. [Read Track →](/features/tools#ppal-read-track)

## Notation MIDI {#custom-music-notation}

Producer Pal donne à l'IA une notation musicale en texte pour composer, plutôt
que des données de notes MIDI brutes, pour qu'elle puisse traduire « mesure 3,
temps 2 » en la bonne position dans un clip ou sur la timeline de l'arrangement.
Utilisée par [Create Clip](/features/tools#ppal-create-clip),
[Update Clip](/features/tools#ppal-update-clip) et
[Read Clip](/features/tools#ppal-read-clip).

Trois notations sont disponibles. Le réglage du périphérique choisit celle par
défaut, et un client peut
[la remplacer à chaque requête](/guide/rest-api#per-request-notation) :

- **[`bar|beat`](/features/midi-notation#bar-beat)** : celle par défaut.
  Compacte et expressive : les hauteurs sont des noms (`C3`, `F#4`), le temps
  est en `bar|beat` (`1|1`, `2|3`), les durées sont des valeurs de notes (`n/4`,
  `n/8`), avec en plus des plages de vélocité, des probabilités et la copie de
  mesures.
- **[MIDI JSON](/features/midi-notation#midi-json)** : les notes sous forme de
  tableau JSON compact. La plus exacte, et la plus facile à générer et à
  analyser pour les agents de code.
- **[Stark](/features/midi-notation#stark)** : une notation littérale,
  réversible sans perte, avec des symboles d'accords et des lignes de batterie
  par événements, adaptée aux petits modèles et aux modèles locaux.

[Lire le guide complet de la notation →](/features/midi-notation)

## Transformations {#transforms}

Appliquez des changements complexes aux clips avec des expressions mathématiques
via [Create Clip](/features/tools#ppal-create-clip),
[Update Clip](/features/tools#ppal-update-clip) et
[Duplicate](/features/tools#ppal-duplicate). Les transformations fonctionnent de
la même façon dans toutes les notations. Quand vous mettez à jour ou dupliquez
plusieurs clips à la fois, une seule chaîne de transformation s'applique à
chaque clip ou copie. Utilisez de l'arithmétique sur `clip.index` ou `clipseq()`
dans la chaîne pour varier d'un clip à l'autre :

- **Transformer les notes MIDI** : vélocité, hauteur, timing, durée, probabilité
- **Transformer les clips audio** : gain, transposition
- **Formes** : formes d'onde de LFO (`sin`, `cos`, `tri`, `saw`, `square`),
  rampes, courbes, valeurs aléatoires sur des plages quelconques, choix parmi
  des ensembles de valeurs (par ex. les notes d'un accord)
- **Variables de contexte** : accès à l'ordre des notes (`note.index`) et aux
  métadonnées du clip (`clip.duration`, `clip.index`, `clip.position`) dans les
  expressions
- **Sélecteurs** : cibler des plages de hauteurs précises (par ex. `C3:`,
  `C3-C5:`) ou des plages de temps (par ex. `1|1-2|4:`), ou les deux dans
  n'importe quel ordre (par ex. `C3 1|1-2|4:` ou `1|1-2|4 C3:`)

[Lire le guide complet des transformations →](/features/midi-notation#transforms)

## Chemins {#paths}

Tout ce qui se trouve dans votre Set Live a une adresse courte, comptée à partir
de 0 : `t2` est la troisième piste, `t2/s3` un slot de clip, `s3` une scène,
`rt0` la première piste de retour, `mt` la piste principale, `t1/d0` un
périphérique et `t1/d0/pC1` un pad de Drum Rack. Les lectures indiquent un
chemin à côté de chaque id et les outils d'écriture en acceptent un, pour que
l'IA puisse agir sur ce qu'elle vient de lire sans avoir à le rechercher.

Un clip de l'arrangement est désigné par une position sur la timeline :
`t0[5|1]` est le clip qui joue à la mesure 5 sur la piste 0, même s'il a
commencé plus tôt, et `t0/l1[5|1]` celui de son deuxième
[couloir de prises](#take-lanes). Une position peut nommer un locator au lieu de
compter les mesures, `t0[loc:Chorus]`, ce qui tombe toujours juste après que
vous avez déplacé cette section.

Un `+` désigne un emplacement qui n'existe pas encore, pour créer ou déplacer :
`t+` ajoute une piste, `s+` une scène, `rt+` une piste de retour, et plus loin
dans un chemin, `t0/d+` un périphérique, `t0/d0/c+` une chaîne de rack et
`t0/l+` un couloir de prises.

Un périphérique peut aussi être désigné par son type : `t0/inst` est
l'instrument de la piste où qu'il se trouve, et `t0/afx0` / `t0/mfx0` son
premier effet audio / effet MIDI.

## Couloirs de prises {#take-lanes}

Les couloirs de prises de Live empilent des versions alternatives d'un clip de
l'arrangement à la même position, et seule la prise active joue, ce qui vous
permet d'écouter des variations sans encombrer la timeline.

- Un couloir fait partie du chemin : `t2/l0` est le premier couloir de prises de
  la troisième piste. `t2` seul est le couloir principal. L'IA peut créer des
  clips sur les couloirs, empiler des copies et déplacer des clips entre
  couloirs et entre pistes.
- Limites : jusqu'à 10 couloirs de prises par piste depuis Producer Pal, et
  l'API de Live ne peut pas supprimer les clips des couloirs de prises. Dépliez
  la flèche des couloirs de prises dans l'en-tête d'une piste dans Live pour les
  voir.

Tous les détails sont dans la
[référence des outils](/features/tools#take-lanes).

## Contrôle en réseau {#network-control}

Contrôlez Ableton Live depuis un autre ordinateur de votre réseau local en
activant
[un seul réglage du périphérique](/installation/remote-access#local-networks).
Pour un contrôle entièrement à distance, utilisez des
[tunnels web](/installation/remote-access#web-tunnels).

## Small Model Mode {#small-model-mode}

Adapte Producer Pal aux modèles d'IA moins puissants en renvoyant des
[compétences](#skills) simplifiées et en retirant des schémas d'outils les
paramètres et outils avancés (par exemple
[Manage](/features/tools#ppal-manage)). C'est un travail de R&D en cours, qui
vise à rendre les [modèles locaux](/installation/choose-local) viables pour un
usage entièrement hors ligne, gratuit et privé. Activez-le dans
l'[onglet Setup du périphérique](/guide/device#behavior) (la valeur par défaut
que reprennent les clients MCP), dans les réglages de
l'[interface de chat](/guide/chat-ui), ou pour un seul client MCP avec
l'[option `--small-model-mode`](/guide/npx-cli#flags). Une requête peut aussi
[le remplacer](/guide/rest-api#per-request-small-model-mode). C'est aussi ce qui
réduit le plus le coût d'une conversation ; voir
[Optimisation](/guide/optimizing#small-model-mode) pour le compromis.

## Choisir les outils {#toolset}

Vous n'êtes pas obligé d'activer tous les outils. En retirer un supprime son
schéma _et_ la partie des [compétences](#skills) qui l'enseigne, donc un
ensemble d'outils plus restreint rend chaque conversation moins chère :
`read-only` seul réduit les schémas et les compétences d'environ 65 %. Cela vaut
la peine si vous n'utilisez jamais qu'une partie de Producer Pal, ou si vous
faites tourner un [petit modèle ou un modèle local](/installation/choose-local)
qui s'en sort mieux avec une courte liste d'outils. Voir
[Optimisation](/guide/optimizing) pour les chiffres et les autres leviers.

::: info Le compte des outils

Producer Pal a **22 outils** activés par défaut. Deux autres sont expérimentaux
et désactivés par défaut : [Direct Live API](/features/tools#ppal-live-api) et
[Subagent](#subagents). L'interface de chat les compte tous les 24, elle affiche
donc `22/24`. Les autres applications d'IA ne voient que les outils activés :
22, ou 23 avec Direct Live API activé. Subagent n'existe que dans l'interface de
chat.

:::

L'endroit où vous le réglez dépend du client :

- **[Interface de chat](/guide/chat-ui#tools)** : l'onglet Tools, par
  conversation et par [preset](/guide/chat-ui#presets).
- **Clients MCP via [`npx producer-pal`](/guide/npx-cli#toolset)** : les options
  `--tools` et `--disable-tools`. Lancez `npx producer-pal@latest --list-tools`
  pour voir les noms des groupes et les outils que votre périphérique propose
  actuellement.
- **[Claude Desktop](/installation/claude-desktop)** : les réglages **Tools** et
  **Disable tools** de l'extension.
- **[API REST](/guide/rest-api#per-request-toolset)** : l'en-tête
  `x-producer-pal-disabled-tools`, par requête. C'est aussi ce qu'envoie
  l'option `--disable-tools` de l'[Agent Skill](/guide/skills).

Tous ces réglages sont propres à chaque client : restreindre les outils d'un
client ne change rien pour l'interface de chat ni pour le reste, tout comme les
[en-têtes de notation et de small model mode](/guide/rest-api#per-request-settings)
qui l'accompagnent. Chacun des clients ci-dessus garde `ppal-connect`, puisque
c'est par lui que l'IA se connecte et reçoit les compétences. Seul l'en-tête
brut vous permet de le retirer.

## Sous-agents {#subagents}

Dans l'[interface de chat](/guide/chat-ui#subagents), l'IA peut confier une
tâche autonome à un assistant imbriqué qui travaille dans le même Set Live :
planifier l'arrangement d'un morceau, puis déléguer chaque partie et vérifier
les résultats. Les tâches indépendantes s'exécutent en parallèle, et on peut
donner une suite de travail à un sous-agent plutôt que de le remplacer par un
nouveau.

L'intérêt tient autant au coût et au contexte qu'à la vitesse : la transcription
d'un sous-agent n'entre jamais dans la conversation principale, seule sa réponse
finale y entre, et chaque sous-agent peut utiliser un modèle moins cher, avec
moins d'outils que l'assistant qui le dirige. C'est à cette association que
servent les [presets](/guide/chat-ui#presets) : un ensemble nommé de
fournisseur, modèle, outils et notation, dont l'un est désigné comme celui des
sous-agents. C'est expérimental et désactivé par défaut.

[Configurer les sous-agents →](/guide/chat-ui#subagents)

## Compétences {#skills}

L'[outil Connect](/features/tools#ppal-connect) renvoie un ensemble de
compétences qui apprend à l'IA à utiliser la
[notation](/features/midi-notation), les
[transformations](/features/midi-notation#transforms), les chemins de
périphériques et les autres conventions de Producer Pal. Il est envoyé aux
clients MCP externes dans le résultat de `ppal-connect` et utilisé par
l'[interface de chat](/guide/chat-ui) intégrée à chaque conversation.

Le texte exact dépend de la [notation](/features/midi-notation) active, du
[small model mode](#small-model-mode), des [outils](#toolset) activés, et de
l'exécution du [Remote Script](/guide/remote-script) et de l'activation de
[sample audio](/features/tools#sample-audio). Plutôt que de le reproduire ici :

- **Lisez-les** dans l'[onglet Skills](/guide/context#skills) de l'interface de
  chat → **Preview**, qui assemble le document complet pour n'importe quelle
  notation et taille de modèle, avec vos propres remplacements appliqués. Une ★
  marque la combinaison qu'utilisent vos réglages actuels, et un indicateur de
  taille montre ce qu'elle vous coûte par conversation.
- **Modifiez-les** : chaque fragment peut être remplacé ou retiré. Voir
  [Personnaliser les compétences](/guide/customizing-skills).
- **Parcourez la source** dans
  [`src/skills/`](https://github.com/adamjmurray/producer-pal/tree/main/src/skills)
  sur GitHub.

### Agent Skill (pour les agents de code) {#agent-skill}

À ne pas confondre avec les compétences ci-dessus : une
**[Agent Skill](/guide/skills)** est la convention portable `SKILL.md` que
partagent Claude Code, Codex CLI et Antigravity CLI. Producer Pal en fournit une
: un dossier prêt à l'emploi qui pilote l'[API REST](/guide/rest-api), pour
qu'un agent de code puisse contrôler Ableton Live sans aucun client MCP.

Elle reste une simple amorce plutôt qu'une copie des instructions : elle dit à
l'agent d'appeler d'abord [`ppal-connect`](/features/tools#ppal-connect), qui
renvoie le même ensemble de compétences que celui décrit plus haut. Les nouveaux
outils et les mises à jour des compétences arrivent automatiquement dans cette
réponse, donc le `SKILL.md` n'a jamais besoin de changer.

[Configurer l'Agent Skill →](/guide/skills)
