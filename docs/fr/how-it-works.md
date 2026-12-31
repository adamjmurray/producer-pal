---
title: Comment ça marche
description:
  Comment Producer Pal fait tourner un serveur Node.js et le contrôle de l'API
  Live dans un seul périphérique Max for Live, et ce qu'il ajoute à l'API Live.
sourceHash: "7c0b4c80d3f0e81f"
---

# Comment ça marche {#how-it-works}

Vu de l'extérieur, Producer Pal est un simple périphérique que vous déposez sur
une piste. En coulisses, il fait tourner un **serveur Node.js complet** et un
**contrôle en temps réel d'Ableton Live** ensemble, dans ce seul périphérique
Max for Live.

- **[Fonctionner dans Ableton Live](/how-it-works/running-inside-live)** : la
  vue d'ensemble. Un environnement Node.js moderne et l'API complète de Live,
  réunis dans un seul périphérique, et pourquoi un assistant musical IA a besoin
  des deux.

- **[Le pont : du JSON dans les câbles de patch](/how-it-works/the-bridge)** :
  comment le serveur Node.js et le moteur de l'API Live communiquent, y compris
  le découpage des messages trop volumineux et la façon dont les avertissements
  sont récupérés au retour.

- **[Plus qu'une surcouche de l'API Live](/how-it-works/more-than-a-wrapper)** :
  les améliorations qui donnent à l'IA une interface exploitable, et les
  contournements qui ajoutent des capacités que l'API Live n'offre pas du tout,
  dont une propriété que Live n'a jamais documentée.

- **[Pourquoi pas une extension Ableton ?](/how-it-works/why-not-an-extension)**
  : la comparaison avec le SDK Extensions d'Ableton, et ce que Producer Pal peut
  faire aujourd'hui qu'une extension ne peut pas faire.
