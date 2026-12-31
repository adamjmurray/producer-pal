---
title: Optimiser le coût et le contexte
description:
  "Réduisez le coût de chaque conversation avec Producer Pal : moins d'outils,
  skills allégés, notation et format de réponse moins coûteux, résultats légers."
head:
  - - meta
    - name: keywords
      content:
        tokens Producer Pal, réduire la consommation de tokens, coût Ableton
        MCP, jeu d'outils, small model mode, fenêtre de contexte, production
        musicale avec l'IA moins chère
sourceHash: "7ece665ac6400c40"
---

# Optimiser le coût et le contexte {#optimizing-cost-context}

Chaque conversation avec Producer Pal commence par un coût fixe : les schémas
des outils que votre client peut appeler, plus les [skills](/features#skills)
qui apprennent à l'IA à s'en servir. Avec tout activé, cela représente environ
**127 000 caractères, soit à peu près 31 800 tokens**, avant même que vous
tapiez un mot.

Vous pouvez réduire ce volume de plus de moitié sans renoncer à rien de ce que
vous utilisez vraiment. Cela vaut la peine si vous utilisez un
[petit modèle ou un modèle local](/installation/choose-local) avec une fenêtre
de contexte réduite, si vous payez au token, ou si vous n'utilisez qu'une partie
de Producer Pal.

## Ce que vous payez {#what-you-re-paying-for}

| Envoyé au début de chaque conversation | Caractères | Tokens  |
| -------------------------------------- | ---------- | ------- |
| Schémas des outils (les 22 par défaut) | ~56 000    | ~13 900 |
| [Skills](/features#skills)             | ~71 000    | ~17 900 |
| **Total**                              | ~127 000   | ~31 800 |

S'y ajoutent votre [contexte et votre mémoire](/guide/context), selon la
quantité que vous avez écrite. Puis, à chaque message, votre prompt, la réponse
de l'IA et le résultat de chaque appel d'outil qu'elle effectue.

Tous les chiffres de cette page sont en **caractères**, avec les **tokens** à
côté quand c'est utile, convertis selon l'estimation approximative habituelle de
4 caractères par token. Les caractères sont ce que Producer Pal peut réellement
compter ; les tokens dépendent du tokenizer du modèle. Toutes les mesures
utilisent la notation `bar|beat` par défaut, les skills standard et le Remote
Script actif (il fait partie de l'installation standard), et votre client
présente les schémas à sa façon : prenez-les donc comme des ordres de grandeur.

## Limiter le jeu d'outils {#narrow-the-toolset}

C'est le gain le plus important, car retirer un outil supprime **à la fois** son
schéma et la partie des skills qui l'enseigne. Désactivez les outils d'écriture,
et le guide des transformations, le guide d'écriture dans l'arrangement et le
guide de construction de périphériques disparaissent avec eux.

Schémas plus skills, mesurés par rapport au jeu d'outils par défaut :

| Jeu d'outils      | Outils | Caractères | Tokens  | Économie |
| ----------------- | ------ | ---------- | ------- | -------- |
| Par défaut        | 22     | ~127 000   | ~31 800 | 0 %      |
| `core,clip,track` | 9      | ~78 000    | ~19 500 | 39 %     |
| `read-only`       | 8      | ~44 000    | ~11 000 | 65 %     |

Ces deux lignes ne diffèrent que d'un outil, mais leurs économies sont très
différentes : `read-only` l'emporte parce que retirer tous les outils d'écriture
emporte avec eux toute la moitié des skills consacrée à l'écriture.

L'endroit où le régler dépend du client. Consultez
[Choisir un jeu d'outils](/features#toolset) pour la liste complète, ou allez
directement à l'[onglet Tools de l'interface de chat](/guide/chat-ui#tools), à
l'[option `--tools`](/guide/npx-cli#toolset) ou à
l'[en-tête par requête](/guide/rest-api#per-request-toolset) de l'API REST.

Le jeu d'outils est propre à chaque client : limiter celui de votre agent de
code ne touche pas à l'interface de chat.

## Alléger les skills inutiles {#trim-skills-you-don-t-need}

Pour les domaines où vous voulez garder l'outil mais pas les explications : vous
utilisez les transformations, par exemple, mais jamais les génératives. Chaque
fragment a une case **Include** dans l'onglet Skills de l'interface de chat, et
le guide contient un tableau de ce qu'il faut désactiver pour chaque chose que
vous ne faites jamais.

[Alléger les skills →](/guide/customizing-skills#trimming-skills-you-don-t-need)

## Small model mode {#small-model-mode}

Le [Small model mode](/features#small-model-mode) réduit les deux parties : les
skills passent à un ensemble beaucoup plus court, et les paramètres avancés sont
retirés des schémas des outils.

| Tous les outils activés | Standard | Small model mode |
| ----------------------- | -------- | ---------------- |
| Schémas (caractères)    | ~56 000  | ~28 000          |
| Skills (caractères)     | ~71 000  | ~5 000           |
| **Total (caractères)**  | ~127 000 | **~33 000**      |
| **Total (tokens)**      | ~31 800  | **~8 300**       |

Cela fait 74 % de moins, la plus forte réduction possible à elle seule, et elle
se cumule avec un jeu d'outils limité : `read-only` en Small model mode revient
à ~11 600 caractères (~2 900 tokens), soit 91 % de moins.

Ce n'est pas pour autant un simple levier de coût. Ce mode existe pour rendre
les [modèles locaux](/installation/choose-local) utilisables, et il sacrifie
donc des capacités : les paramètres avancés disparaissent et la mémoire est
désactivée. Utilisez-le quand le modèle en a besoin, pas seulement pour
économiser des tokens.

Le réglage du périphérique s'applique à l'interface de chat et à tous les
clients connectés à la fois. Un client REST ou MCP peut plutôt l'activer
[uniquement pour ses propres requêtes](/guide/rest-api#per-request-small-model-mode).

## Notation {#notation}

Le [guide de notation](/features/midi-notation) est la seule partie des skills
qui change selon la notation, et les trois diffèrent beaucoup :

| Notation    | Guide de notation (caractères) | Toutes les skills (caractères) | Toutes les skills (tokens) |
| ----------- | ------------------------------ | ------------------------------ | -------------------------- |
| `bar\|beat` | ~8 700                         | ~71 000                        | ~17 900                    |
| `stark`     | ~3 800                         | ~67 000                        | ~16 600                    |
| `midi-json` | ~1 100                         | ~64 000                        | ~16 000                    |

`midi-json` demande huit fois moins d'explications que `bar|beat`. C'est un
tableau JSON d'objets de notes : il y a peu à enseigner, et rien de plus pour
écrire des notes. Tout le reste des skills est indépendant de la notation, donc
cet écart _est_ toute la différence entre les deux totaux.

Choisissez tout de même selon l'usage plutôt que selon la taille : le guide ne
représente qu'une petite part des ~127 000 caractères envoyés au début d'une
conversation, et c'est la notation qui détermine la qualité de la musique que
votre modèle écrit. `midi-json` pour les agents de code, `stark` pour les petits
modèles, `bar|beat` pour la conversation.

En [Small model mode](#small-model-mode), l'ordre change (le guide de base de
`stark` fait ~3 100 caractères contre ~1 900 pour `bar|beat`) : la
recommandation habituelle de `stark` pour les modèles locaux tient donc à la
fiabilité, pas à la taille.

## Garder des réponses compactes {#keep-responses-compact}

Les résultats des outils sont un coût par message, et ils s'accumulent au fil
d'une longue session.

- **Format de réponse.** `compact` est un format littéral optimisé pour les
  tokens et le format par défaut partout sauf dans l'API REST, qui utilise
  `json` par défaut : plus facile à analyser pour les scripts, mais plus
  volumineux. Gardez `compact` pour les conversations normales. Voir
  [`--format`](/guide/npx-cli#flags) et
  l'[option de format](/guide/rest-api#response-format-format-json-default) de
  l'API REST.
- **Ne lisez que ce dont vous avez besoin.** Les outils de lecture acceptent une
  liste `include`. Lire une piste sans `notes` ni `devices` est nettement plus
  léger que `include: ["*"]`. Demandez une piste ou un clip précis plutôt que
  tout le Set Live quand vous savez où vous allez.

## Surveiller votre contexte et votre mémoire {#watch-your-context-and-memory}

Le [contexte du projet, le contexte global et la mémoire](/guide/context) sont
envoyés à chaque conversation : c'est donc un coût permanent, comme les skills.
L'éditeur de contexte affiche le nombre de caractères et de tokens de chacun, ce
qui aide quand un contexte global écrit il y a des mois a discrètement grossi.
Limitez-les à ce qui change le comportement de l'IA.

## Comment mesurer {#how-to-measure}

- **[Onglet Skills](/guide/context#skills) → Preview** dans l'interface de chat
  assemble le document de skills exact pour n'importe quelle notation et taille
  de modèle, avec vos personnalisations et votre jeu d'outils appliqués, et
  indique sa taille en caractères et en tokens estimés. Une ★ signale la
  combinaison utilisée par vos réglages actuels.
- **Show message token usage** dans les
  [Preferences](/guide/chat-ui#preferences) affiche les tokens d'entrée, de
  sortie et de raisonnement sous chaque réponse. Voir
  [Consommation de tokens](/guide/chat-ui#token-usage).
- **`npx producer-pal@latest --list-tools`** confirme quels outils un client
  reçoit réellement. Voir [la référence de la CLI](/guide/npx-cli#list-tools).
