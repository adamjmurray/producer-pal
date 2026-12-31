---
title: Comment Producer Pal fonctionne dans Ableton Live
description:
  Comment Producer Pal exécute un serveur Node.js complet dans Ableton Live via
  Max for Live, relié à l'API Live pour contrôler votre Set Live en temps réel.
sourceHash: "3a917d4ac12e4d36"
---

# Comment Producer Pal fonctionne dans Ableton Live {#how-producer-pal-runs-inside-ableton-live}

Le nouveau **Extensions SDK** d'Ableton n'est pas le seul moyen moderne
d'exécuter du JavaScript dans Live. Producer Pal exécute déjà un serveur
JavaScript complet dans Live, avec un contrôle en temps réel de votre Set Live,
via Max for Live. C'est aussi pour cela qu'il peut faire
[des choses qu'une extension ne peut pas encore faire](/how-it-works/why-not-an-extension).

## Deux moteurs, deux moitiés du travail {#two-engines-two-halves-of-the-job}

Max for Live est fourni avec Live depuis plus de dix ans. Il contient deux
moteurs JavaScript très différents, et chacun a ce qui manque à l'autre :

- **Le moteur de l'API Live.** C'est la partie qui peut réellement _agir_ sur
  votre Set Live : lancer et arrêter la lecture, lancer des clips et des scènes,
  lire et modifier presque n'importe quelle propriété de n'importe quelle piste,
  clip ou périphérique, et désigner chaque objet par un **ID stable** qui le
  suit même quand vous déplacez les éléments. Il fonctionne en temps réel et va
  bien plus loin que l'Extensions SDK, même si toutes les opérations ne sont pas
  possibles (voir [Plus qu'une surcouche](/how-it-works/more-than-a-wrapper)
  pour les cas limites). Ce qu'il _ne peut pas_ faire, c'est exécuter un serveur
  moderne, installer des bibliothèques ou communiquer avec une IA sur internet.

- **Un environnement Node.js moderne.** C'est un **Node.js** complet qui tourne
  dans Live : de vrais serveurs web, tout l'écosystème de bibliothèques **npm**,
  l'accès au réseau, tout ce qu'il faut. C'est le « vrai JavaScript » que l'on
  croit réservé aux extensions. Ce qu'il _ne peut pas_ faire seul, c'est agir
  sur votre Set Live : il n'a pas d'accès direct à l'API Live.

Aucun des deux ne suffit seul.

## Le pont {#the-bridge}

Le cœur de Producer Pal est un **pont qui fait fonctionner ces deux moteurs
comme un seul**, dans un unique périphérique Max for Live :

<!-- prettier-ignore -->
<div style="max-width: 560px; margin: 1.5rem auto;">
  <svg viewBox="0 0 600 400" width="100%" role="img" aria-labelledby="bridge-title bridge-desc" xmlns="http://www.w3.org/2000/svg" style="font-family: var(--vp-font-family-base);">
    <title id="bridge-title">Comment Producer Pal connecte une IA à Ableton Live</title>
    <desc id="bridge-desc">Une IA se connecte via le Model Context Protocol au périphérique Producer Pal, qui contient un serveur Node.js relié par un pont à l'API Live, qui contrôle votre Set Live dans Ableton Live.</desc>
    <defs>
      <marker id="bd-arrow" markerWidth="9" markerHeight="9" refX="6" refY="3" orient="auto" markerUnits="strokeWidth">
        <path d="M0,0 L7,3 L0,6 Z" style="fill: var(--vp-c-text-2);" />
      </marker>
    </defs>
    <text x="300" y="24" text-anchor="middle" style="fill: var(--vp-c-text-1); font-size: 15px; font-weight: 600;">IA : Claude, Gemini, ChatGPT, modèles locaux…</text>
    <line x1="300" y1="36" x2="300" y2="92" style="stroke: var(--vp-c-text-2); stroke-width: 1.5;" marker-end="url(#bd-arrow)" />
    <text x="312" y="68" text-anchor="start" style="fill: var(--vp-c-text-2); font-size: 13px; font-style: italic;">Model Context Protocol</text>
    <rect x="40" y="100" width="520" height="180" rx="12" style="fill: var(--vp-c-bg-soft); stroke: var(--vp-c-brand-1); stroke-width: 2;" />
    <text x="300" y="128" text-anchor="middle" style="fill: var(--vp-c-text-1); font-size: 15px; font-weight: 600;">Périphérique Producer Pal</text>
    <rect x="72" y="152" width="156" height="92" rx="8" style="fill: var(--vp-c-bg); stroke: var(--vp-c-divider); stroke-width: 1.5;" />
    <text x="150" y="190" text-anchor="middle" style="fill: var(--vp-c-text-1); font-size: 14px;">Serveur Node.js</text>
    <text x="150" y="212" text-anchor="middle" style="fill: var(--vp-c-text-2); font-size: 12px;">npm · réseau</text>
    <rect x="258" y="152" width="84" height="92" rx="8" style="fill: var(--vp-c-bg); stroke: var(--vp-c-divider); stroke-width: 1.5;" />
    <text x="300" y="203" text-anchor="middle" style="fill: var(--vp-c-text-1); font-size: 14px;">pont</text>
    <rect x="372" y="152" width="156" height="92" rx="8" style="fill: var(--vp-c-bg); stroke: var(--vp-c-divider); stroke-width: 1.5;" />
    <text x="450" y="190" text-anchor="middle" style="fill: var(--vp-c-text-1); font-size: 14px;">API Live</text>
    <text x="450" y="212" text-anchor="middle" style="fill: var(--vp-c-text-2); font-size: 12px;">contrôle total</text>
    <text x="243" y="205" text-anchor="middle" style="fill: var(--vp-c-text-2); font-size: 20px;">⇄</text>
    <text x="357" y="205" text-anchor="middle" style="fill: var(--vp-c-text-2); font-size: 20px;">⇄</text>
    <line x1="300" y1="280" x2="300" y2="336" style="stroke: var(--vp-c-text-2); stroke-width: 1.5;" marker-end="url(#bd-arrow)" />
    <rect x="176" y="346" width="248" height="42" rx="8" style="fill: var(--vp-c-bg-soft); stroke: var(--vp-c-divider); stroke-width: 1.5;" />
    <text x="300" y="372" text-anchor="middle" style="fill: var(--vp-c-text-1); font-size: 15px; font-weight: 600;">Votre Set Live Ableton</text>
  </svg>
</div>

L'IA se connecte au serveur Node.js. Quand elle demande, par exemple, _« ajoute
une ligne de basse de quatre mesures et fais-la jouer »_, le serveur transmet ce
travail par le pont au moteur de l'API Live, qui l'exécute dans votre Set Live
en temps réel, puis rend compte du résultat.

Faire communiquer les deux moteurs de façon fiable est la partie délicate, et
c'est pour cela qu'on voit rarement cette approche. Pour savoir comment le pont
transmet réellement les données (du JSON envoyé par les câbles de patch Max,
découpé en morceaux pour contourner une limite de longueur), voir
[Le pont : du JSON par les câbles de patch](/how-it-works/the-bridge).

## Un seul périphérique pour le cœur {#one-device-for-the-core}

Le cœur tient dans un seul périphérique Max for Live. Déposez-le sur une piste
et tout le pont démarre avec lui : serveur, accès à l'API Live, tout. Aucun
processus séparé à lancer, pas besoin de jongler entre une extension et un
périphérique auxiliaire.

Un petit complément s'installe à côté : le
[Remote Script](/guide/remote-script), une surface de contrôle de Live qui fait
ce que Max for Live ne peut pas faire seul, comme l'automation de clip, le
chargement de plug-ins et la commande annuler. Le bouton **Finish
installation…** du périphérique ouvre l'onglet qui l'installe. Redémarrez
ensuite Live et choisissez Producer Pal comme Surface de contrôle.
