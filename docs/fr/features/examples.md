---
title: Exemples d'utilisation
description:
  Que dire à Producer Pal. Exemples de prompts pour explorer votre Set Live,
  créer des pistes, éditer le MIDI, arranger et travailler avec des samples.
sourceHash: "207afb0e922df41e"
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

> connect to ableton

Si Ableton Live ou le périphérique Max for Live Producer Pal ne tourne pas, l'IA
vous le dira. Une fois qu'il tourne, dites « try again » ou commencez une
nouvelle conversation.

### Découvrir ce qu'il sait faire {#see-what-it-can-do}

Laissez l'IA vous le dire elle-même :

> what are all the things you can do with your Ableton Live tools?

### Explorer votre Set {#look-around-your-set}

Rien n'est généré ici. Producer Pal se contente de lire :

> what's in my Live Set?

> what devices are on the bass track, and how are they set?

> which clips are in scene 3?

### Laisser l'IA configurer Producer Pal {#let-the-ai-set-up-producer-pal}

Si vous vous connectez avec `npx producer-pal` ou l'extension Claude Desktop,
l'IA peut installer le [Remote Script](/guide/remote-script) pour vous :

> connect to ableton and set up Producer Pal for me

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

> save this to the project context: this track is a 140bpm neurofunk tune in F
> minor. "Reese" is the main bass track and its patch should never be
> retriggered mid-phrase. Keep the intro sparse.

> add to the project context: the arrangement is intro (1-16), drop (17-48),
> breakdown (49-64)

Le contexte du projet voyage avec le Set Live. Il est stocké dans le
périphérique, donc il est là quand vous rouvrez le projet le lendemain.

Pour ce qui vaut pour tout ce que vous faites, utilisez plutôt le contexte
global :

> remember globally: I work in 4-bar loops, I hate hard-quantized hi-hats, and I
> never want you to touch my master chain

Puis dans une nouvelle conversation, quelques jours plus tard :

> what do you know about this project?

::: tip Projet ou global

« Le kick reste en four-on-the-floor dans ce morceau » relève du contexte du
projet. « Je travaille toujours en la mineur » relève du global. Si vous le
voudriez aussi dans votre prochain Set, c'est global.

:::

L'IA écrit aussi d'elle-même des entrées de [mémoire](/guide/context#memory) à
mesure qu'elle repère vos préférences, et vous pouvez le lui demander :

> remember that I like my snares layered with a clap about 10ms late

## Créer des pistes et des périphériques {#build-tracks-and-devices}

Montez une chaîne de signal en conversant :

> create a MIDI track called "Synth Lead"

> add a Wavetable instrument to it

> set the filter cutoff to 800 Hz and add an Echo after it

> mute that track and set its color to purple

Producer Pal connaît les périphériques natifs de Live, y compris des
[contrôles propres à certains périphériques](/features/tools#ppal-update-device)
pour Drift, Wavetable, Simpler, Meld, Compressor, EQ Eight, Hybrid Reverb, Roar
et Spectral Resonator.

## Travailler avec des samples {#work-with-samples}

Parcourez et utilisez l'audio de votre bibliothèque :

> show me available drum samples

> find me a rhodes loop

> create an audio clip using that kick sample on the Drums track

> pitch shift it up 5 semitones and loop it

## Modifier ce que vous avez déjà {#edit-what-you-already-have}

L'essentiel du travail ne consiste pas à générer une partie, mais à corriger
celle qui existe. Tous ces exemples agissent sur du MIDI existant, à l'aide des
[transformations](/features/midi-notation#transforms) :

**Groove et timing :**

> add swing to the closed hats

> that's a little too much, lower the amount of swing

> quantize the hats to the 16th note grid, but leave the kick alone

**Dynamique :**

> add a crescendo to the hats in the last two beats of the last bar

> slightly randomize the snare velocities

> apply a velocity LFO to the hats

**Articulation :**

> cut all the note durations in half

> apply legato to the melody

Ils fonctionnent sur n'importe quel clip MIDI (batterie, mélodies, accords) et
peuvent cibler des notes par hauteur ou par plage temporelle.

## Automatiser {#automate}

Nécessite le [Remote Script](/guide/remote-script). L'écriture d'automation
nécessite Live 12.4 ou plus récent. Plus de détails dans
[Clip Automation](/guide/automation).

> fade the volume of the pad clip in over the first four bars

> sweep the Auto Filter's frequency on the bass clip up across all eight bars

> read the automation on the clip in track 2, scene 1

## Annuler et réappliquer {#undo-and-redo}

Nécessite le [Remote Script](/guide/remote-script). Presque chaque demande
correspond à une étape d'annulation dans Live
([quelques-unes en font deux](/support/known-issues#undo-redo-behavior)) :

> undo that

> undo the last three things you did

> actually, redo it

L'historique de Live inclut vos propres modifications, donc une annulation peut
défaire quelque chose que vous avez fait.

## Convertir l'audio en MIDI {#turn-audio-into-midi}

Nécessite le [Remote Script](/guide/remote-script). Live détecte les notes et
les place sur une nouvelle piste MIDI :

> convert the drum loop to MIDI

> turn the vocal clip into a melody on a new MIDI track

> convert the chord sample on track 3 to harmony

## Arranger {#arrange}

Construisez la structure du morceau dans l'écran Arrangement :

> copy the session drum loop to the arrangement at bar 17 and repeat it to bar
> 48

> duplicate that clip to bar 13

> split the clip at bar 9

> add a locator called "drop" at bar 17

Producer Pal fonctionne dans l'écran Session comme dans l'écran Arrangement.
Utilisez Session pour jammer et trouver des idées, puis passez à Arrangement
pour la structure du morceau, ou commencez directement dans Arrangement si vous
préférez.

## Générer des parties {#generate-parts}

Quand vous voulez que l'IA écrive du MIDI, soyez précis. Mieux vous décrivez ce
que vous voulez, meilleur est le résultat :

> in the chords track, generate a 4-chord progression of whole notes

> generate a bassline to go along with that chord progression

> I like that, make some variations

> it's pretty repetitive, can you add some drum fills on the last few beats?

Définissez une gamme et une tonalité dans votre Set Live et Producer Pal les
respecte en générant accords, basses et mélodies, ou dites-lui simplement quelle
gamme utiliser.

### Développement mélodique {#melodic-development}

Construisez des variations à partir d'une idée simple grâce à une transposition
qui tient compte de la gamme :

> extend the 2-bar melody into an 8-bar melody by copying the bars so each
> repetition can be edited independently

> in the 3rd and 4th bar, raise the pitches by one scale step. In the 5th and
> 6th, raise by three scale steps, and raise the final repetition by four scale
> steps

On obtient une mélodie qui monte dans la gamme au fil des répétitions, une façon
courante de créer de la tension et une courbe dans une phrase.

### Superposer plusieurs motifs sur un même instrument {#layering-multiple-patterns-on-one-instrument}

Vous pouvez router plusieurs pistes MIDI vers le même instrument, pour des
motifs complexes ou polyrythmiques :

- **Batterie en couches** : créez un motif de kick, dites « layer another track
  onto the drums », ajoutez-y des snares, puis une autre couche pour les hats.
  Lancez différentes combinaisons de clips pour des arrangements dynamiques.
- **Polyrythmies** : créez un motif de 3 mesures, superposez-lui une autre
  piste, et demandez un clip de 4 mesures dans la nouvelle piste. Les deux se
  déphasent et se retrouvent toutes les 12 mesures.

## Travailler dans un Set complet {#work-in-a-full-set}

Dans un Set qui contient déjà beaucoup de choses, dites où vont les nouvelles
parties et à quoi ne pas toucher.

### Remixer autour de stems {#remix-around-stems}

Placez d'abord les stems du morceau sur leurs propres pistes audio :

> build a new version of the chorus around the vocal stem. put new drums and
> bass under it, on new tracks

L'IA peut copier des sections des stems à de nouveaux endroits, les transposer
et écrire du MIDI autour. Producer Pal ne sépare pas un morceau en stems et ne
détecte ni la tonalité ni le tempo à partir de l'audio : importez donc les stems
vous-même et donnez-lui les deux, ou réglez-les dans votre Set.

### Ajouter une partie dans un groupe {#add-a-part-inside-a-group}

> add a new MIDI track for a sub bass inside my bass group

La nouvelle piste est insérée avant une piste déjà présente dans le groupe, elle
ne peut donc pas être la dernière du groupe. Producer Pal
[ne peut pas déplacer des pistes existantes dans un groupe](/features/limitations#tracks-can-t-be-grouped-or-ungrouped).

### Essayer deux versions côte à côte {#try-two-versions-side-by-side}

> make a copy of my vocal track without its clips, put a chopped version on it,
> and mute the copy

L'original garde la voix complète. La copie garde les périphériques de la piste,
et la copie d'une piste groupée reste dans le groupe. Passez de l'une à l'autre
avec les boutons d'activation des pistes.

### Créer une transition à un locator {#build-a-transition-at-a-locator}

Ajoutez un locator là où la transition doit commencer, puis utilisez son nom :

> starting at the locator called "transition", build an 8-bar transition into
> the next section on new tracks, using pieces of the vocal

Un nom de locator peut remplacer un numéro de mesure. Indiquez la durée voulue,
sinon elle risque d'être plus longue que prévu. Dans un Set qui change de
métrique,
[les positions dans l'arrangement sont fausses](/features/limitations#time-signature-changes-aren-t-visible).

### Répartir le travail entre agents {#split-the-work-between-agents}

> we need a second version of this song. give drums, music and vocals each to a
> separate agent, each on its own tracks

Il faut pour cela une app d'IA capable de faire tourner plusieurs agents à la
fois, comme un agent de code, ou les [Subagents](/features#subagents)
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
quand une discussion s'allonge (dites simplement « connect to ableton » à
nouveau), et placez tout ce qui mérite d'être gardé dans le
[contexte du projet ou la mémoire](/guide/context) pour qu'une nouvelle
conversation commence informée au lieu de tout réexpliquer.

**Utilisez le raisonnement avec parcimonie.** Pour des tâches particulièrement
complexes, « extended thinking » ou « high reasoning effort » peut aider, mais
c'est généralement excessif et consomme plus vite vos limites d'utilisation.

Pour la référence complète des fonctionnalités, voir la
[page Fonctionnalités](/features), et pour les contraintes connues, voir
[Limitations](/features/limitations).
