---
title: Contexte et mémoire
description:
  Apprenez à Producer Pal votre projet et vos goûts. Le fonctionnement du
  contexte de projet, du contexte global et de la mémoire, et comment les
  modifier.
sourceHash: "200b721ee320f17b"
---

# Contexte et mémoire {#context-memory}

Producer Pal retient des choses sur votre musique et sur vous en trois couches,
chacune disponible dans chaque conversation :

| Couche                 | Répond à                              | Stockage                                                                 |
| ---------------------- | ------------------------------------- | ------------------------------------------------------------------------ |
| **Contexte de projet** | Qu'est-ce que _ce_ Set Live ?         | Dans le périphérique Max for Live de ce projet ; il voyage avec le Set   |
| **Contexte global**    | Que voulez-vous toujours ?            | Sur votre ordinateur, dans `~/.producer-pal/context.md`                  |
| **Mémoire**            | Qu'est-ce que l'IA a appris de vous ? | Sur votre ordinateur, un fichier par fait dans `~/.producer-pal/memory/` |

`~` est votre dossier personnel, donc `~/.producer-pal` correspond à :

- **macOS** : `/Users/you/.producer-pal`
- **Windows** : `C:\Users\you\.producer-pal`

Ce dossier contient les fichiers de toutes les couches : vous pouvez l'ouvrir
pour les modifier ou les sauvegarder directement.

Vous écrivez le contexte de projet et le contexte global à la main. La mémoire
est le carnet de l'IA : elle y note des faits pendant que vous travaillez, et
vous pouvez les modifier. L'IA peut modifier les trois avec
[l'outil Context](/features/tools#ppal-context).

Les trois couches parviennent à tous les clients
([l'interface de chat](/guide/chat-ui) intégrée, les clients MCP externes comme
Claude Desktop, et [l'API REST](/guide/rest-api)), car elles accompagnent le
résultat de `ppal-connect`, quelle que soit la voie qui l'a appelé.

## L'éditeur de contexte {#the-context-editor}

L'éditeur a un onglet par couche, plus deux onglets pour personnaliser les
instructions données à l'IA. Ouvrez-le depuis :

- Le bouton **Context** dans l'en-tête de [l'interface de chat](/guide/chat-ui)
- Le bouton **Open Editor** dans [l'onglet Context](/guide/device#context-tab)
  du périphérique
- Le lien **Edit Context** à côté de l'outil Context dans les réglages Tools de
  l'interface de chat

Tous les onglets partagent la même interface : les modifications sont
**enregistrées automatiquement** pendant que vous tapez (l'en-tête affiche «
Saved »), un indicateur de taille donne le nombre de caractères et le coût
approximatif en tokens, et les boutons d'import (⬆) et d'export (⬇) lisent et
écrivent des fichiers markdown. Vous pouvez aussi glisser un fichier `.md` sur
l'éditeur. L'IA et l'éditeur restent synchronisés : si l'IA écrit alors qu'un
onglet est ouvert, un bandeau vous propose de recharger.

## Projet {#project}

<img src="/img/producer-pal-context-project.png" alt="Onglet Project" width="700"/>

Des notes sur le Set Live sur lequel vous travaillez : son genre et son tempo,
l'organisation de l'arrangement, le rôle de chaque piste, et les règles que vous
voulez voir respectées.

Le contexte de projet est enregistré dans le périphérique Producer Pal de ce
projet, il voyage donc avec le Set Live. Il est aussi copié dans un fichier de
votre dossier de projet Live, ce qui lui permet de survivre à la suppression ou
à la mise à jour du périphérique. C'est le même texte que celui de
[l'onglet Context](/guide/device#context-tab) du périphérique ; le périphérique
l'affiche dans une petite zone, l'éditeur lui donne de la place.

Cette copie est un fichier `Producer Pal Project Context.md` (un seul fichier,
partagé par tous les Sets du dossier), restauré la première fois que l'IA
utilise un outil sur un nouveau périphérique. C'est une sauvegarde, pas la
source de référence : en temps normal, vous n'y touchez jamais, et vous pouvez
le supprimer sans risque. (Contrairement aux deux couches ci-dessous, c'est le
seul fichier de contexte qui se trouve avec votre projet plutôt que dans
`~/.producer-pal`.) Voir
[quand une mise à jour peut encore le perdre](/support/known-issues#recent-project-context-can-be-lost-on-a-device-upgrade-pre-2-1-0-devices).

Limitez-le au projet, pas à vous. « Le kick reste en four-on-the-floor » a sa
place ici ; « Je travaille toujours en la mineur » va dans Global.

## Global {#global}

<img src="/img/producer-pal-context-global.png" alt="Onglet Global" width="700"/>

Des notes qui s'appliquent à tout ce que vous faites : les genres et tempos dans
lesquels vous travaillez, vos habitudes de production, les conventions que l'IA
doit respecter, et ce que vous ne voulez jamais qu'elle fasse.

Le contexte global est stocké sur votre ordinateur, il vous suit donc d'un
projet à l'autre, et un nouveau Set Live démarre avec vos préférences déjà en
place.

::: tip L'IA ne peut remplacer aucune des deux couches par sa seule modification

Quand l'IA modifie le contexte de projet ou le contexte global, elle réécrit le
document entier : un modèle qui n'enverrait que son nouveau fait remplacerait
donc tout le reste par celui-ci. Producer Pal ignore une écriture qui ne
conserve rien du contenu existant et demande à l'IA de renvoyer ce contenu avec
son ajout. C'est un garde-fou contre le remplacement complet, pas une
vérification de fusion : une écriture qui conserve une partie de vos notes et
supprime le reste passe quand même. Vider une couche volontairement reste
possible, depuis l'éditeur ou en demandant à l'IA de la vider.

:::

## Instructions {#instructions}

<img src="/img/producer-pal-context-instructions.png" alt="Onglet Instructions" width="700"/>

Le prompt système de l'interface de chat intégrée. Il est fourni avec une
version par défaut (affichée dans l'éditeur, avec sa taille) qui demande à l'IA
d'agir comme une assistante de composition musicale et d'utiliser ses outils
plutôt que de vous demander des détails qu'elle pourrait trouver elle-même.

Commencez simplement à taper pour l'adapter : la première modification crée à
partir de la version par défaut votre propre copie modifiable, et le bouton
corbeille revient à la version par défaut. Seule l'interface de chat intégrée
l'utilise. Les applications externes comme Claude Desktop ou Claude Code
apportent leur propre prompt système.

::: warning Ceci remplace, n'ajoute pas

Les instructions personnalisées remplacent entièrement celles par défaut. Si
vous voulez que l'IA continue de se comporter comme l'assistante de Producer
Pal, modifiez la version par défaut plutôt que de la vider et de repartir d'une
page blanche. Pour _ajouter_ une préférence, utilisez plutôt le contexte global.
C'est à ça qu'il sert.

:::

## Skills {#skills}

<img src="/img/producer-pal-context-skills.png" alt="Onglet Skills" width="700"/>

Les **Producer Pal Skills** sont les instructions que l'IA reçoit quand elle se
connecte : comment écrire des notes, modifier des clips, construire des
instruments et chercher dans votre bibliothèque. L'onglet Skills vous permet de
remplacer n'importe quel fragment de ces instructions, ou d'en retirer un
entièrement. La liste déroulante sélectionne un fragment ; chacun y figure sous
son nom de fichier, le même nom qu'utilise une ligne `@include`, ainsi que le
fichier dans lequel votre version est enregistrée ; le titre du fragment et une
explication d'une ligne se trouvent à côté. Chaque fragment s'ouvre sur la
version par défaut de Producer Pal, et taper dedans crée à partir de celle-ci
votre propre version. La case **Include** à côté de la liste déroulante retire
ce fragment de ce que reçoit l'IA, en conservant votre version pour le jour où
vous la réactivez.

Les fragments personnalisés sont marqués ✎ dans la liste déroulante, ✕ s'ils
sont désactivés, et ⚠ si la version intégrée a changé dans une version plus
récente de Producer Pal depuis que vous l'avez personnalisée (votre version
s'applique toujours ; la marque vous indique seulement qu'elle est en retard). ⚠
marque aussi un fragment dont le fichier ne peut pas être lu (ouvrez-le pour
savoir pourquoi), et une ancienne version personnalisée qui répète un texte que
Producer Pal envoie désormais dans un fragment séparé, si bien que l'IA le lit
deux fois (ouvrez-le pour savoir comment corriger cela).

Une fois un fragment personnalisé, **Show default** affiche la version intégrée
à côté de la vôtre pour que vous voyiez ce que vous avez changé :

<img src="/img/producer-pal-context-skills-customized.png" alt="Un fragment de skills personnalisé" width="700"/>

- **Your override** (à gauche) est modifiable et s'enregistre automatiquement
- **Default** (à droite) est la version intégrée, avec **Copy** pour copier son
  texte et **Hide** pour revenir à une seule colonne
- Le bouton corbeille à côté de « Your override » réinitialise le fragment en
  supprimant votre version

Le bouton en forme d'œil au bout de la rangée de commandes montre ce que l'IA
reçoit réellement : le document complet assemblé pour une notation et une taille
de modèle données, avec vos versions personnalisées appliquées. Le fragment de
bibliothèque personnalisé ci-dessus apparaît ici à sa place, exactement là où il
est inséré :

<img src="/img/producer-pal-context-skills-preview.png" alt="Aperçu des skills" width="700"/>

Le badge ★ marque la combinaison utilisée par vos réglages actuels, et
l'indicateur de taille montre pourquoi élaguer compte : tout ce qui figure ici
est envoyé à chaque conversation. **Enabled tools only** retire les sections
qu'aucun des outils activés n'utiliserait, ce que reçoit une nouvelle
conversation ; décochez-la pour lire une section dont les outils sont
actuellement désactivés. Le bouton `< >` revient à l'édition.

Voir [Personnaliser les Skills](/guide/customizing-skills) pour savoir comment
les fragments s'articulent, et comment retirer des domaines entiers que vous
n'utilisez jamais.

## Mémoire {#memory}

<img src="/img/producer-pal-context-memory.png" alt="Onglet Memory" width="700"/>

La mémoire est le carnet de l'IA à votre sujet, conservé d'un projet à l'autre.
Là où le contexte global est un bloc de texte que vous écrivez, la mémoire est
une liste de petits faits que l'IA écrit au fur et à mesure qu'elle les apprend
(« vous ne voulez jamais de charleys quantifiés de façon rigide »), stockés à
raison d'un fichier par fait.

Chaque entrée comporte trois parties :

- **Name** : un identifiant court, qui est aussi le nom du fichier dans
  `~/.producer-pal/memory/`
- **Description** : une ligne qui aide à s'en souvenir
- **Memory** : le fait lui-même

Seuls les **noms et descriptions** sont envoyés à l'IA à chaque conversation,
sous forme d'index. Elle ne lit une entrée complète que lorsque la description
laisse penser qu'elle est pertinente. C'est ce qui garde une mémoire croissante
peu coûteuse : cent faits coûtent cent lignes, pas cent contenus complets.

::: tip Écrivez les descriptions comme des accroches, pas comme des titres

La description est la _seule_ chose que l'IA voit toujours : elle doit donc dire
quand le souvenir compte. « N'aime pas les charleys quantifiés de façon rigide ;
veut du swing » mérite une consultation. « Trucs de charley », non.

:::

Utilisez **New memory** pour ajouter une entrée vous-même, cliquez sur une
entrée pour la modifier, et utilisez le bouton corbeille pour la supprimer.
Renommer une entrée renomme son fichier.

::: details La mémoire en mode petit modèle

[Le mode petit modèle](/features#small-model-mode) désactive la mémoire :
l'index n'est pas envoyé, et l'IA ne peut lire et écrire que le contexte de
projet et le contexte global. Les petits modèles s'en sortent mieux avec moins
d'éléments, et l'étape de chargement à la demande de la mémoire est une étape
qu'ils ont tendance à sauter.

:::

## Ce que voit l'IA quand elle se connecte {#what-ai-sees-when-it-connects}

À la connexion, les trois couches sont jointes au résultat dans cet ordre :
votre contexte de projet, puis votre contexte global, puis l'index de la
mémoire. Les Skills et les couches de contexte sont tous envoyés dès le début
(tout comme votre instruction système personnalisée, dans l'interface de chat
intégrée) : si une conversation a commencé avant votre modification, lancez une
**nouvelle conversation** pour que le changement prenne effet.

Pour empêcher l'IA de lire une couche, videz-la. Pour l'empêcher d'_écrire_ dans
l'une d'elles, désactivez l'outil Context (la case **Context** dans les
[réglages Tools](/guide/chat-ui#tools) de l'interface de chat ; les autres
clients MCP ont leur propre façon de désactiver un outil).
