---
description:
  Bugs connus de Producer Pal pour Ableton Live, avec des contournements quand
  il y en a. Annulation, recherche dans la bibliothèque, réglages des plug-ins,
  etc.
sourceHash: "268819fb125fdae5"
---

# Problèmes connus {#known-issues}

Bugs connus et points encore imparfaits.

::: tip Vous cherchez ce que Producer Pal ne peut pas faire ?

Les enveloppes de clip perdues lors de certains déplacements, le fonctionnement
interne des plug-ins VST/AU, la reconnaissance ou la génération d'audio, et les
correspondances de hauteurs des batteries relèvent des
**[Limitations](/features/limitations)** : ce sont des limites de conception
plutôt que des bugs, elles ne sont donc pas listées ici.

:::

## Comportement d'annulation et de rétablissement {#undo-redo-behavior}

Avec le [Remote Script](/guide/remote-script) installé, chaque appel d'outil de
Producer Pal qui modifie le Set est une étape d'annulation distincte : Cmd+Z /
Ctrl+Z les annule donc une par une. Un seul message à l'IA peut entraîner
plusieurs appels d'outils, et donc plusieurs annulations. L'IA peut aussi
annuler et rétablir pour vous (l'outil [Manage](/features/tools#ppal-manage)).
Elle utilise alors l'historique de Live, qui contient aussi vos modifications
dans Live : une annulation peut donc défaire quelque chose que vous avez fait.

Quelques appels d'outils font deux étapes d'annulation, car Live ne fusionne pas
les changements :

- Convertir une piste ou un pad de batterie (en Drum Rack, en piste à part
  entière, ou un Simpler découpé en Drum Rack) dans un appel qui modifie aussi
  autre chose, comme un nom. Cela fait deux étapes pour chaque élément converti.
- Modifier un paramètre d'un [plug-in hébergé](/guide/plugins) qui occupe l'un
  des emplacements d'automation du wrapper.

Sans le Remote Script, Live regroupe toutes les modifications faites via la Live
API en une seule étape d'annulation jusqu'à ce que vous interagissiez avec
l'interface de Live (clic, saisie, etc.). Si vous faites plusieurs demandes à
Producer Pal sans cliquer dans Live entre elles, Cmd+Z / Ctrl+Z peut donc tout
annuler d'un coup. À l'inverse, les opérations plus lourdes peuvent être
réparties sur plusieurs étapes d'annulation, et vous devrez peut-être annuler
plusieurs fois. Cela vient du modèle d'annulation de Live tel que l'expose la
Live API.

**Contournement :** installez le Remote Script. Sans lui, enregistrez votre Set
Live avant les gros changements, et cliquez quelque part dans l'interface de
Live entre les demandes si vous voulez des étapes d'annulation séparées.

## Le contexte récent du projet peut être perdu lors d'une mise à jour du périphérique (versions antérieures à 2.1.0) {#recent-project-context-can-be-lost-on-a-device-upgrade-pre-2-1-0-devices}

Votre **contexte du projet** est stocké dans le périphérique Producer Pal : il
suit donc votre Set Live. Un `.amxd` plus récent démarre comme un périphérique
neuf et vide, et une mise à jour le faisait donc perdre. La version 2.1.0
corrige cela avec une sauvegarde : `Producer Pal Project Context.md`, enregistré
dans le dossier de votre projet Live. Un seul fichier, partagé par tous les Sets
qu'il contient. Il est restauré automatiquement la première fois que l'IA
utilise un outil après la mise à jour. Mettre à jour le périphérique via l'IA
(l'outil [Manage](/features/tools#ppal-manage)) le remplace sur place et
conserve le contexte.

**Une mise à jour depuis un périphérique antérieur à 2.1.0 n'a rien à
restaurer.** Ces périphériques n'écrivaient jamais la sauvegarde. Copiez le
contexte depuis l'ancien périphérique avant de le remplacer.

La sauvegarde est (ré)écrite chaque fois que le contexte change via un appel
d'outil de Producer Pal, un chat, ou une modification dans le périphérique ou
l'interface de chat. Depuis la 2.1.0, une séquence bien précise peut encore
laisser le contexte le plus récent sans sauvegarde :

1. Modifiez le contexte du projet,
2. enregistrez le Set pour la **première fois**, ou faites **Save As** vers un
   nouveau dossier de projet, puis
3. remplacez plus tard le périphérique par une version plus récente, sans aucune
   activité de Producer Pal entre-temps.

La sauvegarde se trouve dans le dossier du projet, et c'est ce premier
enregistrement qui crée le dossier. Un périphérique Max for Live n'a aucun moyen
fiable de savoir quand le Set Live est enregistré. Producer Pal ne peut donc
écrire la sauvegarde que lorsqu'il est déjà en train d'agir (appel d'outil, chat
ou modification du contexte). Si rien ne touche au contexte après ce premier
enregistrement, aucune sauvegarde n'y a encore été écrite.

**Par précaution :** après l'enregistrement et avant la mise à jour, utilisez
Producer Pal une fois. N'importe quel chat, appel d'outil ou modification du
contexte écrit la sauvegarde.

**Juste après une mise à jour, la zone du contexte semble vide.** La
restauration a lieu la première fois que l'IA utilise un outil : tant que vous
n'avez pas lancé de chat, la zone reste donc vide. Lancez le chat et vos notes
reviennent. Si vous tapez dans la zone vide avant cela, ce que vous tapez est
conservé, mais la sauvegarde n'est pas touchée jusqu'au prochain chargement du
périphérique.

**Si le contexte disparaît malgré tout après une mise à jour :** copiez-le
depuis l'ancien périphérique avant de le supprimer, ou ouvrez l'une des
sauvegardes automatiques du projet faites par Live (Live en conserve plusieurs).

## La recherche dans la bibliothèque ne trouve pas les nouveaux plug-ins et samples {#library-search-misses-new-plug-ins-and-samples}

Live enregistre les nouvelles entrées de la bibliothèque, comme un sample que
vous venez d'ajouter, à un endroit que Producer Pal ne peut lire qu'une fois
Live quitté. D'ici là, `ppal-library` ne les trouve pas, même si le navigateur
de Live les affiche. Demander un plug-in par son nom le charge quand même.

Les plug-ins font exception quand le [Remote Script](/guide/remote-script) est
actif : la liste des plug-ins vient alors du navigateur de Live et est à jour.
Sans le Remote Script, la liste des plug-ins a le même délai que les samples.

**Contournement :** quittez et rouvrez Live. Rouvrir un Set ne suffit pas.

## Certains réglages de plug-ins ne peuvent pas être définis dans leurs propres unités {#some-plug-in-settings-can-t-be-set-in-their-own-units}

Certains plug-ins, comme ValhallaFreqEcho, n'indiquent pas à Live ce qu'un
réglage afficherait à d'autres valeurs. Pour ces réglages, Producer Pal ne peut
pas utiliser les unités propres au plug-in (Hz, ms, %) et les règle donc sur
l'échelle interne de Live, généralement de 0 à 1. L'IA voit ce que le plug-in
affiche pour la valeur actuelle (« 250 ms », « Free »), mais ne peut pas aller
directement à une valeur : elle règle un nombre, lit ce que le plug-in affiche,
puis ajuste. Atteindre une valeur exacte peut demander quelques essais.

**Contournement :** ajoutez le plug-in avec le
[contrôle complet](/guide/plugins), qui règle ses paramètres dans leurs propres
unités.

## Une modification faite dans la fenêtre de certains plug-ins peut ne pas être enregistrée {#a-change-made-in-some-plug-ins-own-window-may-not-be-saved}

Avec Audio Modeling SWAM Violin 3, ou Baby Audio Crystalline, Super VHS ou
Comeback Kid, ajoutés avec le [contrôle complet](/guide/plugins), une
modification que vous faites dans la fenêtre du plug-in peut avoir disparu après
avoir rouvert le Set ou dupliqué le périphérique. Ces plug-ins mettent un
instant à mettre à jour les réglages qu'ils enregistrent. Les modifications
faites par Producer Pal sont conservées.

**Contournement :** après votre modification, demandez à Producer Pal de
modifier n'importe quel réglage de ce plug-in. Cela enregistre tous ses
réglages.

## Une valeur dans la mauvaise unité peut être appliquée sans avertissement {#a-value-in-the-wrong-unit-can-be-set-without-a-warning}

Avec un plug-in ajouté avec le [contrôle complet](/guide/plugins), une valeur
dans une unité que le réglage n'affiche pas est généralement refusée. Elle peut
cependant passer quand le réglage n'affiche aucune unité connue de Producer Pal
: uniquement des nombres bruts, uniquement des durées de notes (`1/16`), ou une
unité moins courante comme `bar`, `x` ou `oct`. Producer Pal se fie alors au
nombre seul. Par exemple, `500 ms` sur un taux qui affiche `1/4` et `32 bar` est
réglé à 500 dans l'unité qu'utilise le réglage, et se retrouve à sa valeur
maximale.

Sur un réglage qui n'affiche que des nombres bruts, cela ne se produit que si le
nombre est dans sa plage. Au-delà de la plage, la valeur est refusée.

L'IA est informée de la valeur obtenue. Si le nombre dépassait la plage du
réglage, elle en est généralement informée aussi. Sinon, comme dans l'exemple,
elle n'est pas informée que la valeur diffère de ce que vous avez demandé.

**Contournement :** demandez la valeur telle que le plug-in l'affiche, comme
`1/8`.

## Un preset choisi juste après une lecture avec automation peut ne pas être enregistré {#a-preset-picked-right-after-automated-playback-may-not-be-saved}

Cela concerne un plug-in ajouté avec le [contrôle complet](/guide/plugins) dont
des paramètres sont automatisés. Si vous choisissez un preset dans la fenêtre du
plug-in pendant la lecture ou dans les quelques secondes qui suivent son arrêt,
Producer Pal peut ne pas voir le changement. Cela arrive surtout quand le preset
ne modifie aucun paramètre en dehors des paramètres automatisés. Le preset est
bien joué, mais rouvrir le Set ramène l'ancien. Le chargement d'un sample ou
d'une wavetable peut être manqué de la même façon.

**Contournement :** attendez quelques secondes après l'arrêt avant de choisir le
preset. Si vous l'avez déjà choisi, tournez ensuite n'importe quel bouton dans
la fenêtre du plug-in : cela enregistre les réglages du plug-in, preset compris.

## Le contrôle complet échoue après Collect All and Save {#full-control-fails-after-collect-all-and-save}

L'ajout d'un plug-in avec le [contrôle complet](/guide/plugins) peut échouer
dans un Set enregistré avec **Collect All and Save** de Live, avec une erreur
indiquant que le nom du wrapper « matches 2 devices ». Avec son option pour la
Bibliothèque utilisateur activée (le réglage par défaut de Live), Collect All
and Save copie les périphériques wrapper dans le dossier du projet, et le
navigateur de Live liste alors chaque wrapper deux fois sous le même nom. Les
plug-ins déjà présents dans le Set continuent de fonctionner. Un correctif est
prévu.

**Contournement :** dans la boîte de dialogue Collect All and Save, réglez
**Files from User Library** sur **No**. Le dossier du projet ne contiendra alors
pas les wrappers : les personnes avec qui vous partagez le Set devront donc
avoir Producer Pal installé. Dans un Set qui contient déjà les copies, ne les
supprimez pas : les plug-ins déjà présents dans le Set les utilisent.

## Le transfert d'un Set entre macOS et Windows n'a pas été testé avec le contrôle complet {#moving-a-set-between-macos-and-windows-is-untested-with-full-control}

Un Set contenant un plug-in VST3 ajouté avec le
[contrôle complet](/guide/plugins) n'a pas été testé en l'enregistrant sous
macOS puis en l'ouvrant sous Windows, ni l'inverse. Le plug-in peut ne pas se
charger ou perdre ses réglages.

**Contournement :** gardez une copie du Set avant de l'ouvrir sur l'autre
système.

## Un plug-in d'un dossier personnalisé peut se rouvrir avec ses réglages par défaut {#a-plug-in-from-a-custom-folder-can-reopen-at-its-defaults}

Un plug-in ajouté avec le [contrôle complet](/guide/plugins) peut revenir à ses
réglages par défaut quand vous rouvrez le Set. Cela arrive quand le VST3 du
plug-in se trouve dans le dossier de plug-ins personnalisé de Live et qu'un VST2
du même plug-in, portant le même nom, est aussi installé. À la réouverture, le
VST2 est chargé à la place du VST3, et il ne peut pas lire les réglages du VST3.
Un plug-in que vous venez d'installer ou de déplacer peut faire de même jusqu'à
ce que Live le prenne en compte, ce qui peut demander un redémarrage ou deux.

Vos réglages restent enregistrés dans le Set jusqu'à ce que vous modifiiez ce
plug-in, et le modifier les écrase.

**Contournement :** gardez le VST3 du plug-in dans le dossier de plug-ins
standard du système.

## La mémoire de Live augmente lors de très longues sessions {#live-s-memory-grows-over-very-long-sessions}

Chaque requête utilise un tout petit peu de mémoire de Live, que Live ne libère
que lorsque vous le quittez. Un usage normal n'approche jamais d'un problème.
Nous avons vu Live manquer de mémoire et planter une fois, après deux jours et
demi de tests automatisés ininterrompus.

**Contournement :** si vous laissez Live tourner pendant des jours avec une
utilisation intensive de Producer Pal, quittez-le et rouvrez-le de temps en
temps. Rouvrir un Set ne suffit pas.

## Claude Desktop met en cache les définitions d'outils {#claude-desktop-caches-tool-definitions}

Si vous modifiez un réglage qui réécrit les définitions d'outils (**small model
mode**, la **[notation](/features/midi-notation)** ou
**[Sample Audio](/features/tools#sample-audio)**) dans le périphérique Max for
Live pendant que Claude Desktop est ouvert, Claude Desktop continuera d'utiliser
les définitions mises en cache auparavant. Par exemple, si vous lancez Claude
Desktop avec le small model mode activé puis le désactivez, Claude Desktop
restera bloqué en small model mode ; passez la notation à Stark et il continuera
d'écrire bar|beat.

**Contournement :** quittez complètement Claude Desktop (fermer la fenêtre ne
suffit pas) et relancez-le, ou allez dans Settings → Desktop app → Extensions →
Producer Pal → Configure et désactivez puis réactivez l'interrupteur « Enabled
».

## `npx` échoue dans le dépôt source {#npx-fails-inside-the-source-repository}

Ce problème ne concerne que les personnes qui travaillent depuis un clone du
[dépôt source](https://github.com/adamjmurray/producer-pal). Une installation
normale n'est pas concernée.

Si votre outil d'IA exécute `npx -y producer-pal` avec le dépôt comme répertoire
de travail, `npx` trouve le `package.json` local, lui aussi nommé `producer-pal`
mais sans commande que `npx` puisse exécuter, et s'arrête là au lieu de
récupérer le paquet publié. Il se termine aussitôt avec
`could not determine executable to run`, et l'IA indique donc que le serveur MCP
a fermé la connexion au démarrage.

**Contournement :** utilisez `producer-pal@latest` dans votre configuration MCP.
Avec une étiquette de version, `npx` résout le paquet via npm au lieu de
correspondre au `package.json` local. À défaut, lancez votre outil d'IA depuis
un dossier hors du dépôt, ou faites pointer le répertoire de travail du serveur
MCP ailleurs. Chaque outil configure cela différemment : consultez la
documentation MCP de votre outil d'IA.

---

Si vous rencontrez d'autres problèmes, consultez la
[liste des tickets ouverts](https://github.com/adamjmurray/producer-pal/issues)
pour voir s'ils ont déjà été signalés. Sinon,
[ouvrez un nouveau ticket](https://github.com/adamjmurray/producer-pal/issues/new/choose).
