---
title: Personnaliser les skills de l'IA pour Ableton Live
description:
  Remplacez ou allégez les skills de Producer Pal, qui apprennent à l'IA à faire
  de la musique dans Ableton Live, pour économiser des tokens ou suivre votre
  méthode.
sourceHash: "2143d8281c44bc18"
---

# Personnaliser les skills {#customizing-skills}

Les **skills de Producer Pal** sont les instructions que l'IA reçoit quand elle
se connecte : comment écrire des notes, modifier des clips, construire des
instruments, chercher dans votre bibliothèque et travailler avec Ableton Live.
Elles sont envoyées aux clients MCP externes (comme Claude Desktop) dans le
résultat de `ppal-connect` et utilisées par
l'[interface de chat](/guide/chat-ui) intégrée à chaque conversation.

::: warning À ne pas confondre avec l'Agent Skill

Deux choses différentes s'appellent ici « skills ». Les **skills de Producer
Pal**, le sujet de cette page, sont des instructions envoyées au modèle après sa
connexion. L'[**Agent Skill**](/guide/skills) est un paquet d'intégration qui
apprend à un agent de code comment se connecter au départ. Personnaliser les
skills ci-dessous change ce qui est appris à chaque client, y compris les agents
qui utilisent l'Agent Skill.

:::

Vous pouvez en remplacer n'importe quelle partie, et comme chaque partie des
skills coûte des tokens à chaque conversation, supprimez celles que vous
n'utilisez jamais. L'allègement est un levier parmi d'autres ;
[Optimisation](/guide/optimizing) les présente tous et indique lequel rapporte
le plus.

## Comment les skills sont assemblées {#how-skills-are-assembled}

Les skills sont composées de **fragments** nommés. Le document **Full skills
(standard)** n'est rien d'autre qu'une liste de directives `@include`, une par
section, dans l'ordre de lecture :

```
@include "./transforms-core.md"

@include "./library.md"

@include "./devices.md"
```

Chaque fragment peut être remplacé indépendamment, ou désactivé complètement.
Quand vous en remplacez un, votre version remplace celle intégrée ; chaque
fragment que vous ne remplacez _pas_ continue de suivre les versions intégrées
de Producer Pal à mesure qu'elles s'améliorent d'une version à l'autre.

Les fragments sont découpés selon ce que vous faites réellement, ce qui vous
permet de retirer tout un domaine que vous n'utilisez jamais :

| Fragment                                         | Ce qu'il enseigne                                                                                                                                                                     |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `standard`                                       | Le document de skills standard : la liste des lignes `@include` ci-dessous                                                                                                            |
| `basic`                                          | Le document bien plus court utilisé en mode petit modèle                                                                                                                              |
| `time-and-values`                                | Temps, valeurs de notes, positions bar\|beat, longueurs de clip et noms de hauteurs (C3=60)                                                                                           |
| `transforms-core`                                | Sélectionner des notes et leur attribuer des valeurs                                                                                                                                  |
| `transforms-editing`                             | Modifier un clip qui contient déjà des notes : comment `notes` fusionne, `preTransforms`, `quantizeGrid` (update-clip uniquement)                                                     |
| `transforms-expressions`                         | Variables de transformation, fonctions mathématiques, swing et quantification                                                                                                         |
| `transforms-generative`                          | ratchet/repeat/split/merge, et les formes d'onde qui modulent une valeur sur toute la durée d'un clip                                                                                 |
| `transforms-basic`                               | Fusionner dans un clip et effacer des notes avec `preTransforms` ; tout le guide des transformations en mode petit modèle                                                             |
| `library`                                        | Utiliser les résultats de recherche dans la bibliothèque : vérifier qu'un résultat trouvé par tag correspond au dossier du fichier, et charger un résultat dans un clip ou un Simpler |
| `devices`                                        | Chemins des périphériques, limites VST/AU, et plug-ins ajoutés avec [contrôle total](/guide/plugins)                                                                                  |
| `plugins-and-max-devices`                        | Charger des plug-ins VST/AU, des périphériques Max for Live et des presets, envoyé uniquement quand le [Remote Script](/guide/remote-script) de Producer Pal est actif                |
| `devices-write`                                  | Comment les valeurs de paramètres s'ajustent à l'écriture, construire des instruments Simpler et Drum Rack, charger des samples, et atteindre les CC MIDI via CC Control              |
| `specialized-devices`                            | Les contrôles supplémentaires propres à certains périphériques natifs (Drift, Wavetable, EQ Eight…)                                                                                   |
| `clip-listening`                                 | Quand écouter un clip, et quand le mesurer avec le PPal Listener ou du code, envoyé uniquement quand [sample audio](/features/tools#sample-audio) est activé                          |
| `mix-listening`                                  | Mesurer les pistes avec le PPal Listener pour des conseils de mixage, envoyé uniquement quand le [Remote Script](/guide/remote-script) de Producer Pal est actif                      |
| `arrangement`                                    | Ce que signifie une position dans l'Arrangement : métrique du morceau ou métrique du clip                                                                                             |
| `arrangement-write`                              | Déplacer et scinder des clips sur la timeline de l'Arrangement, et les take lanes                                                                                                     |
| `arrangement-basic`                              | Ce qu'est une take lane et comment un chemin la désigne, en mode petit modèle                                                                                                         |
| `automation`                                     | Lire les enveloppes d'automation des clips, envoyé uniquement quand le [Remote Script](/guide/remote-script) de Producer Pal est actif                                                |
| `automation-write`                               | Écrire des enveloppes d'automation de clip et convertir des clips audio vers une nouvelle piste, avec la même condition de Remote Script                                              |
| `object-paths` / `object-paths-basic`            | Désigner les pistes et les scènes par chemin : `t0`, `s0`, `rt0`, `mt`, les formes avec `+` qui créent, et comment un numéro que vous dites correspond à l'un d'eux                   |
| `working-with-live`                              | Habitudes en Session ou en Arrangement, lecture, l'ordre des appels qui dépendent les uns des autres, et conseils généraux de création musicale                                       |
| `context-standard` / `context-basic`             | [Contexte et mémoire](/guide/context) : les couches projet, global et mémoire                                                                                                         |
| `history`                                        | Annuler et rétablir avec l'outil Manage : ce qu'est une étape, et dire ce qu'elle annule et demander d'abord si vous avez peut-être fait des modifications                            |
| `getting-help`                                   | Ce qu'il faut vous dire quand une demande dépasse ce que Producer Pal peut faire                                                                                                      |
| `getting-help-basic`                             | Les limites audio qui méritent d'être dites clairement, en mode petit modèle                                                                                                          |
| `barbeat-standard` / `barbeat-basic`             | Le guide de la notation bar\|beat (notation par défaut)                                                                                                                               |
| `barbeat-standard-write` / `barbeat-basic-write` | La syntaxe bar\|beat utilisée uniquement pour _écrire_ des notes : répétitions, crochets, copie de mesures, exemples                                                                  |
| `stark-standard` / `stark-basic`                 | Le guide de la notation stark                                                                                                                                                         |
| `stark-standard-write` / `stark-basic-write`     | Les symboles d'accords stark (`Am`, `G7`, `Ebm7`), en entrée uniquement, car la relecture renvoie les notes telles quelles                                                            |
| `midi-json`                                      | Le guide de la notation midi-json                                                                                                                                                     |

::: warning Les noms des fragments ont changé en 2.1.0

Les fragments `core-*` (`core-transforms`, `core-devices`,
`core-context-standard`, …) ont été redécoupés selon la liste ci-dessus, et
`midi-json-standard` / `midi-json-basic` ont été réunis en un seul `midi-json`.
Si vous en aviez personnalisé un, son fichier dans `~/.producer-pal/skills/`
n'est plus utilisé. Producer Pal le signale dans la vue **Preview** des Skills
et dans la fenêtre Max. Copiez vos modifications dans le nouveau fragment qui
couvre désormais ce contenu et supprimez l'ancien fichier.

Les guides de notation ont aussi été scindés en deux : les fragments `-write`
ci-dessus ont été extraits de `barbeat-standard`, `barbeat-basic`,
`stark-standard` et `stark-basic`. Un remplacement de l'un d'eux se charge
toujours, mais il contient une copie du contenu d'écriture désormais fourni
séparément, si bien que le modèle le lit deux fois. Producer Pal le signale sur
le fragment lui-même dans l'éditeur de Skills, ainsi que dans la vue
**Preview**. Supprimez les sections en double de votre remplacement, ou
remplacez aussi son fragment `-write`.

:::

## Modifier les fragments {#editing-fragments}

**Dans l'interface de chat :** ouvrez l'[éditeur de contexte](/guide/context)
(le bouton **Context** dans l'en-tête) et passez à l'onglet **Skills**.
Choisissez un fragment dans le menu déroulant. Ils sont listés par nom de
fichier (`devices.md`), le nom qu'utilise leur ligne `@include`, avec le titre
et l'explication du fragment à côté. Il s'ouvre en affichant la version par
défaut de Producer Pal, et le fait d'y taper crée à partir de celle-ci votre
propre remplacement, enregistré automatiquement au fil de la saisie. Le bouton
corbeille réinitialise un fragment en supprimant votre remplacement. La case
**Include** à côté du menu déroulant retire complètement un fragment des skills.
Dans le menu déroulant, ✕ marque un fragment désactivé, ✎ un fragment
personnalisé, et ⚠ un fragment dont la version intégrée a changé depuis que vous
l'avez copié. **Preview** affiche les skills entièrement assemblées, exactement
comme l'IA les recevra. Voir [Contexte et mémoire](/guide/context#skills) pour
des captures d'écran.

**Sur le disque :** les remplacements sont de simples fichiers Markdown dans
`~/.producer-pal/skills/`, nommés d'après le fragment (`devices.md`,
`standard.md`, …). La présence d'un fichier constitue le remplacement ;
supprimez le fichier pour réinitialiser. Un fragment est désactivé par une ligne
`enabled: false` dans le frontmatter de ce fichier, donc un fragment désactivé
sans remplacement est un fichier qui contient seulement :

```
---
enabled: false
---
```

Modifiez-les avec n'importe quel éditeur. L'interface de chat et les clients MCP
externes prennent en compte les changements à la conversation suivante.

### La directive `@include` {#the-include-directive}

Dans le document **Full skills**, une ligne comme :

```
@include "./devices.md"
```

est remplacée par ce fragment (votre remplacement s'il existe, sinon la version
intégrée). Quelques règles :

- `{notation}` dans un nom est remplacé par la notation active, par exemple
  `@include "./{notation}-standard.md"` donne `barbeat-standard.md` par défaut.
- **Les inclusions ne s'imbriquent pas.** Seul le document Full skills peut
  inclure des fragments ; un `@include` à l'intérieur d'un fragment est ignoré
  avec un avertissement. C'est ce qui garantit que « supprimer cette ligne,
  c'est économiser ces tokens » reste vrai : une ligne correspond toujours
  exactement à un fragment.
- Une inclusion qui nomme un fragment inexistant ne donne rien, avec un
  avertissement pour qu'une faute de frappe (ou un fragment renommé par une mise
  à jour) ne raccourcisse pas vos skills sans que vous le sachiez.
- Vous pouvez inclure vos propres fichiers : placez `my-style.md` dans
  `~/.producer-pal/skills/` et ajoutez `@include "./my-style.md"` au document
  Full skills.
- Les sous-dossiers fonctionnent : un fichier situé dans
  `~/.producer-pal/skills/drums/backbeat.md` s'inclut avec
  `@include "./drums/backbeat.md"`.
- Les noms sont limités au dossier des skills, donc une référence ne peut pas en
  sortir avec `..`, `~` ou un `/` initial.

## Alléger les skills dont vous n'avez pas besoin {#trimming-skills-you-don-t-need}

::: tip Désactiver un outil allège déjà ses skills

Les fragments sont découpés selon les outils, donc désactiver un outil retire
automatiquement le fragment qui l'enseigne, quel que soit l'endroit où vous
l'avez désactivé : l'onglet Tools de l'[interface de chat](/guide/chat-ui#tools)
(par preset, et par sous-agent), ou la liste d'outils configurée pour un client
MCP externe. Désactivez la recherche dans la bibliothèque et le guide de la
bibliothèque disparaît des skills de cette conversation. Le sens compte aussi :
une conversation qui peut lire des clips mais pas les créer ni les mettre à jour
garde le format de notes bar\|beat et retire la syntaxe utilisée uniquement pour
écrire des notes. Utilisez l'allègement manuel ci-dessous pour les domaines que
vous voulez retirer tout en gardant l'outil.

:::

Si vous n'utilisez jamais tout un domaine de Producer Pal, retirez ses
instructions : choisissez ce fragment dans l'onglet Skills et décochez
**Include**. Tout ce que vous gardez continue de suivre les versions intégrées,
et désactiver un fragment conserve tout remplacement que vous avez écrit pour
lui : cochez à nouveau la case et il revient.

| Si vous ne voulez jamais…                                                    | Désactivez                                                                                                                                                                        |
| ---------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Utiliser des ratchets, des échos ou la modulation par forme d'onde           | `transforms-generative`                                                                                                                                                           |
| Modifier, supprimer ou effacer des notes déjà présentes dans un clip         | `transforms-editing`                                                                                                                                                              |
| Utiliser le swing, la quantification ou des calculs sur les valeurs de notes | `transforms-expressions` **et** `transforms-generative`                                                                                                                           |
| Utiliser les transformations pour modifier des notes ou des paramètres audio | `transforms-core` **et** les autres fragments `transforms-` ; tout le domaine va ensemble                                                                                         |
| Chercher dans la bibliothèque de Live avec l'IA                              | `library`                                                                                                                                                                         |
| Modifier Drift, Wavetable, EQ Eight… avec l'IA                               | `specialized-devices`                                                                                                                                                             |
| Construire des instruments Simpler ou Drum Rack avec l'IA                    | `devices-write`                                                                                                                                                                   |
| Toucher aux périphériques avec l'IA                                          | `devices`, `devices-write`, `plugins-and-max-devices` **et** `specialized-devices`                                                                                                |
| Laisser l'IA déplacer des clips ou enregistrer des prises dans l'Arrangement | `arrangement-write`                                                                                                                                                               |
| Travailler dans l'écran Arrangement avec l'IA                                | `arrangement` **et** `arrangement-write`                                                                                                                                          |
| Utiliser le contexte projet/global ou la mémoire                             | `context-standard`                                                                                                                                                                |
| Demander de nouvelles notes MIDI, tout en voulant qu'elles soient relues     | la moitié écriture de votre notation et de votre mode (par ex. `barbeat-standard-write`, `stark-basic-write`) ; midi-json n'en a pas, car c'est le même format dans les deux sens |
| Écrire ou modifier des notes MIDI                                            | le guide de votre notation, moitié écriture comprise (par ex. `barbeat-standard` **et** `barbeat-standard-write`)                                                                 |

Les mêmes allègements à la main : remplacez le fragment **Full skills
(standard)** et supprimez la ligne `@include` d'un fragment. C'est la voie à
suivre quand vous voulez aussi réordonner les sections ou ajouter les vôtres, et
c'est le seul moyen de réduire les documents Full skills eux-mêmes. Ils n'ont
pas de case **Include**, puisque désactiver l'un d'eux laisserait l'IA sans
aucune skill.

::: warning Certains fragments ont besoin d'un autre

Quelques fragments enseignent un vocabulaire dont la syntaxe se trouve ailleurs.
Les autres guides de transformations reposent tous sur `transforms-core` ;
garder `transforms-generative` sans lui laisse l'IA connaître `ratchet()` et les
formes d'onde, mais pas la forme d'une transformation, ce qui est pire que de
tous les retirer. `devices-write`, `plugins-and-max-devices` et
`specialized-devices` dépendent tous de `devices` de la même façon, de même que
`arrangement-write` de `arrangement` et `automation-write` de `automation`. La
moitié écriture de chaque notation dépend aussi de son propre guide :
`barbeat-standard-write` de `barbeat-standard`, `stark-basic-write` de
`stark-basic`, et ainsi de suite. C'est pourquoi les lignes ci-dessus vont du
plus spécifique au plus général et indiquent quels fragments vont ensemble.

`time-and-values` est le plus large d'entre eux : il définit les unités dans
lesquelles tout le reste compte, ainsi que la convention d'octave (C3 = MIDI
60). Le guide bar|beat, `transforms-core`, `devices` et `working-with-live`
s'appuient tous dessus, il vaut donc mieux le laisser activé.

Si vous retirez un fragment dont un autre a besoin, Producer Pal vous le signale
: la vue **Preview** des Skills affiche un avertissement, et la fenêtre Max
aussi.

:::

::: tip Vérifiez le résultat

Après vos modifications, utilisez la vue **Preview** de l'onglet Skills pour
voir le document assemblé, et lancez une nouvelle conversation pour que le
changement prenne effet. L'aperçu est réglé par défaut sur **Enabled tools
only**, la vue filtrée que reçoit un chat ; décochez-la pour voir le document
complet, c'est-à-dire ce que reçoit un client MCP externe avec tous les outils
activés.

:::

::: warning Ce que fige le remplacement du document Full skills

Remplacer `standard` fige _la liste elle-même_ dans votre copie : si une
prochaine version ajoute un nouveau fragment, votre document ne l'inclura pas
tant que vous ne l'aurez pas réinitialisé ou recopié. Les fragments que vous
incluez toujours avec `@include` ne sont pas concernés ; ils continuent de
pointer vers les dernières versions intégrées. Pour changer ce que _dit_ une
section, remplacez ce fragment plutôt que le document Full skills.

:::

::: details Mode petit modèle

Le mode petit modèle utilise le document `basic`, déjà fortement allégé : il
inclut le guide de notation et sa moitié écriture, `object-paths-basic`,
`transforms-basic`, `arrangement-basic`, le fragment de contexte et
`getting-help-basic`, et écrit directement une courte liste de règles générales.
Pour le personnaliser, remplacez `basic` (ou les fragments `*-basic` de
notation, de chemins d'objets, de transformations, d'arrangement, de contexte et
d'aide) de la même façon.

:::
