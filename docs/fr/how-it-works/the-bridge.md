---
title: "Le pont : du JSON par les câbles de patch Max"
description:
  Comment Producer Pal relie son serveur MCP Node.js au moteur de l'API de Live
  dans un seul périphérique Max for Live, en envoyant du JSON par les câbles de
  patch Max.
sourceHash: "8a0af772c8f32f5c"
---

# Le pont : du JSON par les câbles de patch {#the-bridge-json-over-patch-cables}

[Fonctionner dans Ableton Live](/how-it-works/running-inside-live) explique
_pourquoi_ Producer Pal réunit un serveur Node.js et l'API complète de Live dans
un seul périphérique Max for Live. Voici comment ils communiquent concrètement :
deux environnements d'exécution JavaScript distincts qui s'envoient du **JSON
par les câbles de patch Max**.

## Deux environnements d'exécution dans un périphérique {#two-runtimes-in-one-device}

Dans le périphérique Producer Pal, deux objets JavaScript sont reliés entre eux
dans le patch Max :

- **`node.script`** exécute `mcp-server.mjs`, le serveur MCP **Node.js**
  complet. C'est là que l'IA se connecte, là que se trouvent les paquets npm et
  le réseau, mais il n'a **aucun** accès à l'API de Live.
- **`v8`** exécute `live-api-adapter.js`, un moteur JavaScript qui a un **accès
  direct à l'API de Live**, mais pas de Node.js, pas de npm et pas de réseau.

Aucun des deux ne peut appeler l'autre directement. Le seul lien entre eux est
le patch Max lui-même : des **câbles de patch** qui transportent des messages
Max dans les deux sens. Chaque requête et chaque réponse est donc un message Max
envoyé par un câble d'un environnement d'exécution à l'autre.

Un message Max est une liste d'« atomes » (symboles et nombres). Pour faire
passer un appel d'outil par ce câble, Producer Pal sérialise tout en **chaînes
JSON** et les envoie sous forme d'atomes.

Voici le patch principal réel :

![Le patch Max principal de Producer Pal, avec les objets node.script et v8 reliés entre eux](/img/main-max-patch.png)

`node.script ./mcp-server.mjs` et `v8 ./live-api-adapter.js` sont près du
centre, avec des câbles de patch qui les relient. Le reste sert au périphérique
lui-même : les objets **`s ---…`** (send) et **`r ---…`** (receive) sont des
connexions sans fil vers les autres onglets du périphérique (**Context** et
**Setup**) et vers l'affichage de l'état du serveur (le sous-patch
`p node-status` affiché en bpatcher). Le pont à proprement parler se résume à la
paire `node.script` ↔ `v8`.

## Un aller-retour {#a-round-trip}

Quand l'IA appelle un outil, voici le chemin que suivent les données :

1. **Node → V8 (requête).** Le serveur MCP émet un message Max :

   ```
   mcp_request  <requestId>  <toolName>  <argsJSON>  <contextJSON>
   ```

   Le `requestId` est un UUID qui sert à associer la réponse finale à la
   promesse en attente. Le patch achemine ce message vers le gestionnaire
   `mcp_request()` de l'objet `v8`.

2. **V8 fait le travail.** Il analyse le JSON, exécute l'outil sur l'API de Live
   (lancer des clips, écrire des notes, lire des pistes, selon ce qui a été
   demandé) et construit un objet résultat.

3. **V8 → Node (réponse).** Il resérialise le résultat en JSON et le renvoie
   sous forme de message `mcp_response`, que le serveur associe au `requestId`
   d'origine avant de le transmettre à l'IA.

Simple en théorie. Deux choses rendent la tâche plus difficile qu'il n'y paraît.

## Problème 1 : les messages ont une longueur maximale {#problem-1-messages-have-a-maximum-length}

Un atome de message Max ne peut pas être de longueur arbitraire. Il existe une
limite stricte d'environ **32 767 octets** en UTF-8 (un caractère japonais en
prend 3, un emoji 4). La plupart des réponses restent bien en dessous : le
[format `compact`](/guide/optimizing#keep-responses-compact) par défaut est
optimisé pour les tokens, et les outils de lecture ne renvoient que la liste
`include` demandée. Mais une lecture assez volumineuse peut quand même
l'atteindre, par exemple un clip contenant des milliers de notes. Envoyée en un
seul atome, Max la tronque sans prévenir, ce qui corrompt le message.

Le côté V8 **découpe** donc la chaîne JSON avant l'envoi, en morceaux assez
petits pour passer par le câble :

```
MAX_CHUNK_SIZE = 10000   // UTF-16 units: at most 30,000 bytes, whatever the text
MAX_CHUNKS     = 300     // up to ~3 MB per response
```

`planChunks()` découpe le JSON de gauche à droite en morceaux (sans jamais
couper un emoji en deux) et les envoie sous forme de **plusieurs atomes dans un
seul message**. Le destinataire les recolle avec un simple `join("")`. Cela
repose sur une garantie de Max : les atomes d'un même message arrivent **dans
l'ordre où ils ont été envoyés**, donc aucun numéro de séquence par morceau
n'est nécessaire.

Si une réponse nécessite malgré tout plus de 300 morceaux (environ 3 Mo),
Producer Pal refuse d'envoyer un bloc corrompu. Il remplace le contenu par une
erreur claire indiquant que la réponse est trop volumineuse. (La logique de
découpage se trouve dans
[`mcp-responses.ts`](https://github.com/adamjmurray/producer-pal/blob/main/src/shared/mcp-responses.ts).)

## Problème 2 : rattacher les avertissements à la bonne réponse {#problem-2-getting-warnings-onto-the-right-response}

Le deuxième problème est plus subtil. Pendant l'exécution d'un outil, le code V8
peut vouloir avertir l'IA de quelque chose, par exemple un paramètre obsolète
qu'il a quand même accepté. Un avertissement ne fait pas échouer l'appel, il
doit donc parvenir à l'IA dans la réponse.

Mais il y a un piège : **la sortie de log et d'erreur d'un environnement
d'exécution ne passe pas par les câbles de patch.** Quand l'objet `v8` écrit
dans la console Max, ce texte va dans la fenêtre Max. Il ne fait partie d'aucun
message sortant de l'objet, donc les avertissements doivent être collectés
volontairement et **intégrés au message de réponse** avant qu'il ne repasse du
côté de Node.

La difficulté est de savoir _quelle_ réponse. Un appel d'outil n'est pas la
seule chose qui tourne : les appels d'outils en parallèle sont courants, et une
partie de la gestion interne de Producer Pal s'exécute après qu'une réponse est
déjà partie. Un avertissement ajouté à la prochaine réponse qui sort, quelle
qu'elle soit, est pire que pas d'avertissement du tout : il signale à une
requête une erreur commise par une autre.

`emitWarning()` remet donc chaque avertissement à la requête en cours, qui le
met en mémoire tampon et l'ajoute à **sa propre** réponse (voir
[`v8-warning-capture.ts`](https://github.com/adamjmurray/producer-pal/blob/main/src/shared/max/v8-warning-capture.ts)).
V8 est monothread, donc pour que cela pointe vers la bonne requête, quelques
règles suffisent : une requête se réaffirme après chaque `await` qu'elle
effectue, toute attente qui laisse une autre requête s'exécuter (un aller-retour
vers Node, ou une courte pause) sort de la requête et y revient à la reprise, et
une requête qui a déjà répondu ne redevient jamais la requête en cours. Quand
rien n'est en cours, il n'y a pas de réponse à laquelle ajouter l'avertissement,
qui part alors dans la console Max : un vrai public, et le résultat d'outil de
personne d'autre n'est pollué.

Les avertissements passent **dans le JSON de la réponse**, dans leur propre
liste `warnings`, et sont donc découpés avec tout le reste. Après le dernier
morceau, V8 ajoute un marqueur qui indique que le message est complet :

```
$$___END_OF_CHUNKS___$$
```

Le message de réponse complet qui revient au serveur Node ressemble donc à ceci
:

```
mcp_response  <requestId>  <chunk1> <chunk2> … <chunkN>   $$___END_OF_CHUNKS___$$
└─ message ─┘ └─ id ─────┘ └─ JSON, warnings included ──┘ └──── end marker ─────┘
```

Le côté Node le décompose ensuite :

- Tout ce qui se trouve **avant** le marqueur, ce sont des morceaux JSON → les
  réassembler et appeler `JSON.parse()`.
- La **liste `warnings`** est extraite du JSON analysé → chaque avertissement
  est ajouté à la réponse sous forme de bloc de texte `WARNING:`, les
  répétitions étant regroupées en un compteur `(xN)`.

Les avertissements émis pendant le dialogue avec l'API de Live finissent donc en
texte que l'IA lit, et non en messages perdus dans la console Max. Le marqueur
sert aussi de contrôle d'intégrité : s'il manque, le destinataire lève une
erreur explicite au lieu d'analyser un message mal formé.

C'est plus de mécanique qu'il n'en faudrait pour un seul processus, et c'est ce
qui permet à [un seul périphérique](/how-it-works/running-inside-live) d'offrir
à la fois un serveur Node.js et un contrôle de Live en temps réel.
