---
title: Automation des clips avec l'IA dans Ableton Live
description:
  Demandez à Producer Pal d'automatiser volume, panoramique, envois et
  paramètres de périphériques sur les clips Session et Arrangement.
  Possibilités, limites et exemples.
sourceHash: "096b3cda0803fa67"
---

# Automation des clips {#clip-automation}

Producer Pal peut lire et écrire l'automation de vos clips : **volume**,
**panoramique** et **envois** du mixeur, et **paramètres de périphériques**.
Demandez-le simplement, par exemple « fais entrer la nappe en fondu sur les
quatre premières mesures ».

Il faut le [Remote Script](/guide/remote-script). Pour écrire de l'automation,
il faut aussi Live 12.4 ou plus récent. Sous Live 12.3, la lecture et
l'effacement fonctionnent toujours.

## Clips de l'écran Session {#session-clips}

Un clip de l'écran Session contient sa propre automation (enveloppes de clip).
Producer Pal peut la lire, l'écrire et l'effacer, et elle suit le clip quand
vous le dupliquez.

Une lecture vous signale quand les enveloppes d'un clip audio non warpé ne
seront pas jouées, et quand un clip a des enveloppes que Producer Pal ne voit
pas (modulation, Gain ou MIDI CC).

## Clips de l'écran Arrangement {#arrangement-clips}

Vous pouvez aussi écrire de l'automation sur les clips de l'écran Arrangement.
Dans l'Arrangement, l'automation appartient à la _piste_, pas au clip : Producer
Pal écrit donc la ligne d'automation de la piste exactement sur la durée du
clip. Cela a quelques conséquences :

- **Il ne peut ni relire les points ni l'effacer.** L'API de Live ne montre pas
  l'automation d'Arrangement d'une piste (Producer Pal peut savoir quels
  paramètres ont une ligne). Pour la modifier, écrivez-la de nouveau : cela
  remplace la ligne sur la durée du clip. Après la fin du clip, la ligne revient
  à son ancienne valeur.
- **L'automation reste sur la piste.** Si vous déplacez le clip, l'automation
  reste où elle était. Automatisez l'Arrangement en dernier, une fois que les
  clips ne bougent plus.
- **Le clip reçoit un nouvel ID.** Le clip lui-même (notes, audio, réglages) est
  conservé.
- **Désactivez d'abord Lock Envelopes.** Quand **Options > Lock Envelopes** est
  activé, Live laisse l'automation en place et les écritures de Producer Pal
  n'atteignent pas la piste. Producer Pal le signale quand il peut le détecter,
  mais pas toujours : si rien ne semble se passer, vérifiez ce réglage. Il en va
  de même quand vous copiez un clip Session automatisé dans l'Arrangement.

Copier un clip Session automatisé dans l'Arrangement écrit aussi son automation
sur la piste, sur la durée de la copie. Pour chaque paramètre que le clip
automatise, cela remplace le contenu de la ligne à cet endroit. Les lignes des
autres paramètres, et la ligne hors de cette durée, sont conservées. Une copie
plus longue que le clip fait boucler son automation, comme à la lecture.

### Automation désactivée par une modification manuelle {#overridden-automation}

Si vous bougez un paramètre à la main, ou demandez une nouvelle valeur pour un
paramètre qui a de l'automation d'Arrangement, Live ignore toute la ligne
jusqu'à ce que vous appuyiez sur **Re-Enable Automation**. Producer Pal le
signale quand son écriture provoque cela. Écrire une nouvelle enveloppe réactive
pour vous l'automation du paramètre.

Plus de détails :
[L'automation d'Arrangement remplace la ligne sur la durée du clip](/features/limitations#arrangement-automation-replaces-the-lane-over-the-clip)
et
[Certains déplacements suppriment les enveloppes de clip](/features/limitations#some-moves-drop-clip-envelopes).

## Plug-ins avec contrôle complet {#hosted-plug-ins}

Les paramètres d'un plug-in ajouté avec le [contrôle complet](/guide/plugins)
peuvent aussi être automatisés. Live les affiche sous des noms d'emplacement
génériques, comme « Slot 002 ». Voir
[Contrôle complet des plug-ins : automation](/guide/plugins#automation).

## Expression par note (MPE) {#mpe}

Producer Pal peut infléchir, presser ou faire glisser une seule note d'un accord
pendant que les autres restent en place. Il utilise pour cela **PPal MPE
Adapter**, un effet MIDI Max for Live qui a ses propres paramètres Bend,
Pressure et Slide pour chaque hauteur. Les courbes sont de l'automation de clip
ordinaire sur ces paramètres.

En plus du Remote Script et de Live 12.4, il vous faut :

- **Un instrument compatible MPE**, comme Wavetable, sur la même piste après
  l'adaptateur. L'IA peut ajouter l'adaptateur pour vous.
- **L'adaptateur dans votre Bibliothèque utilisateur.** Il s'installe avec
  Producer Pal. S'il manque, installez-le depuis **Settings → Installation**
  dans l'interface de chat, ou demandez à l'IA d'installer Producer Pal.
- **Une plage de pitch bend identique.** Le **Bend Range** de l'adaptateur (1 à
  48 demi-tons, 48 par défaut) doit être le même que la plage de pitch bend par
  note de l'instrument, sinon les inflexions tombent sur la mauvaise hauteur.

À savoir :

- **Une courbe appartient à une hauteur, pas à une note.** Elle façonne toutes
  les notes de cette hauteur dans le clip pendant sa durée. Si vous transposez
  les notes, les courbes restent sur les anciennes hauteurs.
- **Il est conçu pour s'ajouter au MPE déjà présent dans les notes**, enregistré
  depuis un contrôleur ou dessiné dans Live. Producer Pal ne peut ni voir ni
  modifier ce MPE, et
  [certaines modifications de notes le suppriment](/features/limitations#replacing-a-note-removes-its-mpe).
  Les courbes de l'adaptateur ne sont pas stockées dans les notes, donc les
  modifications de notes ne les touchent pas.
- **Copier le clip sur une autre piste supprime les courbes**, comme pour toute
  automation de périphérique. Dupliquer toute la piste les conserve.
- **Le timing n'est pas précis à l'échantillon près.** Les valeurs sont mises à
  jour toutes les 10 ms.

## Exemples de demandes {#try-asking}

- « Lis l'automation du clip de la piste 2, scène 1. »
- « Fais entrer le volume du clip de nappe en fondu sur les quatre premières
  mesures. »
- « Fais monter la fréquence de l'Auto Filter sur le clip de basse tout au long
  des huit mesures. »
- « Fais passer lentement le panoramique du clip de charleston de gauche à
  droite. »
- « Ajoute une montée de l'envoi 1 sur la dernière mesure du clip de voix. »
- « Efface l'automation de volume de ce clip Session. »
- « Infléchis seulement la note la plus haute de cet accord de deux demi-tons
  vers le haut sur la première mesure. »
- « Ajoute une lente montée de pression sur le E3 du clip de nappe. »

## Comment elle est écrite {#how-it-s-written}

Pour les curieux : l'IA écrit chaque ligne d'automation sous la forme d'un
paramètre suivi d'une liste de points, avec les mêmes positions `bar|beat` que
les notes. Les points sont reliés par :

| Liaison | Signification                                                                                                    |
| ------- | ---------------------------------------------------------------------------------------------------------------- |
| `/`     | rampe droite jusqu'au point suivant                                                                              |
| `_`     | maintient la valeur, puis saute au point suivant                                                                 |
| `~N`    | rampe courbe, `N` de -1 à 1 : au-dessus de la ligne droite quand il est positif, en dessous quand il est négatif |

Par exemple, `1|1 0 / 3|1 0.8 _ 4|1 0.2 ~0.5 5|1 1` monte de 0 à 0.8 sur deux
mesures, maintient cette valeur jusqu'à la mesure 4, saute à 0.2, puis monte en
courbe jusqu'à 1 à la mesure 5.

- **Une valeur seule est brute**, généralement de 0 à 1, pas dans les unités
  affichées par Live (un filtre en Hz, un pourcentage). Le volume de mixeur 0.85
  correspond à 0 dB. Le panoramique va de -1 (tout à gauche) à 1 (tout à
  droite).
- **Une valeur entre parenthèses est celle qu'affiche Live** :
  `1|1 (-12 dB) / 3|1 (0 dB)`, `(2 kHz)`, ou une option par son nom comme
  `(High-pass)`. Une rampe entre deux de ces valeurs reste une ligne droite en
  valeurs brutes, elle peut donc ne pas paraître droite dans les unités de Live.
- **La molette de modulation, le pitch bend et les autres MIDI CC** sont
  automatisés via l'effet MIDI CC Control de Live, placé avant l'instrument. Ses
  valeurs utilisent la plage MIDI (0 à 127 ; pitch bend de -64 à 64), pas 0 à 1.
- **Chaque ligne remplace toute l'enveloppe de ce paramètre.** Sur un clip
  Session, une ligne vide l'efface.
- **Sur un clip de l'écran Arrangement**, la mesure 1 correspond au début du
  clip. Les points sont parcourus une seule fois sur toute la durée du clip,
  quelle que soit sa boucle.
- **Les clips audio de l'écran Session doivent être warpés.** Un clip audio non
  warpé ne peut pas jouer d'enveloppes, donc l'écriture est refusée tant que le
  warp n'est pas activé. Les clips de l'écran Arrangement n'en ont pas besoin,
  puisque leur automation est sur la piste.

Les réglages des outils sont `include: ["envelopes"]` sur
[Read Clip](/features/tools#ppal-read-clip) et `envelopes` sur
[Update Clip](/features/tools#ppal-update-clip). La lecture des enveloppes ne
fonctionne que sur les clips Session.
