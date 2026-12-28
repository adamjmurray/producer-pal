---
title: Pourquoi pas une extension Ableton ?
description:
  Pourquoi Producer Pal n'est pas une extension Ableton. Ce que le nouveau SDK
  Extensions peut et ne peut pas faire aujourd'hui, et ce qui devrait changer.
sourceHash: "22c94e1914763488"
---

# Pourquoi pas une extension Ableton ? {#why-not-an-ableton-extension}

Le nouveau **SDK Extensions** d'Ableton permet aux développeurs d'étendre Live
en JavaScript, alors _« Y aura-t-il une extension Producer Pal ? »_ est une
question légitime, et on me la pose souvent. Je m'y suis penché plus d'une fois
et ma réponse est _pas encore_. Voici mon raisonnement, pour que vous puissiez
en juger vous-même.

::: tip EN BREF

À ce jour, le SDK Extensions ne sait pas faire plusieurs choses dont Producer
Pal dépend : il ne peut pas lancer la lecture ni déclencher des clips et des
scènes, il ne voit qu'une partie du Set Live, et il ne peut pas suivre de façon
fiable quel clip est lequel d'une étape à l'autre. Ce qu'il _ajoute_ (le rendu
et l'import de fichiers), Producer Pal sait déjà le faire autrement. Et la
fonction que l'on espère le plus souvent, « rééchantillonner mon synthé en audio
», il ne sait pas du tout la faire.

Producer Pal tourne déjà dans Ableton grâce à **Max for Live**, qui gère tout
cela dès aujourd'hui. Une extension signifierait donc actuellement _moins_ de
possibilités et _plus_ de choses à installer, pas un progrès.

:::

## Qu'est-ce qu'une « extension », au juste {#what-an-extension-even-is}

Une **extension** Ableton est un petit programme écrit en JavaScript qu'Ableton
Live exécute en arrière-plan tant qu'il est ouvert. Le SDK Extensions donne à ce
programme un ensemble choisi de commandes pour travailler sur un Set Live :
créer une piste, renommer un clip, lire un tempo, etc.

Il a été conçu pour un type de tâche précis : **des modifications par lots et
des traitements hors ligne lancés depuis les menus de Live**, comme « renommer
chaque clip selon un modèle » ou « supprimer les silences de ce fichier audio ».
La documentation d'Ableton dit clairement que les extensions ne visent pas le
contrôle en temps réel, et les outils proposés le reflètent.

Producer Pal est un tout autre animal. Un assistant IA doit faire ce que vous
demandez, quand vous le demandez, y compris lancer la lecture, déclencher une
scène et suivre des dizaines de clips au fil d'une longue conversation. C'est là
que le modèle des extensions, en l'état actuel, atteint ses limites.

## Ce que le SDK ne sait pas faire et dont Producer Pal a besoin {#what-the-sdk-can-t-do-that-producer-pal-needs}

### Il ne peut pas contrôler la lecture {#it-can-t-control-playback}

Le SDK n'a aucune commande pour démarrer ou arrêter la lecture, ni pour lancer
un clip ou une scène. Producer Pal n'est pas seulement un éditeur. Une bonne
partie de son utilité tient à _« fais-moi écouter ça »_, _« lance le refrain »_,
_« boucle les mesures 5 à 8 »_. Tout cela exige un contrôle du transport que le
SDK n'offre pas actuellement.

### Il ne voit qu'une partie du Set Live {#it-can-only-see-part-of-the-live-set}

Le SDK expose un ensemble de propriétés choisies à la main. Producer Pal en lit
bien davantage pour faire son travail : si une piste peut être armée, si c'est
un groupe, son état de monitoring, quel clip est en cours de lecture, les
métriques, et bien plus encore. Et il n'existe aucune « porte de sortie » pour
lire ou modifier quoi que ce soit en dehors de cet ensemble, donc ces manques
sont difficiles à contourner.

### Il ne peut pas suivre de façon fiable quel clip est lequel {#it-can-t-reliably-keep-track-of-which-clip-is-which}

Quand Producer Pal dit à l'IA « voici le clip n° 42 », l'IA peut revenir à ce
même clip bien des étapes plus tard, après que vous avez déplacé des clips,
ajouté des pistes ou réorganisé votre Set. Producer Pal s'appuie sur le fait que
Live attribue à chaque objet une **étiquette stable** qui reste attachée à lui,
où qu'il soit déplacé.

Le SDK Extensions fonctionne autrement. Ses références ressemblent plutôt à des
**numéros de sièges dans un théâtre, redistribués chaque fois que quelqu'un se
lève** : dès qu'un clip ou une piste bouge, sa référence change, et l'ancienne
peut désormais désigner autre chose. Pour une commande de menu ponctuelle, ce
n'est pas un problème. Pour une IA qui garde en tête la carte de tout votre
projet au fil d'une conversation, cela devient une source permanente de
confusions du type « attends, tu parlais de quel clip ? ».

### Il ne peut pas parcourir vos dossiers de samples {#it-can-t-browse-your-sample-folders}

Une extension _peut_ importer un fichier précis depuis n'importe quel chemin,
puisque l'hôte s'en charge pour elle et copie le fichier dans le projet. Ce
qu'elle ne peut pas faire, c'est **trouver** des fichiers par elle-même : son
code est confiné à son stockage privé et à un dossier temporaire, sans aucun
moyen de lister ou d'explorer vos Documents, votre bibliothèque de samples ou
quoi que ce soit d'autre (et Ableton a indiqué que le modèle de permissions
actuel se durcira en un bac à sable plus strict). Il n'y a même pas de sélecteur
de fichiers natif, donc choisir un fichier impliquerait d'en construire un
soi-même dans une webview. L'IA ne pourrait donc pas parcourir votre
bibliothèque et choisir la bonne boucle ; au mieux, vous lui indiqueriez des
fichiers précis à la main. Producer Pal, lui, cherche dans votre bibliothèque
Live, y compris dans les dossiers que vous ajoutez à Places dans le navigateur
de Live, et référence les fichiers là où ils sont au lieu de les copier.

## Ce que le SDK _sait_ faire et que Max for Live ne sait pas, et ce que j'en pense {#what-the-sdk-can-do-that-max-for-live-can-t-and-how-i-weigh-it}

Pour être juste, le SDK ajoute bien quelques possibilités qu'un périphérique Max
for Live classique n'a pas. Voici ce que je pense de chacune :

| Le SDK ajoute…                            | Ce que j'en pense                                                                                                                                                                 |
| ----------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Importer un fichier dans le projet**    | Producer Pal peut déjà créer des clips à partir de n'importe quel fichier audio sur le disque. « Le copier dans le dossier du projet » est un confort, pas une nouvelle capacité. |
| **Rendre une zone audio dans un fichier** | Producer Pal dispose déjà du fichier de sample de chaque clip audio. Le seul plus est le bounce d'une plage de temps quelconque, pratique à l'occasion mais rarement utile.       |
| **Boîtes de dialogue et menus natifs**    | Ils sont pensés pour une personne qui clique dans l'interface de Live. Producer Pal se pilote par la conversation, donc ils ne s'y prêtent pas vraiment.                          |
| **Annulation groupée**                    | Le [Remote Script](/guide/remote-script) de Producer Pal fait déjà de chaque requête une seule étape d'annulation, ce n'est donc pas une nouvelle capacité.                       |

### Ce que l'on espère le plus, et que le SDK ne sait pas encore faire {#the-thing-people-most-hope-for-and-the-sdk-can-t-do-it-yet}

La fonction qui _serait_ vraiment enthousiasmante, c'est **transformer un
instrument MIDI en audio** : rééchantillonner un synthé, geler un Drum Rack,
faire le bounce d'une partie en sample.

Pour l'instant, le SDK ne le peut pas. Sa seule commande de rendu ne fonctionne
que sur les **pistes audio**, et ne capture que le son _avant_ les effets de la
piste. Il n'y a aucun moyen de rendre un instrument MIDI, ni gel, ni
aplatissement, ni bounce. (Je l'ai vérifié directement dans le code du SDK.) La
raison la plus convaincante de se tourner vers une extension n'existe donc pas
encore. Un agent de code peut déjà le faire depuis l'extérieur de Live, avec les
[skills audio complémentaires](/guide/skills#companion-skills).

## « Mais Producer Pal ne pourrait-il pas utiliser les deux ? » {#but-couldn-t-producer-pal-use-both}

En théorie, oui. On pourrait faire tourner une extension _et_ garder un
périphérique Max for Live pour tout ce que l'extension ne sait pas faire. J'ai
regardé comment d'autres personnes qui créent des outils d'IA pour Live s'y
étaient prises. Elles se heurtent aux mêmes murs et, pour faire un vrai travail,
chacune finit par greffer un **périphérique Max for Live** à côté de
l'extension, par lire le fichier du projet sauvegardé hors ligne, ou tout
simplement par s'en passer. Seule, l'extension sert de messager ; c'est un
périphérique Max for Live (ou rien) qui fait le vrai travail.

Vous pouvez le constater dans leur code, sans me croire sur parole. Le code
source d'un projet indique que le transport n'est _« not supported by [the]
Ableton Extension API… no transport/view API yet »_, et renvoie des valeurs
vides pour la lecture et la métrique. Un autre décrit ses références d'objets
comme _« ephemeral… so the agent never holds them across turns »_, ce qui est le
même problème de sièges renumérotés, dans leurs propres mots. Quelques-uns sont
même partis d'un pont Max for Live et ont perdu des capacités en passant au SDK.

Producer Pal **est déjà ce périphérique Max for Live**, et Max for Live fait
déjà ce que l'extension ne sait pas faire : la lecture, le Set Live complet, des
références stables, vos dossiers de samples. Ajouter une extension par-dessus ne
débloquerait rien de nouveau ; ce serait juste une deuxième chose à installer,
avec la pièce la plus limitée en première ligne.
([Envie de voir comment ça marche ? On ouvre le capot. →](/how-it-works/running-inside-live))

## « Une extension ne toucherait-elle pas plus de monde ? » {#wouldn-t-an-extension-reach-more-people}

C'est la raison la plus tentante d'en vouloir une : une extension, sans besoin
de Max for Live, permettrait sûrement à _tous_ les utilisateurs de Live de faire
tourner Producer Pal ? Je le pensais aussi, jusqu'à ce que je vérifie. Selon
[la FAQ d'Ableton](https://www.ableton.com/live/extensions/), les extensions
nécessitent **Live Suite** et ne sont « pas disponibles dans Live Standard,
Intro ou Lite ».

C'est le même public que celui qui peut déjà utiliser Max for Live, voire un
public _plus restreint_ : Max for Live est inclus dans Suite, mais il peut aussi
s'ajouter à **Live Standard** en option payante, donc le Producer Pal actuel
peut en théorie toucher quelques personnes qu'une extension ne toucherait pas.

## Ce qui me ferait changer d'avis {#what-would-change-my-mind}

Le SDK progresse vite, et je suis sincèrement content qu'il existe. Je
construirais volontiers dessus le jour où il pourra :

1. **Rendre un instrument MIDI en audio** (rééchantillonnage / gel / bounce), la
   pièce qui justifierait un module audio.
2. **Garder des références stables vers les objets**, qui survivent au
   déplacement et à la réorganisation d'un Set, ce dont une IA a besoin pour
   raisonner sur tout un projet.

Tant qu'au moins l'une de ces deux choses n'arrive pas, une extension vous
offrirait moins que ce que Producer Pal fait déjà, ce n'est donc pas un pas que
je souhaite franchir pour l'instant. Je suis cela de près, et je mettrai cette
page à jour quand les choses évolueront.

## Vous avez trouvé quelque chose qui m'a échappé ? {#found-something-i-missed}

C'est tout à fait possible : le SDK est récent et évolue vite, et je serais ravi
d'avoir tort. Si vous avez repéré une capacité que j'ai négligée, j'aimerais
beaucoup la voir.
[La page Extensions d'Ableton](https://www.ableton.com/live/extensions/) est une
excellente référence à citer, et vous pouvez lancer une
[discussion sur GitHub](https://github.com/adamjmurray/producer-pal/discussions)
ou venir dire bonjour sur [Discord](https://discord.gg/rmU3DSzgwH). Je lis
chaque message, et je révise mon avis quand les faits changent.
