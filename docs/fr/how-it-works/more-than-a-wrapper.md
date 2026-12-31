---
title: "Ableton MCP : plus qu'une surcouche de l'API Live"
description:
  Producer Pal n'est pas un simple relais vers l'API d'Ableton Live. Il gomme
  ses aspérités et ajoute des capacités que l'API n'offre pas du tout.
sourceHash: "ae8b997d44cd6147"
---

# Plus qu'une simple surcouche de l'API Live {#more-than-a-live-api-wrapper}

La plupart des projets qui relient une IA à Ableton Live sont de **simples
surcouches** : ils prennent l'API Live plus ou moins telle quelle et
transmettent ses appels au modèle. C'est facile à construire, mais chaque
aspérité d'une API de bas niveau, vieille d'une dizaine d'années, retombe sur
l'IA, et l'IA vous répercute ces frictions.

Producer Pal est peaufiné depuis début 2025. Chaque fois que l'IA a buté sur une
interface maladroite, une valeur déroutante ou une capacité manquante, cette
aspérité a été gommée. Voici ce que cela donne en pratique.

## Les couleurs en `#RRGGBB` {#colors-as-rrggbb}

Demandez à l'API Live la couleur d'une piste ou d'un clip et vous obtenez un
nombre, quelque chose comme `16711680`. Pour définir une couleur, vous lui
donnez aussi un nombre. C'est un **entier 24 bits compacté** : le rouge, le vert
et le bleu ont chacun un octet (`0x00RRGGBB`). Parfaitement logique pour un
moteur en C++. Personne ne pense _« rouge vif »_ en tapant `16711680`.

Producer Pal utilise la **syntaxe hexadécimale `#RRGGBB`** que tout le monde
connaît grâce au CSS et fait les calculs binaires des deux côtés de la frontière
([`live-api-extensions.ts`](https://github.com/adamjmurray/producer-pal/blob/main/src/live-api-adapter/live-api-extensions.ts))
:

```js
// Live API integer → "#RRGGBB"
const r = (colorValue >> 16) & 0xff;
const g = (colorValue >> 8) & 0xff;
const b = colorValue & 0xff;

// "#RRGGBB" → Live API integer
this.set("color", (r << 16) | (g << 8) | b);
```

Vous pouvez donc demander _« mets la batterie en violet foncé »_ et ça marche,
tout simplement.

Il y a un hic. Live n'a qu'une **palette fixe de 70 pastilles**, donc la couleur
demandée n'est pas toujours celle que vous obtenez. L'arrondi propre à Live
choisit des pastilles étranges (un violet peut devenir rose-rouge), alors
Producer Pal choisit la pastille visuellement la plus proche avant d'écrire. Une
simple surcouche renvoie un autre nombre et laisse l'IA perplexe. Producer Pal
indique la couleur obtenue dans le résultat propre à ce clip
([`landed-color.ts`](https://github.com/adamjmurray/producer-pal/blob/main/src/tools/shared/helpers/landed-color.ts))
:

```json
{
  "id": "123",
  "path": "t0/s0",
  "color": "#FF3636",
  "detail": "color #FF0000 is not in Live's palette; landed as #FF3636"
}
```

## Les potentiomètres des périphériques en unités réelles {#device-knobs-in-real-units}

Les couleurs se traduisent proprement : un entier en entrée, une chaîne
hexadécimale en sortie. Les paramètres des périphériques semblent poser le même
problème, et il n'en est rien.

Demandez à l'API Live le **Drive** d'un Saturator et vous obtenez `0.5`. Pas des
décibels : un nombre brut entre 0 et 1, projeté sur la plage affichée de -36 à
+36 dB par une courbe que Live ne décrit nulle part. Il n'existe pas de
`set_display_value` pour écrire le nombre que vous voulez vraiment. Live _veut
bien_ afficher une valeur brute pour vous (`str_for_value`), mais en lecture
seule : il répond à _« à quoi ressemblerait `0.53` ? »_, jamais à _« quelle
valeur brute affiche `2.3 dB` ? »_

Producer Pal pose donc la première question encore et encore jusqu'à avoir
répondu à la seconde. Une recherche dichotomique parcourt la plage brute, en
appelant à chaque étape le moteur d'affichage de Live, jusqu'à encadrer la
valeur affichée demandée
([`param-display-search.ts`](https://github.com/adamjmurray/producer-pal/blob/main/src/tools/device/update/helpers/params/param-display-search.ts)).

On s'en approche ainsi. Tomber pile demande trois détails de plus, et chacun a
d'abord été un vrai bug :

**Viser le milieu d'un pas, pas son bord.** Une valeur affichée n'est pas un
point dans l'espace brut, c'est une fenêtre. Sur ce Saturator, `2.3 dB` couvre
les valeurs brutes de `0.5312505` à `0.5326385`, environ un sept-centième de la
course du potentiomètre. La recherche converge vers le _bord_ de cette fenêtre,
puis Live arrondit ce que vous écrivez à sa propre résolution (au mieux un
flottant 32 bits). L'un ou l'autre de ces décalages suffit à vous faire basculer
dans la fenêtre voisine, et le potentiomètre affiche `2.2`. Une seconde
recherche trouve donc le bord opposé de la fenêtre, et Producer Pal écrit le
point milieu : `0.5319450`, aussi loin que possible des deux bords.

**Arrondir au pas atteignable le plus proche.** La résolution d'affichage de
Live n'est pas uniforme. Ce même potentiomètre Drive avance par pas de 0,1 dB
jusqu'à 10 dB et par pas de 1 dB au-delà, donc `10.5 dB` est une valeur que Live
n'affichera jamais, quoi que vous écriviez. La demander vous donne 10 ou 11,
selon le plus proche, au lieu d'arrondir toujours vers le bas.

**Vérifier que l'écriture a bien eu lieu.** Donnez à Live une valeur hors de la
plage d'un paramètre et il ne la ramène pas dans les bornes. Il vous _ignore_ en
silence et laisse le potentiomètre où il était. Producer Pal ramène donc un
nombre hors plage à la borne la plus proche et le signale à l'IA. Et chaque
écriture de paramètre est relue ensuite, si bien qu'une écriture qui n'a
toujours pas pris le dit
([`param-writing.ts`](https://github.com/adamjmurray/producer-pal/blob/main/src/tools/shared/device/helpers/param-writing.ts))
:

> param "Drive" was not changed. It still reads "0.0 dB". Live ignores a value
> outside the parameter's range.

### Ce qu'est vraiment « la plage » {#what-the-range-even-is}

Relire un paramètre a sa propre version du problème. Les `min` et `max` de l'API
sont bruts, `0` et `1`, ce qui n'apprend rien à l'IA sur ce qu'elle a le droit
de demander. Il n'y a pas non plus de propriété d'unité : dB, Hz, ms, demi-tons,
`%` sont tous déduits du texte de l'étiquette affichée.

Et puis il y a les potentiomètres qui cessent d'être une droite numérique à une
extrémité. Le **Release** du Glue Compressor va de `0.1` à `1.2` puis affiche
**`A`**, pour Auto. Le **Ratio** du Compressor commence à **`inf : 1`** avant de
devenir `1`, `2`, `4`. Prenez ces étiquettes pour les bornes de la plage et les
nombres disparaissent ; ignorez-les et un vrai réglage devient inaccessible.

Producer Pal trouve donc où les nombres s'arrêtent vraiment, l'indique comme
plage, et nomme à part la valeur singulière
([`param-numeric-range.ts`](https://github.com/adamjmurray/producer-pal/blob/main/src/tools/shared/device/helpers/params/param-numeric-range.ts))
:

```json
{
  "name": "Release",
  "value": 0.6,
  "min": 0.1,
  "max": 1.2,
  "alsoAccepts": "A"
}
```

L'IA voit maintenant tout le potentiomètre : les nombres entre lesquels elle
peut interpoler, et le seul mot qu'elle doit demander par son nom.

## Scinder des clips dans l'Arrangement {#splitting-clips-in-the-arrangement}

Dans l'interface de Live, vous tapez **⌘E** pour couper un clip en deux. L'API
Live n'expose **aucune opération de scission**. Il n'y a pas de `split_clip`, et
les propriétés auxquelles vous penseriez pour la simuler sont verrouillées :

- Vous ne pouvez pas redimensionner un clip en écrivant son `end_time`. Les
  contournements qui parviennent à le redimensionner en gardent un seul clip ;
  aucun ne le coupe en deux.
- Vous ne pouvez pas créer un clip audio _dans l'arrangement_ avec une longueur
  précise. `Track.create_audio_clip` prend une position mais pas de longueur ;
  seul `ClipSlot.create_audio_clip`, dans l'écran Session, peut être dimensionné
  après coup.
- Le seul levier qui déplace vraiment les clips, déposer un nouveau clip qui
  **chevauche** un clip existant, ne rogne que par les **bords**. Si un nouveau
  clip chevauche le _milieu_ d'un clip existant, Live tronque au chevauchement
  et **jette tout ce qui suit**. Il ne le scinde pas en un « avant » et un «
  après ». (Ces contraintes sont documentées dans les notes
  [Arrangement-Operations](https://github.com/adamjmurray/producer-pal/blob/main/dev/live-api/arrangement-operations/README.md)
  du projet, durement acquises en sondant le comportement réel d'Ableton.)

Producer Pal construit donc la scission à partir de la seule primitive qui
fonctionne _vraiment_ de façon fiable, le rognage par les bords via un clip qui
chevauche, appliquée avec soin
([`arrangement-splitting.ts`](https://github.com/adamjmurray/producer-pal/blob/main/src/tools/shared/arrangement/arrangement-splitting.ts))
:

1. **Dupliquer l'original** vers une « zone d'attente » bien au-delà de votre
   contenu réel, où rien ne peut le percuter.
2. **Rogner chaque segment** dans des copies de ce clip en déposant un court
   **clip temporaire** exactement à la frontière, en laissant la troncature par
   les bords de Live faire la coupe, puis en supprimant le clip temporaire.
3. **Déplacer chaque segment terminé** à sa place définitive dans l'arrangement.
4. **Réexaminer la piste** ensuite, car l'API Live invalide les références aux
   clips dès que vous commencez à dupliquer et à supprimer.

Pour un clip scindé aux temps 4 et 8 :

```
Original:   |=================|   beats 0-16
            0    4    8      16

Result:     |===|             segment 0  (right-trimmed in place)
                 |===|        segment 1  (duplicated, trimmed both sides, moved)
                      |======| segment 2  (left-trimmed, moved)
```

### Le fichier WAV silencieux généré {#the-generated-silent-wav-file}

Pour rogner le bord d'un clip **audio**, Producer Pal a besoin d'un clip audio
temporaire à déposer sur la frontière, et Live ne crée pas de clip audio sans un
vrai **fichier** audio vers lequel pointer. Il n'existe pas de « clip audio vide
».

Producer Pal génère donc le sien : un minuscule
[fichier WAV silencieux](https://github.com/adamjmurray/producer-pal/blob/main/src/mcp-server/rpc/audio-files/silent-wav-generator.ts)
: 0,1 seconde de silence mono 16 bits à 44,1 kHz, environ 8,8 Ko, écrit une
seule fois dans un dossier temporaire puis réutilisé. Il est construit à la
main, octet par octet (en-tête RIFF, bloc `fmt` et un bloc `data` qui ne
contient que des zéros) :

```js
const buffer = Buffer.alloc(44 + dataSize);
buffer.write("RIFF", 0);
// ... fmt chunk: PCM, 1 channel, 44100 Hz, 16-bit ...
buffer.write("data", 36);
// remaining bytes are already zero, i.e. silence
```

Le clip temporaire existe une fraction de temps avant d'être supprimé, mais si
quelque chose tournait mal et qu'il était _vraiment_ joué, le silence garantit
qu'aucun son ne sort. Son seul rôle est d'**être présent à une position** pour
que le rognage par les bords de Live se déclenche.

Le serveur Node.js génère le chemin du fichier au chargement du périphérique et
le transmet à chaque requête d'outil sous le nom `silenceWavPath`, pour que le
côté API Live sache toujours où le trouver. Les clips MIDI n'ont besoin de rien
de tout cela : `create_midi_clip` crée sans broncher un clip vide de n'importe
quelle longueur directement dans l'arrangement.

## Une fonction que l'API n'avoue pas {#a-feature-the-api-doesn-t-admit-to}

Chaque objet de l'API Live peut se décrire : demandez son `info` à une piste et
elle indique ses propriétés et ses fonctions. Cette autodescription, avec la
documentation de référence d'Ableton, est la carte à partir de laquelle presque
tous les outils se construisent. La carte d'une piste liste `arm`, `mute`,
`solo`, son routage, mais **pas** le monitoring d'entrée : le sélecteur **In /
Auto / Off** présent sur chaque piste dans la table de mixage de Live. Il est
absent de l'introspection _et_ de la
[documentation officielle](https://docs.cycling74.com/apiref/lom/track/).
D'après tous les signaux que donne l'API, il n'existe tout simplement aucun
moyen de le régler.

J'ai cherché quand même, en devinant des noms de propriétés plausibles.
`current_monitoring_state` s'est révélée réelle : lisez-la et vous obtenez un
nombre (`0` = In, `1` = Auto, `2` = Off) ; écrivez-la et le monitoring de la
piste change vraiment. Elle n'est simplement listée nulle part. Cette propriété
non documentée et invisible à l'introspection est désormais le contrôle
`monitoringState` de l'outil update-track de Producer Pal.

Elle manque _toujours_ à la documentation et à l'introspection aujourd'hui. J'ai
sondé de nouveau un Set Live en cours d'exécution en écrivant cette page : elle
fonctionne exactement comme avant tout en restant invisible à l'introspection.

## Un langage pour la musique, pas seulement des appels d'API {#a-language-for-music-not-just-api-calls}

Le plus gros investissement de Producer Pal se situe un niveau entièrement
_au-dessus_ de l'API Live : la notation dans laquelle l'IA compose réellement.

Quand on lui demande d'écrire du MIDI directement, un LLM doit produire des
données de notes brutes : des numéros de hauteur et des temps en battements
abstraits, ce qui est source d'erreurs et peu musical. Producer Pal lui donne
donc à la place des notations conçues pour réfléchir :

- **[La notation `bar|beat`](/features/midi-notation#bar-beat)** : une notation
  musicale textuelle où le temps se compte comme les musiciens le comptent
  (`1|1` = mesure 1, temps 1), où les hauteurs sont des noms (`C3`, `F#4`) et
  les durées des valeurs de notes (`n/4`, `n/8`), projetée sur des positions
  exactes dans les clips et l'arrangement, quelle que soit la métrique. C'est la
  notation par défaut, accompagnée de deux alternatives,
  [MIDI JSON](/features/midi-notation#midi-json) pour les agents de code et
  [Stark](/features/midi-notation#stark) pour les petits modèles.
- **[Les transformations](/features/midi-notation#transforms)** : un petit
  langage d'expressions pour _façonner_ les notes et l'audio avec des maths :
  formes de LFO, rampes, plages aléatoires et variations par note ou par clip,
  où une seule chaîne peut s'appliquer à de nombreux clips à la fois.

Ce sont de vrais langages dédiés, avec leurs propres grammaires et analyseurs,
le genre de chose que personne ne construit pour une simple surcouche. Consultez
[Notation MIDI](/features/midi-notation) pour les notations, leurs compromis et
le langage des transformations.

---

L'API Live regorge de cas comme ceux-ci. Producer Pal les absorbe pour que le
modèle n'ait pas à le faire.

Pour savoir comment les deux moteurs sous-jacents se renvoient ce travail,
consultez [Le pont](/how-it-works/the-bridge).
