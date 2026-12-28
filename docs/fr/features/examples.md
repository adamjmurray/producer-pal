---
title: Exemples d'utilisation de l'IA pour Ableton Live
description:
  Que dire à Producer Pal. Exemples de prompts pour explorer votre Set Live,
  créer des pistes, éditer le MIDI, arranger et travailler avec des samples.
sourceHash: "71ac01684aec6137"
---

# Exemples d'utilisation {#usage-examples}

Producer Pal est un assistant pour le Set Live sur lequel vous travaillez déjà.
Il peut écrire du MIDI à partir de rien, mais c'est la plus petite partie de ce
qu'il fait. Il lit aussi votre Set, configure des pistes et des périphériques,
modifie ce qui existe déjà, arrange des clips et trouve des samples.

Voici quoi dire, une fois que vous avez [installé Producer Pal](/installation) :

## Pour commencer {#start-here}

### Se connecter à Ableton {#connect-to-ableton}

Commencez une conversation par exemple ainsi :

> connecte-toi à Ableton

Si Ableton Live ou le périphérique Max for Live Producer Pal ne tourne pas, l'IA
vous le dira. Une fois qu'il tourne, dites « réessaie » ou commencez une
nouvelle conversation.

### Découvrir ce qu'il sait faire {#see-what-it-can-do}

Laissez l'IA vous le dire elle-même :

> qu'est-ce que tu peux faire avec tes outils Ableton Live ? Donne-moi tout

### Explorer votre Set {#look-around-your-set}

Rien n'est généré ici. Producer Pal se contente de lire :

> qu'y a-t-il dans mon Set Live ?

> quels périphériques sont sur la piste de basse, et comment sont-ils réglés ?

> quels clips sont dans la scène 3 ?

### Laisser l'IA configurer Producer Pal {#let-the-ai-set-up-producer-pal}

Si vous vous connectez avec `npx producer-pal` ou l'extension Claude Desktop,
l'IA peut installer le [Remote Script](/guide/remote-script) pour vous :

> connecte-toi à Ableton et configure Producer Pal pour moi

Elle demande avant d'ajouter le périphérique à votre Set Live, et vous devrez
redémarrer Live et choisir **Producer Pal** comme Surface de contrôle. Voir
[Remote Script](/guide/remote-script#install-by-asking-the-ai).

## Définir le contexte du projet {#set-up-project-context}

C'est ce que vous pouvez faire de plus utile, et le plus facile à oublier.
Producer Pal retient les choses sur [trois niveaux](/guide/context) : le
**contexte du projet** (ce qu'est ce Set), le **contexte global** (ce que vous
voulez toujours) et la **mémoire** (ce que l'IA a appris sur vous). Les deux
contextes sont envoyés à chaque conversation, avec un index des mémoires, que
l'IA lit en entier quand elles sont pertinentes. Ainsi l'IA connaît votre projet
dès le départ au lieu de poser des questions.

Vous pouvez les écrire à la main dans
l'[éditeur de contexte](/guide/context#the-context-editor), ou simplement le
dire à l'IA :

> enregistre ceci dans le contexte du projet : ce morceau est un neurofunk à 140
> bpm en fa mineur. « Reese » est la piste de basse principale et son patch ne
> doit jamais être redéclenché en milieu de phrase. Garde l'intro dépouillée.

> ajoute au contexte du projet : l'arrangement est intro (1-16), drop (17-48),
> breakdown (49-64)

Le contexte du projet voyage avec le Set Live. Il est stocké dans le
périphérique, donc il est là quand vous rouvrez le projet le lendemain.

Pour ce qui vaut pour tout ce que vous faites, utilisez plutôt le contexte
global :

> retiens globalement : je travaille en boucles de 4 mesures, je déteste les
> charleys quantifiés au cordeau, et je ne veux jamais que tu touches à ma
> chaîne master

Puis dans une nouvelle conversation, quelques jours plus tard :

> que sais-tu de ce projet ?

::: tip Projet ou global

« Le kick reste en four-on-the-floor dans ce morceau » relève du contexte du
projet. « Je travaille toujours en la mineur » relève du global. Si vous le
voudriez aussi dans votre prochain Set, c'est global.

:::

L'IA écrit aussi d'elle-même des entrées de [mémoire](/guide/context#memory) à
mesure qu'elle repère vos préférences, et vous pouvez le lui demander :

> retiens que j'aime doubler mes caisses claires avec un clap environ 10 ms plus
> tard

## Créer des pistes et des périphériques {#build-tracks-and-devices}

Montez une chaîne de signal en conversant :

> crée une piste MIDI appelée « Lead synthé »

> ajoute-lui un instrument Wavetable

> règle la fréquence de coupure du filtre à 800 Hz et ajoute un Echo après

> désactive cette piste et passe sa couleur en violet

Producer Pal connaît les périphériques natifs de Live, y compris des
[contrôles propres à certains périphériques](/features/tools#ppal-update-device)
pour Drift, Wavetable, Simpler, Meld, Compressor, EQ Eight, Hybrid Reverb, Roar
et Spectral Resonator.

## Travailler avec des samples {#work-with-samples}

Parcourez et utilisez l'audio de votre bibliothèque :

> montre-moi les samples de batterie disponibles

> trouve-moi une boucle de Rhodes

> crée un clip audio avec ce sample de kick sur la piste Batterie

> monte-le de 5 demi-tons et mets-le en boucle

## Modifier ce que vous avez déjà {#edit-what-you-already-have}

L'essentiel du travail ne consiste pas à générer une partie, mais à corriger
celle qui existe. Tous ces exemples agissent sur du MIDI existant, à l'aide des
[transformations](/features/midi-notation#transforms) :

**Groove et timing :**

> ajoute du swing aux charleys fermés

> c'est un peu trop, réduis le swing

> quantifie les charleys sur la grille en doubles croches, mais ne touche pas au
> kick

**Dynamique :**

> ajoute un crescendo aux charleys sur les deux derniers temps de la dernière
> mesure

> rends les vélocités de la caisse claire légèrement aléatoires

> applique un LFO de vélocité aux charleys

**Articulation :**

> divise par deux la durée de toutes les notes

> applique un legato à la mélodie

Ils fonctionnent sur n'importe quel clip MIDI (batterie, mélodies, accords) et
peuvent cibler des notes par hauteur ou par plage temporelle.

## Automatiser {#automate}

Nécessite le [Remote Script](/guide/remote-script). L'écriture d'automation
nécessite Live 12.4 ou plus récent. Plus de détails dans
[Automation de clip](/guide/automation).

> fais monter le volume du clip de pad en fondu sur les quatre premières mesures

> fais monter la fréquence de l'Auto Filter sur le clip de basse en balayage sur
> les huit mesures

> lis l'automation du clip de la piste 2, scène 1

## Annuler et rétablir {#undo-and-redo}

Nécessite le [Remote Script](/guide/remote-script). Presque chaque demande
correspond à une étape d'annulation dans Live
([quelques-unes en font deux](/support/known-issues#undo-redo-behavior)) :

> annule ça

> annule les trois dernières choses que tu as faites

> en fait, rétablis-le

L'historique de Live inclut vos propres modifications, donc une annulation peut
défaire quelque chose que vous avez fait.

## Convertir l'audio en MIDI {#turn-audio-into-midi}

Nécessite le [Remote Script](/guide/remote-script). Live détecte les notes et
les place sur une nouvelle piste MIDI :

> convertis la boucle de batterie en MIDI

> transforme le clip vocal en mélodie sur une nouvelle piste MIDI

> convertis le sample d'accords de la piste 3 en harmonie

## Arranger {#arrange}

Construisez la structure du morceau dans l'écran Arrangement :

> copie la boucle de batterie de l'écran Session dans l'arrangement à la mesure
> 17 et répète-la jusqu'à la mesure 48

> duplique ce clip à la mesure 13

> coupe le clip à la mesure 9

> ajoute un locator appelé « drop » à la mesure 17

Producer Pal fonctionne dans l'écran Session comme dans l'écran Arrangement.
Utilisez Session pour jammer et trouver des idées, puis passez à Arrangement
pour la structure du morceau, ou commencez directement dans Arrangement si vous
préférez.

## Générer des parties {#generate-parts}

Quand vous voulez que l'IA écrive du MIDI, soyez précis. Mieux vous décrivez ce
que vous voulez, meilleur est le résultat :

> dans la piste d'accords, génère une progression de 4 accords en rondes

> génère une ligne de basse qui accompagne cette progression d'accords

> j'aime bien, fais quelques variations

> c'est assez répétitif, tu peux ajouter des fills de batterie sur les derniers
> temps ?

Définissez une gamme et une tonalité dans votre Set Live et Producer Pal les
respecte en générant accords, basses et mélodies, ou dites-lui simplement quelle
gamme utiliser.

### Développement mélodique {#melodic-development}

Construisez des variations à partir d'une idée simple grâce à une transposition
qui tient compte de la gamme :

> étends la mélodie de 2 mesures en une mélodie de 8 mesures en copiant les
> mesures, pour que chaque répétition puisse être modifiée séparément

> dans les 3e et 4e mesures, monte les hauteurs d'un degré de la gamme. Dans les
> 5e et 6e, monte de trois degrés, et monte la dernière répétition de quatre
> degrés

On obtient une mélodie qui monte dans la gamme au fil des répétitions, une façon
courante de créer de la tension et une courbe dans une phrase.

### Superposer plusieurs motifs sur un même instrument {#layering-multiple-patterns-on-one-instrument}

Vous pouvez router plusieurs pistes MIDI vers le même instrument, pour des
motifs complexes ou polyrythmiques :

- **Batterie en couches** : créez un motif de kick, dites « superpose une autre
  piste sur la batterie », ajoutez-y des caisses claires, puis une autre couche
  pour les charleys. Lancez différentes combinaisons de clips pour des
  arrangements dynamiques.
- **Polyrythmies** : créez un motif de 3 mesures, superposez-lui une autre
  piste, et demandez un clip de 4 mesures dans la nouvelle piste. Les deux se
  déphasent et se retrouvent toutes les 12 mesures.

## Travailler dans un Set complet {#work-in-a-full-set}

Dans un Set qui contient déjà beaucoup de choses, dites où vont les nouvelles
parties et à quoi ne pas toucher.

### Remixer autour de stems {#remix-around-stems}

Placez d'abord les stems du morceau sur leurs propres pistes audio :

> construis une nouvelle version du refrain autour du stem vocal. mets une
> nouvelle batterie et une nouvelle basse en dessous, sur de nouvelles pistes

L'IA peut copier des sections des stems à de nouveaux endroits, les transposer
et écrire du MIDI autour. Producer Pal ne sépare pas un morceau en stems et ne
détecte ni la tonalité ni le tempo à partir de l'audio : importez donc les stems
vous-même et donnez-lui les deux, ou réglez-les dans votre Set.

### Ajouter une partie dans un groupe {#add-a-part-inside-a-group}

> ajoute une nouvelle piste MIDI pour une sub-basse dans mon groupe de basse

La nouvelle piste est insérée avant une piste déjà présente dans le groupe, elle
ne peut donc pas être la dernière du groupe. Producer Pal
[ne peut pas déplacer des pistes existantes dans un groupe](/features/limitations#tracks-can-t-be-grouped-or-ungrouped).

### Essayer deux versions côte à côte {#try-two-versions-side-by-side}

> fais une copie de ma piste vocale sans ses clips, mets-y une version découpée,
> et désactive la copie

L'original garde la voix complète. La copie garde les périphériques de la piste,
et la copie d'une piste groupée reste dans le groupe. Passez de l'une à l'autre
avec les boutons d'activation des pistes.

### Créer une transition à un locator {#build-a-transition-at-a-locator}

Ajoutez un locator là où la transition doit commencer, puis utilisez son nom :

> à partir du locator appelé « transition », construis une transition de 8
> mesures vers la section suivante sur de nouvelles pistes, avec des morceaux de
> la voix

Un nom de locator peut remplacer un numéro de mesure. Indiquez la durée voulue,
sinon elle risque d'être plus longue que prévu. Dans un Set qui change de
métrique,
[les positions dans l'arrangement sont fausses](/features/limitations#time-signature-changes-aren-t-visible).

### Répartir le travail entre agents {#split-the-work-between-agents}

> il nous faut une deuxième version de ce morceau. confie la batterie, la
> musique et les voix chacune à un agent séparé, chacune sur ses propres pistes

Il faut pour cela une application d'IA capable de faire tourner plusieurs agents
à la fois, comme un agent de code, ou les [Subagents](/features#subagents)
expérimentaux de l'interface de chat. Producer Pal applique leurs modifications
une par une, donc une grosse modification fait attendre les autres. Ajouter une
piste décale la position des pistes qui la suivent, donc faites créer les
nouvelles pistes avant de répartir le travail.

## Conseils {#tips}

**Gardez toujours des sauvegardes et enregistrez souvent.** Ne lâchez pas l'IA
sur un morceau sérieux auquel vous tenez sans en avoir enregistré une copie de
sauvegarde. Producer Pal peut écraser et supprimer des choses. Si vous avancez
bien, enregistrez avant de tout perdre.

**Gardez la fenêtre de contexte petite.** Commencez de nouvelles conversations
quand une discussion s'allonge (dites simplement « connecte-toi à Ableton » à
nouveau), et placez tout ce qui mérite d'être gardé dans le
[contexte du projet ou la mémoire](/guide/context) pour qu'une nouvelle
conversation commence informée au lieu de tout réexpliquer.

**Utilisez le raisonnement avec parcimonie.** Pour des tâches particulièrement
complexes, « extended thinking » ou « high reasoning effort » peut aider, mais
c'est généralement excessif et consomme plus vite vos limites d'utilisation.

Pour la référence complète des fonctionnalités, voir la
[page Fonctionnalités](/features), et pour les contraintes connues, voir
[Limitations](/features/limitations).
