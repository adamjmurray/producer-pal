---
title: Contrôle complet des plug-ins
description:
  Laissez Producer Pal lire, régler et automatiser chaque paramètre d'un plug-in
  VST3, AU ou VST2, sans assignation manuelle. Prérequis, fonctions et limites.
sourceHash: "f125489af4154f7b"
---

# Contrôle complet des plug-ins {#full-plug-in-control}

Live ne laisse Producer Pal accéder qu'aux paramètres de plug-in que vous
assignez à la main en mode Configure (voir
[Limites](/features/limitations#vst-au-plug-in-internals-can-t-be-controlled-directly)).
Un plug-in ajouté avec le **contrôle complet** n'a pas cette limite : l'IA peut
lire, régler et automatiser chaque paramètre, sans aucune assignation.

Cela fonctionne en chargeant le plug-in dans un conteneur, un périphérique Max
for Live sur mesure qui s'installe avec Producer Pal.

Demandez-le quand vous ajoutez un plug-in, par exemple « ajoute Serum 2 à la
piste de basse avec le contrôle complet ». L'IA l'utilise aussi d'elle-même
quand vous lui demandez de régler ou d'automatiser les paramètres d'un plug-in.

La contrepartie concerne l'automation : un paramètre a besoin d'un des
emplacements (slots) du conteneur avant de pouvoir être automatisé, et Live
affiche les couloirs sous les noms « Slot 001 », etc. au lieu du nom du
paramètre. Voir [Automation](#automation) plus bas.

## Ce qu'il vous faut {#what-you-need}

- Le [Remote Script](/guide/remote-script)
- Live 12.4 ou une version ultérieure
- Les deux périphériques conteneurs, **PPal Plug-in Effect** et **PPal Plug-in
  Instrument**. Ils s'installent avec Producer Pal, dans votre Bibliothèque
  utilisateur. S'il en manque un, installez-le depuis **Settings →
  Installation** dans l'interface de chat, ou demandez à l'IA d'installer
  Producer Pal. Le navigateur de Live peut mettre quelques secondes à les voir.

## Ce qui fonctionne {#what-works}

- **Formats :** instruments et effets VST3, AU et VST2. Quand un plug-in est
  installé en plusieurs formats, Producer Pal utilise le VST3, puis l'AU, puis
  le VST2. Demandez un format par son nom pour charger celui-là à la place.
- **Chaque paramètre**, lu et réglé dans les unités du plug-in, par un nombre ou
  par le texte qu'il affiche (`"1/16"`, `"-6 dB"`). Une valeur que le plug-in
  n'affiche jamais, ou une valeur dans une unité qu'il n'utilise pas (`"500 ms"`
  sur une fréquence), est refusée, avec ce qu'il affiche réellement. Une
  mauvaise unité peut
  [passer quand même](/support/known-issues#a-value-in-the-wrong-unit-can-be-set-without-a-warning)
  sur les réglages qui affichent de simples nombres ou des durées de notes.
  Quand un plug-in donne le même nom à plusieurs paramètres, Producer Pal
  numérote les doublons : « Attack », « Attack (2) ».
- **Automation :** l'IA peut automatiser les paramètres du plug-in dans les
  clips. Voir [Automation](#automation) plus bas.
- **Fenêtre du plug-in :** le conteneur a un bouton **Open Plug-in** qui ouvre
  la fenêtre propre au plug-in. Si vous renommez le périphérique, le conteneur
  affiche aussi le nom du plug-in à côté du bouton.
- **Sauvegarde :** les réglages du plug-in sont enregistrés avec votre Set, et
  une piste ou un périphérique dupliqué les conserve.
- **Racks :** un plug-in avec contrôle complet peut aller dans une chaîne de
  rack.
- **Latence :** Live compense la latence du plug-in, et la suit quand le plug-in
  la modifie.

## Limites {#limits}

- **Un plug-in déjà présent dans votre Set ne peut pas passer au contrôle
  complet, ni revenir en arrière.** L'API de Live ne peut ni lire ni régler les
  réglages d'un plug-in chargé normalement, ils ne seraient donc pas transférés.
  Pour changer, enregistrez un preset dans la fenêtre propre au plug-in,
  demandez à l'IA d'ajouter le plug-in de l'autre façon, chargez le preset dans
  le nouveau, puis supprimez l'ancien.
- **Un plug-in installé pendant que Live tourne** peut apparaître dans le
  navigateur de Live avant d'être dans la base de données des plug-ins de Live.
  Redémarrez Live pour ajouter un nouveau plug-in VST3 ou VST2 avec contrôle
  complet.
- **Stéréo uniquement.** Live reçoit les deux premières sorties d'un instrument
  multisortie, et un effet n'a pas d'entrée sidechain.
- **Seulement ce que le plug-in expose.** Producer Pal accède aux paramètres
  qu'un plug-in propose à un hôte. Tout le reste, y compris le chargement des
  presets du plug-in, se fait uniquement dans la fenêtre propre au plug-in.
- **Non pris en charge :** les plug-ins AUv3, les plug-ins shell VST2 (comme le
  WaveShell de Waves) et les effets MIDI AU.
- **Un plug-in qui ignore son état enregistré** à l'ouverture du Set conserve
  cet état jusqu'à ce que vous modifiiez le plug-in : votre modification est
  enregistrée, par-dessus le son enregistré. Si le son paraît faux, rouvrez le
  Set avant de modifier quoi que ce soit.
- **Annuler** restaure tout l'état précédent du plug-in d'un coup, pas un
  paramètre à la fois.
- **Régler une valeur fait balayer le paramètre.** Pour régler une valeur dans
  les unités du plug-in, Producer Pal fait parcourir sa plage au paramètre un
  court instant pour la trouver, ce que vous pouvez entendre si du son passe par
  le plug-in. Un paramètre de type bouton, comme « Next Preset », réagirait à
  chaque étape, donc [certains sont bloqués](#blocked-parameters).
- **Partager un Set :** l'autre personne a besoin de Max for Live, du plug-in et
  du périphérique conteneur. La commande **Collect All and Save** de Live copie
  les conteneurs utilisés par le Set dans son dossier de projet, tant que son
  option Bibliothèque utilisateur est activée (réglage par défaut de Live). Ces
  copies empêchent d'ajouter de nouveaux plug-ins avec contrôle complet dans ce
  Set : voir
  [Problèmes connus](/support/known-issues#full-control-fails-after-collect-all-and-save).

## Paramètres bloqués {#blocked-parameters}

Certains plug-ins, comme ceux d'Arturia, ont des paramètres qui agissent comme
des boutons : preset suivant, ou ajout aux favoris. En régler un reviendrait à
l'actionner plus de 100 fois, donc Producer Pal refuse de régler tout paramètre
dont le nom contient « preset ».

Vous pouvez changer ce qui est bloqué dans `~/.producer-pal/settings.json`.
Ouvrez le fichier dans un éditeur de texte, ou créez-le s'il n'existe pas, et
conservez tout ce qu'il contient déjà :

```json
{
  "blockedPluginParams": ["preset", "randomize"]
}
```

- Un paramètre est bloqué quand son nom contient l'un de ces termes, en
  majuscules ou en minuscules.
- Votre liste remplace la liste intégrée, donc gardez-y `"preset"` sauf si vous
  voulez que les paramètres de preset puissent être réglés. Une liste vide
  (`[]`) ne bloque rien.
- Pour appliquer une modification, cliquez sur **Stop** puis **Start** dans
  l'onglet **Setup** du périphérique. Une liste inutilisable est signalée dans
  la console Max.
- Il faut les périphériques conteneurs de Producer Pal 2.7.0 ou d'une version
  ultérieure.
- L'[automation](#automation) écrite en simples valeurs de 0 à 1 fonctionne
  toujours, car elle ne recherche pas la valeur. Les valeurs dans les unités du
  plug-in sont bloquées.

## Automation {#automation}

Demandez à Producer Pal d'automatiser un paramètre par son nom, par exemple «
fais monter le cutoff sur toute la durée du clip ». Live ne peut automatiser que
ses propres paramètres, donc le conteneur a 128 emplacements d'automation, et
Producer Pal en attribue un à chaque paramètre que vous automatisez. Vous pouvez
aussi [attribuer un emplacement vous-même](#assign-a-slot-yourself-with-map).
Dans les deux cas, vous pouvez modifier son couloir à la main.

- **Live affiche les noms des emplacements**, comme « Slot 002 », dans le
  sélecteur d'automation, les en-têtes de couloirs, l'éditeur d'enveloppes du
  clip et sur Push. Pour dessiner l'automation à la main, regardez le panneau du
  conteneur : ses potentiomètres affichent les emplacements 16 par 16
  (choisissez une page avec les onglets), chacun avec le même nom d'emplacement
  et le paramètre qu'il pilote.
- **Les potentiomètres du panneau se comportent comme ceux du plug-in.** Un
  potentiomètre affiche la valeur actuelle du paramètre, peu importe ce qui l'a
  modifiée, et en tourner un change le paramètre et son emplacement. Les
  potentiomètres des emplacements non attribués sont grisés.
- **Les 128 emplacements sont toujours listés** dans le sélecteur d'automation.
- **Les couloirs affichent de 0 à 100 %**, pas les unités du plug-in.
- **Demandez dans les unités du plug-in**, par exemple « fais passer le cutoff
  de 500 Hz à 2 kHz ». Pour trouver où se situent ces valeurs, Producer Pal
  bouge le paramètre un instant puis le remet en place, ce que vous pouvez
  entendre si le Set est en lecture.
- **Les emplacements suivent la fenêtre du plug-in.** Tournez-y un potentiomètre
  ou chargez-y un preset, et son emplacement dans Live bouge aussi, dès que vous
  vous arrêtez. Annuler cela demande deux étapes : la première remet en place
  les emplacements et le plug-in, et la seconde peut sembler ne rien faire (elle
  restaure l'état enregistré du plug-in). Un emplacement qui a de l'automation
  garde son automation, et une modification faite pendant la lecture de Live
  n'est pas copiée dans son emplacement.
- **Pendant la lecture de Live**, une modification d'un paramètre automatisé
  dans la fenêtre du plug-in peut ne pas être enregistrée avec le Set tant que
  vous n'en faites pas une autre avec Live à l'arrêt. Un changement de programme
  pendant que l'automation bouge est enregistré quelques secondes après l'arrêt,
  à
  [une exception près](/support/known-issues#a-preset-picked-right-after-automated-playback-may-not-be-saved).

Cette automation suit les mêmes règles que toute autre
[automation de clip](/guide/automation). Le conteneur doit se trouver sur la
piste du clip lui-même.

### Attribuer un emplacement vous-même avec Map {#assign-a-slot-yourself-with-map}

1. Arrêtez la lecture, et cliquez sur **Open Plug-in** pour ouvrir la fenêtre du
   plug-in.
2. Activez **Map** dans le panneau du conteneur.
3. Cliquez sur un potentiomètre du panneau. Une bordure indique qu'il attend un
   contrôle.
4. Bougez un contrôle dans la fenêtre du plug-in. Le potentiomètre prend ce
   paramètre.

Le potentiomètre reste en attente : si vous avez choisi le mauvais contrôle,
bougez-en simplement un autre. Quand vous avez terminé, cliquez sur un autre
potentiomètre pour attribuer l'emplacement suivant, ou désactivez **Map**.
Charger un preset pendant qu'un potentiomètre est en attente peut aussi changer
son paramètre.

Pour libérer un emplacement, cliquez sur son potentiomètre avec **Map** activé,
puis cliquez sur le **X** rouge. Son automation reste dans Live, mais n'a aucun
effet tant que vous n'attribuez pas à nouveau l'emplacement.

Un contrôle qui a déjà un emplacement n'est pas repris. Les potentiomètres du
panneau ne peuvent pas être tournés tant que **Map** est activé.
